/**
 * 0.85: modo Historia. Mapas reales de D2 (DS1 renderizados por tools/d2/render_ds1.py): suelo en trozos,
 * paredes y objetos como piezas que se ordenan en profundidad con los actores, colisión por subcelda
 * y PNJ en sus puestos del DS1. Empieza por el Campamento de las Pícaras.
 */
import { CONFIG } from './config.js';
import { Animator, D2_PX, loadBitmap, loadSprite } from './d2sprites.js';
import { MLVL } from './d2rules.js';
import { currentCharId, getChar, updateChar } from './d2chars.js';

const BASE = './assets/d2sd/maps/';
const ARENA0 = { w: CONFIG.ARENA_WIDTH, h: CONFIG.ARENA_HEIGHT };

/** PNJ de monpreset.txt (Acto I) por id del DS1. `hidden`: aún no está en el campamento. */
const NPCS = {
    0: { tok: 'GH', name: 'Gheed', id: 'gheed' },
    1: { tok: 'DC', name: 'Deckard Cain', id: 'cain', hidden: true },
    2: { tok: 'PS', name: 'Akara', id: 'akara' },
    4: { tok: 'RG', name: 'Pícara', id: 'rogue', guard: true },
    5: { tok: 'RC', name: 'Kashya', id: 'kashya' },
    6: { tok: 'CW', name: null, id: 'cow' },
    7: { tok: 'WA', name: 'Warriv', id: 'warriv' },
    8: { tok: 'CI', name: 'Charsi', id: 'charsi' },
    13: { tok: 'CW', name: null, id: 'cow' }
};

/** Personaje no jugador quieto en su puesto (los de D2 dan vueltas cerca; llegará con los diálogos). */
class Npc {
    constructor(def, x, y) {
        Object.assign(this, { def, x, y, kind: 'npc', size: 16, name: def.name });
        this.anim = new Animator('monsters', def.tok);
        this.anim.play('nu');
        this.anim.face(Math.cos(x) * 1, 1);
    }
    update(dt) {
        this.anim.update(dt);
    }
    render(ctx) {
        this.anim.draw(ctx, this.x, this.y);
    }
}

export class StoryMap {
    constructor(game, name) {
        this.game = game;
        this.name = name;
        this.meta = null;
        this.sheets = [];
        this.chunks = new Map(); // archivo → ImageBitmap (se cargan al verse)
        this.npcs = [];
        this.ready = false;
        this.k = D2_PX; // unidades de mundo por píxel de D2
        this._buf = [];
    }

    /** Carga el mapa y coloca al héroe. Devuelve una promesa. */
    async load() {
        const meta = await fetch(BASE + this.name + '.json').then((r) => r.json());
        this.meta = meta;
        this.coll = meta.coll.rows.map((r) => Uint8Array.from(r, (c) => (c === '1' ? 1 : 0)));
        this.sheets = await Promise.all(meta.sheets.map((f) => loadBitmap(BASE + f)));
        if (meta.mini) loadBitmap(BASE + meta.mini).then((b) => (this.mini = b));
        const k = this.k;
        // piezas en coordenadas de mundo; `y` = base de la celda (orden en profundidad con los actores)
        this.pieces = meta.pieces.map((p) => ({ piece: true, s: p.s, sx: p.sx, sy: p.sy, w: p.w, h: p.h, dx: p.x * k, dy: p.y * k, dw: p.w * k, dh: p.h * k, x: (p.x + p.w / 2) * k, y: p.base * k, a: 1 }));
        CONFIG.ARENA_WIDTH = meta.w * this.k;
        CONFIG.ARENA_HEIGHT = meta.h * this.k;
        // PNJ en sus puestos del DS1
        const toks = new Set();
        for (const o of meta.objects) {
            const def = o.type === 1 && NPCS[o.id];
            if (!def || def.hidden) continue;
            const x = o.x * this.k;
            const y = o.y * this.k;
            if (this.blocked(x, y)) continue;
            this.npcs.push(new Npc(def, x, y));
            toks.add(def.tok);
        }
        await Promise.allSettled([...toks].map((t) => loadSprite('monsters', t)));
        this.ready = true;
        this.placePlayer();
    }

