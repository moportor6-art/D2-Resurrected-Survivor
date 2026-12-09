/**
 * Cubo Horádrico (0.75): TODAS las recetas originales de D2 que tienen sentido
 * en el survivor, leídas de cubemain.txt e interpretadas tal cual:
 * gemas, runas, pociones, ranuras, mejorar únicos y raros a excepcional/élite,
 * artesanía (Golpe, Sangre, Hechicero y Seguridad), rehacer mágicos y raros,
 * anillos/amuletos con prefijo, cargas… Se quitan solo las de misiones,
 * portales, flechas/virotes, reparar y objetos que no existen en el juego.
 *
 * `transmute(items)` usa exactamente lo que hay en el cubo;
 * `findIngredients(recipe, pools)` busca los ingredientes en mochila/alijo/cubo
 * para el botón «Combinar» del recetario.
 */
import { D2DB } from './d2itemdb-data.js';
import { GEM_BY_CODE, baseByCode, gemOf, makeAffixed, rollProps } from './d2gen.js';
import { POTIONS, RARE_NAMES_A, RARE_NAMES_B, RUNES } from './rpg-data.js';
import { generateItem, generatePotion, newUid } from './rpg-items.js';

const GEM_TYPE = { gema: 'amethyst', gemt: 'topaz', gems: 'sapphire', geme: 'emerald', gemr: 'ruby', gemd: 'diamond', gemz: 'skull' };
const POT = { hpot: (p) => p.startsWith('hp'), mpot: (p) => p.startsWith('mp'), rvs: (p) => p === 'rv1', rvl: (p) => p === 'rv2', yps: (p) => p === 'an1', wms: (p) => p === 'th1' };
const POT_OUT = { rvs: 'rv1', rvl: 'rv2', yps: 'an1', wms: 'th1' };
const QUAL = { nor: 'normal', mag: 'magic', rar: 'rare', uni: 'unique', set: 'set', crf: 'crafted' };

/** Recetas: las de cubemain.txt + «Hel + objeto con ranuras = vaciarlas» (en D2 también pide un pergamino). */
export const RECIPES = [...D2DB.cube, { d: 'Hel + socketed item -> unsocket', in: ['any,sock', 'r15'], out: 'useitem,uns', mods: [] }].map((r, i) => ({ ...r, i, spec: r.in.map(parseSpec) }));

function parseSpec(s) {
    const parts = s.split(',');
    const o = { tok: parts[0], qty: 1, f: new Set() };
    for (const p of parts.slice(1)) {
        if (p.startsWith('qty=')) o.qty = Number(p.slice(4)) || 1;
        else o.f.add(p);
    }
    return o;
}

/** ¿Este objeto encaja en esta entrada de la receta? */
export function matches(it, sp) {
    if (!it) return false;
    const t = sp.tok;
    if (it.kind === 'gem') {
        if (t === 'gem') return true;
        if (/^gem[0-4]$/.test(t)) return it.grade === Number(t[3]);
        if (GEM_TYPE[t]) return it.gem === GEM_TYPE[t];
        return it.code === t;
    }
    if (it.kind === 'rune') return t === 'rune' || t === 'r' + String(it.idx + 1).padStart(2, '0');
    if (it.kind === 'potion') {
        if (POT[t]) return POT[t](it.pid);
        return it.pid === t;
    }
    if (it.kind !== 'gear') return false;
    if (t === 'jew') return it.slot === 'jewel';
    if (it.slot === 'jewel' && t !== 'any') return false;
    // único por nombre (La Piedra de Jordan…)
    if (t.includes(' ')) return it.d2u === t;
    const base = it.code ? baseByCode(it.code) : null;
    if (!base) return false;
    const ty = base.d2.ty || [];
    const fam = base.d2.up?.[0];
    const typeOk = t === 'any' || it.code === t || ty.includes(t) || (sp.f.has('upg') && (fam === t || base.d2.up?.includes(t)));
    if (!typeOk) return false;
    for (const f of sp.f) {
        if (QUAL[f] && it.rarity !== QUAL[f]) return false;
        if (f === 'nos' && it.sockets) return false;
        if (f === 'sock' && !it.sockets) return false;
        if (f === 'bas' && base.tier !== 1) return false;
        if (f === 'exc' && base.tier !== 2) return false;
        if (f === 'eli' && base.tier !== 3) return false;
    }
    return true;
}

const qtyOf = (it) => (it.kind === 'potion' ? it.count || 1 : 1);

/**
 * Elige ingredientes. `pools` = [{ loc, arr }]; devuelve [{ loc, idx, take }] o null.
 * `prefer` = objeto que el jugador tiene seleccionado (se usa si encaja).
 */
