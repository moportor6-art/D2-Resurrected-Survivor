/**
 * @module data
 * @description Pure-data catalogue: weapons, passives, enemies, bosses, wave
 * director timeline, achievement definitions and unlock map. Behaviour lives
 * elsewhere (`weapons.js`, `entities.js`, `achievements.js`); this module is
 * intentionally side-effect free so it can be diffed during balancing.
 *
 * Dependencies: none.
 *
 * Exports:
 *   - {Record<string, WeaponDef>} WEAPONS
 *   - {Record<string, PassiveDef>} PASSIVES
 *   - {Record<string, EnemyDef>} ENEMIES
 *   - {Record<string, BossDef>} BOSSES
 *   - {WaveDef[]} WAVES
 *   - {AchievementDef[]} ACHIEVEMENTS
 *   - {Record<string, UnlockDef>} UNLOCKS
 */

// ---------------------------------------------------------------------------
// Weapons
// Level scaling is uniform: damage +20% per level, cooldown ×0.92, range +10%.
// Level 5 triggers a weapon's "evolution" flag (see weapons.js).
// ---------------------------------------------------------------------------
import { D2_WEAPONS } from './d2combat.js';

export const WEAPONS = {
    ...D2_WEAPONS,
    WHIP: {
        id: 'whip',
        phys: true,
        name: 'Golpe Doble',
        icon: '⚔️',
        description: 'Golpea a ambos lados del héroe. Evoluciona: Torbellino.',
        baseDamage: 20,
        baseCooldown: 1.5,
        baseRange: 90,
        projectileCount: 1,
        piercing: false,
        type: 'melee',
        evolveLevel: 5,
        evolveName: 'Torbellino'
    },
    MAGIC_WAND: {
        id: 'magic_wand',
        name: 'Proyectil Mágico',
        icon: '🔮',
        description: 'Proyectil que persigue al enemigo más cercano. Evoluciona: triple salva.',
        baseDamage: 15,
        baseCooldown: 1.2,
        baseRange: 320,
        projectileCount: 1,
        piercing: false,
        type: 'projectile',
        speed: 420,
        homing: true,
        evolveLevel: 5,
        evolveName: 'Lluvia Arcana'
    },
    KNIFE: {
        id: 'knife',
        phys: true,
        name: 'Jabalina',
        icon: '🗡️',
        description: 'Jabalina perforante lanzada al frente. Evoluciona: abanico de 5.',
        baseDamage: 12,
        baseCooldown: 0.4,
        baseRange: 420,
        projectileCount: 1,
        piercing: true,
        type: 'projectile',
        speed: 620,
        evolveLevel: 5,
        evolveName: 'Furia Relámpago',
        // iter-14 evolution micro-tweak: the fan also gets a flat +10% crit
        // chance on top of the player's current critChance roll. Picked up
        // by Weapon._rollCrit when the weapon `isEvolved()`.
        evolveBonusCrit: 0.1
    },
    ORBIT: {
        id: 'orbit',
        name: 'Martillos Benditos',
        icon: '💫',
        description: 'Martillos sagrados giran alrededor del héroe. Evoluciona: doble anillo.',
        baseDamage: 16,
        baseCooldown: 0.4, // used as "tick" for damage re-hit window
        baseRange: 120, // orbit radius
        projectileCount: 2,
        piercing: true,
        type: 'orbit',
        evolveLevel: 5,
        evolveName: 'Doble Bendición',
        // iter-14: evolved Twin Halo also boosts shard damage by +10%.
        evolveDamageMult: 1.1
    },
    LIGHTNING: {
        id: 'lightning',
        name: 'Rayo',
        icon: '⚡',
        description: 'Fulmina a un enemigo al azar. Nv3+: en cadena. Evoluciona: tormenta.',
        baseDamage: 35,
        baseCooldown: 3.0,
        baseRange: 420,
        piercing: true,
        type: 'instant',
        chain: true,
        chainCount: 3,
        evolveLevel: 5,
        evolveName: 'Tormenta Eléctrica',
        // iter-14: evolved Thunder Call rolls a +15% crit on the strikes.
        evolveBonusCrit: 0.15
    },
    MINE: {
        id: 'mine',
        name: 'Trampa de Fuego',
        icon: '💣',
        description: 'Coloca una trampa que estalla. Evoluciona: doble carga.',
        baseDamage: 45,
        baseCooldown: 2.2,
        baseRange: 100, // explosion radius
        projectileCount: 1,
        piercing: true,
        type: 'mine',
        fuse: 1.2,
        evolveLevel: 5,
        evolveName: 'Estela de Fuego'
    },
    GARLIC: {
        id: 'garlic',
        name: 'Aura de Espinas',
        icon: '🧄',
        description: 'Aura que daña a los enemigos cercanos.',
        baseDamage: 5,
        baseCooldown: 0.2,
        baseRange: 110,
        piercing: true,
        type: 'aura',
        continuous: true
    },
    // --- v2.4 additions ---------------------------------------------------
    FROST_NOVA: {
        id: 'frost_nova',
        name: 'Nova de Escarcha',
        icon: '❄️',
        description: 'Anillo de hielo que ralentiza a los enemigos. Evoluciona: doble anillo.',
        baseDamage: 28,
        baseCooldown: 3.2,
        baseRange: 200, // blast radius
        projectileCount: 1,
        piercing: true,
        type: 'nova',
        slowPct: 0.5,
        slowDuration: 1.2,
        evolveLevel: 5,
        evolveName: 'Ventisca'
    },
    SOUL_DRAIN: {
        id: 'soul_drain',
        name: 'Lanza de Hueso',
        icon: '🩸',
        description: 'Drena la vida del enemigo más cercano y te cura. Evoluciona: doble drenaje.',
        baseDamage: 8,
        baseCooldown: 0.25, // tick rate
        baseRange: 260,
        projectileCount: 1,
        piercing: true,
        type: 'drain',
        lifestealPct: 0.25,
        evolveLevel: 5,
        evolveName: 'Toque Vampírico'
    },
    BOOMERANG: {
        id: 'boomerang',
        phys: true,
        name: 'Hacha Arrojadiza',
        icon: '🪃',
        description: 'Sale disparada y vuelve al héroe. Evoluciona: doble arco.',
        baseDamage: 18,
        baseCooldown: 1.1,
        baseRange: 340,
        projectileCount: 1,
        piercing: true,
        type: 'projectile',
        speed: 380,
        boomerang: true,
        evolveLevel: 5,
        evolveName: 'Doble Hacha',
        // iter-14: Twin Arc fires 5% faster than its base cooldown formula.
        evolveCooldownMult: 0.95
    },
    // --- iter-20: Konami Code unlock --------------------------------------
    // Hidden weapon awarded on the first time the player enters the Konami
    // Code on the main menu. Behaves like a fast piercing projectile (a nod
    // to retro shoot-'em-ups). Not part of the regular drop pool — only
    // available as a starter once UNLOCKS.konami_code is earned.
    RETRO_BLASTER: {
        id: 'retro_blaster',
        name: 'Rayo de Cubo Horádrico',
        icon: '👾',
        description: 'Rayo perforante concentrado. Evoluciona: triple rayo.',
        baseDamage: 14,
        baseCooldown: 0.5,
        baseRange: 480,
        projectileCount: 2,
        piercing: true,
        type: 'projectile',
        speed: 700,
        evolveLevel: 5,
        evolveName: 'Tormenta Horádrica'
    }
};

