/**
 * El equipo se ve en el héroe (0.75): el personaje se compone en tiempo real
 * por capas como en D2 (cabeza, torso, piernas, brazos, hombreras, mano
 * derecha, mano izquierda y escudo), con el orden de dibujo original de cada
 * fotograma (COF) y la animación del tipo de arma que lleva.
 *
 * Solo el héroe usa capas; si algo aún no ha cargado (o para la muerte) se
 * dibuja el sprite pre-compuesto de siempre.
 */
import { Animator, DRAW_SCALE, dirIndex, tintedFrame, loadBitmap } from './d2sprites.js';
import { D2DB } from './d2itemdb-data.js';
import { baseOf } from './d2items.js';

const DIR = './assets/d2/heroes/';
const ATLAS = new Map(); // tok/atlas -> { meta, imgs[] } | 'loading'
const MODEJ = new Map(); // tok/mode_wc -> json | 'loading' | null
let INDEX = {}; // tok -> { wc: [modes] }

function loadJSON(url) {
    return fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
}
function loadIndex(tok) {
    if (INDEX[tok]) return;
    INDEX[tok] = 'loading';
    loadJSON(`${DIR}${tok}/index.json`).then((j) => (INDEX[tok] = j || {}));
}
function loadMode(tok, key) {
    const k = tok + '/' + key;
    if (MODEJ.has(k)) return MODEJ.get(k);
    MODEJ.set(k, 'loading');
    loadJSON(`${DIR}${tok}/${key}.json`).then((j) => MODEJ.set(k, j));
    return 'loading';
}
function loadAtlas(tok, name) {
    const k = tok + '/' + name;
    if (ATLAS.has(k)) return ATLAS.get(k);
    ATLAS.set(k, 'loading');
    loadJSON(`${DIR}${tok}/${name}.json`).then((meta) => {
        if (!meta) return ATLAS.set(k, null);
        // 0.79.1: decodificadas fuera del hilo principal (antes, tirón de ~0,5 s en el primer golpe)
        Promise.all(meta.sheets.map((s) => loadBitmap(`${DIR}${tok}/${s}`))).then((imgs) => ATLAS.set(k, { meta, imgs }));
    });
    return 'loading';
}

const TOK_CLASS = { amazon: 'am', sorceress: 'so', necromancer: 'ne', paladin: 'pa', barbarian: 'ba', druid: 'dz', assassin: 'ai' };
const ARMOR = ['lit', 'med', 'hvy'];
const THRUST = new Set(['1ht']);

/**
 * Qué se ve con este equipo: código de cada capa y clase de arma.
 * `equip` = rpg.equip; `classId` = clase del héroe.
 */
export function gearLook(equip, classId) {
    const g = { HD: 'lit', TR: 'lit', LG: 'lit', RA: 'lit', LA: 'lit', S1: 'lit', S2: 'lit', RH: '', LH: '', SH: '' };
    // objetos de D2 por su código; los antiguos (arma inicial…) por el código de su base
    const base = (it) => (it ? D2DB.bases[it.code || baseOf(it)?.code] || null : null);
    const armor = base(equip?.armor);
    if (armor?.av) {
        const [t, l, ra, la, rs, ls] = armor.av;
        g.TR = ARMOR[t] || 'lit';
        g.LG = ARMOR[l] || 'lit';
        g.RA = ARMOR[ra] || 'lit';
        g.LA = ARMOR[la] || 'lit';
        g.S1 = ARMOR[rs] || 'lit';
        g.S2 = ARMOR[ls] || 'lit';
    } else if (equip?.armor) {
        g.TR = g.RA = g.LA = 'med';
    }
    const helm = base(equip?.helm);
    if (helm) g.HD = helm.gfx || 'lit';
    let wc = 'hth';
    const w = base(equip?.weapon);
    const off = equip?.shield;
    const offB = base(off);
    if (w) {
        const two = w.h2 && !(w.h12 && classId === 'barbarian');
        wc = (two ? w.wc2 : w.wc) || '1hs';
        if (wc === 'bow') g.LH = w.gfx;
        else g.RH = w.gfx;
        // la Asesina: garras; dos garras = ht2
        if (wc === 'ht1' && offB && offB.wc === 'ht1') {
            wc = 'ht2';
            g.LH = offB.gfx;
        }
    }
    if (off && off.slot === 'weapon' && offB && wc !== 'ht2') {
        // doble arma del Bárbaro: mano izquierda con un arma
        g.LH = offB.gfx;
        const r = THRUST.has(wc) ? 'j' : 's';
        const l = THRUST.has(offB.wc) ? 't' : 's';
        wc = r === 'j' ? '1js' : l === 't' ? '1js' : '1ss';
    } else if (offB && off.slot !== 'weapon') {
        g.SH = offB.gfx; // escudo (la segunda garra va en la mano izquierda, no en la capa del escudo)
    }
    return { gear: g, wc };
}

/**
 * Animador del héroe por capas. Se comporta como Animator (play/update/draw)
 * y si no puede componer usa el sprite pre-compuesto.
 */
export class LayeredAnimator extends Animator {
    constructor(tok) {
        super('chars', tok);
        this.look = { gear: {}, wc: 'hth' };
        this.sig = '';
        this.cache = new Map();
        loadIndex(tok);
    }