export function findIngredients(rec, pools, prefer = null) {
    const used = new Map(); // item -> cantidad usada
    const pick = [];
    for (const sp of rec.spec) {
        let need = sp.qty;
        const cands = [];
        // el equipo (armas, armaduras…) solo se toma de la mochila o del cubo, nunca del alijo
        const gearSpec = !(GEM_BY_CODE.has(sp.tok) || /^(gem[0-4]?|gem[a-z]|rune|r\d\d|jew)$/.test(sp.tok) || POT[sp.tok] || POTIONS[sp.tok]);
        for (const { loc, arr } of pools) {
            if (gearSpec && loc === 'stash') continue;
            arr.forEach((it, idx) => it && matches(it, sp) && cands.push({ loc, idx, it }));
        }
        // el seleccionado primero; luego lo de menos valor (normales antes que mágicos…)
        cands.sort((a, b) => (b.it === prefer) - (a.it === prefer) || (a.it.ilvl || 0) - (b.it.ilvl || 0));
        for (const c of cands) {
            if (need <= 0) break;
            const left = qtyOf(c.it) - (used.get(c.it) || 0);
            if (left <= 0) continue;
            const take = Math.min(left, need);
            used.set(c.it, (used.get(c.it) || 0) + take);
            pick.push({ ...c, take });
            need -= take;
        }
        if (need > 0) return null;
    }
    return pick;
}

/** Busca una receta que use EXACTAMENTE lo que hay en el cubo. */
export function matchRecipe(items) {
    const total = items.reduce((a, it) => a + qtyOf(it), 0);
    for (const rec of RECIPES) {
        const need = rec.spec.reduce((a, s) => a + s.qty, 0);
        if (need !== total) continue;
        const pick = findIngredients(rec, [{ loc: 'cube', arr: items }]);
        if (pick && pick.length === items.length) return { rec, pick };
    }
    return null;
}

const D2S = 0.5;