// ---------------------------------------------------------------------------
// Passives (stackable up to CONFIG.PASSIVE_MAX_STACK)
// ---------------------------------------------------------------------------
export const PASSIVES = {
    MAX_HP: {
        id: 'max_hp',
        name: 'Vitalidad',
        icon: '❤️',
        description: 'Vida máxima +20%',
        effect: { maxHpMult: 0.2 }
    },
    RECOVERY: {
        id: 'recovery',
        name: 'Regeneración',
        icon: '💚',
        description: 'Regenera +0,5 vida/s',
        effect: { hpRegen: 0.5 }
    },
    ARMOR: {
        id: 'armor',
        name: 'Armadura',
        icon: '🛡️',
        description: 'Daño recibido -1',
        effect: { armor: 1 }
    },
    MOVESPEED: {
        id: 'movespeed',
        name: 'Celeridad',
        icon: '👟',
        description: 'Velocidad +10%',
        effect: { speedMult: 0.1 }
    },
    MIGHT: {
        id: 'might',
        name: 'Poderío',
        icon: '💪',
        description: 'Daño +10%',
        effect: { damageMult: 0.1 }
    },
    AREA: {
        id: 'area',
        name: 'Alcance',
        icon: '📏',
        description: 'Alcance de habilidades +10%',
        effect: { areaMult: 0.1 }
    },
    COOLDOWN: {
        id: 'cooldown',
        name: 'Rapidez',
        icon: '⏱️',
        description: 'Velocidad de ataque +8%',
        effect: { cooldownMult: -0.08 }
    },
    MAGNET: {
        id: 'magnet',
        name: 'Telequinesis',
        icon: '🧲',
        description: 'Radio de recogida +25%',
        effect: { magnetMult: 0.25 }
    },
    GROWTH: {
        id: 'growth',
        name: 'Sabiduría',
        icon: '📈',
        description: 'Experiencia +10%',
        effect: { expMult: 0.1 }
    },
    LUCK: {
        id: 'luck',
        name: 'Fortuna',
        icon: '🍀',
        description: 'Crítico +5%',
        effect: { critChance: 0.05 }
    },
    // --- iter-14 passives -------------------------------------------------
    // The three new passives all hook into existing player stats so the level-
    // up roller pool grows without any new code path. `dodgeChance` is summed
    // (capped at 0.6 in entities.js) and consulted before damage is applied;
    // `magnetMult` is reused for Pickup Magnet+ which stacks multiplicatively
    // on the existing MAGNET passive; `damageReduction` is summed and clamped
    // to a soft 0.6 cap on the consumer side so the player can't go fully
    // immortal even with five stacks.
    DODGE: {
        id: 'dodge',
        name: 'Evasión',
        icon: '💨',
        description: 'Esquiva +5%',
        effect: { dodgeChance: 0.05 }
    },
    MAGNET_PLUS: {
        id: 'magnet_plus',
        name: 'Telequinesis+',
        icon: '🧲',
        description: 'Radio de recogida +35%',
        effect: { magnetMult: 0.35 }
    },
    DAMAGE_REDUCTION: {
        id: 'damage_reduction',
        name: 'Baluarte',
        icon: '🛡️',
        description: 'Daño recibido -8%',
        effect: { damageReduction: 0.08 }
    }
};

