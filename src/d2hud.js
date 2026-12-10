/**
 * @module d2hud
 * @description HUD original de Diablo II dibujado en el canvas: panel
 * inferior (ángel y demonio), globos de vida y maná, cinturón con pociones,
 * barra de experiencia, botones de nuevo punto, minipanel y botón AUTO.
 * Todo con los gráficos del juego (escalados x2 con IA) y su fuente.
 *
 * Coordenadas: el panel mide 704×130 px "naturales" (800×600 de D2) y se
 * dibuja a S=1.5 centrado en el canvas de 1200×800.
 */

import { CONFIG } from './config.js';
import { SKILL_DB } from './d2skilldb.js';
import { currentPath, storyHands } from './d2skills.js';
import { manaCost } from './d2mana.js';
import { PATH_LEVEL } from './d2paths.js';
import { injectVillainTrees } from './d2villains.js';
import { loadBitmap, warmImage } from './d2sprites.js';

const BASE = './assets/d2/ui/';
// El ancho del lienzo cambia con la pantalla: se recalcula en cada fotograma.
let W = 1200;
let H = 800;
const S = 1.5;
const PANEL_W = 704;
const PANEL_H = 130; // incluye el hueco de los globos sobre la piedra
let X0 = (W - PANEL_W * S) / 2;
function layout() {
    W = CONFIG.CANVAS_WIDTH;
    H = CONFIG.CANVAS_HEIGHT;
    X0 = (W - PANEL_W * S) / 2;
}
const ORDER = [0, 1, 2, 3, 4, 5];
const GLOBE_TOP = 46; // centro del cuenco en y=86 (natural), globo de 80 px
const GLOBE_L = 35;
const GLOBE_R = 593.5;
const XS = [0, 117, 245, 373, 501, 587];

/** Natural -> canvas */
const cx = (nx) => X0 + nx * S;
const cy = (ny) => H - (PANEL_H - ny) * S;

const POTION_ICON = {
    hp1: 'hp1', hp2: 'hp2', hp3: 'hp3', hp4: 'hp4', hp5: 'hp5',
    mp1: 'mp1', mp2: 'mp2', mp3: 'mp3', mp4: 'mp4', mp5: 'mp5',
    rv1: 'rps', rv2: 'rpl'
};

// Zonas táctiles (naturales)
const BELT = { x: 375, y: 92, w: 30.5, h: 30 };
const PILLAR = { x: 336, y: 78, w: 34, h: 50 };
const LVL_STATS = { x: 160, y: 56, w: 30, h: 30 };
const LVL_SKILLS = { x: 514, y: 56, w: 30, h: 30 };
const AUTO = { x: 188, y: 58, w: 66, h: 24 };
const MINI = { x: 264, y: 50, w: 176, h: 26 };
// casillas de habilidad: izquierda (lado de la vida) = siempre activas; derecha (maná) = activas
const BOX_L = { x: 157, y: 91, w: 31, h: 30 };
const BOX_R = { x: 515, y: 91, w: 31, h: 30 };
const STRIP_Y = 33;
const MINI_ICON = 15;
const MINI_BTNS = [
    { frame: 0, act: 'stats', label: 'Personaje (C)' },
    { frame: 2, act: 'inv', label: 'Inventario (I)' },
    { frame: 4, act: 'skills', label: 'Habilidades (T)' },
    { frame: 14, act: 'menu', label: 'Menú (Esc)' }
];

// 0.79.1: decodificadas fuera del hilo principal (el atlas de iconos de habilidades se decodificaba al
// aparecer la primera habilidad nueva al subir de nivel: tirón de ~0,1 s)
const loadImage = loadBitmap;

export class D2Hud {
    constructor() {
        this.ready = false;
        this.img = {};
        this._txt = new Map(); // 0.78: textos ya compuestos
        this.fonts = {};
        this.miniOpen = false;
        this.banner = null; // {text, color, t, dur}
        this.press = null;
        this._tints = new Map();
        this.icons = {};
        this.treeData = null;
        fetch('./assets/d2/skills/tree.json')
            .then((r) => r.json())
            .then((t) => (this.treeData = injectVillainTrees(t)))
            .catch(() => {});
        this._load();
    }

