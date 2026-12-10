/**
 * 0.85: modo Historia. Mapas reales de D2 (DS1 renderizados por tools/d2/render_ds1.py): suelo en trozos,
 * paredes y objetos como piezas que se ordenan en profundidad con los actores, colisión por subcelda
 * y PNJ en sus puestos del DS1. Empieza por el Campamento de las Pícaras.
 */
import { CONFIG } from './config.js';
import { Animator, D2_PX, ENEMY_SPRITES, loadBitmap, loadSprite } from './d2sprites.js';
import { Minion } from './d2combat.js';
import { generateItem, generateRune, addSocket, larzukSocket } from './rpg-items.js';
import { LootDrop, sanitizeItem } from './rpg.js';
import { LayeredAnimator } from './d2hero.js';
import { lootFilter } from './d2items.js';
import { MLVL, ACT_TIME, monsterLevel } from './d2rules.js';
const monsterLevelNow = (g) => monsterLevel({}, g.gameTime);
import { actTokens } from './d2act1.js';
import { QuestGuide } from './d2guide.js';
import { loadStoryStats, storyStatsReady, d2Monster, d2ExpFor } from './d2storystats.js';
import { saveSave } from './storage.js';
import { d2Label } from './d2menu.js';
import { confirmD2, confirmOpen, safeTap } from './d2confirm.js';
import { vendorStock, SUPPLY, TOME_MAX } from './d2shop.js';
import { rollTC } from './d2drop.js';
import { d2DropItems } from './rpg-items.js';
import { charsVersion, currentCharId, getChar, updateChar } from './d2chars.js';

const BASE = './assets/d2sd/maps/';
const ARENA0 = { w: CONFIG.ARENA_WIDTH, h: CONFIG.ARENA_HEIGHT };

/** PNJ de monpreset.txt (Acto I) por id del DS1. `hidden`: aún no está en el campamento. */
const NPCS = {
    0: { tok: 'GH', name: 'Gheed', id: 'gheed' },
    1: { tok: 'DC', name: 'Deckard Caín', id: 'cain', hidden: true },
    2: { tok: 'PS', name: 'Akara', id: 'akara' },
    4: { tok: 'RG', name: 'Pícara', id: 'rogue', guard: true },
    5: { tok: 'RC', name: 'Kashya', id: 'kashya' },
    6: { tok: 'CW', name: null, id: 'cow' },
    7: { tok: 'WA', name: 'Warriv', id: 'warriv' },
    8: { tok: 'CI', name: 'Charsi', id: 'charsi' },
    13: { tok: 'CW', name: null, id: 'cow' }
};
/** 0.9: PNJ de Lut Gholein (monpreset.txt del Acto II). */
const NPCS2 = {
    0: { tok: 'WX', name: 'Warriv', id: 'warriv' },
    1: { tok: 'AS', name: 'Atma', id: 'atma' },
    2: { tok: 'DR', name: 'Drognan', id: 'drognan' },
    3: { tok: 'OF', name: 'Fara', id: 'fara' },
    8: { tok: 'GR', name: 'Greiz', id: 'greiz' },
    9: { tok: 'EL', name: 'Elzix', id: 'elzix' },
    10: { tok: 'LY', name: 'Lysander', id: 'lysander' },
    11: { tok: 'MS', name: 'Meshif', id: 'meshif' },
    12: { tok: 'GE', name: 'Geglash', id: 'geglash' },
    13: { tok: 'JE', name: 'Jerhyn', id: 'jerhyn' },
    20: { tok: 'DC', name: 'Deckard Caín', id: 'cain' },
    22: { tok: '2M', name: null, id: 'townsman' },
    23: { tok: '2F', name: null, id: 'townswoman' },
    24: { tok: 'GU', name: 'Guardia', id: 'guard', guard: true }
};
/** 0.9: PNJ de los Muelles de Kurast (monpreset.txt del Acto III). */
const NPCS3 = {
    0: { tok: 'DC', name: 'Deckard Caín', id: 'cain' },
    2: { tok: 'N4', name: null, id: 'townsman' },
    3: { tok: 'N3', name: null, id: 'townswoman' },
    4: { tok: 'AH', name: 'Asheara', id: 'asheara' },
    5: { tok: 'HR', name: 'Hratli', id: 'hratli' },
    6: { tok: 'AL', name: 'Alkor', id: 'alkor' },
    7: { tok: 'OR', name: 'Ormus', id: 'ormus' },
    8: { tok: 'M3', name: 'Meshif', id: 'meshif' },
    15: { tok: 'TZ', name: 'Natalya', id: 'natalya' },
    25: { tok: 'IW', name: 'Lobo de Hierro', id: 'ironwolf', guard: true }
};
/** 0.9.6: PNJ de la Fortaleza del Pandemónium (Acto IV) y de Harrogath (Acto V). */
const NPCS4 = {
    7: { tok: 'TY', name: 'Tyrael', id: 'tyrael' },
    10: { tok: 'ja', name: 'Jamella', id: 'jamella' },
    11: { tok: '20', name: 'Halbu', id: 'halbu' },
    25: { tok: 'DC', name: 'Deckard Caín', id: 'cain' }
};
const NPCS5 = {
    2: { tok: 'XT', name: 'Malah', id: 'malah' },
    3: { tok: '0J', name: 'Nihlathak', id: 'nihlathak' },
    4: { tok: 'XV', name: 'Qual-Kehk', id: 'qualkehk' },
    21: { tok: 'DC', name: 'Deckard Caín', id: 'cain' },
    30: { tok: '6z', name: null, id: 'injured' },
    31: { tok: '6z', name: null, id: 'injured' },
    32: { tok: '6z', name: null, id: 'injured' }
};
const NPCS_ACT = [NPCS, NPCS2, NPCS3, NPCS4, NPCS5];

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

/** 1.0: libera los bloqueos sueltos de 1–2 subceldas (marcas del suelo con la bandera de bloqueo que no se ven:
 *  frenaban al héroe en mitad del campo). Piedras, árboles y paredes ocupan más y se conservan. */
function freeSpecks(rows) {
    const H = rows.length;
    const W = rows[0]?.length || 0;
    const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && rows[y][x] === 1;
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            if (rows[y][x] !== 1) continue;
            const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => at(x + a, y + b));
            if (n.length === 0) rows[y][x] = 0;
            else if (n.length === 1) {
                const [a, b] = n[0];
                const ox = x + a;
                const oy = y + b;
                const m = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([c, d]) => at(ox + c, oy + d)).length;
                if (m === 1) rows[y][x] = rows[oy][ox] = 0; // pareja aislada
            }
        }
}

export class StoryMap {
    constructor(game, name, opts = {}) {
        this.game = game;
        this.name = name;
        this.opts = opts;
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
        await this.prepare();
        this.activate();
    }

    /** 0.97.5: descarga y prepara el mapa sin tocar la partida (se puede precargar mientras te acercas a la salida). */
    prepare() {
        return (this._prep ||= this._prepare());
    }

    /** 0.97.5: lo pone en juego (tamaño de la arena y héroe); síncrono, sin fotogramas vacíos. */
    activate() {
        CONFIG.ARENA_WIDTH = this.meta.w * this.k;
        CONFIG.ARENA_HEIGHT = this.meta.h * this.k;
        this.ready = true;
        this.placePlayer();
    }

    /** 0.97.5: hoja de piezas (se pide la primera vez que hace falta). */
    _sheet(i) {
        if (this.sheets[i] !== undefined) return this.sheets[i];
        this.sheets[i] = null;
        const pr = loadBitmap(BASE + this.meta.sheets[i]).then((b) => (this.sheets[i] = b));
        return pr;
    }

    /** 0.97.5: carga los trozos de suelo que se ven desde la cámara (para no enseñar huecos negros al llegar). */
    warm() {
        const [x0, y0, x1, y1] = this._view();
        const jobs = [];
        if (this.lazy) {
            const k = this.k;
            for (const p of this.pieces) {
                if (p.dx > x1 * k || p.dy > y1 * k || p.dx + p.dw < x0 * k || p.dy + p.dh < y0 * k) continue;
                if (this.sheets[p.s] === undefined) jobs.push(this._sheet(p.s));
            }
        }
        for (const c of this.meta.chunks) {
            if (c.x > x1 || c.y > y1 || c.x + c.w < x0 || c.y + c.h < y0 || this.chunks.has(c.file)) continue;
            const pr = loadBitmap(BASE + c.file).then((b) => this.chunks.set(c.file, b));
            this.chunks.set(c.file, null);
            jobs.push(pr);
        }
        return Promise.allSettled(jobs);
    }

    async _prepare() {
        const meta = await fetch(BASE + this.name + '.json').then((r) => r.json());
        this.meta = meta;
        this.coll = meta.coll.rows.map((r) => Uint8Array.from(r, (c) => (c === '1' ? 1 : 0)));
        freeSpecks(this.coll); // 1.0: sin «muros invisibles» de una o dos subceldas sueltas
        // 0.97.5: los mapas grandes (selva, Kurast) cargan sus hojas de piezas al verse, como el suelo
        this.lazy = meta.sheets.length > 6 || !!meta.outdoor;
        this.sheets = this.lazy ? new Array(meta.sheets.length) : await Promise.all(meta.sheets.map((f) => loadBitmap(BASE + f)));
        if (meta.mini) loadBitmap(BASE + meta.mini).then((b) => (this.mini = b));
        const k = this.k;
        // piezas en coordenadas de mundo; `y` = base de la celda (orden en profundidad con los actores)
        this.pieces = meta.pieces.map((p) => ({ piece: true, s: p.s, sx: p.sx, sy: p.sy, w: p.w, h: p.h, dx: p.x * k, dy: p.y * k, dw: p.w * k, dh: p.h * k, x: (p.x + p.w / 2) * k, y: p.base * k, a: 1 }));
        // PNJ en sus puestos del DS1
        const toks = new Set();
        for (const o of meta.objects) {
            const def = o.type === 1 && NPCS_ACT[this.opts.act || 0][o.id];
            if (!def || def.hidden) continue;
            const x = o.x * this.k;
            const y = o.y * this.k;
            if (this.blocked(x, y)) continue;
            this.npcs.push(new Npc(def, x, y));
            toks.add(def.tok);
        }
        // 0.85: Deckard Caín llega al campamento tras rescatarlo (junto a Akara)
        if (this.opts.cain) {
            const ak = this.npcs.find((n) => n.def.id === 'akara');
            if (ak) {
                this.npcs.push(new Npc(NPCS[1], ak.x + 150, ak.y + 70));
                toks.add('DC');
            }
        }
        // Jerhyn espera a la puerta del palacio (en D2 no está en el DS1 del pueblo)
        const gate = this.opts.act === 1 && meta.specials.find((q) => q.main === 4);
        if (gate) {
            const [x, y] = [gate.x * this.k + 120, gate.y * this.k + 170];
            this.npcs.push(new Npc(NPCS2[13], x, y));
            toks.add('JE');
        }
        // Harrogath: Larzuk (herrero), Anya (tras rescatarla) y Tyrael (tras Baal… no: al llegar) no están en el DS1
        if (this.opts.act === 4) {
            const malah = this.npcs.find((n) => n.def.id === 'malah');
            const qk = this.npcs.find((n) => n.def.id === 'qualkehk') || malah;
            const add = (def, near, dx, dy) => {
                if (!near || this.npcs.some((n) => n.def.id === def.id)) return;
                const [x, y] = this._free(near.x + dx, near.y + dy);
                this.npcs.push(new Npc(def, x, y));
                toks.add(def.tok);
            };
            add({ tok: 'XR', name: 'Larzuk', id: 'larzuk' }, qk, 260, -120);
            if (this.opts.anya) add({ tok: 'XS', name: 'Anya', id: 'anya' }, malah, 200, 110);
            // Nihlathak se va al templo al traicionar a Harrogath
            if (this.opts.anya) this.npcs = this.npcs.filter((n) => n.def.id !== 'nihlathak');
        }
        // Hratli tampoco está en el DS1 de los muelles: junto a Alkor
        const alk = this.opts.act === 2 && this.npcs.find((n) => n.def.id === 'alkor');
        if (alk && !this.npcs.some((n) => n.def.id === 'hratli')) {
            const [x, y] = this._free(alk.x + 230, alk.y + 110);
            this.npcs.push(new Npc(NPCS3[5], x, y));
            toks.add('HR');
        }
        await Promise.allSettled([...toks].map((t) => loadSprite('monsters', t)));
    }

    _free(x, y) {
        for (let r = 0; r < 800; r += 16) for (let a = 0; a < 6.28; a += 0.5) if (!this.blocked(x + Math.cos(a) * r, y + Math.sin(a) * r)) return [x + Math.cos(a) * r, y + Math.sin(a) * r];
        return [x, y];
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
    blocked(x, y, nbrs = true) {
        const m = this.meta;
        if (!m) return false;
        const px = x / this.k - m.origin[0];
        const py = y / this.k - m.origin[1];
        const sx = Math.floor((py / 8 + px / 16) / 2);
        const sy = Math.floor((py / 8 - px / 16) / 2);
        if (sx < 0 || sy < 0 || sy >= this.coll.length || sx >= m.coll.w) {
            // 1.0: fuera del mapa manda el área cosida de al lado (al cruzar no hay muro invisible ni salto del héroe)
            if (nbrs) for (const nb of this.nbrs || []) if (nb.dx !== undefined && nb.m.coll && !nb.m.blocked(x - nb.dx, y - nb.dy, false)) return false;
            return true;
        }
        return this.coll[sy][sx] === 1;
    }

    update(dt) {
        for (const n of this.npcs) n.update(dt);
    }

    /** Vista de la cámara en píxeles de D2 del mapa (ox, oy: desplazamiento del mapa en el mundo, para los vecinos). */
    _view(ox = 0, oy = 0) {
        const cam = this.game.camera;
        const k = this.k;
        const wx = cam.worldX - cam.x - ox;
        const wy = cam.worldY - cam.y - oy;
        return [wx / k, wy / k, (wx + CONFIG.VIEW_W) / k, (wy + CONFIG.VIEW_H) / k];
    }

    drawGround(ctx) {
        ctx.fillStyle = '#000';
        const cam = this.game.camera;
        ctx.fillRect(cam.worldX - cam.x, cam.worldY - cam.y, CONFIG.VIEW_W, CONFIG.VIEW_H);
        if (!this.meta) return;
        // 0.97.5: las áreas vecinas cosidas por su borde (se ven al otro lado de la salida, como en D2)
        for (const nb of this.nbrs || []) {
            ctx.save();
            ctx.translate(nb.dx, nb.dy);
            nb.m._ground(ctx, nb.dx, nb.dy);
            ctx.restore();
        }
        this._ground(ctx, 0, 0);
    }

    _ground(ctx, ox, oy) {
        const [x0, y0, x1, y1] = this._view(ox, oy);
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
        const M = this.lazy ? 700 : 0; // con margen, para que lleguen antes de verse
        for (const p of this.pieces) {
            if (p.dx > x1 * k + M || p.dy > y1 * k + M || p.dx + p.dw < x0 * k - M || p.dy + p.dh < y0 * k - M) continue;
            if (this.lazy && this.sheets[p.s] === undefined) this._sheet(p.s);
            if (p.dx > x1 * k || p.dy > y1 * k || p.dx + p.dw < x0 * k || p.dy + p.dh < y0 * k) continue;
            out.push(p);
        }
        for (const n of this.npcs) if (n.x / k > x0 - 100 && n.x / k < x1 + 100 && n.y / k > y0 - 100 && n.y / k < y1 + 160) out.push(n);
        // piezas de los vecinos cosidos, desplazadas a su sitio
        for (const nb of this.nbrs || []) {
            const m = nb.m;
            const [a0, b0, a1, b1] = m._view(nb.dx, nb.dy);
            for (const p of m.pieces) {
                if (p.dx > a1 * k + 700 || p.dy > b1 * k + 700 || p.dx + p.dw < a0 * k - 700 || p.dy + p.dh < b0 * k - 700) continue;
                if (m.sheets[p.s] === undefined) m._sheet(p.s);
                if (p.dx > a1 * k || p.dy > b1 * k || p.dx + p.dw < a0 * k || p.dy + p.dh < b0 * k) continue;
                const q = p._nb?.m === m && p._nb.dx === nb.dx ? p._nb : (p._nb = { ...p, _nb: null, m, dx: p.dx + nb.dx, dy: p.dy + nb.dy, x: p.x + nb.dx, y: p.y + nb.dy });
                out.push(q);
            }
        }
        return out;
    }

    renderPiece(ctx, p) {
        const im = (p.m || this).sheets[p.s];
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
            hud.text(ctx, n.name, n.x, n.y - 128, { align: 'center', color: '#f0f0f0', scale: 1.45 });
        }
    }

    /** Al salir del modo Historia la arena vuelve a la del survivor. */
    dispose() {
        CONFIG.ARENA_WIDTH = ARENA0.w;
        CONFIG.ARENA_HEIGHT = ARENA0.h;
        this.release();
    }

    /** Libera las imágenes (un mapa precargado que al final no se usó). */
    release() {
        this.nbrs = null;
        for (const b of this.chunks.values()) b?.close?.();
        for (const b of this.sheets) b?.close?.();
    }
}

// ------------------------------------------------------------------ mundo de la Historia
/**
 * Misiones del Acto I (nombres y pasos de string.tbl en español). `giver` las encarga, `rewarder` (si no, `giver`)
 * da la recompensa; `after`: misión que debe estar hecha antes de que se encargue esta.
 */
export const QUESTS = {
    1: {
        name: 'Guarida del mal',
        giver: 'akara',
        order: ['active', 'den', 'cleared', 'done'],
        steps: { active: 'Busca la guarida en el yermo de las afueras del campamento de las arpías.', den: 'Mata a todos los monstruos de la Guarida.', cleared: 'Vuelve con Akara a por tu recompensa.' }
    },
    2: {
        name: 'Cementerio de las hermanas',
        giver: 'kashya',
        order: ['active', 'cleared', 'done'],
        steps: { active: 'Busca a Cuervo Sangriento del Cementerio cerca de las Llanuras frías.', cleared: 'Vuelve con Kashya a por tu recompensa.' }
    },
    3: {
        name: 'Herramientas del comercio',
        giver: 'charsi',
        order: ['active', 'cleared', 'done'],
        steps: { active: 'Busca el Malaise Horádrico en los Barracones del monasterio. Ten cuidado con el herrero que lo protege.', cleared: 'Devuelve el Malaise Horádrico a Charsi.' }
    },
    4: {
        name: 'La búsqueda de Caín',
        giver: 'akara',
        after: 1,
        order: ['active', 'scroll', 'stones', 'tristram', 'cleared', 'done'],
        steps: {
            active: 'Ve al Bosque Oscuro, busca el árbol de Inifuss y recupera el pergamino de Inifuss.',
            scroll: 'Lleva el pergamino de Inifuss a Akara.',
            stones: 'Ve a las piedras de Cairn en el Campo Pedregoso, tócalas y cruza el portal a Tristán.',
            tristram: 'Encuentra y rescata a Deckard Caín.',
            cleared: 'Visita a Caín y Akara en el campamento de las arpías.'
        }
    },
    5: {
        name: 'La Torre olvidada',
        giver: null,
        order: ['active', 'done'],
        steps: { active: 'Busca la Torre del Pantano negro más allá del Bosque Oscuro y liquida a la Condesa del mal.' }
    },
    6: {
        name: 'Hermanas de la tortura',
        giver: 'cain',
        rewarder: 'warriv',
        order: ['active', 'cleared', 'done'],
        steps: { active: 'Encuentra el Cubil de Andariel en las profundidades de las Catacumbas del monasterio y mátala.', cleared: 'Regresa a Warriv para llevar la Caravana al este.' }
    }
};