// ---------------------------------------------------------------------------
// Enemies
// Five distinct archetypes + legacy types kept for backwards compat.
// New archetype flags (all optional):
//   ranged:     fires projectiles at the player
//   splitter:   on death, spawns splitChildren × ENEMIES.splitInto
//   dasher:     charges forward in short bursts
//   shielded:   takes reduced damage until shield breaks
// ---------------------------------------------------------------------------
export const ENEMIES = {
    BAT: {
        id: 'bat',
        name: 'Rata Espinosa',
        archetype: 'chaser',
        hp: 15,
        speed: 110,
        damage: 10,
        exp: 10,
        color: '#8844ff',
        size: 12
    },
    ZOMBIE: {
        id: 'zombie',
        name: 'Zombi',
        archetype: 'chaser',
        hp: 30,
        speed: 70,
        damage: 15,
        exp: 15,
        color: '#44aa44',
        size: 18
    },
    SKELETON: {
        id: 'skeleton',
        name: 'Esqueleto',
        archetype: 'chaser',
        hp: 25,
        speed: 95,
        damage: 12,
        exp: 12,
        color: '#dddddd',
        size: 14
    },
    WOLF: {
        id: 'wolf',
        name: 'Caído Rabioso',
        archetype: 'dasher',
        dasher: true,
        dashSpeed: 320,
        dashInterval: 3.5,
        dashDuration: 0.6,
        hp: 40,
        speed: 150,
        damage: 20,
        exp: 20,
        color: '#aa6644',
        size: 16
    },
    GOLEM: {
        id: 'golem',
        name: 'Bestia Gargantúa',
        archetype: 'shielded',
        shielded: true,
        shieldHp: 60,
        damageReduction: 0.5,
        hp: 120,
        speed: 45,
        damage: 30,
        exp: 50,
        color: '#888888',
        size: 28
    },
    GHOST: {
        id: 'ghost',
        name: 'Espectro Pícaro',
        archetype: 'chaser',
        hp: 20,
        speed: 130,
        damage: 18,
        exp: 18,
        color: '#88ccff',
        size: 15,
        ghost: true
    },
    // --- New archetypes --------------------------------------------------
    MAGE: {
        id: 'mage',
        name: 'Chamán Caído',
        archetype: 'ranged',
        ranged: true,
        firingRange: 360,
        keepDistance: 260,
        projectileSpeed: 220,
        projectileDamage: 14,
        fireCooldown: 2.4,
        hp: 28,
        speed: 70,
        damage: 8,
        exp: 22,
        color: '#cc44cc',
        size: 14
    },
    SLIME: {
        id: 'slime',
        name: 'Cadáver Hinchado',
        archetype: 'splitter',
        splitter: true,
        splitCount: 2,
        hp: 55,
        speed: 65,
        damage: 14,
        exp: 24,
        color: '#33cc88',
        size: 20
    },
    SLIMELING: {
        id: 'slimeling',
        name: 'Diablillo',
        archetype: 'chaser',
        hp: 18,
        speed: 105,
        damage: 8,
        exp: 6,
        color: '#66ddaa',
        size: 10
    },
    // --- v2.4 additions: bomber (self-destructs) + illusionist (clone) ---
    BOMBER: {
        id: 'bomber',
        name: 'Caído Kamikaze',
        archetype: 'bomber',
        bomber: true,
        fuseRange: 80, // begins countdown when within this distance
        fuseTime: 1.4, // seconds before detonation
        blastRadius: 120,
        blastDamage: 40,
        hp: 35,
        speed: 120,
        damage: 10,
        exp: 28,
        color: '#ff6644',
        size: 14
    },
    ILLUSIONIST: {
        id: 'illusionist',
        name: 'Pícara Oscura',
        archetype: 'illusionist',
        illusionist: true,
        cloneCooldown: 5.5,
        cloneCount: 2,
        hp: 42,
        speed: 95,
        damage: 12,
        exp: 30,
        color: '#cc88ff',
        size: 15
    }
};