    async _load() {
        try {
            const meta = await (await fetch(BASE + 'ui.json')).json();
            const jobs = [];
            for (const [name, frames] of Object.entries(meta)) {
                frames.forEach((_, i) => {
                    const key = `${name}_${i}`;
                    jobs.push(loadImage(`${BASE}${key}.png`).then((im) => (this.img[key] = im)));
                });
            }
            for (const f of ['font16', 'fontexocet10', 'font30']) {
                jobs.push(
                    Promise.all([fetch(`${BASE}${f}.json`).then((r) => r.json()), loadImage(`${BASE}${f}.png`)]).then(
                        ([m, im]) => (this.fonts[f] = { ...m, img: im })
                    )
                );
            }
            await Promise.all(jobs);
            this.ready = true;
        } catch (e) {
            console.warn('[d2hud]', e);
        }
    }

    // ---------------------------------------------------------------- texto
    _tinted(font, color) {
        const key = font + color;
        let c = this._tints.get(key);
        if (c) return c;
        const f = this.fonts[font];
        if (!f?.img) return null;
        c = document.createElement('canvas');
        c.width = f.img.width;
        c.height = f.img.height;
        const g = c.getContext('2d');
        g.drawImage(f.img, 0, 0);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = color;
        g.fillRect(0, 0, c.width, c.height);
        this._tints.set(key, c);
        return c;
    }

    textWidth(str, font = 'font16', scale = 1) {
        const f = this.fonts[font];
        if (!f) return 0;
        let w = 0;
        for (const ch of str) w += (f.glyphs[ch.charCodeAt(0)]?.[4] ?? 6) * scale;
        return w;
    }

    /** Texto con la fuente de D2. align: 'left' | 'center' | 'right'. */
    text(ctx, str, x, y, { font = 'font16', color = '#c7b377', scale = 1.5, align = 'left', shadow = true } = {}) {
        const f = this.fonts[font];
        if (!f) return;
        // 0.78: cada texto se compone una vez en un lienzo y se dibuja de un golpe (antes, una llamada por letra
        // y otra por su sombra: ~300 dibujos por fotograma solo en textos del HUD)
        const key = `${font}|${color}|${shadow ? 1 : 0}|${str}`;
        let c = this._txt.get(key);
        if (c) {
            this._txt.delete(key);
            this._txt.set(key, c);
        } else {
            c = this._renderText(f, font, str, color, shadow);
            if (!c) return;
            this._txt.set(key, c);
            if (this._txt.size > 400) this._txt.delete(this._txt.keys().next().value);
        }
        // 0.965: se centra con el ancho real del texto compuesto (sombra incluida); antes quedaba corrido a la derecha
        const w = c.width * scale;
        const px = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
        ctx.drawImage(c, px, y, w, c.height * scale);
    }

