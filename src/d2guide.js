/**
 * 0.92: guía de misión del modo Historia. Un halo dorado sobre la cabeza del héroe con una flecha que apunta al siguiente
 * objetivo: la salida hacia el área de la misión, el calabozo, el objeto, el jefe o el PNJ al que volver.
 * Dentro de los mapas sigue el camino real (búsqueda en anchura sobre la colisión), no la línea recta.
 * Guía la última misión que avanzaste (tocando otra en el seguimiento se cambia); sin misión, al PNJ que tiene la siguiente.
 * Solo en la Historia; se apaga en Opciones → Guía de misión.
 */
import { AREAS, QUESTS, TOWNS } from './d2story.js';

const FIELD_W = 2400;
const NEAR = 230; // a esta distancia del objetivo el halo se desvanece

/** Conexiones que abren las misiones (portales y salidas que aparecen en el mundo). */
const EXTRA = { stony: ['tristram'], sanctuary: ['canyon'], canyon: ['truetomb'], truetomb: ['duriel'], travincal: ['durance'], town5: ['ntemple'], throne: ['wstone'] };

/** Áreas vecinas de cada área (por salidas, trampillas, bordes, entradas y portales). */
function neighbours(id) {
    const a = AREAS[id];
    const out = new Set(EXTRA[id] || []);
    if (a.exit) out.add(a.exit.to);
    for (const w of a.warps || []) out.add(w.to);
    for (const k of ['prev', 'back']) if (a[k]) out.add(a[k]);
    if (typeof a.next === 'string') out.add(a.next);
    else if (a.next?.to) out.add(a.next.to);
    for (const mk of a.marks || []) if (mk.to) out.add(mk.to);
    // se vuelve por donde se entró
    for (const [k, b] of Object.entries(AREAS)) if (b.back === id || b.prev === id || b.exit?.to === id) out.add(k);
    return [...out].filter((k) => AREAS[k] && AREAS[k].act === a.act);
}

/** Primer paso del camino entre áreas (BFS); null si ya estás o no hay camino. */
function nextHop(from, to) {
    if (from === to) return null;
    const prev = { [from]: null };
    const q = [from];
    while (q.length) {
        const c = q.shift();
        for (const n of neighbours(c)) {
            if (n in prev) continue;
            prev[n] = c;
            if (n === to) {
                let h = n;
                while (prev[h] !== from) h = prev[h];
                return h;
            }
            q.push(n);
        }
    }
    return null;
}

export class QuestGuide {
    constructor(world) {
        this.w = world;
        this.t = 0;
        this.dir = null; // ángulo de la flecha
        this.alpha = 0;
        this.rows = []; // filas del seguimiento (para tocarlas)
    }

    get on() {
        return this.w.game.save?.settings?.questGuide !== false;
    }

    /** Misión a guiar: la elegida o la última avanzada, si sigue abierta en este acto. */
    _quest() {
        const w = this.w;
        const qs = w.qstate;
        const open = (n) => n && QUESTS[n] && QUESTS[n].act === w.act && qs[n] && qs[n] !== 'done';
        const pick = [w.story.guideQ, w.story.lastQ].find(open);
        if (pick) return String(pick);
        return Object.keys(QUESTS).find(open) || null;
    }

