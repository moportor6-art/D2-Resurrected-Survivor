/**
 * @module rpg-items
 * @description Item factory and helpers for the RPG layer: rarity rolls,
 * affix rolling, uniques / set pieces, runes, runewords, potions, drop tables,
 * prices and tooltips. Pure functions (the RNG is injectable) so everything is
 * unit-testable without a DOM.
 *
 * Dependencies: ./rpg-data.js
 */

import {
    AFFIXES,
    BASES,
    MAX_SOCKETS,
    POTIONS,
    RARE_NAMES_A,
    RARE_NAMES_B,
    RARITY,
    RUNES,
    RUNE_BY_NAME,
    RUNEWORDS,
    SETS,
    SLOT_INFO,
    STAT_INFO,
    UNIQUES
} from './rpg-data.js';
import { D2DB } from './d2itemdb-data.js';
import { D2COST } from './d2cost-data.js';
import { GEM_BY_CODE, UNIQUE_CHARMS, gemOf, gemSocketProps, baseByCode, d2ItemMods, makeAffixed, matchD2Runeword, rollProps, runeSocketProps, setPool, uniquePool } from './d2gen.js';
import { applyProp, propText } from './d2props.js';
import { baseClass } from './d2villains.js';

let _uidCounter = 0;
export function newUid() {
    _uidCounter++;
    return (
        Date.now().toString(36) +
        _uidCounter.toString(36) +
        Math.floor(Math.random() * 46656).toString(36)
    );
}

function pickWeighted(list, weightOf, rng) {
    let total = 0;
    for (const x of list) total += weightOf(x);
    if (total <= 0) return list[Math.floor(rng() * list.length)];
    let r = rng() * total;
    for (const x of list) {
        r -= weightOf(x);
        if (r <= 0) return x;
    }
    return list[list.length - 1];
}

export function addMods(out, mods) {
    for (const k in mods) out[k] = (out[k] || 0) + mods[k];
    return out;
}

function roundStat(stat, v) {
    const fmt = STAT_INFO[stat]?.fmt;
    if (fmt === 'flat') return Math.max(1, Math.round(v));
    if (fmt === 'dec') return Math.round(v * 100) / 100;
    return Math.round(v * 1000) / 1000;
}

