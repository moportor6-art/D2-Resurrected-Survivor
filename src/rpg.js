/**
 * @module rpg
 * @description Runtime state of the Diablo-II-style layer for one run:
 * class, attribute + skill points, equipment, bag, belt, persistent stash,
 * gold, shop actions and the aggregated stat modifiers (`mods`) that
 * `Player` reads. Also the `LootDrop` world entity.
 *
 * `Player` only ever *reads* `rpg.mods` (optional chaining), so the base game
 * and its unit tests behave exactly as before when no RpgState is attached.
 *
 * Dependencies: ./rpg-data.js, ./rpg-items.js
 */

import {
    ATTR_EFFECT,
    ATTR_KEYS,
    CLASSES,
    DEFAULT_CLASS,
    EQUIP_SLOTS,
    POTIONS,
    RARITY,
    RPG,
    SETS,
    SKILLS,
    SLOT_INFO,
    SLOT_TARGETS
} from './rpg-data.js';
import {
    addMods,
    addSocket,
    canSocket,
    gamblePrice,
    insertGemOrJewel,
    generateItem,
    generatePotion,
    generateStarterWeapon,
    insertRune,
    itemColor,
    itemMods,
    sellPrice,
    d2SellPrice
} from './rpg-items.js';
import { D2, d2Pools, loadAutoPrefs, pickAutoStat, saveAutoPrefs } from './d2data.js';
import { autoLearn, castSkill, currentPath, fillSlots, initSkills, skillMods } from './d2skills.js';
import { PATH_LEVEL } from './d2paths.js';
import { baseClass, villainOf } from './d2villains.js';
import { baseOf, canUseItem, itemCode, itemSize, lootFilter } from './d2items.js';
import { D2DB } from './d2itemdb-data.js';
import { d2ItemProcs } from './d2gen.js';
import { applyProp, setPropCtx } from './d2props.js';
import { D2DUR } from './d2dur-data.js';
import { readSafe, writeSafe } from './safestore.js';
import { RECIPES, craft, findIngredients, matchRecipe, transmute } from './d2cube.js';
import { gearLook } from './d2hero.js';
import { SKILL_DB } from './d2skilldb.js';
import { drawFlippy, isImportant, labelColor, labelText, loadLootPrefs, lootDecision, lootPrefsVersion, makeFlippy } from './d2loot.js';

const STARTER_WEAPON = {
    barbarian: 'hand_axe',
    amazon: 'short_bow',
    sorceress: 'wand',
    necromancer: 'wand',
    paladin: 'short_sword',
    assassin: 'katar',
    druid: 'club'
};

/** 0.79: arma que lleva cada clase antes de elegir camino (la Amazona nace con arco). */
const PRE_PATH_WEAPONS = { amazon: ['bow', 'xbow'] };

/** (0.76) Arma (y mano izquierda) con la que empieza cada camino si no llevas una que le sirva. */
const PATH_GEAR = {
    javazon: { weapon: 'javelin' },
    bowazon: { weapon: 'short_bow' },
    whirlwind: { weapon: 'two_hand_sword' },
    frenzy: { weapon: 'short_sword', shield: 'short_sword' },
    summoner: { weapon: 'wand', shield: 'preserved_head' },
    poisonnova: { weapon: 'wand', shield: 'preserved_head' },
    bone: { weapon: 'wand', shield: 'preserved_head' },
    hammerdin: { weapon: 'scepter', shield: 'targe' },
    smiter: { weapon: 'short_sword', shield: 'targe' },
    blizzard: { weapon: 'eagle_orb' },
    lightning: { weapon: 'eagle_orb' },
    trapsin: { weapon: 'katar' },
    martial: { weapon: 'katar', shield: 'katar' },
    wind: { weapon: 'short_staff' },
    werewolf: { weapon: 'club' },
    werebear: { weapon: 'club' }
};

const CAPS = {
    critChance: 0.75,
    cooldownPct: 0.5,
    speedPct: 0.6,
    areaPct: 1.0,
    lifesteal: 0.12,
    dodge: 0.5,
    dmgReduction: 0.5,
    manaShield: 0.85,
    elemReduction: 0.5
};

// Equipo permanente por clase (0.6)
const EQUIP_MEM_KEY = 'd2rs_equip_mem_v1';
function loadEquipMemory(classId) {
    try {
        return (JSON.parse(storage()?.getItem(EQUIP_MEM_KEY) || 'null') || {})[classId] || {};
    } catch {
        return {};
    }
}
function saveEquipMemory(classId, equip) {
    try {
        const all = JSON.parse(storage()?.getItem(EQUIP_MEM_KEY) || 'null') || {};
        all[classId] = equip;
        storage()?.setItem(EQUIP_MEM_KEY, JSON.stringify(all));
    } catch {
        /* sin espacio */
    }
}

// Equipar lo mejor: prioridad y modo automático (al recoger un objeto)
const EQUIP_PREFS_KEY = 'd2rs_equip_v1';
export function loadEquipPrefs() {
    try {
        return { auto: false, prio: 'path', ...(JSON.parse(localStorage.getItem(EQUIP_PREFS_KEY) || 'null') || {}) };
    } catch {
        return { auto: false, prio: 'path' };
    }
}
export function saveEquipPrefs(p) {
    try {
        localStorage.setItem(EQUIP_PREFS_KEY, JSON.stringify(p));
    } catch {
        /* sin almacenamiento */
    }
}

// Pociones automáticas (se guardan aparte; las edita el menú de pausa)
export const POTION_PREFS_KEY = 'd2rs_potions_v1';
export const POTION_DEFAULTS = { on: true, life: true, lifeAt: 0.45, mana: true, manaAt: 0.2, rejuv: true, rejuvAt: 0.2, antidote: true, thawing: true, order: 'small' };
let _ppCache = null;
export function loadPotionPrefs() {
    if (_ppCache) return _ppCache;
    try {
        _ppCache = { ...POTION_DEFAULTS, ...(JSON.parse(localStorage.getItem(POTION_PREFS_KEY) || 'null') || {}) };
    } catch {
        _ppCache = { ...POTION_DEFAULTS };
    }
    return _ppCache;
}
export function savePotionPrefs(p) {
    _ppCache = { ...POTION_DEFAULTS, ...p };
    try {
        localStorage.setItem(POTION_PREFS_KEY, JSON.stringify(_ppCache));
    } catch {
        /* sin almacenamiento */
    }
}

// ---------------------------------------------------------------------------
// Persistence helpers (stash + class preference). Always wrapped in try/catch:
// private browsing or tests may have no localStorage.
// ---------------------------------------------------------------------------
function storage() {
    try {
        return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
        return null;
    }
}

const ITEM_KINDS = new Set(['gear', 'rune', 'potion', 'gem']);
/** 0.99.8: durabilidad: la de D2 ×5, y se gasta 1 de cada 120 golpes dados (arma) o 1 de cada 25 recibidos (armadura). */
export const DUR_MULT = 5;
const DUR_WEAPON = 1 / 120;
const DUR_ARMOR = 1 / 25;
export function ensureDur(it) {
    if (it?.kind !== 'gear' || it.maxDur !== undefined) return;
    it.maxDur = (D2DUR[it.code] || 0) * DUR_MULT;
    if (it.maxDur) it.dur = it.maxDur;
}

export function sanitizeItem(it) {
    if (!it || typeof it !== 'object' || !ITEM_KINDS.has(it.kind)) return null;
    if (typeof it.name !== 'string' || !RARITY[it.rarity]) return null;
    if (it.kind === 'potion') return POTIONS[it.pid] ? it : null;
    if (it.kind === 'rune') return Number.isInteger(it.idx) && it.idx >= 0 && it.idx < 33 ? it : null;
    if (it.kind === 'gem') return typeof it.code === 'string' ? it : null;
    if (typeof it.slot !== 'string' || !Array.isArray(it.affixes) || !Array.isArray(it.socketed)) return null;
    if (!it.mods || typeof it.mods !== 'object') return null;
    if (!Number.isFinite(it.req) || !Number.isFinite(it.ilvl)) return null;
    it.sockets = Number.isFinite(it.sockets) ? it.sockets : 0;
    return it;
}

/** Alijo y Cubo Horádrico (se conservan entre partidas). */
const STASH_META_KEY = 'd2rs_stash_meta_v1';
export function loadStashMeta() {
    try {
        const m = readSafe(storage(), STASH_META_KEY, (v) => v && typeof v === 'object') || {};
        return { tabs: Math.max(1, Math.min(RPG.STASH_TABS_MAX, m.tabs || 1)), cube: !!m.cube, cubeItems: Array.isArray(m.cubeItems) ? m.cubeItems : [] };
    } catch {
        return { tabs: 1, cube: false, cubeItems: [] };
    }
}
export function saveStashMeta(meta) {
    try {
        writeSafe(storage(), STASH_META_KEY, meta);
    } catch {
        /* sin espacio */
    }
}

/** Coloca objetos sueltos en una rejilla vacía (para migrar alijos viejos). */
export function packGrid(items, cols, rows, page = rows) {
    const arr = new Array(cols * rows).fill(null);
    const occ = new Int16Array(cols * rows).fill(-1);
    for (const it of items) {
        if (!it) continue;
        const { w, h } = itemSize(it);
        let placed = false;
        for (let x = 0; x <= cols - w && !placed; x++) {
            for (let y = 0; y <= rows - h && !placed; y++) {
                if (Math.floor(y / page) !== Math.floor((y + h - 1) / page)) continue;
                let ok = true;
                for (let dy = 0; dy < h && ok; dy++) for (let dx = 0; dx < w && ok; dx++) if (occ[(y + dy) * cols + x + dx] >= 0) ok = false;
                if (!ok) continue;
                const idx = y * cols + x;
                arr[idx] = it;
                for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) occ[(y + dy) * cols + x + dx] = idx;
                placed = true;
            }
        }
    }
    return arr;
}