    /** {area, npc | obj | boss | pack | any} del paso actual. */
    target() {
        const w = this.w;
        // 0.99.5: si tienes un cadáver con tu equipo, la guía lleva primero a él
        const cs = w.story?.corpses || [];
        if (cs.length) {
            const c = cs.find((q) => q.area === w.area) || cs[cs.length - 1];
            return { area: c.area, corpse: [c.x, c.y] };
        }
        const q = this._quest();
        const s = q && w.qstate[q];
        const P = w.parts;
        const npc = (id) => ({ area: TOWNS[w.act], npc: id });
        if (!q) return this._nextGiver();
        switch (q) {
            case '1': return s === 'cleared' ? npc('akara') : { area: 'den', pack: true };
            case '2': return s === 'cleared' ? npc('kashya') : { area: 'burial', boss: 'b_bloodraven' };
            case '3': return s === 'cleared' ? npc('charsi') : { area: 'barracks', obj: 'malus', boss: 'b_smith' };
            case '4':
                return { active: { area: 'darkwood', obj: 'inifuss' }, scroll: npc('akara'), stones: { area: 'stony', obj: 'stone', to: 'tristram' }, tristram: { area: 'tristram', obj: 'cage' }, cleared: npc('akara') }[s];
            case '5': return { area: 'tower', boss: 'b_countess' };
            case '6': return s === 'cleared' ? npc('warriv') : { area: 'lair', boss: 'b_andariel' };
            case '7': return s === 'cleared' ? npc('atma') : { area: 'sewers', boss: 'b_radament' };
            case '8':
                if (s === 'active') return npc('cain');
                if (s === 'cube') return null; // se combina en el cubo
                if (s === 'parts') return !P.cube ? { area: 'halls2', obj: 'chest' } : !P.shaft ? { area: 'maggot2', obj: 'chest' } : { area: 'viper', obj: 'altar' };
                return { area: 'truetomb', obj: 'orifice' };
            case '9': return s === 'cleared' ? npc('drognan') : { area: 'viper', obj: 'altar' };
            case '10': return { area: 'sanctuary', obj: 'journal', boss: 'b_summoner' };
            case '11': return s === 'cleared' ? npc('jerhyn') : { area: 'sanctuary', obj: 'journal', boss: 'b_summoner' };
            case '12': return { active: { area: 'truetomb', obj: 'orifice' }, duriel: { area: 'duriel', boss: 'b_duriel' }, cleared: npc('jerhyn') }[s];
            case '13': return s === 'cleared' ? npc('alkor') : { area: 'temple', obj: 'lamesen' };
            case '14':
                if (s === 'cube') return null;
                if (s === 'cleared') return { area: 'travincal', obj: 'orb' };
                return !P.eye ? { area: 'spidercav', obj: 'chest' } : !P.brain ? { area: 'flayerdun2', obj: 'chest' } : !P.heart ? { area: 'ksewer2', obj: 'chest' } : { area: 'travincal', boss: 'b_council' };
            case '15': return s === 'cleared' ? npc('ormus') : { area: 'flayerjungle', obj: 'gidbinn' };
            case '16': return npc({ active: 'cain', meshif: 'meshif', bird: 'cain', alkor: 'alkor' }[s]);
            case '17': return s === 'cleared' ? npc('cain') : { area: 'travincal', boss: 'b_council' };
            case '18': return s === 'durance' ? { area: 'mephisto', boss: 'b_mephisto' } : w.qstate[14] === 'cleared' ? { area: 'travincal', obj: 'orb' } : null;
            case '19': return s === 'cleared' ? npc('tyrael') : { area: 'plains', boss: 'b_izual' };
            case '20': return w.story.hephasto ? { area: 'river', obj: 'forge' } : { area: 'river', boss: 'b_hephasto' };
            case '21': return s === 'diablo' ? { area: 'chaos', boss: 'b_diablo' } : { area: 'chaos', obj: 'seal' };
            case '25': return s === 'cleared' ? npc('larzuk') : { area: 'foothills', boss: 'b_shenk' };
            case '26': return s === 'cleared' ? npc('qualkehk') : { area: 'highlands', obj: 'prison' };
            case '27': return { malah: npc('malah'), cleared: npc('malah') }[s] || { area: 'anya', obj: 'anya' };
            case '28': return s === 'cleared' ? npc('anya') : { area: 'nihl', boss: 'b_nihlathak' };
            case '29': return s === 'altar' ? { area: 'summit', boss: 'b_talic' } : { area: 'summit', obj: 'altar5' };
            case '30': return s === 'baal' ? { area: 'wstone', boss: 'b_baal' } : { area: 'throne', pack: true };
        }
        return null;
    }

    /** Sin misión abierta: al PNJ que encarga la siguiente (o a quien te lleva al acto siguiente). */
    _nextGiver() {
        const w = this.w;
        const qs = w.qstate;
        for (const n of Object.keys(QUESTS)) {
            const Q = QUESTS[n];
            if (Q.act !== w.act || qs[n] || !Q.giver) continue;
            if (Q.after && qs[Q.after] !== 'done') continue;
            return { area: TOWNS[w.act], npc: Q.giver };
        }
        const last = Object.keys(QUESTS).filter((n) => QUESTS[n].act === w.act).every((n) => qs[n] === 'done');
        const travel = ['warriv', 'meshif', null, 'tyrael'][w.act];
        if (last && travel && TOWNS[w.act + 1]) return { area: TOWNS[w.act], npc: travel };
        return null;
    }