// Splitter produces this type (lookup by id to avoid circular assignment).
ENEMIES.SLIME.splitInto = 'slimeling';

// ---------------------------------------------------------------------------
// Bosses
// Mid-boss at 5:00, final boss at 10:00 (default). Each has a signature ability.
// ---------------------------------------------------------------------------
export const BOSSES = {
    REAPER: {
        id: 'reaper',
        name: 'Andariel',
        hp: 2500,
        speed: 80,
        damage: 40,
        exp: 500,
        color: '#220033',
        size: 48,
        boss: true,
        ability: 'summon',
        spawnAt: 300 // 5 minutes
    },
    VOID_LORD: {
        id: 'void_lord',
        name: 'Bestia del Abismo',
        hp: 6000,
        speed: 60,
        damage: 60,
        exp: 1200,
        color: '#550077',
        size: 64,
        boss: true,
        ability: 'charge',
        spawnAt: 600 // 10 minutes
    },
    // --- v2.4 mid/late bosses --------------------------------------------
    NECROMANCER: {
        id: 'necromancer',
        name: 'Bishibosh',
        hp: 4200,
        speed: 70,
        damage: 50,
        exp: 850,
        color: '#3a1a4a',
        size: 54,
        boss: true,
        ability: 'summon',
        spawnAt: 450 // 7:30
    },
    CHRONO_LICH: {
        id: 'chrono_lich',
        name: 'Andariel Enfurecida',
        hp: 10000,
        speed: 55,
        damage: 75,
        exp: 2000,
        color: '#0b2a4a',
        size: 72,
        boss: true,
        ability: 'charge',
        spawnAt: 720 // 12:00
    },
    // --- iter-14 tundra final boss ---------------------------------------
    // IceQueen is a frost-palette variant of the 10-minute boss. The tundra
    // stage swaps her in for VoidLord via `bossOverrides`; on other stages she
    // never auto-spawns. Listed here so the boss list, daily-mode replays and
    // achievement registry can reference her by id without a special case.
    ICE_QUEEN: {
        id: 'ice_queen',
        name: 'Reina de Hielo',
        hp: 6200,
        speed: 55,
        damage: 60,
        exp: 1300,
        color: '#88ccff',
        size: 66,
        boss: true,
        ability: 'charge',
        // Listed at 660 to keep the BOSSES timeline strictly ascending
        // (Reaper 300 < Necro 450 < VoidLord 600 < IceQueen 660 < ChronoLich
        // 720). Tundra's `bossOverrides` swaps her into VoidLord's 600 slot
        // at runtime; this raw value is never read on tundra (the override
        // path uses the source boss's spawnAt + offset).
        spawnAt: 660,
        iceQueen: true // visual flag, read by entities renderer for frost halo
    }
};

