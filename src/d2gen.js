/**
 * Generación de objetos con los datos originales de D2 (0.65): bases, prefijos
 * y sufijos mágicos, raros, únicos, conjuntos, palabras rúnicas y runas.
 * Los niveles de D2 se escalan con D2_SCALE (un survivor dura ~30 niveles).
 */
import { D2DB } from './d2itemdb-data.js';
import { D2_SCALE, applyProp, procOf } from './d2props.js';

const S = D2_SCALE;
const RANGE_CODES = new Set(['dmg-fire', 'dmg-cold', 'dmg-ltng', 'dmg-mag', 'dmg-pois', 'dmg-norm', 'dmg-elem', 'dmg',
    'hit-skill', 'gethit-skill', 'att-skill', 'kill-skill', 'death-skill', 'levelup-skill', 'charged', 'aura']);
const CASTER = new Set(['orb', 'wand', 'staff']);

/** Bases de D2 convertidas al formato del juego (se añaden a BASES). */
export function buildD2Bases() {
    const out = [];
    for (const b of Object.values(D2DB.bases)) {
        const leg = b.c === 'leg'; // 0.99.9: la Pierna de Wirt (para el nivel de la vaca); nunca cae al azar ni se vende
        if ((!b.q && !leg) || b.t === 'tpot') continue; // objetos de misión y pociones arrojadizas fuera
        const mods = {};
        if (b.s === 'weapon') {
            const avg = ((b.d?.[0] || 0) + (b.d?.[1] || 0)) / 2;
            mods.damagePct = Math.round(Math.min(0.5, Math.max(0.02, avg * 0.006)) * 1000) / 1000;
            if (CASTER.has(b.w)) mods.areaPct = 0.03 * b.tier;
        } else if (b.ac && b.ac[1]) {
            mods.armor = Math.max(1, Math.round(((b.ac[0] + b.ac[1]) / 2) * 0.3));
        }
        out.push({
            id: 'd2:' + b.c,
            code: b.c,
            d2: b,
            slot: b.s,
            wtype: b.w,
            hand2: !!b.h2,
            cls: b.cls,
            name: b.n,
            tier: b.tier,
            qlvl: Math.max(1, Math.round(b.q * S)),
            req: Math.max(1, Math.round((b.r || 1) * S)),
            reqStr: Math.round(b.str * S),
            reqDex: Math.round(b.dex * S),
            maxSock: b.so || 0,
            mods,
            ...(leg ? { legacy: true } : {})
        });
    }
    return out;
}

const pickW = (list, w, rng) => {
    let t = 0;
    for (const x of list) t += w(x);
    let r = rng() * t;
    for (const x of list) if ((r -= w(x)) <= 0) return x;
    return list[list.length - 1];
};
const typeOk = (base, it, et) => {
    const ty = base.d2?.ty || [];
    return it.some((t) => ty.includes(t)) && !(et || []).some((t) => ty.includes(t));
};

/** Rueda los valores de una lista de propiedades [code, param, min, max]. */
export function rollProps(list, rng) {
    return list.map(([c, p, lo, hi]) => {
        if (RANGE_CODES.has(c)) return [c, p, lo, hi];
        const a = Math.min(lo, hi);
        const b = Math.max(lo, hi);
        return [c, p, a + Math.floor(rng() * (b - a + 1))];
    });
}

function rollAffix(kind, base, ilvl, rng, rare, usedGroups, classId) {
    const d2lvl = ilvl / S;
    const src = kind === 'p' ? D2DB.prefixes : D2DB.suffixes;
    const pool = src.filter(
        (a) =>
            a.q <= d2lvl &&
            (!a.mx || a.mx >= d2lvl) &&
            (!rare || a.rare) &&
            !usedGroups.has(a.gr) &&
            (!a.cls || a.cls === classId) &&
            typeOk(base, a.it, a.et)
    );
    if (!pool.length) return null;
    const a = pickW(pool, (x) => Math.max(1, x.fr), rng);
    usedGroups.add(a.gr);
    return a;
}

const affixName = (a, g) => (typeof a.n === 'string' ? a.n : a.n?.[g] || a.n?.m || '');