    /** Cambia el aspecto según el equipo. */
    setLook(look) {
        const sig = look.wc + '|' + Object.entries(look.gear).map(([k, v]) => k + v).join(',');
        if (sig === this.sig) return;
        this.sig = sig;
        this.look = look;
        this.cache.clear();
        // precargar lo habitual
        for (const m of ['nu', 'rn', 'a1', 'sc', 'gh', 'a2', 's1']) this._layered(m); // 0.79: también recibir golpe
    }

    /** Datos de la animación por capas si están listos (o null). */
    _layered(mode) {
        const idx = INDEX[this.tok];
        if (!idx || idx === 'loading') return null;
        let wc = this.look.wc;
        // si esa clase de arma no tiene la animación (p. ej. 1js sin «sc»), sin arma
        if (!idx[wc]?.includes(mode)) wc = idx['1hs']?.includes(mode) && wc !== 'hth' ? '1hs' : 'hth';
        if (!idx[wc]?.includes(mode)) return null;
        const m = loadMode(this.tok, `${mode}_${wc}`);
        if (!m || m === 'loading') return null;
        let ok = true;
        for (const c of Object.values(m.comps)) {
            const a = loadAtlas(this.tok, c.atlas);
            if (a === 'loading') ok = false;
        }
        return ok ? m : null;
    }

    _anim() {
        return this._layered(this.mode) || this.sprite?.data.anims[this.mode];
    }

    has(mode) {
        return super.has(mode) || !!this._layered(mode);
    }

    update(dt) {
        this.t += dt * this.speedMul;
        const a = this._anim();
        if (a && this.once && this.t * a.fps >= a.n) this.done = true;
    }

    get progress() {
        const a = this._anim();
        if (!a) return 1;
        return Math.min(1, (this.t * a.fps) / a.n);
    }

    /** Compone el fotograma (capas en el orden del COF) en un lienzo y lo guarda. */
    _compose(m, di, fi) {
        const key = `${this.mode}|${di}|${fi}`;
        const hit = this.cache.get(key);
        if (hit) return hit;
        const parts = [];
        let x0 = 1e9;
        let y0 = 1e9;
        let x1 = -1e9;
        let y1 = -1e9;
        for (const comp of m.prio[di]?.[fi] || []) {
            const code = this.look.gear[comp];
            if (!code) continue;
            const c = m.comps[comp];
            const at = c && ATLAS.get(this.tok + '/' + c.atlas);
            const fr = at?.meta?.codes?.[code]?.[di]?.[fi];
            if (!fr || !at.imgs[fr[0]]) continue;
            const [si, sx, sy, sw, sh, ox, oy] = fr;
            parts.push({ img: at.imgs[si], sx, sy, sw, sh, ox, oy, trans: c.trans, effect: c.effect });
            x0 = Math.min(x0, ox);
            y0 = Math.min(y0, oy);
            x1 = Math.max(x1, ox + sw);
            y1 = Math.max(y1, oy + sh);
        }
        if (!parts.length) return null;
        const cv = document.createElement('canvas');
        cv.width = x1 - x0;
        cv.height = y1 - y0;
        const g = cv.getContext('2d');
        for (const p of parts) {
            g.globalAlpha = p.trans ? ({ 0: 0.25, 1: 0.5, 2: 0.75 }[p.effect] ?? 0.6) : 1;
            g.drawImage(p.img, p.sx, p.sy, p.sw, p.sh, p.ox - x0, p.oy - y0, p.sw, p.sh);
        }
        const out = { cv, ox: x0, oy: y0 };
        if (this.cache.size > 600) this.cache.delete(this.cache.keys().next().value);
        this.cache.set(key, out);
        return out;
    }

    draw(ctx, x, y, opts = {}) {
        const m = this.mode === 'dt' ? null : this._layered(this.mode);
        if (!m) return super.draw(ctx, x, y, opts);
        const di = dirIndex(this.dirVec.x, this.dirVec.y, m.dirs);
        let fi = Math.floor(this.t * m.fps);
        fi = this.once ? Math.min(fi, m.n - 1) : fi % m.n;
        const f = this._compose(m, di, fi);
        if (!f) return super.draw(ctx, x, y, opts);
        const k = DRAW_SCALE * 2 * (opts.scale ?? 1); // capas a escala original (1)
        const prevA = ctx.globalAlpha;
        if (opts.alpha !== undefined) ctx.globalAlpha = prevA * opts.alpha;
        let src = f.cv;
        if (opts.filter) {
            const tf = tintedFrame(f.cv, 0, 0, f.cv.width, f.cv.height, opts.filter, `hero|${this.sig}|${this.mode}|${di}|${fi}|${opts.filter}`, true);
            if (tf) src = tf;
        }
        const dx = x + f.ox * k;
        const dy = y + f.oy * k;
        const dw = f.cv.width * k;
        const dh = f.cv.height * k;
        ctx.drawImage(src, 0, 0, src.width, src.height, dx, dy, dw, dh);
        if (opts.flash) {
            const op = ctx.globalCompositeOperation;
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = prevA * 0.55;
            ctx.drawImage(src, 0, 0, src.width, src.height, dx, dy, dw, dh);
            ctx.globalCompositeOperation = op;
        }
        ctx.globalAlpha = prevA;
        return true;
    }
}

export function heroTok(classId) {
    return TOK_CLASS[classId] || null;
}