// 0.9: Acto II (las claves siguen: 7–12; en los diálogos son las misiones 1–6 del acto)
QUESTS[7] = {
    act: 1,
    local: 1,
    name: 'Cubil de Radament',
    giver: 'atma',
    order: ['active', 'cleared', 'done'],
    steps: { active: 'Encuentra el Cubil de Radament en las cloacas de Lut Gholein y mata a Radament.', cleared: 'Pide la recompensa a Atma.' }
};
QUESTS[8] = {
    act: 1,
    local: 2,
    name: 'El bastón horádrico',
    giver: 'cain',
    rewarder: 'none', // se completa al poner el bastón en la Tumba de Tal Rasha
    order: ['active', 'parts', 'cube', 'cleared', 'done'],
    steps: {
        active: 'Enseña el pergamino a Caín en Lut Gholein.',
        parts: 'Busca el cubo en las Salas de la Muerte, bajo las Colinas Áridas. Busca la vara en el Cubil de Gusanos, bajo el Oasis Lejano. Busca el puño en el Templo de la Garra Viperina.',
        cube: 'Abre el Cubo Horádrico y combina el Bastón de los Reyes con el Amuleto de la Víbora.',
        cleared: 'Lleva el bastón a la Tumba de Tal Rasha.'
    }
};
QUESTS[9] = {
    act: 1,
    local: 3,
    name: 'Sol mancillado',
    giver: null,
    rewarder: 'drognan',
    order: ['active', 'cleared', 'done'],
    steps: { active: 'Destruye el altar de la serpiente en el Templo de la Garra Viperina, bajo el valle de las serpientes.', cleared: 'Habla con la gente de Lut Gholein.' }
};
QUESTS[10] = {
    act: 1,
    local: 4,
    name: 'Santuario arcano',
    giver: 'drognan',
    after: 9,
    rewarder: 'none', // se completa al leer el diario de Horazón
    order: ['active', 'sanct', 'done'],
    steps: { active: 'Busca dentro del palacio el Santuario Arcano.', sanct: 'Encuentra el Diario de Horazón.' }
};
QUESTS[11] = {
    act: 1,
    local: 5,
    name: 'El invocador',
    giver: null,
    rewarder: 'jerhyn',
    order: ['active', 'cleared', 'done'],
    steps: { active: 'Mata al Invocador.', cleared: 'Vuelve a la ciudad a por más información.' }
};
QUESTS[12] = {
    act: 1,
    local: 6,
    name: 'Las siete tumbas',
    giver: 'jerhyn',
    after: 11,
    order: ['active', 'duriel', 'cleared', 'done'],
    steps: { active: 'Encuentra la Tumba de Tal Rasha.', duriel: 'Mata a Duriel.', cleared: 'Habla con Jerhyn.' }
};
// 0.9: Acto III (13–18; en los diálogos, 1–6 del acto)
QUESTS[13] = { act: 2, local: 1, name: 'El tomo de Lam Esen', giver: 'alkor', order: ['active', 'cleared', 'done'], steps: { active: 'Busca el tomo de Lam Esen en los templos del bazar de Kurast.', cleared: 'Habla con Alkor.' } };
QUESTS[14] = {
    act: 2,
    local: 2,
    name: 'Voluntad de Khalim',
    giver: 'cain',
    rewarder: 'none', // se completa al aplastar la orbe impositora
    order: ['active', 'parts', 'cube', 'cleared', 'done'],
    steps: {
        active: 'Encuentra las reliquias de Khalim. Busca su ojo en la caverna de arañas.',
        parts: 'Reliquias de Khalim: ojo, cerebro, corazón y Rompecabezas.',
        cube: 'Abre el Cubo Horádrico y combina el Rompecabezas con el ojo, el cerebro y el corazón de Khalim.',
        cleared: 'Utiliza la voluntad de Khalim para aplastar a la orbe impositora.'
    }
};
QUESTS[15] = { act: 2, local: 3, name: 'Estilete de la vieja religión', giver: 'hratli', rewarder: 'ormus', order: ['active', 'cleared', 'done'], steps: { active: 'Busca el Gidbinn en la selva desolladora.', cleared: 'Devuelve el Gidbinn a Ormus.' } };
QUESTS[16] = {
    act: 2,
    local: 4,
    name: 'El pájaro dorado',
    giver: null,
    rewarder: 'none',
    order: ['active', 'meshif', 'bird', 'alkor', 'done'],
    steps: { active: 'Pregunta a Caín por la estatuilla de jade.', meshif: 'Enseña la estatuilla a Meshif.', bird: 'Pregunta a Caín por el pájaro dorado.', alkor: 'Da el pájaro dorado a Alkor.' }
};
QUESTS[17] = { act: 2, local: 5, name: 'El templo ennegrecido', giver: 'ormus', rewarder: 'cain', order: ['active', 'cleared', 'done'], steps: { active: 'Encuentra el templo ennegrecido en Travincal y mata al Gran Consejo.', cleared: 'Pide ayuda a Caín.' } };
QUESTS[18] = {
    act: 2,
    local: 6,
    name: 'El guardián',
    giver: 'ormus',
    after: 17,
    rewarder: 'none',
    order: ['active', 'durance', 'done'],
    steps: { active: 'Aplasta la orbe impositora con la voluntad de Khalim para abrir el camino a la represión de Mefisto.', durance: 'Busca a Mefisto en su represión y mátalo.' }
};
// 0.9.6: Acto IV (19–21) y Acto V (25–30)
QUESTS[19] = { act: 3, local: 1, name: 'El ángel caído', giver: 'tyrael', order: ['active', 'cleared', 'done'], steps: { active: 'Busca a Izual en las llanuras de la desesperación.', cleared: 'Pide la recompensa a Tyrael.' } };
QUESTS[20] = {
    act: 3,
    local: 3,
    name: 'Forja del Infierno',
    giver: null,
    after: 19,
    rewarder: 'none',
    order: ['active', 'done'],
    steps: { active: 'Lleva la piedra espiritual de Mefisto a la forja del Infierno, en el río de llamas, y destrúyela con el martillo.' }
};
QUESTS[21] = {
    act: 3,
    local: 2,
    name: 'Final del terror',
    giver: 'tyrael',
    after: 19,
    rewarder: 'none',
    order: ['active', 'seals', 'diablo', 'done'],
    steps: { active: 'Encuentra a Diablo en su santuario.', seals: 'Rompe los sellos del Santuario del Caos.', diablo: 'Mata a Diablo.' }
};
QUESTS[25] = { act: 4, local: 1, name: 'Asedio a Harrogath', giver: 'larzuk', order: ['active', 'cleared', 'done'], steps: { active: 'Mata a Shenk el Supervisor en las Colinas Sangrientas.', cleared: 'Pide la recompensa a Larzuk.' } };
QUESTS[26] = {
    act: 4,
    local: 2,
    name: 'Rescate en el monte Arreat',
    giver: 'qualkehk',
    order: ['active', 'cleared', 'done'],
    steps: { active: 'Busca a los soldados en las Tierras Altas Glaciales y libéralos.', cleared: 'Vuelve a Qual-Kehk a por tu recompensa.' }
};
QUESTS[27] = {
    act: 4,
    local: 3,
    name: 'Prisión de hielo',
    giver: 'malah',
    rewarder: 'malah',
    order: ['active', 'malah', 'potion', 'cleared', 'done'],
    steps: { active: 'Busca a Anya bajo el pasaje cristalino junto al río helado.', malah: 'Habla con Malah.', potion: 'Utiliza la poción que te dio Malah para descongelar a Anya.', cleared: 'Pide tu recompensa a Malah.' }
};
QUESTS[28] = { act: 4, local: 4, name: 'Traición de Harrogath', giver: 'anya', after: 27, order: ['active', 'cleared', 'done'], steps: { active: 'Lleva el portal de Anya al templo de Nihlathak y mata a Nihlathak.', cleared: 'Habla con Anya.' } };
QUESTS[29] = {
    act: 4,
    local: 5,
    name: 'Rito del paso',
    giver: 'qualkehk',
    after: 26,
    rewarder: 'none',
    order: ['active', 'altar', 'done'],
    steps: { active: 'Viaja por el camino de los Antiguos hasta la cima del monte Arreat.', altar: 'Derrota a los tres Antiguos sin salir del monte Arreat.' }
};
QUESTS[30] = { act: 4, local: 6, name: 'Víspera de destrucción', giver: null, after: 29, rewarder: 'none', order: ['active', 'baal', 'done'], steps: { active: 'Vence a los esbirros de Baal en el Trono de la Destrucción.', baal: 'Mata a Baal en la cámara de la Piedra del Mundo.' } };
/** Reliquias de Khalim. */
export const KHALIM = { eye: 'OJO DE KHALIM', brain: 'CEREBRO DE KHALIM', heart: 'CORAZÓN DE KHALIM', flail: 'ROMPECABEZAS DE KHALIM' };
/** 0.99.7: recetas de misión del Cubo Horádrico (como en cubemain.txt). */
export const CUBE_QUESTS = [
    { id: 'staff', q: 8, name: 'Bastón horádrico', ins: 'Bastón de los Reyes + Amuleto de la Víbora', made: 'EL CUBO FORJA EL BASTÓN HORÁDRICO' },
    { id: 'will', q: 14, name: 'Voluntad de Khalim', ins: 'Rompecabezas de Khalim + Ojo + Cerebro + Corazón de Khalim', made: 'EL CUBO FORJA LA VOLUNTAD DE KHALIM' },
    { id: 'cow', name: 'Portal al nivel secreto de la vaca', ins: 'Pierna de Wirt + Tomo de portal', made: 'SE ABRE EL PORTAL AL NIVEL SECRETO DE LA VACA' }
];
/** Piezas del bastón horádrico (cofres y altar). */
export const PARTS = { cube: 'CUBO HORÁDRICO', shaft: 'BASTÓN DE LOS REYES', amulet: 'AMULETO DE LA VÍBORA' };
for (const q of Object.keys(QUESTS)) {
    QUESTS[q].act = QUESTS[q].act || 0;
    QUESTS[q].local = QUESTS[q].local || Number(q);
}

/** Jefes propios de la Historia (los demás vienen del Acto I del survivor). */
export const STORY_BOSSES = {
    b_countess: { id: 'b_countess', name: 'La Condesa', base: 'hunter', hp: 1700, speed: 105, damage: 30, exp: 900, size: 20, minions: ['ghost', 4], affixes: ['fire'], quote: '', res: { fire: 50, cold: 50 } },
    b_bloodwitch: { id: 'b_bloodwitch', name: 'Bloodwitch la Salvaje', base: 'huntress', hp: 1900, speed: 120, damage: 34, exp: 1000, size: 20, minions: ['huntress', 4], affixes: ['fast'], quote: '', res: { pois: 30 } },
    b_frozenstein: { id: 'b_frozenstein', name: 'Frozenstein', base: 'horror', hp: 5200, speed: 85, damage: 70, exp: 4000, size: 24, minions: ['horror', 5], affixes: ['cold'], quote: '', res: { cold: 75 } },
    b_vizier: { id: 'b_vizier', name: 'Gran Visir del Caos', base: 'doom', hp: 6000, speed: 100, damage: 80, exp: 5000, size: 22, minions: ['doom', 4], affixes: ['fire'], quote: '', res: { fire: 50 } },
    b_deseis: { id: 'b_deseis', name: 'Lord De Seis', base: 'doom', hp: 6500, speed: 105, damage: 85, exp: 5000, size: 22, minions: ['doom', 4], affixes: ['strong'], quote: '', res: { cold: 50 } },
    b_infector: { id: 'b_infector', name: 'Infector de Almas', base: 'venom', hp: 7000, speed: 110, damage: 90, exp: 5500, size: 24, minions: ['venom', 4], affixes: ['fast'], quote: '', res: { ltng: 50 } },
    b_sarina: { id: 'b_sarina', name: 'Sarina la Doncella Guerrera', base: 'zealot', hp: 3000, speed: 110, damage: 46, exp: 1700, size: 20, minions: ['zealot', 4], affixes: ['fast'], quote: '', res: { fire: 30, cold: 30 } },
    b_fangskin: { id: 'b_fangskin', name: 'Fangskin', base: 'viper', hp: 2600, speed: 110, damage: 42, exp: 1400, size: 22, minions: ['viper', 5], affixes: ['ltng'], quote: '', res: { ltng: 75, pois: 50 } }
};
ENEMY_SPRITES.b_frozenstein = { tok: 'f0', scale: 1.35, tint: 'hue-rotate(160deg) saturate(1.4) brightness(1.15)' };
ENEMY_SPRITES.b_vizier = { tok: 'UM', scale: 1.3, tint: 'hue-rotate(-30deg) saturate(1.6)' };
ENEMY_SPRITES.b_deseis = { tok: 'UM', scale: 1.3, tint: 'hue-rotate(200deg) saturate(1.5)' };
ENEMY_SPRITES.b_infector = { tok: 'DM', scale: 1.3, tint: 'hue-rotate(80deg) saturate(1.6)' };
ENEMY_SPRITES.b_sarina = { tok: 'ZZ', scale: 1.3, tint: 'hue-rotate(200deg) saturate(1.6)' };
ENEMY_SPRITES.b_bloodwitch = { tok: 'PW', scale: 1.3, tint: 'hue-rotate(-40deg) saturate(1.7)' };
ENEMY_SPRITES.b_fangskin = { tok: 'SD', scale: 1.35, tint: 'hue-rotate(70deg) saturate(1.6) brightness(1.1)' };
// 0.99.9: Gran Consejo (los tres), oleadas de Baal, Pindleskin y el Rey de las vacas
Object.assign(STORY_BOSSES, {
    b_geleb: { id: 'b_geleb', name: 'Geleb, Dedo ardiente', base: 'zealot', hp: 3200, speed: 110, damage: 50, exp: 2200, size: 20, minions: ['zealot', 4], affixes: ['fire'], quote: '', res: { fire: 75 } },
    b_toorc: { id: 'b_toorc', name: 'Toorc, Puño de hielo', base: 'zealot', hp: 3200, speed: 110, damage: 50, exp: 2200, size: 20, minions: ['cantor', 4], affixes: ['cold'], quote: '', res: { cold: 75 } },
    b_colenzo: { id: 'b_colenzo', name: 'Colenzo el Aniquilador', base: 'shaman', hp: 5500, speed: 100, damage: 60, exp: 4000, size: 20, minions: ['fallen', 8], affixes: ['fire', 'fast'], quote: '', res: { fire: 75 } },
    b_achmel: { id: 'b_achmel', name: 'Achmel el Maldito', base: 'mummy', hp: 6500, speed: 90, damage: 70, exp: 4500, size: 22, minions: ['mummy', 6], affixes: ['cursed', 'strong'], quote: '', res: { pois: 75 } },
    b_bartuc: { id: 'b_bartuc', name: 'Bartuc el Sanguinario', base: 'zealot', hp: 7000, speed: 110, damage: 80, exp: 5000, size: 22, minions: ['zealot', 6], affixes: ['ltng'], quote: '', res: { ltng: 75 } },
    b_ventar: { id: 'b_ventar', name: 'Ventar el Impío', base: 'venom', hp: 8000, speed: 105, damage: 90, exp: 5500, size: 24, minions: ['venom', 4], affixes: ['fast', 'strong'], quote: '', res: { fire: 50 } },
    b_lister: { id: 'b_lister', name: 'Lister el Atormentador', base: 'minion', hp: 9500, speed: 100, damage: 100, exp: 7000, size: 26, minions: ['minion', 6], affixes: ['strong', 'cursed'], quote: '', res: { fire: 50, cold: 50 } },
    b_pindle: { id: 'b_pindle', name: 'Pindleskin', base: 'horde', hp: 6000, speed: 110, damage: 80, exp: 5000, size: 22, minions: ['horde', 6], affixes: ['fire', 'fast', 'cursed'], quote: '', res: { pois: 75, fire: 75 } },
    b_cowking: { id: 'b_cowking', name: 'El Rey de las vacas', base: 'bovine', hp: 4000, speed: 110, damage: 60, exp: 3000, size: 22, minions: ['bovine', 6], affixes: ['ltng', 'cursed'], quote: '', res: { ltng: 75 } }
});
ENEMY_SPRITES.a1_bovine = { tok: 'EC', scale: 1 };
ENEMY_SPRITES.b_cowking = { tok: 'EC', scale: 1.3, tint: 'brightness(1.25) saturate(1.4)' };
ENEMY_SPRITES.b_geleb = { tok: 'ZZ', scale: 1.25, tint: 'hue-rotate(-30deg) saturate(1.8)', act: 3 };
ENEMY_SPRITES.b_toorc = { tok: 'ZZ', scale: 1.25, tint: 'hue-rotate(180deg) saturate(1.6)', act: 3 };
ENEMY_SPRITES.b_colenzo = { tok: 'fs', scale: 1.4, tint: 'hue-rotate(250deg) saturate(1.6)' };
ENEMY_SPRITES.b_achmel = { tok: 'MM', scale: 1.3, tint: 'hue-rotate(90deg) saturate(1.4)', act: 2 };
ENEMY_SPRITES.b_bartuc = { tok: 'ZZ', scale: 1.3, tint: 'hue-rotate(-50deg) saturate(2) brightness(0.9)', act: 3 };
ENEMY_SPRITES.b_ventar = { tok: 'DM', scale: 1.3, tint: 'hue-rotate(40deg) saturate(1.6)', act: 4 };
ENEMY_SPRITES.b_lister = { tok: 'xx', scale: 1.35, tint: 'hue-rotate(-20deg) saturate(1.7) brightness(1.1)', act: 5 };
ENEMY_SPRITES.b_pindle = { tok: 're', scale: 1.3, tint: 'hue-rotate(160deg) saturate(1.5) brightness(1.2)', act: 5 };
/** Las cinco oleadas del Trono de la Destrucción (como D2). */
const BAAL_WAVES = [
    ['b_colenzo', 'shaman', 6],
    ['b_achmel', 'mummy', 6],
    ['b_bartuc', 'zealot', 6],
    ['b_ventar', 'venom', 4],
    ['b_lister', 'minion', 6]
];
const COUNCIL = ['b_council', 'b_geleb', 'b_toorc'];
ENEMY_SPRITES.b_countess = { tok: 'cr', scale: 1.3, tint: 'hue-rotate(-30deg) saturate(1.8) brightness(0.9)' };

