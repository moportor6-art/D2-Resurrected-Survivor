/**
 * 0.98: botín fiel a D2 (TreasureClassEx, ItemRatio, monstats y SuperUniques; tools/d2/extract_drops.py).
 *
 * Cada monstruo tira su clase de tesoro (normal, campeón, único o la de misión la primera vez que cae un jefe de misión),
 * subida de nivel según el nivel del monstruo, como en D2 1.10+. Cada clase elige «picks» veces entre sus elementos o
 * «nada» (NoDrop); los elementos son otras clases (anidadas), clases automáticas por tipo y nivel («weap33»), códigos de
 * base, oro, pociones, gemas o runas. Como mucho 6 objetos por muerte.
 *
 * Calidad de cada pieza (ItemRatio): por orden único, conjunto, raro y mágico:
 *   probabilidad = (ratio − (nivel del objeto − nivel de la base) / divisor) × 128
 *   con Hallazgo mágico (efectivo con rendimientos decrecientes en único, conjunto y raro): × 100 / (100 + HM)
 *   sin bajar del mínimo; menos el modificador de la clase de tesoro (× (1 − mod / 1024)); sale si rand(prob) < 128.
 */
const URL = './assets/d2/data/drops.json';
let DATA = null;
export function loadDrops() {
    if (DATA || typeof fetch === 'undefined') return Promise.resolve(DATA);
    return fetch(URL)
        .then((r) => r.json())
        .then((d) => (DATA = d))
        .catch(() => null);
}
export const dropsReady = () => !!DATA;
export const _setDropsForTests = (d) => (DATA = d);

const MAX_DROPS = 6;
const QUAL = ['unique', 'set', 'rare', 'magic'];

/** Sube la clase de tesoro a la más alta de su grupo que permite el nivel del monstruo. */
function upgrade(name, mlvl) {
    const t = DATA.tc[name];
    if (!t?.g) return name;
    let best = name;
    let bl = t.l;
    for (const [n, x] of Object.entries(DATA.tc)) if (x.g === t.g && x.l <= mlvl && x.l > bl) (best = n), (bl = x.l);
    return best;
}

/** Clase automática («weap33»); si en ese tramo no hay ninguna base, la del tramo anterior. */
function autoPool(name) {
    if (DATA.auto[name]) return DATA.auto[name];
    const m = /^([a-z]+)(\d+)$/.exec(name);
    if (!m) return null;
    for (let n = +m[2] - 3; n > 0; n -= 3) if (DATA.auto[m[1] + n]) return DATA.auto[m[1] + n];
    return null;
}

/**
 * Lo que suelta un monstruo. Devuelve [{code, q}] (q = calidad, o null para lo que no tiene calidad),
 * [{gold: mul}] para el oro.
 * @param {{key:string, base?:string, elite?:string|null, boss?:boolean, quest?:boolean, diff?:number, mlvl:number, mf?:number, rng?:Function}} o
 */
export function rollTC(o) {
    if (!DATA) return null;
    const rng = o.rng || Math.random;
    // 0.99.6: un cofre empieza en su propia clase de tesoro («Act 1 Chest A»…)
    if (o.tc) {
        const out = [];
        if (DATA.tc[o.tc]) walk(upgrade(o.tc, o.mlvl), 0, [0, 0, 0, 0], out, rng, o);
        return out.slice(0, MAX_DROPS);
    }
    const row = DATA.mon[o.key] || DATA.mon[o.base];
    if (!row) return null;
    const cols = row[o.diff || 0] || row[0];
    const col = o.quest && cols[3] ? 3 : o.boss ? 2 : o.elite === 'unique' ? 2 : o.elite === 'champion' ? 1 : 0;
    const start = cols[col] || cols[0];
    if (!start) return [];
    const out = [];
    const mods = [0, 0, 0, 0];
    walk(upgrade(start, o.mlvl), 0, mods, out, rng, o);
    return out.slice(0, MAX_DROPS);
}

function walk(name, depth, mods, out, rng, o) {
    const t = DATA.tc[name];
    if (!t || depth > 12) return;
    const m = t.q.map((v, i) => Math.max(v, mods[i])); // el modificador más alto del camino
    const total = t.it.reduce((s, x) => s + x[1], 0);
    if (t.p < 0) {
        // picks negativos: cada elemento cae tantas veces como su probabilidad (jefes como el Consejo)
        let left = -t.p;
        for (const [n, c, mul] of t.it) for (let k = 0; k < c && left > 0 && out.length < MAX_DROPS; k++, left--) leaf(n, mul, depth, m, out, rng, o);
        return;
    }
    for (let i = 0; i < Math.max(1, t.p) && out.length < MAX_DROPS; i++) {
        let r = rng() * (total + t.nd);
        if (r < t.nd) continue; // nada
        r -= t.nd;
        for (const [n, c, mul] of t.it) {
            if ((r -= c) < 0) {
                leaf(n, mul, depth, m, out, rng, o);
                break;
            }
        }
    }
}

function leaf(n, mul, depth, mods, out, rng, o) {
    if (DATA.tc[n]) return walk(n, depth + 1, mods, out, rng, o);
    if (n === 'gld') return void out.push({ gold: mul || 256 });
    const pool = autoPool(n);
    const code = pool ? pool[Math.floor(rng() * pool.length)] : n;
    out.push({ code, q: DATA.base[code] ? quality(code, o.mlvl, o.mf || 0, mods, rng) : null });
}

/** Calidad de una pieza de equipo según ItemRatio (D2 1.10+). */
export function quality(code, ilvl, mf, mods = [0, 0, 0, 0], rng = Math.random) {
    const b = DATA.base[code];
    if (!b) return 'normal';
    const [qlvl, uber, cls] = b;
    const R = DATA.ratio[(cls ? 'class' : 'norm') + (uber ? 'uber' : '')] || DATA.ratio.norm;
    const eff = [(mf * 250) / (mf + 250), (mf * 500) / (mf + 500), (mf * 600) / (mf + 600), mf];
    for (let i = 0; i < 4; i++) {
        const [ratio, div, min] = R.slice(i * 3, i * 3 + 3);
        let ch = (ratio - (ilvl - qlvl) / Math.max(1, div)) * 128;
        ch = (ch * 100) / (100 + Math.max(0, eff[i]));
        ch = Math.max(ch, min);
        ch -= (ch * mods[i]) / 1024;
        if (rng() * ch < 128) return QUAL[i];
    }
    return 'normal';
}

/** Clave del monstruo para las tablas: jefe (b_…) o su familia (zombie, mummy…). */
export function monKey(e) {
    return e?._boss?.id || e?.type?.key || e?._key || null;
}