    /** Punto del mundo al que apuntar en el área actual. */
    _point(t) {
        const w = this.w;
        const g = w.game;
        if (!t) return null;
        if (w.area !== t.area) {
            const hop = nextHop(w.area, t.area);
            if (!hop) return null;
            const def = w.def;
            if (def.kind === 'field' && w.map) {
                if (hop === def.prev) return this._edge(w._edgeOf(def, 'prev')); // 0.97.5: campo con mapa
                if (hop === def.next) return this._edge(w._edgeOf(def, 'next'));
            }
            if (def.kind === 'field') {
                if (hop === def.prev) return [40, 800];
                if (hop === def.next) return [FIELD_W - 40, 800];
            }
            if (def.town && hop === def.exit?.to) return this._edge(def.exit.edge);
            const mk = w.marks.find((m) => m.to === hop);
            if (mk) return [mk.tx ?? mk.x, mk.ty ?? mk.y];
            const o = w.objs.find((q) => q.to === hop);
            if (o) return [o.x, o.y];
            return null;
        }
        if (t.corpse) return t.corpse;
        if (t.npc) {
            const n = g.story?.npcs.find((q) => q.def.id === t.npc);
            return n ? [n.x, n.y] : null;
        }
        if (t.obj) {
            const o = w.objs.find((q) => q.act === t.obj && q.state === 'nu');
            if (o) return [o.x, o.y];
            if (t.to) {
                const pp = w.objs.find((q) => q.to === t.to);
                if (pp) return [pp.x, pp.y];
            }
        }
        if (t.boss || t.pack) {
            const e = g.enemies.find((q) => (t.boss ? q._boss?.id === t.boss : q._area === w.area));
            if (e) return [e.x, e.y];
            const st = w.state[w.area];
            const pk = (st?.packs || []).filter((q) => !q.done && (t.pack || q.boss === t.boss));
            const p = g.player;
            if (pk.length) {
                const n = pk.reduce((a, q) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? q : a));
                return [n.x, n.y];
            }
        }
        return null;
    }

    /** Punto del borde del pueblo por el que se sale. */
    _edge(edge) {
        const m = this.w.map;
        if (!m?.meta) return null;
        const p = this.w.game.player;
        const rows = m.coll;
        const W = m.meta.coll.w;
        const H = rows.length;
        // la subcelda libre del borde más cercana al héroe
        let best = null;
        let bd = Infinity;
        const n = edge === 'E' || edge === 'W' ? H : W;
        for (let i = 0; i < n; i++) {
            const [sx, sy] = { E: [W - 2, i], W: [1, i], N: [i, 1], S: [i, H - 2] }[edge];
            if (rows[sy]?.[sx]) continue;
            const x = (m.meta.origin[0] + (sx - sy) * 16) * m.k;
            const y = (m.meta.origin[1] + (sx + sy) * 8) * m.k;
            const d = Math.hypot(x - p.x, y - p.y);
            if (d < bd) [best, bd] = [[x, y], d];
        }
        return best;
    }

    /** Siguiente punto del camino real por la colisión del mapa (cada ~0,6 s). */
    _via(goal) {
        const m = this.w.map;
        const p = this.w.game.player;
        if (!m?.meta || this.w.def.kind !== 'map') return goal;
        const k = m.k;
        const toSub = (x, y) => {
            const px = x / k - m.meta.origin[0];
            const py = y / k - m.meta.origin[1];
            return [Math.floor((py / 8 + px / 16) / 2), Math.floor((py / 8 - px / 16) / 2)];
        };
        const rows = m.coll;
        const W = m.meta.coll.w;
        const H = rows.length;
        const [ax, ay] = toSub(p.x, p.y);
        let [bx, by] = toSub(goal[0], goal[1]);
        bx = Math.max(0, Math.min(W - 1, bx));
        by = Math.max(0, Math.min(H - 1, by));
        if (ax < 0 || ay < 0 || ax >= W || ay >= H) return goal;
        const prev = new Int32Array(W * H).fill(-1);
        const start = ay * W + ax;
        prev[start] = start;
        const q = [start];
        let found = -1;
        let near = start;
        let nd = Infinity;
        for (let h = 0; h < q.length; h++) {
            const c = q[h];
            const cx = c % W;
            const cy = (c - cx) / W;
            const d = Math.abs(cx - bx) + Math.abs(cy - by);
            if (d < nd) [near, nd] = [c, d];
            if (d <= 1) {
                found = c;
                break;
            }
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nx = cx + dx;
                const ny = cy + dy;
                if (nx < 0 || ny < 0 || nx >= W || ny >= H || rows[ny][nx]) continue;
                const ni = ny * W + nx;
                if (prev[ni] !== -1) continue;
                prev[ni] = c;
                q.push(ni);
            }
        }
        // camino hasta el objetivo (o lo más cerca que se llega); la flecha mira 10 subceldas por delante
        const path = [];
        for (let c = found >= 0 ? found : near; c !== start && path.length < 4000; c = prev[c]) path.push(c);
        if (!path.length) return goal;
        const c = path[Math.max(0, path.length - 10)];
        const sx = c % W;
        const sy = (c - sx) / W;
        return [(m.meta.origin[0] + (sx - sy) * 16 + 0) * k, (m.meta.origin[1] + (sx + sy) * 8 + 8) * k];
    }

    update(dt) {
        const g = this.w.game;
        const p = g.player;
        this.t += dt;
        if (!this.on || !p || this.w.busy || g.talking) return this._fade(dt, false);
        this._calc = (this._calc || 0) - dt;
        if (this._calc <= 0) {
            this._calc = 0.6;
            const goal = this._point(this.target());
            this.goal = goal;
            this.via = goal ? this._via(goal) : null;
        }
        if (!this.goal || !this.via) return this._fade(dt, false);
        const d = Math.hypot(this.goal[0] - p.x, this.goal[1] - p.y);
        const a = Math.atan2(this.via[1] - p.y, this.via[0] - p.x);
        if (this.dir === null) this.dir = a;
        let da = a - this.dir;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        this.dir += da * Math.min(1, dt * 6);
        this._fade(dt, d > NEAR);
    }
    _fade(dt, show) {
        this.alpha += ((show ? 1 : 0) - this.alpha) * Math.min(1, dt * 4);
    }

    /** Halo y flecha (en coordenadas del mundo, encima de todo). */
    render(ctx) {
        const p = this.w.game.player;
        if (!p || this.alpha < 0.02) return;
        const hx = p.x;
        const hy = p.y - 112 + Math.sin(this.t * 2.2) * 3;
        ctx.save();
        ctx.globalAlpha = this.alpha;
        // halo: anillo dorado con brillo
        ctx.shadowColor = 'rgba(255, 220, 120, 0.9)';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#ffe08a';
        ctx.beginPath();
        ctx.ellipse(hx, hy, 27, 8.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#fff6d0';
        ctx.beginPath();
        ctx.ellipse(hx, hy - 1, 27, 8.5, 0, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
        // flecha que gira alrededor del halo hacia el objetivo
        if (this.dir !== null) {
            const r = 48 + Math.sin(this.t * 5) * 4;
            const ax = hx + Math.cos(this.dir) * r;
            const ay = hy + 6 + Math.sin(this.dir) * r * 0.55;
            ctx.translate(ax, ay);
            ctx.rotate(Math.atan2(Math.sin(this.dir) * 0.55, Math.cos(this.dir)));
            ctx.shadowBlur = 10;
            ctx.fillStyle = '#ffd34d';
            ctx.strokeStyle = '#5a3a00';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(21, 0);
            ctx.lineTo(-10, -14);
            ctx.lineTo(-4, 0);
            ctx.lineTo(-10, 14);
            ctx.closePath();
            ctx.stroke();
            ctx.fill();
        }
        ctx.restore();
    }

    /** Toque en el seguimiento de misiones: guía esa misión. */
    tap(x, y) {
        const r = this.rows.find((q) => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1);
        if (!r) return false;
        this.w.setGuide(r.q);
        return true;
    }
}
