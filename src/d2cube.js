/**
 * Cubo Horádrico (0.7): recetas originales de D2 (1.10+).
 *   - 3 gemas iguales → 1 de la calidad siguiente
 *   - runas: 3 iguales (2 desde Pul) + la gema que pide D2 → la runa siguiente
 *   - 3 pociones de vida + 3 de maná → rejuvenecedora; 3 rejuvenecedoras → rejuvenecedora completa
 *   - ranuras a un objeto normal (Ral+Amn+amatista perfecta en armas, Tal+Thul+topacio perfecto en armaduras,
 *     Ral+Thul+zafiro perfecto en cascos, Tal+Amn+rubí perfecto en escudos)
 *   - único/conjunto a excepcional (Ral+Sol+esmeralda perfecta arma; Tal+Shael+diamante perfecto armadura)
 *     y a élite (Lum+Pul+esmeralda perfecta arma; Ko+Lem+diamante perfecto armadura)
 *   - 3 gemas perfectas + objeto mágico → nuevo mágico de la misma base
 *   - 6 cráneos perfectos + objeto raro → nuevo raro de la misma base
 *   - Hel + objeto con ranuras → vacía las ranuras (se pierde lo engastado)
 */
import { D2DB } from './d2itemdb-data.js';
import { baseByCode, gemOf, makeAffixed } from './d2gen.js';
import { BASES, RARE_NAMES_A, RARE_NAMES_B, RUNES } from './rpg-data.js';
import { generatePotion, newUid } from './rpg-items.js';

const G = { chipped: 0, flawed: 1, normal: 2, flawless: 3, perfect: 4 };
const GRADE_ES = ['fragmentada', 'estropeada', 'normal', 'sin defectos', 'perfecta'];
const KIND_ES = { amethyst: 'amatista', topaz: 'topacio', sapphire: 'zafiro', emerald: 'esmeralda', ruby: 'rubí', diamond: 'diamante', skull: 'cráneo' };

/** Runa → [cuántas, gema que pide (tipo, calidad)] para subir a la siguiente (como en D2 1.11). */
const RUNE_UP = [];
for (let i = 0; i < 9; i++) RUNE_UP[i] = [3, null];
const GEM_SEQ = ['topaz', 'amethyst', 'sapphire', 'ruby', 'emerald', 'diamond'];
for (let i = 9; i < 32; i++) {
    const k = i - 9; // Thul = 0
    const grade = k < 6 ? G.chipped : k < 12 ? G.flawed : k < 18 ? G.normal : G.flawless;
    RUNE_UP[i] = [i >= 20 ? 2 : 3, [GEM_SEQ[k % 6], grade]];
}

const isGem = (it, kind, grade) => it.kind === 'gem' && (!kind || it.gem === kind) && (grade === undefined || it.grade === grade);
const isRune = (it, idx) => it.kind === 'rune' && (idx === undefined || it.idx === idx);
const runeIdx = (name) => RUNES.findIndex((r) => r.name === name);

function sameMulti(list, want) {
    // want: [[pred, n], ...] — todos los objetos deben usarse exactamente
    const left = list.slice();
    for (const [pred, n] of want) {
        for (let i = 0; i < n; i++) {
            const j = left.findIndex(pred);
            if (j < 0) return false;
            left.splice(j, 1);
        }
    }
    return left.length === 0;
}

function newBaseItem(old, base) {
    old.code = base.code;
    old.baseId = base.id;
    old.base = base.name;
    old.mods = { ...base.mods };
    old.reqStr = base.reqStr || 0;
    old.reqDex = base.reqDex || 0;
    old.req = Math.max(old.req || 1, base.req || 1);
    old.uid = newUid();
    return old;
}

/**
 * Transmuta lo que hay en el cubo. Devuelve { ok, msg, out: [objetos resultantes] }.
 * `ctx` = { classId, ilvl } para rehacer objetos mágicos/raros.
 */
