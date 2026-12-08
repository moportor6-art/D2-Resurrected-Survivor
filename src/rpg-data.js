/**
 * @module rpg-data
 * @description Pure-data catalogue for the Diablo-II-style RPG layer:
 * classes, attributes, skill tree, equipment bases, affixes, uniques, the
 * Tal Rasha set, the 33 runes, runewords and potions. Everything here is
 * plain data so it can be rebalanced without touching logic (`rpg.js`,
 * `rpg-items.js`) or UI (`rpg-ui.js`). All user-facing strings live in this
 * file (Spanish) so translating the layer means editing one place.
 *
 * Dependencies: none.
 */

import { buildD2Bases, registerBases } from './d2gen.js';

export const RPG = {
    STAT_POINTS_PER_LEVEL: 5,
    SKILL_POINTS_PER_LEVEL: 1,
    BAG_SIZE: 120, // 0.6.1: rejilla de D2 de 10×12 (el triple; se desplaza) — cada objeto ocupa su tamaño
    BAG_COLS: 10,
    BAG_ROWS: 12,
    BAG_VISIBLE_ROWS: 4,
    STASH_COLS: 10,
    STASH_ROWS: 10, // por pestaña
    STASH_TABS_MAX: 4,
    STASH_TAB_PRICE: 2500,
    CUBE_COLS: 3,
    CUBE_ROWS: 4,
    CUBE_PRICE: 1500,
    STASH_SIZE: 24,
    BELT_SLOTS: 4,
    BELT_STACK: 999, // pociones apiladas hasta 999 por casilla (cinturón y mochila)
    BAG_STACK: 999,
    POTION_COOLDOWN: 0.5, // seconds between potions
    LOOT_LIFETIME: 120, // segundos en el suelo (0.6.1: más, como pediste)
    LOOT_LIFETIME_BIG: 300, // únicos, conjuntos, palabras rúnicas y runas
    LOOT_PICKUP_RADIUS: 30,
    LOOT_MAGNET_RADIUS: 110, // gold / potions / runes slide toward the hero
    CHARM_LIMIT: 6, // charms only work while in the bag (D2 rule), up to this many
    ATTR_BASELINE: 10, // attribute points above this value give bonuses
    RESPEC_BASE_COST: 400,
    RESPEC_PER_LEVEL: 60,
    ADD_SOCKET_COST: 350,
    LIFESTEAL_CAP_PER_SEC: 0.06, // fraction of max HP that lifesteal may heal per second
    STASH_STORAGE_KEY: 'vs_rpg_stash_v1',
    PREFS_STORAGE_KEY: 'vs_rpg_prefs_v1'
};

// ---------------------------------------------------------------------------
// Classes: starting attributes follow Diablo II; the starting weapon maps
// onto the closest existing weapon of the base game (WEAPONS[*].id).
// ---------------------------------------------------------------------------
export const CLASSES = {
    barbarian: {
        id: 'barbarian',
        name: 'Bárbaro',
        icon: '🪓',
        weapon: 'whip',
        base: { str: 30, dex: 20, vit: 25, ene: 10 },
        desc: 'Cuerpo a cuerpo, mucha vida y daño bruto.'
    },
    amazon: {
        id: 'amazon',
        name: 'Amazona',
        icon: '🏹',
        weapon: 'knife',
        base: { str: 20, dex: 25, vit: 20, ene: 15 },
        desc: 'Proyectiles perforantes y buena esquiva.'
    },
    sorceress: {
        id: 'sorceress',
        name: 'Hechicera',
        icon: '⚡',
        weapon: 'lightning',
        base: { str: 10, dex: 25, vit: 10, ene: 35 },
        desc: 'Cañón de cristal: recarga rápida y gran área.'
    },
    necromancer: {
        id: 'necromancer',
        name: 'Nigromante',
        icon: '💀',
        weapon: 'soul_drain',
        base: { str: 15, dex: 25, vit: 15, ene: 25 },
        desc: 'Drena almas para curarse mientras daña.'
    },
    paladin: {
        id: 'paladin',
        name: 'Paladín',
        icon: '🛡️',
        weapon: 'orbit',
        base: { str: 25, dex: 20, vit: 25, ene: 15 },
        desc: 'Esferas sagradas y defensa sólida.'
    },
    assassin: {
        id: 'assassin',
        name: 'Asesina',
        icon: '🗡️',
        weapon: 'mine',
        base: { str: 20, dex: 20, vit: 20, ene: 25 },
        desc: 'Trampas explosivas y golpes críticos.'
    },
    druid: {
        id: 'druid',
        name: 'Druida',
        icon: '🐺',
        weapon: 'frost_nova',
        base: { str: 15, dex: 20, vit: 25, ene: 20 },
        desc: 'Huracán helado que ralentiza a las hordas.'
    }
};
export const DEFAULT_CLASS = 'barbarian';

// ---------------------------------------------------------------------------
// Attributes (the 5 points per level go here)
// ---------------------------------------------------------------------------
export const ATTRS = {
    str: { name: 'Fuerza', icon: '💪', desc: '+1 % de daño cuerpo a cuerpo por punto (como en D2)' },
    dex: {
        name: 'Destreza',
        icon: '🎯',
        desc: '+1 % de daño con arcos y jabalinas, +5 de índice de ataque, defensa y bloqueo con escudo (como en D2)'
    },
    vit: { name: 'Vitalidad', icon: '❤️', desc: 'Vida máxima según la clase (como en D2)' },
    ene: {
        name: 'Energía',
        icon: '🔷',
        desc: 'Maná máximo según la clase; más maná = más regeneración'
    }
};
export const ATTR_KEYS = ['str', 'dex', 'vit', 'ene'];
// Per-point effect, applied to (total attribute - ATTR_BASELINE).
export const ATTR_EFFECT = {
    // Como D2: la Fuerza sube el daño cuerpo a cuerpo (+1 % por punto); la
    // Destreza sube el daño de arcos y jabalinas (+1 %) y además el índice de
    // ataque, la defensa y el bloqueo (ver d2rules.js). Vitalidad y Energía
    // dan vida y maná según la clase (ver d2data.js).
    str: { physPct: 0.01 },
    dex: { dexPct: 0.01 },
    vit: {},
    ene: {}
};