// ---------------------------------------------------------------------------
// Wave director: each entry is a window [from, to) (seconds) listing the pool
// of enemies that may spawn, plus a spawn-rate multiplier. The director falls
// back to the final entry once gameTime exceeds the last window.
// ---------------------------------------------------------------------------
export const WAVES = [
    { from: 0, to: 30, pool: ['bat', 'zombie'], spawnMult: 1.0, label: 'Despertar' },
    { from: 30, to: 60, pool: ['bat', 'zombie', 'skeleton'], spawnMult: 1.1, label: 'Oleada 2' },
    {
        from: 60,
        to: 90,
        pool: ['zombie', 'skeleton', 'mage'],
        spawnMult: 1.15,
        label: 'Chamanes'
    },
    {
        from: 90,
        to: 120,
        pool: ['skeleton', 'wolf', 'ghost', 'mage'],
        spawnMult: 1.2,
        label: 'Manada'
    },
    {
        from: 120,
        to: 180,
        pool: ['wolf', 'ghost', 'slime', 'mage', 'bomber'],
        spawnMult: 1.3,
        label: 'Cadáveres'
    },
    {
        from: 180,
        to: 240,
        pool: ['wolf', 'golem', 'ghost', 'slime', 'bomber'],
        spawnMult: 1.4,
        label: 'Vanguardia'
    },
    {
        from: 240,
        to: 300,
        pool: ['golem', 'ghost', 'slime', 'mage', 'illusionist'],
        spawnMult: 1.5,
        label: 'Asedio'
    },
    {
        from: 300,
        to: 420,
        pool: ['wolf', 'golem', 'ghost', 'slime', 'mage', 'bomber', 'illusionist'],
        spawnMult: 1.6,
        label: 'Tras Andariel'
    },
    {
        from: 420,
        to: 600,
        pool: ['golem', 'slime', 'mage', 'ghost', 'wolf', 'illusionist'],
        spawnMult: 1.75,
        label: 'Escalada'
    },
    {
        from: 600,
        to: Infinity,
        pool: ['golem', 'slime', 'mage', 'ghost', 'wolf', 'skeleton', 'bomber', 'illusionist'],
        spawnMult: 2.0,
        label: 'Infierno'
    }
];