export function transmute(items, ctx = {}) {
    if (!items.length) return { ok: false, msg: 'El cubo está vacío' };
    const potions = items.filter((x) => x.kind === 'potion');
    // ---- pociones (las pilas cuentan por su cantidad)
    if (potions.length === items.length) {
        const n = (pred) => potions.filter(pred).reduce((a, p) => a + (p.count || 1), 0);
        const hp = n((p) => p.pid.startsWith('hp'));
        const mp = n((p) => p.pid.startsWith('mp'));
        const rv1 = n((p) => p.pid === 'rv1');
        if (hp === 3 && mp === 3 && potions.every((p) => p.pid.startsWith('hp') || p.pid.startsWith('mp'))) {
            return { ok: true, msg: 'Poción rejuvenecedora', out: [stack(generatePotion(1, Math.random, 'rv1'))] };
        }
        if (rv1 === 3 && potions.every((p) => p.pid === 'rv1')) {
            return { ok: true, msg: 'Poción rejuvenecedora completa', out: [stack(generatePotion(1, Math.random, 'rv2'))] };
        }
    }
    // ---- 3 gemas iguales
    if (items.length === 3 && items.every((x) => x.kind === 'gem' && x.code === items[0].code)) {
        const g = items[0];
        if (g.grade >= 4) return { ok: false, msg: 'Ya es perfecta' };
        const def = gemOf(g.gem, g.grade + 1);
        return { ok: true, msg: def.n, out: [{ uid: newUid(), kind: 'gem', code: def.c, name: def.n, gem: g.gem, grade: g.grade + 1, rarity: 'gem' }] };
    }
    // ---- runas
    const runes = items.filter((x) => x.kind === 'rune');
    if (runes.length && runes.every((r) => r.idx === runes[0].idx)) {
        const idx = runes[0].idx;
        const rule = RUNE_UP[idx];
        if (rule) {
            const [n, gem] = rule;
            const want = [[(x) => isRune(x, idx), n]];
            if (gem) want.push([(x) => isGem(x, gem[0], gem[1]), 1]);
            if (sameMulti(items, want)) {
                const r = RUNES[idx + 1];
                return { ok: true, msg: `Runa ${r.name}`, out: [{ uid: newUid(), kind: 'rune', idx: idx + 1, name: r.name, rarity: 'rune' }] };
            }
        }
    }
    const gear = items.filter((x) => x.kind === 'gear' && x.slot !== 'jewel');
    if (gear.length === 1) {
        const it = gear[0];
        const base = it.code ? baseByCode(it.code) : null;
        const R = (name) => (x) => isRune(x, runeIdx(name));
        const P = (kind) => (x) => isGem(x, kind, G.perfect);
        const isArmor = ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt'].includes(it.slot);
        // ---- ranuras a un objeto normal
        if (it.rarity === 'normal' && !it.sockets && base?.maxSock) {
            const rec = { weapon: [R('Ral'), R('Amn'), P('amethyst')], armor: [R('Tal'), R('Thul'), P('topaz')], helm: [R('Ral'), R('Thul'), P('sapphire')], shield: [R('Tal'), R('Amn'), P('ruby')] }[it.slot];
            if (rec && sameMulti(items, [[(x) => x === it, 1], ...rec.map((f) => [f, 1])])) {
                it.sockets = 1 + Math.floor(Math.random() * Math.min(base.maxSock, it.slot === 'helm' || it.slot === 'shield' ? 3 : 6));
                return { ok: true, msg: `${it.name}: ${it.sockets} ranuras`, out: [it] };
            }
        }
        // ---- único / conjunto a excepcional o élite
        if ((it.rarity === 'unique' || it.rarity === 'set') && base?.d2?.up) {
            const tier = base.tier;
            const exc = it.slot === 'weapon' ? [R('Ral'), R('Sol'), P('emerald')] : isArmor ? [R('Tal'), R('Shael'), P('diamond')] : null;
            const eli = it.slot === 'weapon' ? [R('Lum'), R('Pul'), P('emerald')] : isArmor ? [R('Ko'), R('Lem'), P('diamond')] : null;
            const to = tier === 1 && exc && sameMulti(items, [[(x) => x === it, 1], ...exc.map((f) => [f, 1])]) ? base.d2.up[1] : tier === 2 && eli && sameMulti(items, [[(x) => x === it, 1], ...eli.map((f) => [f, 1])]) ? base.d2.up[2] : null;
            if (to) {
                const nb = baseByCode(to);
                if (nb) {
                    newBaseItem(it, nb);
                    return { ok: true, msg: `${it.name} mejorado a ${nb.name}`, out: [it] };
                }
            }
        }
        // ---- rehacer mágico (3 gemas perfectas) / raro (6 cráneos perfectos)
        if (it.rarity === 'magic' && base && sameMulti(items, [[(x) => x === it, 1], [(x) => isGem(x, null, G.perfect), 3]])) {
            const fresh = { ...it, uid: newUid(), props: [], affixes: [] };
            makeAffixed(fresh, base, 'magic', Math.max(it.ilvl || 1, ctx.ilvl || 1), Math.random, ctx.classId);
            return { ok: true, msg: `Nuevo: ${fresh.name}`, out: [fresh] };
        }
        if (it.rarity === 'rare' && base && sameMulti(items, [[(x) => x === it, 1], [(x) => isGem(x, 'skull', G.perfect), 6]])) {
            const fresh = { ...it, uid: newUid(), props: [], affixes: [] };
            makeAffixed(fresh, base, 'rare', Math.max(it.ilvl || 1, ctx.ilvl || 1), Math.random, ctx.classId);
            fresh.name = `${RARE_NAMES_A[Math.floor(Math.random() * RARE_NAMES_A.length)]} ${RARE_NAMES_B[Math.floor(Math.random() * RARE_NAMES_B.length)]}`;
            return { ok: true, msg: `Nuevo: ${fresh.name}`, out: [fresh] };
        }
        // ---- vaciar ranuras con Hel
        if (it.socketed?.length && sameMulti(items, [[(x) => x === it, 1], [R('Hel'), 1]])) {
            if (it.rarity === 'runeword') return { ok: false, msg: 'Una palabra rúnica no se puede vaciar' };
            it.socketed = [];
            it.jewels = {};
            return { ok: true, msg: `${it.name}: ranuras vaciadas`, out: [it] };
        }
    }
    return { ok: false, msg: 'Nada que transmutar con esa combinación (mira las recetas)' };
}

