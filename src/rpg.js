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
    SLOT_TARGETS
} from './rpg-data.js';
import {
    addMods,
    addSocket,
    canSocket,
    gamblePrice,
    generateItem,
    generatePotion,
    generateStarterWeapon,
    insertRune,
    itemColor,
    itemMods,
    sellPrice
} from './rpg-items.js';
import { D2, d2Pools, loadAutoPrefs, pickAutoStat, saveAutoPrefs } from './d2data.js';
import { autoLearn, currentPath, fillSlots, initSkills, skillMods } from './d2skills.js';
import { PATH_LEVEL } from './d2paths.js';

const STARTER_WEAPON = {
    barbarian: 'hand_axe',
    amazon: 'dagger',
    sorceress: 'wand',
    necromancer: 'wand',
    paladin: 'short_sword',
    assassin: 'dagger',
    druid: 'wand'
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

const ITEM_KINDS = new Set(['gear', 'rune', 'potion']);
export function sanitizeItem(it) {
    if (!it || typeof it !== 'object' || !ITEM_KINDS.has(it.kind)) return null;
    if (typeof it.name !== 'string' || !RARITY[it.rarity]) return null;
    if (it.kind === 'potion') return POTIONS[it.pid] ? it : null;
    if (it.kind === 'rune') return Number.isInteger(it.idx) && it.idx >= 0 && it.idx < 33 ? it : null;
    if (typeof it.slot !== 'string' || !Array.isArray(it.affixes) || !Array.isArray(it.socketed)) return null;
    if (!it.mods || typeof it.mods !== 'object') return null;
    if (!Number.isFinite(it.req) || !Number.isFinite(it.ilvl)) return null;
    it.sockets = Number.isFinite(it.sockets) ? it.sockets : 0;
    return it;
}

export function loadStash() {
    const arr = new Array(RPG.STASH_SIZE).fill(null);
    try {
        const raw = storage()?.getItem(RPG.STASH_STORAGE_KEY);
        if (!raw) return arr;
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return arr;
        for (let i = 0; i < Math.min(parsed.length, arr.length); i++) arr[i] = sanitizeItem(parsed[i]);
    } catch {
        /* corrupted stash: start empty */
    }
    return arr;
}

export function saveStash(stash) {
    try {
        storage()?.setItem(RPG.STASH_STORAGE_KEY, JSON.stringify(stash));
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
            this.equip.weapon = generateStarterWeapon(STARTER_WEAPON[this.classId]);
            this.belt[0] = { pid: 'hp1', count: 4 };
            this.belt[1] = { pid: 'mp1', count: 3 };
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
    recompute() {
        const mods = {};
        const counts = {};
        for (const slot of EQUIP_SLOTS) {
            const it = this.equip[slot];
            if (!it) continue;
            itemMods(it, mods);
            if (it.set) counts[it.set] = (counts[it.set] || 0) + 1;
        }
        let charms = 0;
        for (const it of this.bag) {
            if (it && it.kind === 'gear' && it.slot === 'charm' && charms < RPG.CHARM_LIMIT) {
                itemMods(it, mods);
                charms++;
            }
        }
        for (const setId in counts) {
            const set = SETS[setId];
            for (const n in set.bonuses) if (counts[setId] >= Number(n)) addMods(mods, set.bonuses[n]);
        }
        // pasivas equipadas y aura activa del árbol de D2
        skillMods(this, mods);
        for (const k in this.buffs || {}) addMods(mods, this.buffs[k].mods);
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
        this.pools = d2Pools(this.classId, this.level, this.attrs);
        this.setCounts = counts;
        this.version++;
        if (this.player) {
            const ratio = this.player.maxHp > 0 ? this.player.hp / this.player.maxHp : 1;
            this.player.recalculateStats();
            this.player.hp = Math.min(this.player.maxHp, Math.max(1, ratio * this.player.maxHp));
        }
    }

    // --- container helpers ----------------------------------------------------
    _arr(loc) {
        return loc === 'bag' ? this.bag : loc === 'stash' ? this.stash : null;
    }
    getAt(loc, key) {
        if (loc === 'equip') return this.equip[key] || null;
        return this._arr(loc)?.[key] || null;
    }
    _setAt(loc, key, item) {
        if (loc === 'equip') this.equip[key] = item;
        else this._arr(loc)[key] = item;
    }
    _free(arr) {
        return arr.indexOf(null);
    }
    bagFreeSlots() {
        return this.bag.filter((x) => !x).length;
    }

    canEquip(item) {
        if (!item || item.kind !== 'gear') return { ok: false, reason: 'No se puede equipar' };
        if (!SLOT_TARGETS[item.slot]) return { ok: false, reason: 'Funciona desde la mochila' };
        if (this.level < item.req) return { ok: false, reason: `Requiere nivel ${item.req}` };
        return { ok: true };
    }

    equipFromBag(i) {
        const item = this.bag[i];
        const chk = this.canEquip(item);
        if (!chk.ok) return chk;
        const targets = SLOT_TARGETS[item.slot];
        const target = targets.find((s) => !this.equip[s]) || targets[0];
        const old = this.equip[target];
        this.equip[target] = item;
        this.bag[i] = old || null;
        this.recompute();
        return { ok: true };
    }

    unequip(slot) {
        const it = this.equip[slot];
        if (!it) return { ok: false, reason: 'Vacío' };
        const free = this._free(this.bag);
        if (free < 0) return { ok: false, reason: 'Mochila llena' };
        this.bag[free] = it;
        this.equip[slot] = null;
        this.recompute();
        return { ok: true };
    }

    moveToStash(i) {
        const it = this.bag[i];
        if (!it) return { ok: false, reason: 'Vacío' };
        const free = this._free(this.stash);
        if (free < 0) return { ok: false, reason: 'Alijo lleno' };
        this.stash[free] = it;
        this.bag[i] = null;
        saveStash(this.stash);
        this.recompute();
        return { ok: true };
    }

    moveFromStash(i) {
        const it = this.stash[i];
        if (!it) return { ok: false, reason: 'Vacío' };
        const free = this._free(this.bag);
        if (free < 0) return { ok: false, reason: 'Mochila llena' };
        this.bag[free] = it;
        this.stash[i] = null;
        saveStash(this.stash);
        this.recompute();
        return { ok: true };
    }

    /** Remove an item from any container (for dropping / selling). */
    take(loc, key) {
        const it = this.getAt(loc, key);
        if (!it) return null;
        this._setAt(loc, key, null);
        if (loc === 'stash') saveStash(this.stash);
        this.recompute();
        return it;
    }

    sell(loc, key) {
        const it = this.getAt(loc, key);
        if (!it) return { ok: false, reason: 'Vacío' };
        const price = sellPrice(it);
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
        const free = this._free(this.bag);
        if (free < 0) return false;
        item.count = 1;
        this.bag[free] = item;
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
        const free = this._free(this.bag);
        if (free < 0) return { ok: false };
        this.bag[free] = payload;
        this.recompute();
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
            const life = def.heal ? def.heal * D2.LIFE_SCALE * eff : 0;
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
        if (!rune || rune.kind !== 'rune') return { ok: false, reason: 'Elige una runa' };
        if (!target || target.kind !== 'gear') return { ok: false, reason: 'Objeto inválido' };
        if (!canSocket(target)) return { ok: false, reason: 'Sin ranuras libres' };
        const res = insertRune(target, rune.name);
        if (!res.ok) return res;
        this._setAt(runeLoc, runeKey, null);
        if (runeLoc === 'stash' || targetLoc === 'stash') saveStash(this.stash);
        this.recompute();
        return { ok: true, runeword: res.runeword || null };
    }

    buyPotion(pid) {
        const def = POTIONS[pid];
        if (!def) return { ok: false, reason: 'Poción inválida' };
        if (this.gold < def.price) return { ok: false, reason: 'Oro insuficiente' };
        if (!this.addPotion(generatePotion(1, this.rng, pid))) return { ok: false, reason: 'Sin espacio' };
        this.gold -= def.price;
        this.version++;
        return { ok: true };
    }

    gamble(slot, ilvl) {
        const price = gamblePrice(slot, ilvl);
        if (this.gold < price) return { ok: false, reason: 'Oro insuficiente' };
        const free = this._free(this.bag);
        if (free < 0) return { ok: false, reason: 'Mochila llena' };
        const item = generateItem({
            ilvl,
            slot,
            mf: this.mods.magicFind || 0,
            minRarity: 'magic',
            rng: this.rng
        });
        this.gold -= price;
        this.bag[free] = item;
        this.recompute();
        return { ok: true, item };
    }

    addSocketAt(loc, key) {
        const it = this.getAt(loc, key);
        if (!it) return { ok: false, reason: 'Vacío' };
        if (this.gold < RPG.ADD_SOCKET_COST) return { ok: false, reason: 'Oro insuficiente' };
        if (!addSocket(it)) return { ok: false, reason: 'Solo objetos Normales con espacio' };
        this.gold -= RPG.ADD_SOCKET_COST;
        if (loc === 'stash') saveStash(this.stash);
        this.recompute();
        return { ok: true };
    }
}

// ---------------------------------------------------------------------------
// LootDrop: world entity. Auto-picked up on contact (Vampire-Survivors style);
// gold / potions / runes also slide toward the hero inside the magnet radius.
// ---------------------------------------------------------------------------
export class LootDrop {
    constructor(x, y, payload, { delay = 0, scatter = 26 } = {}) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * scatter;
        this.x = x + Math.cos(a) * r;
        this.y = y + Math.sin(a) * r;
        this.payload = payload;
        this.life = RPG.LOOT_LIFETIME;
        this.delay = delay;
        this.phase = Math.random() * 6.28;
        this.shouldRemove = false;
        this._fullWarnAt = 0;
    }

    get magnetic() {
        return this.payload.kind !== 'gear';
    }

    update(dt, game) {
        this.life -= dt;
        this.phase += dt * 3;
        if (this.life <= 0) {
            this.shouldRemove = true;
            return;
        }
        if (this.delay > 0) {
            this.delay -= dt;
            return;
        }
        const p = game.player;
        const dx = p.x - this.x;
        const dy = p.y - this.y;
        const d = Math.hypot(dx, dy);
        if (d < RPG.LOOT_PICKUP_RADIUS) {
            const rpg = game.rpg;
            const res = rpg.pickup(this.payload);
            if (res.ok) {
                game.createFloatingText(res.text, p.x, p.y - 56, res.color);
                game.audio?.pickup?.();
                const r = this.payload.rarity;
                if (r === 'unique' || r === 'set' || r === 'runeword') {
                    game._announce?.(`¡Objeto ${RARITY[r].name}: ${this.payload.name}!`);
                    game.shake?.(0.15);
                }
                this.shouldRemove = true;
            } else {
                this.delay = 1.5;
                if (game.gameTime - this._fullWarnAt > 4) {
                    this._fullWarnAt = game.gameTime;
                    game.createFloatingText('Mochila llena', p.x, p.y - 56, '#ff8888');
                }
            }
            return;
        }
        if (this.magnetic && d < RPG.LOOT_MAGNET_RADIUS) {
            const sp = 420 * dt;
            this.x += (dx / d) * sp;
            this.y += (dy / d) * sp;
        }
    }

    render(ctx, showLabel = true) {
        const pl = this.payload;
        const bob = Math.sin(this.phase) * 2;
        const a = this.life < 3 ? Math.max(0, this.life / 3) : 1;
        const color = pl.kind === 'gold' ? '#ffd24d' : itemColor(pl);
        ctx.save();
        ctx.globalAlpha = a;
        const big = pl.rarity === 'unique' || pl.rarity === 'set' || pl.rarity === 'runeword';
        if (big) {
            const g = ctx.createLinearGradient(0, this.y - 70, 0, this.y);
            g.addColorStop(0, 'rgba(255,255,255,0)');
            g.addColorStop(1, color);
            ctx.globalAlpha = a * 0.45;
            ctx.fillStyle = g;
            ctx.fillRect(this.x - 4, this.y - 70, 8, 70);
            ctx.globalAlpha = a;
        }
        const glow = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, 20);
        glow.addColorStop(0, color);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = a * 0.35;
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(this.x, this.y + bob, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = a;
        ctx.fillStyle = color;
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (pl.kind === 'gold' || pl.kind === 'potion') {
            ctx.arc(this.x, this.y + bob, pl.kind === 'gold' ? 5 : 6, 0, Math.PI * 2);
        } else {
            const s = pl.kind === 'rune' || big ? 9 : 7;
            ctx.moveTo(this.x, this.y + bob - s);
            ctx.lineTo(this.x + s, this.y + bob);
            ctx.lineTo(this.x, this.y + bob + s);
            ctx.lineTo(this.x - s, this.y + bob);
            ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
        const label =
            pl.kind === 'gold'
                ? null
                : pl.kind === 'rune'
                  ? `Runa ${pl.name}`
                  : pl.kind === 'potion'
                    ? null
                    : pl.rarity === 'normal'
                      ? null
                      : pl.name;
        if (label && showLabel) {
            ctx.font = 'bold 13px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.lineWidth = 3;
            ctx.strokeStyle = 'rgba(0,0,0,0.85)';
            ctx.strokeText(label, this.x, this.y - 16 + bob);
            ctx.fillStyle = color;
            ctx.fillText(label, this.x, this.y - 16 + bob);
        }
        ctx.restore();
    }
}
