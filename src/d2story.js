/**
 * 0.85: modo Historia. Mapas reales de D2 (DS1 renderizados por tools/d2/render_ds1.py): suelo en trozos,
 * paredes y objetos como piezas que se ordenan en profundidad con los actores, colisión por subcelda
 * y PNJ en sus puestos del DS1. Empieza por el Campamento de las Pícaras.
 */
import { CONFIG } from './config.js';
import { Animator, D2_PX, loadBitmap, loadSprite } from './d2sprites.js';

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