// ---------------------------------------------------------------------------
// Skills (1 point per level). Passive by design: the base game fires weapons
// automatically, so the tree boosts how the hero fights rather than adding
// buttons. `needs` = prerequisite skill that must have at least 1 point.
// ---------------------------------------------------------------------------
export const SKILL_BRANCHES = {
    combate: { name: 'Combate', icon: '⚔️' },
    defensa: { name: 'Defensa', icon: '🛡️' },
    maestria: { name: 'Maestría', icon: '✨' }
};
export const SKILLS = {
    weapon_mastery: {
        name: 'Maestría de Armas',
        icon: '⚔️',
        branch: 'combate',
        req: 1,
        max: 5,
        per: { damagePct: 0.04 },
        desc: '+4% daño por nivel'
    },
    deadly_strike: {
        name: 'Golpe Mortal',
        icon: '🎯',
        branch: 'combate',
        req: 6,
        max: 5,
        needs: 'weapon_mastery',
        per: { critChance: 0.02, critDamage: 0.04 },
        desc: '+2% crítico y +4% daño crítico por nivel'
    },
    frenzy: {
        name: 'Frenesí',
        icon: '🔥',
        branch: 'combate',
        req: 12,
        max: 5,
        needs: 'deadly_strike',
        per: { cooldownPct: 0.03 },
        desc: '-3% enfriamiento por nivel'
    },
    iron_skin: {
        name: 'Piel de Hierro',
        icon: '🧱',
        branch: 'defensa',
        req: 1,
        max: 5,
        per: { armor: 3 },
        desc: '+3 armadura por nivel'
    },
    vigor: {
        name: 'Vigor',
        icon: '💗',
        branch: 'defensa',
        req: 6,
        max: 5,
        needs: 'iron_skin',
        per: { regen: 0.12, maxHpPct: 0.02 },
        desc: '+0.12 regen/s y +2% vida por nivel'
    },
    evasion: {
        name: 'Evasión',
        icon: '💨',
        branch: 'defensa',
        req: 12,
        max: 5,
        needs: 'vigor',
        per: { dodge: 0.015, dmgReduction: 0.01 },
        desc: '+1.5% esquiva y +1% reducción de daño por nivel'
    },
    power_aura: {
        name: 'Aura de Poder',
        icon: '🌀',
        branch: 'maestria',
        req: 1,
        max: 5,
        per: { areaPct: 0.03 },
        desc: '+3% área por nivel'
    },
    scavenger: {
        name: 'Carroñero',
        icon: '🧲',
        branch: 'maestria',
        req: 6,
        max: 5,
        needs: 'power_aura',
        per: { magnetPct: 0.08, expPct: 0.02 },
        desc: '+8% imán y +2% experiencia por nivel'
    },
    treasure_hunter: {
        name: 'Buscatesoros',
        icon: '💰',
        branch: 'maestria',
        req: 12,
        max: 5,
        needs: 'scavenger',
        per: { magicFind: 0.05, goldFind: 0.06 },
        desc: '+5% hallazgo mágico y +6% oro por nivel'
    }
};

// ---------------------------------------------------------------------------
// Equipment slots
// ---------------------------------------------------------------------------
export const EQUIP_SLOTS = [
    'helm',
    'amulet',
    'weapon',
    'armor',
    'shield',
    'gloves',
    'belt',
    'boots',
    'ring1',
    'ring2'
];
export const SLOT_INFO = {
    helm: { name: 'Casco', icon: '⛑️' },
    amulet: { name: 'Amuleto', icon: '📿' },
    weapon: { name: 'Arma', icon: '⚔️' },
    armor: { name: 'Armadura', icon: '🥋' },
    shield: { name: 'Escudo', icon: '🛡️' },
    gloves: { name: 'Guantes', icon: '🧤' },
    belt: { name: 'Cinturón', icon: '🎗️' },
    boots: { name: 'Botas', icon: '🥾' },
    ring1: { name: 'Anillo', icon: '💍' },
    ring2: { name: 'Anillo', icon: '💍' },
    ring: { name: 'Anillo', icon: '💍' },
    charm: { name: 'Talismán', icon: '🔮' }
};
// Which equipment slots an item `slot` may occupy.
export const SLOT_TARGETS = {
    helm: ['helm'],
    amulet: ['amulet'],
    weapon: ['weapon'],
    armor: ['armor'],
    shield: ['shield'],
    gloves: ['gloves'],
    belt: ['belt'],
    boots: ['boots'],
    ring: ['ring1', 'ring2']
};
// Max sockets that can roll on a Normal item of that slot.
export const MAX_SOCKETS = { weapon: 4, armor: 4, shield: 3, helm: 3 };

// ---------------------------------------------------------------------------
// Stats: label + display format
// ---------------------------------------------------------------------------
export const STAT_INFO = {
    damagePct: { label: 'Daño', fmt: 'pct' },
    critChance: { label: 'Probabilidad de crítico', fmt: 'pct' },
    critDamage: { label: 'Daño crítico', fmt: 'pct' },
    cooldownPct: { label: 'Reducción de enfriamiento', fmt: 'pct' },
    areaPct: { label: 'Área de efecto', fmt: 'pct' },
    speedPct: { label: 'Velocidad de movimiento', fmt: 'pct' },
    maxHp: { label: 'Vida máxima', fmt: 'flat' },
    maxHpPct: { label: 'Vida máxima', fmt: 'pct' },
    regen: { label: 'Regeneración de vida/s', fmt: 'dec' },
    armor: { label: 'Armadura', fmt: 'flat' },
    dodge: { label: 'Esquiva', fmt: 'pct' },
    dmgReduction: { label: 'Reducción de daño', fmt: 'pct' },
    magnetPct: { label: 'Alcance de imán', fmt: 'pct' },
    expPct: { label: 'Experiencia ganada', fmt: 'pct' },
    magicFind: { label: 'Hallazgo mágico', fmt: 'pct' },
    goldFind: { label: 'Oro extra', fmt: 'pct' },
    lifesteal: { label: 'Robo de vida', fmt: 'pct1' },
    potionPct: { label: 'Eficacia de pociones', fmt: 'pct' },
    str: { label: 'Fuerza', fmt: 'flat' },
    dex: { label: 'Destreza', fmt: 'flat' },
    vit: { label: 'Vitalidad', fmt: 'flat' },
    ene: { label: 'Energía', fmt: 'flat' }
};