/** Áreas del Acto I. field = campo del survivor (zona del Acto I fija); map = mapa real de D2 (DS1). */
export const AREAS = {
    town: { kind: 'map', maps: ['townE1'], name: 'CAMPAMENTO DE LAS PÍCARAS', music: 'town1', lvl: 0, town: true, exit: { edge: 'E', to: 'bloodmoor' } },
    bloodmoor: { kind: 'field', maps: ['o_bloodmoor'], name: 'PÁRAMO DE SANGRE', zone: 0, lvl: 0, music: 'wild', prev: 'town', next: 'coldplains', marks: [{ img: 'den_entrance', x: 1950, y: 620, hole: [255, 95], to: 'den', label: 'GUARIDA DEL MAL' }] },
    coldplains: { kind: 'field', maps: ['o_coldplains'], name: 'CAMPO FRÍO', zone: 1, lvl: 150, music: 'wild', prev: 'bloodmoor', next: 'stony', marks: [{ hole: true, x: 1850, y: 420, to: 'burial', label: 'CEMENTERIO' }] },
    stony: { kind: 'field', maps: ['o_stony'], name: 'CAMPO PEDREGOSO', zone: 3, lvl: 300, music: 'wild', prev: 'coldplains', next: 'darkwood', marks: [{ stones: true, x: 1350, y: 760, label: 'PIEDRAS DE CAIRN' }] },
    darkwood: { kind: 'field', maps: ['o_darkwood'], name: 'BOSQUE OSCURO', zone: 1, lvl: 380, music: 'wild', prev: 'stony', next: 'marsh', marks: [{ obj: 'IT', x: 1700, y: 650, act: 'inifuss', label: 'ÁRBOL DE INIFUSS' }] },
    marsh: { kind: 'field', maps: ['o_marsh'], name: 'PANTANO NEGRO', zone: 2, lvl: 480, music: 'wild', prev: 'darkwood', next: 'tamoe', marks: [{ img: 'tower_entrance', x: 1900, y: 560, hole: [330, 520], to: 'tower', label: 'TORRE OLVIDADA' }, { obj: 'TT', x: 1350, y: 1050, act: 'tome', label: 'TOMO MOHOSO' }] },
    tamoe: { kind: 'field', maps: ['o_tamoe'], name: 'TIERRAS ALTAS DE TAMOE', zone: 4, lvl: 600, music: 'monastery', prev: 'marsh', next: null, marks: [{ hole: true, x: 2150, y: 800, to: 'barracks', label: 'MONASTERIO' }] },
    den: { kind: 'map', maps: ['den1', 'den2'], name: 'GUARIDA DEL MAL', lvl: 60, music: 'caves', back: 'bloodmoor', pool: { fallen: 4, zombie: 3, quill: 2, shaman: 1 }, packs: 16, boss: { id: 'b_corpsefire', preset: 46 }, clearQuest: 1 },
    burial: { kind: 'map', maps: ['graveyard'], name: 'CEMENTERIO', lvl: 250, music: 'crypt', back: 'coldplains', pool: { skeleton: 3, zombie: 3, ghost: 1, skarcher: 2 }, packs: 7, boss: { id: 'b_bloodraven', preset: 12 } },
    tower: { kind: 'map', maps: ['tower'], name: 'TORRE OLVIDADA', lvl: 540, music: 'crypt', back: 'marsh', pool: { ghost: 3, skeleton: 3, skarcher: 2, goat: 1 }, packs: 10, boss: { id: 'b_countess', at: 'end' } },
    barracks: { kind: 'map', maps: ['barracks'], name: 'BARRACONES', lvl: 660, music: 'monastery', back: 'tamoe', pool: { hunter: 3, archer: 2, goat: 2, brute: 1 }, packs: 12, boss: { id: 'b_smith', at: 'special:Forge' }, next: { to: 'jail', at: 'special:Next', label: 'PRISIÓN' } },
    // 0.99.10: Prisión, Catedral y dos niveles de Catacumbas, como en D2
    jail: { kind: 'map', maps: ['jail'], name: 'PRISIÓN', lvl: 700, music: 'monastery', back: 'barracks', pool: { hunter: 3, archer: 2, ghost: 2, skeleton: 2 }, packs: 12, next: { to: 'cathedral', at: 'end', label: 'CATEDRAL' } },
    cathedral: { kind: 'map', maps: ['cathedral'], name: 'CATEDRAL', lvl: 740, music: 'monastery', back: 'jail', pool: { ghost: 2, hunter: 2, skarcher: 2, goat: 1 }, packs: 6, next: { to: 'catacombs', at: 'far', label: 'CATACUMBAS' } },
    catacombs: { kind: 'map', maps: ['catacombs'], name: 'CATACUMBAS', lvl: 780, music: 'crypt', back: 'cathedral', pool: { ghost: 2, hunter: 3, archer: 2, skeleton: 2 }, packs: 12, next: { to: 'catacombs2', at: 'end', label: 'CATACUMBAS: NIVEL 2' } },
    catacombs2: { kind: 'map', maps: ['catacombs2'], name: 'CATACUMBAS: NIVEL 2', lvl: 840, music: 'crypt', back: 'catacombs', pool: { ghost: 2, hunter: 3, archer: 2, skeleton: 2 }, packs: 12, next: { to: 'lair', at: 'end', label: 'CUBIL DE ANDARIEL' } },
    // ---- Acto II (act: 1). exit = salida del pueblo andando por un borde; warps = trampillas del DS1 (losetas especiales)
    town2: { act: 1, kind: 'map', maps: ['lutW'], name: 'LUT GHOLEIN', music: 'town2', lvl: 0, town: true, exit: { edge: 'W', to: 'rockywaste' }, warps: [{ main: 2, to: 'sewers', label: 'CLOACAS' }, { main: 3, to: 'sewers', label: 'CLOACAS' }, { main: 4, to: 'harem', label: 'PALACIO', need: 10 }] },
    rockywaste: { act: 1, kind: 'field', maps: ['o_rockywaste'], name: 'ARENAS ROCOSAS', zone: 0, lvl: 0, music: 'desert', prev: 'town2', next: 'dryhills', marks: [] },
    dryhills: { act: 1, kind: 'field', maps: ['o_dryhills'], name: 'COLINAS ÁRIDAS', zone: 0, lvl: 150, music: 'desert', prev: 'rockywaste', next: 'faroasis', marks: [{ hole: true, x: 1900, y: 600, to: 'halls', label: 'SALAS DE LA MUERTE' }] },
    faroasis: { act: 1, kind: 'field', maps: ['o_faroasis'], name: 'OASIS LEJANO', zone: 1, lvl: 300, music: 'desert', prev: 'dryhills', next: 'lostcity', marks: [{ hole: true, x: 1850, y: 720, to: 'maggot', label: 'CUBIL DE GUSANOS' }] },
    lostcity: { act: 1, kind: 'field', maps: ['o_lostcity'], name: 'CIUDAD PERDIDA', zone: 2, lvl: 420, music: 'valley', prev: 'faroasis', next: 'valley', marks: [] },
    valley: { act: 1, kind: 'field', maps: ['o_valley'], name: 'VALLE DE LAS SERPIENTES', zone: 4, lvl: 520, music: 'valley', prev: 'lostcity', next: null, marks: [{ hole: true, x: 1900, y: 650, to: 'viper', label: 'TEMPLO DE LA GARRA VIPERINA' }] },
    canyon: { act: 1, kind: 'field', maps: ['o_canyon'], name: 'CAÑÓN DE LOS MAGOS', zone: 4, lvl: 680, music: 'valley', prev: null, next: null, marks: [], tombs: [[420, 420], [900, 300], [1450, 360], [1950, 450], [600, 1150], [1250, 1250], [1850, 1120]] },
    harem: { act: 1, kind: 'map', maps: ['harem'], name: 'HARÉN DEL PALACIO', lvl: 450, music: 'harem', back: 'town2', startWarp: 0, pool: { raider: 3, bat: 2, blunder: 1 }, packs: 3, next: { to: 'cellar', at: 'warp:2', label: 'SÓTANO DEL PALACIO' } },
    cellar: { act: 1, kind: 'map', maps: ['cellar'], name: 'SÓTANO DEL PALACIO', lvl: 500, music: 'harem', back: 'harem', startWarp: 1, pool: { raider: 3, bat: 2, blunder: 2, vampire: 1 }, packs: 8, next: { to: 'sanctuary', at: 'warp:2', label: 'SANTUARIO ARCANO', portal: 'ay' } },
    sanctuary: { act: 1, kind: 'map', maps: ['sanct1', 'sanct2'], name: 'SANTUARIO ARCANO', lvl: 560, music: 'sanctuary', back: 'cellar', pool: { vampire: 2, bat: 2, unraveler: 2, mummy: 1 }, packs: 10, boss: { id: 'b_summoner', at: 'special:Summoner' } },
    truetomb: { act: 1, kind: 'map', maps: ['ttomb1', 'ttomb2'], name: 'TUMBA DE TAL RASHA', lvl: 760, music: 'tombs', back: 'canyon', pool: { unraveler: 3, mummy: 2, scarab: 2, blunder: 1 }, packs: 10, orifice: 'special:Talrasha' },
    duriel: { act: 1, kind: 'map', maps: ['duriel'], name: 'CUBIL DE DURIEL', lvl: 900, music: 'tombs', back: 'truetomb', pool: { unraveler: 1 }, packs: 0, boss: { id: 'b_duriel', preset: 19 } },
    halls: { act: 1, kind: 'map', maps: ['halls1'], name: 'SALAS DE LA MUERTE', lvl: 240, music: 'tombs', back: 'dryhills', pool: { mummy: 3, scarab: 2, bat: 2, raider: 1 }, packs: 12, next: { to: 'halls2', at: 'end', label: 'SALAS DE LA MUERTE: NIVEL 2' } },
    halls2: { act: 1, kind: 'map', maps: ['halls2'], name: 'SALAS DE LA MUERTE: NIVEL 2', lvl: 280, music: 'tombs', back: 'halls', pool: { mummy: 3, scarab: 2, bat: 2, raider: 1 }, packs: 12, boss: { id: 'b_bloodwitch', at: 'special:Cube' }, chest: { part: 'cube', at: 'special:Cube' } },
    maggot: { act: 1, kind: 'map', maps: ['maggot1'], name: 'CUBIL DE GUSANOS', lvl: 360, music: 'lair', back: 'faroasis', pool: { maggot: 4, swarm: 2, scarab: 2 }, packs: 10, next: { to: 'maggot2', at: 'end', label: 'CUBIL DE GUSANOS: NIVEL 2' } },
    maggot2: { act: 1, kind: 'map', maps: ['maggot2'], name: 'CUBIL DE GUSANOS: NIVEL 2', lvl: 400, music: 'lair', back: 'maggot', pool: { maggot: 4, swarm: 2, scarab: 2 }, packs: 10, boss: { id: 'b_coldworm', at: 'special:Tight Spot' }, chest: { part: 'shaft', at: 'special:Tight Spot' } },
    viper: { act: 1, kind: 'map', maps: ['viper'], name: 'TEMPLO DE LA GARRA VIPERINA', lvl: 620, music: 'tombs', back: 'valley', pool: { viper: 4, mummy: 2, unraveler: 1 }, packs: 5, boss: { id: 'b_fangskin', preset: 47 }, altar: 23 },
    sewers: { act: 1, kind: 'map', maps: ['sewer3', 'sewer5'], name: 'CLOACAS DE LUT GHOLEIN', lvl: 200, music: 'sewer', back: 'town2', pool: { mummy: 3, raider: 2, bat: 2, scarab: 1 }, packs: 12, boss: { id: 'b_radament', preset: 18 } },
    lair: { kind: 'map', maps: ['lair'], name: 'CUBIL DE ANDARIEL', lvl: 900, music: 'monastery', back: 'catacombs2', pool: { hunter: 3, archer: 2 }, packs: 4, boss: { id: 'b_andariel', preset: 9 } },
    tristram: { kind: 'map', maps: ['tristram'], name: 'TRISTÁN', lvl: 420, music: 'tristram', back: 'stony', pool: { zombie: 3, skeleton: 2, goat: 1, fallen: 2 }, packs: 10, boss: { id: 'b_griswold', at: 'far' }, cage: true }
};
// ---- Acto III (act: 2)
Object.assign(AREAS, {
    town3: { act: 2, kind: 'map', maps: ['town3'], name: 'MUELLES DE KURAST', music: 'town3', lvl: 0, town: true, exit: { edge: 'N', to: 'spiderforest' } },
    spiderforest: { act: 2, kind: 'field', maps: ['o_spiderforest'], name: 'BOSQUE DE ARAÑAS', zone: 0, lvl: 0, music: 'jungle', prev: 'town3', next: 'greatmarsh', marks: [{ hole: true, x: 1850, y: 600, to: 'spidercav', label: 'CAVERNA DE ARAÑAS' }] },
    greatmarsh: { act: 2, kind: 'field', maps: ['o_greatmarsh'], name: 'GRAN PANTANO', zone: 1, lvl: 150, music: 'jungle', prev: 'spiderforest', next: 'flayerjungle', marks: [] },
    flayerjungle: { act: 2, kind: 'field', maps: ['o_flayerjungle'], name: 'SELVA DESOLLADORA', zone: 2, lvl: 300, music: 'jungle', prev: 'greatmarsh', next: 'lowerkurast', marks: [{ hole: true, x: 1900, y: 520, to: 'flayerdun', label: 'MAZMORRA DE LOS DESOLLADORES' }, { obj: 'ga', x: 1150, y: 1050, act: 'gidbinn', label: 'ALTAR DEL GIDBINN' }] },
    lowerkurast: { act: 2, kind: 'field', maps: ['o_lowerkurast'], name: 'KURAST INFERIOR', zone: 3, lvl: 420, music: 'kurast', prev: 'flayerjungle', next: 'bazaar', marks: [] },
    bazaar: { act: 2, kind: 'field', maps: ['o_bazaar'], name: 'BAZAR DE KURAST', zone: 3, lvl: 480, music: 'kurast', prev: 'lowerkurast', next: 'upperkurast', marks: [{ hole: true, x: 1700, y: 480, to: 'temple', label: 'TEMPLO EN RUINAS' }, { hole: true, x: 900, y: 1150, to: 'ksewer', label: 'CLOACAS DE KURAST' }] },
    upperkurast: { act: 2, kind: 'field', maps: ['o_upperkurast'], name: 'KURAST SUPERIOR', zone: 3, lvl: 540, music: 'kurast', prev: 'bazaar', next: 'causeway', marks: [] },
    causeway: { act: 2, kind: 'field', maps: ['o_causeway'], name: 'LA CALZADA DE KURAST', zone: 4, lvl: 600, music: 'kurast', prev: 'upperkurast', next: null, marks: [{ hole: true, x: 2000, y: 700, to: 'travincal', label: 'TRAVINCAL' }] },
    spidercav: { act: 2, kind: 'map', maps: ['spidercav'], name: 'CAVERNA DE ARAÑAS', lvl: 120, music: 'spider', back: 'spiderforest', pool: { spider: 4, jhunter: 1 }, packs: 8, boss: { id: 'b_sszark' }, chest: { part: 'eye', at: 'cell:24,8', set: 'khalim' } },
    flayerdun: { act: 2, kind: 'map', maps: ['flayer1'], name: 'MAZMORRA DE LOS DESOLLADORES', lvl: 340, music: 'kurastsewer', back: 'flayerjungle', pool: { fetish: 4, fshaman: 2, blow: 2 }, packs: 12, next: { to: 'flayerdun2', at: 'end', label: 'MAZMORRA: NIVEL 2' } },
    flayerdun2: { act: 2, kind: 'map', maps: ['flayer2'], name: 'MAZMORRA DE LOS DESOLLADORES: NIVEL 2', lvl: 380, music: 'kurastsewer', back: 'flayerdun', pool: { fetish: 4, fshaman: 2, blow: 2 }, packs: 12, boss: { id: 'b_endugu', at: 'special:Next' }, chest: { part: 'brain', at: 'special:Next', set: 'khalim' } },
    ksewer: { act: 2, kind: 'map', maps: ['ksewer1'], name: 'CLOACAS DE KURAST', lvl: 480, music: 'kurastsewer', back: 'bazaar', pool: { thorn: 2, bonefetish: 2, mummy: 2 }, packs: 10, next: { to: 'ksewer2', at: 'end', label: 'CLOACAS: NIVEL 2' } },
    ksewer2: { act: 2, kind: 'map', maps: ['ksewer2'], name: 'CLOACAS DE KURAST: NIVEL 2', lvl: 520, music: 'kurastsewer', back: 'ksewer', pool: { thorn: 2, bonefetish: 2, mummy: 2 }, packs: 10, chest: { part: 'heart', at: 'special:Chest', set: 'khalim' } },
    temple: { act: 2, kind: 'map', maps: ['temple'], name: 'TEMPLO EN RUINAS', lvl: 520, music: 'kurast', back: 'bazaar', pool: { zealot: 3, cantor: 1 }, packs: 3, boss: { id: 'b_sarina', preset: 31 }, tome: true },
    travincal: { act: 2, kind: 'map', maps: ['travincal'], name: 'TRAVINCAL', lvl: 640, music: 'kurast', back: 'causeway', pool: { zealot: 3, cantor: 2, bonefetish: 2 }, packs: 10, boss: { id: 'b_council', preset: 33 }, extra: [{ id: 'b_geleb', at: 'boss' }, { id: 'b_toorc', at: 'boss' }], orb: 21 },
    durance: { act: 2, kind: 'map', maps: ['durance1'], name: 'PRISIÓN DEL ODIO', lvl: 740, music: 'kurastsewer', back: 'travincal', pool: { bonefetish: 3, vampire: 2, blunder: 2, cantor: 2 }, packs: 12, next: { to: 'durance2', at: 'special:Next', label: 'PRISIÓN DEL ODIO: NIVEL 2' } },
    durance2: { act: 2, kind: 'map', maps: ['durance2'], name: 'PRISIÓN DEL ODIO: NIVEL 2', lvl: 800, music: 'kurastsewer', back: 'durance', pool: { bonefetish: 3, vampire: 2, blunder: 2, cantor: 2 }, packs: 12, next: { to: 'mephisto', at: 'special:Next', label: 'PRISIÓN DE MEFISTO' } },
    mephisto: { act: 2, kind: 'map', maps: ['mephisto'], name: 'PRISIÓN DE MEFISTO', lvl: 900, music: 'kurastsewer', back: 'durance2', startWarp: 3, pool: { cantor: 2, zealot: 2 }, packs: 3, boss: { id: 'b_mephisto', preset: 22 } }
});
// ---- Acto IV (act: 3) y Acto V (act: 4)
Object.assign(AREAS, {
    town4: { act: 3, kind: 'map', maps: ['town4'], name: 'FORTALEZA DEL PANDEMÓNIUM', music: 'town4', lvl: 0, town: true, warps: [{ xy: [1440, 1290], to: 'steppes', label: 'ESTEPAS EXTERIORES' }] },
    steppes: { act: 3, kind: 'field', maps: ['o_steppes'], name: 'ESTEPAS EXTERIORES', zone: 0, lvl: 0, music: 'mesa', prev: 'town4', next: 'plains', marks: [] },
    plains: { act: 3, kind: 'field', maps: ['o_plains'], name: 'LLANURAS DE LA DESESPERACIÓN', zone: 1, lvl: 200, music: 'mesa', prev: 'steppes', next: 'damned', marks: [], boss: { id: 'b_izual', x: 1700, y: 600, q: 19 } },
    damned: { act: 3, kind: 'field', maps: ['o_damned'], name: 'CIUDAD DE LOS CONDENADOS', zone: 2, lvl: 400, music: 'mesa', prev: 'plains', next: 'river', marks: [] },
    river: { act: 3, kind: 'field', maps: ['o_river'], name: 'RÍO DE LLAMAS', zone: 3, lvl: 550, music: 'mesa', prev: 'damned', next: null, marks: [{ obj: 'ux', x: 1500, y: 650, act: 'forge', label: 'FORJA DEL INFIERNO' }, { hole: true, x: 2050, y: 900, to: 'chaos', label: 'SANTUARIO DEL CAOS' }], boss: { id: 'b_hephasto', x: 1650, y: 760, q: 20 } },
    chaos: { act: 3, kind: 'map', maps: ['chaos'], name: 'SANTUARIO DEL CAOS', lvl: 800, music: 'diablo', back: 'river', start: [36, 88], pool: { venom: 3, doom: 3, finger: 2, vile: 2 }, packs: 10, seals: true },
    town5: { act: 4, kind: 'map', maps: ['town5'], name: 'HARROGATH', music: 'xtown', lvl: 0, town: true, exit: { edge: 'W', to: 'foothills' }, warps: [] },
    foothills: { act: 4, kind: 'field', maps: ['o_foothills'], name: 'COLINAS SANGRIENTAS', zone: 0, lvl: 0, music: 'siege', prev: 'town5', next: 'highlands', marks: [], boss: { id: 'b_shenk', x: 1800, y: 700, q: 25 } },
    highlands: { act: 4, kind: 'field', maps: ['o_highlands'], name: 'TIERRAS ALTAS GLACIALES', zone: 1, lvl: 150, music: 'siege', prev: 'foothills', next: 'plateau', marks: [{ obj: 'GI', x: 700, y: 500, act: 'prison', label: 'SOLDADOS PRESOS' }, { obj: 'GI', x: 1300, y: 1150, act: 'prison', label: 'SOLDADOS PRESOS' }, { obj: 'GI', x: 1900, y: 550, act: 'prison', label: 'SOLDADOS PRESOS' }] },
    plateau: { act: 4, kind: 'field', maps: ['o_plateau'], name: 'MESETA DE ARREAT', zone: 2, lvl: 300, music: 'siege', prev: 'highlands', next: 'tundra', marks: [{ hole: true, x: 1900, y: 650, to: 'anya', label: 'PASAJE CRISTALINO' }] },
    tundra: { act: 4, kind: 'field', maps: ['o_tundra'], name: 'TUNDRA HELADA', zone: 3, lvl: 450, music: 'icecaves', prev: 'plateau', next: 'ancients', marks: [] },
    ancients: { act: 4, kind: 'field', maps: ['o_ancients'], name: 'CAMINO DE LOS ANTIGUOS', zone: 4, lvl: 600, music: 'icecaves', prev: 'tundra', next: null, marks: [{ hole: true, x: 2000, y: 700, to: 'summit', label: 'CIMA DEL ARREAT' }] },
    anya: { act: 4, kind: 'map', maps: ['anya'], name: 'RÍO HELADO', lvl: 380, music: 'icecaves', back: 'plateau', pool: { horror: 3, yeti: 2, succubus: 2 }, packs: 10, boss: { id: 'b_frozenstein', preset: 46 }, anya: 46 },
    // 0.99.10: Templo de Nihlathak (Pindleskin), Salones de la Angustia y del Dolor y Salones de Vaught
    ntemple: { act: 4, kind: 'map', maps: ['ntemple'], name: 'TEMPLO DE NIHLATHAK', lvl: 460, music: 'xtemple', back: 'town5', pool: { horde: 2 }, packs: 3, boss: { id: 'b_pindle' }, next: { to: 'anguish', at: 'far', label: 'SALONES DE LA ANGUSTIA' } },
    anguish: { act: 4, kind: 'map', maps: ['anguish'], name: 'SALONES DE LA ANGUSTIA', lvl: 480, music: 'xtemple', back: 'ntemple', pool: { horde: 3, defiler: 2, bloodlord: 2, witch: 1 }, packs: 12, next: { to: 'pain', at: 'far', label: 'SALONES DEL DOLOR' } },
    pain: { act: 4, kind: 'map', maps: ['pain'], name: 'SALONES DEL DOLOR', lvl: 500, music: 'xtemple', back: 'anguish', pool: { horde: 3, defiler: 2, bloodlord: 2, witch: 1 }, packs: 12, next: { to: 'nihl', at: 'far', label: 'SALONES DE VAUGHT' } },
    nihl: { act: 4, kind: 'map', maps: ['nihl'], name: 'SALONES DE VAUGHT', lvl: 520, music: 'xtemple', back: 'pain', pool: { horde: 3, defiler: 2, bloodlord: 2, witch: 1 }, packs: 12, boss: { id: 'b_nihlathak' } },
    summit: { act: 4, kind: 'map', maps: ['summit'], name: 'CIMA DEL ARREAT', lvl: 700, music: 'icecaves', back: 'ancients', pool: { horde: 1 }, packs: 0, ancientsAltar: true, next: { to: 'keep1', at: 'warp:1', label: 'FORTALEZA DE LA PIEDRA DEL MUNDO' } },
    // 0.99.10: los tres niveles de la Fortaleza de la Piedra del Mundo
    keep1: { act: 4, kind: 'map', maps: ['keep1'], name: 'FORTALEZA DE LA PIEDRA DEL MUNDO', lvl: 720, music: 'baal', back: 'summit', pool: { bloodlord: 3, witch: 2, minion: 2, imp: 2 }, packs: 12, next: { to: 'keep2', at: 'end', label: 'FORTALEZA: NIVEL 2' } },
    keep2: { act: 4, kind: 'map', maps: ['keep2'], name: 'FORTALEZA DE LA PIEDRA DEL MUNDO: NIVEL 2', lvl: 750, music: 'baal', back: 'keep1', pool: { bloodlord: 3, witch: 2, minion: 2, imp: 2 }, packs: 12, next: { to: 'keep3', at: 'end', label: 'FORTALEZA: NIVEL 3' } },
    keep3: { act: 4, kind: 'map', maps: ['keep3'], name: 'FORTALEZA DE LA PIEDRA DEL MUNDO: NIVEL 3', lvl: 780, music: 'baal', back: 'keep2', pool: { bloodlord: 3, witch: 2, minion: 2, imp: 2 }, packs: 12, next: { to: 'throne', at: 'end', label: 'TRONO DE LA DESTRUCCIÓN' } },
    throne: { act: 4, kind: 'map', maps: ['throne'], name: 'TRONO DE LA DESTRUCCIÓN', lvl: 800, music: 'baal', back: 'keep3', pool: { bloodlord: 3, witch: 3, horde: 2, defiler: 2, imp: 2 }, packs: 12, baalWaves: true },
    cow: { kind: 'map', maps: ['o_coldplains'], name: 'EL NIVEL SECRETO DE LA VACA', lvl: 900, music: 'wild', back: 'town', pool: { bovine: 1 }, packs: 26, boss: { id: 'b_cowking' } },
    wstone: { act: 4, kind: 'map', maps: ['wstone'], name: 'CÁMARA DE LA PIEDRA DEL MUNDO', lvl: 900, music: 'baal', back: 'throne', pool: { witch: 1 }, packs: 0, boss: { id: 'b_baal', preset: 33 } }
});
// las seis tumbas falsas del Cañón (comparten planos)
for (let i = 1; i <= 6; i++) AREAS['tomb' + i] = { act: 1, kind: 'map', maps: ['ftomb1', 'ftomb2'], name: 'TUMBA DE TAL RASHA', lvl: 720, music: 'tombs', back: 'canyon', pool: { unraveler: 3, mummy: 2, scarab: 2, blunder: 1 }, packs: 8 };
for (const a of Object.values(AREAS)) a.act = a.act || 0;
/** Experiencia para pasar del nivel L al siguiente: la del Survivor (50, ×1,2) y la de D2 (experience.txt). */
const survivorNext = (L) => {
    let n = 50;
    for (let i = 1; i < L; i++) n = Math.floor(n * 1.2);
    return n;
};
// experience.txt: la fila L es la experiencia total para pasar del nivel L al L+1 (fila 1 = 500)
const d2Next = (L) => {
    const a = d2ExpFor(L - 1);
    const b = d2ExpFor(L);
    return a !== null && b ? b - a : null;
};
/** Cambia la curva de experiencia conservando el progreso del nivel actual. */
function setExpCurve(p, curve) {
    p.expCurve = curve;
    const next = curve ? curve(p.level) : survivorNext(p.level);
    if (!next || next === p.expToNext) return;
    const f = p.expToNext > 0 ? Math.min(0.999, p.exp / p.expToNext) : 0;
    p.expToNext = next;
    p.exp = Math.floor(f * next);
}
/** 0.93: al jugar el Survivor con un personaje que venía de la Historia vuelve su curva de experiencia. */
export function survivorExpCurve(p) {
    if (p.expCurve === undefined && p.expToNext <= survivorNext(p.level) * 1.5) return;
    setExpCurve(p, null);
}

/** Pueblo de cada acto. */
export const TOWNS = ['town', 'town2', 'town3', 'town4', 'town5'];
const NEAR_EXIT = 95;
const FIELD_W = 2400;
const BOSS_LVL_PACK = 6; // cuenta del grupo del jefe en «monstruos restantes»

/** Punto de mundo de una subcelda del mapa. */
const subToWorld = (m, sx, sy) => [(m.meta.origin[0] + (sx - sy) * 16) * m.k, (m.meta.origin[1] + (sx + sy) * 8) * m.k];
const cellToWorld = (m, cx, cy) => [(m.meta.origin[0] + (cx - cy) * 80) * m.k, (m.meta.origin[1] + (cx + cy) * 40 + 40) * m.k];

/** 0.99.5: mercenarios de D2 por acto (Kashya, Greiz, Asheara, Qual-Kehk) y sus variantes. */
const MERCS = {
    rogue: { name: 'Pícara', tok: 'RG', hp: [70, 18], dm: [5, 1.6], speed: 120, sfx: 'bow', ranged: 'arrow',
        subs: { fire: { name: 'Flecha de fuego', mis: 'firearrow', el: 'fire' }, cold: { name: 'Flecha de frío', mis: 'coldarrow', el: 'cold', slow: 0.3 } } },
    guard: { name: 'Guardia del desierto', tok: 'GU', hp: [110, 26], dm: [7, 2.2], speed: 125, sfx: 'hit',
        subs: { prayer: { name: 'Plegaria', aura: 'prayer' }, defiance: { name: 'Desafío', aura: 'defiance' }, blessedaim: { name: 'Puntería bendita', aura: 'blessedaim' },
            thorns: { name: 'Espinas', aura: 'thorns' }, holyfreeze: { name: 'Congelación sagrada', aura: 'holyfreeze' }, might: { name: 'Poder', aura: 'might' } } },
    iron: { name: 'Lobo de Hierro', tok: 'IW', hp: [80, 20], dm: [8, 2.4], speed: 115, sfx: 'hit', ranged: 'firebolt',
        subs: { fire: { name: 'Fuego', mis: 'fireball', el: 'fire' }, cold: { name: 'Frío', mis: 'icebolt', el: 'cold', slow: 0.35 }, ltng: { name: 'Rayo', mis: 'chargedbolt', el: 'ltng' } } },
    barb: { name: 'Bárbaro', tok: '0A', hp: [140, 30], dm: [9, 2.8], speed: 130, sfx: 'hit',
        subs: { bash: { name: 'Golpe y Aturdir' } } }
};
const MERC_NPC = { kashya: 'rogue', greiz: 'guard', asheara: 'iron', qualkehk: 'barb' };
export { MERC_NPC };

/** 0.99.2: tu cadáver con el equipo puesto, donde caíste (como en D2): el héroe tendido, con su equipo. */
class HeroCorpse {
    constructor(c, tok) {
        Object.assign(this, { x: c.x, y: c.y, kind: 'wobj', act: 'corpse', state: 'nu', label: 'TU CADÁVER', c });
        this.anim = new LayeredAnimator(tok);
        if (c.look) this.anim.setLook?.(c.look);
        this.anim.dirVec = { x: 0.3, y: 1 };
        this.anim.play('dt', true);
    }
    set(m) {
        this.state = m;
    }
    update(dt) {
        if (!this.anim.done) this.anim.update(dt);
    }
    render(ctx) {
        this.anim.draw(ctx, this.x, this.y + 6, { filter: 'brightness(0.75) saturate(0.7)', fullTint: true });
    }
}