// ---------------------------------------------------------------------------
// Achievements: condition evaluated at end-of-run + continuously in-game.
// `check(ctx)` returns true when unlocked. `ctx` = { game, run }
// ---------------------------------------------------------------------------
export const ACHIEVEMENTS = [
    {
        id: 'first_blood',
        name: 'Primera Sangre',
        icon: '🗡️',
        description: 'Derrota a tu primer enemigo.',
        check: (c) => c.game.kills >= 1
    },
    {
        id: 'slayer_100',
        name: 'Centurión',
        icon: '🎯',
        description: 'Derrota 100 enemigos en una partida.',
        check: (c) => c.game.kills >= 100
    },
    {
        id: 'slayer_1000',
        name: 'Rompelegiones',
        icon: '🏆',
        description: 'Derrota 1000 enemigos en una partida.',
        check: (c) => c.game.kills >= 1000
    },
    {
        id: 'boss_slayer',
        name: 'Andariel Caída',
        icon: '☠️',
        description: 'Derrota a Andariel.',
        check: (c) => !!c.run.bossesDefeated?.reaper
    },
    {
        id: 'void_breaker',
        name: 'Cazabestias',
        icon: '🌌',
        description: 'Derrota a la Bestia del Abismo.',
        check: (c) => !!c.run.bossesDefeated?.void_lord
    },
    {
        id: 'survive_5min',
        name: 'Cinco Minutos',
        icon: '⏱️',
        description: 'Sobrevive 5 minutos.',
        check: (c) => c.game.gameTime >= 300
    },
    {
        id: 'survive_10min',
        name: 'Diez Minutos',
        icon: '🔥',
        description: 'Sobrevive 10 minutos.',
        check: (c) => c.game.gameTime >= 600
    },
    {
        id: 'survive_15min',
        name: 'Cuarto de Hora',
        icon: '⌛',
        description: 'Sobrevive 15 minutos.',
        check: (c) => c.game.gameTime >= 900
    },
    {
        id: 'weapon_max',
        name: 'Maestría',
        icon: '🌟',
        description: 'Sube una habilidad al nivel máximo.',
        check: (c) => !!c.run.maxedWeapon
    },
    {
        id: 'untouchable',
        name: 'Intocable',
        icon: '🛡️',
        description: 'Evita el daño durante 60 segundos seguidos.',
        check: (c) => (c.run.longestUnhit || 0) >= 60
    },
    {
        id: 'xp_hoarder',
        name: 'Coleccionista',
        icon: '💎',
        description: 'Recoge 100 orbes de experiencia en una partida.',
        check: (c) => (c.run.orbsCollected || 0) >= 100
    },
    {
        id: 'level_20',
        name: 'Veterano',
        icon: '📈',
        description: 'Alcanza el nivel 20.',
        check: (c) => c.game.player?.level >= 20
    },
    // --- v2.4 additions ---------------------------------------------------
    {
        id: 'speed_demon',
        name: 'Demonio Veloz',
        icon: '💨',
        description: 'Derrota a la Bestia del Abismo en menos de 5 minutos reales.',
        check: (c) =>
            !!c.run.bossesDefeated?.void_lord && (c.run.realSecondsToVoidLord || Infinity) < 300
    },
    {
        id: 'no_hit_boss',
        name: 'Duelo Perfecto',
        icon: '🕊️',
        description: 'Derrota a un jefe sin recibir daño.',
        check: (c) => !!c.run.noHitBoss
    },
    {
        id: 'max_all',
        name: 'Todo al Máximo',
        icon: '👑',
        description: 'Sube todas tus habilidades al máximo en una partida.',
        check: (c) => (c.run.maxedWeaponCount || 0) >= 6
    },
    {
        id: 'early_evolve',
        name: 'Evolución Temprana',
        icon: '🔮',
        description: 'Evoluciona una habilidad antes del minuto 7.',
        check: (c) => !!c.run.evolvedBefore?.sevenMin
    },
    {
        id: 'triple_build',
        name: 'Triple Amenaza',
        icon: '🎲',
        description: 'Termina 3 partidas con combinaciones distintas.',
        check: (c) => (c.game.save?.totals?.uniqueBuilds || 0) >= 3
    },
    {
        id: 'zen_5min',
        name: 'Caminante Zen',
        icon: '🧘',
        description: 'Sobrevive 5 minutos sin elegir pasivas.',
        check: (c) => c.game.gameTime >= 300 && (c.run.passivesPicked || 0) === 0
    },
    // --- iter-20: hidden / easter-egg achievements ------------------------
    // These three are intentionally undocumented in the gallery's tooltip
    // copy until they're earned (the UI reveals them once unlocked). Their
    // `hidden: true` flag is read by ui.js to gate the description preview.
    {
        id: 'konami_code',
        name: 'Código Konami',
        icon: '🎮',
        description: 'Encontraste el truco legendario. Desbloquea el Rayo de Cubo Horádrico.',
        hidden: true,
        check: (c) => !!c.run.konamiCode
    },
    {
        id: 'speedrun_plus',
        name: 'Speedrunner Plus',
        icon: '⚡',
        description:
            'Cleared a major boss in under 5 minutes of real time. Unlocks a sprite trail.',
        hidden: true,
        // The tracker sets `run.fastBossClear` whenever any boss falls in
        // under 300 wall-clock seconds. Reaper on the Crypt stage (4:00
        // spawn) is the only viable path; on Forest it's intentionally
        // unreachable without pause-abuse, which the speedrun anchor
        // already filters out.
        check: (c) => !!c.run.fastBossClear
    },
    {
        id: 'pacifist_provoked',
        name: 'Pacifist Provoked',
        icon: '🕊️',
        description:
            'Survived 60 seconds with zero kills — let the world do the work. Unlocks a special boss title.',
        hidden: true,
        check: (c) => (c.run.pacifistTimer || 0) >= 60 && c.game.kills === 0
    },
    // ---- 1.0: Historia de D2 -----------------------------------------------------------------------------
    ...[
        ['d2_act1', 'La Doncella cae', '🩸', 'Historia: vence a Andariel y libera el Monasterio.', 'act1'],
        ['d2_act2', 'Las siete tumbas', '🏜️', 'Historia: vence a Duriel en la tumba de Tal Rasha.', 'act2'],
        ['d2_act3', 'El Guardián', '🌴', 'Historia: vence a Mefisto en la Prisión del Odio.', 'act3'],
        ['d2_act4', 'El fin del Terror', '🔥', 'Historia: vence a Diablo en el Santuario del Caos.', 'act4'],
        ['d2_act5', 'Señor de la Destrucción', '❄️', 'Historia: vence a Baal en la cámara de la Piedra del Mundo.', 'act5'],
        ['d2_council', 'El Gran Consejo', '⚖️', 'Historia: vence a Ismail, Geleb y Toorc en Travincal.', 'council'],
        ['d2_cow', 'No hay nivel de las vacas', '🐄', 'Historia: vence al Rey de las vacas.', 'cowKing'],
        ['d2_pindle', 'Pindleskin', '💀', 'Historia: vence a Pindleskin en el Templo de Nihlathak.', 'pindle'],
        ['d2_merc', 'Compañía', '🏹', 'Historia: contrata un mercenario.', 'merc'],
        ['d2_totem', 'Segunda oportunidad', '🗿', 'Historia: el tótem de inmortalidad te salva de la muerte.', 'totemUsed'],
        ['d2_waypoints', 'Viajero de Santuario', '🌀', 'Historia: activa todos los puntos de viaje de los cinco actos.', 'waypoints'],
        ['d2_quests', 'Héroe de Santuario', '👑', 'Historia: completa todas las misiones de los cinco actos.', 'quests']
    ].map(([id, name, icon, description, k]) => ({ id, name, icon, description, check: (c) => !!c.game.world?.ach?.(k) })),
    {
        id: 'd2_level30',
        name: 'Veterano',
        icon: '⭐',
        description: 'Alcanza el nivel 30.',
        check: (c) => (c.game.player?.level || 0) >= 30
    },
    {
        id: 'd2_level60',
        name: 'Campeón',
        icon: '🌟',
        description: 'Alcanza el nivel 60.',
        check: (c) => (c.game.player?.level || 0) >= 60
    },
    {
        id: 'd2_level90',
        name: 'Leyenda',
        icon: '✨',
        description: 'Alcanza el nivel 90.',
        check: (c) => (c.game.player?.level || 0) >= 90
    },
    {
        id: 'd2_runeword',
        name: 'Palabra rúnica',
        icon: '🔤',
        description: 'Lleva puesto un objeto con palabra rúnica.',
        check: (c) => Object.values(c.game.rpg?.equip || {}).some((it) => it?.runeword)
    },
    {
        id: 'd2_unique',
        name: 'Tesoro único',
        icon: '🟫',
        description: 'Lleva puesto un objeto único.',
        check: (c) => Object.values(c.game.rpg?.equip || {}).some((it) => it?.rarity === 'unique')
    },
    {
        id: 'd2_set',
        name: 'Conjunto completo',
        icon: '🟩',
        description: 'Lleva puestas todas las piezas de un conjunto.',
        check: (c) => !!c.game.rpg?.setComplete?.()
    }
];

// ---------------------------------------------------------------------------
// Unlocks: achievement id → weapon id granted as starter-weapon option.
// ---------------------------------------------------------------------------
export const UNLOCKS = {
    first_blood: { weapon: 'magic_wand' },
    slayer_100: { weapon: 'knife' },
    survive_5min: { weapon: 'orbit' },
    boss_slayer: { weapon: 'lightning' },
    survive_10min: { weapon: 'mine' },
    // v2.4 unlocks
    survive_15min: { weapon: 'boomerang' },
    void_breaker: { weapon: 'frost_nova' },
    speed_demon: { weapon: 'soul_drain' },
    // iter-20: easter-egg unlocks. Konami grants a starter weapon, the
    // other two unlock cosmetic flags consumed by the renderer / UI but
    // are still surfaced as standard UNLOCKS entries so the achievement
    // gallery can show their reward chip consistently.
    konami_code: { weapon: 'retro_blaster' },
    speedrun_plus: { cosmetic: 'sprite_trail' },
    pacifist_provoked: { cosmetic: 'boss_title_pacifist' }
};