export function loadStash() {
    const meta = loadStashMeta();
    const cols = RPG.STASH_COLS;
    const rows = RPG.STASH_ROWS * meta.tabs;
    try {
        const parsed = readSafe(storage(), RPG.STASH_STORAGE_KEY, Array.isArray); // 1.0: con copia de seguridad
        if (!parsed) return new Array(cols * rows).fill(null);
        const items = parsed.map((x) => sanitizeItem(x));
        // formato 0.6: rejilla del mismo tamaño → se respeta la posición
        if (parsed.length === cols * rows) return items;
        return packGrid(items.filter(Boolean), cols, rows, RPG.STASH_ROWS);
    } catch {
        return new Array(cols * rows).fill(null);
    }
}

export function saveStash(stash) {
    try {
        writeSafe(storage(), RPG.STASH_STORAGE_KEY, stash);
    } catch {
        /* quota / private mode */
    }
}

export function loadClassPref() {
    try {
        const raw = storage()?.getItem(RPG.PREFS_STORAGE_KEY);
        const id = raw ? JSON.parse(raw).classId : null;
        return CLASSES[id] ? id : DEFAULT_CLASS;
    } catch {
        return DEFAULT_CLASS;
    }
}

export function saveClassPref(classId) {
    try {
        storage()?.setItem(RPG.PREFS_STORAGE_KEY, JSON.stringify({ classId }));
    } catch {
        /* ignore */
    }
}

// ---------------------------------------------------------------------------
// RpgState
// ---------------------------------------------------------------------------
export class RpgState {
    constructor({ classId = DEFAULT_CLASS, rng = Math.random, stash = null, starter = true } = {}) {
        this.classId = CLASSES[classId] ? classId : DEFAULT_CLASS;
        this.rng = rng;
        this.alloc = { str: 0, dex: 0, vit: 0, ene: 0 };
        this.statPoints = 0;
        this.skillPoints = 0;
        this.skills = {};
        this.equip = {};
        for (const s of EQUIP_SLOTS) this.equip[s] = null;
        this.bag = new Array(RPG.BAG_SIZE).fill(null);
        this.belt = new Array(RPG.BELT_SLOTS).fill(null);
        this.stash = stash || loadStash();
        const sm = loadStashMeta();
        this.stashTabs = sm.tabs;
        this.cubeOwned = sm.cube;
        this.cube = sm.cube ? packGrid(sm.cubeItems.map((x) => sanitizeItem(x)).filter(Boolean), RPG.CUBE_COLS, RPG.CUBE_ROWS) : new Array(RPG.CUBE_COLS * RPG.CUBE_ROWS).fill(null);
        this.gold = 0;
        this.mods = {};
        this.attrs = { str: 0, dex: 0, vit: 0, ene: 0 };
        this.armorReduction = 0;
        this.setCounts = {};
        this.version = 0; // bumps on any change; UI re-renders on it
        this.potionCooldown = 0;
        this.player = null;
        this.game = null;
        this._lsBudget = 0;
        this.pools = null; // vida/maná de D2 (d2data.js)
        this.auto = loadAutoPrefs(); // auto-reparto de atributos / habilidades
        initSkills(this); // árbol de D2: esencia de la clase

        if (starter) {
            this.equip.weapon = generateStarterWeapon(STARTER_WEAPON[baseClass(this.classId)]);
            // 0.6: cada clase recuerda lo que llevaba puesto (lo de nivel alto queda en gris hasta alcanzarlo)
            const saved = loadEquipMemory(this.classId);
            const later = [];
            for (const s of EQUIP_SLOTS) {
                const it = saved[s] ? sanitizeItem(saved[s]) : null;
                if (it && it.kind === 'gear' && (SLOT_TARGETS[it.slot] || []).concat(it.slot === 'weapon' ? ['shield'] : []).includes(s)) {
                    delete it.charges; // cargas llenas al empezar cada partida
                    // 0.79: antes de elegir camino la clase lleva su arma de siempre (la Amazona, arco):
                    // una lanza o jabalina recordada va a la mochila y se equipa sola si eliges la Lancera
                    const pre = PRE_PATH_WEAPONS[baseClass(this.classId)];
                    if (pre && it.slot === 'weapon' && !pre.includes(baseOf(it)?.wtype)) {
                        later.push(it);
                        continue;
                    }
                    this.equip[s] = it;
                }
            }
            // un arco es a dos manos: lo de la mano izquierda también a la mochila
            if (this._twoH(this.equip.weapon) && this.equip.shield) {
                later.push(this.equip.shield);
                this.equip.shield = null;
            }
            this._preBag = later;
            this.belt[0] = { pid: 'hp1', count: 4 };
            this.belt[1] = { pid: 'mp1', count: 3 };
            for (const it of this._preBag) this._put('bag', it);
            delete this._preBag;
        }
        this.recompute();
    }

    /** Wire to the hero. Recomputes so Player picks up the class bonuses. */
    attach(player, game = null) {
        this.player = player;
        this.game = game;
        player.rpg = this;
        this.recompute();
        player.hp = player.maxHp;
    }

    get level() {
        return this.player?.level ?? 1;
    }

    // --- points -------------------------------------------------------------
    grantLevels(n = 1) {
        this.statPoints += RPG.STAT_POINTS_PER_LEVEL * n;
        this.skillPoints += RPG.SKILL_POINTS_PER_LEVEL * n;
        if (this.auto.stats) this.autoAllocate();
        else this.recompute(); // la vida/maná por nivel de D2
        if (this.auto.skills) this.lastAutoLearned = autoLearn(this);
        else fillSlots(this); // las casillas nuevas se llenan con lo ya aprendido
        this.recompute();
        this.game?.syncSkillWeapons?.();
        // Nivel 12: aviso para elegir camino (y recordatorio en cada nivel)
        if (!this.path && this.level >= PATH_LEVEL) this.game?.promptPath?.();
    }

    /** Requisitos de Fuerza/Destreza más altos del equipo y la mochila. */
    _gearReqs() {
        const r = { str: 0, dex: 0 };
        const all = Object.values(this.equip).concat(this.bag);
        for (const it of all) {
            if (!it || it.kind !== 'gear') continue;
            if (it.reqStr > r.str) r.str = it.reqStr;
            if (it.reqDex > r.dex) r.dex = it.reqDex;
        }
        return r;
    }

    /** Reparte los puntos pendientes con el perfil de la clase. */
    autoAllocate() {
        const added = { str: 0, dex: 0, vit: 0, ene: 0 };
        const reqs = this._gearReqs();
        const attrs = { ...this.attrs };
        while (this.statPoints > 0) {
            const k = pickAutoStat(this.classId, this.alloc, attrs, reqs, currentPath(this)?.stats);
            this.alloc[k]++;
            attrs[k]++;
            added[k]++;
            this.statPoints--;
        }
        this.recompute();
        return added;
    }

    /** Activa/desactiva el auto-reparto ('stats' | 'skills'). */
    setAuto(kind, on) {
        this.auto[kind] = !!on;
        saveAutoPrefs(this.auto);
        if (on && kind === 'stats' && this.statPoints > 0) this.autoAllocate();
        if (on && kind === 'skills' && this.skillPoints > 0) this.lastAutoLearned = autoLearn(this);
        this.version++;
    }

    addStat(key, n = 1) {
        if (!ATTR_KEYS.includes(key)) return false;
        const amount = Math.min(n, this.statPoints);
        if (amount <= 0) return false;
        this.alloc[key] += amount;
        this.statPoints -= amount;
        this.recompute();
        return true;
    }

    skillLevel(id) {
        return this.skills[id] || 0;
    }

    canAddSkill(id) {
        const def = SKILLS[id];
        if (!def || this.skillPoints <= 0) return false;
        if (this.skillLevel(id) >= def.max) return false;
        if (this.level < def.req) return false;
        if (def.needs && this.skillLevel(def.needs) < 1) return false;
        return true;
    }

    addSkill(id) {
        if (!this.canAddSkill(id)) return false;
        this.skills[id] = this.skillLevel(id) + 1;
        this.skillPoints--;
        this.recompute();
        return true;
    }

    respecCost() {
        return RPG.RESPEC_BASE_COST + RPG.RESPEC_PER_LEVEL * this.level;
    }

    /** Refund every attribute and skill point for gold. */
    respec() {
        const cost = this.respecCost();
        if (this.gold < cost) return { ok: false, msg: `Necesitas ${cost} de oro` };
        let refundStats = 0;
        for (const k of ATTR_KEYS) {
            refundStats += this.alloc[k];
            this.alloc[k] = 0;
        }
        let refundSkills = 0;
        for (const id in this.skills) refundSkills += this.skills[id];
        this.skills = {};
        this.statPoints += refundStats;
        this.skillPoints += refundSkills;
        this.gold -= cost;
        this.recompute();
        return { ok: true, msg: 'Puntos devueltos' };
    }