    /** El héroe aparece en el centro del campamento (punto libre más cercano al centro de los PNJ con nombre). */
    placePlayer() {
        const p = this.game.player;
        if (!p || this.game._restoredPos) return; // al continuar una partida guardada, donde se quedó
        const named = this.npcs.filter((n) => n.name && !n.def.guard);
        let cx = named.reduce((s, n) => s + n.x, 0) / Math.max(1, named.length);
        let cy = named.reduce((s, n) => s + n.y, 0) / Math.max(1, named.length);
        if (!named.length) [cx, cy] = [CONFIG.ARENA_WIDTH / 2, CONFIG.ARENA_HEIGHT / 2];
        for (let r = 0; r < 2000; r += 16) {
            for (let a = 0; a < 6.28; a += 0.5) {
                const x = cx + Math.cos(a) * r;
                const y = cy + Math.sin(a) * r;
                if (!this.blocked(x, y)) {
                    p.x = x;
                    p.y = y;
                    return;
                }
            }
        }
    }

    /** ¿Ese punto del mundo está bloqueado (pared, empalizada, fuera del mapa)? */
    blocked(x, y) {
        const m = this.meta;
        if (!m) return false;
        const px = x / this.k - m.origin[0];
        const py = y / this.k - m.origin[1];
        const sx = Math.floor((py / 8 + px / 16) / 2);
        const sy = Math.floor((py / 8 - px / 16) / 2);
        if (sx < 0 || sy < 0 || sy >= this.coll.length || sx >= m.coll.w) return true;
        return this.coll[sy][sx] === 1;
    }

    update(dt) {
        for (const n of this.npcs) n.update(dt);
    }

    _view() {
        const cam = this.game.camera;
        const k = this.k;
        return [(cam.worldX - cam.x) / k, (cam.worldY - cam.y) / k, (cam.worldX - cam.x + CONFIG.CANVAS_WIDTH) / k, (cam.worldY - cam.y + CONFIG.CANVAS_HEIGHT) / k];
    }

    drawGround(ctx) {
        ctx.fillStyle = '#000';
        const cam = this.game.camera;
        ctx.fillRect(cam.worldX - cam.x, cam.worldY - cam.y, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);
        if (!this.meta) return;
        const [x0, y0, x1, y1] = this._view();
        const k = this.k;
        for (const c of this.meta.chunks) {
            if (c.x > x1 || c.y > y1 || c.x + c.w < x0 || c.y + c.h < y0) continue;
            const im = this.chunks.get(c.file);
            if (im === undefined) {
                this.chunks.set(c.file, null);
                loadBitmap(BASE + c.file).then((b) => this.chunks.set(c.file, b));
                continue;
            }
            if (im) ctx.drawImage(im, c.x * k, c.y * k, c.w * k, c.h * k);
        }
    }

    /** Piezas (paredes, tiendas, árboles) y PNJ visibles, para ordenarlos con los demás actores. */
    actors() {
        const out = this._buf;
        out.length = 0;
        if (!this.ready) return out;
        const [x0, y0, x1, y1] = this._view();
        const k = this.k;
        for (const p of this.pieces) {
            if (p.dx > x1 * k || p.dy > y1 * k || p.dx + p.dw < x0 * k || p.dy + p.dh < y0 * k) continue;
            out.push(p);
        }
        for (const n of this.npcs) if (n.x / k > x0 - 100 && n.x / k < x1 + 100 && n.y / k > y0 - 100 && n.y / k < y1 + 160) out.push(n);
        return out;
    }

    renderPiece(ctx, p) {
        const im = this.sheets[p.s];
        if (!im) return;
        const pl = this.game.player;
        // transparente si el héroe queda detrás (como los árboles)
        const behind = pl && pl.y < p.y && pl.y > p.dy && pl.x > p.dx && pl.x < p.dx + p.dw && p.h > 60;
        p.a += ((behind ? 0.45 : 1) - p.a) * 0.2;
        if (p.a < 0.99) ctx.globalAlpha = p.a;
        ctx.drawImage(im, p.sx, p.sy, p.w, p.h, p.dx, p.dy, p.dw, p.dh);
        ctx.globalAlpha = 1;
    }

    /** Nombres de los PNJ sobre la cabeza. */
    renderNames(ctx) {
        const hud = this.game.hud;
        const pl = this.game.player;
        for (const n of this.npcs) {
            if (!n.name || n.def.guard) continue;
            if (pl && Math.hypot(pl.x - n.x, pl.y - n.y) > 380) continue;
            hud.text(ctx, n.name, n.x, n.y - 120, { align: 'center', color: '#e0e0e0', scale: 0.95 });
        }
    }

    /** Al salir del modo Historia la arena vuelve a la del survivor. */
    dispose() {
        CONFIG.ARENA_WIDTH = ARENA0.w;
        CONFIG.ARENA_HEIGHT = ARENA0.h;
        for (const b of this.chunks.values()) b?.close?.();
        for (const b of this.sheets) b?.close?.();
    }
}

