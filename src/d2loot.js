/**
 * Botín en el suelo como en D2 (0.6.1): animación de caída original ("flippy"),
 * sonido de caída, etiquetas con el color de la rareza apiladas sin taparse,
 * tocar la etiqueta para recogerla y filtro de recogida con auto-vender.
 */
import { Animator, DRAW_SCALE } from './d2sprites.js';
import { itemCode } from './d2items.js';
import { RARITY } from './rpg-data.js';

let FLIPPY = null;
export function loadFlippy() {
    if (FLIPPY) return Promise.resolve(FLIPPY);
    return fetch('./assets/d2/items/flippy.json')
        .then((r) => r.json())
        .then((d) => (FLIPPY = d))
        .catch(() => (FLIPPY = {}));
}
export function flippyOf(it) {
    return FLIPPY?.[itemCode(it)] || null;
}

// ----------------------------------------------------------------- preferencias
const KEY = 'd2rs_loot_v1';
const DEFAULTS = {
    labels: 'all', // all | important | none
    walkPick: true, // recoger al pasar por encima lo que el filtro quiere
    autoSell: true, // lo que el filtro no quiere se convierte en oro al pasar
    upgradesOnly: false, // mágicos/raros solo si mejoran lo que llevas
    normal: false,
    socketed: true,
    magic: true,
    rare: true,
    unique: true,
    set: true,
    runeword: true,
    charm: true,
    rune: true,
    gem: true,
    jewel: true,
    potion: true
};
let cache = null;
export function loadLootPrefs() {
    if (cache) return cache;
    try {
        cache = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) || 'null') || {}) };
    } catch {
        cache = { ...DEFAULTS };
    }
    return cache;
}
export function saveLootPrefs(p) {
    cache = { ...DEFAULTS, ...p };
    lootPrefsVersion++;
    try {
        localStorage.setItem(KEY, JSON.stringify(cache));
    } catch {
        /* sin almacenamiento */
    }
}
export let lootPrefsVersion = 0;

/** ¿Mejora lo que llevas puesto? (misma puntuación que «Equipar lo mejor») */
export function isUpgrade(rpg, it) {
    if (!rpg?.canEquip?.(it).ok) return false;
    const targets = { ring: ['ring1', 'ring2'] }[it.slot] || [it.slot];
    const sc = rpg._score(it, 'path');
    return targets.some((s) => sc > rpg._score(rpg.equip[s], 'path'));
}

/** Qué hacer con un objeto del suelo: 'pick' recoger, 'sell' convertir en oro, 'leave' dejarlo. */
export function lootDecision(rpg, it, P = loadLootPrefs()) {
    if (it.kind === 'gold' || it.kind === 'totem') return 'pick'; // 0.99.5: el tótem siempre se recoge
    if (it.kind === 'potion') return P.potion ? 'pick' : 'leave';
    if (it.kind === 'rune') return P.rune ? 'pick' : 'leave';
    if (it.kind === 'gem') return P.gem === false ? 'leave' : 'pick';
    const r = it.rarity;
    let want = !!P[r];
    if (it.slot === 'charm') want = !!P.charm;
    if (it.slot === 'jewel') want = P.jewel !== false;
    if (r === 'normal' && it.sockets && P.socketed) want = true;
    if (want && P.upgradesOnly && (r === 'magic' || r === 'rare' || r === 'normal') && !isUpgrade(rpg, it)) want = false;
    if (want) return 'pick';
    return P.autoSell ? 'sell' : 'leave';
}

/** Color de la etiqueta como en D2. */
export function labelColor(it) {
    if (it.kind === 'gold' || it.kind === 'potion') return '#ffffff';
    if (it.kind === 'rune') return '#ffa800';
    if (it.rarity === 'normal') return it.sockets ? '#a0a0a0' : '#ffffff';
    if (it.rarity === 'magic') return '#6f6fff';
    return RARITY[it.rarity]?.color || '#ffffff';
}
export function labelText(it) {
    if (it.kind === 'gold') return `${it.amount} de oro`;
    if (it.kind === 'rune') return `Runa ${it.name}`;
    if (it.kind === 'potion') return it.name;
    return it.name;
}
export function isImportant(it) {
    return it.kind === 'rune' || it.kind === 'gem' || ['unique', 'set', 'runeword', 'rare'].includes(it.rarity) || it.slot === 'charm' || it.slot === 'jewel';
}

// ----------------------------------------------------------------- sprite de caída
export function makeFlippy(it) {
    const f = flippyOf(it);
    if (!f) return null;
    const a = new Animator('flippy', f.f);
    a.play('all', true);
    return { anim: a, snd: f.snd };
}

/** Dibuja la animación de caída (o el último cuadro si ya cayó). */
export function drawFlippy(ctx, fl, x, y) {
    return fl.anim.draw(ctx, x, y, { scale: 1 });
}
void DRAW_SCALE;