    // --- derived stats ------------------------------------------------------
    /** Un objeto equipado funciona si tienes su nivel y es para tu personaje. */
    /** 1.0 (logro): ¿llevas puestas todas las piezas de algún conjunto de D2? */
    setComplete() {
        return Object.entries(this.setCounts || {}).some(([id, n]) => D2DB.sets[id] && n >= D2DB.sets[id].pieces.length);
    }

    isActive(it) {
        return !!it && this.level >= (it.req || 1) && canUseItem(this, it) && !(it.maxDur && it.dur <= 0); // roto: no da nada
    }

    /**
     * 0.99.8: durabilidad de D2 en la Historia, pero mucho más larga (×DUR_MULT y menos probable):
     * el arma se gasta al golpear y la armadura al recibir golpes; rota no da nada hasta repararla.
     */
    wear(kind) {
        if (!this.game?.world) return;
        if (Math.random() >= (kind === 'weapon' ? DUR_WEAPON : DUR_ARMOR)) return;
        const slots = kind === 'weapon' ? ['weapon'] : ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt'];
        const list = slots.map((s) => this.equip[s]).filter((it) => (ensureDur(it), it?.maxDur && it.dur > 0));
        if (!list.length) return;
        const it = list[Math.floor(Math.random() * list.length)];
        it.dur--;
        const hud = this.game.hud;
        if (it.dur <= 0) {
            hud?.showBanner('SE HA ROTO: ' + it.name.toUpperCase() + ' - REPÁRALO CON UN HERRERO', '#c03020', 3.5);
            this.recompute();
        } else if (it.dur === Math.ceil(it.maxDur * 0.1)) hud?.showBanner(it.name.toUpperCase() + ' ESTÁ A PUNTO DE ROMPERSE', '#e0a040', 3);
    }
    /** Precio de reparar todo (equipo, mochila y alijo no; como D2: lo que llevas). */
    repairCost() {
        let c = 0;
        for (const it of [...Object.values(this.equip), ...this.bag]) {
            if (it?.kind !== 'gear') continue;
            ensureDur(it);
            if (!it.maxDur || it.dur >= it.maxDur) continue;
            c += Math.ceil(((it.maxDur - it.dur) / it.maxDur) * Math.max(20, sellPrice(it)));
        }
        return c ? this.priceOf(c) : 0;
    }
    repairAll() {
        const c = this.repairCost();
        if (!c) return { ok: false, reason: 'No hay nada que reparar' };
        if (this.gold < c) return { ok: false, reason: 'Oro insuficiente' };
        this.gold -= c;
        for (const it of [...Object.values(this.equip), ...this.bag]) if (it?.maxDur) it.dur = it.maxDur;
        this.recompute();
        return { ok: true };
    }

    _rememberEquip() {
        const sig = EQUIP_SLOTS.map((s) => this.equip[s]?.uid || '-').join('|');
        if (sig === this._equipSig) return;
        this._equipSig = sig;
        saveEquipMemory(this.classId, this.equip);
    }

    /** 1.0: daño de D2 del arma equipada (media de mín–máx; puños 1–2) con el bono de Fuerza (o Destreza a distancia)
     *  de los atributos iniciales de la clase; lo subido se suma aparte en physPct/dexPct, como en D2. */
    d2WeaponBase(ranged = false) {
        const it = this.equip.weapon;
        const d = it && D2DB.bases[it.code || itemCode(it)]?.d;
        const avg = d ? (d[0] + d[1]) / 2 : 1.5;
        return avg * (1 + (CLASSES[this.classId]?.base?.[ranged ? 'dex' : 'str'] || 0) / 100);
    }

    recompute() {
        this._rememberEquip();
        // 0.75: el equipo se ve en el héroe
        // lo que tu camino no puede usar no se dibuja (p. ej. un arco en la Lancera)
        const look = {};
        for (const k of Object.keys(this.equip)) look[k] = canUseItem(this, this.equip[k]) ? this.equip[k] : null;
        this.player?.setLook?.(gearLook(look, this.classId));
        setPropCtx(this.level, this.classId);
        const mods = {};
        const counts = {};
        const procs = [];
        const pieces = [];
        for (const slot of EQUIP_SLOTS) {
            const it = this.equip[slot];
            if (!it) continue;
            if (!this.isActive(it)) continue; // requisito de nivel aún no alcanzado
            itemMods(it, mods);
            if (slot === 'shield' && it.slot === 'weapon') {
                // doble arma (Bárbaro/Asesina): la de la izquierda aporta la mitad de su daño base y se ataca más rápido
                mods.damagePct = (mods.damagePct || 0) - (it.mods?.damagePct || 0) * 0.5;
                mods.cooldownPct = (mods.cooldownPct || 0) + 0.06;
                mods.dualWield = 1;
            }
            d2ItemProcs(it, procs);
            if (it.set) counts[it.set] = (counts[it.set] || 0) + 1;
            if (it.setPiece) pieces.push(it);
        }
        // bonificaciones de conjunto de D2: de cada pieza, parciales del conjunto y conjunto completo
        for (const it of pieces) {
            const piece = D2DB.setitems.find((x) => x.id === it.setPiece);
            for (const n in piece?.b || {}) if (counts[it.set] >= Number(n)) for (const p of piece.b[n]) applyProp(mods, p, null);
        }
        for (const setId in counts) {
            const ds = D2DB.sets[setId];
            if (!ds) continue;
            for (const n in ds.part) if (counts[setId] >= Number(n)) for (const p of ds.part[n]) applyProp(mods, p, null);
            if (counts[setId] >= ds.pieces.length) for (const p of ds.full) applyProp(mods, p, null);
        }
        this.procs = procs;
        // cargas de habilidad (0.7): se lanzan solas cada pocos segundos mientras queden
        this.charged = [];
        for (const slot of EQUIP_SLOTS) {
            const it = this.equip[slot];
            if (!it?.props || !this.isActive(it)) continue;
            for (const p of it.props) {
                if (p[0] !== 'charged') continue;
                it.charges = it.charges || {};
                if (it.charges[p[1]] === undefined) it.charges[p[1]] = p[2];
                this.charged.push({ it, skill: p[1], max: p[2], L: Math.max(1, Math.round((p[3] || 1) * 0.5)) });
            }
        }
        // 0.78: los hechizos funcionan desde la mochila sin tope (como en D2); de cada hechizo único
        // (Aniquilus, Antorcha, Gheed) solo cuenta uno
        const uniqCharms = new Set();
        for (const it of this.bag) {
            if (!it || it.kind !== 'gear' || it.slot !== 'charm') continue;
            if (this.level < (it.req || 1)) continue; // como en D2, no funcionan hasta su nivel
            if (it.d2u) {
                if (uniqCharms.has(it.d2u)) continue;
                uniqCharms.add(it.d2u);
            }
            itemMods(it, mods);
            d2ItemProcs(it, procs); // la Antorcha lanza Tormenta de fuego desde la mochila
        }
        for (const setId in counts) {
            const set = SETS[setId];
            if (!set) continue;
            for (const n in set.bonuses) if (counts[setId] >= Number(n)) addMods(mods, set.bonuses[n]);
        }
        // pasivas equipadas y aura activa del árbol de D2
        skillMods(this, mods);
        for (const k in this.buffs || {}) addMods(mods, this.buffs[k].mods);
        if (this.questLife) mods.maxHp = (mods.maxHp || 0) + this.questLife; // Poción de vida (El pájaro dorado, Historia)
        if (this.questRes) for (const k of ['res_fire', 'res_cold', 'res_ltng', 'res_pois']) mods[k] = (mods[k] || 0) + this.questRes; // pergamino de Malah (Prisión de hielo)
        this.game?.world?.mercAuraMods?.(mods); // 0.99.5: aura del Guardia del desierto
        // 0.96: un villano conserva las resistencias (y debilidades) que tiene en D2
        for (const [k, v] of Object.entries(villainOf(this.classId)?.res || {})) mods['res_' + k] = (mods['res_' + k] || 0) + v;
        const base = CLASSES[this.classId].base;
        for (const k of ATTR_KEYS) {
            const total = base[k] + this.alloc[k] + (mods[k] || 0);
            this.attrs[k] = total;
            // Como en D2: lo que cuenta es lo que subes sobre los iniciales de la clase.
            const eff = Math.max(0, total - base[k]);
            for (const s in ATTR_EFFECT[k]) mods[s] = (mods[s] || 0) + ATTR_EFFECT[k][s] * eff;
        }
        for (const s in CAPS) if (mods[s] > CAPS[s]) mods[s] = CAPS[s];
        const armor = mods.armor || 0;
        this.armorReduction = Math.min(0.5, armor / (armor + 40 + this.level * 6));
        this.mods = mods;
        this.pools = d2Pools(this.classId, this.level, this.attrs, this.lifeScale ?? D2.LIFE_SCALE);
        this.setCounts = counts;
        this.version++;
        if (this.player) {
            const ratio = this.player.maxHp > 0 ? this.player.hp / this.player.maxHp : 1;
            this.player.recalculateStats();
            this.player.hp = Math.min(this.player.maxHp, Math.max(1, ratio * this.player.maxHp));
        }
        // +habilidades de los objetos: el nivel de las habilidades cambia con el equipo
        const sig = Object.keys(mods).filter((k) => k.includes(':') || k === 'allSkills').map((k) => k + mods[k]).join();
        if (sig !== this._skSig) {
            this._skSig = sig;
            this.game?.syncSkillWeapons?.();
        }
    }