// ---------------------------------------------------------------------------
// Rarities
// ---------------------------------------------------------------------------
export const RARITY = {
    normal: { name: 'Normal', color: '#e8e8e8', sell: 2 },
    magic: { name: 'Mágico', color: '#7f8fff', sell: 8 },
    rare: { name: 'Raro', color: '#ffe55c', sell: 25 },
    unique: { name: 'Único', color: '#e0b14a', sell: 80 },
    set: { name: 'Set', color: '#4ed05a', sell: 70 },
    runeword: { name: 'Palabra rúnica', color: '#ffb866', sell: 120 },
    rune: { name: 'Runa', color: '#ff9a3c', sell: 40 },
    gem: { name: 'Gema', color: '#e8e8e8', sell: 12 },
    crafted: { name: 'Artesanal', color: '#ff8a1e', sell: 90 },
    potion: { name: 'Poción', color: '#ff6b6b', sell: 6 }
};

// ---------------------------------------------------------------------------
// Equipment bases. Tier 1/2/3 ≈ Normal/Exceptional/Elite in Diablo II.
// ---------------------------------------------------------------------------
export const BASES = [
    // --- weapons ---
    { id: 'dagger', code: 'dgr', wtype: 'dagger', slot: 'weapon', name: 'Daga', tier: 1, req: 1, mods: { critChance: 0.03, damagePct: 0.04 } },
    { id: 'short_sword', code: 'ssd', wtype: 'sword', slot: 'weapon', name: 'Espada Corta', tier: 1, req: 1, mods: { damagePct: 0.08 } },
    { id: 'hand_axe', code: 'hax', wtype: 'axe', slot: 'weapon', name: 'Hacha de Mano', tier: 1, req: 1, mods: { damagePct: 0.09 } },
    { id: 'wand', code: 'wnd', wtype: 'wand', slot: 'weapon', name: 'Varita', tier: 1, req: 1, mods: { areaPct: 0.05, damagePct: 0.04 } },
    { id: 'long_sword', code: 'lsd', wtype: 'sword', slot: 'weapon', name: 'Espada Larga', tier: 2, req: 8, mods: { damagePct: 0.15 } },
    { id: 'war_axe', code: 'wax', wtype: 'axe', slot: 'weapon', name: 'Hacha de Guerra', tier: 2, req: 10, mods: { damagePct: 0.16 } },
    { id: 'battle_staff', code: 'bst', wtype: 'staff', hand2: true, slot: 'weapon', name: 'Bastón de Batalla', tier: 2, req: 10, mods: { areaPct: 0.1, damagePct: 0.08 } },
    { id: 'long_bow', code: 'lbw', wtype: 'bow', hand2: true, slot: 'weapon', name: 'Arco Largo', tier: 2, req: 8, mods: { cooldownPct: 0.05, damagePct: 0.08 } },
    { id: 'phase_blade', code: '7cr', wtype: 'sword', slot: 'weapon', name: 'Hoja Fase', tier: 3, req: 20, mods: { damagePct: 0.22, cooldownPct: 0.04 } },
    { id: 'colossus_blade', code: '7gd', wtype: 'sword', hand2: true, slot: 'weapon', name: 'Hoja Colosal', tier: 3, req: 24, mods: { damagePct: 0.3 } },
    { id: 'archon_staff', code: '6ws', wtype: 'staff', hand2: true, slot: 'weapon', name: 'Bastón Arconte', tier: 3, req: 22, mods: { areaPct: 0.15, damagePct: 0.14 } },
    { id: 'hydra_bow', code: '6lw', wtype: 'bow', hand2: true, slot: 'weapon', name: 'Arco Hidra', tier: 3, req: 22, mods: { cooldownPct: 0.09, damagePct: 0.14 } },
    // --- 0.6: armas y objetos de clase (D2) para que el botín sea de tu personaje ---
    { id: 'javelin', code: 'jav', wtype: 'javelin', slot: 'weapon', name: 'Jabalina', tier: 1, req: 1, mods: { damagePct: 0.07 } },
    { id: 'spear', code: 'spr', wtype: 'spear', hand2: true, slot: 'weapon', name: 'Lanza', tier: 1, req: 1, mods: { damagePct: 0.1, areaPct: 0.03 } },
    { id: 'short_bow', code: 'sbw', wtype: 'bow', hand2: true, slot: 'weapon', name: 'Arco corto', tier: 1, req: 1, mods: { damagePct: 0.06, cooldownPct: 0.03 } },
    { id: 'light_xbow', code: 'lxb', wtype: 'xbow', hand2: true, slot: 'weapon', name: 'Ballesta ligera', tier: 2, req: 6, mods: { damagePct: 0.12 } },
    { id: 'maiden_spear', code: 'am3', wtype: 'spear', hand2: true, cls: 'amazon', slot: 'weapon', name: 'Lanza doncella', tier: 2, req: 14, mods: { damagePct: 0.18, areaPct: 0.05 } },
    { id: 'stag_bow', code: 'am1', wtype: 'bow', hand2: true, cls: 'amazon', slot: 'weapon', name: 'Arco ciervo', tier: 2, req: 14, mods: { damagePct: 0.14, cooldownPct: 0.06 } },
    { id: 'maiden_javelin', code: 'am5', wtype: 'javelin', cls: 'amazon', slot: 'weapon', name: 'Jabalina doncella', tier: 2, req: 17, mods: { damagePct: 0.16 } },
    { id: 'hyperion_javelin', code: '7ja', wtype: 'javelin', slot: 'weapon', name: 'Jabalina de Hiperión', tier: 3, req: 24, mods: { damagePct: 0.26 } },
    { id: 'scepter', code: 'scp', wtype: 'scepter', slot: 'weapon', name: 'Cetro', tier: 1, req: 1, mods: { damagePct: 0.06, areaPct: 0.04 } },
    { id: 'mace', code: 'mac', wtype: 'mace', slot: 'weapon', name: 'Maza', tier: 1, req: 1, mods: { damagePct: 0.09 } },
    { id: 'club', code: 'clb', wtype: 'mace', slot: 'weapon', name: 'Porra', tier: 1, req: 1, mods: { damagePct: 0.07 } },
    { id: 'great_axe', code: 'gax', wtype: 'axe', hand2: true, slot: 'weapon', name: 'Gran hacha', tier: 2, req: 10, mods: { damagePct: 0.22 } },
    { id: 'two_hand_sword', code: '2hs', wtype: 'sword', hand2: true, slot: 'weapon', name: 'Mandoble', tier: 2, req: 8, mods: { damagePct: 0.2 } },
    { id: 'great_maul', code: 'gma', wtype: 'mace', hand2: true, slot: 'weapon', name: 'Almádena grande', tier: 3, req: 22, mods: { damagePct: 0.32 } },
    { id: 'short_staff', code: 'sst', wtype: 'staff', hand2: true, slot: 'weapon', name: 'Bastón corto', tier: 1, req: 1, mods: { areaPct: 0.06, damagePct: 0.04 } },
    { id: 'eagle_orb', code: 'ob1', wtype: 'orb', cls: 'sorceress', slot: 'weapon', name: 'Orbe águila', tier: 1, req: 1, mods: { areaPct: 0.06, damagePct: 0.06, maxMana: 10 } },
    { id: 'clasped_orb', code: 'ob4', wtype: 'orb', cls: 'sorceress', slot: 'weapon', name: 'Orbe de broche', tier: 2, req: 13, mods: { areaPct: 0.1, damagePct: 0.12, maxMana: 20 } },
    { id: 'glowing_orb', code: 'ob6', wtype: 'orb', cls: 'sorceress', slot: 'weapon', name: 'Orbe encendido', tier: 3, req: 24, mods: { areaPct: 0.14, damagePct: 0.18, maxMana: 35 } },
    { id: 'katar', code: 'ktr', wtype: 'claw', cls: 'assassin', slot: 'weapon', name: 'Katar', tier: 1, req: 1, mods: { damagePct: 0.08, critChance: 0.02 } },
    { id: 'hand_axe_claw', code: 'axf', wtype: 'claw', cls: 'assassin', slot: 'weapon', name: 'Manos de hachuela', tier: 2, req: 12, mods: { damagePct: 0.16, critChance: 0.03 } },
    { id: 'greater_talons', code: '7ar', wtype: 'claw', cls: 'assassin', slot: 'weapon', name: 'Suwayyah', tier: 3, req: 24, mods: { damagePct: 0.26, critChance: 0.04 } },
    // cascos y escudos de clase
    { id: 'jawbone_cap', code: 'ba1', cls: 'barbarian', slot: 'helm', name: 'Gorro mandíbula', tier: 1, req: 3, mods: { armor: 5, damagePct: 0.03 } },
    { id: 'assault_helm', code: 'ba4', cls: 'barbarian', slot: 'helm', name: 'Casco de asalto', tier: 2, req: 15, mods: { armor: 11, damagePct: 0.05 } },
    { id: 'wolf_head', code: 'dr1', cls: 'druid', slot: 'helm', name: 'Cabeza de lobo', tier: 1, req: 3, mods: { armor: 4, minionPct: 0.04 } },
    { id: 'hawk_helm', code: 'dr4', cls: 'druid', slot: 'helm', name: 'Máscara halcón', tier: 2, req: 15, mods: { armor: 10, minionPct: 0.08 } },
    { id: 'preserved_head', code: 'ne1', cls: 'necromancer', slot: 'shield', name: 'Cabeza conservada', tier: 1, req: 3, mods: { armor: 3, minionPct: 0.05 } },
    { id: 'gargoyle_head', code: 'ne4', cls: 'necromancer', slot: 'shield', name: 'Cabeza de gárgola', tier: 2, req: 15, mods: { armor: 8, minionPct: 0.1 } },
    { id: 'targe', code: 'pa1', cls: 'paladin', slot: 'shield', name: 'Escudo redondo', tier: 1, req: 3, mods: { armor: 5, dmgReduction: 0.01 } },
    { id: 'aerin_shield', code: 'pa4', cls: 'paladin', slot: 'shield', name: 'Escudo Aerin', tier: 2, req: 15, mods: { armor: 12, dmgReduction: 0.03 } },
    { id: 'akaran_targe', code: 'pa6', cls: 'paladin', slot: 'shield', name: 'Escudo redondo de Akran', tier: 3, req: 26, mods: { armor: 20, dmgReduction: 0.05 } },
    // --- helms ---
    { id: 'cap', code: 'cap', slot: 'helm', name: 'Gorro', tier: 1, req: 1, mods: { armor: 3 } },
    { id: 'helm', code: 'hlm', slot: 'helm', name: 'Yelmo', tier: 2, req: 8, mods: { armor: 8 } },
    { id: 'great_helm', code: 'ghm', slot: 'helm', name: 'Gran Yelmo', tier: 3, req: 20, mods: { armor: 15, maxHp: 10 } },
    // --- body armor ---
    { id: 'quilted', code: 'qui', slot: 'armor', name: 'Armadura Acolchada', tier: 1, req: 1, mods: { armor: 5 } },
    { id: 'chain_mail', code: 'chn', slot: 'armor', name: 'Cota de Mallas', tier: 2, req: 10, mods: { armor: 12, maxHp: 10 } },
    { id: 'plate_mail', code: 'plt', slot: 'armor', name: 'Armadura de Placas', tier: 3, req: 22, mods: { armor: 22, maxHp: 20 } },
    // --- shields ---
    { id: 'buckler', code: 'buc', slot: 'shield', name: 'Rodela', tier: 1, req: 1, mods: { armor: 3 } },
    { id: 'tower_shield', code: 'tow', slot: 'shield', name: 'Escudo Torre', tier: 2, req: 10, mods: { armor: 9, dmgReduction: 0.02 } },
    { id: 'aegis', code: 'uts', slot: 'shield', name: 'Égida', tier: 3, req: 22, mods: { armor: 16, dmgReduction: 0.04 } },
    // --- gloves ---
    { id: 'leather_gloves', code: 'lgl', slot: 'gloves', name: 'Guantes de Cuero', tier: 1, req: 1, mods: { armor: 1 } },
    { id: 'gauntlets', code: 'hgl', slot: 'gloves', name: 'Guanteletes', tier: 2, req: 8, mods: { armor: 4, cooldownPct: 0.01 } },
    { id: 'rune_mitts', code: 'mgl', slot: 'gloves', name: 'Manoplas Rúnicas', tier: 3, req: 20, mods: { armor: 8, cooldownPct: 0.02 } },
    // --- boots ---
    { id: 'leather_boots', code: 'lbt', slot: 'boots', name: 'Botas de Cuero', tier: 1, req: 1, mods: { armor: 1, speedPct: 0.02 } },
    { id: 'heavy_boots', code: 'hbt', slot: 'boots', name: 'Botas Pesadas', tier: 2, req: 8, mods: { armor: 4, speedPct: 0.03 } },
    { id: 'mithril_boots', code: 'xvb', slot: 'boots', name: 'Botas de Mitril', tier: 3, req: 20, mods: { armor: 8, speedPct: 0.05 } },
    // --- belts ---
    { id: 'sash', code: 'lbl', slot: 'belt', name: 'Faja', tier: 1, req: 1, mods: { maxHp: 8 } },
    { id: 'plated_belt', code: 'tbl', slot: 'belt', name: 'Cinturón Reforzado', tier: 2, req: 8, mods: { maxHp: 18, armor: 3 } },
    { id: 'mithril_belt', code: 'mbl', slot: 'belt', name: 'Cinturón de Mitril', tier: 3, req: 20, mods: { maxHp: 30, armor: 6 } },
    // --- jewelry (no inherent stats) ---
    { id: 'amulet', code: 'amu', slot: 'amulet', name: 'Amuleto', tier: 1, req: 1, mods: {} },
    { id: 'ring', code: 'rin', slot: 'ring', name: 'Anillo', tier: 1, req: 1, mods: {} },
    // --- charms (work from the bag) ---
    { id: 'small_charm', code: 'cm1', slot: 'charm', name: 'Talismán Pequeño', tier: 1, req: 1, mods: {} },
    { id: 'large_charm', code: 'cm2', slot: 'charm', name: 'Talismán Grande', tier: 2, req: 1, mods: {} },
    { id: 'grand_charm', code: 'cm3', slot: 'charm', name: 'Gran Talismán', tier: 3, req: 1, mods: {} }
];
// 0.65: las bases de la plantilla quedan como «antiguas» (siguen funcionando en los objetos
// guardados) y el botín usa las 500 bases originales de D2.
for (const b of BASES) b.legacy = true;
BASES.push(...buildD2Bases());
registerBases(BASES);