/** Ejecuta la receta sobre los ingredientes ya elegidos. Devuelve { ok, msg, out, keep } (keep = el objeto principal se reutiliza). */
export function craft(rec, pick, ctx = {}) {
    const outSpec = rec.out.split(',');
    const tok = outSpec[0];
    const flags = new Set(outSpec.slice(1));
    const primary = pick[0]?.it;
    const rng = Math.random;
    // nivel del objeto nuevo como en D2: mezcla del nivel del personaje y del objeto usado
    const ilvlFor = (it) => Math.max(1, Math.round(((ctx.clvl || ctx.ilvl || 1) + (it?.ilvl || ctx.ilvl || 1)) / 2));

    // ---- modificar el objeto principal
    if (tok === 'useitem') {
        const it = primary;
        const base = baseByCode(it.code || '');
        if (flags.has('uns') || rec.out.includes('uns')) {
            if (it.rarity === 'runeword') return { ok: false, msg: 'Una palabra rúnica no se puede vaciar' };
            it.socketed = [];
            it.jewels = {};
            return { ok: true, msg: `${it.name}: ranuras vaciadas`, out: [it], keep: it };
        }
        if (flags.has('exc') || flags.has('eli')) {
            const to = base?.d2?.up?.[flags.has('exc') ? 1 : 2];
            const nb = to && baseByCode(to);
            if (!nb) return { ok: false, msg: 'Ese objeto no tiene versión mejor' };
            it.code = nb.code;
            it.baseId = nb.id;
            it.base = nb.name;
            it.mods = { ...nb.mods };
            it.reqStr = nb.reqStr || 0;
            it.reqDex = nb.reqDex || 0;
            const lr = rec.mods.find((m) => m[0] === 'levelreq');
            it.req = Math.max(nb.req, (it.req || 1) + (lr ? Math.round(lr[2] * D2S) : 0));
            if (it.rarity === 'rare' || it.rarity === 'normal') it.name = it.rarity === 'normal' ? nb.name : it.name;
            return { ok: true, msg: `${it.name}: ahora es ${nb.name}`, out: [it], keep: it };
        }
        if (flags.has('rch') || rec.out.includes('rch')) {
            if (it.maxDur) it.dur = it.maxDur; // 0.99.8: la receta de D2 también repara
            if (it.charges) for (const k in it.charges) delete it.charges[k];
            delete it.charges;
            return { ok: true, msg: `${it.name}: cargas recargadas`, out: [it], keep: it };
        }
        if (rec.out.includes('sock')) {
            const max = Math.min(base?.maxSock || 0, it.slot === 'helm' || it.slot === 'shield' ? 3 : 6);
            const sm = rec.mods.find((m) => m[0] === 'sock');
            if (rec.out.includes('sock=1')) it.sockets = Math.min(6, (it.sockets || 0) + 1);
            else it.sockets = Math.max(1, Math.min(max || 1, sm ? sm[2] + Math.floor(rng() * (sm[3] - sm[2] + 1)) : 1 + Math.floor(rng() * Math.max(1, max))));
            it.socketed = it.socketed || [];
            return { ok: true, msg: `${it.name}: ${it.sockets} ranuras`, out: [it], keep: it };
        }
        return { ok: false, msg: 'Receta no disponible' };
    }

    // ---- gemas, runas y pociones
    if (GEM_BY_CODE.has(tok)) {
        const g = GEM_BY_CODE.get(tok);
        return { ok: true, msg: g.n, out: [{ uid: newUid(), kind: 'gem', code: g.c, name: g.n, gem: g.k, grade: g.g, rarity: 'gem' }] };
    }
    if (/^r\d\d$/.test(tok)) {
        const idx = Number(tok.slice(1)) - 1;
        const r = RUNES[idx];
        return { ok: true, msg: `Runa ${r.name}`, out: [{ uid: newUid(), kind: 'rune', idx, name: r.name, rarity: 'rune' }] };
    }
    if (POT_OUT[tok] || POTIONS[tok]) {
        const p = generatePotion(1, rng, POT_OUT[tok] || tok);
        p.count = 1;
        return { ok: true, msg: p.name, out: [p] };
    }

    // ---- objeto nuevo (mismo tipo de base o una base concreta)
    let base;
    if (tok === 'usetype') base = baseByCode(primary?.code || '');
    else base = baseByCode(tok) || pickBaseOfType(tok);
    if (!base) return { ok: false, msg: 'Receta no disponible para este objeto' };
    const q = [...flags].find((f) => QUAL[f]) ? QUAL[[...flags].find((f) => QUAL[f])] : 'magic';
    const ilvl = ilvlFor(primary);
    let it;
    if (q === 'normal') {
        it = generateItem({ ilvl, rarity: 'normal', slot: base.slot, allow: (b) => b.code === base.code, rng });
        it.sockets = 0;
    } else {
        it = generateItem({ ilvl, rarity: 'normal', slot: base.slot, allow: (b) => b.code === base.code, rng });
        it.rarity = q === 'crafted' ? 'crafted' : q;
        it.uid = newUid();
        it.sockets = 0;
        it.socketed = [];
        if (rec.pre || rec.suf) {
            const g = base.d2?.g || 'm';
            const an = (a) => (typeof a.n === 'string' ? a.n : a.n?.[g] || a.n?.m || '');
            it.props = [...(rec.pre ? rollProps(rec.pre.p, rng) : []), ...(rec.suf ? rollProps(rec.suf.p, rng) : [])];
            it.name = [base.name, rec.pre ? an(rec.pre) : '', rec.suf ? an(rec.suf) : ''].filter(Boolean).join(' ');
        } else {
            makeAffixed(it, base, q === 'magic' ? 'magic' : 'rare', ilvl, rng, ctx.classId);
            if (q === 'crafted') {
                // artesanía: sus propiedades fijas + 1-4 afijos de raro
                const fixed = rec.mods.filter((m) => m[0] !== 'sock' && rng() * 100 < (m[4] || 100)).map((m) => [m[0], m[1], m[2], m[3]]);
                it.props = rollProps(fixed, rng).concat(it.props.slice(0, 1 + Math.floor(rng() * 4)));
            }
            if (q !== 'magic') it.name = `${RARE_NAMES_A[Math.floor(rng() * RARE_NAMES_A.length)]} ${RARE_NAMES_B[Math.floor(rng() * RARE_NAMES_B.length)]}`;
        }
        const sm = rec.mods.find((m) => m[0] === 'sock');
        if (sm) it.sockets = Math.max(1, Math.min(base.maxSock || 1, sm[2] + Math.floor(rng() * (sm[3] - sm[2] + 1))));
        it.req = Math.max(base.req, Math.min(Math.round(ilvl * 0.6), base.req + 12));
    }
    return { ok: true, msg: it.name, out: [it] };
}

function pickBaseOfType(tok) {
    const list = Object.values(D2DB.bases).filter((b) => (b.ty || []).includes(tok) && b.q);
    if (!list.length) return null;
    return baseByCode(list[Math.floor(Math.random() * list.length)].c);
}

/** Transmutar con lo que hay en el cubo. */
export function transmute(items, ctx = {}) {
    if (!items.length) return { ok: false, msg: 'El cubo está vacío' };
    const m = matchRecipe(items);
    if (!m) return { ok: false, msg: 'Nada que transmutar con esa combinación (mira el recetario)' };
    const r = craft(m.rec, m.pick, ctx);
    return r;
}