    // --- container helpers (rejilla de D2) ---------------------------------------
    _arr(loc) {
        return loc === 'bag' ? this.bag : loc === 'stash' ? this.stash : loc === 'cube' ? this.cube : null;
    }
    _dims(loc) {
        if (loc === 'bag') return { cols: RPG.BAG_COLS, rows: RPG.BAG_ROWS, page: RPG.BAG_ROWS }; // sin cortes
        if (loc === 'cube') return { cols: RPG.CUBE_COLS, rows: RPG.CUBE_ROWS, page: RPG.CUBE_ROWS };
        return { cols: RPG.STASH_COLS, rows: RPG.STASH_ROWS * this.stashTabs, page: RPG.STASH_ROWS };
    }
    getAt(loc, key) {
        if (loc === 'equip') return this.equip[key] || null;
        if (loc === 'belt') {
            const b = this.belt[key];
            if (!b) return null;
            // vista de la casilla del cinturón como objeto (para el detalle del inventario)
            return { uid: 'belt' + key, kind: 'potion', pid: b.pid, name: POTIONS[b.pid]?.name || b.pid, rarity: 'potion', count: b.count };
        }
        return this._arr(loc)?.[key] || null;
    }
    _setAt(loc, key, item) {
        if (loc === 'equip') this.equip[key] = item;
        else this._arr(loc)[key] = item;
    }
    /** Mapa casilla → índice del objeto que la ocupa (-1 libre). */
    occupancy(loc, ignore = -1) {
        const arr = this._arr(loc);
        const { cols, rows } = this._dims(loc);
        const occ = new Int16Array(cols * rows).fill(-1);
        arr.forEach((it, idx) => {
            if (!it || idx === ignore) return;
            const { w, h } = itemSize(it);
            const x0 = idx % cols;
            const y0 = Math.floor(idx / cols);
            for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (y0 + dy < rows && x0 + dx < cols) occ[(y0 + dy) * cols + x0 + dx] = idx;
        });
        return occ;
    }
    _fits(loc, idx, it, ignore = -1, occ = null) {
        const { cols, rows, page } = this._dims(loc);
        const { w, h } = itemSize(it);
        const x = idx % cols;
        const y = Math.floor(idx / cols);
        if (x + w > cols || y + h > rows) return false;
        if (Math.floor(y / page) !== Math.floor((y + h - 1) / page)) return false; // no cruza pestañas
        occ = occ || this.occupancy(loc, ignore);
        for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) if (occ[(y + dy) * cols + x + dx] >= 0) return false;
        return true;
    }
    /** Primer hueco donde cabe (por columnas, como el autocolocado de D2). */
    _findFit(loc, it, page = null) {
        const { cols, rows, page: ph } = this._dims(loc);
        const occ = this.occupancy(loc);
        const y0 = page !== null ? page * ph : 0;
        const y1 = page !== null ? y0 + ph : rows;
        // la mochila se llena por bloques de 4 filas (lo visible primero), por columnas dentro de cada bloque
        const band = loc === 'bag' ? RPG.BAG_VISIBLE_ROWS || rows : y1 - y0;
        for (let b0 = y0; b0 < y1; b0 += band) {
            const b1 = Math.min(y1, b0 + band);
            for (let x = 0; x < cols; x++) for (let y = b0; y < b1; y++) if (this._fits(loc, y * cols + x, it, -1, occ)) return y * cols + x;
        }
        return -1;
    }
    /** Mete un objeto en el contenedor. Devuelve el índice o -1 si no cabe. */
    _put(loc, it, page = null) {
        const idx = this._findFit(loc, it, page);
        if (idx >= 0) this._arr(loc)[idx] = it;
        return idx;
    }
    _free(arr) {
        // compatibilidad: algunos sitios piden "un hueco" (objetos 1×1)
        const loc = arr === this.stash ? 'stash' : arr === this.cube ? 'cube' : 'bag';
        return this._findFit(loc, { kind: 'potion', pid: 'hp1' });
    }
    bagFreeSlots() {
        const occ = this.occupancy('bag');
        let n = 0;
        for (const v of occ) if (v < 0) n++;
        return n;
    }
    /** Mueve un objeto a una casilla concreta (tocar objeto y luego casilla vacía). */
    moveTo(fromLoc, fromKey, toLoc, toIdx) {
        const it = this.getAt(fromLoc, fromKey);
        if (!it || fromLoc === 'equip') return { ok: false, reason: 'Nada que mover' };
        if (toLoc === 'cube' && !this.cubeOwned) return { ok: false, reason: 'No tienes el Cubo Horádrico' };
        const ignore = fromLoc === toLoc ? fromKey : -1;
        if (!this._fits(toLoc, toIdx, it, ignore)) return { ok: false, reason: 'No cabe ahí' };
        this._setAt(fromLoc, fromKey, null);
        this._arr(toLoc)[toIdx] = it;
        this._persist(fromLoc, toLoc);
        this.recompute();
        return { ok: true };
    }
    _persist(...locs) {
        if (locs.includes('stash')) saveStash(this.stash);
        if (locs.includes('cube')) this.saveCube();
    }
    saveCube() {
        saveStashMeta({ tabs: this.stashTabs, cube: this.cubeOwned, cubeItems: this.cube.filter(Boolean) });
    }

    canEquip(item) {
        if (!item || item.kind !== 'gear') return { ok: false, reason: 'No se puede equipar' };
        if (item.slot === 'jewel') return { ok: false, reason: 'Las joyas se engastan en objetos con ranuras' };
        if (!SLOT_TARGETS[item.slot]) return { ok: false, reason: 'Funciona desde la mochila' };
        if (this.level < item.req) return { ok: false, reason: `Requiere nivel ${item.req}` };
        if (item.reqStr && (this.attrs?.str ?? 0) < item.reqStr) return { ok: false, reason: `Requiere ${item.reqStr} de fuerza` };
        if (item.reqDex && (this.attrs?.dex ?? 0) < item.reqDex) return { ok: false, reason: `Requiere ${item.reqDex} de destreza` };
        if (!canUseItem(this, item)) return { ok: false, reason: 'No es para tu personaje' };
        const b = baseOf(item);
        const w = this.equip.weapon;
        if (item.slot === 'shield' && w && this._twoH(w)) return { ok: false, reason: 'Tu arma es a dos manos' };
        void b;
        return { ok: true };
    }

    equipFromBag(i, loc = 'bag') {
        const item = this.getAt(loc, i);
        const chk = this.canEquip(item);
        if (!chk.ok) return chk;
        const targets = this.targetsFor(item);
        let target = targets.find((s) => !this.equip[s]);
        // con las dos manos ocupadas (doble arma), se cambia la peor de las dos (antes siempre la derecha)
        if (!target) target = targets.length > 1 && this._score(this.equip.shield) < this._score(this.equip.weapon) ? 'shield' : targets[0];
        // mano izquierda: no con un arma a dos manos en la derecha
        if (target === 'shield' && this._twoH(this.equip.weapon)) target = 'weapon';
        const old = this.equip[target];
        this._setAt(loc, i, null);
        this.equip[target] = item;
        // arma a dos manos: el escudo vuelve a la mochila
        if (item.slot === 'weapon' && this._twoH(item) && this.equip.shield) {
            const sh = this.equip.shield;
            if (this._put('bag', sh) < 0) {
                this.equip[target] = old;
                this._setAt(loc, i, item);
                return { ok: false, reason: 'Mochila llena (para guardar el escudo)' };
            }
            this.equip.shield = null;
        }
        // D2: la Asesina solo lleva garra en la izquierda si la derecha también es garra
        if (target === 'weapon' && this.classId === 'assassin' && baseOf(item)?.wtype !== 'claw' && baseOf(this.equip.shield)?.wtype === 'claw') {
            if (this._put('bag', this.equip.shield) >= 0) this.equip.shield = null;
        }
        if (old && this._put(loc, old) < 0 && this._put('bag', old) < 0) {
            // sin sitio para lo que se quita: deshacer
            this.equip[target] = old;
            this._setAt(loc, i, item);
            return { ok: false, reason: 'Sin espacio para lo que llevas puesto' };
        }
        this._persist(loc);
        this.recompute();
        return { ok: true };
    }

    unequip(slot) {
        const it = this.equip[slot];
        if (!it) return { ok: false, reason: 'Vacío' };
        if (this._put('bag', it) < 0) return { ok: false, reason: 'Mochila llena' };
        this.equip[slot] = null;
        this.recompute();
        return { ok: true };
    }

    moveToStash(i, page = null) {
        const it = this.bag[i];
        if (!it) return { ok: false, reason: 'Vacío' };
        this.bag[i] = null;
        if (this._put('stash', it, page) < 0 && this._put('stash', it) < 0) {
            this.bag[i] = it;
            return { ok: false, reason: 'Alijo lleno' };
        }
        saveStash(this.stash);
        this.recompute();
        return { ok: true };
    }

    moveFromStash(i, loc = 'stash') {
        const it = this.getAt(loc, i);
        if (!it) return { ok: false, reason: 'Vacío' };
        this._setAt(loc, i, null);
        if (this._put('bag', it) < 0) {
            this._setAt(loc, i, it);
            return { ok: false, reason: 'Mochila llena' };
        }
        this._persist(loc);
        this.recompute();
        return { ok: true };
    }

    /** Del inventario al Cubo Horádrico. */
    moveToCube(i) {
        if (!this.cubeOwned) return { ok: false, reason: 'No tienes el Cubo Horádrico' };
        const it = this.bag[i];
        if (!it) return { ok: false, reason: 'Vacío' };
        this.bag[i] = null;
        if (this._put('cube', it) < 0) {
            this.bag[i] = it;
            return { ok: false, reason: 'El cubo está lleno' };
        }
        this.saveCube();
        this.recompute();
        return { ok: true };
    }

    // --- cinturón ----------------------------------------------------------------
    /** Pociones de la mochila al cinturón (a una casilla concreta o a la primera que sirva). */
    bagToBelt(i, slot = -1) {
        const it = this.bag[i];
        if (!it || it.kind !== 'potion') return { ok: false, reason: 'Solo pociones' };
        if (slot < 0) slot = this.belt.findIndex((b) => b && b.pid === it.pid && b.count < RPG.BELT_STACK);
        if (slot < 0) slot = this.belt.findIndex((b) => !b);
        if (slot < 0) return { ok: false, reason: 'Cinturón lleno' };
        const b = this.belt[slot];
        if (b && b.pid !== it.pid) {
            // otra poción en esa casilla: se intercambian
            const back = generatePotion(1, Math.random, b.pid);
            back.count = b.count;
            this.belt[slot] = { pid: it.pid, count: it.count || 1 };
            this.bag[i] = back;
        } else {
            const cur = b ? b.count : 0;
            const add = Math.min(RPG.BELT_STACK - cur, it.count || 1);
            if (add <= 0) return { ok: false, reason: 'Esa casilla está llena' };
            this.belt[slot] = { pid: it.pid, count: cur + add };
            it.count = (it.count || 1) - add;
            if (it.count <= 0) this.bag[i] = null;
        }
        this.recompute();
        return { ok: true };
    }

    /** Del cinturón a la mochila (se junta con la pila del mismo tipo). */
    beltToBag(slot) {
        const b = this.belt[slot];
        if (!b) return { ok: false, reason: 'Vacío' };
        let left = b.count;
        for (const it of this.bag) {
            if (!left) break;
            if (it && it.kind === 'potion' && it.pid === b.pid) {
                const add = Math.min(RPG.BAG_STACK - (it.count || 1), left);
                it.count = (it.count || 1) + add;
                left -= add;
            }
        }
        if (left > 0) {
            const it = generatePotion(1, Math.random, b.pid);
            it.count = left;
            if (this._put('bag', it) < 0) {
                b.count = left;
                this.recompute();
                return { ok: false, reason: 'Mochila llena' };
            }
        }
        this.belt[slot] = null;
        this.recompute();
        return { ok: true };
    }

    /** Ordenar: junta las pilas de pociones y coloca los objetos para dejar el mayor hueco libre. */
    sortContainer(loc, page = null) {
        const arr = this._arr(loc);
        if (!arr) return { ok: false };
        const { cols, page: ph } = this._dims(loc);
        const y0 = page !== null ? page * ph : 0;
        const y1 = page !== null ? y0 + ph : arr.length / cols;
        const before = arr.slice();
        const items = [];
        for (let idx = y0 * cols; idx < y1 * cols; idx++) {
            if (arr[idx]) {
                items.push(arr[idx]);
                arr[idx] = null;
            }
        }
        // juntar pociones del mismo tipo (hasta 999 por pila)
        const pots = {};
        const rest = [];
        for (const it of items) {
            if (it.kind === 'potion') pots[it.pid] = (pots[it.pid] || 0) + (it.count || 1);
            else rest.push(it);
        }
        for (const [pid, n0] of Object.entries(pots)) {
            let n = n0;
            let first = items.find((x) => x.kind === 'potion' && x.pid === pid);
            while (n > 0) {
                const st = first || generatePotion(1, Math.random, pid);
                first = null;
                st.count = Math.min(RPG.BAG_STACK, n);
                n -= st.count;
                rest.push(st);
            }
        }
        // grandes primero (armas, armaduras…), luego por tipo; pociones y runas al final
        const kindRank = { gear: 0, jewel: 1, rune: 2, potion: 3 };
        const slotRank = ['weapon', 'shield', 'armor', 'helm', 'gloves', 'boots', 'belt', 'amulet', 'ring', 'charm'];
        rest.sort((a, b) => {
            const ka = kindRank[a.kind] ?? 1;
            const kb = kindRank[b.kind] ?? 1;
            if (ka !== kb) return ka - kb;
            const sa = itemSize(a);
            const sb = itemSize(b);
            if (sb.w * sb.h !== sa.w * sa.h) return sb.w * sb.h - sa.w * sa.h;
            if (a.kind === 'gear') return slotRank.indexOf(a.slot) - slotRank.indexOf(b.slot) || (b.req || 0) - (a.req || 0);
            if (a.kind === 'potion') return a.pid < b.pid ? -1 : 1;
            return (a.idx || 0) - (b.idx || 0);
        });
        for (const it of rest) {
            if (this._findFit(loc, it, page) < 0) {
                // no debería pasar (solo junta), pero por si acaso se deja como estaba
                for (let i = 0; i < arr.length; i++) arr[i] = before[i];
                return { ok: false, reason: 'No se pudo ordenar' };
            }
            this._put(loc, it, page);
        }
        this._persist(loc);
        this.recompute();
        return { ok: true };
    }

    /** Cubo Horádrico: transmutar lo que hay en el cubo (recetas de D2). */
    transmute() {
        if (!this.cubeOwned) return { ok: false, msg: 'No tienes el Cubo Horádrico' };
        const items = this.cube.filter(Boolean);
        // 0.99.7: Historia: vaciar ranuras gasta también un pergamino de portal (del tomo), como en D2
        const w = this.game?.world;
        const scroll = w?.supply && matchRecipe(items)?.rec.out.includes('uns');
        if (scroll && w.supply('tp') <= 0) return { ok: false, msg: 'Necesitas un pergamino de portal' };
        const r = transmute(items, { classId: this.classId, ilvl: this.level, clvl: this.level });
        if (!r.ok) return r;
        if (scroll) w._st({ tp: w.supply('tp') - 1 });
        this.cube.fill(null);
        for (const it of r.out) this._put('cube', it);
        this.saveCube();
        this.recompute();
        return r;
    }

    /** Recetario: ¿qué ingredientes usaría esta receta? (mochila, cubo y alijo; nunca lo equipado) */
    recipeIngredients(i, prefer = null) {
        const rec = RECIPES[i];
        if (!rec) return null;
        const pools = [{ loc: 'bag', arr: this.bag }, { loc: 'cube', arr: this.cube }, { loc: 'stash', arr: this.stash }];
        return findIngredients(rec, pools, prefer);
    }

    /** Recetario: «Combinar» toma los ingredientes solos y deja el resultado en la mochila (o en el cubo). */
    craftRecipe(i, prefer = null) {
        if (!this.cubeOwned) return { ok: false, msg: 'Necesitas el Cubo Horádrico (lo vende el Mercader)' };
        const rec = RECIPES[i];
        const pick = this.recipeIngredients(i, prefer);
        if (!pick) return { ok: false, msg: 'Te faltan ingredientes' };
        // 0.99.7: Historia: vaciar ranuras pide también un pergamino de portal (del tomo), como en D2
        const w = this.game?.world;
        const scroll = w?.supply && rec.out.includes('uns');
        if (scroll && w.supply('tp') <= 0) return { ok: false, msg: 'Necesitas un pergamino de portal' };
        const r = craft(rec, pick, { classId: this.classId, ilvl: this.level, clvl: this.level });
        if (!r.ok) return r;
        if (scroll) w._st({ tp: w.supply('tp') - 1 });
        // consumir ingredientes (las pilas de pociones restan su cantidad); el objeto que se modifica se queda donde está
        for (const p of pick) {
            if (r.keep && p.it === r.keep) continue;
            if (p.it.kind === 'potion' && (p.it.count || 1) > p.take) p.it.count -= p.take;
            else this._arr(p.loc)[p.idx] = null;
        }
        for (const it of r.out) {
            if (r.keep && it === r.keep) continue;
            if (this._put('bag', it) < 0 && this._put('cube', it) < 0 && this._put('stash', it) < 0) {
                return { ok: false, msg: 'No hay espacio para el resultado' };
            }
        }
        saveStash(this.stash);
        this.saveCube();
        this.recompute();
        return r;
    }

    /** Mercader: recargar las cargas de habilidad del equipo. */
    rechargePrice() {
        let n = 0;
        for (const c of this.charged || []) n += c.max - (c.it.charges?.[c.skill] ?? c.max);
        return n * 25;
    }
    recharge() {
        const price = this.rechargePrice();
        if (!price) return { ok: false, reason: 'No hay cargas que recargar' };
        if (this.gold < price) return { ok: false, reason: 'Oro insuficiente' };
        this.gold -= price;
        for (const c of this.charged) c.it.charges[c.skill] = c.max;
        this.version++;
        return { ok: true };
    }

    buyCube() {
        if (this.cubeOwned) return { ok: false, reason: 'Ya tienes el Cubo Horádrico' };
        if (this.gold < RPG.CUBE_PRICE) return { ok: false, reason: 'Oro insuficiente' };
        this.gold -= RPG.CUBE_PRICE;
        this.cubeOwned = true;
        this.saveCube();
        this.version++;
        return { ok: true };
    }

    buyStashTab() {
        if (this.stashTabs >= RPG.STASH_TABS_MAX) return { ok: false, reason: 'Alijo al máximo' };
        if (this.gold < RPG.STASH_TAB_PRICE) return { ok: false, reason: 'Oro insuficiente' };
        this.gold -= RPG.STASH_TAB_PRICE;
        this.stashTabs++;
        this.stash = this.stash.concat(new Array(RPG.STASH_COLS * RPG.STASH_ROWS).fill(null));
        saveStash(this.stash);
        this.saveCube();
        this.version++;
        return { ok: true };
    }

    /** Vender todo lo de la mochila (o todo menos únicos, conjuntos, hechizos, joyas y runas). */
    sellAll(keepSpecial) {
        let gold = 0;
        let n = 0;
        this.bag.forEach((it, i) => {
            if (!it || it.kind === 'potion' || it.kind === 'cube' || it.locked) return; // 0.8.1: con candado no se vende
            if (keepSpecial) {
                if (it.rarity === 'unique' || it.rarity === 'set' || it.kind === 'rune' || it.kind === 'gem' || it.slot === 'jewel' || it.slot === 'charm') return;
            }
            gold += this.sellValue(it);
            this.bag[i] = null;
            n++;
        });
        this.gold += gold;
        this.recompute();
        return { ok: true, gold, n };
    }

    /** Remove an item from any container (for dropping / selling). */
    take(loc, key) {
        const it = this.getAt(loc, key);
        if (!it) return null;
        this._setAt(loc, key, null);
        this._persist(loc);
        this.recompute();
        return it;
    }

    /** 0.8.1: candado: «Vender todo», vender y la auto-venta no tocan el objeto. */
    toggleLock(loc, key) {
        const it = this.getAt(loc, key);
        if (!it || it.kind === 'potion') return { ok: false, reason: 'No se puede bloquear' };
        it.locked = !it.locked;
        if (!it.locked) delete it.locked;
        this._persist(loc);
        this.version++;
        return { ok: true, locked: !!it.locked };
    }

    /** 0.99.11: en la Historia, lo que paga un comerciante de D2; en el Survivor, el precio de siempre. */
    sellValue(it) {
        return this.game?.world ? d2SellPrice(it) : sellPrice(it);
    }

    sell(loc, key) {
        const it = this.getAt(loc, key);
        if (!it) return { ok: false, reason: 'Vacío' };
        if (it.locked) return { ok: false, reason: 'Tiene candado: quítaselo para venderlo' };
        const price = this.sellValue(it);
        this.take(loc, key);
        this.gold += price;
        this.version++;
        return { ok: true, gold: price };
    }

    // --- pickup / potions -------------------------------------------------------
    addPotion(item) {
        const pid = item.pid;
        let slot = this.belt.findIndex((b) => b && b.pid === pid && b.count < RPG.BELT_STACK);
        if (slot < 0 && !POTIONS[pid]?.cure) slot = this.belt.findIndex((b) => !b);
        if (slot >= 0) {
            if (this.belt[slot]) this.belt[slot].count++;
            else this.belt[slot] = { pid, count: 1 };
            this.version++;
            return true;
        }
        // mochila: se apilan en una sola casilla por tipo (hasta 999)
        const st = this.bag.findIndex((b) => b && b.kind === 'potion' && b.pid === pid && (b.count || 1) < RPG.BAG_STACK);
        if (st >= 0) {
            this.bag[st].count = (this.bag[st].count || 1) + 1;
            this.version++;
            return true;
        }
        item.count = 1;
        if (this._put('bag', item) < 0) return false;
        this.version++;
        return true;
    }

    /** @returns {{ok:boolean, text?:string, color?:string, item?:object}} */
    pickup(payload) {
        if (payload.kind === 'gold') {
            this.gold += payload.amount;
            this.version++;
            return { ok: true, text: `+${payload.amount} oro`, color: '#ffd24d' };
        }
        if (payload.kind === 'potion') {
            if (!this.addPotion(payload)) return { ok: false };
            return { ok: true, text: payload.name, color: itemColor(payload), item: payload };
        }
        if (this._put('bag', payload) < 0) return { ok: false };
        this.recompute();
        if (payload.kind === 'gear' && loadEquipPrefs().auto) this.equipBest();
        return {
            ok: true,
            text: payload.kind === 'rune' ? `Runa ${payload.name}` : payload.name,
            color: itemColor(payload),
            item: payload
        };
    }

    usePotion(beltIdx) {
        const slot = this.belt[beltIdx];
        if (!slot || !this.player || this.player.dead) return false;
        if (this.potionCooldown > 0) return false;
        if (!this._potionUseful(slot.pid)) return false;
        this._drink(slot.pid);
        slot.count--;
        if (slot.count <= 0) this.belt[beltIdx] = null;
        this.version++;
        return true;
    }

    useBagPotion(i) {
        const it = this.bag[i];
        if (!it || it.kind !== 'potion' || this.potionCooldown > 0) return false;
        if (!this._potionUseful(it.pid)) return false;
        this._drink(it.pid);
        it.count = (it.count || 1) - 1;
        if (it.count <= 0) this.bag[i] = null;
        this.recompute();
        return true;
    }

    _potionUseful(pid) {
        const def = POTIONS[pid];
        const p = this.player;
        if (!def || !p) return false;
        if (def.cure === 'pois') return (this.game?.act1?.poison || 0) > 0;
        if (def.cure === 'cold') return (this.game?.act1?.chill || 0) > 0;
        if (def.mana) return p.mana < p.maxMana;
        if (def.healPct) return p.hp < p.maxHp || p.mana < p.maxMana;
        return p.hp < p.maxHp;
    }

    _drink(pid) {
        const def = POTIONS[pid];
        const p = this.player;
        const eff = 1 + (this.mods.potionPct || 0);
        if (def.cure) {
            // Antídoto / Deshielo: cura el estado y da resistencia temporal
            const a1 = this.game?.act1;
            if (a1 && def.cure === 'pois') a1.poison = 0;
            if (a1 && def.cure === 'cold') a1.chill = 0;
            this.buffs = this.buffs || {};
            this.buffs[def.id] = { mods: def.buff, t: def.buffT };
            this.recompute();
            this.game?.createFloatingText?.(def.name, p.x, p.y - 44, def.color);
        } else if (def.healPct) {
            // Rejuvenecedora: instantánea, vida y maná
            const hp = Math.round(p.maxHp * def.healPct);
            p.heal(hp);
            p.mana = Math.min(p.maxMana, p.mana + p.maxMana * (def.manaPct || 0));
            this.game?.createFloatingText?.(`+${hp}`, p.x, p.y - 44, '#d79bff');
        } else {
            // Vida/maná poco a poco, como en D2
            const life = def.heal ? def.heal * (this.lifeScale ?? D2.LIFE_SCALE) * eff : 0;
            const mana = def.mana ? def.mana * eff : 0;
            p.addRegen?.(life, mana, D2.POTION_DURATION);
            const txt = life ? `+${Math.round(life)}` : `+${Math.round(mana)}`;
            this.game?.createFloatingText?.(txt, p.x, p.y - 44, life ? '#ff7b7b' : '#7b9bff');
        }
        this.potionCooldown = RPG.POTION_COOLDOWN;
        this.game?.sfx?.play('potion');
    }

    tick(dt) {
        if (this.potionCooldown > 0) this.potionCooldown = Math.max(0, this.potionCooldown - dt);
        // cargas de habilidad de los objetos
        if (this.charged?.length && this.game) {
            this._chargeT = (this._chargeT ?? 2) - dt;
            if (this._chargeT <= 0) {
                this._chargeT = 1;
                for (const c of this.charged) {
                    if (!(c.it.charges?.[c.skill] > 0) || SKILL_DB[c.skill]?.k === 'blocked' || !SKILL_DB[c.skill]) continue;
                    const p = this.player;
                    if (castSkill(this.game, c.skill, c.L, { x: p.x, y: p.y })) {
                        c.it.charges[c.skill]--;
                        this._chargeT = 3.5;
                        this.version++;
                        break;
                    }
                }
            }
        }
        // efectos temporales (Antídoto, Deshielo)
        if (this.buffs) {
            let changed = false;
            for (const k in this.buffs) {
                if ((this.buffs[k].t -= dt) <= 0) {
                    delete this.buffs[k];
                    changed = true;
                }
            }
            if (changed) this.recompute();
        }
        this._autoPotions(dt);
        const cap = (this.player?.maxHp || 100) * RPG.LIFESTEAL_CAP_PER_SEC;
        this._lsBudget = Math.min(cap, this._lsBudget + cap * dt);
    }

    /** Busca una poción del tipo pedido: cinturón primero, luego mochila. */
    _findPotion(test, order) {
        const cands = [];
        this.belt.forEach((b, i) => b && test(POTIONS[b.pid]) && cands.push({ loc: 'belt', i, def: POTIONS[b.pid] }));
        this.bag.forEach((b, i) => b && b.kind === 'potion' && test(POTIONS[b.pid]) && cands.push({ loc: 'bag', i, def: POTIONS[b.pid] }));
        if (!cands.length) return null;
        const big = order === 'large';
        cands.sort((a, b) => (a.loc === b.loc ? 0 : a.loc === 'belt' ? -1 : 1) || (big ? b.def.tier - a.def.tier : a.def.tier - b.def.tier));
        return cands[0];
    }

    _usePotionRef(ref) {
        return ref.loc === 'belt' ? this.usePotion(ref.i) : this.useBagPotion(ref.i);
    }

    /** Pociones automáticas (opciones en el menú de pausa). */
    _autoPotions(dt) {
        const p = this.player;
        if (!p || p.dead || this.potionCooldown > 0) return;
        this._apT = (this._apT || 0) - dt;
        if (this._apLife > 0) this._apLife -= dt;
        if (this._apMana > 0) this._apMana -= dt;
        if (this._apT > 0) return;
        this._apT = 0.2;
        const o = loadPotionPrefs();
        if (!o.on) return;
        const hp = p.hp / p.maxHp;
        const a1 = this.game?.act1;
        let ref = null;
        if (o.rejuv && hp < o.rejuvAt) ref = this._findPotion((d) => d.healPct, 'large');
        if (!ref && o.antidote && a1?.poison > 0) ref = this._findPotion((d) => d.cure === 'pois', o.order);
        if (!ref && o.thawing && a1?.chill > 0) ref = this._findPotion((d) => d.cure === 'cold', o.order);
        // vida: no encadena otra mientras la anterior sigue curando (2,5 s), como en D2
        if (!ref && o.life && hp < o.lifeAt && !(this._apLife > 0)) {
            ref = this._findPotion((d) => d.heal, o.order) || (o.rejuv ? this._findPotion((d) => d.healPct, o.order) : null);
            if (ref) this._apLife = D2.POTION_DURATION;
        }
        if (!ref && o.mana && p.maxMana > 0 && p.mana / p.maxMana < o.manaAt && !(this._apMana > 0)) {
            ref = this._findPotion((d) => d.mana, o.order);
            if (ref) this._apMana = D2.POTION_DURATION;
        }
        if (ref && this._usePotionRef(ref)) {
            this.version++;
            this.game?.rpgUI?.refreshHud?.(true);
        }
    }

    onDamageDealt(dmg) {
        // robo de maná de D2
        const ms = this.mods.manasteal;
        if (ms && this.player && this.player.maxMana > 0) this.player.mana = Math.min(this.player.maxMana, this.player.mana + Math.min(dmg * ms, 6));
        const ls = this.mods.lifesteal;
        if (!ls || !this.player || this.player.dead) return;
        const heal = Math.min(dmg * ls, this._lsBudget);
        if (heal <= 0) return;
        this._lsBudget -= heal;
        this.player.heal(heal);
    }

    // --- runes / shop ----------------------------------------------------------
    socketRune(runeLoc, runeKey, targetLoc, targetKey) {
        const rune = this.getAt(runeLoc, runeKey);
        const target = this.getAt(targetLoc, targetKey);
        const isJewel = rune?.kind === 'gear' && rune.slot === 'jewel';
        if (!rune || (rune.kind !== 'rune' && rune.kind !== 'gem' && !isJewel)) return { ok: false, reason: 'Elige una runa, gema o joya' };
        if (!target || target.kind !== 'gear' || target.slot === 'jewel') return { ok: false, reason: 'Objeto inválido' };
        if (!canSocket(target)) return { ok: false, reason: 'Sin ranuras libres' };
        const res = rune.kind === 'rune' ? insertRune(target, rune.name) : insertGemOrJewel(target, rune);
        if (!res.ok) return res;
        this._setAt(runeLoc, runeKey, null);
        this._persist(runeLoc, targetLoc);
        this.recompute();
        return { ok: true, runeword: res.runeword || null };
    }

    /** 0.78: precio con la rebaja de los mercaderes (Fortuna de Gheed). */
    priceOf(price) {
        return Math.max(1, Math.round(price * (1 - Math.min(0.5, this.mods?.cheapPct || 0))));
    }

    buyPotion(pid) {
        const def = POTIONS[pid];
        if (!def) return { ok: false, reason: 'Poción inválida' };
        const price = this.priceOf(def.price);
        if (this.gold < price) return { ok: false, reason: 'Oro insuficiente' };
        if (!this.addPotion(generatePotion(1, this.rng, pid))) return { ok: false, reason: 'Sin espacio' };
        this.gold -= price;
        this.version++;
        return { ok: true };
    }

    /** 0.99.3: comprar un objeto de la tienda de un comerciante. */
    buyItem(item, price) {
        if (this.gold < price) return { ok: false, reason: 'Oro insuficiente' };
        if (this._findFit('bag', item) < 0) return { ok: false, reason: 'Mochila llena' };
        this.gold -= price;
        this._put('bag', item);
        this.recompute();
        return { ok: true, item };
    }

    gamble(slot, ilvl) {
        const price = this.priceOf(gamblePrice(slot, ilvl));
        if (this.gold < price) return { ok: false, reason: 'Oro insuficiente' };
        const item = generateItem({
            ilvl,
            slot,
            mf: this.mods.magicFind || 0,
            minRarity: 'magic',
            rng: this.rng,
            allow: lootFilter(this)
        });
        if (this._findFit('bag', item) < 0) return { ok: false, reason: 'Mochila llena' };
        this.gold -= price;
        this._put('bag', item);
        this.recompute();
        return { ok: true, item };
    }

    addSocketAt(loc, key) {
        const it = this.getAt(loc, key);
        if (!it) return { ok: false, reason: 'Vacío' };
        if (this.gold < RPG.ADD_SOCKET_COST) return { ok: false, reason: 'Oro insuficiente' };
        if (!addSocket(it)) return { ok: false, reason: 'Solo objetos Normales con espacio' };
        this.gold -= RPG.ADD_SOCKET_COST;
        this._persist(loc);
        this.recompute();
        return { ok: true };
    }

    // --- Equipar lo mejor (0.6) ----------------------------------------------------
    /** Puntuación de un objeto para tu personaje según la prioridad elegida. */
    _score(it, prio) {
        if (!it) return -1;
        const m = {};
        itemMods(it, m);
        const g = (k) => m[k] || 0;
        const off = g('damagePct') * 100 + g('physPct') * 60 + g('critChance') * 120 + g('cooldownPct') * 120 + g('areaPct') * 40 + g('lifesteal') * 200 + (g('str') + g('dex')) * 0.6;
        const def = g('armor') * 1.2 + g('maxHp') * 0.5 + g('dmgReduction') * 150 + g('dodge') * 120 + g('regen') * 8 + g('vit') * 1 + (g('resAll') + g('res_fire') + g('res_cold') + g('res_ltng') + g('res_pois')) * 60;
        const skills = (g('allSkills') + Object.keys(m).filter((k) => k.startsWith('cls:' + this.classId) || k.startsWith('tab:') || k.startsWith('sk:')).reduce((a, k) => a + m[k] * 0.5, 0)) * 25;
        const util = skills + g('maxMana') * 0.3 + g('manaRegenPct') * 40 + g('ene') * 0.5 + g('speedPct') * 60 + g('magicFind') * 20 + g('expPct') * 30 + g('minionPct') * 50;
        if (prio === 'damage') return off * 1.6 + def * 0.4 + util * 0.5;
        if (prio === 'defense') return off * 0.4 + def * 1.6 + util * 0.5;
        // según el camino: los lanzadores valoran maná y área; los de cuerpo a cuerpo, daño y defensa
        const caster = ['sorceress', 'necromancer'].includes(baseClass(this.classId)) || ['wind', 'trapsin', 'hammerdin'].includes(this.path);
        return caster ? off * 0.9 + def * 0.9 + util * 1.4 : off * 1.2 + def * 1.0 + util * 0.7;
    }

    /** Equipa lo mejor que tengas en la mochila (solo lo que tu personaje puede usar). */
    /**
     * (0.76) Al elegir camino: lo que el camino no puede usar (arco en la Lancera, escudo en la Arquera…)
     * vuelve a la mochila, se equipa lo mejor que sí sirva y, si no hay nada, el arma inicial del camino.
     * Devuelve los nombres de lo que se quitó y de lo que se puso.
     */
    ensurePathGear() {
        const removed = [];
        const given = [];
        for (const slot of ['weapon', 'shield']) {
            const it = this.equip[slot];
            if (!it || canUseItem(this, it)) continue;
            if (this._put('bag', it) < 0 && this._put('stash', it) < 0) continue; // sin sitio: se queda (no se dibuja)
            this.equip[slot] = null;
            removed.push(it.name);
        }
        if (removed.length) this.recompute();
        if (!this.equip.weapon || !this.equip.shield) this.equipBest(undefined, { force: false });
        const gear = PATH_GEAR[this.path] || {};
        for (const slot of ['weapon', 'shield']) {
            if (this.equip[slot] || !gear[slot]) continue;
            if (slot === 'shield' && this._twoH(this.equip.weapon)) continue;
            const it = generateStarterWeapon(gear[slot]);
            if (!it || !canUseItem(this, it)) continue;
            it.reqStr = 0;
            it.reqDex = 0;
            this.equip[slot] = it;
            given.push(it.name);
        }
        this.recompute();
        return { removed, given };
    }

    equipBest(prio = loadEquipPrefs().prio, { force = false } = {}) {
        let changed = 0;
        const protectedUp = [];
        for (let pass = 0; pass < 2; pass++) {
            for (const slot of EQUIP_SLOTS) {
                const cur = this.equip[slot];
                // un único o de conjunto no se cambia sin preguntar (0.7: se avisa y con un segundo toque se cambia)
                const protectedCur = cur && (cur.rarity === 'unique' || cur.rarity === 'set') && !force;
                // lo de nivel alto se queda puesto (en gris) hasta que llegues: no se cambia
                if (cur && !this.isActive(cur) && protectedCur) continue;
                let best = null;
                let bestScore = this._score(cur, prio) + 0.01;
                this.bag.forEach((it, i) => {
                    if (!it || it.kind !== 'gear') return;
                    if (!this.targetsFor(it).includes(slot)) return;
                    if (!this.canEquip(it).ok) return;
                    if (slot === 'shield' && it.slot === 'weapon' && this._twoH(this.equip.weapon)) return;
                    const sc = this._score(it, prio) * (slot === 'shield' && it.slot === 'weapon' ? 0.6 : 1);
                    if (sc > bestScore) {
                        bestScore = sc;
                        best = i;
                    }
                });
                if (best !== null && protectedCur) {
                    if (pass === 1) protectedUp.push(SLOT_INFO[slot]?.name || slot); // tras colocar lo demás
                    continue;
                }
                if (best !== null) {
                    // equipar en esa casilla concreta (anillos y mano izquierda)
                    const it = this.bag[best];
                    const old = this.equip[slot];
                    this.bag[best] = null;
                    this.equip[slot] = it;
                    if (slot === 'weapon' && this._twoH(it) && this.equip.shield) {
                        if (this._put('bag', this.equip.shield) >= 0) this.equip.shield = null;
                    }
                    if (old && this._put('bag', old) < 0) {
                        this.equip[slot] = old;
                        this.bag[best] = it;
                        continue;
                    }
                    changed++;
                }
            }
        }
        this.recompute();
        return { ok: true, changed, protectedUp };
    }

    /** D2: ¿ocupa las dos manos? El Bárbaro lleva los mandobles (espadas «a una o dos manos») con una sola. */
    _twoH(it) {
        const b = baseOf(it);
        if (!b?.hand2) return false;
        return !(this.classId === 'barbarian' && D2DB.bases[it.code || b.code]?.h12);
    }

    /**
     * Dónde se puede llevar un objeto. Como D2: el Bárbaro, cualquier arma a una mano en cada mano (también
     * arrojadizas y mandobles; no arcos, ballestas, orbes ni bastones); la Asesina, dos garras (la izquierda solo
     * si la derecha también es una garra).
     */
    targetsFor(it) {
        if (it?.slot === 'weapon') {
            const b = baseOf(it);
            if (this._twoH(it)) return ['weapon'];
            const barb = this.classId === 'barbarian' && !['bow', 'xbow', 'orb', 'staff'].includes(b?.wtype);
            const sin = this.classId === 'assassin' && b?.wtype === 'claw' && (!this.equip.weapon || baseOf(this.equip.weapon)?.wtype === 'claw');
            return barb || sin ? ['weapon', 'shield'] : ['weapon'];
        }
        return SLOT_TARGETS[it?.slot] || [];
    }

}