// ---------------------------------------------------------------------------
// Magic / rare affixes. Values are the "typical" range at ilvl ~25; the item
// generator scales them with item level.
// ---------------------------------------------------------------------------
const ALL = ['weapon', 'helm', 'amulet', 'armor', 'shield', 'gloves', 'belt', 'boots', 'ring', 'charm'];
export const AFFIXES = [
    // prefixes
    { id: 'brutal', kind: 'prefix', name: 'Brutal', stat: 'damagePct', range: [0.05, 0.12], slots: ['weapon', 'gloves', 'ring', 'amulet', 'shield', 'charm'], w: 10 },
    { id: 'letal', kind: 'prefix', name: 'Letal', stat: 'critChance', range: [0.02, 0.05], slots: ['weapon', 'gloves', 'ring', 'amulet', 'helm', 'charm'], w: 8 },
    { id: 'veloz', kind: 'prefix', name: 'Veloz', stat: 'cooldownPct', range: [0.03, 0.07], slots: ['weapon', 'gloves', 'ring', 'amulet', 'belt', 'charm'], w: 8 },
    { id: 'agil', kind: 'prefix', name: 'Ágil', stat: 'speedPct', range: [0.03, 0.08], slots: ['boots', 'gloves', 'belt', 'ring', 'charm'], w: 8 },
    { id: 'vital', kind: 'prefix', name: 'Vital', stat: 'maxHp', range: [12, 35], slots: ['armor', 'helm', 'belt', 'shield', 'amulet', 'ring', 'boots', 'charm'], w: 10 },
    { id: 'fuerte', kind: 'prefix', name: 'Fuerte', stat: 'armor', range: [3, 9], slots: ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt', 'charm'], w: 10 },
    { id: 'radiante', kind: 'prefix', name: 'Radiante', stat: 'areaPct', range: [0.04, 0.1], slots: ['weapon', 'helm', 'amulet', 'ring', 'charm'], w: 7 },
    { id: 'sagaz', kind: 'prefix', name: 'Sagaz', stat: 'expPct', range: [0.04, 0.1], slots: ['helm', 'amulet', 'ring', 'charm'], w: 6 },
    { id: 'noble', kind: 'prefix', name: 'Noble', stat: 'magicFind', range: [0.06, 0.15], slots: ['helm', 'amulet', 'ring', 'gloves', 'boots', 'belt', 'charm'], w: 6 },
    { id: 'audaz', kind: 'prefix', name: 'Audaz', stat: 'dodge', range: [0.015, 0.04], slots: ['boots', 'armor', 'gloves', 'ring', 'belt', 'charm'], w: 6 },
    { id: 'implacable', kind: 'prefix', name: 'Implacable', stat: 'dmgReduction', range: [0.02, 0.05], slots: ['armor', 'shield', 'helm', 'charm'], w: 5 },
    { id: 'voraz', kind: 'prefix', name: 'Voraz', stat: 'lifesteal', range: [0.01, 0.025], slots: ['weapon', 'ring', 'amulet', 'gloves'], w: 4 },
    // suffixes
    { id: 'oso', kind: 'suffix', name: 'del Oso', stat: 'str', range: [2, 6], slots: ALL, w: 8 },
    { id: 'gacela', kind: 'suffix', name: 'de la Gacela', stat: 'dex', range: [2, 6], slots: ALL, w: 8 },
    { id: 'titan', kind: 'suffix', name: 'del Titán', stat: 'vit', range: [2, 6], slots: ALL, w: 8 },
    { id: 'erudito', kind: 'suffix', name: 'del Erudito', stat: 'ene', range: [2, 6], slots: ALL, w: 8 },
    { id: 'regen', kind: 'suffix', name: 'de la Regeneración', stat: 'regen', range: [0.1, 0.4], slots: ['armor', 'belt', 'amulet', 'ring', 'helm', 'charm'], w: 7 },
    { id: 'fortuna', kind: 'suffix', name: 'de la Fortuna', stat: 'goldFind', range: [0.08, 0.2], slots: ['ring', 'amulet', 'gloves', 'boots', 'belt', 'charm'], w: 6 },
    { id: 'iman', kind: 'suffix', name: 'del Imán', stat: 'magnetPct', range: [0.1, 0.25], slots: ['boots', 'gloves', 'belt', 'amulet', 'ring', 'charm'], w: 6 },
    { id: 'furia', kind: 'suffix', name: 'de la Furia', stat: 'critDamage', range: [0.1, 0.3], slots: ['weapon', 'gloves', 'amulet', 'ring', 'charm'], w: 6 },
    { id: 'alquimista', kind: 'suffix', name: 'del Alquimista', stat: 'potionPct', range: [0.1, 0.3], slots: ['belt', 'gloves', 'amulet', 'ring', 'charm'], w: 4 }
];

// Rare name parts ("Garra Sombría"-style)
export const RARE_NAMES_A = ['Presa', 'Garra', 'Aullido', 'Sombra', 'Ruina', 'Cuervo', 'Calavera', 'Espina', 'Grito', 'Ascua', 'Colmillo'];
export const RARE_NAMES_B = ['de Sangre', 'del Ocaso', 'del Abismo', 'de Ceniza', 'del Vacío', 'de Hierro', 'de Escarcha', 'de Fuego', 'de Tormenta'];

// ---------------------------------------------------------------------------
// Uniques. Mod values are [min, max] rolled at drop time.
// ---------------------------------------------------------------------------
export const UNIQUES = [
    { id: 'soj', name: 'Piedra de Jordan', slot: 'ring', base: 'Anillo', req: 18, mods: { areaPct: [0.1, 0.16], cooldownPct: [0.04, 0.08], maxHp: [20, 35], magicFind: [0.1, 0.2] } },
    { id: 'bk_ring', name: 'Banda Nupcial de Bul-Kathos', slot: 'ring', base: 'Anillo', req: 14, mods: { lifesteal: [0.02, 0.035], maxHp: [20, 40] } },
    { id: 'raven_frost', name: 'Escarcha del Cuervo', slot: 'ring', base: 'Anillo', req: 10, mods: { dex: [10, 20], dodge: [0.03, 0.05], critChance: [0.02, 0.04] } },
    { id: 'nagelring', name: 'Nagelring', slot: 'ring', base: 'Anillo', req: 5, mods: { magicFind: [0.15, 0.3], damagePct: [0.04, 0.08] } },
    { id: 'maras', name: 'Caleidoscopio de Mara', slot: 'amulet', base: 'Amuleto', req: 20, mods: { str: [3, 5], dex: [3, 5], vit: [3, 5], ene: [3, 5], dmgReduction: [0.03, 0.05] } },
    { id: 'highlords', name: 'Ira del Gran Señor', slot: 'amulet', base: 'Amuleto', req: 16, mods: { critChance: [0.06, 0.1], dex: [10, 20], lifesteal: [0.01, 0.02] } },
    { id: 'shako', name: 'Cresta del Arlequín', slot: 'helm', base: 'Gran Yelmo', req: 20, mods: { armor: [15, 20], str: [1, 3], dex: [1, 3], vit: [1, 3], ene: [1, 3], dmgReduction: [0.08, 0.1], magicFind: [0.3, 0.5] } },
    { id: 'windforce', name: 'Fuerza del Viento', slot: 'weapon', base: 'Arco Hidra', req: 24, mods: { damagePct: [0.28, 0.4], cooldownPct: [0.06, 0.1], critDamage: [0.15, 0.3] } },
    { id: 'vipermagi', name: 'Piel de la Vipermagi', slot: 'armor', base: 'Armadura Serpiente', req: 18, mods: { armor: [18, 26], cooldownPct: [0.05, 0.08], dmgReduction: [0.05, 0.08], ene: [5, 10] } },
    { id: 'stormshield', name: 'Escudo de la Tormenta', slot: 'shield', base: 'Égida', req: 26, mods: { armor: [20, 30], dmgReduction: [0.1, 0.14], speedPct: [0.05, 0.08], str: [10, 16] } },
    { id: 'chance_guards', name: 'Guardas de la Suerte', slot: 'gloves', base: 'Guanteletes', req: 12, mods: { magicFind: [0.3, 0.45], goldFind: [0.4, 0.6], armor: [4, 8] } },
    { id: 'war_travelers', name: 'Viajero de Guerra', slot: 'boots', base: 'Botas de Mitril', req: 20, mods: { speedPct: [0.1, 0.15], damagePct: [0.08, 0.14], magicFind: [0.2, 0.3], armor: [8, 12] } },
    { id: 'goldwrap', name: 'Faja Dorada', slot: 'belt', base: 'Cinturón de Mitril', req: 16, mods: { goldFind: [0.3, 0.5], maxHp: [25, 40], magnetPct: [0.15, 0.3], armor: [5, 9] } }
];

// ---------------------------------------------------------------------------
// Set: Tal Rasha's Wrappings. Bonuses are cumulative by pieces worn.
// ---------------------------------------------------------------------------
export const SETS = {
    tal_rasha: {
        id: 'tal_rasha',
        name: 'Ropajes de Tal Rasha',
        pieces: [
            { id: 'tr_amulet', name: 'Adjudicación de Tal Rasha', slot: 'amulet', base: 'Amuleto', req: 20, mods: { cooldownPct: [0.06, 0.1], areaPct: [0.08, 0.12], maxHp: [15, 25] } },
            { id: 'tr_helm', name: 'Cresta Horádrica de Tal Rasha', slot: 'helm', base: 'Yelmo', req: 20, mods: { armor: [10, 16], maxHp: [25, 40], ene: [8, 12] } },
            { id: 'tr_armor', name: 'Guardia de Tal Rasha', slot: 'armor', base: 'Cota de Mallas', req: 20, mods: { armor: [20, 30], dmgReduction: [0.06, 0.09] } },
            { id: 'tr_belt', name: 'Tela Fina de Tal Rasha', slot: 'belt', base: 'Faja', req: 20, mods: { regen: [0.4, 0.7], vit: [6, 10] } },
            { id: 'tr_weapon', name: 'Ojo Sin Párpado de Tal Rasha', slot: 'weapon', base: 'Bastón Arconte', req: 20, mods: { damagePct: [0.16, 0.22], areaPct: [0.1, 0.15] } }
        ],
        bonuses: {
            2: { cooldownPct: 0.05 },
            3: { damagePct: 0.12, dmgReduction: 0.04 },
            4: { areaPct: 0.15, maxHpPct: 0.1 },
            5: { damagePct: 0.25, cooldownPct: 0.1, dodge: 0.05 }
        }
    }
};

// ---------------------------------------------------------------------------
// Runes (index = tier). [name, weapon effect, armor/helm/shield effect]
// ---------------------------------------------------------------------------
const RUNE_TABLE = [
    ['El', ['critChance', 0.01], ['armor', 2]],
    ['Eld', ['damagePct', 0.02], ['armor', 3]],
    ['Tir', ['regen', 0.05], ['regen', 0.08]],
    ['Nef', ['critDamage', 0.04], ['dodge', 0.01]],
    ['Eth', ['lifesteal', 0.005], ['regen', 0.1]],
    ['Ith', ['damagePct', 0.04], ['dmgReduction', 0.01]],
    ['Tal', ['areaPct', 0.03], ['maxHp', 8]],
    ['Ral', ['damagePct', 0.03], ['maxHp', 6]],
    ['Ort', ['critChance', 0.015], ['expPct', 0.02]],
    ['Thul', ['cooldownPct', 0.015], ['armor', 5]],
    ['Amn', ['lifesteal', 0.008], ['maxHpPct', 0.02]],
    ['Sol', ['damagePct', 0.05], ['dmgReduction', 0.015]],
    ['Shael', ['cooldownPct', 0.02], ['speedPct', 0.02]],
    ['Dol', ['critChance', 0.02], ['dodge', 0.015]],
    ['Hel', ['cooldownPct', 0.025], ['armor', 7]],
    ['Io', ['vit', 3], ['vit', 4]],
    ['Lum', ['ene', 3], ['ene', 4]],
    ['Ko', ['dex', 3], ['dex', 4]],
    ['Fal', ['str', 3], ['str', 4]],
    ['Lem', ['goldFind', 0.1], ['goldFind', 0.15]],
    ['Pul', ['damagePct', 0.07], ['armor', 9]],
    ['Um', ['critDamage', 0.08], ['maxHp', 16]],
    ['Mal', ['lifesteal', 0.012], ['dmgReduction', 0.02]],
    ['Ist', ['magicFind', 0.15], ['magicFind', 0.2]],
    ['Gul', ['critChance', 0.03], ['armor', 12]],
    ['Vex', ['lifesteal', 0.015], ['maxHpPct', 0.04]],
    ['Ohm', ['damagePct', 0.1], ['dmgReduction', 0.025]],
    ['Lo', ['critDamage', 0.15], ['speedPct', 0.03]],
    ['Sur', ['areaPct', 0.08], ['maxHp', 30]],
    ['Ber', ['damagePct', 0.12], ['dmgReduction', 0.04]],
    ['Jah', ['cooldownPct', 0.05], ['maxHpPct', 0.08]],
    ['Cham', ['areaPct', 0.12], ['dodge', 0.03]],
    ['Zod', ['damagePct', 0.15], ['dmgReduction', 0.05]]
];
export const RUNES = RUNE_TABLE.map(([name, w, a], i) => ({
    idx: i,
    name,
    req: 1 + Math.floor(i * 0.9),
    weapon: { [w[0]]: w[1] },
    armor: { [a[0]]: a[1] }
}));
export const RUNE_BY_NAME = Object.fromEntries(RUNES.map((r) => [r.name, r]));

// ---------------------------------------------------------------------------
// Runewords: exact rune order in an item with exactly that many sockets.
// ---------------------------------------------------------------------------
export const RUNEWORDS = [
    { id: 'steel', name: 'Acero', runes: ['Tir', 'El'], slots: ['weapon'], mods: { damagePct: 0.2, critChance: 0.04, cooldownPct: 0.04 } },
    { id: 'stealth', name: 'Sigilo', runes: ['Tal', 'Eth'], slots: ['armor'], mods: { speedPct: 0.06, regen: 0.3, dodge: 0.03 } },
    { id: 'lore', name: 'Saber', runes: ['Ort', 'Sol'], slots: ['helm'], mods: { ene: 10, expPct: 0.1, dmgReduction: 0.02 } },
    { id: 'ancients_pledge', name: 'Promesa Ancestral', runes: ['Ral', 'Ort', 'Tal'], slots: ['shield'], mods: { armor: 25, dmgReduction: 0.06, maxHp: 30 } },
    { id: 'spirit', name: 'Espíritu', runes: ['Tal', 'Thul', 'Ort', 'Amn'], slots: ['weapon', 'shield'], mods: { cooldownPct: 0.08, maxHp: 40, regen: 0.5, vit: 10, ene: 10 } },
    { id: 'insight', name: 'Perspicacia', runes: ['Ral', 'Tir', 'Tal', 'Sol'], slots: ['weapon'], mods: { regen: 1.0, areaPct: 0.12, critChance: 0.04 } },
    { id: 'fortitude', name: 'Fortaleza', runes: ['El', 'Sol', 'Dol', 'Lo'], slots: ['armor'], mods: { damagePct: 0.15, maxHpPct: 0.12, armor: 30, dmgReduction: 0.06 } },
    { id: 'infinity', name: 'Infinito', runes: ['Ber', 'Mal', 'Ber', 'Ist'], slots: ['weapon'], mods: { damagePct: 0.35, critDamage: 0.3, cooldownPct: 0.1, lifesteal: 0.02 } },
    { id: 'enigma', name: 'Enigma', runes: ['Jah', 'Ith', 'Ber'], slots: ['armor'], mods: { speedPct: 0.12, dmgReduction: 0.08, maxHpPct: 0.1, damagePct: 0.1, str: 15 } }
];

// ---------------------------------------------------------------------------
// Potions
// ---------------------------------------------------------------------------
export const POTIONS = {
    // Valores de D2 (vida x LIFE_SCALE al beber). Entran poco a poco (D2.POTION_DURATION).
    hp1: { id: 'hp1', name: 'Poción de Vida Menor', icon: '🧪', color: '#ff5d5d', tier: 1, heal: 30, price: 25 },
    hp2: { id: 'hp2', name: 'Poción de Vida Ligera', icon: '🧪', color: '#ff5d5d', tier: 2, heal: 90, price: 50 },
    hp3: { id: 'hp3', name: 'Poción de Vida', icon: '🧪', color: '#ff4040', tier: 3, heal: 150, price: 90 },
    hp4: { id: 'hp4', name: 'Poción de Vida Mayor', icon: '🧪', color: '#ff2a2a', tier: 4, heal: 270, price: 150 },
    hp5: { id: 'hp5', name: 'Poción de Vida Suprema', icon: '🧪', color: '#ff1010', tier: 5, heal: 320, price: 240 },
    mp1: { id: 'mp1', name: 'Poción de Maná Menor', icon: '🧴', color: '#5d7bff', tier: 1, mana: 20, price: 20 },
    mp2: { id: 'mp2', name: 'Poción de Maná Ligera', icon: '🧴', color: '#5d7bff', tier: 2, mana: 40, price: 40 },
    mp3: { id: 'mp3', name: 'Poción de Maná', icon: '🧴', color: '#4060ff', tier: 3, mana: 80, price: 80 },
    mp4: { id: 'mp4', name: 'Poción de Maná Mayor', icon: '🧴', color: '#2a4aff', tier: 4, mana: 150, price: 130 },
    mp5: { id: 'mp5', name: 'Poción de Maná Suprema', icon: '🧴', color: '#1030ff', tier: 5, mana: 250, price: 200 },
    rv1: { id: 'rv1', name: 'Poción Rejuvenecedora', icon: '⚗️', color: '#c77dff', tier: 3, healPct: 0.35, manaPct: 0.35, price: 160 },
    rv2: { id: 'rv2', name: 'Rejuvenecedora Completa', icon: '⚗️', color: '#e0a8ff', tier: 5, healPct: 1, manaPct: 1, price: 380 },
    // D2: Antídoto (cura veneno, +50 % res. veneno 30 s) y Poción de deshielo (cura el frío, +50 % res. frío 30 s)
    an1: { id: 'an1', name: 'Poción Antídoto', icon: '🟢', color: '#7dff6a', tier: 1, cure: 'pois', buff: { res_pois: 0.5 }, buffT: 30, price: 50 },
    th1: { id: 'th1', name: 'Poción de Deshielo', icon: '🔵', color: '#8fd0ff', tier: 1, cure: 'cold', buff: { res_cold: 0.5 }, buffT: 30, price: 50 }
};

// Words shown to the player ------------------------------------------------
export const TXT = {
    tabs: { stats: 'Atributos (C)', skills: 'Habilidades (T)', inv: 'Inventario (I)', shop: 'Mercader' },
    close: 'Cerrar',
    level: 'Nivel',
    points: 'Puntos',
    statPoints: 'Puntos de atributo',
    skillPoints: 'Puntos de habilidad',
    gold: 'Oro',
    bagFull: 'Mochila llena',
    equip: 'Equipar',
    unequip: 'Quitar',
    drop: 'Tirar',
    toStash: 'Al alijo',
    toBag: 'A la mochila',
    socketRune: 'Engastar runa',
    cancel: 'Cancelar',
    sell: 'Vender',
    reqLevel: 'Nivel requerido',
    sockets: 'Ranuras',
    empty: 'Vacío',
    equipped: 'Equipado'
};