// ------------------------------------------------------------------ mundo de la Historia
/** Textos del registro de misiones (string.tbl en español). */
export const QUESTS = {
    1: { name: 'Guarida del mal', giver: 'akara', steps: { active: 'Busca la guarida en el yermo de las afueras del campamento de las arpías.', den: 'Mata a todos los monstruos de la Guarida.', cleared: 'Vuelve con Akara a por tu recompensa.' } }
};
const DEN_POOL = { fallen: 4, zombie: 3, quill: 2, shaman: 1 };
const ENTRANCE = { x: 1950, y: 620 }; // boca de la Guarida en el Páramo (mundo del survivor 2400×1600)
const ENT_HOLE = { dx: 255, dy: 95 }; // agujero dentro de la imagen de la entrada
const NEAR_EXIT = 90;

/**
 * Áreas del Acto I en el modo Historia: el campamento (mapa real, sin monstruos), el Páramo de Sangre (campo del
 * survivor con sus hordas) y la Guarida del Mal (laberinto real de cuevas con grupos que despiertan al acercarte).
 * Al morir se vuelve al campamento (como en D2, sin perder la partida).
 */
export class StoryWorld {
    constructor(game) {
        this.game = game;
        this.area = null;
        this.map = null;
        this.den = { variant: 1 + Math.floor(Math.random() * 2), packs: null, cleared: false };
        this.armed = false; // las salidas se activan tras alejarse un poco (no rebota al llegar)
        this.busy = false;
        this.entrance = null;
        loadBitmap(BASE + 'den_entrance.webp').then((b) => (this.entrance = b));
        this.go('town', null);
    }

    /** Tiempo «equivalente» para el escalado de los monstruos (el survivor usa minutos de partida). */
    get areaT() {
        return this.area === 'den' ? 60 : 0;
    }
    /** Sin oleadas del survivor: campamento y calabozos (sus monstruos los pone el mapa). */
    get peaceful() {
        return this.area !== 'bloodmoor';
    }

    async go(area, from) {
        const g = this.game;
        if (this.busy) return;
        this.busy = true;
        g.talk?.closeSpeech?.();
        this.map?.dispose();
        this.map = null;
        g.story = null;
        g.enemies.length = 0;
        g.enemyProjectiles.length = 0;
        g.corpses.length = 0;
        this.area = area;
        this.armed = false;
        const p = g.player;
        if (area === 'town') {
            const m = new StoryMap(g, 'townE1');
            if (from) g._restoredPos = false;
            await m.load();
            if (from === 'bloodmoor') this._placeAtEast(m);
            this.map = m;
            g.music?.play('town1');
            g.hud?.showBanner('CAMPAMENTO DE LAS PÍCARAS', '#c8b890', 2.4);
        } else if (area === 'bloodmoor') {
            if (from === 'den') [p.x, p.y] = [ENTRANCE.x - 40, ENTRANCE.y + 140];
            else [p.x, p.y] = [120, 800];
            g.music?.play('wild');
            g.hud?.showBanner('PÁRAMO DE SANGRE', '#c8b890', 2.4);
        } else if (area === 'den') {
            const m = new StoryMap(g, 'den' + this.den.variant);
            g._restoredPos = true;
            await m.load();
            const s = m.meta.start;
            this._placeNear(m, s[0], s[1]);
            this.denStart = { x: p.x, y: p.y };
            this.map = m;
            if (!this.den.packs) this._makePacks(m);
            g.music?.play('caves');
            g.hud?.showBanner('GUARIDA DEL MAL', '#c8b890', 2.4);
            this._quest(1, 'den');
        }
        g.story = this.map;
        g._updateCamera?.();
        this.busy = false;
    }

    /** Celda del mapa → punto libre de mundo más cercano. */
    _placeNear(m, cx, cy) {
        const k = m.k;
        const bx = (m.meta.origin[0] + (cx - cy) * 80) * k;
        const by = (m.meta.origin[1] + (cx + cy) * 40 + 40) * k;
        const p = this.game.player;
        for (let r = 0; r < 3000; r += 20) {
            for (let a = 0; a < 6.28; a += 0.4) {
                const x = bx + Math.cos(a) * r;
                const y = by + Math.sin(a) * r;
                if (!m.blocked(x, y)) return ([p.x, p.y] = [x, y]);
            }
        }
    }

