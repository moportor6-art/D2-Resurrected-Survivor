/**
 * 0.8: personajes con nombre (como D2) y «Guardar y salir» de la partida en curso.
 *
 * Cada personaje = { id, name, classId, created, played, run? }. `run` es la foto de una partida a medias:
 * al elegir el personaje se continúa donde se dejó. Al morir, terminar o salir sin guardar, la siguiente
 * partida vuelve a nivel 1 (modo survivor). El alijo, el cubo y la memoria de equipo siguen siendo globales.
 */
import { CLASSES } from './rpg-data.js';
import { saveClassPref } from './rpg.js';
import { readSafe, writeSafe } from './safestore.js';

const KEY = 'd2rs_chars';
const CUR = 'd2rs_char_cur';
export const NAME_MAX = 15;

function store() {
    try {
        return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
        return null;
    }
}

// Sets ↔ JSON
const replacer = (_k, v) => (v instanceof Set ? { __set: [...v] } : v);
const reviver = (_k, v) => (v && typeof v === 'object' && Array.isArray(v.__set) ? new Set(v.__set) : v);

export function loadChars() {
    // 1.0: si la lista está dañada se recupera la copia anterior (antes se perdían todos los personajes)
    const list = readSafe(store(), KEY, Array.isArray, reviver) || [];
    return list.filter((c) => c && c.id && CLASSES[c.classId]);
}

/** 1.0: sube con cada guardado de personajes (para no releer y parsear la lista en cada fotograma). */
export let charsVersion = 0;

export function saveChars(list) {
    charsVersion++;
    try {
        return writeSafe(store(), KEY, list, replacer); // false sin espacio: el llamador avisa
    } catch {
        return false;
    }
}

/** Nombre válido como en D2: 2–15 letras, sin repetir (sin distinguir mayúsculas). */
export function nameError(name, list = loadChars()) {
    const n = String(name || '').trim();
    if (n.length < 2) return 'El nombre necesita al menos 2 letras';
    if (n.length > NAME_MAX) return `Máximo ${NAME_MAX} letras`;
    if (!/^[\p{L}][\p{L}_-]*$/u.test(n)) return 'Solo letras, guion o guion bajo (empieza por letra)';
    if (list.some((c) => c.name.toLowerCase() === n.toLowerCase())) return 'Ya existe un personaje con ese nombre';
    return '';
}

export function createChar(name, classId) {
    const list = loadChars();
    const c = { id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), name: name.trim(), classId, created: Date.now(), played: Date.now() };
    list.push(c);
    saveChars(list);
    return c;
}

export function deleteChar(id) {
    saveChars(loadChars().filter((c) => c.id !== id));
    if (currentCharId() === id) setCurrentChar(null);
}

export function getChar(id) {
    return loadChars().find((c) => c.id === id) || null;
}

export function currentCharId() {
    try {
        return store()?.getItem(CUR) || null;
    } catch {
        return null;
    }
}

/** Elige el personaje: su clase pasa a ser la de la próxima partida. */
export function setCurrentChar(c) {
    try {
        if (!c) store()?.removeItem(CUR);
        else {
            store()?.setItem(CUR, c.id);
            saveClassPref(c.classId);
        }
    } catch {
        /* sin almacenamiento */
    }
}

export function updateChar(id, patch) {
    const list = loadChars();
    const c = list.find((x) => x.id === id);
    if (!c) return false;
    Object.assign(c, patch);
    if (patch.run === null) delete c.run;
    return saveChars(list);
}

// --------------------------------------------------------------- foto de la partida

// Lo que se recalcula solo o es global (alijo, cubo, preferencias): no va en la foto.
const RPG_SKIP = new Set(['player', 'game', 'rng', 'stash', 'stashTabs', 'cube', 'cubeOwned', 'mods', 'attrs', 'armorReduction',
    'setCounts', 'version', 'potionCooldown', '_lsBudget', 'pools', 'auto', 'lastAutoLearned']);
// zoneIdx fuera: al volver se «entra» de nuevo en la zona (su nombre y su tono de luz)
const ACT1_SKIP = new Set(['game', 'tiles', 'trees', '_treeBuf', 'shade', 'shadeFrom', 'shadeK', 'zoneIdx', 'loadingAct', '_bossMusic']);

function plain(obj, skip) {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
        if (skip.has(k) || typeof v === 'function') continue;
        if (v && typeof v === 'object' && !(v instanceof Set) && !Array.isArray(v) && Object.getPrototypeOf(v) !== Object.prototype) continue;
        out[k] = v;
    }
    return JSON.parse(JSON.stringify(out, replacer), reviver);
}

/** Foto de la partida en curso (sin monstruos ni botín del suelo: al volver, la arena empieza limpia). */
export function snapshotRun(game) {
    const p = game.player;
    if (!p || !game.rpg) return null;
    return {
        v: 1,
        saved: Date.now(),
        stageId: game.stageId,
        gameTime: game.gameTime,
        kills: game.kills,
        bossesSpawned: [...(game._bossesSpawned || [])],
        bossWarnedAt: [...(game._bossWarnedAt || [])],
        player: { level: p.level, exp: p.exp, expToNext: p.expToNext, hp: p.hp, mana: p.mana, x: p.x, y: p.y },
        rpg: plain(game.rpg, RPG_SKIP),
        act1: game.act1 ? plain(game.act1, ACT1_SKIP) : null,
        mode: game.story ? 'story' : 'survivor'
    };
}

/** Restaura la foto sobre una partida recién empezada con start(). */
export function applyRun(game, snap) {
    if (!snap || !game.rpg || snap.v !== 1) return false;
    const fix = (v) => JSON.parse(JSON.stringify(v, replacer), reviver);
    game.gameTime = snap.gameTime || 0;
    game.kills = snap.kills || 0;
    game._bossesSpawned = new Set(snap.bossesSpawned || []);
    game._bossWarnedAt = new Set(snap.bossWarnedAt || []);
    Object.assign(game.rpg, fix(snap.rpg));
    if (game.act1 && snap.act1) {
        Object.assign(game.act1, fix(snap.act1));
        game.act1.resumeAct?.(); // 0.83: suelo y monstruos del acto guardado
    }
    const p = game.player;
    const sp = snap.player;
    p.level = sp.level;
    p.exp = sp.exp;
    p.expToNext = sp.expToNext;
    game.rpg.recompute();
    game.rpg.version++;
    p.hp = Math.min(p.maxHp, sp.hp || p.maxHp);
    if (sp.mana !== undefined) p.mana = Math.min(p.maxMana ?? sp.mana, sp.mana);
    if (Number.isFinite(sp.x)) p.x = sp.x;
    game._restoredPos = false; // en la Historia, como D2: al cargar se empieza en el campamento
    if (Number.isFinite(sp.y)) p.y = sp.y;
    return true;
}

/** Texto corto para la lista: «Nivel 12 · 08:31» o «Partida nueva». */
export function runLabel(c) {
    if (!c?.run) return 'Partida nueva';
    const t = Math.floor(c.run.gameTime || 0);
    const a = c.run.act1 || {};
    const R = ['I', 'II', 'III', 'IV', 'V'][a.act || 0];
    const act = a.diff ? `${['', 'Pesadilla', 'Infierno'][a.diff]} ${R} · ` : a.act ? `Acto ${R} · ` : '';
    return `${act}Nivel ${c.run.player?.level || 1} - ${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