function stack(p) {
    p.count = 1;
    return p;
}

/** Lista de recetas para el panel del cubo. */
export function recipeList() {
    const runeLine = (i) => {
        const [n, gem] = RUNE_UP[i];
        return `${n} ${RUNES[i].name}${gem ? ` + ${KIND_ES[gem[0]]} ${GRADE_ES[gem[1]]}` : ''} → ${RUNES[i + 1].name}`;
    };
    return [
        ['Gemas', ['3 gemas iguales → 1 de la calidad siguiente (fragmentada → estropeada → normal → sin defectos → perfecta)']],
        ['Runas', RUNE_UP.map((_, i) => runeLine(i))],
        ['Pociones', ['3 de vida + 3 de maná → rejuvenecedora', '3 rejuvenecedoras → rejuvenecedora completa']],
        ['Ranuras (objeto normal sin ranuras)', ['Arma + Ral + Amn + amatista perfecta', 'Armadura + Tal + Thul + topacio perfecto', 'Casco + Ral + Thul + zafiro perfecto', 'Escudo + Tal + Amn + rubí perfecto']],
        ['Mejorar únicos y de conjunto', ['Arma + Ral + Sol + esmeralda perfecta → excepcional', 'Armadura + Tal + Shael + diamante perfecto → excepcional', 'Arma excepcional + Lum + Pul + esmeralda perfecta → élite', 'Armadura excepcional + Ko + Lem + diamante perfecto → élite']],
        ['Rehacer', ['Objeto mágico + 3 gemas perfectas → nuevo mágico de la misma base', 'Objeto raro + 6 cráneos perfectos → nuevo raro de la misma base']],
        ['Vaciar ranuras', ['Objeto con ranuras + Hel → se vacían (se pierde lo engastado)']]
    ];
}
void D2DB;
void BASES;