/** Affix strength grows with item level: ×0.55 at ilvl 0 → ×1.45 at ilvl 50+. */
export function ilvlScale(ilvl) {
    return 0.55 + (Math.min(Math.max(ilvl, 0), 50) / 50) * 0.9;
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------
export function formatStat(stat, val) {
    const info = STAT_INFO[stat];
    if (!info) return `${stat}: ${val}`;
    let num;
    switch (info.fmt) {
        case 'pct':
            num = `${Math.round(val * 100)}%`;
            break;
        case 'pct1':
            num = `${(Math.round(val * 1000) / 10).toString()}%`;
            break;
        case 'dec':
            num = `${Math.round(val * 100) / 100}`;
            break;
        default:
            num = `${Math.round(val)}`;
    }
    return `+${num} ${info.label}`;
}

export function itemColor(item) {
    return RARITY[item?.rarity]?.color || '#ffffff';
}

// ---------------------------------------------------------------------------
// Mods aggregation
// ---------------------------------------------------------------------------
export function socketKind(item) {
    return item.slot === 'weapon' ? 'weapon' : 'armor';
}

/** Nombre visible de lo engastado: runa, gema («g:código») o joya («j:uid»). */
export function socketName(item, entry) {
    if (entry.startsWith('g:')) return GEM_BY_CODE.get(entry.slice(2))?.n || 'Gema';
    if (entry.startsWith('j:')) return item.jewels?.[entry.slice(2)]?.name || 'Joya';
    return entry;
}
/** Propiedades [code,param,min,max] de algo engastado (gema o joya); las runas van aparte. */
export function socketEntryProps(item, entry) {
    if (entry.startsWith('g:')) return gemSocketProps(entry.slice(2), item.slot);
    if (entry.startsWith('j:')) return (item.jewels?.[entry.slice(2)]?.props || []).map((p) => [p[0], p[1], p[2], p[3] ?? p[2]]);
    return null;
}

/** Total stat bonuses of one gear item: base + affixes + runes + runeword. */
export function itemMods(item, out = {}) {
    if (!item || item.kind !== 'gear') return out;
    addMods(out, item.mods || {});
    for (const a of item.affixes || []) out[a.stat] = (out[a.stat] || 0) + a.val;
    // 0.65: propiedades originales de D2 (afijos, únicos, conjuntos, palabras rúnicas)
    if (item.props) d2ItemMods(item, out, item.code ? baseByCode(item.code) : null);
    const kind = socketKind(item);
    for (const name of item.socketed || []) {
        const sp = socketEntryProps(item, name);
        if (sp) {
            for (const p of sp) applyProp(out, p, null);
            continue;
        }
        const r = RUNE_BY_NAME[name];
        if (!r) continue;
        if (item.code) for (const p of runeSocketProps(r.idx, item.slot)) applyProp(out, [p[0], p[1], p[2], p[3]], null);
        else addMods(out, r[kind]);
    }
    if (item.runeword && !item.props) {
        const rw = RUNEWORDS.find((x) => x.id === item.runeword);
        if (rw) addMods(out, rw.mods);
    }
    return out;
}

// ---------------------------------------------------------------------------
// Runes / sockets / runewords
// ---------------------------------------------------------------------------
export function canSocket(item) {
    return !!item && item.kind === 'gear' && (item.socketed?.length || 0) < (item.sockets || 0);
}

export function matchRuneword(item) {
    if (!item || item.kind !== 'gear' || item.rarity !== 'normal') return null;
    if (!item.sockets || item.socketed.length !== item.sockets) return null;
    return (
        RUNEWORDS.find(
            (rw) =>
                rw.slots.includes(item.slot) &&
                rw.runes.length === item.socketed.length &&
                rw.runes.every((r, i) => r === item.socketed[i])
        ) || null
    );
}

/** Engasta una gema o una joya (0.7). Mutates `item`. */
export function insertGemOrJewel(item, src) {
    if (!canSocket(item)) return { ok: false, reason: 'Sin ranuras libres' };
    if (src.kind === 'gem') item.socketed.push('g:' + src.code);
    else if (src.kind === 'gear' && src.slot === 'jewel') {
        item.jewels = item.jewels || {};
        item.jewels[src.uid] = src;
        item.socketed.push('j:' + src.uid);
    } else return { ok: false, reason: 'No se puede engastar' };
    return { ok: true };
}

/** Mutates `item`. Returns { ok, reason?, runeword? }. */
export function insertRune(item, runeName) {
    if (!RUNE_BY_NAME[runeName]) return { ok: false, reason: 'Runa desconocida' };
    if (!canSocket(item)) return { ok: false, reason: 'Sin ranuras libres' };
    item.socketed.push(runeName);
    if (item.code && item.rarity === 'normal' && item.socketed.length === item.sockets) {
        const d2rw = matchD2Runeword(item, null, RUNES.map((r) => r.name));
        if (d2rw) {
            item.runeword = d2rw.id;
            item.rarity = 'runeword';
            item.name = d2rw.n;
            item.props = (item.props || []).concat(rollProps(d2rw.p, Math.random));
            return { ok: true, runeword: { name: d2rw.n } };
        }
        return { ok: true };
    }
    const rw = matchRuneword(item);
    if (rw) {
        item.runeword = rw.id;
        item.rarity = 'runeword';
        item.name = rw.name;
        return { ok: true, runeword: rw };
    }
    return { ok: true };
}

/** Larzuk-style: add one socket to a Normal item. Mutates; returns bool. */
export function addSocket(item) {
    if (!item || item.kind !== 'gear' || item.rarity !== 'normal') return false;
    const max = !MAX_SOCKETS[item.slot] ? 0 : item.code ? baseByCode(item.code)?.maxSock || 0 : MAX_SOCKETS[item.slot] || 0;
    if ((item.sockets || 0) >= max) return false;
    item.sockets = (item.sockets || 0) + 1;
    return true;
}

/**
 * 0.99.4: huecos de Larzuk (recompensa del Asedio de Harrogath), como en D2: cualquier pieza sin huecos que admita;
 * una normal recibe los que permite su base, una mágica 1 o 2, una rara, única o de conjunto 1.
 */
export function larzukSocket(item, rng = Math.random) {
    if (!item || item.kind !== 'gear' || item.sockets) return 0;
    const max = !MAX_SOCKETS[item.slot] ? 0 : item.code ? baseByCode(item.code)?.maxSock || 0 : MAX_SOCKETS[item.slot] || 0;
    if (!max) return 0;
    const n = item.rarity === 'normal' ? max : item.rarity === 'magic' ? Math.min(max, rng() < 0.5 ? 1 : 2) : 1;
    item.sockets = n;
    item.socketed = item.socketed || [];
    return n;
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------
const SLOT_WEIGHTS = {
    weapon: 14,
    armor: 10,
    helm: 8,
    shield: 8,
    gloves: 8,
    boots: 8,
    belt: 8,
    amulet: 6,
    ring: 10,
    charm: 8,
    jewel: 3
};

export function pickBase(slot, ilvl, rng = Math.random, allow = null) {
    // 0.65: bases originales de D2 cuyo nivel de calidad (escalado) ya toca
    let pool = BASES.filter((b) => !b.legacy && b.slot === slot && b.qlvl <= ilvl && (!allow || allow(b, slot)));
    if (!pool.length) pool = BASES.filter((b) => !b.legacy && b.slot === slot && (!allow || allow(b, slot)));
    if (!pool.length) pool = BASES.filter((b) => b.slot === slot && (!allow || allow(b, slot)));
    if (!pool.length) return null;
    // las más cercanas a tu nivel pesan más (como el tesoro de D2)
    return pickWeighted(pool, (b) => 1 + (b.qlvl || 1) / Math.max(1, ilvl) * 2, rng);
}

function rollAffixValue(aff, ilvl, rng) {
    const [lo, hi] = aff.range;
    return roundStat(aff.stat, (lo + (hi - lo) * rng()) * ilvlScale(ilvl));
}

function rollAffixes(slot, count, ilvl, rng, kindsAllowed) {
    const chosen = [];
    const usedStats = new Set();
    const kindCount = { prefix: 0, suffix: 0 };
    for (let i = 0; i < count; i++) {
        const pool = AFFIXES.filter(
            (a) =>
                a.slots.includes(slot) &&
                !usedStats.has(a.stat) &&
                kindCount[a.kind] < 3 &&
                (!kindsAllowed || kindsAllowed.includes(a.kind))
        );
        if (!pool.length) break;
        const a = pickWeighted(pool, (x) => x.w, rng);
        usedStats.add(a.stat);
        kindCount[a.kind]++;
        chosen.push({ def: a, stat: a.stat, val: rollAffixValue(a, ilvl, rng) });
    }
    return chosen;
}

function rollSockets(slot, rng) {
    const max = MAX_SOCKETS[slot] || 0;
    if (!max || rng() > 0.4) return 0;
    const r = rng();
    const n = r < 0.25 ? 1 : r < 0.6 ? 2 : r < 0.85 ? 3 : 4;
    return Math.min(n, max);
}

function baseItem(slot, base, rarity, ilvl) {
    return {
        uid: newUid(),
        kind: 'gear',
        slot,
        baseId: base?.id || null,
        base: base?.name || SLOT_INFO[slot]?.name || slot,
        name: base?.name || slot,
        rarity,
        ilvl,
        req: base?.req || 1,
        mods: { ...(base?.mods || {}) },
        affixes: [],
        sockets: 0,
        socketed: [],
        ...(base?.d2 ? { code: base.code, reqStr: base.reqStr || 0, reqDex: base.reqDex || 0, props: [] } : {})
    };
}

function makeFixed(def, rarity, ilvl, rng, extra = {}) {
    const base = BASES.find((b) => b.name === def.base) || BASES.find((b) => b.slot === def.slot);
    const item = baseItem(def.slot, base, rarity, ilvl);
    item.name = def.name;
    item.base = def.base;
    item.req = def.req;
    item.mods = {}; // fixed items carry only their own rolled affixes
    for (const stat in def.mods) {
        const [lo, hi] = def.mods[stat];
        item.affixes.push({ stat, val: roundStat(stat, lo + (hi - lo) * rng()), fixed: true });
    }
    return Object.assign(item, extra);
}

export function rollRarity(rng = Math.random, { mf = 0, boss = false, minRarity = 'normal' } = {}) {
    const boost = 1 + Math.max(0, mf);
    let u = 0.012 * boost;
    let s = 0.01 * boost;
    let rare = 0.085 * boost;
    let magic = 0.33 * boost;
    if (boss) {
        u *= 5;
        s *= 5;
        rare = 0.35 * boost;
        magic = 0.5;
    }
    const r = rng();
    let out = 'normal';
    if (r < u) out = 'unique';
    else if (r < u + s) out = 'set';
    else if (r < u + s + rare) out = 'rare';
    else if (r < u + s + rare + magic) out = 'magic';
    const order = ['normal', 'magic', 'rare', 'unique', 'set'];
    if (order.indexOf(out) < order.indexOf(minRarity)) out = minRarity;
    return out;
}

/**
 * Create one gear item.
 * @param {{ilvl?:number, slot?:string, rarity?:string, mf?:number, boss?:boolean,
 *          minRarity?:string, rng?:()=>number}} opts
 */
export function generateItem(opts = {}) {
    const rng = opts.rng || Math.random;
    const ilvl = Math.max(1, Math.floor(opts.ilvl || 1));
    let rarity =
        opts.rarity || rollRarity(rng, { mf: opts.mf, boss: opts.boss, minRarity: opts.minRarity });

    const allowBase = opts.allow || null;
    // pieza o único concretos (pruebas, recompensas)
    if (opts.d2set) {
        rarity = 'set';
        opts = { ...opts, _piece: D2DB.setitems.find((x) => x.id === opts.d2set) };
    }
    if (opts.d2unique) {
        rarity = 'unique';
        opts = { ...opts, _uniq: D2DB.uniques.find((x) => x.id === opts.d2unique) };
    }
    // 0.98: base concreta (botín de D2): el único o el conjunto ha de ser de esa base y de su nivel; si no hay, como D2:
    // un único fallido sale raro y un conjunto fallido, mágico
    if (opts.code && !opts._uniq && rarity === 'unique') {
        const pool = D2DB.uniques.filter((u) => u.c === opts.code && (u.q || 1) <= ilvl && !UNIQUE_CHARMS.includes(u.id));
        if (pool.length) opts = { ...opts, _uniq: pickWeighted(pool, (x) => Math.max(1, x.rar || 1), rng) };
        else rarity = 'rare';
    }
    if (opts.code && !opts._piece && rarity === 'set') {
        const pool = D2DB.setitems.filter((u) => u.c === opts.code && (u.q || 1) <= ilvl);
        if (pool.length) opts = { ...opts, _piece: pool[Math.floor(rng() * pool.length)] };
        else rarity = 'magic';
    }
    if (rarity === 'unique') {
        const pool = opts._uniq ? [opts._uniq] : uniquePool(ilvl, allowBase, opts.slot);
        if (pool.length) {
            const u = pickWeighted(pool, (x) => Math.max(1, x.rar || 1), rng);
            const base = baseByCode(u.c);
            const item = baseItem(base.slot, base, 'unique', ilvl);
            item.name = u.n;
            item.unique = true;
            item.d2u = u.id;
            item.req = Math.max(base.req, Math.round((u.r || 1) * 0.5));
            item.props = rollProps(u.p, rng);
            return item;
        }
        rarity = 'rare';
    }
    if (rarity === 'set') {
        const pool = opts._piece ? [opts._piece] : setPool(ilvl, allowBase, opts.slot);
        if (pool.length) {
            const piece = pool[Math.floor(rng() * pool.length)];
            const base = baseByCode(piece.c);
            const item = baseItem(base.slot, base, 'set', ilvl);
            item.name = piece.n;
            item.set = piece.set;
            item.setPiece = piece.id;
            item.req = Math.max(base.req, Math.round((piece.r || 1) * 0.5));
            item.props = rollProps(piece.p, rng);
            return item;
        }
        rarity = 'rare';
    }

    const forced = opts.code ? baseByCode(opts.code) : null;
    const slot = forced?.slot || opts.slot || pickWeighted(Object.keys(SLOT_WEIGHTS), (k) => SLOT_WEIGHTS[k], rng);
    // botín de tu personaje: solo bases que puede usar (0.6)
    const base = forced || pickBase(slot, ilvl, rng, opts.allow) || pickBase(slot, ilvl, rng);
    if (slot === 'charm' && (rarity === 'normal' || rarity === 'rare')) rarity = 'magic';
    if (slot === 'jewel' && rarity === 'normal') rarity = 'magic';
    const item = baseItem(slot, base, rarity, ilvl);
    if (rarity === 'normal') {
        // ranuras: hasta las de la base (limitadas por el nivel, como en D2)
        const max = Math.min(base.maxSock || 0, ilvl < 13 ? 3 : ilvl < 20 ? 4 : 6, slot === 'shield' || slot === 'helm' ? 3 : 6);
        item.sockets = max && rng() < 0.4 ? 1 + Math.floor(rng() * max) : 0;
        return item;
    }
    makeAffixed(item, base, rarity, ilvl, rng, opts.classId || null);
    if (rarity === 'rare') {
        item.name = `${RARE_NAMES_A[Math.floor(rng() * RARE_NAMES_A.length)]} ${RARE_NAMES_B[Math.floor(rng() * RARE_NAMES_B.length)]}`;
    }
    // requisito de nivel: el del afijo más exigente (escalado)
    item.req = Math.max(base.req, Math.min(Math.round(ilvl * 0.6), base.req + 12));
    return item;
}

/** Gema de D2 (0.7): la calidad depende del nivel (fragmentada → perfecta). */
export function generateGem(ilvl, rng = Math.random, kind = null, grade = null) {
    const kinds = ['amethyst', 'topaz', 'sapphire', 'emerald', 'ruby', 'diamond', 'skull'];
    const k = kind || kinds[Math.floor(rng() * kinds.length)];
    const top = Math.min(4, Math.floor(ilvl / 9));
    const g = grade ?? Math.max(0, top - (rng() < 0.6 ? 0 : rng() < 0.7 ? 1 : 2));
    const def = gemOf(k, g);
    return { uid: newUid(), kind: 'gem', code: def.c, name: def.n, gem: k, grade: g, rarity: 'gem' };
}

export function generateRune(ilvl, rng = Math.random, boost = 0) {
    const maxIdx = Math.min(RUNES.length - 1, Math.floor(ilvl / 2) + boost);
    const idxs = Array.from({ length: maxIdx + 1 }, (_, i) => i);
    const idx = pickWeighted(idxs, (i) => Math.exp(-0.4 * i), rng);
    return { uid: newUid(), kind: 'rune', idx, name: RUNES[idx].name, rarity: 'rune' };
}

export function generatePotion(ilvl, rng = Math.random, pid) {
    if (!pid) {
        const tier = Math.min(5, 1 + Math.floor(ilvl / 9));
        pid = rng() < 0.45 ? `mp${tier}` : `hp${tier}`;
        if (rng() < 0.08) pid = tier >= 5 ? 'rv2' : 'rv1';
        else if (rng() < 0.06) pid = rng() < 0.5 ? 'an1' : 'th1';
    }
    return { uid: newUid(), kind: 'potion', pid, name: POTIONS[pid].name, rarity: 'potion' };
}

/** Class starter weapon base id, equipped at run start. */
export function generateStarterWeapon(baseId) {
    const base = BASES.find((b) => b.id === baseId) || BASES.find((b) => b.slot === 'weapon');
    return baseItem(base.slot, base, 'normal', 1);
}

/**
 * What an enemy drops when it dies.
 * @returns {Array<{kind:'gold',amount:number}|object>} payloads (gold or items)
 */
/** 0.78: hechizo único (Aniquilus, Antorcha del fuego del infierno, Fortuna de Gheed). */
const CLS_CODE = { amazon: 'ama', sorceress: 'sor', necromancer: 'nec', paladin: 'pal', barbarian: 'bar', druid: 'dru', assassin: 'ass' };
export function generateUniqueCharm(ilvl, rng = Math.random, classId = null, id = null) {
    const pick = id || pickWeighted(UNIQUE_CHARMS, (x) => ({ "Gheed's Fortune": 5, 'Hellfire Torch': 3, Annihilus: 2 })[x] || 1, rng);
    const it = generateItem({ ilvl, rng, d2unique: pick });
    // la Antorcha da +3 a las habilidades de una clase: aquí, de la tuya
    it.props = (it.props || []).map((p) => (p[0] === 'randclassskill' ? [CLS_CODE[baseClass(classId)] || 'ama', '', 3] : p));
    return it;
}

/** 0.99.5: tótem de inmortalidad (sustituye al pergamino de identificación): al morir en la Historia se gasta uno y vuelves
 *  al campamento con todo tu equipo (sin cadáver ni pérdida de oro). */
export function makeTotem() {
    return { uid: newUid(), kind: 'totem', code: 'toa', name: 'Tótem de inmortalidad', rarity: 'unique' };
}
export const TOTEM_FROM_ISC = 0.25;

const D2_POTION = { hp1: 'hp1', hp2: 'hp2', hp3: 'hp3', hp4: 'hp4', hp5: 'hp5', mp1: 'mp1', mp2: 'mp2', mp3: 'mp3', mp4: 'mp4', mp5: 'mp5', rvs: 'rv1', rvl: 'rv2', yps: 'an1', wms: 'th1' };

/**
 * 0.98: convierte lo que salió de las clases de tesoro de D2 (d2drop.js) en objetos del juego.
 * Lo que aquí no existe (llaves, flechas, pergaminos, orejas, pociones de gas) no cae.
 */
export function d2DropItems(list, { ilvl, gf = 0, classId = null, rng = Math.random, allow = null, totem = false }) {
    const out = [];
    for (const d of list) {
        if (d.code === 'isc') {
            // sin pergaminos de identificación (todo sale identificado): en la Historia, a veces un tótem de inmortalidad
            if (totem && rng() < TOTEM_FROM_ISC) out.push(makeTotem());
            continue;
        }
        if (d.gold) {
            const amount = Math.round((3 + ilvl * 1.6) * (0.6 + rng() * 0.8) * (1 + gf) * (d.gold / 256));
            out.push({ kind: 'gold', amount: Math.max(1, amount) });
            continue;
        }
        const c = d.code;
        if (D2_POTION[c]) {
            if (POTIONS[D2_POTION[c]]) out.push(generatePotion(ilvl, rng, D2_POTION[c]));
            continue;
        }
        const rm = /^r(\d\d)$/.exec(c);
        if (rm) {
            const idx = Number(rm[1]) - 1;
            if (RUNES[idx]) out.push({ uid: newUid(), kind: 'rune', idx, name: RUNES[idx].name, rarity: 'rune' });
            continue;
        }
        const gem = GEM_BY_CODE.get(c);
        if (gem) {
            out.push({ uid: newUid(), kind: 'gem', code: gem.c, name: gem.n, gem: gem.k, grade: gem.g, rarity: 'gem' });
            continue;
        }
        const base = baseByCode(c);
        if (!base) continue;
        if (allow && !allow(base, base.slot)) continue; // Survivor: solo lo que tu personaje puede usar
        out.push(generateItem({ ilvl, code: c, rarity: d.q || 'normal', classId, rng }));
    }
    return out;
}

export function rollDrops({ ilvl, mf = 0, gf = 0, boss = false, elite = false, classId = null, rng = Math.random, allow = null }) {
    const out = [];
    // 0.78: hechizos únicos «chetados»: muy raros, solo de jefes (2 %) y élites (0,4 %), algo más con hallazgo mágico
    const uc = (boss ? 0.02 : elite ? 0.004 : 0) * (1 + Math.min(2, mf) * 0.25);
    if (uc && rng() < uc) out.push(generateUniqueCharm(ilvl, rng, classId));
    if (boss || rng() < 0.18) {
        const amount = Math.round((3 + ilvl * 1.6) * (0.6 + rng() * 0.8) * (1 + gf) * (boss ? 12 : 1));
        out.push({ kind: 'gold', amount: Math.max(1, amount) });
    }
    const potions = boss ? 2 : rng() < 0.035 ? 1 : 0;
    for (let i = 0; i < potions; i++) out.push(generatePotion(ilvl, rng));
    const gearRolls = boss ? 2 + Math.floor(rng() * 2) : rng() < 0.022 ? 1 : 0;
    for (let i = 0; i < gearRolls; i++) {
        out.push(generateItem({ ilvl: ilvl + (boss ? 3 : 0), mf, boss, minRarity: boss ? 'rare' : 'normal', rng, allow }));
    }
    if (rng() < (boss ? 0.45 : 0.004)) out.push(generateRune(ilvl, rng, boss ? 2 : 0));
    if (rng() < (boss ? 0.6 : 0.009)) out.push(generateGem(ilvl, rng)); // 0.7: gemas
    return out;
}

// ---------------------------------------------------------------------------
// Prices
// ---------------------------------------------------------------------------
export function sellPrice(item) {
    if (!item) return 0;
    if (item.kind === 'totem') return 2500;
    if (item.kind === 'potion') return Math.round(POTIONS[item.pid].price * 0.4);
    if (item.kind === 'rune') return Math.round(RARITY.rune.sell * Math.pow(item.idx + 1, 1.5));
    if (item.kind === 'gem') return Math.round(10 * Math.pow(3, item.grade || 0));
    const mult = RARITY[item.rarity]?.sell || 2;
    return Math.max(1, Math.round(mult * (1 + item.ilvl * 0.5) + (item.sockets || 0) * 30));
}

/**
 * 0.99.11: precios de D2 en la Historia. Coste de la base de D2 (weapons/armor/misc.txt) y, en únicos y conjuntos, su
 * «cost mult/add» original. shortcut: mágicos y raros usan un multiplicador medio (no guardamos los afijos de D2).
 * Se vende a 1/4 del precio de compra, como mucho 35 000, y la durabilidad gastada lo rebaja.
 */
export function d2BuyPrice(item) {
    if (!item) return 0;
    if (item.kind === 'potion' || item.kind === 'totem') return sellPrice(item) * 5;
    const code = item.kind === 'rune' ? 'r' + String(item.idx + 1).padStart(2, '0') : item.code;
    const b = D2COST.base[code];
    if (!b) return Math.max(10, sellPrice(item) * 5);
    if (item.kind !== 'gear') return b;
    let p = b;
    if (item.rarity === 'unique') {
        const [m, a] = D2COST.uniq[item.d2u] || [5, 5000];
        p = b * m + a;
    } else if (item.rarity === 'set') {
        const [m, a] = D2COST.set[item.setPiece] || [5, 2500];
        p = b * m + a;
    } else if (item.rarity === 'magic') p = b * 3 + 500;
    else if (item.rarity === 'rare' || item.rarity === 'crafted') p = b * 5 + 2500;
    p += (item.sockets || 0) * 100;
    if (item.maxDur) p *= Math.max(0.1, item.dur / item.maxDur);
    return Math.max(1, Math.round(p));
}
export function d2SellPrice(item) {
    if (item?.kind === 'potion' || item?.kind === 'totem') return sellPrice(item);
    return Math.min(35000, Math.max(1, Math.floor(d2BuyPrice(item) / 4)));
}

export function gamblePrice(slot, ilvl) {
    const w = { weapon: 1.3, armor: 1.2 }[slot] || 1;
    return Math.round((60 + ilvl * 28) * w);
}

// ---------------------------------------------------------------------------
// Tooltip data
// ---------------------------------------------------------------------------
/**
 * @param {object} item
 * @param {{level?:number, setCount?:number}} ctx
 * @returns {{title:string, sub:string, color:string, lines:Array<{t:string,c:string}>}}
 */
/** Descripción al estilo de D2 (0.65): base, propiedades originales, ranuras, conjunto y requisitos. */
function describeD2(item, ctx, color) {
    const lines = [];
    const base = baseByCode(item.code);
    const b = base?.d2;
    if (b?.d && item.slot === 'weapon') lines.push({ t: `${b.h2 ? 'Daño a dos manos' : 'Daño a una mano'}: ${b.d[0]} a ${b.d[1]}`, c: 'base' });
    if (b?.ac && b.ac[1]) lines.push({ t: `Defensa: ${b.ac[0]}-${b.ac[1]}`, c: 'base' });
    if (b?.bl) lines.push({ t: `Probabilidad de bloquear: ${b.bl}%`, c: 'base' });
    const cls = { unique: 'unique', set: 'set', runeword: 'unique' }[item.rarity] || 'affix';
    for (const p of item.props || []) {
        let t = propText(p);
        if (p[0] === 'charged') {
            const left = item.charges?.[p[1]] ?? p[2];
            t = `${t.replace(' (cargas)', '')} (${left}/${p[2]} cargas)${['Teleport'].includes(p[1]) ? ' · no disponible en el survivor' : ' · se lanza sola'}`;
        }
        if (t) lines.push({ t, c: cls });
    }
    if (item.sockets) {
        lines.push({ t: `Ranuras: ${item.socketed.length}/${item.sockets}${item.socketed.length ? ` (${item.socketed.map((e) => socketName(item, e)).join(' · ')})` : ''}`, c: 'socket' });
        for (const name of item.socketed) {
            const sp = socketEntryProps(item, name);
            if (sp) {
                for (const p of sp) {
                    const t = propText(p);
                    if (t) lines.push({ t: `${socketName(item, name)}: ${t}`, c: 'rune' });
                }
                continue;
            }
            const r = RUNE_BY_NAME[name];
            if (!r) continue;
            for (const p of runeSocketProps(r.idx, item.slot)) {
                const t = propText([p[0], p[1], p[2], p[3]]);
                if (t) lines.push({ t: `${name}: ${t}`, c: 'rune' });
            }
        }
    }
    if (item.set && D2DB.sets[item.set]) {
        const set = D2DB.sets[item.set];
        const have = ctx.setCount || 0;
        const piece = D2DB.setitems.find((x) => x.id === item.setPiece);
        for (const n of Object.keys(piece?.b || {})) {
            const on = have >= Number(n);
            for (const p of piece.b[n]) {
                const t = propText([p[0], p[1], p[2], p[3]]);
                if (t) lines.push({ t: `${t} (${n} piezas)`, c: on ? 'set' : 'hint' });
            }
        }
        lines.push({ t: `${set.n} (${have}/${set.pieces.length})`, c: 'set' });
        for (const n of Object.keys(set.part || {})) {
            const on = have >= Number(n);
            for (const p of set.part[n]) {
                const t = propText([p[0], p[1], p[2], p[3]]);
                if (t) lines.push({ t: `${n} piezas: ${t}`, c: on ? 'set' : 'hint' });
            }
        }
        for (const p of set.full || []) {
            const t = propText([p[0], p[1], p[2], p[3]]);
            if (t) lines.push({ t: `Conjunto completo: ${t}`, c: have >= set.pieces.length ? 'set' : 'hint' });
        }
    }
    const attrs = ctx.attrs || {};
    if (item.reqStr) lines.push({ t: `Fuerza requerida: ${item.reqStr}`, c: (attrs.str ?? 999) >= item.reqStr ? 'hint' : 'bad' });
    if (item.reqDex) lines.push({ t: `Destreza requerida: ${item.reqDex}`, c: (attrs.dex ?? 999) >= item.reqDex ? 'hint' : 'bad' });
    lines.push({ t: `Nivel requerido: ${item.req}`, c: (ctx.level || 1) >= item.req ? 'hint' : 'bad' });
    const sub =
        item.slot === 'charm'
            ? `${item.base} (funciona en la mochila)`
            : item.slot === 'jewel'
              ? 'Joya (engástala en un objeto con ranuras)'
              : `${item.base} · ${SLOT_INFO[item.slot]?.name || item.slot}`;
    return { title: item.name, sub, color, lines };
}

export function describeItem(item, ctx = {}) {
    if (!item) return { title: '', sub: '', color: '#fff', lines: [] };
    const color = itemColor(item);
    const lines = [];
    if (item.kind === 'totem') {
        lines.push({ t: 'Si mueres en la Historia, se gasta uno y vuelves al campamento con todo tu equipo', c: 'unique' });
        lines.push({ t: 'Sin cadáver y sin perder oro. Funciona desde la mochila.', c: 'hint' });
        return { title: item.name, sub: 'Tótem', color, lines };
    }
    if (item.kind === 'potion') {
        const p = POTIONS[item.pid];
        lines.push({
            t: p.heal
                ? `Restaura ${p.heal * 2} de vida`
                : p.mana
                  ? `Restaura ${p.mana} de maná`
                  : `Restaura ${Math.round(p.healPct * 100)}% de vida y maná`,
            c: 'base'
        });
        lines.push({ t: 'Teclas 1-4 para usar (cinturón)', c: 'hint' });
        return { title: item.name, sub: 'Poción', color, lines };
    }
    if (item.kind === 'gem') {
        const show = (title, slot) => {
            lines.push({ t: title, c: 'hint' });
            for (const p of gemSocketProps(item.code, slot)) {
                const t = propText([p[0], p[1], p[2], p[3]]);
                if (t) lines.push({ t, c: 'affix' });
            }
        };
        show('En armas:', 'weapon');
        show('En armaduras y cascos:', 'armor');
        show('En escudos:', 'shield');
        lines.push({ t: 'Engástala en un objeto con ranuras · 3 iguales en el Cubo = una mejor', c: 'hint' });
        return { title: item.name, sub: 'Gema', color, lines };
    }
    if (item.kind === 'rune') {
        // 0.65: propiedades originales de la runa (gems.txt)
        const show = (title, slot) => {
            lines.push({ t: title, c: 'hint' });
            for (const p of runeSocketProps(item.idx, slot)) {
                const t = propText([p[0], p[1], p[2], p[3]]);
                if (t) lines.push({ t, c: 'affix' });
            }
        };
        show('En armas:', 'weapon');
        show('En armaduras y cascos:', 'armor');
        show('En escudos:', 'shield');
        lines.push({ t: 'Engástala en un objeto con ranuras', c: 'hint' });
        return { title: `Runa ${item.name}`, sub: `Runa #${item.idx + 1}`, color, lines };
    }
    if (item.code) return describeD2(item, ctx, color);
    for (const s in item.mods || {}) lines.push({ t: formatStat(s, item.mods[s]), c: 'base' });
    for (const a of item.affixes || []) {
        lines.push({ t: formatStat(a.stat, a.val), c: a.fixed ? 'unique' : 'affix' });
    }
    if (item.sockets) {
        lines.push({
            t: `Ranuras: ${item.socketed.length}/${item.sockets}${
                item.socketed.length ? ` (${item.socketed.join(' · ')})` : ''
            }`,
            c: 'socket'
        });
        const kind = socketKind(item);
        for (const name of item.socketed) {
            const r = RUNE_BY_NAME[name];
            for (const s in r[kind]) lines.push({ t: `${name}: ${formatStat(s, r[kind][s])}`, c: 'rune' });
        }
    }
    if (item.runeword) {
        const rw = RUNEWORDS.find((x) => x.id === item.runeword);
        if (rw) {
            lines.push({ t: `«${rw.name}» (${rw.runes.join(' ')})`, c: 'unique' });
            for (const s in rw.mods) lines.push({ t: formatStat(s, rw.mods[s]), c: 'unique' });
        }
    }
    if (item.set) {
        const set = SETS[item.set];
        const have = ctx.setCount || 0;
        lines.push({ t: `${set.name} (${have}/${set.pieces.length})`, c: 'set' });
        for (const n in set.bonuses) {
            const active = have >= Number(n);
            const txt = Object.keys(set.bonuses[n])
                .map((s) => formatStat(s, set.bonuses[n][s]))
                .join(', ');
            lines.push({ t: `${n} piezas: ${txt}`, c: active ? 'set' : 'hint' });
        }
    }
    const lvlOk = (ctx.level || 1) >= item.req;
    if (item.maxDur) lines.push({ t: `Durabilidad: ${item.dur} de ${item.maxDur}${item.dur <= 0 ? ' (roto)' : ''}`, c: item.dur <= item.maxDur * 0.1 ? 'bad' : 'hint' });
    lines.push({ t: `Nivel requerido: ${item.req}`, c: lvlOk ? 'hint' : 'bad' });
    const sub =
        item.slot === 'charm'
            ? `${item.base} (funciona en la mochila)`
            : `${item.base} · ${SLOT_INFO[item.slot]?.name || item.slot}`;
    return { title: item.name, sub, color, lines };
}