// ---------------------------------------------------------------------------
// LootDrop: world entity. Auto-picked up on contact (Vampire-Survivors style);
// gold / potions / runes also slide toward the hero inside the magnet radius.
// ---------------------------------------------------------------------------
export class LootDrop {
    constructor(x, y, payload, { delay = 0, scatter = 26, manual = false } = {}) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * scatter;
        this.x = x + Math.cos(a) * r;
        this.y = y + Math.sin(a) * r;
        this.payload = payload;
        this.manual = manual; // lo tiraste tú: se queda en el suelo hasta que lo toques
        const big = payload.rarity === 'unique' || payload.rarity === 'set' || payload.rarity === 'runeword' || payload.kind === 'rune';
        this.life = big ? RPG.LOOT_LIFETIME_BIG : RPG.LOOT_LIFETIME;
        this.delay = delay;
        this.shouldRemove = false;
        this._fullWarnAt = 0;
        this._decVer = -1;
        this.decision = 'pick';
        this.flippy = makeFlippy(payload); // animación de caída original de D2
        this._sndDone = false;
        this.lbl = null; // rectángulo de la etiqueta (mundo), lo pone el pase de etiquetas
    }

    get magnetic() {
        return this.payload.kind !== 'gear' && this.decision === 'pick';
    }

    _decide(game) {
        if (this._decVer === lootPrefsVersion) return;
        this._decVer = lootPrefsVersion;
        this.decision = this.manual ? 'leave' : game.rpg ? lootDecision(game.rpg, this.payload) : 'pick';
        if (this.payload.locked && this.decision === 'sell') this.decision = 'pick'; // 0.8.1: con candado nunca se auto-vende
    }

    update(dt, game) {
        this.life -= dt;
        if (this.life <= 0) {
            this.shouldRemove = true;
            return;
        }
        if (this.delay > 0) {
            this.delay -= dt;
            return;
        }
        if (this.flippy) {
            this.flippy.anim.update(dt);
            if (!this._sndDone && this.flippy.anim.progress > 0.55) {
                this._sndDone = true;
                game.sfx?.play(this.flippy.snd, 0.32, 0.05);
            }
        }
        this._decide(game);
        const p = game.player;
        const dx = p.x - this.x;
        const dy = p.y - this.y;
        const d = Math.hypot(dx, dy);
        if (d < RPG.LOOT_PICKUP_RADIUS) {
            if (this.decision === 'sell') return this.sellNow(game);
            if (this.decision === 'pick' && (this.payload.kind !== 'gear' || loadLootPrefs().walkPick)) this.pickNow(game);
            return;
        }
        if (this.magnetic && d < RPG.LOOT_MAGNET_RADIUS) {
            const sp = 420 * dt;
            this.x += (dx / d) * sp;
            this.y += (dy / d) * sp;
        }
    }

    /** Recoger ya (al pasar por encima o al tocar la etiqueta). */
    pickNow(game) {
        const p = game.player;
        const res = game.rpg.pickup(this.payload);
        if (res.ok) {
            game.createFloatingText(res.text, p.x, p.y - 56, res.color);
            game.sfx?.play(this.payload.kind === 'gold' ? 'gold' : 'pickup', 0.45);
            const r = this.payload.rarity;
            if (r === 'unique' || r === 'set' || r === 'runeword') {
                game._announce?.(`¡Objeto ${RARITY[r].name}: ${this.payload.name}!`);
                game.shake?.(0.15);
            }
            this.shouldRemove = true;
            return true;
        }
        if (game.gameTime - this._fullWarnAt > 4) {
            this._fullWarnAt = game.gameTime;
            game.createFloatingText('No hay espacio', p.x, p.y - 56, '#ff8888');
            game.sfx?.play('auto_off', 0.4);
        }
        return false;
    }

    /** Auto-vender: lo que el filtro no quiere se convierte en oro. */
    sellNow(game) {
        const g = Math.max(1, game.rpg.sellValue ? game.rpg.sellValue(this.payload) : sellPrice(this.payload));
        game.rpg.gold += g;
        game.rpg.version++;
        game.createFloatingText(`+${g} oro (vendido)`, game.player.x, game.player.y - 56, '#d8c38a');
        game.sfx?.play('gold', 0.3, 0.1);
        this.shouldRemove = true;
    }

    /** Objeto en el suelo (la etiqueta se dibuja aparte, encima de todo). */
    render(ctx) {
        if (this.delay > 0) return;
        const a = this.life < 3 ? Math.max(0, this.life / 3) : 1;
        ctx.save();
        ctx.globalAlpha = a;
        if (!this.flippy || !drawFlippy(ctx, this.flippy, this.x, this.y)) {
            const pl = this.payload;
            ctx.fillStyle = pl.kind === 'gold' ? '#ffd24d' : labelColor(pl);
            ctx.beginPath();
            ctx.arc(this.x, this.y, 5, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    get landed() {
        return !this.flippy || this.flippy.anim.done || !this.flippy.anim.sprite;
    }
}

/**
 * Etiquetas de D2: caja negra translúcida con el nombre en el color de su
 * rareza; si se tapan, se apilan hacia arriba. Deja en cada objeto su
 * rectángulo (`lbl`) para poder tocarla.
 */
export function renderLootLabels(ctx, drops, view) {
    const P = loadLootPrefs();
    if (P.labels === 'none') {
        for (const d of drops) d.lbl = null;
        return;
    }
    const list = [];
    for (const d of drops) {
        d.lbl = null;
        if (d.delay > 0 || !d.landed || d.shouldRemove) continue;
        if (d.x < view.x0 || d.x > view.x1 || d.y < view.y0 || d.y > view.y1) continue;
        if (P.labels === 'important' && !isImportant(d.payload)) continue;
        list.push(d);
    }
    if (!list.length) return;
    list.sort((a, b) => b.y - a.y);
    ctx.save();
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const placed = [];
    const H = 20;
    for (const d of list) {
        const txt = labelText(d.payload);
        const w = Math.ceil(ctx.measureText(txt).width) + 10;
        const r = { x: d.x - w / 2, y: d.y - 34 - H, w, h: H };
        for (let guard = 0; guard < 30; guard++) {
            const hit = placed.find((o) => r.x < o.x + o.w && r.x + r.w > o.x && r.y < o.y + o.h && r.y + r.h > o.y);
            if (!hit) break;
            r.y = hit.y - H - 1;
        }
        placed.push(r);
        d.lbl = r;
        const a = d.life < 3 ? Math.max(0, d.life / 3) : 1;
        ctx.globalAlpha = 0.72 * a;
        ctx.fillStyle = '#000';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        if (d.decision === 'sell') {
            ctx.globalAlpha = 0.5 * a;
            ctx.strokeStyle = '#6b5a3a';
            ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
        }
        ctx.globalAlpha = a;
        ctx.fillStyle = labelColor(d.payload);
        ctx.fillText(txt, d.x, r.y + H / 2 + 1);
    }
    ctx.restore();
}