    /** Vuelta del Páramo: junto al puente del este. */
    _placeAtEast(m) {
        const rows = m.coll;
        const W = m.meta.coll.w;
        const ys = [];
        for (let y = 0; y < rows.length; y++) if (!rows[y][W - 1]) ys.push(y);
        const sy = ys[Math.floor(ys.length / 2)] || rows.length / 2;
        const sx = W - 14;
        const px = (m.meta.origin[0] + (sx - sy) * 16) * m.k;
        const py = (m.meta.origin[1] + (sx + sy) * 8) * m.k;
        const p = this.game.player;
        for (let r = 0; r < 2000; r += 16) {
            for (let a = 0; a < 6.28; a += 0.5) {
                const x = px + Math.cos(a) * r;
                const y = py + Math.sin(a) * r;
                if (!m.blocked(x, y)) return ([p.x, p.y] = [x, y]);
            }
        }
    }

    /** Grupos de monstruos repartidos por la Guarida (despiertan al acercarte, como las salas de D2). */
    _makePacks(m) {
        const k = m.k;
        const rows = m.coll;
        const free = [];
        for (let y = 2; y < rows.length - 2; y += 4) for (let x = 2; x < rows[0].length - 2; x += 4) if (!rows[y][x]) free.push([x, y]);
        const toWorld = ([sx, sy]) => [(m.meta.origin[0] + (sx - sy) * 16) * k, (m.meta.origin[1] + (sx + sy) * 8) * k];
        const pts = free.map(toWorld).sort(() => Math.random() - 0.5);
        const s = this.game.player;
        const packs = [];
        for (const [x, y] of pts) {
            if (Math.hypot(x - s.x, y - s.y) < 700) continue;
            if (packs.some((q) => Math.hypot(q.x - x, q.y - y) < 520)) continue;
            packs.push({ x, y, n: 4 + Math.floor(Math.random() * 4), done: false });
            if (packs.length >= 16) break;
        }
        // Cadáver Ensangrentado en su sala (PNJ 46 del DS1)
        const o = m.meta.objects.find((q) => q.type === 1 && q.id === 46);
        const e = m.meta.end;
        const bx = o ? o.x * k : (m.meta.origin[0] + (e[0] - e[1]) * 80) * k;
        const by = o ? o.y * k : (m.meta.origin[1] + (e[0] + e[1]) * 40) * k;
        packs.push({ x: bx, y: by, boss: true, done: false });
        this.den.packs = packs;
        this.den.total = packs.reduce((a, q) => a + (q.boss ? 6 : q.n), 0);
    }

    _spawnPack(q) {
        const g = this.game;
        const a1 = g.act1;
        if (!a1) return;
        const { hpMult, dmgMult } = g._computeDifficultyMults();
        q.done = true;
        if (q.boss) {
            const b = a1.bossDef('b_corpsefire');
            if (b) a1.spawnBoss(b, hpMult, dmgMult, { x: q.x, y: q.y });
            for (const e of g.enemies) e._den = true;
            return;
        }
        const keys = Object.keys(DEN_POOL);
        const key = keys[Math.floor(Math.random() * keys.length)];
        for (let i = 0; i < q.n; i++) {
            const x = q.x + (Math.random() - 0.5) * 160;
            const y = q.y + (Math.random() - 0.5) * 120;
            if (this.map?.blocked(x, y)) continue;
            const e = a1._make(key, x, y, hpMult, dmgMult);
            e._den = true;
        }
    }

    /** Estado de las misiones del personaje (persistente, como en D2). */
    get qstate() {
        return getChar(currentCharId())?.story?.q || {};
    }
    _quest(n, state) {
        const id = currentCharId();
        const c = id && getChar(id);
        if (!c) return;
        const st = c.story || { met: {}, gossip: {} };
        st.q = st.q || {};
        const order = ['active', 'den', 'cleared', 'done'];
        if (order.indexOf(st.q[n]) >= order.indexOf(state)) return; // nunca hacia atrás
        if (state === 'den' && !st.q[n]) return; // sin misión aún, la Guarida es una cueva más
        st.q[n] = state;
        updateChar(id, { story: st });
        this.game.hud?.showBanner(QUESTS[n].name.toUpperCase() + ': ' + QUESTS[n].steps[state === 'done' ? 'cleared' : state].toUpperCase(), '#ffd060', 3.5);
    }

    /** Muerte en la Historia: como D2, se reaparece en el campamento con la vida llena. */
    onDeath() {
        const p = this.game.player;
        p.dead = false;
        p.hp = p.maxHp;
        p.anim?.play('nu', true);
        this.game._dyingTimer = 0;
        if (p.maxMana) p.mana = p.maxMana;
        this.game.hud?.showBanner('HAS MUERTO', '#c03020', 2.5);
        this.go('town', 'death');
    }