/** 0.99: puntos de viaje de D2 por acto (las áreas de cada uno que existen en el juego) y su sprite. */
const WAYPOINTS = [
    ['town', 'coldplains', 'stony', 'darkwood', 'marsh', 'catacombs'],
    ['town2', 'sewers', 'dryhills', 'halls', 'faroasis', 'lostcity', 'cellar', 'sanctuary', 'canyon'],
    ['town3', 'spiderforest', 'greatmarsh', 'flayerjungle', 'lowerkurast', 'bazaar', 'upperkurast', 'travincal', 'durance'],
    ['town4', 'damned', 'river'],
    ['town5', 'highlands', 'plateau', 'anya', 'nihl', 'tundra', 'ancients', 'wstone']
];
const WP_TOK = ['wn', 'wm', 'wz', 'yg', 'yy'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

/** 0.99.6: cofres, santuarios y pozos de D2 de cada acto (sprites originales). */
const EXTRAS = [
    { chest: ['q1', 'q3'], shrine: ['HS'], well: ['zw'] },
    { chest: ['q7', 'q9'], shrine: ['zd', 'zs'], well: ['zl'] },
    { chest: ['JC', 'jz'], shrine: ['jq', 'jy'], well: ['JH'] },
    { chest: ['cy', 'cx'], shrine: ['ia', 'ht'], well: ['ho'] },
    { chest: ['yp', '6a'], shrine: ['6r', '6s'], well: ['yv'] }
];
/** Santuarios de D2: efecto y duración (s) como el original. */
export const SHRINES = [
    { id: 'refill', name: 'de recarga' },
    { id: 'armor', name: 'de armadura', t: 96 },
    { id: 'combat', name: 'de combate', t: 96, mods: { damagePct: 2, arPct: 2 } },
    { id: 'resist', name: 'de resistencia', t: 144, mods: { resAll: 0.5 } },
    { id: 'skill', name: 'de habilidad', t: 96, mods: { allSkills: 2 } },
    { id: 'exp', name: 'de experiencia', t: 144, mods: { expPct: 0.5 } },
    { id: 'mana', name: 'de recarga de maná', t: 144, mods: { manaRegenPct: 4 } }
];

/** Objeto de D2 dibujado en el mundo (piedras, árbol, jaula, portal…). */
class WorldObj {
    constructor(tok, x, y, o = {}) {
        Object.assign(this, { tok, x, y, kind: 'wobj', state: 'nu', ...o });
        this.anim = new Animator('objects', tok);
        this.anim.play('nu');
    }
    set(mode) {
        if (this.state === mode) return;
        this.state = mode;
        this.anim.play(mode, mode === 'op', 1);
    }
    update(dt) {
        this.anim.update(dt);
        if (this.state === 'op' && !this.anim.busy) this.set('on');
    }
    render(ctx) {
        this.anim.draw(ctx, this.x, this.y, { blend: this.blend || null });
    }
}

/**
 * El Acto I de la Historia: campamento, campos (con las oleadas del survivor) y mapas reales de D2 con grupos que
 * despiertan al acercarte y sus jefes en su sitio. Portal al campamento, mercenaria de Kashya y las seis misiones.
 * Al morir se reaparece en el campamento (como en D2, sin perder la partida).
 */
export class StoryWorld {
    constructor(game) {
        this.game = game;
        this.area = null;
        this.def = null;
        this.map = null;
        this.marks = [];
        this.objs = [];
        this.state = {}; // por área: grupos, salidas…
        this.portal = null; // portal al campamento abierto {area, x, y}
        this.armed = false;
        this.busy = false;
        this.imgs = {};
        for (const n of ['den_entrance', 'tower_entrance']) loadBitmap(BASE + n + '.webp').then((b) => (this.imgs[n] = b));
        for (const t of ['S1', 'S2', 'S3', 'S4', 'S5', 'IT', 'GI', 'TT', 'HM', 'TP', 'PP', 'xk', 'za', 'HA', 'SJ', 'ay', 'ga', 'ab', '55', 'ux', '30', '31', '32', '33', '34', '2n', '4a', '4x']) loadSprite('objects', t);
        // portal al campamento (como el pergamino de D2): botón fuera del campamento y tecla B
        if (typeof document !== 'undefined') {
            const b = (this.portalBtn = document.createElement('button'));
            b.type = 'button';
            b.className = 'd2portal-btn';
            b.title = 'Portal al campamento (B)';
            b.appendChild(d2Label('Portal', 24));
            b.style.display = 'none';
            b.addEventListener('pointerdown', (e) => e.stopPropagation());
            safeTap(b, () => this.townPortal());
            // 1.0: en la columna de arriba a la derecha (debajo de la pausa y del contador de FPS): antes iba fijo y lo tapaba
            (document.getElementById('topRight') || document.getElementById('gameContainer') || document.body).appendChild(b);
            // 1.0: en el pueblo (zona segura) nada se usa solo al pasar: aviso «Usar …» que se toca (como hablar)
            const u = (this.useBtn = document.createElement('button'));
            u.type = 'button';
            u.className = 'd2talk-prompt d2use-prompt';
            u.style.display = 'none';
            u.addEventListener('pointerdown', (e) => e.stopPropagation());
            safeTap(u, () => this._useNear());
            (document.getElementById('gameContainer') || document.body).appendChild(u);
            this._key = (e) => {
                if ((e.key === 'b' || e.key === 'B') && game.state === 'playing' && !e.repeat) this.townPortal();
            };
            window.addEventListener('keydown', this._key);
        }
        this.guide = new QuestGuide(this);
        // 0.93: dificultad del D2 original: vida del héroe de D2 (×1), su tabla de experiencia y los valores de los monstruos
        this.d2 = false;
        if (game.rpg) {
            game.rpg.lifeScale = 1;
            game.rpg.recompute();
        }
        loadStoryStats().then(() => {
            if (!storyStatsReady()) return;
            this.d2 = true;
            if (game.player) setExpCurve(game.player, d2Next);
        });
        // 0.92: tocar una misión del seguimiento hace que la guía la siga
        this._tap = (e) => {
            const cv = game.canvas;
            if (!cv || game.state !== 'playing') return;
            const r = cv.getBoundingClientRect();
            const x = ((e.clientX - r.left) * CONFIG.CANVAS_WIDTH) / r.width;
            const y = ((e.clientY - r.top) * CONFIG.CANVAS_HEIGHT) / r.height;
            if (this.guide.tap(x, y)) e.stopPropagation();
        };
        game.canvas?.addEventListener('pointerdown', this._tap, true);
        this._syncAct(this.act);
        if (this.story.res10 && game.rpg && !game.rpg.questRes) {
            game.rpg.questRes = 0.1;
            game.rpg.recompute();
        }
        if (this.story.life20 && game.rpg && !game.rpg.questLife) {
            game.rpg.questLife = 20;
            game.rpg.recompute();
        }
        this.go(TOWNS[this.act] || 'town', null);
    }

    /** Acto de la Historia en que está el personaje (0 = Acto I). */
    get act() {
        return this.story.act || 0;
    }
    /** Los campos usan las zonas, el suelo y los monstruos del acto del survivor: que sea el mismo. */
    _syncAct(act) {
        const a1 = this.game.act1;
        if (!a1 || a1.act === act) return;
        const old = actTokens(a1.actData);
        a1.act = act;
        a1.zoneIdx = -1;
        a1._enterAct(actTokens(a1.actData), old);
    }
    /** Viaje entre pueblos (Warriv: «Ir al este» / «Ir al oeste»). */
    toAct(n) {
        const id = currentCharId();
        const c = id && getChar(id);
        if (!c || this.busy) return;
        updateChar(id, { story: { ...(c.story || {}), act: n } });
        this.portal = null;
        this.go(TOWNS[n], null);
    }

    /** Tiempo «equivalente» del área para el escalado y el nivel de los monstruos. */
    get areaT() {
        return this.def?.lvl || 0;
    }
    /** Sin oleadas del survivor (campamento y mapas). */
    get peaceful() {
        return this.def?.kind !== 'field';
    }

    // ------------------------------------------------------------ misiones
    get story() {
        // 1.0: antes se leía y parseaba la lista de personajes de localStorage en cada consulta (~1400 veces por
        // segundo); ahora se guarda hasta el siguiente guardado de personajes
        const id = currentCharId();
        const c = this._storyCache;
        if (c && c.v === charsVersion && c.id === id) return c.s;
        const s = getChar(id)?.story || { met: {}, gossip: {} };
        this._storyCache = { v: charsVersion, id, s };
        return s;
    }
    get qstate() {
        return this.story.q || {};
    }
    qIs(n, state) {
        const o = QUESTS[n].order;
        return o.indexOf(this.qstate[n]) >= o.indexOf(state);
    }
    /** Avanza la misión n a `state` (nunca hacia atrás). */
    quest(n, state, banner = true) {
        const id = currentCharId();
        const c = id && getChar(id);
        if (!c) return false;
        const st = c.story || { met: {}, gossip: {} };
        st.q = st.q || {};
        const order = QUESTS[n].order;
        if (st.q[n] && order.indexOf(st.q[n]) >= order.indexOf(state)) return false;
        st.q[n] = state;
        st.lastQ = n; // la guía sigue la última misión que avanzaste
        updateChar(id, { story: st });
        if (banner) {
            const step = QUESTS[n].steps[state];
            this.game.hud?.showBanner(QUESTS[n].name.toUpperCase() + (step ? ': ' + step.toUpperCase() : ''), '#ffd060', 3.5);
        }
        this.game.sfx?.play('levelup', 0.35);
        // 1.0: logros de la Historia al avanzar misiones
        try {
            this.game.achievements?.check(this.game);
            this.game._flushAchievementToasts?.();
        } catch {
            /* sin logros */
        }
        return true;
    }

    /** 1.0: condiciones de los logros de la Historia (data.js los consulta sin importar este módulo). */
    ach(k) {
        const s = this.story;
        switch (k) {
            case 'act1': return this.qIs(6, 'cleared');
            case 'act2': return this.qIs(12, 'cleared');
            case 'act3': return this.qIs(18, 'done');
            case 'act4': return this.qIs(21, 'done');
            case 'act5': return this.qIs(30, 'done');
            case 'council': return this.qIs(17, 'cleared');
            case 'quests': return Object.keys(QUESTS).every((n) => this.qstate[n] === 'done' || this.qIs(n, 'cleared'));
            case 'waypoints': return WAYPOINTS.every((a) => a.every((w) => (s.wps || []).includes(w)));
            case 'merc': return !!s.merc;
            default: return !!s[k]; // cowKing, pindle, totemUsed
        }
    }

    /** Piezas del bastón que ya tienes. */
    get parts() {
        return this.story.parts || {};
    }
    /** Coges una pieza: con las tres, el Cubo une el bastón horádrico. */
    takePart(part) {
        const id = currentCharId();
        const c = id && getChar(id);
        if (!c || this.parts[part]) return;
        const parts = { ...this.parts, [part]: true };
        updateChar(id, { story: { ...(c.story || {}), parts } });
        // bastón horádrico (8) o voluntad de Khalim (14)
        const [set, q] = KHALIM[part] ? [KHALIM, 14] : [PARTS, 8];
        this.game.hud?.showBanner(set[part], '#ffd060', 3);
        // 0.99.7: el cubo que encuentras en las Salas de la Muerte es tu Cubo Horádrico
        const rpg = this.game.rpg;
        if (part === 'cube' && rpg && !rpg.cubeOwned) ((rpg.cubeOwned = true), rpg.saveCube?.());
        this.quest(q, 'parts', false);
        // como D2: con todas las piezas, se combinan en el cubo (recetario: «Misiones»)
        if (Object.keys(set).every((k) => parts[k]))
            setTimeout(() => {
                this.quest(q, 'cube');
                this.game.hud?.showBanner('ABRE EL CUBO HORÁDRICO Y COMBINA LAS PIEZAS', '#ffd060', 3.5);
            }, 1800);
    }
    /** Partidas de antes de 0.99.7: si ya encontraste el cubo (o pasaste el bastón), es tuyo. */
    _ensureCube() {
        const rpg = this.game.rpg;
        if (rpg && !rpg.cubeOwned && (this.parts.cube || this.qIs(8, 'cleared'))) ((rpg.cubeOwned = true), rpg.saveCube?.());
    }
    /** 0.99.7: recetas de misión del Cubo (cubemain.txt): bastón horádrico y Voluntad de Khalim. */
    /** Estado de una receta de misión para el recetario: null = no se muestra; {ok, msg}. */
    cubeQuestState(r) {
        if (r.q) {
            const st = this.qstate[r.q];
            if (!st) return null;
            return { ok: st === 'cube', msg: this.qIs(r.q, 'cleared') ? 'Hecho' : 'Faltan piezas' };
        }
        // nivel de la vaca: como D2, tras matar a Baal y en el campamento de las Pícaras
        const leg = this._findLeg();
        if (!leg && !this.qIs(30, 'done')) return null;
        const why = !this.qIs(30, 'done') ? 'Tras vencer a Baal' : !leg ? 'Falta la pierna de Wirt' : this.supply('tp') <= 0 ? 'Falta el tomo de portal' : this.area !== 'town' ? 'En el campamento de las Pícaras' : this.cowOpen ? 'Ya está abierto' : null;
        return { ok: !why, msg: why || '' };
    }
    _findLeg() {
        const rpg = this.game.rpg;
        if (!rpg) return null;
        for (const loc of ['bag', 'cube', 'stash']) {
            const i = rpg[loc]?.findIndex((it) => it?.code === 'leg') ?? -1;
            if (i >= 0) return { loc, i };
        }
        return null;
    }
    cubeQuest(id) {
        const r = CUBE_QUESTS.find((x) => x.id === id);
        if (!r) return { ok: false, msg: '—' };
        this._ensureCube();
        if (!this.game.rpg?.cubeOwned) return { ok: false, msg: 'Necesitas el Cubo Horádrico' };
        const s = this.cubeQuestState(r);
        if (!s?.ok) return { ok: false, msg: s?.msg || 'Te faltan piezas' };
        if (!r.q) {
            // la pierna y el tomo entero se gastan (como D2)
            const rpg = this.game.rpg;
            const l = this._findLeg();
            rpg[l.loc][l.i] = null;
            rpg.version++;
            rpg.saveCube?.();
            this._st({ tp: 0 });
            this._tpLabel();
            this.cowOpen = true;
            this._cowPortal();
            this.game.sfx?.play('portal', 0.6);
            this.game.hud?.showBanner(r.made, '#ff6040', 3);
            return { ok: true, msg: 'Portal abierto' };
        }
        this.quest(r.q, 'cleared');
        this.game.sfx?.play('portal', 0.5);
        this.game.hud?.showBanner(r.made, '#ffd060', 3);
        return { ok: true, msg: 'Forjado: ' + r.name };
    }

    /** La guía sigue la misión n (al tocarla en el seguimiento). */
    setGuide(n) {
        const id = currentCharId();
        const c = id && getChar(id);
        if (!c) return;
        updateChar(id, { story: { ...(c.story || {}), guideQ: n } });
        this.game.hud?.showBanner('GUÍA: ' + QUESTS[n].name.toUpperCase(), '#ffe08a', 2);
    }
    /** Opciones → Guía de misión. */
    toggleGuide() {
        const s = this.game.save;
        if (!s?.settings) return;
        s.settings.questGuide = s.settings.questGuide === false;
        saveSave(s);
        this.game.hud?.showBanner('GUÍA DE MISIÓN: ' + (s.settings.questGuide ? 'ACTIVADA' : 'DESACTIVADA'), '#ffe08a', 2.2);
    }

    /** Aparece un jefe de misión en un punto (sellos, Diablo, Antiguos). */
    _spawnStory(id, x, y) {
        const a1 = this.game.act1;
        const bd = STORY_BOSSES[id] || a1?.bossDef(id);
        if (!bd || !a1) return;
        const { hpMult, dmgMult } = this.game._computeDifficultyMults();
        a1.spawnBoss(bd, hpMult, dmgMult, { x, y });
    }
    _sealBoss(id) {
        this.game.hud?.showBanner({ b_vizier: 'EL GRAN VISIR HA CAÍDO', b_deseis: 'LORD DE SEIS HA CAÍDO', b_infector: 'EL INFECTOR DE ALMAS HA CAÍDO' }[id], '#ff8040', 2.5);
    }

    /** Recompensas de D2 al entregar cada misión (las llama la conversación). */
    reward(n) {
        const g = this.game;
        const rpg = g.rpg;
        const msg = (t) => setTimeout(() => g.hud?.showBanner(t, '#ffd060', 3.2), 400);
        if (n === 1 && rpg) {
            rpg.skillPoints = (rpg.skillPoints || 0) + 1;
            msg('+1 PUNTO DE HABILIDAD');
        } else if (n === 2) {
            const id = currentCharId();
            const c = getChar(id);
            if (c) updateChar(id, { story: { ...(c.story || {}), merc: true } });
            this.ensureMerc();
            msg('KASHYA TE CEDE UNA PÍCARA');
        } else if (n === 3 && rpg) {
            // 0.99.4: como en D2: Charsi imbuye la pieza normal que elijas (en su tienda)
            const id = currentCharId();
            updateChar(id, { story: { ...this.story, imbueOwed: true } });
            msg('CHARSI IMBUIRÁ UNA PIEZA NORMAL QUE ELIJAS (EN SU TIENDA)');
        } else if (n === 4 && rpg) {
            const it = generateItem({ ilvl: rpg.level + 4, minRarity: 'magic', classId: rpg.classId, allow: (b, slot) => slot === 'ring' || b?.slot === 'ring' });
            if (it && rpg._put('bag', it) >= 0) msg('AKARA TE DA: ' + it.name.toUpperCase());
        } else if (n === 19 && rpg) {
            // como en D2: el alma de Izual concede dos puntos de habilidad; empieza la Forja del Infierno
            rpg.skillPoints = (rpg.skillPoints || 0) + 2;
            msg('+2 PUNTOS DE HABILIDAD');
        } else if (n === 20) {
            // la forja destruye la piedra espiritual de Mefisto y suelta gemas y runas
            for (let i = 0; i < 4; i++) g.lootDrops.push(new LootDrop(g.player.x + 40, g.player.y + 30, generateRune(20, Math.random, 2), { scatter: 110 }));
            msg('LA PIEDRA ESPIRITUAL DE MEFISTO SE HACE AÑICOS');
        } else if (n === 21) {
            msg('ACTO IV COMPLETADO');
            setTimeout(() => g.front?.playCine?.(['act4end']), 3500);
        } else if (n === 25 && rpg) {
            // 0.99.4: como en D2: Larzuk abre huecos en la pieza que elijas (en su tienda)
            const id = currentCharId();
            updateChar(id, { story: { ...this.story, larzukOwed: true } });
            msg('LARZUK ABRIRÁ HUECOS EN LA PIEZA QUE ELIJAS (EN SU TIENDA)');
        } else if (n === 26) {
            // Qual-Kehk: las runas Ral, Ort y Tal
            for (let i = 0; i < 3; i++) g.lootDrops.push(new LootDrop(g.player.x + 40, g.player.y + 30, generateRune(10, Math.random, 2), { scatter: 90 }));
            msg('QUAL-KEHK TE DA TRES RUNAS');
        } else if (n === 27 && rpg) {
            // pergamino de resistencia de Malah: +10 a todas las resistencias, para siempre
            const id = currentCharId();
            updateChar(id, { story: { ...this.story, res10: true } });
            rpg.questRes = 0.1;
            rpg.recompute();
            msg('+10 A TODAS LAS RESISTENCIAS');
        } else if (n === 28 && rpg) {
            const it = generateItem({ ilvl: rpg.level + 8, minRarity: 'rare', classId: rpg.classId, allow: lootFilter(rpg) });
            if (it && rpg._put('bag', it) >= 0) msg('ANYA TE DA: ' + it.name.toUpperCase());
        } else if (n === 29) {
            msg('LOS ANTIGUOS TE DEJAN PASAR');
        } else if (n === 30) {
            msg('¡HAS SALVADO SANTUARIO!');
            setTimeout(() => g.front?.playCine?.(['d2xout']), 4000);
        } else if (n === 6) {
            msg('ACTO I COMPLETADO');
            // como en D2: Warriv lleva la caravana al este, a Lut Gholein
            setTimeout(() => {
                g.front?.playCine?.(['act1end']);
                this.toAct(1);
            }, 3500);
        }
        else if (n === 13 && rpg) {
            rpg.statPoints = (rpg.statPoints || 0) + 5;
            msg('+5 PUNTOS DE ATRIBUTO');
        } else if (n === 15 && rpg) {
            const it = generateItem({ ilvl: rpg.level + 6, minRarity: 'magic', classId: rpg.classId, allow: (b, slot) => slot === 'ring' || b?.slot === 'ring' });
            if (it && rpg._put('bag', it) >= 0) msg('ORMUS TE DA: ' + it.name.toUpperCase());
        } else if (n === 16 && rpg) {
            // Poción de vida: +20 de vida para siempre
            const cid = currentCharId();
            updateChar(cid, { story: { ...this.story, life20: true } });
            rpg.questLife = 20;
            rpg.recompute();
            msg('POCIÓN DE VIDA: +20 DE VIDA');
        } else if (n === 18) {
            msg('ACTO III COMPLETADO');
            // como en D2: el portal de la sala de Mefisto lleva a la Fortaleza del Pandemónium
            setTimeout(() => {
                g.front?.playCine?.(['act3end']);
                this.toAct(3);
            }, 3500);
        } else if (n === 12) {
            msg('ACTO II COMPLETADO');
            setTimeout(() => g.front?.playCine?.(['act2end']), 3500);
        }
        if (rpg) {
            rpg.version++;
            g.rpgUI?.refreshHud?.(true);
        }
    }

    // ------------------------------------------------------------ áreas
    async go(area, from) {
        const g = this.game;
        if (this.busy) return;
        this.busy = true;
        const prev = this.area;
        // 0.97.5: el área nueva se prepara con la vieja aún en pantalla (antes: fundido a negro mientras cargaba)
        let next = null;
        if (AREAS[area]?.maps) {
            next = this._mapFor(area);
            g._areaLoading = true; // todo quieto mientras carga
            try {
                await next.prepare();
            } finally {
                g._areaLoading = false;
            }
        }
        this._dropPrefetch(next);
        g.talk?.closeSpeech?.();
        // 0.97.5: el mapa que dejas no se libera aún: puede quedar cosido como vecino del nuevo
        const old = this.map;
        const cross = this._cross;
        this._cross = null;
        if (!next) old?.dispose();
        this._old = next && old ? { area: prev, m: old } : null;
        this.map = null;
        g.story = null;
        g.enemies.length = 0;
        g.enemyProjectiles.length = 0;
        g.corpses.length = 0;
        if (AREAS[area]?.town && !AREAS[prev]?.town) this.townVisit = (this.townVisit || 0) + 1; // 0.99.3: tiendas nuevas
        this.area = area;
        const def = (this.def = AREAS[area]);
        this.armed = false;
        this.marks = [];
        this.objs = [];
        const p = g.player;
        const st = (this.state[area] = this.state[area] || {});
        if (def.kind === 'map') {
            this._syncAct(def.act);
            const m = next;
            g._restoredPos = !def.town || !!from;
            m.activate();
            this.map = m;
            if (def.town) {
                // trampillas del pueblo (Cloacas de Lut Gholein)
                for (const w of def.warps || []) {
                    if (w.need && !this.qstate[w.need]) continue; // los guardias no dejan pasar al palacio sin la misión
                    const sp = w.xy ? { x: w.xy[0], y: w.xy[1] } : m.meta.specials.find((q) => q.main === w.main);
                    if (!sp) continue;
                    const [x, y] = this._nearestFree(m, sp.x * m.k, sp.y * m.k + 40); // la del muelle cae en la escalera
                    this.marks.push({ x, y, to: w.to, label: w.label, hole: true, exit: true });
                }
                // Traición de Harrogath: el portal rojo de Anya lleva al templo de Nihlathak
                if (area === 'town5' && this.qstate[28] && this.qstate[28] !== 'done') {
                    const an = m.npcs.find((n) => n.def.id === 'anya');
                    if (an) {
                        const q = this._nearestFree(m, an.x + 150, an.y + 60);
                        const pp = new WorldObj('PP', q[0], q[1], { to: 'ntemple', label: 'TEMPLO DE NIHLATHAK', blend: 'lighter' });
                        pp.set('on');
                        pp.armed = from !== 'ntemple';
                        this.objs.push(pp);
                        if (from === 'ntemple') this._placeNear(m, q[0] + 110, q[1] + 80);
                    }
                }
                const back = from && this.marks.find((mk) => mk.to === from);
                if (from && from === def.exit?.to) this._placeAtEdge(m, def.exit.edge);
                else if (back) this._placeNear(m, back.x + 90, back.y + 70);
                else if (from) {
                    g._restoredPos = false;
                    m.placePlayer();
                }
                // portal de vuelta (si lo abriste fuera)
                if (this.portal) {
                    const tp = new WorldObj('TP', p.x + 90, p.y - 20, { to: this.portal.area, portal: true, label: 'PORTAL', blend: 'lighter' });
                    tp.set('on'); // 1.0: el sprite del portal no tiene modo quieto: sin esto solo se veía el nombre
                    this.objs.push(tp);
                }
            } else this._enterMap(m, def, st, from);
        } else if (next) {
            // 0.97.5: campo abierto como en D2 (mapa generado con los bordes, rellenos y salidas O/E), con las hordas
            this._syncAct(def.act);
            const m = next;
            g._restoredPos = true;
            m.activate();
            this.map = m;
            this._fieldMarks(this._mapMarks(m, def));
            const back = from && this.marks.find((mk) => mk.to === from);
            if (from === 'portal' && this.portal) [p.x, p.y] = [this.portal.x, this.portal.y];
            else if (from && from === def.next) this._placeAtEdge(m, this._edgeOf(def, 'next'));
            else if (back) this._placeNear(m, (back.tx ?? back.x) + 90, (back.ty ?? back.y) + 90);
            else this._placeAtEdge(m, this._edgeOf(def, 'prev'));
        } else {
            this._syncAct(def.act);
            // campo del survivor (arena normal)
            if (from === 'portal' && this.portal) [p.x, p.y] = [this.portal.x, this.portal.y];
            else if (from && from === def.next) [p.x, p.y] = [FIELD_W - 120, 800];
            else if (from && AREAS[from]?.kind === 'map' && AREAS[from].back === area) {
                const mk = def.marks.find((q) => q.to === from) || def.marks[0];
                [p.x, p.y] = [mk.x - 60, mk.y + 150];
            } else [p.x, p.y] = [120, 800];
            this._fieldMarks(def);
        }
        if (from === 'portal' && this.portal && def.kind === 'map' && !def.town) [p.x, p.y] = [this.portal.x, this.portal.y];
        if (from === 'portal' && !def.town) this.portal = null; // el portal se cierra al volver por él
        this._placeCorpses();
        this._ensureCube();
        this._wirt(def);
        this._cowPortal();
        this._tyraelTomb();
        if (this.map && !def.town) this._placeExtras(area);
        // 0.99: punto de viaje del área (y llegada junto a él si se viene por uno)
        if (this.map && this._wpAct(area) >= 0) {
            if (def.town) this._wpLearn(area); // el del pueblo se conoce al llegar
            const w = this._wpPos(area, def, this.map);
            if (w) {
                const o = new WorldObj(area === 'town' ? 'wp' : WP_TOK[this._wpAct(area)] || 'wp', w[0], w[1], { act: 'waypoint', label: 'PUNTO DE VIAJE' });
                o.set(this._wpKnown().includes(area) ? 'on' : 'nu');
                o.armed = from !== 'wp';
                this.objs.push(o);
                if (from === 'wp') this._placeNear(this.map, w[0] + 110, w[1] + 70);
            }
        }
        if (this.map && !cross) this._snapReach(this.map);
        // 0.97.5: cruce por un borde cosido: el héroe sigue donde estaba (en las coordenadas del área nueva)
        if (cross && cross.area === area && this.map) {
            // 1.0: el área que dejas queda cosida desde ya (sin esperar a _stitch): la cámara no salta ni se ve negro detrás
            if (old?.meta) this.map.nbrs = [{ area: prev, edge: null, theirs: null, m: old, dx: -cross.dx, dy: -cross.dy }];
            [p.x, p.y] = [cross.x - cross.dx, cross.y - cross.dy];
            if (this.map.blocked(p.x, p.y)) [p.x, p.y] = this._nearestFree(this.map, p.x, p.y); // los pasos no miden igual
            const cs = g._camSt;
            if (cs?.cx !== undefined) [cs.cx, cs.cy] = [cs.cx - cross.dx, cs.cy - cross.dy];
            this.armed = false;
        }
        g.story = this.map;
        for (const m of g.minions) [m.x, m.y] = [p.x + 40, p.y + 30];
        this.ensureMerc();
        g.music?.play(def.music);
        g.hud?.showBanner(def.name, '#c8b890', 2.4);
        if (this.portalBtn) this.portalBtn.style.display = def.town ? 'none' : '';
        this._tpLabel();
        g._updateCamera?.(cross ? 1e-4 : undefined); // 1.0: al cruzar sin «saltar» al jugador (el adelanto se conserva)
        this._stitch();
        // 0.97.5: se mantiene el último fotograma (sin negro) hasta tener el suelo que se ve al llegar
        if (this.map && !cross) {
            g._holdFrame = true;
            await Promise.race([this.map.warm(), new Promise((r) => setTimeout(r, 2500))]);
            g._holdFrame = false;
        }
        // al entrar: misiones que se activan solas
        if (area === 'den') this.quest(1, 'den');
        if (area === 'catacombs' && !this.qstate[6]) this.quest(6, 'active');
        if (area === 'tristram' && this.qstate[4] === 'stones') this.quest(4, 'tristram');
        if (area === 'travincal' && !this.qstate[17]) this.quest(17, 'active');
        if (area === 'chaos' && this.qstate[21] === 'active') this.quest(21, 'seals');
        if (area === 'river' && this.qIs(19, 'done') && !this.qstate[20]) this.quest(20, 'active');
        if (area === 'throne' && this.qIs(29, 'done') && !this.qstate[30]) this.quest(30, 'active');
        if (area === 'sanctuary') {
            this.quest(10, 'sanct');
            if (!this.qstate[11]) this.quest(11, 'active');
        }
        if (area === 'lostcity' && !this.qstate[9]) {
            this.quest(9, 'active');
            setTimeout(() => g.hud?.showBanner('EL SOL SE OSCURECE…', '#a08060', 3), 2600);
        }
        void prev;
        this.busy = false;
    }

    /** 0.97.5: el mapa de un área (el precargado si ya está). */
    _mapFor(area) {
        const def = AREAS[area];
        const st = (this.state[area] = this.state[area] || {});
        st.variant = st.variant || def.maps[Math.floor(Math.random() * def.maps.length)];
        const pre = this._pre;
        if (pre && pre.area === area && pre.m.name === st.variant) return pre.m;
        const nb = this.map?.nbrs?.find((q) => q.area === area && q.m.name === st.variant);
        if (nb) return nb.m;
        if (this._old?.area === area && this._old.m.name === st.variant) return this._old.m;
        return new StoryMap(this.game, st.variant, { act: def.act, cain: def.town && this.qIs(4, 'cleared'), anya: def.town && this.qIs(27, 'cleared') });
    }

    /** 0.97.5: sale por un borde; si el área de al lado está cosida, el héroe sigue andando sin corte. */
    _crossTo(to) {
        const nb = this.map?.nbrs?.find((q) => q.area === to && q.dx !== undefined);
        const p = this.game.player;
        if (nb) this._cross = { area: to, x: p.x, y: p.y, dx: nb.dx, dy: nb.dy };
        return this.go(to, this.area);
    }

    /** 0.97.5: borde de un campo hacia el área anterior o la siguiente. Los Actos II y V van hacia el oeste desde el
     *  pueblo (Lut Gholein y Harrogath salen por el O), así que ahí el anterior queda al E. */
    _edgeOf(def, which) {
        const west = def.act === 1 || def.act === 4;
        return (which === 'prev') !== west ? 'W' : 'E';
    }

    /** 0.97.5: punto del mundo en mitad del paso libre de un borde del mapa (subcelda del borde). */
    _gap(m, edge) {
        // 1.0: el paso de verdad (libre 10 subceldas hacia dentro: el puente del campamento, la puerta de Lut Gholein,
        // el hueco de los bosques del campo). Antes se usaba la mitad de todo lo libre del borde y el puente del
        // campamento quedaba frente a un muro del Páramo de Sangre.
        const deep = this._deepGap(m, edge);
        if (deep) return deep;
        const rows = m.coll;
        const W = m.meta.coll.w;
        const H = rows.length;
        const pts = [];
        if (edge === 'W' || edge === 'E') {
            const x = edge === 'W' ? 1 : W - 2;
            for (let y = 0; y < H; y++) if (!rows[y][x]) pts.push(y);
            if (!pts.length) return null;
            const y = pts[Math.floor(pts.length / 2)];
            return subToWorld(m, edge === 'W' ? 0 : W, y);
        }
        const y = edge === 'N' ? 1 : H - 2;
        for (let x = 0; x < W; x++) if (!rows[y][x]) pts.push(x);
        if (!pts.length) return null;
        const x = pts[Math.floor(pts.length / 2)];
        return subToWorld(m, x, edge === 'N' ? 0 : H);
    }

    _deepGap(m, edge) {
        const rows = m.coll;
        const W = m.meta.coll.w;
        const H = rows.length;
        const horiz = edge === 'W' || edge === 'E';
        const n = horiz ? H : W;
        const free = (i, d) => (horiz ? !rows[i]?.[edge === 'W' ? d : W - 1 - d] : !rows[edge === 'N' ? d : H - 1 - d]?.[i]);
        const runs = [];
        let s = -1;
        for (let i = 0; i <= n; i++) {
            const ok = i < n && [1, 3, 6, 10].every((d) => free(i, d));
            if (ok && s < 0) s = i;
            if (!ok && s >= 0) (runs.push([s, i - 1]), (s = -1));
        }
        if (!runs.length) return null;
        // en los campos, el paso que lleva a su entrada o salida (meta.start / meta.end); si no, el más ancho
        const md = m.meta;
        let want = null;
        if (md.start && md.end) {
            const edgePos = edge === 'W' || edge === 'N' ? 0 : horiz ? W : H;
            const pick = [md.start, md.end].reduce((a, b) => (Math.abs((horiz ? b[0] : b[1]) * 5 - edgePos) < Math.abs((horiz ? a[0] : a[1]) * 5 - edgePos) ? b : a));
            want = (horiz ? pick[1] : pick[0]) * 5 + 2;
        }
        let best = runs[0];
        let bd = Infinity;
        for (const r of runs) {
            const d = want === null ? -(r[1] - r[0]) : want < r[0] ? r[0] - want : want > r[1] ? want - r[1] : 0;
            if (d < bd) ((bd = d), (best = r));
        }
        const i = want !== null && want >= best[0] && want <= best[1] ? want : Math.round((best[0] + best[1]) / 2);
        return horiz ? subToWorld(m, edge === 'W' ? 0 : W, i) : subToWorld(m, i, edge === 'N' ? 0 : H);
    }

    /** 0.97.5: cose al mapa actual las áreas vecinas por sus bordes (se ven al otro lado y se cruza sin corte). */
    async _stitch() {
        const area = this.area;
        const def = this.def;
        const m = this.map;
        const OPP = { W: 'E', E: 'W', N: 'S', S: 'N' };
        const links = [];
        const theirEdge = (to, rel) => (AREAS[to].town ? AREAS[to].exit?.edge : this._edgeOf(AREAS[to], rel));
        if (m && def.town && def.exit && AREAS[def.exit.to]?.maps) links.push([def.exit.to, def.exit.edge, this._edgeOf(AREAS[def.exit.to], 'prev')]);
        if (m && def.kind === 'field' && def.maps) {
            if (def.prev && AREAS[def.prev]?.maps) links.push([def.prev, this._edgeOf(def, 'prev'), theirEdge(def.prev, 'next')]);
            if (def.next && AREAS[def.next]?.maps) links.push([def.next, this._edgeOf(def, 'next'), theirEdge(def.next, 'prev')]);
        }
        const keep = new Set([m]);
        const nbrs = [];
        if (m) m.nbrs = (m.nbrs || []).filter((q) => links.some((l) => l[0] === q.area)); // 1.0: sin un fotograma sin vecinos
        for (const [to, mine, theirs] of links) {
            if (OPP[mine] !== theirs) continue; // orientaciones que no encajan (los Muelles de Kurast salen por el N)
            const nm = this._mapFor(to);
            keep.add(nm);
            nbrs.push({ area: to, edge: mine, theirs, m: nm });
        }
        // lo que ya no hace falta se libera (el mapa que dejaste, si no es vecino; precargas viejas)
        const drop = [this._old?.m, ...(this._oldNbrs || [])].filter((q) => q && !keep.has(q));
        for (const q of new Set(drop)) q.release();
        this._old = null;
        this._oldNbrs = nbrs.map((q) => q.m);
        for (const nb of nbrs) {
            try {
                await nb.m.prepare();
            } catch {
                continue;
            }
            if (this.area !== area || this.map !== m) return;
            const a = this._gap(m, nb.edge);
            const b = this._gap(nb.m, nb.theirs);
            if (!a || !b) continue;
            nb.dx = a[0] - b[0];
            nb.dy = a[1] - b[1];
            m.nbrs = [...(m.nbrs || []).filter((q) => q.area !== nb.area), nb];
        }
    }

    /** 0.97.5: precarga el área a la que vas cuando te acercas a su salida. */
    _prefetch(area) {
        if (!area || !AREAS[area]?.maps || this._pre?.area === area || this.map?.nbrs?.some((q) => q.area === area)) return;
        this._dropPrefetch(null);
        const m = this._mapFor(area);
        this._pre = { area, m };
        m.prepare().catch(() => this._pre?.m === m && (this._pre = null));
    }

    _dropPrefetch(keep) {
        if (this._pre && this._pre.m !== keep) this._pre.m.release();
        this._pre = null;
    }

    /** Entrada a un mapa (calabozo o mapa único): posición, salida de vuelta, grupos, jefe y salida siguiente. */
    _enterMap(m, def, st, from) {
        const area = this.area;
        const p = this.game.player;
        const meta = m.meta;
        // jefe: por su marca del DS1, la sala final, una sala especial o lo más lejos de la entrada
        const bossAt = () => {
            const b = def.boss;
            if (!b) return null;
            if (b.preset !== undefined) {
                const o = meta.objects.find((q) => q.type === 1 && q.id === b.preset);
                if (o) return [o.x * m.k, o.y * m.k];
            }
            if (b.at === 'end' && meta.end) return cellToWorld(m, ...meta.end);
            if (b.at?.startsWith('special:') && meta.special?.[b.at.slice(8)]) return cellToWorld(m, ...meta.special[b.at.slice(8)]);
            return null;
        };
        // entrada: la sala de inicio del laberinto o, en mapas únicos, el punto libre más lejos del jefe
        let start = meta.start ? cellToWorld(m, ...meta.start) : null;
        const warp = (n) => {
            const sp = meta.specials.find((q) => q.main === n);
            return sp ? [sp.x * m.k, sp.y * m.k + 40] : null;
        };
        if (def.startWarp !== undefined) start = warp(def.startWarp) || start;
        if (def.start) start = cellToWorld(m, ...def.start);
        const free = this._freePoints(m);
        const bpos = bossAt();
        if (!start) {
            // lejos del jefe, pero rodeado de suelo (no en una esquina del mapa con medio campo en negro)
            const ref = bpos || [CONFIG.ARENA_WIDTH / 2, CONFIG.ARENA_HEIGHT / 2];
            const open = (q) => [[300, 0], [-300, 0], [0, 200], [0, -200]].every(([dx, dy]) => !m.blocked(q[0] + dx, q[1] + dy));
            const cand = free.filter(open);
            const pool = cand.length ? cand : free;
            start = pool.reduce((a, q) => (Math.hypot(q[0] - ref[0], q[1] - ref[1]) > Math.hypot(a[0] - ref[0], a[1] - ref[1]) ? q : a), pool[0]);
        }
        this._placeNear(m, start[0], start[1]);
        st.start = st.start || { x: p.x, y: p.y };
        if (from !== 'portal' && from !== def.next?.to) [p.x, p.y] = [st.start.x, st.start.y];
        this.marks.push({ x: st.start.x, y: st.start.y, to: def.back, label: 'SALIDA: ' + AREAS[def.back].name, exit: true });
        // salida siguiente (Barracones → Catacumbas → Cubil)
        if (def.next && (!def.ancientsAltar || this.qIs(29, 'done'))) {
            const n = def.next;
            const c = n.at === 'end' ? meta.end : n.at.startsWith('special:') ? meta.special?.[n.at.slice(8)] : null;
            const far = () => (st.far = st.far || this._farReach(m, st.start.x, st.start.y));
            const at = c ? cellToWorld(m, ...c) : n.at === 'far' ? far() : n.at.startsWith('warp:') ? warp(Number(n.at.slice(5))) : null;
            if (at) {
                const q = this._nearestFree(m, at[0], at[1]);
                // al Santuario Arcano se entra por el portal del sótano
                if (n.portal) this.objs.push(Object.assign(new WorldObj(n.portal, q[0], q[1], { to: n.to, label: n.label, blend: 'lighter' }), { armed: from !== n.to }));
                else this.marks.push({ x: q[0], y: q[1], to: n.to, label: n.label, exit: true, hole: true });
                if (from === n.to) [p.x, p.y] = this._nearestFree(m, q[0] + 110, q[1] + 70);
            }
        }
        // grupos de monstruos (una vez por partida) y el jefe
        if (!st.packs) {
            st.packs = [];
            // 1.0: solo donde se llega andando desde la entrada (antes caían grupos en zonas cerradas del mapa y la
            // Guarida del mal nunca quedaba limpia)
            const R = this._reach(m, st.start.x, st.start.y);
            const okAt = (x, y) => {
                const px = x / m.k - meta.origin[0];
                const py = y / m.k - meta.origin[1];
                const cx = Math.floor((py / 8 + px / 16) / 2);
                const cy = Math.floor((py / 8 - px / 16) / 2);
                return R.cells.length < 50 || (cx >= 0 && cy >= 0 && cx < R.W && R.seen[cy * R.W + cx] === 1);
            };
            const near = (x, y) => {
                if (okAt(x, y)) return [x, y];
                let best = null;
                let bd = Infinity;
                for (const c of R.cells) {
                    const sx = c % R.W;
                    const sy = (c / R.W) | 0;
                    const wx = (16 * (sx - sy) + meta.origin[0]) * m.k;
                    const wy = (8 * (sx + sy + 1) + meta.origin[1]) * m.k;
                    const d = (wx - x) ** 2 + (wy - y) ** 2;
                    if (d < bd) ((bd = d), (best = [wx, wy]));
                }
                return best || [x, y];
            };
            const pts = free.filter(([x, y]) => okAt(x, y)).sort(() => Math.random() - 0.5);
            for (const [x, y] of pts) {
                if (st.packs.length >= def.packs) break;
                if (Math.hypot(x - st.start.x, y - st.start.y) < 650) continue;
                if (st.packs.some((q) => Math.hypot(q.x - x, q.y - y) < 480)) continue;
                st.packs.push({ x, y, n: 4 + Math.floor(Math.random() * 4), done: false });
            }
            if (def.boss) {
                let bp = bpos;
                if (!bp) bp = st.far || this._farReach(m, st.start.x, st.start.y); // 0.99.10: lo más lejos que se llega andando
                const q = near(...this._nearestFree(m, bp[0], bp[1]));
                st.packs.push({ x: q[0], y: q[1], boss: def.boss.id, done: false });
                // 0.99.9: jefes que acompañan (el Gran Consejo junto a Ismail; Pindleskin a la entrada)
                for (const [i, x] of (def.extra || []).entries()) {
                    let r = q;
                    if (x.at === 'start') r = free.reduce((a, c) => (Math.abs(Math.hypot(c[0] - st.start.x, c[1] - st.start.y) - 700) < Math.abs(Math.hypot(a[0] - st.start.x, a[1] - st.start.y) - 700) ? c : a), free[0]);
                    else r = this._nearestFree(m, q[0] + (i ? -260 : 260), q[1] + 140);
                    r = near(r[0], r[1]);
                    st.packs.push({ x: r[0], y: r[1], boss: x.id, done: false });
                }
            }
        }
        // la jaula de Caín en Tristán (en el centro libre del pueblo)
        if (def.cage) {
            const c = this._nearestFree(m, (meta.w * m.k) / 2, (meta.h * m.k) / 2 + 200);
            const open = this.qIs(4, 'cleared');
            const o = new WorldObj('GI', c[0], c[1], { act: 'cage', label: open ? null : 'DECKARD CAÍN' });
            if (open) o.set('on');
            this.objs.push(o);
        }
        // cofres horádricos (Cubo, Bastón de los Reyes) junto al jefe que los guarda
        if (def.chest) {
            const at = def.chest.at;
            const c = at.startsWith('cell:') ? at.slice(5).split(',').map(Number) : meta.special?.[at.slice(8)];
            if (c) {
                const [x, y] = cellToWorld(m, ...c);
                const q = this._nearestFree(m, x + 110, y + 40);
                const kh = def.chest.set === 'khalim';
                const o = new WorldObj('xk', q[0], q[1], { act: 'chest', part: def.chest.part, label: kh ? 'COFRE' : 'COFRE HORÁDRICO' });
                if (this.parts[def.chest.part]) (o.set('on'), (o.label = null));
                this.objs.push(o);
            }
        }
        // Santuario del Caos: cinco sellos en los brazos; rotos todos, aparece Diablo en el pentagrama
        if (def.seals) {
            const open = this.story.seals || [];
            [[32, 8], [40, 11], [9, 34], [58, 31], [62, 40]].forEach(([cx, cy], i) => {
                const q = this._nearestFree(m, ...cellToWorld(m, cx, cy));
                const o = new WorldObj(['30', '31', '32', '33', '34'][i], q[0], q[1], { act: 'seal', seal: i, label: open.includes(i) ? null : 'SELLO' });
                if (open.includes(i)) o.set('on');
                this.objs.push(o);
            });
            this.heart = cellToWorld(m, 36, 36);
        }
        // Río helado: Anya congelada junto a Frozenstein
        if (def.anya !== undefined) {
            const a = meta.objects.find((q) => q.type === 1 && q.id === def.anya);
            if (a) {
                const q = this._nearestFree(m, a.x * m.k + 120, a.y * m.k + 60);
                const free = this.qIs(27, 'cleared');
                const o = new WorldObj('2n', q[0], q[1], { act: 'anya', label: free ? null : 'ANYA' });
                if (free) o.set('on');
                this.objs.push(o);
            }
        }
        // Cima del Arreat: el Altar de los Cielos despierta a los tres Antiguos
        if (def.ancientsAltar) {
            const st3 = meta.objects.filter((q) => q.type === 1 && q.id >= 24 && q.id <= 26);
            const cx = st3.length ? st3.reduce((a, q) => a + q.x, 0) / st3.length : meta.w / 2;
            const cy = st3.length ? st3.reduce((a, q) => a + q.y, 0) / st3.length : meta.h / 2;
            const q = this._nearestFree(m, cx * m.k, cy * m.k + 80);
            const o = new WorldObj('4a', q[0], q[1], { act: 'altar5', label: this.qIs(29, 'done') ? null : 'ALTAR DE LOS CIELOS' });
            if (this.qIs(29, 'altar')) o.set('on');
            this.objs.push(o);
            this.ancientsAt = st3.map((q2) => this._nearestFree(m, q2.x * m.k, q2.y * m.k));
        }
        // Trono de la Destrucción: el portal de Baal a la cámara de la Piedra del Mundo
        if (def.baalWaves && this.qIs(30, 'baal')) this._baalPortal(from);
        // Templo en ruinas: el tomo de Lam Esen
        if (def.tome) {
            const q = this._nearestFree(m, (meta.w * m.k) / 2, (meta.h * m.k) / 2 + 120);
            const o = new WorldObj('ab', q[0], q[1], { act: 'lamesen', label: this.qIs(13, 'cleared') ? null : 'TOMO DE LAM ESEN' });
            if (this.qIs(13, 'cleared')) o.set('on');
            this.objs.push(o);
        }
        // Travincal: la orbe impositora; aplastada, abre la Prisión del Odio
        if (def.orb !== undefined) {
            const a = meta.objects.find((q) => q.type === 1 && q.id === def.orb);
            if (a) {
                const q = this._nearestFree(m, a.x * m.k, a.y * m.k);
                const done = this.qIs(14, 'done');
                const o = new WorldObj('55', q[0], q[1], { act: 'orb', label: done ? null : 'ORBE IMPOSITORA' });
                if (done) (o.set('on'), this._openDurance(o, from));
                this.objs.push(o);
            }
        }
        // Tumba de Tal Rasha: el orificio del bastón y, tras ponerlo, el portal al Cubil de Duriel
        if (def.orifice) {
            const c = meta.special?.[def.orifice.slice(8)];
            if (c) {
                const q = this._nearestFree(m, ...cellToWorld(m, ...c));
                const o = new WorldObj('HA', q[0], q[1], { act: 'orifice', label: 'ORIFICIO' });
                this.objs.push(o);
                if (this.qIs(8, 'done')) ((o.label = null), o.set('on'), this._openDuriel(o, from));
            }
        }
        // Santuario Arcano: el diario de Horazón donde cayó el Invocador y el portal rojo al Cañón
        if (area === 'sanctuary' && this.story.summoner) {
            const j = st.journal || this._nearestFree(m, ...(meta.special?.Summoner ? cellToWorld(m, ...meta.special.Summoner) : [p.x, p.y]));
            this._journal(j[0] ?? j.x, j[1] ?? j.y);
        }
        // altar de la serpiente (Sol mancillado) con el Amuleto de la Víbora
        if (def.altar !== undefined) {
            const a = meta.objects.find((q) => q.type === 2 && q.id === def.altar);
            if (a) {
                const o = new WorldObj('za', a.x * m.k, a.y * m.k, { act: 'altar', label: 'ALTAR DE LA SERPIENTE' });
                if (this.parts.amulet) (o.set('on'), (o.label = null));
                this.objs.push(o);
            }
        }
        // el Malaise donde cayó el Herrero
        if (st.malus && !this.qIs(3, 'cleared')) this.objs.push(new WorldObj('HM', st.malus.x, st.malus.y, { act: 'malus', label: 'MALAISE HORÁDRICO' }));
    }

    _freePoints(m) {
        const rows = m.coll;
        const out = [];
        for (let y = 2; y < rows.length - 2; y += 4) for (let x = 2; x < rows[0].length - 2; x += 4) if (!rows[y][x] && !rows[y][x + 1] && !rows[y + 1][x]) out.push(subToWorld(m, x, y));
        return out;
    }
    _nearestFree(m, x, y) {
        for (let r = 0; r < 3000; r += 16) {
            for (let a = 0; a < 6.28; a += 0.35) {
                const px = x + Math.cos(a) * r;
                const py = y + Math.sin(a) * r;
                if (!m.blocked(px, py) && !m.blocked(px + 12, py) && !m.blocked(px, py + 12)) return [px, py];
            }
        }
        return [x, y];
    }
    _placeNear(m, x, y) {
        const p = this.game.player;
        [p.x, p.y] = this._nearestFree(m, x, y);
    }

    /** Vuelta del primer campo: junto al borde por el que se sale del pueblo (E: puente del campamento; W: desierto de Lut Gholein). */
    _placeAtEdge(m, edge) {
        const rows = m.coll;
        const W = m.meta.coll.w;
        if (edge === 'N' || edge === 'S') {
            const row = edge === 'N' ? 0 : rows.length - 1;
            const xs = [];
            for (let x = 0; x < W; x++) if (!rows[row][x]) xs.push(x);
            const sx = xs[Math.floor(xs.length / 2)] || W / 2;
            return this._placeNear(m, ...subToWorld(m, sx, edge === 'N' ? 14 : rows.length - 14));
        }
        const col = edge === 'W' ? 0 : W - 1;
        const ys = [];
        for (let y = 0; y < rows.length; y++) if (!rows[y][col]) ys.push(y);
        const sy = ys[Math.floor(ys.length / 2)] || rows.length / 2;
        this._placeNear(m, ...subToWorld(m, edge === 'W' ? 14 : W - 14, sy));
    }

    /** 0.97.5: las marcas del campo, en su bloque del mapa generado (el generador lo deja con hierba). */
    _mapMarks(m, def) {
        const marks = (def.marks || []).map((mk, i) => {
            const c = m.meta.special?.['m' + i];
            if (!c) return mk;
            const [x, y] = this._nearestFree(m, ...cellToWorld(m, ...c));
            return { ...mk, x, y };
        });
        // Cañón de los Magos: las siete tumbas, después de las marcas
        const n = marks.length;
        const tombs = def.tombs?.map((t, i) => {
            const c = m.meta.special?.['m' + (n + i)];
            return c ? this._nearestFree(m, ...cellToWorld(m, ...c)) : t;
        });
        // jefe del campo (Izual, Hefasto, Shenk): en su bloque, después de marcas y tumbas
        const bc = def.boss && m.meta.special?.['m' + (n + (def.tombs?.length || 0))];
        const boss = bc ? { ...def.boss, ...Object.fromEntries(['x', 'y'].map((k, i) => [k, this._nearestFree(m, ...cellToWorld(m, ...bc))[i]])) } : def.boss;
        return { ...def, marks, tombs, boss, _src: def };
    }

    /** Marcas de un campo: entradas, objetos de misión, Piedras de Cairn. */
    _fieldMarks(def) {
        for (const mk of def.marks || []) {
            if (mk.stones) {
                // cinco piedras en pentágono; tras tocarlas todas se abre el portal rojo a Tristán
                const done = this.qIs(4, 'tristram');
                ['S1', 'S2', 'S3', 'S4', 'S5'].forEach((t, i) => {
                    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
                    const o = new WorldObj(t, mk.x + Math.cos(a) * 170, mk.y + Math.sin(a) * 110, { act: 'stone' });
                    if (done) o.set('on');
                    this.objs.push(o);
                });
                this.cairn = mk;
                if (done) this._openTristram();
                this.marks.push({ x: mk.x, y: mk.y - 170, label: mk.label, labelOnly: true });
            } else if (mk.obj) {
                const o = new WorldObj(mk.obj, mk.x, mk.y, { act: mk.act, label: mk.label });
                if ((mk.act === 'inifuss' && this.qIs(4, 'scroll')) || (mk.act === 'tome' && this.qstate[5])) o.set('on');
                this.objs.push(o);
            } else {
                const x = mk.img ? mk.x + ((mk.hole[0] - (this.imgs[mk.img]?.width || 0) / 2) * D2_PX) : mk.x;
                const y = mk.img ? mk.y + ((mk.hole[1] - (this.imgs[mk.img]?.height || 0) / 2) * D2_PX) : mk.y;
                this.marks.push({ ...mk, tx: x, ty: y });
            }
        }
        if (def.tombs) {
            const id = currentCharId();
            const c = id && getChar(id);
            let t = this.story.trueTomb;
            if (t === undefined && c) {
                t = Math.floor(Math.random() * 7);
                updateChar(id, { story: { ...(c.story || {}), trueTomb: t } });
            }
            let j = 0;
            def.tombs.forEach(([x, y], i) => {
                const to = i === t ? 'truetomb' : 'tomb' + ++j;
                this.marks.push({ hole: true, x, y, tx: x, ty: y, to, label: i === t && this.qIs(10, 'done') ? '✶ TUMBA DE TAL RASHA ✶' : 'TUMBA DE TAL RASHA' });
            });
        }
        for (const o of this.objs) if (o.act === 'gidbinn' && this.qIs(15, 'cleared')) (o.set('on'), (o.label = null));
        for (const o of this.objs) if (o.act === 'prison' && (this.story.freed || []).includes(Math.round(o.x))) (o.set('on'), (o.label = null));
        // 0.9.6: jefes de misión en los campos (Izual, Hefasto, Shenk) mientras su misión siga abierta
        const fb = def.boss;
        const past = (n, st) => QUESTS[n].order.includes(st) && this.qIs(n, st);
        if (fb && !past(fb.q, 'cleared') && !past(fb.q, 'done') && !(fb.q === 20 && this.story.hephasto)) {
            const a1 = this.game.act1;
            const bd = a1?.bossDef(fb.id);
            if (bd)
                setTimeout(() => {
                    if (this.area !== this.areaOf(def._src || def)) return;
                    const { hpMult, dmgMult } = this.game._computeDifficultyMults();
                    a1.spawnBoss(bd, hpMult, dmgMult, { x: fb.x, y: fb.y });
                }, 1500);
        }
        if (def.prev) this.marks.push({ edge: 'left', label: '« ' + AREAS[def.prev].name });
        if (def.next) this.marks.push({ edge: 'right', label: AREAS[def.next].name + ' »' });
    }

    /** El diario de Horazón (tras matar al Invocador); leído, abre el portal rojo al Cañón de los Magos. */
    _journal(x, y) {
        if (this.objs.some((o) => o.act === 'journal')) return;
        const read = this.qIs(10, 'done');
        const o = new WorldObj('TT', x, y, { act: 'journal', label: read ? null : 'DIARIO DE HORAZÓN' });
        if (read) o.set('on');
        this.objs.push(o);
        if (read) this._canyonPortal(o);
    }
    _canyonPortal(o) {
        if (this.objs.some((q) => q.to === 'canyon')) return;
        const q = this._nearestFree(this.map, o.x + 140, o.y + 60);
        const pp = new WorldObj('PP', q[0], q[1], { to: 'canyon', label: 'CAÑÓN DE LOS MAGOS', blend: 'lighter' });
        pp.set('on');
        this.objs.push(pp);
    }
    _openDuriel(o, from) {
        if (this.objs.some((q) => q.to === 'duriel')) return;
        const q = this._nearestFree(this.map, o.x + 150, o.y + 70);
        const sj = new WorldObj('SJ', q[0], q[1], { to: 'duriel', label: 'CUBIL DE DURIEL', blend: 'lighter' });
        sj.set('on');
        sj.armed = from !== 'duriel';
        this.objs.push(sj);
        if (from === 'duriel') this._placeNear(this.map, q[0] + 110, q[1] + 80);
    }

    /** Portal rojo de Baal junto al trono (tras vencer a sus esbirros). */
    _baalPortal(from) {
        if (this.objs.some((q) => q.to === 'wstone')) return;
        const m = this.map;
        const t = m.meta.objects.find((q) => q.type === 1 && q.id === 28);
        const [x, y] = this._nearestFree(m, t ? t.x * m.k + 160 : this.game.player.x + 200, t ? t.y * m.k + 80 : this.game.player.y);
        const o = new WorldObj('4x', x, y, { to: 'wstone', label: 'CÁMARA DE LA PIEDRA DEL MUNDO' });
        o.set('on');
        o.armed = from !== 'wstone';
        this.objs.push(o);
        if (from === 'wstone') this._placeNear(m, x + 110, y + 80);
    }

    _openDurance(o, from) {
        if (this.marks.some((mk) => mk.to === 'durance')) return;
        const q = this._nearestFree(this.map, o.x + 160, o.y + 80);
        this.marks.push({ x: q[0], y: q[1], to: 'durance', label: 'PRISIÓN DEL ODIO', exit: true, hole: true, armed: from !== 'durance' });
        if (from === 'durance') this._placeNear(this.map, q[0] + 110, q[1] + 80);
    }

    _openTristram() {
        if (this.objs.some((o) => o.tok === 'PP')) return;
        const c = this.cairn;
        this.objs.push(new WorldObj('PP', c.x, c.y + 20, { to: 'tristram', label: 'PORTAL A TRISTÁN', blend: 'lighter' }));
        this.objs[this.objs.length - 1].set('on');
    }

    // ------------------------------------------------------------ 0.99.5: mercenarios de D2
    /** Mercenario contratado ({type, sub, dead}); el «true» de antes es la Pícara de Kashya. */
    get mercInfo() {
        const m = this.story.merc;
        return m === true ? { type: 'rogue', sub: 'fire' } : m || null;
    }
    _setMerc(m) {
        const id = currentCharId();
        if (id) updateChar(id, { story: { ...this.story, merc: m } });
    }
    ensureMerc() {
        const g = this.game;
        const info = this.mercInfo;
        if (!info || info.dead || !g.player) return;
        if (g.minions.some((m) => m.merc)) return;
        const T = MERCS[info.type] || MERCS.rogue;
        const S = T.subs[info.sub] || Object.values(T.subs)[0];
        const L = g.player.level || 1;
        const m = new Minion(T.tok, g.player.x + 50, g.player.y + 40, { hp: Math.round((T.hp[0] + L * T.hp[1]) * (S.hp || 1)), damage: T.dm[0] + L * T.dm[1], speed: T.speed, hitSfx: T.sfx, kindRoot: 'monsters' });
        if (T.ranged) {
            m.ranged = S.mis || T.ranged;
            m.rangedEl = S.el || 'phys';
        }
        if (S.slow) m.slowHit = S.slow;
        m.merc = true;
        m.mercAura = S.aura || null;
        m.L = L;
        m.tint = 'saturate(1.2)';
        g.minions.push(m);
        this._merc = m;
        if (m.mercAura) g.rpg?.recompute?.();
    }
    /** Cada fotograma: auras del Guardia del desierto y aviso si el mercenario muere (hay que resucitarlo en el pueblo). */
    _mercTick(dt) {
        const g = this.game;
        const m = this._merc;
        if (!m) return;
        if (m.dead || m.hp <= 0) {
            this._merc = null;
            if (m.mercAura) g.rpg?.recompute?.();
            const info = this.mercInfo;
            if (info && !info.dead) {
                this._setMerc({ ...info, dead: true });
                g.hud?.showBanner('TU MERCENARIO HA MUERTO - RESUCÍTALO EN EL PUEBLO', '#c03020', 3);
            }
            return;
        }
        const p = g.player;
        const a = m.mercAura;
        if (!a || !p) return;
        this._auraT = (this._auraT || 0) - dt;
        if (this._auraT > 0) return;
        this._auraT = 0.5;
        if (a === 'prayer') {
            p.heal?.(Math.max(1, p.maxHp * 0.01));
            m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.01);
        } else if (a === 'holyfreeze' || a === 'might' || a === 'defiance' || a === 'thorns' || a === 'blessedaim') {
            for (const e of g.enemies) {
                if (Math.hypot(e.x - m.x, e.y - m.y) > 300) continue;
                if (a === 'holyfreeze') e.applyStatus?.({ slow: 0.35, dur: 0.6 });
            }
        }
    }
    /** Bonificación del aura del Guardia para el héroe (la lee el RPG al recalcular). */
    mercAuraMods(mods) {
        const a = this._merc && !this._merc.dead ? this._merc.mercAura : null;
        const L = this._merc?.L || 1;
        if (a === 'might') mods.damagePct = (mods.damagePct || 0) + 0.2 + L * 0.005;
        if (a === 'defiance') mods.armor = (mods.armor || 0) + 5 + L * 1.5;
        if (a === 'blessedaim') mods.arPct = (mods.arPct || 0) + 0.3 + L * 0.01;
        if (a === 'thorns') mods.thornsFlat = (mods.thornsFlat || 0) + 10 + L * 2;
    }
    /** Menú de contratar (o resucitar) del PNJ de mercenarios de cada acto. */
    mercMenu(npc) {
        const g = this.game;
        const rpg = g.rpg;
        const info = this.mercInfo;
        const L = g.player?.level || 1;
        const choices = [];
        if (info?.dead) {
            const cost = Math.min(50000, 100 + L * L * 3);
            choices.push({
                label: 'Resucitar: ' + (MERCS[info.type]?.name || 'mercenario'),
                enabled: (rpg?.gold || 0) >= cost,
                note: cost + ' de oro',
                fn: () => {
                    rpg.gold -= cost;
                    rpg.version++;
                    this._setMerc({ ...info, dead: false });
                    this.ensureMerc();
                    g.hud?.showBanner('TU MERCENARIO VUELVE CONTIGO', '#ffd060', 2.5);
                }
            });
        }
        const type = MERC_NPC[npc];
        const T = MERCS[type];
        const cost = 150 + L * 60;
        for (const [k, S] of Object.entries(T.subs)) {
            choices.push({
                label: T.name + ' · ' + S.name,
                enabled: (rpg?.gold || 0) >= cost,
                note: cost + ' de oro' + (info && !info.dead ? ' · reemplaza al actual' : ''),
                fn: () => {
                    rpg.gold -= cost;
                    rpg.version++;
                    for (const m of g.minions) if (m.merc) m.dead = true;
                    g.minions = g.minions.filter((m) => !m.merc);
                    this._merc = null;
                    this._setMerc({ type, sub: k });
                    this.ensureMerc();
                    g.rpg?.recompute?.();
                    g.hud?.showBanner('CONTRATAS: ' + (T.name + ' - ' + S.name).toUpperCase(), '#ffd060', 2.5);
                }
            });
        }
        confirmD2({ title: 'MERCENARIOS', no: 'Cancelar', sfx: g.sfx, choices });
    }

    // ------------------------------------------------------------ portal y muerte
    /** Portal al campamento (como el pergamino de D2): vuelves por él al mismo sitio. */
    townPortal() {
        const g = this.game;
        if (this.busy || this.def?.town || !g.player) return;
        // 0.99.6: como D2, cada portal gasta un pergamino del tomo
        const tp = this.supply('tp');
        if (tp <= 0) return g.hud?.showBanner('NO TE QUEDAN PERGAMINOS DE PORTAL', '#c03020', 2.2);
        this._st({ tp: tp - 1 });
        this._tpLabel();
        this.portal = { area: this.area, x: g.player.x, y: g.player.y };
        g.sfx?.play('portal', 0.6);
        // 1.0: como D2, el portal se abre a tu lado (animación de apertura) y luego entras
        if (this._tpOpening) return;
        const o = new WorldObj('TP', g.player.x + 70, g.player.y - 20, { blend: 'lighter' });
        o.set('op');
        this.objs.push(o);
        this._tpOpening = true;
        const area = this.area;
        setTimeout(() => {
            this._tpOpening = false;
            if (this.area === area && !this.busy) this.go(TOWNS[this.act], 'portal');
        }, 650);
    }

    onDeath() {
        const p = this.game.player;
        p.dead = false;
        p.hp = p.maxHp;
        p.anim?.play('nu', true);
        this.game._dyingTimer = 0;
        if (p.maxMana) p.mana = p.maxMana;
        const g = this.game;
        // 0.99.5: tótem de inmortalidad: se gasta uno y vuelves al campamento con todo (sin cadáver ni pérdidas)
        const ti = g.rpg?.bag.findIndex((it) => it?.kind === 'totem') ?? -1;
        if (ti >= 0) {
            g.rpg.bag[ti] = null;
            g.rpg.version++;
            this._st({ totemUsed: true });
            g.rpg.recompute();
            const left = g.rpg.bag.filter((it) => it?.kind === 'totem').length;
            g.hud?.showBanner('EL TÓTEM DE INMORTALIDAD TE SALVA' + (left ? ' - QUEDAN ' + left : ''), '#ffd060', 3);
            g.sfx?.play('portal', 0.6);
            return this.go(TOWNS[this.act], 'death');
        }
        // 0.93: como en D2: pierdes oro y, en Pesadilla e Infierno, experiencia del nivel
        const lost = g.rpg ? Math.floor((g.rpg.gold || 0) * 0.1) : 0;
        if (lost) g.rpg.gold -= lost;
        const diff = g.act1?.diff || 0;
        if (diff && p.exp) p.exp = Math.max(0, p.exp - Math.floor(p.expToNext * [0, 0.05, 0.1][diff]));
        this.game.hud?.showBanner('HAS MUERTO' + (lost ? ' · -' + lost + ' DE ORO' : ''), '#c03020', 2.5);
        this._leaveCorpse();
        this.go(TOWNS[this.act], 'death');
    }

    // ------------------------------------------------------------ 0.99.2: el cadáver, como en D2
    /** El equipo puesto se queda en tu cadáver donde caíste; vuelves al pueblo sin él (la mochila y el cinturón, contigo). */
    _leaveCorpse() {
        const g = this.game;
        const rpg = g.rpg;
        const p = g.player;
        if (!rpg || !p || this.def?.town) return;
        const equip = {};
        for (const [s, it] of Object.entries(rpg.equip)) if (it) equip[s] = it;
        if (!Object.keys(equip).length) return;
        for (const s of Object.keys(equip)) rpg.equip[s] = null;
        rpg.version++;
        rpg.recompute();
        const look = p.look ? JSON.parse(JSON.stringify(p.look)) : null;
        const list = [...(this.story.corpses || []), { area: this.area, x: Math.round(p.x), y: Math.round(p.y), equip, look }];
        const cid = currentCharId();
        if (cid) updateChar(cid, { story: { ...this.story, corpses: list.slice(-3) } }); // D2 guarda varios; aquí los 3 últimos
        g.rpgUI?.refreshHud?.(true);
        setTimeout(() => g.hud?.showBanner('TU EQUIPO SE QUEDÓ EN TU CADÁVER: ' + (AREAS[this.area]?.name || ''), '#c03020', 4), 2600);
    }
    /** Pone tus cadáveres del área actual. */
    _st(patch) {
        const id = currentCharId();
        if (id) updateChar(id, { story: { ...this.story, ...patch } });
    }
    /** Pergaminos de portal del tomo ('tp', lleno al empezar) y llaves ('key'). */
    supply(k) {
        return this.story[k] ?? (k === 'tp' ? TOME_MAX : 0);
    }
    buySupply(k) {
        const s = SUPPLY[k];
        const rpg = this.game.rpg;
        if (!s || !rpg) return { ok: false, reason: '—' };
        const n = this.supply(k);
        if (n >= s.max) return { ok: false, reason: k === 'tp' ? 'El tomo está lleno' : 'No caben más llaves' };
        const price = rpg.priceOf ? rpg.priceOf(s.price) : s.price;
        if (rpg.gold < price) return { ok: false, reason: 'Oro insuficiente' };
        rpg.gold -= price;
        rpg.version++;
        this._st({ [k]: n + 1 });
        this._tpLabel();
        return { ok: true };
    }
    _tpLabel() {
        const b = this.portalBtn;
        const n = this.supply('tp');
        if (!b || b._n === n) return;
        b._n = n;
        b.textContent = '';
        b.appendChild(d2Label('Portal ' + n, 24));
    }

    /** Casillas transitables desde (x, y) del mapa (para no poner cofres fuera de los muros). */
    /** 1.0: salidas, portales y objetos de misión que cayeron en una zona a la que no se llega andando se acercan
     *  al punto alcanzable más próximo (el Santuario Arcano, el Orificio, el Gidbinn, las cloacas de Lut Gholein). */
    _snapReach(m) {
        const p = this.game.player;
        const R = this._reach(m, p.x, p.y);
        if (R.cells.length < 100) return;
        const meta = m.meta;
        const k = m.k;
        const cellOf = (x, y) => {
            const px = x / k - meta.origin[0];
            const py = y / k - meta.origin[1];
            return [Math.floor((py / 8 + px / 16) / 2), Math.floor((py / 8 - px / 16) / 2)];
        };
        const ok = (x, y) => [[0, 0], [40, 0], [-40, 0], [0, 30], [0, -30], [80, 40], [-80, -40], [80, -40], [-80, 40]].some(([dx, dy]) => {
            const [cx, cy] = cellOf(x + dx, y + dy);
            return cx >= 0 && cy >= 0 && cx < R.W && R.seen[cy * R.W + cx] === 1;
        });
        const near = (x, y) => {
            let best = null;
            let bd = Infinity;
            for (const c of R.cells) {
                const sx = c % R.W;
                const sy = (c / R.W) | 0;
                const wx = (16 * (sx - sy) + meta.origin[0]) * k;
                const wy = (8 * (sx + sy + 1) + meta.origin[1]) * k;
                const d = (wx - x) ** 2 + (wy - y) ** 2;
                if (d < bd) ((bd = d), (best = [wx, wy]));
            }
            return best;
        };
        for (const o of this.objs) {
            if (!(o.act || o.to) || ok(o.x, o.y)) continue;
            const q = near(o.x, o.y);
            if (q) [o.x, o.y] = q;
        }
        for (const mk of this.marks) {
            if (!mk.to || mk.edge || ok(mk.tx ?? mk.x, mk.ty ?? mk.y)) continue;
            const q = near(mk.tx ?? mk.x, mk.ty ?? mk.y);
            if (!q) continue;
            if (mk.tx !== undefined) [mk.tx, mk.ty] = q;
            else [mk.x, mk.y] = q;
        }
    }

    _reach(m, x, y) {
        const W = m.meta.coll.w;
        const H = m.coll.length;
        const k = m.k;
        const px = x / k - m.meta.origin[0];
        const py = y / k - m.meta.origin[1];
        const s0 = Math.floor((py / 8 + px / 16) / 2) + Math.floor((py / 8 - px / 16) / 2) * W;
        const seen = new Uint8Array(W * H);
        const q = new Int32Array(W * H);
        let h = 0;
        let t = 0;
        if (s0 >= 0 && s0 < W * H && !m.coll[(s0 / W) | 0][s0 % W]) ((seen[s0] = 1), (q[t++] = s0));
        while (h < t) {
            const c = q[h++];
            const cx = c % W;
            const cy = (c / W) | 0;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = cx + dx;
                const ny = cy + dy;
                const n = ny * W + nx;
                if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[n] || m.coll[ny][nx]) continue;
                seen[n] = 1;
                q[t++] = n;
            }
        }
        return { cells: q.subarray(0, t), W, seen };
    }
    /** 0.99.10: el punto más lejano al que se llega andando desde (x, y) (salidas y jefes de los mapas únicos). */
    _farReach(m, x, y) {
        const { cells, W } = this._reach(m, x, y);
        const k = m.k;
        let best = [x, y];
        let bd = -1;
        for (let i = 0; i < cells.length; i += 5) {
            const c = cells[i];
            const sx = c % W;
            const sy = (c / W) | 0;
            const px = (16 * (sx - sy) + m.meta.origin[0]) * k;
            const py = (8 * (sx + sy + 1) + m.meta.origin[1]) * k;
            const d = Math.hypot(px - x, py - y);
            if (d > bd && !m.blocked(px + 24, py) && !m.blocked(px - 24, py) && !m.blocked(px, py + 16) && !m.blocked(px, py - 16)) ((bd = d), (best = [px, py]));
        }
        return best;
    }
    /** 0.99.6: cofres (algunos cerrados con llave), santuarios y pozos repartidos por cada campo y calabozo. */
    _placeExtras(area) {
        const m = this.map;
        const p = this.game.player;
        this._extras = this._extras || {};
        let list = this._extras[area];
        if (!list) {
            list = this._extras[area] = [];
            const set = EXTRAS[this.act] || EXTRAS[0];
            const { cells, W } = this._reach(m, p.x, p.y);
            if (cells.length < 200) return;
            const k = m.k;
            const pick = (dist) => {
                for (let i = 0; i < 60; i++) {
                    const c = cells[Math.floor(Math.random() * cells.length)];
                    const sx = c % W;
                    const sy = (c / W) | 0;
                    const x = (16 * (sx - sy) + m.meta.origin[0]) * k;
                    const y = (8 * (sx + sy + 1) + m.meta.origin[1]) * k;
                    if (m.blocked(x + 20, y) || m.blocked(x - 20, y) || m.blocked(x, y + 14) || m.blocked(x, y - 14)) continue;
                    if (Math.hypot(x - p.x, y - p.y) < 500 || list.some((o) => Math.hypot(o.x - x, o.y - y) < dist)) continue;
                    // 1.0: ni dentro de la boca de una cueva o calabozo dibujada encima (el cofre quedaba entre las rocas)
                    if ((this.marks || []).some((mk) => Math.hypot((mk.tx ?? mk.x) - x, (mk.ty ?? mk.y) - y) < 380)) continue;
                    if ((this.objs || []).some((o) => Math.hypot(o.x - x, o.y - y) < 160)) continue;
                    return [x, y];
                }
                return null;
            };
            const r = (a) => a[Math.floor(Math.random() * a.length)];
            const add = (type, n, dist) => {
                for (let i = 0; i < n; i++) {
                    const q = pick(dist);
                    if (!q) continue;
                    const o = { type, x: q[0], y: q[1], tok: r(set[type]), state: 'nu' };
                    if (type === 'chest') o.locked = Math.random() < 0.25;
                    if (type === 'shrine') o.sh = r(SHRINES).id;
                    if (type === 'well') o.uses = 3;
                    list.push(o);
                }
            };
            const big = cells.length > 20000;
            add('chest', big ? 6 : 3, 300);
            add('shrine', big ? 2 : 1, 900);
            add('well', 1, 900);
        }
        for (const rec of list) {
            const o = new WorldObj(rec.tok, rec.x, rec.y, { act: rec.type === 'chest' ? 'box' : rec.type, rec });
            o.set(rec.state === 'nu' ? 'nu' : 'on');
            o.label = rec.state !== 'nu' ? null : rec.type === 'chest' ? (rec.locked ? 'COFRE CERRADO' : 'COFRE') : rec.type === 'well' ? 'POZO' : ('SANTUARIO ' + SHRINES.find((s) => s.id === rec.sh).name).toUpperCase();
            this.objs.push(o);
        }
    }
    _useExtra(o) {
        const g = this.game;
        const rec = o.rec;
        const p = g.player;
        const rpg = g.rpg;
        if (rec.state !== 'nu') return;
        if (rec.type === 'chest') {
            if (rec.locked) {
                const keys = this.supply('key');
                if (keys <= 0) {
                    if ((o._warn || 0) < g.gameTime) g.hud?.showBanner('NECESITAS UNA LLAVE', '#c03020', 1.8);
                    o._warn = g.gameTime + 4;
                    return;
                }
                this._st({ key: keys - 1 });
            }
            rec.state = 'on';
            o.set('op');
            o.label = null;
            g.sfx?.play('button', 0.5);
            const diff = MLVL.diff || 0;
            const tc = `Act ${this.act + 1}${diff ? (diff === 1 ? ' (N)' : ' (H)') : ''} Chest ${rec.locked ? 'C' : this.def.kind === 'map' ? 'B' : 'A'}`;
            const mlvl = Math.max(1, monsterLevelNow(g));
            const list = rollTC({ tc, mlvl, diff, mf: Math.round((rpg?.mods.magicFind || 0) * 100) }) || [];
            const out = d2DropItems(list, { ilvl: mlvl, gf: rpg?.mods.goldFind || 0, classId: rpg?.classId, totem: true });
            for (const it of out) g.lootDrops.push(new LootDrop(o.x, o.y + 10, it, { scatter: 50 }));
            return;
        }
        if (rec.type === 'well') {
            if (p.hp >= p.maxHp && (p.mana ?? 0) >= (p.maxMana ?? 0)) return;
            p.hp = p.maxHp;
            if (p.maxMana) p.mana = p.maxMana;
            g.sfx?.play('portal', 0.3);
            g.hud?.showBanner('EL POZO TE RESTAURA', '#8fd0ff', 1.6);
            if (--rec.uses <= 0) ((rec.state = 'on'), o.set('op'), (o.label = null));
            return;
        }
        // santuario: un efecto a la vez, como D2
        const sh = SHRINES.find((s) => s.id === rec.sh);
        rec.state = 'on';
        o.set('op');
        o.label = null;
        g.sfx?.play('portal', 0.5);
        g.hud?.showBanner(('SANTUARIO ' + sh.name).toUpperCase(), '#ffd060', 2.2);
        if (sh.id === 'refill') {
            p.hp = p.maxHp;
            if (p.maxMana) p.mana = p.maxMana;
            return;
        }
        if (!rpg) return;
        rpg.buffs = rpg.buffs || {};
        if (rpg.buffs.shrine) (delete rpg.buffs.shrine, rpg.recompute());
        const mods = sh.id === 'armor' ? { armor: rpg.mods.armor || 0 } : sh.mods;
        rpg.buffs.shrine = { mods, t: sh.t };
        rpg.recompute();
    }

    _placeCorpses() {
        const tok = this.game.player?.d2tok;
        for (const c of this.story.corpses || []) if (c.area === this.area && tok) this.objs.push(new HeroCorpse(c, tok));
    }
    /** Tocar tu cadáver: recuperas todo (lo que no cabe puesto va a la mochila o al suelo). */
    _takeCorpse(o) {
        const g = this.game;
        const rpg = g.rpg;
        if (!rpg) return;
        for (const [s, raw] of Object.entries(o.c.equip || {})) {
            const it = sanitizeItem(raw);
            if (!it) continue;
            if (!rpg.equip[s]) rpg.equip[s] = it;
            else if (!g.rpg.pickup?.(it)?.ok) g.dropLoot?.(it);
        }
        rpg.version++;
        rpg.recompute();
        const list = (this.story.corpses || []).filter((c) => !(c.area === o.c.area && c.x === o.c.x && c.y === o.c.y));
        const cid = currentCharId();
        if (cid) updateChar(cid, { story: { ...this.story, corpses: list } });
        this.objs.splice(this.objs.indexOf(o), 1);
        g.sfx?.play('button', 0.5);
        g.hud?.showBanner('RECUPERAS TU EQUIPO', '#e0c060', 2.2);
        g.rpgUI?.refreshHud?.(true);
    }

    /** 0.93: valores de D2 para un monstruo de la Historia (vida, daño, defensa, acierto, nivel y experiencia). */
    d2Stats(e, key, hpMult = 1, dmgMult = 1, boss = null) {
        if (!this.d2) return;
        const diff = this.game.act1?.diff || 0;
        const v = d2Monster(boss ? boss.id : key, key, this.area, diff, boss ? 'boss' : e._elite);
        if (!v) return;
        // jefes sin fila propia en monstats (la Condesa, Bloodwitch…): como los únicos de D2
        const su = boss && !d2Monster(boss.id, null, this.area, diff, 'boss');
        e.maxHp = e.hp = v.hp * hpMult * (su ? 4 : 1);
        e.damage = ((v.dmgMin + v.dmgMax) / 2) * dmgMult * (su ? 1.3 : 1);
        e._ac = v.ac;
        e._th = v.th;
        e._mlvl = v.lvl;
        e.expValue = v.xp * (su ? 5 : 1);
    }

    areaOf(def) {
        return Object.keys(AREAS).find((k) => AREAS[k] === def);
    }

    // ------------------------------------------------------------ 0.99: puntos de viaje
    _wpAct(area) {
        return WAYPOINTS.findIndex((l) => l.includes(area));
    }
    /** Puntos de viaje descubiertos (los pueblos ya visitados cuentan). */
    _wpKnown() {
        return this.story.wps || [];
    }
    _wpLearn(area) {
        const k = this._wpKnown();
        if (k.includes(area)) return;
        const cid = currentCharId();
        if (cid) updateChar(cid, { story: { ...this.story, wps: [...k, area] } });
    }
    /** Dónde está el punto de viaje de un área (se calcula una vez y se recuerda). */
    _wpPos(area, def, m) {
        const st = (this.state[area] = this.state[area] || {});
        if (st.wp && st.wpV === 2) return st.wp;
        st.wpV = 2;
        let at;
        // 1.0: en el campamento, sobre la losa tallada del punto de viaje de D2 (al este de Kashya, junto a la tienda)
        if (area === 'town' && m.name === 'townE1') return (st.wp = [7921, 3320]);
        if (def.town) {
            const named = m.npcs.filter((n) => n.name && !n.def.guard);
            const cx = named.reduce((s, n) => s + n.x, 0) / Math.max(1, named.length);
            const cy = named.reduce((s, n) => s + n.y, 0) / Math.max(1, named.length);
            at = [cx + 260, cy + 140];
        } else if (def.kind === 'field') {
            const e = this._edgeOf(def, 'prev');
            const g = this._gap(m, e) || [CONFIG.ARENA_WIDTH / 2, CONFIG.ARENA_HEIGHT / 2];
            const d = e === 'W' ? 1 : -1;
            at = [g[0] + d * 520, g[1] + d * 260];
        } else at = st.start ? [st.start.x + 200, st.start.y + 60] : [this.game.player.x + 200, this.game.player.y];
        st.wp = this._nearestFree(m, at[0], at[1]);
        return st.wp;
    }
    /** Menú del punto de viaje: los descubiertos del acto, con pestañas de acto como en D2. */
    _wpMenu(act) {
        const g = this.game;
        const known = this._wpKnown();
        const acts = WAYPOINTS.map((l, i) => i).filter((i) => WAYPOINTS[i].some((a) => known.includes(a)));
        const list = WAYPOINTS[act] || [];
        g._areaLoading = true; // todo quieto mientras eliges
        const done = () => (g._areaLoading = false);
        const choices = list.map((a) => ({
            label: AREAS[a].name,
            enabled: known.includes(a) && a !== this.area,
            note: !known.includes(a) ? 'Sin descubrir' : a === this.area ? 'Estás aquí' : '',
            fn: () => {
                done();
                this.portal = null;
                if (this._wpAct(a) !== this.act) this._syncStoryAct(this._wpAct(a));
                this.go(a, 'wp');
            }
        }));
        for (const i of acts) if (i !== act) choices.push({ label: 'Acto ' + ROMAN[i] + ' »', fn: () => setTimeout(() => this._wpMenu(i), 0) });
        confirmD2({ title: 'PUNTOS DE VIAJE - ACTO ' + ROMAN[act], no: 'Cerrar', onNo: done, sfx: g.sfx, choices });
    }
    /** Cambia el acto guardado de la partida (al viajar a otro pueblo por un punto de viaje). */
    _syncStoryAct(n) {
        const id = currentCharId();
        const c = id && getChar(id);
        if (c) updateChar(id, { story: { ...(c.story || {}), act: n } });
    }

    /** 0.99.4: servicios de misión de los herreros (Charsi imbuye; Larzuk abre huecos) sobre una pieza de la mochila. */
    smithService(kind, it) {
        const rpg = this.game.rpg;
        if (!rpg || !it || it.kind !== 'gear') return { ok: false, reason: 'Elige una pieza de equipo de la mochila' };
        const id = currentCharId();
        if (kind === 'imbue') {
            if (!this.story.imbueOwed) return { ok: false, reason: 'Charsi aún no te debe ningún favor' };
            if (it.rarity !== 'normal') return { ok: false, reason: 'Solo piezas normales' };
            const nu = generateItem({ ilvl: rpg.level + 4, code: it.code, rarity: 'rare', classId: rpg.classId });
            if (!nu || nu.rarity !== 'rare') return { ok: false, reason: 'No se puede imbuir esta pieza' };
            Object.keys(it).forEach((k) => delete it[k]);
            Object.assign(it, nu);
            updateChar(id, { story: { ...this.story, imbueOwed: false } });
        } else {
            if (!this.story.larzukOwed) return { ok: false, reason: 'Larzuk aún no te debe ningún favor' };
            if (!larzukSocket(it)) return { ok: false, reason: 'Esta pieza no admite huecos o ya los tiene' };
            updateChar(id, { story: { ...this.story, larzukOwed: false } });
        }
        rpg.version++;
        rpg.recompute();
        return { ok: true, item: it };
    }

    /** 0.99.3: mercancía de un comerciante (se renueva cada vez que vuelves al pueblo desde fuera). */
    shopStock(npc) {
        this._shops ||= {};
        const s = this._shops[npc];
        if (s && s.visit === this.townVisit) return s.stock;
        const stock = vendorStock(npc, this.game.rpg?.level || this.game.player?.level || 1);
        this._shops[npc] = { visit: this.townVisit, stock };
        return stock;
    }

    /** 0.99.11: lo que le vendes a un comerciante queda en su tienda (al precio de compra) hasta volver al pueblo, como D2. */
    shopSold(npc, it) {
        const s = this.shopStock(npc);
        const tab = it.slot === 'weapon' ? 'weapons' : ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt'].includes(it.slot) ? 'armor' : 'misc';
        (s[tab] ||= []).unshift(it);
    }

    /** 0.98: ¿primera muerte de este jefe en la partida? (en D2 suelta su botín de misión, mejor) */
    firstQuestKill(id) {
        if (!id) return false;
        const seen = this.story.qdrops || [];
        if (seen.includes(id)) return false;
        const cid = currentCharId();
        if (cid) updateChar(cid, { story: { ...this.story, qdrops: [...seen, id] } });
        return true;
    }

    /** Muertes de jefes de misión. */
    onKilled(e) {
        // El pájaro dorado: el primer único del Acto III suelta la estatuilla de jade
        if (this.act === 2 && (e._elite === 'unique' || e._elite === 'champion') && !this.qstate[16]) {
            this.quest(16, 'active');
            setTimeout(() => this.game.hud?.showBanner('ESTATUILLA DE JADE', '#ffd060', 3), 600);
        }
        const id = e._boss?.id;
        if (!id) return;
        if (id === 'b_bloodraven') this.quest(2, 'cleared');
        else if (id === 'b_izual') this.quest(19, 'cleared');
        else if (id === 'b_hephasto') {
            const cid = currentCharId();
            updateChar(cid, { story: { ...this.story, hephasto: true } });
        } else if (id === 'b_diablo') {
            this.quest(21, 'done');
            this.reward(21);
        } else if (['b_vizier', 'b_deseis', 'b_infector'].includes(id)) this._sealBoss(id);
        else if (id === 'b_shenk') this.quest(25, 'cleared');
        else if (id === 'b_frozenstein') this.game.hud?.showBanner('FROZENSTEIN HA CAÍDO', '#c8e0ff', 2.5);
        else if (id === 'b_nihlathak') this.quest(28, 'cleared');
        else if (['b_talic', 'b_madawc', 'b_korlic'].includes(id)) {
            this.ancientsLeft = (this.ancientsLeft || 1) - 1;
            if (this.ancientsLeft <= 0) {
                this.quest(29, 'done');
                this.reward(29);
                this.go('summit', 'summit'); // se abre la puerta a la Fortaleza
            }
        } else if (id === 'b_baal') {
            this.quest(30, 'done');
            this.reward(30);
        } else if (COUNCIL.includes(id)) {
            // 0.99.9: como D2, los tres del Gran Consejo; caídos todos, sueltan el Rompecabezas de Khalim
            const st = this.state[this.area] || {};
            st.council = [...new Set([...(st.council || []), id])];
            if (COUNCIL.every((c) => st.council.includes(c)) && !this.qIs(17, 'cleared')) {
                this.quest(17, 'cleared');
                this.takePart('flail');
            } else this.game.hud?.showBanner('QUEDAN ' + (COUNCIL.length - st.council.length) + ' DEL GRAN CONSEJO', '#ffd060', 2.2);
        } else if (id === 'b_cowking') {
            this._st({ cowKing: true });
            this.game.hud?.showBanner('EL REY DE LAS VACAS HA CAÍDO', '#ffd060', 2.5);
        } else if (id === 'b_pindle') {
            this._st({ pindle: true });
            this.game.hud?.showBanner('PINDLESKIN HA CAÍDO', '#ffd060', 2.5);
        } else if (id === 'b_mephisto') {
            this.quest(18, 'done');
            this.reward(18);
        } else if (id === 'b_summoner') {
            const cid = currentCharId();
            updateChar(cid, { story: { ...this.story, summoner: true } });
            const st = this.state[this.area];
            st.journal = this._nearestFree(this.map, e.x, e.y);
            this._journal(...st.journal);
        } else if (id === 'b_duriel') {
            this.quest(12, 'cleared');
            setTimeout(() => this.game.hud?.showBanner('TYRAEL: «MEFISTO HUYE AL ESTE, A KURAST». HABLA CON JERHYN', '#ffd060', 4.5), 1500);
            setTimeout(() => this._tyraelTomb(), 2500);
        } else if (id === 'b_radament') {
            // como en D2: Radament suelta el Libro de Habilidad (+1 punto)
            this.quest(7, 'cleared');
            if (!this.qstate[8]) setTimeout(() => this.quest(8, 'active'), 4200); // y el pergamino horádrico
            const rpg = this.game.rpg;
            if (rpg && !this.story.book7) {
                rpg.skillPoints = (rpg.skillPoints || 0) + 1;
                rpg.version++;
                this.game.rpgUI?.refreshHud?.(true);
                const cid = currentCharId();
                updateChar(cid, { story: { ...this.story, book7: true } });
                setTimeout(() => this.game.hud?.showBanner('LIBRO DE HABILIDAD: +1 PUNTO DE HABILIDAD', '#ffd060', 3.2), 900);
            }
        }
        else if (id === 'b_andariel') this.quest(6, 'cleared');
        else if (id === 'b_countess') {
            this.quest(5, 'done');
            // como D2: la Condesa suelta runas
            const g = this.game;
            for (let i = 0; i < 3; i++) g.lootDrops.push(new LootDrop(e.x, e.y, generateRune(16, Math.random, 2), { scatter: 90 }));
        } else if (id === 'b_smith' && this.qstate[3] === 'active') {
            const st = this.state[this.area];
            st.malus = { x: e.x, y: e.y };
            this.objs.push(new WorldObj('HM', e.x, e.y, { act: 'malus', label: 'MALAISE HORÁDRICO' }));
        }
    }

    /** 1.0: aviso «Usar …» del objeto del pueblo más cercano (punto de viaje, portal, alijo…). */
    _useShow(o) {
        const b = this.useBtn;
        if (!b) return;
        this._near = o;
        const label = o ? (o.act === 'waypoint' ? 'Usar punto de viaje' : 'Usar: ' + String(o.label || '').toLowerCase()) : '';
        if (b._label === label) return;
        b._label = label;
        b.textContent = '';
        if (!o) return (b.style.display = 'none');
        b.appendChild(d2Label(label, 26));
        b.style.display = '';
    }
    _useNear() {
        const o = this._near;
        if (!o || this.busy) return;
        this._useShow(null);
        if (o.act) {
            o.armed = true;
            return this._activate(o);
        }
        if (o.to) return o.portal ? this.go(o.to, 'portal') : this.go(o.to, this.area);
    }

    /** Usar un objeto de misión al acercarse. */
    _activate(o) {
        if (o.act === 'corpse') return this._takeCorpse(o);
        if (o.rec) return this._useExtra(o);
        if (o.act === 'wirt') {
            if (this.wirtTaken) return;
            this.wirtTaken = true;
            o.label = null;
            const leg = generateItem({ ilvl: 1, code: 'leg', rarity: 'normal' });
            this.game.lootDrops.push(new LootDrop(o.x, o.y + 20, leg, { scatter: 30 }));
            return this.game.sfx?.play('button', 0.5);
        }
        if (o.act === 'waypoint') {
            if (!o.armed) return;
            o.armed = false;
            const first = !this._wpKnown().includes(this.area);
            this._wpLearn(this.area);
            if (first) {
                o.set('op');
                this.game.sfx?.play('portal', 0.4);
                this.game.hud?.showBanner('PUNTO DE VIAJE ACTIVADO', '#8fd0ff', 2.2);
            }
            return this._wpMenu(this._wpAct(this.area));
        }
        if (o.act === 'inifuss' && this.qstate[4] === 'active') {
            o.set('op');
            this.quest(4, 'scroll');
        } else if (o.act === 'tome' && !this.qstate[5]) {
            o.set('op');
            this.quest(5, 'active');
        } else if (o.act === 'stone' && this.qstate[4] === 'stones' && o.state === 'nu') {
            o.set('op');
            this.game.sfx?.play('portal', 0.3);
            if (this.objs.filter((q) => q.act === 'stone').every((q) => q.state !== 'nu')) {
                this._openTristram();
                this.game.hud?.showBanner('SE ABRE EL PORTAL A TRISTÁN', '#ff8040', 3);
            }
        } else if (o.act === 'cage' && this.qstate[4] === 'tristram' && o.state === 'nu') {
            o.set('op');
            o.label = null;
            this.quest(4, 'cleared');
        } else if (o.act === 'chest' && o.state === 'nu') {
            o.set('op');
            o.label = null;
            this.takePart(o.part);
        } else if (o.act === 'altar' && o.state === 'nu') {
            o.set('op');
            o.label = null;
            this.takePart('amulet');
            this.quest(9, 'cleared');
            setTimeout(() => this.game.hud?.showBanner('EL SOL VUELVE A BRILLAR', '#ffd060', 3), 3400);
        } else if (o.act === 'seal' && o.state === 'nu') {
            o.set('op');
            o.label = null;
            const id = currentCharId();
            const seals = [...new Set([...(this.story.seals || []), o.seal])];
            updateChar(id, { story: { ...this.story, seals } });
            if (!this.qstate[21] || this.qstate[21] === 'active') this.quest(21, 'seals', false);
            this.game.sfx?.play('portal', 0.5);
            // cada grupo de sellos despierta a su guardián, como en D2 (N: Lord De Seis, O: Gran Visir, E: Infector)
            const groups = [[[0, 1], 'b_deseis'], [[2], 'b_vizier'], [[3, 4], 'b_infector']];
            for (const [ids, boss] of groups) if (ids.includes(o.seal) && ids.every((k) => seals.includes(k))) this._spawnStory(boss, o.x + 120, o.y + 60);
            if (seals.length >= 5) {
                this.quest(21, 'diablo');
                this.game.hud?.showBanner('«¡NO SABES LO QUE ES EL TERROR!»', '#ff4020', 3.5);
                setTimeout(() => this._spawnStory('b_diablo', this.heart[0], this.heart[1]), 2500);
            }
        } else if (o.act === 'forge' && o.state === 'nu') {
            if (!this.story.hephasto) {
                if (!this._noForge || this.game.gameTime - this._noForge > 5) this.game.hud?.showBanner('HEFASTO EL ARMERO GUARDA LA FORJA', '#c03020', 2.5);
                this._noForge = this.game.gameTime;
                return;
            }
            o.set('op');
            o.label = null;
            this.quest(20, 'done');
            this.reward(20);
        } else if (o.act === 'prison' && o.state === 'nu') {
            o.set('op');
            o.label = null;
            const id = currentCharId();
            const freed = [...new Set([...(this.story.freed || []), Math.round(o.x)])];
            updateChar(id, { story: { ...this.story, freed } });
            this.game.hud?.showBanner(`SOLDADOS LIBERADOS: ${freed.length * 5} / 15`, '#ffd060', 2.5);
            if (!this.qstate[26]) this.quest(26, 'active', false);
            if (freed.length >= 3) this.quest(26, 'cleared');
        } else if (o.act === 'anya' && o.state === 'nu') {
            const st = this.qstate[27];
            if (st === 'potion') {
                o.set('on');
                o.label = null;
                this.quest(27, 'cleared');
                this.game.hud?.showBanner('ANYA SE DESCONGELA Y VUELVE A HARROGATH', '#c8e0ff', 3);
            } else if (st === 'active' || !st) {
                if (!st) this.quest(27, 'active', false);
                this.quest(27, 'malah');
            } else if (!this._noPot || this.game.gameTime - this._noPot > 5) {
                this._noPot = this.game.gameTime;
                this.game.hud?.showBanner('NECESITAS LA POCIÓN DE MALAH', '#c8e0ff', 2.5);
            }
        } else if (o.act === 'altar5' && o.state === 'nu') {
            if (!this.qstate[29]) return;
            o.set('op');
            o.label = null;
            this.quest(29, 'altar');
            this.game.hud?.showBanner('«DEMUESTRA TU VALÍA, MORTAL»', '#c8e0ff', 3);
            this.ancientsLeft = 3;
            ['b_talic', 'b_madawc', 'b_korlic'].forEach((b, i) => {
                const at = this.ancientsAt?.[i] || [o.x + (i - 1) * 200, o.y - 150];
                setTimeout(() => this._spawnStory(b, at[0], at[1]), 1500 + i * 400);
            });
        } else if (o.act === 'lamesen' && o.state === 'nu') {
            o.set('op');
            o.label = null;
            this.quest(13, 'cleared');
        } else if (o.act === 'gidbinn' && o.state === 'nu' && this.qstate[15] === 'active') {
            // como en D2: al coger el Gidbinn salen los fetiches
            o.set('op');
            o.label = null;
            this.quest(15, 'cleared');
            const a1 = this.game.act1;
            const { hpMult, dmgMult } = this.game._computeDifficultyMults();
            for (let i = 0; i < 8; i++) a1?._make(i % 3 ? 'fetish' : 'fshaman', o.x + Math.cos(i) * 220, o.y + Math.sin(i) * 160, hpMult, dmgMult);
        } else if (o.act === 'orb' && o.state === 'nu') {
            if (this.qstate[14] !== 'cleared') {
                if (!this._noWill || this.game.gameTime - this._noWill > 5) this.game.hud?.showBanner('NECESITAS LA VOLUNTAD DE KHALIM', '#c03020', 2.5);
                this._noWill = this.game.gameTime;
                return;
            }
            o.set('op');
            o.label = null;
            this.quest(14, 'done');
            this.quest(18, 'durance');
            this.game.sfx?.play('portal', 0.6);
            this.game.hud?.showBanner('SE ABRE LA PRISIÓN DEL ODIO', '#ff8040', 3);
            this._openDurance(o);
        } else if (o.act === 'journal' && o.state === 'nu') {
            o.set('op');
            o.label = null;
            this.quest(10, 'done');
            this.quest(11, 'cleared', false);
            this.game.hud?.showBanner('EL DIARIO DE HORAZÓN REVELA EL SÍMBOLO DE LA VERDADERA TUMBA', '#ffd060', 3.5);
            this._canyonPortal(o);
        } else if (o.act === 'orifice' && o.state === 'nu') {
            if (this.qstate[8] !== 'cleared') {
                if (!this._noStaff || this.game.gameTime - this._noStaff > 5) this.game.hud?.showBanner('NECESITAS EL BASTÓN HORÁDRICO', '#c03020', 2.5);
                this._noStaff = this.game.gameTime;
                return;
            }
            o.set('op');
            o.label = null;
            this.quest(8, 'done');
            if (!this.qIs(12, 'duriel')) this.quest(12, 'duriel');
            this.game.sfx?.play('portal', 0.6);
            this._openDuriel(o);
        } else if (o.act === 'malus') {
            this.objs.splice(this.objs.indexOf(o), 1);
            this.state[this.area].malus = null;
            this.quest(3, 'cleared');
        }
    }

    update(dt) {
        const g = this.game;
        const p = g.player;
        this.guide?.update(dt);
        this._mercTick(dt); // 0.99.5
        if (!p || this.busy) return;
        const def = this.def;
        MLVL.t0 = g.gameTime - this.areaT * ACT_TIME;
        const town = def.town;
        let near = null;
        let nd = 130;
        for (const o of this.objs) {
            o.update(dt);
            const d = Math.hypot(o.x - p.x, o.y - p.y);
            if (town) {
                // 1.0: en el pueblo se usan con el aviso «Usar …»; nada salta solo al pasar
                if ((o.act || o.to) && d < nd && (o.label || o.act === 'waypoint')) ((near = o), (nd = d));
                if (o.to && d < NEAR_EXIT * 5) this._prefetch(o.to);
                continue;
            }
            if (o.act === 'waypoint') {
                // 1.0: fuera del pueblo, como D2: al pasar se activa (si es nuevo), pero el menú se abre con «Usar», no solo
                if (d < 110 && !this._wpKnown().includes(this.area)) {
                    this._wpLearn(this.area);
                    o.set('op');
                    g.sfx?.play('portal', 0.4);
                    g.hud?.showBanner('PUNTO DE VIAJE ACTIVADO', '#8fd0ff', 2.2);
                }
                if (d < nd) ((near = o), (nd = d));
                continue;
            }
            if (o.act && d < 110) this._activate(o);
            if ((o.to || o.act === 'waypoint') && d > NEAR_EXIT * 2) o.armed = true;
            if (o.to && d < NEAR_EXIT * 5) this._prefetch(o.to); // 0.97.5
            if (o.to && o.armed && d < NEAR_EXIT * 0.8) {
                if (o.portal) return this.go(o.to, 'portal');
                return this.go(o.to, this.area);
            }
        }
        this._useShow((town || near?.act === 'waypoint') && !g.talking && !confirmOpen() ? near : null);
        if (def.town) {
            const m = this.map;
            if (!m?.ready) return;
            const W = m.meta.coll.w;
            const px = p.x / m.k - m.meta.origin[0];
            const py = p.y / m.k - m.meta.origin[1];
            const sx = (py / 8 + px / 16) / 2;
            const sy = (py / 8 - px / 16) / 2;
            const H = m.coll.length;
            const e = def.exit;
            // al llegar por el borde, primero hay que alejarse de él (E/O: subcelda x; N/S: subcelda y)
            const far = e && { E: sx < W - 10, W: sx > 10, N: sy > 10, S: sy < H - 10 }[e.edge];
            const out = e && { E: sx > W - 6, W: sx < 6, N: sy < 6, S: sy > H - 6 }[e.edge];
            if (far) this.armed = true;
            if (e && { E: sx > W - 40, W: sx < 40, N: sy < 40, S: sy > H - 40 }[e.edge]) this._prefetch(e.to); // 0.97.5
            if (e && this.armed && out) return this._crossTo(e.to);
        }
        if (def.kind === 'field' && this.map?.ready) {
            // 0.97.5: campo con mapa: salidas por los bordes O (anterior) y E (siguiente), como el pueblo
            const a1 = g.act1;
            if (a1) a1.actT0 = g.gameTime - (a1.zones[def.zone]?.from || 0) * ACT_TIME - 1;
            const m = this.map;
            const W = m.meta.coll.w;
            const px = p.x / m.k - m.meta.origin[0];
            const py = p.y / m.k - m.meta.origin[1];
            const sx = (py / 8 + px / 16) / 2;
            if (sx > 12 && sx < W - 12) this.armed = true;
            const toW = this._edgeOf(def, 'prev') === 'W' ? def.prev : def.next;
            const toE = toW === def.prev ? def.next : def.prev;
            if (sx < 50) this._prefetch(toW);
            else if (sx > W - 50) this._prefetch(toE);
            if (this.armed && sx < 4 && toW) return this._crossTo(toW);
            if (this.armed && sx > W - 4 && toE) return this._crossTo(toE);
        } else if (def.kind === 'field') {
            const a1 = g.act1;
            if (a1) a1.actT0 = g.gameTime - (a1.zones[def.zone]?.from || 0) * ACT_TIME - 1; // la zona del acto de este campo
            if (p.x > 160 && p.x < FIELD_W - 160) this.armed = true;
            if (p.x < 700) this._prefetch(def.prev); // 0.97.5
            else if (p.x > FIELD_W - 700) this._prefetch(def.next);
            if (this.armed && p.x < 40 && def.prev) return this.go(def.prev, this.area);
            if (this.armed && p.x > FIELD_W - 40 && def.next) return this.go(def.next, this.area);
        }
        for (const mk of this.marks) {
            if (!mk.to) continue;
            const x = mk.tx ?? mk.x;
            const y = mk.ty ?? mk.y;
            const d = Math.hypot(p.x - x, p.y - y);
            if (d > NEAR_EXIT * 2.2) mk.armed = true;
            if (d < NEAR_EXIT * 5) this._prefetch(mk.to); // 0.97.5
            if (mk.armed && d < NEAR_EXIT) return this.go(mk.to, this.area);
        }
        // grupos de los mapas y misión de «limpiar»
        const st = this.state[this.area];
        if (st?.packs) {
            for (const q of st.packs) if (!q.done && Math.hypot(q.x - p.x, q.y - p.y) < 900) this._spawnPack(q, def);
            if (def.clearQuest && !st.cleared && st.packs.every((q) => q.done) && !g.enemies.some((e) => e._area === this.area)) {
                st.cleared = true;
                this.quest(def.clearQuest, 'cleared');
            }
            // Víspera de destrucción: vencidos los esbirros del trono, Baal abre su portal
            if (def.baalWaves && this.qstate[30] === 'active' && st.packs.every((q) => q.done) && !g.enemies.some((e) => e._area === this.area) && (st.wave || 0) < BAAL_WAVES.length) {
                // 0.99.9: las cinco oleadas de esbirros de Baal, una tras otra (como D2)
                if (!st.waveAt) {
                    st.waveAt = g.gameTime + 3;
                    if (!st.wave) g.hud?.showBanner('BAAL: «¡TUS ESFUERZOS SON INÚTILES!»', '#ff4020', 3);
                } else if (g.gameTime >= st.waveAt) {
                    st.waveAt = 0;
                    st.wave = (st.wave || 0) + 1;
                    this._baalWave(st, st.wave - 1);
                }
            } else if (def.baalWaves && this.qstate[30] === 'active' && st.packs.every((q) => q.done) && !g.enemies.some((e) => e._area === this.area)) {
                this.quest(30, 'baal');
                g.hud?.showBanner('«¡VEN, MORTAL! TE ESPERO EN LA PIEDRA DEL MUNDO»', '#ff4020', 3.5);
                this._baalPortal();
            }
        }
    }

    _baalWave(st, n) {
        const g = this.game;
        const a1 = g.act1;
        const p = g.player;
        if (!a1 || !p) return;
        const [bid, key, k] = BAAL_WAVES[n];
        const { hpMult, dmgMult } = g._computeDifficultyMults();
        const c = this._nearestFree(this.map, p.x + 320, p.y - 160);
        a1.spawnBoss(STORY_BOSSES[bid], hpMult, dmgMult, { x: c[0], y: c[1] });
        for (let i = 0; i < k; i++) {
            const x = c[0] + (Math.random() - 0.5) * 220;
            const y = c[1] + (Math.random() - 0.5) * 160;
            if (!this.map?.blocked(x, y)) a1._make(key, x, y, hpMult, dmgMult);
        }
        for (const e of g.enemies) e._area = e._area || this.area;
        g.sfx?.play('portal', 0.5);
        g.hud?.showBanner(`OLEADA ${n + 1} DE 5: ${STORY_BOSSES[bid].name.toUpperCase()}`, '#ff6040', 2.5);
    }
    /** 0.99.9: Tyrael en la cámara de Tal Rasha tras vencer a Duriel, con su portal a Lut Gholein (como D2). */
    _tyraelTomb() {
        const m = this.map;
        const p = this.game.player;
        if (this.area !== 'duriel' || !m || !p || !this.qIs(12, 'cleared') || m.npcs.some((n) => n.def.id === 'tyrael')) return;
        const [x, y] = this._nearestFree(m, p.x + 160, p.y - 60);
        loadSprite('monsters', 'TY').then(() => m.npcs.push(new Npc({ tok: 'TY', name: 'Tyrael', id: 'tyrael' }, x, y)));
        const q = this._nearestFree(m, x - 200, y + 120);
        this.objs.push(new WorldObj('PP', q[0], q[1], { to: TOWNS[1], label: 'PORTAL A LUT GHOLEIN', blend: 'lighter' }));
    }
    /** 0.99.9: el cadáver de Wirt en Tristán (suelta su pierna una vez por partida). */
    _wirt(def) {
        const m = this.map;
        if (!def.cage || !m) return;
        const c = this._nearestFree(m, (m.meta.w * m.k) / 2 - 420, (m.meta.h * m.k) / 2 + 380);
        const o = new WorldObj('BP', c[0], c[1], { act: 'wirt', label: this.wirtTaken ? null : 'CADÁVER DE WIRT' });
        this.objs.push(o);
    }
    /** 0.99.9: portal rojo al nivel secreto de la vaca en el campamento (dura lo que la partida, como D2). */
    _cowPortal() {
        if (this.area !== 'town' || !this.cowOpen || !this.map || this.objs.some((o) => o.to === 'cow')) return;
        const p = this.game.player;
        const q = this._nearestFree(this.map, p.x + 220, p.y + 60);
        const o = new WorldObj('PP', q[0], q[1], { to: 'cow', label: 'NIVEL SECRETO DE LA VACA', blend: 'lighter' });
        o.armed = false;
        this.objs.push(o);
    }

    _spawnPack(q, def) {
        const g = this.game;
        const a1 = g.act1;
        if (!a1) return;
        const { hpMult, dmgMult } = g._computeDifficultyMults();
        q.done = true;
        if (q.boss) {
            const b = STORY_BOSSES[q.boss] || a1.bossDef(q.boss);
            if (b) a1.spawnBoss(b, hpMult, dmgMult, { x: q.x, y: q.y });
        } else {
            const keys = Object.keys(def.pool);
            const key = keys[Math.floor(Math.random() * keys.length)];
            for (let i = 0; i < q.n; i++) {
                const x = q.x + (Math.random() - 0.5) * 160;
                const y = q.y + (Math.random() - 0.5) * 120;
                if (this.map?.blocked(x, y)) continue;
                a1._make(key, x, y, hpMult, dmgMult);
            }
        }
        for (const e of g.enemies) e._area = e._area || this.area;
    }

    /** Monstruos que quedan en el área (para «Monstruos restantes»). */
    get left() {
        const st = this.state[this.area];
        const alive = this.game.enemies.filter((e) => e._area === this.area).length;
        const waiting = (st?.packs || []).filter((q) => !q.done).reduce((a, q) => a + (q.boss ? BOSS_LVL_PACK : q.n), 0);
        return alive + waiting;
    }

    // ------------------------------------------------------------ dibujo
    /** Objetos del mundo (piedras, árbol, jaula, portales) e imágenes de entradas, ordenados con los actores. */
    actors() {
        const out = this.objs.slice();
        for (const mk of this.marks) if (mk.img && this.imgs[mk.img]) out.push(mk._a || (mk._a = { mark: mk, x: mk.x, y: mk.y + 60 }));
        return out;
    }
    renderMark(ctx, a) {
        const mk = a.mark;
        const im = this.imgs[mk.img];
        const w = im.width * D2_PX;
        const h = im.height * D2_PX;
        ctx.drawImage(im, mk.x - w / 2, mk.y - h / 2, w, h);
    }
    /** Entradas sin imagen (boca oscura), rótulos y bordes de los campos. */
    renderLabels(ctx) {
        const g = this.game;
        const hud = g.hud;
        for (const mk of this.marks) {
            if (mk.edge) {
                if (this.map) {
                    // 0.97.5: campo con mapa: el rótulo en la salida del borde O o E
                    const q = (mk._at ||= this.guide?._edge(this._edgeOf(this.def, mk.edge === 'left' ? 'prev' : 'next')));
                    if (q) hud.text(ctx, mk.label, q[0], q[1] - 80, { align: 'center', color: '#c7b377', scale: 1.1 });
                    continue;
                }
                const x = mk.edge === 'left' ? 70 : FIELD_W - 70;
                hud.text(ctx, mk.label, x, 800, { align: mk.edge === 'left' ? 'left' : 'right', color: '#c7b377', scale: 0.9 });
                continue;
            }
            const x = mk.tx ?? mk.x;
            const y = mk.ty ?? mk.y;
            if (mk.hole === true) {
                ctx.save();
                const gr = ctx.createRadialGradient(x, y, 4, x, y, 70);
                gr.addColorStop(0, 'rgba(0,0,0,0.95)');
                gr.addColorStop(0.7, 'rgba(10,6,2,0.75)');
                gr.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = gr;
                ctx.beginPath();
                ctx.ellipse(x, y, 80, 40, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
            if (mk.label) hud.text(ctx, mk.label, x, y - (mk.img ? 150 : 64), { align: 'center', color: '#e0c060', scale: 1.3 });
        }
        this.guide?.render(ctx);
        for (const o of this.objs) {
            if (!o.label) continue;
            // encima del objeto (el árbol de Inifuss es mucho más alto que una piedra)
            const f = o.anim.sprite?.data.anims[o.anim.mode]?.frames[0]?.[0];
            const top = f ? -f[6] * D2_PX : 140;
            hud.text(ctx, o.label, o.x, o.y - top - 20, { align: 'center', color: o.to ? '#ff9050' : '#e0c060', scale: 1.3 });
        }
    }

    /** Misiones en curso bajo el minimapa (pantalla). */
    renderHud(ctx) {
        const hud = this.game.hud;

        let y = 188;
        const rows = this.guide ? (this.guide.rows = []) : [];
        const gq = this.guide?._quest();
        for (const n of Object.keys(QUESTS)) {
            if (QUESTS[n].act !== this.act) continue;
            const s = this.qstate[n];
            if (!s || s === 'done') continue;
            let txt = QUESTS[n].steps[s] || '';
            if (n === '21' && s === 'seals') txt = 'Sellos rotos: ' + (this.story.seals || []).length + ' / 5';
            if (n === '26' && s === 'active') txt = 'Soldados liberados: ' + (this.story.freed || []).length * 5 + ' / 15';
            if (n === '1' && s === 'den' && this.area === 'den') txt = 'Monstruos restantes: ' + this.left;
            if (n === '14' && s === 'parts') txt = Object.keys(KHALIM).map((k) => (this.parts[k] ? '✓ ' : '· ') + KHALIM[k].toLowerCase().replace(' de khalim', '')).join('   ');
            if (n === '8' && s === 'parts') txt = Object.keys(PARTS).map((k) => (this.parts[k] ? '✓ ' : '· ') + PARTS[k].toLowerCase()).join('   ');
            // 1.0: letra más grande (se leía mal en el teléfono) y el paso en dos renglones en vez de cortado
            const lines = [''];
            for (const w of txt.split(' ')) {
                const l = lines[lines.length - 1];
                if (l && (l + ' ' + w).length > 40) lines.push(w);
                else lines[lines.length - 1] = l ? l + ' ' + w : w;
            }
            if (lines.length > 2) lines.splice(2, lines.length, lines[1].slice(0, 37) + '…');
            const h = 30 + lines.length * 24;
            rows.push({ q: n, x0: 0, x1: 520, y0: y - 18, y1: y + h - 18 });
            hud.text(ctx, (gq === n && this.guide.on ? '» ' : '') + QUESTS[n].name, 18, y, { color: gq === n ? '#ffe08a' : '#c7b377', scale: 1.3 });
            lines.forEach((l, i) => hud.text(ctx, l, 18, y + 30 + i * 24, { color: '#f0f0f0', scale: 1.05 }));
            y += h + 8;
            if (y > 420) break;
        }
    }

    dispose() {
        this._dropPrefetch(null);
        for (const q of this._oldNbrs || []) if (q !== this.map) q.release();
        this._oldNbrs = null;
        this.map?.dispose();
        this.map = null;
        this.game.story = null;
        this.game._holdFrame = this.game._areaLoading = false;
        this.portalBtn?.remove();
        this.useBtn?.remove();
        this.game.canvas?.removeEventListener('pointerdown', this._tap, true);
        if (this._key) window.removeEventListener('keydown', this._key);
    }
}