// ------------------------------------------------------------- textos en español
const TYPE_ES = {
    any: 'objeto', weap: 'arma', armo: 'armadura, casco, escudo, guantes, botas o cinturón', tors: 'armadura', helm: 'casco', shld: 'escudo',
    ring: 'anillo', amul: 'amuleto', axe: 'hacha', swor: 'espada', blun: 'arma contundente', rod: 'cetro, varita o bastón', spea: 'lanza',
    knif: 'daga', staf: 'bastón', belt: 'cinturón', pole: 'arma de asta', jew: 'joya', rune: 'runa', gem: 'gema',
    gem0: 'gema fragmentada', gem1: 'gema estropeada', gem2: 'gema normal', gem3: 'gema sin defectos', gem4: 'gema perfecta',
    gemz: 'cráneo', gemr: 'rubí', gemd: 'diamante', gema: 'amatista', gemt: 'topacio', gems: 'zafiro', geme: 'esmeralda',
    hpot: 'poción de vida', mpot: 'poción de maná', rvs: 'poción rejuvenecedora', rvl: 'poción rejuvenecedora completa', yps: 'poción de antídoto', wms: 'poción de deshielo'
};
const FLAG_ES = { nor: 'normal', mag: 'mágico', rar: 'raro', uni: 'único', set: 'de conjunto', nos: 'sin ranuras', sock: 'con ranuras', bas: 'normal (no excepcional)', exc: 'excepcional', eli: 'de élite', upg: '(o su versión superior)' };

function nameOf(tok) {
    if (GEM_BY_CODE.has(tok)) return GEM_BY_CODE.get(tok).n;
    if (/^r\d\d$/.test(tok)) return `Runa ${RUNES[Number(tok.slice(1)) - 1]?.name}`;
    if (TYPE_ES[tok]) return TYPE_ES[tok];
    if (tok.includes(' ')) return D2DB.uniques.find((u) => u.id === tok)?.n || tok;
    return D2DB.bases[tok]?.n?.toLowerCase() || tok;
}

const FEM = { mágico: 'mágica', raro: 'rara', único: 'única', excepcional: 'excepcional', 'normal (no excepcional)': 'normal (no excepcional)' };
export function specText(sp) {
    const n = nameOf(sp.tok);
    const fem = /a$|ón$/.test(n.split(',')[0].split(' ')[0]) || n.startsWith('arma');
    const f = [...sp.f].map((x) => FLAG_ES[x]).filter(Boolean).map((x) => (fem && FEM[x]) || x).join(' ');
    return `${sp.qty > 1 ? sp.qty + ' × ' : ''}${nameOf(sp.tok)}${f ? ' ' + f : ''}`;
}

const CRAFT = { gpb: 'Golpe', gpr: 'Sangre', gpv: 'Hechicero', gpg: 'Seguridad' };
export function recipeCategory(rec) {
    const o = rec.out;
    if (o.includes('crf')) return 'Artesanía: ' + (CRAFT[rec.in.find((x) => CRAFT[x])] || 'objetos');
    if (/^r\d\d/.test(o)) return 'Runas';
    if (GEM_BY_CODE.has(o)) return 'Gemas';
    if (POT_OUT[o]) return 'Pociones';
    if (o.includes('exc') || o.includes('eli')) return 'Mejorar a excepcional y élite';
    if (o.includes('sock') || o.includes('uns')) return 'Ranuras';
    return 'Otras';
}

export function recipeText(rec) {
    const ins = rec.spec.map(specText).join(' + ');
    const o = rec.out;
    const tok = o.split(',')[0];
    let out;
    if (o.includes('uns')) out = 'vacía las ranuras';
    else if (o.includes('exc')) out = 'pasa a excepcional';
    else if (o.includes('eli')) out = 'pasa a élite';
    else if (o.includes('rch')) out = 'lo repara y recarga sus cargas';
    else if (tok === 'useitem') out = o.includes('sock=1') ? '+1 ranura' : 'le añade ranuras';
    else if (o.includes('crf')) out = `objeto artesanal ${CRAFT[rec.in.find((x) => CRAFT[x])] ? 'de ' + CRAFT[rec.in.find((x) => CRAFT[x])] : ''} (mismo tipo)`;
    else if (tok === 'usetype') out = `nuevo objeto ${o.includes('rar') ? 'raro' : 'mágico'} del mismo tipo${rec.mods.some((m) => m[0] === 'sock') ? ' con ranuras' : ''}`;
    else {
        const n = nameOf(tok);
        out = n + (o.includes(',mag') ? (/a$/.test(n.split(' ')[0]) || n.startsWith('arma') ? ' mágica' : ' mágico') : '');
    }
    const g = (a) => (typeof a?.n === 'string' ? a.n : a?.n?.m || '');
    if (rec.pre) out += ` «${g(rec.pre)}»`;
    if (rec.suf) out += ` «${g(rec.suf)}»`;
    return `${ins} → ${out}`;
}
void gemOf;