    update() {
        const g = this.game;
        const p = g.player;
        if (!p || this.busy) return;
        // nivel de los monstruos del área (no crece con el tiempo que pases en el campamento)
        MLVL.t0 = g.gameTime - this.areaT;
        if (this.area === 'town') {
            const m = this.map;
            if (!m?.ready) return;
            const W = m.meta.coll.w;
            const px = p.x / m.k - m.meta.origin[0];
            const py = p.y / m.k - m.meta.origin[1];
            const sx = (py / 8 + px / 16) / 2;
            if (sx < W - 10) this.armed = true; // al llegar por el puente, primero hay que alejarse del borde
            if (this.armed && sx > W - 6) this.go('bloodmoor', 'town');
        } else if (this.area === 'bloodmoor') {
            if (g.act1) g.act1.actT0 = g.gameTime; // siempre la primera zona del acto, sin sus jefes
            const d = Math.hypot(p.x - (ENTRANCE.x + (ENT_HOLE.dx - 295) * D2_PX), p.y - (ENTRANCE.y + (ENT_HOLE.dy - 130) * D2_PX));
            if (d > NEAR_EXIT * 2.5 && p.x > 200) this.armed = true;
            if (this.armed && d < NEAR_EXIT) this.go('den', 'bloodmoor');
            else if (this.armed && p.x < 40) this.go('town', 'bloodmoor');
        } else if (this.area === 'den') {
            const s = this.denStart;
            const d = Math.hypot(p.x - s.x, p.y - s.y);
            if (d > NEAR_EXIT * 2.5) this.armed = true;
            if (this.armed && d < NEAR_EXIT) return this.go('bloodmoor', 'den');
            for (const q of this.den.packs) if (!q.done && Math.hypot(q.x - p.x, q.y - p.y) < 900) this._spawnPack(q);
            if (!this.den.cleared && this.den.packs.every((q) => q.done) && !g.enemies.some((e) => e._den)) {
                this.den.cleared = true;
                this._quest(1, 'cleared');
                g.sfx?.play('levelup', 0.6);
            }
        }
    }

    /** Seguimiento de la misión bajo el minimapa (pantalla). */
    renderHud(ctx) {
        const st = this.qstate[1];
        if (!st || st === 'done') return;
        const hud = this.game.hud;
        const step = st === 'den' && this.area !== 'den' ? 'active' : st;
        let txt = QUESTS[1].steps[step];
        if (this.area === 'den' && st === 'den') txt = 'Monstruos restantes: ' + this.denLeft;
        hud.text(ctx, QUESTS[1].name, 18, 188, { color: '#c7b377', scale: 0.85 });
        hud.text(ctx, txt, 18, 208, { color: '#e0e0e0', scale: 0.7 });
    }

    /** Monstruos de la Guarida que quedan (para el registro de misiones). */
    get denLeft() {
        const alive = this.game.enemies.filter((e) => e._den).length;
        const waiting = (this.den.packs || []).filter((q) => !q.done).reduce((a, q) => a + (q.boss ? 6 : q.n), 0);
        return alive + waiting;
    }

    /** Marcas del mundo: la boca de la Guarida en el Páramo y la salida de la Guarida. */
    actors() {
        const out = [];
        if (this.area === 'bloodmoor' && this.entrance) out.push(this._ent || (this._ent = { mark: 'entrance', x: ENTRANCE.x, y: ENTRANCE.y + 60 }));
        return out;
    }
    renderMark(ctx, a) {
        if (a.mark === 'entrance' && this.entrance) {
            const k = D2_PX;
            const w = this.entrance.width * k;
            const h = this.entrance.height * k;
            ctx.drawImage(this.entrance, ENTRANCE.x - w / 2, ENTRANCE.y - h / 2, w, h);
        }
    }
    /** Rótulos sobre el suelo: salidas. */
    renderLabels(ctx) {
        const g = this.game;
        const hud = g.hud;
        if (this.area === 'bloodmoor') {
            hud.text(ctx, 'GUARIDA DEL MAL', ENTRANCE.x, ENTRANCE.y - 150, { align: 'center', color: '#c7b377', scale: 0.9 });
            hud.text(ctx, '« CAMPAMENTO', 70, 800, { align: 'left', color: '#c7b377', scale: 0.9 });
        } else if (this.area === 'den' && this.denStart) {
            hud.text(ctx, 'SALIDA AL PÁRAMO', this.denStart.x, this.denStart.y - 60, { align: 'center', color: '#c7b377', scale: 0.9 });
        }
    }

    dispose() {
        this.map?.dispose();
        this.map = null;
        this.game.story = null;
    }
}
