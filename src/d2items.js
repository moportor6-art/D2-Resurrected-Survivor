/**
 * Objetos con aspecto de D2 (0.6): código original de cada objeto, su tamaño
 * en la rejilla, su icono (invgfx) y qué puede usar cada clase y camino.
 */
import { BASES, POTIONS } from './rpg-data.js';
import { ITEM_SIZE } from './d2itemsizes.js';
import { baseClass } from './d2villains.js';

const BASE_DIR = './assets/d2/items/';
let ATLAS = null;
export function loadItemAtlas() {
    if (ATLAS) return Promise.resolve(ATLAS);
    return fetch(BASE_DIR + 'items.json')
        .then((r) => r.json())
        .then((d) => (ATLAS = d))
        .catch(() => null);
}

const SLOT_DEFAULT = { weapon: 'lsd', armor: 'qui', helm: 'cap', shield: 'buc', gloves: 'lgl', boots: 'lbt', belt: 'lbl', amulet: 'amu', ring: 'rin', charm: 'cm1' };
const POTION_CODE = { hp1: 'hp1', hp2: 'hp2', hp3: 'hp3', hp4: 'hp4', hp5: 'hp5', mp1: 'mp1', mp2: 'mp2', mp3: 'mp3', mp4: 'mp4', mp5: 'mp5', rv1: 'rvs', rv2: 'rvl', an1: 'yps', th1: 'wms' };

export function baseOf(it) {
    if (!it) return null;
    return BASES.find((b) => b.id === it.baseId) || BASES.find((b) => b.name === it.base) || null;
}

export function itemCode(it) {
    if (!it) return null;
    if (it.kind === 'potion') return POTION_CODE[it.pid] || 'hp1';
    if (it.kind === 'rune') return 'r' + String((it.idx || 0) + 1).padStart(2, '0');
    if (it.kind === 'cube') return 'box';
    if (it.kind === 'gold') return 'gld';
    if (it.kind === 'totem') return 'toa';
    if (it.kind === 'gem') return it.code;
    const b = baseOf(it);
    return b?.code || SLOT_DEFAULT[it.slot] || 'rin';
}

/** Casillas que ocupa (ancho, alto). */
export function itemSize(it) {
    const s = ITEM_SIZE[itemCode(it)];
    return s ? { w: s[0], h: s[1] } : { w: 1, h: 1 };
}

/** Estilo CSS (en %) para pintar el icono original ocupando su caja. */
export function iconStyle(it) {
    const code = itemCode(it);
    const m = ATLAS?.items?.[code];
    if (!m) return '';
    const sz = ATLAS.sz?.[m.s] || [2048, 2048];
    const px = sz[0] === m.pw ? 0 : (m.x / (sz[0] - m.pw)) * 100;
    const py = sz[1] === m.ph ? 0 : (m.y / (sz[1] - m.ph)) * 100;
    return `background-image:url(${BASE_DIR}${ATLAS.sheets[m.s]});background-size:${(sz[0] / m.pw) * 100}% ${(sz[1] / m.ph) * 100}%;background-position:${px}% ${py}%;aspect-ratio:${m.pw}/${m.ph};`;
}
export function hasAtlas() {
    return !!ATLAS;
}

export function potionName(pid) {
    return POTIONS[pid]?.name || pid;
}

// ------------------------------------------------------------- uso por clase
/** Tipos de arma que tiene sentido que lleve cada clase. */
const CLASS_WEAPONS = {
    amazon: ['bow', 'xbow', 'javelin', 'spear'],
    sorceress: ['orb', 'staff', 'wand', 'dagger'],
    necromancer: ['wand', 'dagger'],
    paladin: ['sword', 'mace', 'scepter', 'axe', 'polearm'],
    barbarian: ['sword', 'axe', 'mace', 'polearm', 'spear'],
    druid: ['staff', 'mace'],
    assassin: ['claw']
};
/** El camino restringe todavía más (como en tu build de D2). */
const PATH_RULES = {
    bowazon: { weapons: ['bow', 'xbow'], shield: false },
    javazon: { weapons: ['javelin', 'spear'] },
    whirlwind: {}, // D2: el Torbellino va con cualquier arma cuerpo a cuerpo, también con dos armas
    frenzy: { oneHand: true, shield: false },
    hammerdin: { shield: true, oneHand: true },
    smiter: { shield: true, oneHand: true }
};

/** ¿Este objeto es para tu personaje? (clase y camino) */
export function canUseBase(classId, pathId, b, slot = b?.slot) {
    if (!b) return true;
    if (slot === 'jewel' || slot === 'charm') return true;
    if (b.cls && b.cls !== baseClass(classId)) return false; // 0.96: el villano usa el equipo de su clase base
    const rule = PATH_RULES[pathId] || {};
    if (slot === 'weapon') {
        const list = rule.weapons || CLASS_WEAPONS[baseClass(classId)];
        if (list && b.wtype && !list.includes(b.wtype)) return false;
        if (rule.twoHand && !b.hand2) return false;
        if (rule.oneHand && b.hand2) return false;
    }
    if (slot === 'shield') {
        if (rule.shield === false) return false;
        if (classId === 'amazon' && pathId === 'bowazon') return false;
    }
    return true;
}

export function canUseItem(rpg, it) {
    if (!it || it.kind !== 'gear') return true;
    return canUseBase(rpg.classId, rpg.path, baseOf(it), it.slot);
}

/** Filtro para el botín: solo cae lo que tu personaje puede usar. */
export function lootFilter(rpg) {
    return (b, slot) => canUseBase(rpg.classId, rpg.path, b, slot);
}