    _renderText(f, font, str, color, shadow) {
        const atlas = this._tinted(font, color);
        const sh = shadow ? this._tinted(font, '#000000') : null;
        if (!atlas || (shadow && !sh)) return null;
        let w = 0;
        let h = 1;
        for (const ch of str) {
            const g = f.glyphs[ch.charCodeAt(0)];
            w += g ? g[4] : 6;
            if (g) h = Math.max(h, g[3]);
        }
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.ceil(w) + 2);
        c.height = h + 1;
        const g2 = c.getContext('2d');
        let px = 0;
        for (const ch of str) {
            const g = f.glyphs[ch.charCodeAt(0)];
            if (!g) {
                px += 6;
                continue;
            }
            const [gx, gy, gw, gh, adv] = g;
            if (sh) g2.drawImage(sh, gx, gy, gw, gh, px + 1, 1, gw, gh);
            g2.drawImage(atlas, gx, gy, gw, gh, px, 0, gw, gh);
            px += adv;
        }
        return c;
    }

    _panel(ctx, game) {
        const K = game.pixelScale || 1;
        const pw = Math.ceil(PANEL_W * S * K) + 2;
        const ph = Math.ceil(PANEL_H * S * K) + 2;
        if (!this._pc || this._pcK !== K) {
            const c = document.createElement('canvas');
            c.width = pw;
            c.height = ph;
            const g = c.getContext('2d');
            g.imageSmoothingQuality = 'high';
            // dibuja con el panel en (0,0) del lienzo auxiliar
            g.setTransform(K, 0, 0, K, -X0 * K, -(H - PANEL_H * S) * K);
            ORDER.forEach((f, i) => this._draw(g, `ctrlpnl_${f}`, XS[i], PANEL_H));
            if (!ORDER.every((f) => this.img[`ctrlpnl_${f}`])) return ORDER.forEach((f, i) => this._draw(ctx, `ctrlpnl_${f}`, XS[i], PANEL_H));
            this._pc = c;
            this._pcK = K;
        }
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(this._pc, Math.round(X0 * K), Math.round((H - PANEL_H * S) * K));
        ctx.restore();
    }

    _draw(ctx, key, nx, nyBottom, alpha = 1) {
        const im = this.img[key];
        if (!im) return;
        const w = (im.width / 2) * S;
        const h = (im.height / 2) * S;
        const prev = ctx.globalAlpha;
        ctx.globalAlpha = prev * alpha;
        ctx.drawImage(im, cx(nx), cy(nyBottom) - h, w, h);
        ctx.globalAlpha = prev;
    }

    /**
     * Globo de vida/maná lleno de abajo arriba según pct. Se dibuja SOBRE el
     * panel, centrado en el cuenco gris (que es la mitad vacía del globo).
     */
    _globe(ctx, frame, nx, pct) {
        const im = this.img[`globe_${frame}`];
        if (!im) return;
        const size = 80 * S;
        const x = cx(nx);
        const yTop = cy(GLOBE_TOP);
        const p = Math.max(0, Math.min(1, pct));
        const sh = im.height * p;
        if (sh <= 0) return;
        ctx.drawImage(im, 0, im.height - sh, im.width, sh, x, yTop + size - size * p, size, size * p);
    }

    // ---------------------------------------------------------------- dibujo
    render(ctx, game) {
        if (!this.ready || !game.player) return;
        layout();
        const p = game.player;
        const rpg = game.rpg;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        // panel (cacheado a la resolución real: se copia 1:1 cada fotograma)
        this._panel(ctx, game);
        // globos encima del cuenco + brillo del cristal
        this._globe(ctx, p.poisoned ? 2 : 0, GLOBE_L, p.hp / p.maxHp);
        this._globe(ctx, 1, GLOBE_R, p.maxMana ? p.mana / p.maxMana : 0);
        this._draw(ctx, 'overlap_0', GLOBE_L - 1, GLOBE_TOP - 4 + 88, 0.9);
        this._draw(ctx, 'overlap_1', GLOBE_R - 1, GLOBE_TOP - 4 + 88, 0.9);

        // textos de vida y maná sobre los globos
        this.text(ctx, `Vida: ${Math.ceil(p.hp)}/${Math.round(p.maxHp)}`, cx(75), cy(32), {
            align: 'center', color: '#f0e6d2', scale: 1.4
        });
        if (p.maxMana) {
            this.text(ctx, `Maná: ${Math.floor(p.mana)}/${Math.round(p.maxMana)}`, cx(633), cy(32), {
                align: 'center', color: '#f0e6d2', scale: 1.4
            });
        }

        // barra de experiencia (fina, sobre la de aguante)
        const xpPct = Math.max(0, Math.min(1, p.exp / p.expToNext));
        ctx.fillStyle = '#c8a040';
        ctx.fillRect(cx(207), cy(90), 120 * S * xpPct, 3 * S);
        // caja de aguante -> nivel, tiempo y bajas
        const t = Math.floor(game.gameTime);
        const mm = String(Math.floor(t / 60)).padStart(2, '0');
        const ss = String(t % 60).padStart(2, '0');
        this.text(ctx, `Nv ${p.level}  ${mm}:${ss}  ${game.kills}`, cx(276), cy(104), {
            align: 'center', color: '#c7b377', scale: 1.12
        });

        // cinturón
        if (rpg) {
            for (let i = 0; i < 4; i++) {
                const slot = rpg.belt[i];
                const bx = BELT.x + i * BELT.w;
                if (slot) {
                    const im = this.img[`${POTION_ICON[slot.pid] || 'hp1'}_0`];
                    if (im) {
                        const iw = (im.width / 2) * S * 0.95;
                        const ih = (im.height / 2) * S * 0.95;
                        ctx.drawImage(im, cx(bx + BELT.w / 2) - iw / 2, cy(BELT.y + BELT.h / 2) - ih / 2, iw, ih);
                    }
                    this.text(ctx, String(slot.count), cx(bx + BELT.w - 2), cy(BELT.y + BELT.h - 9), {
                        align: 'right', color: '#ffffff', scale: 1.1
                    });
                }
                this.text(ctx, String(i + 1), cx(bx + 2), cy(BELT.y + 1), { color: '#8a7a55', scale: 1 });
            }
            if (rpg.potionCooldown > 0) {
                ctx.fillStyle = 'rgba(0,0,0,0.35)';
                ctx.fillRect(cx(BELT.x), cy(BELT.y), BELT.w * 4 * S, BELT.h * S);
            }
        }

        // habilidades: izquierda = siempre activas (pasivas, auras, espíritu, gritos);
        // derecha = activas elegidas, con su recarga. Encima, la fila completa en pequeño.
        if (rpg) this._skillBoxes(ctx, game, rpg);

        // botones de nuevo punto (como en D2)
        if (rpg?.statPoints > 0) {
            const pr = this.press === 'levelStats';
            this._draw(ctx, `levelbtn_${pr ? 1 : 0}`, LVL_STATS.x, LVL_STATS.y + LVL_STATS.h);
            this.text(ctx, 'Atributos', cx(LVL_STATS.x + 15), cy(LVL_STATS.y - 9), { align: 'center', scale: 1.1, color: '#f0e6d2' });
        }
        if (rpg?.skillPoints > 0) {
            const pr = this.press === 'levelSkills';
            this._draw(ctx, `levelbtn_${pr ? 1 : 0}`, LVL_SKILLS.x, LVL_SKILLS.y + LVL_SKILLS.h);
            this.text(ctx, 'Habilidad', cx(LVL_SKILLS.x + 15), cy(LVL_SKILLS.y - 9), { align: 'center', scale: 1.1, color: '#f0e6d2' });
        }

        // botón AUTO (auto-reparto de atributos)
        if (rpg) this._autoButton(ctx, rpg.auto.stats);

        // minipanel
        if (this.miniOpen) {
            this._draw(ctx, 'minipanel_0', MINI.x, MINI.y + MINI.h);
            MINI_BTNS.forEach((b, i) => {
                const pr = this.press === 'mini' + i;
                this._draw(ctx, `minipanelbtn_${b.frame + (pr ? 1 : 0)}`, MINI.x + 4 + i * 43, MINI.y + 23);
            });
        }

        this._renderBanner(ctx, game);
        ctx.restore();
    }

    /** Lista de habilidades "siempre activas" para la casilla izquierda. */
    _alwaysOn(rpg) {
        const out = [];
        const push = (k) => k && !out.includes(k) && out.push(k);
        push(rpg.aura);
        push(rpg.aura2);
        push(rpg.spirit);
        for (const k of rpg.passive) push(k);
        for (const k of currentPath(rpg)?.free || []) if (rpg.skills[k] && SKILL_DB[k]?.mods) push(k);
        return out;
    }

    _skillBoxes(ctx, game, rpg) {
        const cls = rpg.classId;
        const p = game.player;
        const on = this._alwaysOn(rpg);
        const act = game.world ? storyHands(rpg).filter((k) => k && k !== 'attack') : rpg.active;
        if (game.world) {
            // 1.0: Historia como D2: las dos casillas son las dos manos (toca una para cambiar su habilidad)
            const hands = storyHands(rpg);
            [BOX_L, BOX_R].forEach((B, i) => {
                const k = hands[i];
                if (k && k !== 'attack') this._skillIcon(ctx, cls, k, B.x, B.y);
                else this.text(ctx, k === 'attack' ? 'ATQ' : '+', cx(B.x + B.w / 2), cy(B.y + 10), { align: 'center', color: '#c7b377', scale: 1.2 });
            });
            on.forEach((k, i) => this._skillIcon(ctx, cls, k, 146 + i * (MINI_ICON + 1), STRIP_Y, MINI_ICON, MINI_ICON));
            this._cdStrip(ctx, rpg, p, act);
            return;
        }
        // casilla izquierda: la principal de las siempre activas
        this._skillIcon(ctx, cls, on[0] || null, BOX_L.x, BOX_L.y);
        // casilla derecha: aviso de camino pendiente o la activa principal
        const pending = !rpg.path && rpg.level >= PATH_LEVEL;
        const mainAct = act[act.length > rpg.essenceCount ? rpg.essenceCount : 0] || null;
        this._skillIcon(ctx, cls, mainAct, BOX_R.x, BOX_R.y);
        if (pending) {
            const t = performance.now() / 1000;
            ctx.save();
            ctx.globalAlpha = 0.45 + 0.35 * Math.sin(t * 5);
            ctx.fillStyle = '#ffcc55';
            ctx.fillRect(cx(BOX_R.x), cy(BOX_R.y), BOX_R.w * S, BOX_R.h * S);
            ctx.restore();
            this.text(ctx, '!', cx(BOX_R.x + BOX_R.w / 2), cy(BOX_R.y + 6), { font: 'fontexocet10', align: 'center', color: '#fff2c0', scale: 1.8 });
            this.text(ctx, 'Camino', cx(BOX_R.x + BOX_R.w / 2), cy(BOX_R.y - 9), { align: 'center', color: '#ffd060', scale: 1 });
        }
        // filas pequeñas encima de cada lado
        on.forEach((k, i) => this._skillIcon(ctx, cls, k, 146 + i * (MINI_ICON + 1), STRIP_Y, MINI_ICON, MINI_ICON));
        this._cdStrip(ctx, rpg, p, act);
    }

    /** Fila pequeña de las activas con su recarga y falta de maná. */
    _cdStrip(ctx, rpg, p, act) {
        const cls = rpg.classId;
        const n = act.length;
        act.forEach((k, i) => {
            const nx = 558 - (n - i) * (MINI_ICON + 1);
            this._skillIcon(ctx, cls, k, nx, STRIP_Y, MINI_ICON, MINI_ICON);
            const w = p.weapons.find((ww) => ww.def.skill === k);
            const X = cx(nx + 0.5);
            const Y = cy(STRIP_Y + 0.5);
            const sz = MINI_ICON * S;
            if (w) {
                const full = Math.max(0.05, w.getCooldown?.(p) || w.def.baseCooldown || 1);
                const f = Math.max(0, Math.min(1, w.cooldown / full));
                if (f > 0.02) {
                    ctx.fillStyle = 'rgba(0,0,0,0.6)';
                    ctx.fillRect(X, Y, sz, sz * f);
                }
            }
            const mc = manaCost(k, rpg.skills[k] || 1) || 0;
            if (mc > 0 && p.mana < mc && !rpg.essence?.includes(k)) {
                ctx.fillStyle = 'rgba(20,40,160,0.55)';
                ctx.fillRect(X, Y, sz, sz);
            }
        });
    }

    /** 1.0: carga por adelantado los iconos de la clase (antes al aprender la primera habilidad). */
    preloadIcons(cls) {
        const tree = this.treeData?.[cls];
        for (const ic of new Set([cls, ...(tree?.skills || []).map((s) => s.iconCls).filter(Boolean)])) {
            if (this.icons[ic] !== undefined) continue;
            this.icons[ic] = null;
            const url = `./assets/d2/skills/${ic}_icons.webp`;
            loadImage(url).then((im) => ((this.icons[ic] = im), warmImage(im)));
            if (typeof Image !== 'undefined') new Image().src = url; // también para el árbol y la elección de camino (CSS)
        }
    }

    _skillIcon(ctx, cls, key, nx, ny, w = 31, h = 30) {
        if (!key || !this.treeData) return;
        const info = this.treeData[cls]?.skills.find((s) => s.key === key);
        if (!info) return;
        const ic = info.iconCls || cls; // 0.96: un villano usa iconos de varias clases
        let atlas = this.icons[ic];
        if (atlas === undefined) {
            this.icons[ic] = null;
            loadImage(`./assets/d2/skills/${ic}_icons.webp`).then((im) => (this.icons[ic] = im));
            return;
        }
        if (!atlas) return;
        const sx = (info.icon % 10) * 96;
        const sy = Math.floor(info.icon / 10) * 96;
        ctx.drawImage(atlas, sx, sy, 96, 96, cx(nx + 0.5), cy(ny + 0.5), w * S, h * S);
    }

    _glow(w, h) {
        const key = `${Math.round(w)}x${Math.round(h)}`;
        if (this._glowC?.key === key) return this._glowC.c;
        const c = document.createElement('canvas');
        c.width = Math.ceil(w + 40);
        c.height = Math.ceil(h + 40);
        const g = c.getContext('2d');
        g.shadowColor = 'rgba(255,190,60,0.9)';
        g.shadowBlur = 14;
        g.fillStyle = '#6b4a12';
        g.fillRect(20, 20, w, h);
        this._glowC = { key, c };
        return c;
    }

    _autoButton(ctx, on) {
        const x = cx(AUTO.x);
        const y = cy(AUTO.y);
        const w = AUTO.w * S;
        const h = AUTO.h * S;
        const t = performance.now() / 1000;
        if (on) {
            // 0.79: el brillo se dibujaba con shadowBlur en cada fotograma (muy caro en el móvil);
            // ahora es una imagen hecha una vez, con su pulso por opacidad
            const glow = this._glow(w, h);
            ctx.save();
            ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 4);
            ctx.drawImage(glow, x - 20, y - 20, w + 40, h + 40);
            ctx.restore();
        }
        ctx.save();
        const g = ctx.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, on ? '#6b4a12' : '#2a2620');
        g.addColorStop(1, on ? '#2e1d05' : '#12100c');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = on ? '#e8c060' : '#5a4f3a';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
        ctx.restore();
        this.text(ctx, on ? 'AUTO: SÍ' : 'AUTO: NO', x + w / 2, y + 7, {
            align: 'center', scale: 1.3, color: on ? '#ffd870' : '#8a8070'
        });
    }

    /** Aviso grande en pantalla (fuente Exocet de D2). */
    showBanner(text, color = '#e8c060', dur = 1.8) {
        this.banner = { text, color, t: 0, dur };
    }

    _renderBanner(ctx, game) {
        const b = this.banner;
        if (!b) return;
        b.t += 1 / 60;
        if (b.t > b.dur) {
            this.banner = null;
            return;
        }
        const k = b.t / b.dur;
        const a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
        ctx.save();
        ctx.globalAlpha = a;
        // 0.965: legible en móvil: el texto se ajusta al ancho (si es largo, en dos líneas con la letra de D2 de 30) y lleva
        // una franja oscura detrás
        const pop = k < 0.15 ? (0.15 - k) * 4 : 0;
        const long = b.text.length > 26;
        // 1.0: siempre la letra de D2 de 30 (la exocet de 10 ampliada ×2,4 se veía «corrupta» en el móvil)
        const font = 'font30';
        let lines = [b.text];
        if (long) {
            const words = b.text.split(' ');
            let best = 1;
            let bd = Infinity;
            for (let i = 1; i < words.length; i++) {
                const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
                if (d < bd) [best, bd] = [i, d];
            }
            if (words.length > 1 && b.text.length > 40) lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
        }
        const want = (long ? 1.15 : 1.35) + pop;
        const wmax = Math.max(...lines.map((ln) => this.textWidth(ln, font, 1)));
        const scale = Math.min(want, (W * 0.9) / Math.max(1, wmax));
        const lh = 30 * scale;
        const h = lines.length * lh + 22;
        const y0 = 182;
        const g = ctx.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.2, 'rgba(0,0,0,0.62)');
        g.addColorStop(0.8, 'rgba(0,0,0,0.62)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, y0 - 12, W, h);
        lines.forEach((ln, i) => {
            // contorno oscuro: la misma línea en negro desplazada, y encima el color
            for (const [dx, dy] of [[-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5]]) this.text(ctx, ln, W / 2 + dx, y0 + i * lh + dy, { font, align: 'center', color: '#000000', scale, shadow: false });
            this.text(ctx, ln, W / 2, y0 + i * lh, { font, align: 'center', color: b.color, scale, shadow: false });
        });
        ctx.restore();
    }

    // ---------------------------------------------------------------- toque
    _in(r, x, y) {
        return x >= cx(r.x) && x <= cx(r.x + r.w) && y >= cy(r.y) && y <= cy(r.y + r.h);
    }

    /** ¿El punto (canvas) cae en el HUD? Devuelve la acción o null. */
    hit(x, y, game) {
        if (!this.ready) return null;
        layout();
        const rpg = game.rpg;
        if (this.miniOpen) {
            for (let i = 0; i < MINI_BTNS.length; i++) {
                const r = { x: MINI.x + 4 + i * 43, y: MINI.y + 3, w: 20, h: 20 };
                if (this._in(r, x, y)) return { act: MINI_BTNS[i].act, press: 'mini' + i };
            }
            if (this._in(MINI, x, y)) return { act: 'none' };
        }
        if (this._in(PILLAR, x, y)) return { act: 'pillar' };
        for (let i = 0; i < 4; i++) {
            const r = { x: BELT.x + i * BELT.w, y: BELT.y, w: BELT.w, h: BELT.h };
            if (this._in(r, x, y)) return { act: 'belt', i };
        }
        if (rpg?.statPoints > 0 && this._in(LVL_STATS, x, y)) return { act: 'stats', press: 'levelStats' };
        if (rpg?.skillPoints > 0 && this._in(LVL_SKILLS, x, y)) return { act: 'skills', press: 'levelSkills' };
        if (rpg && this._in(AUTO, x, y)) return { act: 'auto' };
        if (rpg && game.world && this._in(BOX_L, x, y)) return { act: 'hand', i: 0 };
        if (rpg && game.world && this._in(BOX_R, x, y)) return { act: 'hand', i: 1 };
        if (rpg && this._in(BOX_R, x, y)) return { act: !rpg.path && rpg.level >= PATH_LEVEL ? 'path' : 'skills' };
        if (rpg && this._in(BOX_L, x, y)) return { act: 'skills' };
        if (rpg && y >= cy(STRIP_Y) && y <= cy(STRIP_Y + MINI_ICON + 1) && (x < cx(262) || x > cx(442))) return { act: 'skills' };
        // el resto del panel (piedra) también es HUD: no mueve al héroe
        if (y > cy(PANEL_H - 55) && x > cx(0) && x < cx(PANEL_W)) return { act: 'none' };
        return null;
    }
}