/** Objeto mágico o raro con afijos reales de D2. */
export function makeAffixed(item, base, rarity, ilvl, rng, classId) {
    const used = new Set();
    const g = base.d2?.g || 'm';
    let props = [];
    if (rarity === 'magic') {
        const want = rng() < 0.5 ? ['p', 's'] : [rng() < 0.5 ? 'p' : 's'];
        const got = {};
        for (const k of want) {
            const a = rollAffix(k, base, ilvl, rng, false, used, classId);
            if (a) {
                got[k] = a;
                props = props.concat(rollProps(a.p, rng));
            }
        }
        item.name = [base.name, got.p ? affixName(got.p, g) : '', got.s ? affixName(got.s, g) : ''].filter(Boolean).join(' ');
    } else {
        const n = 3 + Math.floor(rng() * 4); // 3-6 afijos (máx. 3 prefijos y 3 sufijos)
        let pc = 0;
        let sc = 0;
        for (let i = 0; i < n * 2 && pc + sc < n; i++) {
            const k = (rng() < 0.5 && pc < 3) || sc >= 3 ? 'p' : 's';
            const a = rollAffix(k, base, ilvl, rng, true, used, classId);
            if (!a) continue;
            if (k === 'p') pc++;
            else sc++;
            props = props.concat(rollProps(a.p, rng));
        }
    }
    item.props = props;
    return item;
}

/** Únicos y piezas de conjunto que pueden caer con este nivel y para este personaje. */
/** 0.78: los hechizos únicos (Aniquilus, Antorcha, Fortuna de Gheed) tienen su propia tirada muy rara. */
export const UNIQUE_CHARMS = ['Annihilus', 'Hellfire Torch', "Gheed's Fortune"];
export function uniquePool(ilvl, allowBase, slot) {
    return D2DB.uniques.filter((u) => {
        const b = baseByCode(u.c);
        if (UNIQUE_CHARMS.includes(u.id)) return false;
        return b && u.q * S <= ilvl + 3 && (!slot || b.slot === slot) && (!allowBase || allowBase(b, b.slot));
    });
}
export function setPool(ilvl, allowBase, slot) {
    return D2DB.setitems.filter((u) => {
        const b = baseByCode(u.c);
        return b && u.q * S <= ilvl + 3 && (!slot || b.slot === slot) && (!allowBase || allowBase(b, b.slot));
    });
}

let BASE_BY_CODE = null;
let BASE_LIST = null;
export function registerBases(list) {
    BASE_LIST = list;
    BASE_BY_CODE = new Map(list.filter((b) => b.d2).map((b) => [b.code, b]));
}
export function baseByCode(code) {
    return BASE_BY_CODE?.get(code) || null;
}

/** Runa de D2 por índice (0 = El). */
export function d2Rune(idx) {
    return D2DB.runes[idx] || null;
}
const RUNE_IDX = new Map(D2DB.runes.map((r, i) => [r.c, i]));

/** ¿Las runas engastadas forman una palabra rúnica de D2 para esta base? */
export function matchD2Runeword(item, runeNames, allNames) {
    const base = baseByCode(item.code || '') || null;
    if (!base) return null;
    const codes = item.socketed.map((n) => 'r' + String(allNames.indexOf(n) + 1).padStart(2, '0'));
    return (
        D2DB.runewords.find(
            (rw) => rw.runes.length === item.sockets && rw.runes.length === codes.length && rw.runes.every((c, i) => c === codes[i]) && typeOk(base, rw.it, rw.et)
        ) || null
    );
    void runeNames;
    void RUNE_IDX;
}

/** Propiedades de una runa engastada según dónde está (arma / casco y armadura / escudo). */
export function runeSocketProps(idx, slot) {
    const r = D2DB.runes[idx];
    if (!r) return [];
    const list = slot === 'weapon' ? r.w : slot === 'shield' ? r.s : r.h;
    return list.map(([c, p, lo, hi]) => [c, p, lo, hi]);
}

/** Modificadores y efectos de un objeto de D2. */
export function d2ItemMods(item, out, base) {
    for (const p of item.props || []) applyProp(out, p, base?.d2);
    return out;
}
export function d2ItemProcs(item, out = []) {
    for (const p of item.props || []) {
        const pr = procOf(p);
        if (pr) out.push(pr);
    }
    return out;
}
void BASE_LIST;

// ------------------------------------------------------------- gemas (0.7)
export const GEM_BY_CODE = new Map(D2DB.gems.map((g) => [g.c, g]));
export const GEM_KIND_ES = { amethyst: 'Amatista', topaz: 'Topacio', sapphire: 'Zafiro', emerald: 'Esmeralda', ruby: 'Rubí', diamond: 'Diamante', skull: 'Cráneo' };
export function gemOf(kind, grade) {
    return D2DB.gems.find((g) => g.k === kind && g.g === grade) || null;
}
/** Propiedades de una gema engastada según dónde está. */
export function gemSocketProps(code, slot) {
    const g = GEM_BY_CODE.get(code);
    if (!g) return [];
    return slot === 'weapon' ? g.w : slot === 'shield' ? g.s : g.h;
}
