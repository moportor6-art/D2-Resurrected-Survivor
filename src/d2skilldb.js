/**
 * @module d2skilldb
 * @description Habilidades clave del árbol de D2 convertidas a survivor.
 * La clave es el nombre de skills.txt. Lo que no aparece aquí sigue en el
 * árbol como prerrequisito (sin efecto propio en esta versión).
 *
 * k (comportamiento):
 *   proj    proyectil(es) al enemigo más cercano (nova = 360°)
 *   rain    cae del cielo sobre los enemigos (meteoro, ventisca…)
 *   chain   relámpago instantáneo que salta entre enemigos
 *   zone    área que daña en el suelo (muro de fuego, nube venenosa)
 *   blast   onda alrededor del héroe (gritos, campo estático)
 *   strike  golpe cuerpo a cuerpo especial
 *   summon  invocación
 *   sentry  trampa/torreta colocada
 *   curse   maldición en área
 *   aura    aura del Paladín (una activa)
 *   passive pasiva (mods por nivel)
 *   blocked teletransporte/salto: no disponible en un survivor
 *
 * charge / finisher (0.8.2): golpes de carga de la Asesina (hasta 3 cargas) y remates que las liberan.
 * stream: { dur, every } (0.8.2): chorro continuo durante dur s, un proyectil cada every s.
 * hits: golpes (número o [base, por nivel]) con hitsCap.
 * arc: abanico total en grados (0.8.1): los proyectiles se reparten en ese cono, como en D2.
 * dmg: [base, por nivel]. el: fire|cold|ltng|pois|mag|phys.
 * Los proyectiles (mis/hit/zone/emit) usan nombres de missiles.txt.
 */

const P = (mods) => ({ k: 'passive', mods });

export const SKILL_DB = {
    // ------------------------------------------------------------ AMAZONA
    'Magic Arrow': { k: 'proj', mis: 'magicarrow', el: 'mag', dmg: [14, 3], mana: 0.5, cd: 0.75, speed: 720, sfx: 'bow' },
    'Fire Arrow': { k: 'proj', mis: 'firearrow', hit: 'firehit', el: 'fire', dmg: [16, 4], mana: 1, cd: 0.85, speed: 680, burn: 4, sfx: 'bow' },
    'Cold Arrow': { k: 'proj', mis: 'coldarrow', hit: 'iceexplode', el: 'cold', dmg: [14, 3], mana: 1, cd: 0.85, speed: 680, slow: 0.4, sfx: 'bow' },
    'Multiple Shot': { k: 'proj', mis: 'multipleshotarrow', el: 'phys', dmg: [8, 1.6], mana: 1.5, cd: 1.0, speed: 700, count: [2, 1], countCap: 24, arc: 60, sfx: 'bow' }, // 0.8.2: 2 +1/nivel en abanico, como D2
    'Exploding Arrow': { k: 'proj', mis: 'explodingarrow', hit: 'explodingarrowexp', el: 'fire', dmg: [18, 5], mana: 2, cd: 1.1, speed: 650, explode: 70, sfx: 'bow' },
    'Ice Arrow': { k: 'proj', mis: 'icearrow', hit: 'iceexplode', el: 'cold', dmg: [20, 5], mana: 2, cd: 1.1, speed: 680, freeze: 1.2, sfx: 'bow' },
    'Guided Arrow': { k: 'proj', mis: 'guidedarrow', el: 'phys', alwaysHit: true, dmg: [24, 6], mana: 2, cd: 0.9, speed: 620, homing: true, sfx: 'bow' },
    'Strafe': { k: 'proj', mis: 'multipleshotarrow', el: 'phys', dmg: [12, 3], mana: 2.5, cd: 1.3, speed: 760, count: [5, 1], countCap: 10, each: true, sfx: 'bow' },
    'Immolation Arrow': { k: 'proj', mis: 'immolationarrow', hit: 'explodingarrowexp', el: 'fire', dmg: [26, 7], mana: 3, cd: 1.4, speed: 650, explode: 80, zone: 'immolationfire', zoneDur: 3, sfx: 'bow' },
    'Freezing Arrow': { k: 'proj', mis: 'freezingarrow', hit: 'freezingarrowexp1', el: 'cold', dmg: [28, 7], mana: 3, cd: 1.4, speed: 650, explode: 90, freeze: 1.5, sfx: 'bow' },
    'Jab': { k: 'strike', el: 'phys', mult: [1.1, 0.1], hits: 3, cd: 0.7, mana: 0.5, range: 105, sfx: 'swing' },
    'Poison Javelin': { k: 'proj', mis: 'poisonjav', el: 'pois', dmg: [6, 2], mana: 1.5, cd: 1.0, speed: 600, pierce: true, poison: [10, 3], zone: 'poisonjavcloud', zoneDur: 2, sfx: 'swing' },
    'Lightning Bolt': { k: 'proj', mis: 'lightningjavelin', el: 'ltng', dmg: [22, 7], mana: 2, cd: 1.0, speed: 900, pierce: true, sfx: 'zap' },
    'Charged Strike': { k: 'strike', el: 'ltng', mult: [1.2, 0.1], cd: 0.9, mana: 2, range: 105, bolts: [3, 0.25], boltMis: 'chargedstrikebolt', sfx: 'zap' },
    'Plague Javelin': { k: 'proj', mis: 'plaguejavelin', el: 'pois', dmg: [10, 3], mana: 3, cd: 1.5, speed: 600, pierce: true, poison: [20, 6], zone: 'plaguejavcloud', zoneDur: 3, sfx: 'swing' },
    'Lightning Fury': { k: 'proj', mis: 'lightningfury', el: 'ltng', dmg: [30, 9], mana: 3, cd: 1.4, speed: 850, pierce: true, chainOnHit: [3, 1], chainCap: 22, sfx: 'zap' },
    'Valkyrie': { k: 'summon', tok: 'am', chars: true, tint: 'sepia(0.5) brightness(1.5)', max: [1, 0], hp: [180, 40], dmg: [16, 4], speed: 180, mana: 8, cd: 6 },
    'Inner Sight': P({ dmgPct: [0.05, 0.02] }),
    'Critical Strike': P({ critChance: [0.06, 0.015] }),
    'Dodge': P({ dodge: [0.05, 0.01] }),
    'Avoid': P({ dodge: [0.06, 0.012] }),
    'Evade': P({ dodge: [0.06, 0.012], speedPct: [0.02, 0.005] }),
    'Penetrate': P({ physPct: [0.08, 0.03] }),
    'Pierce': P({ pierceChance: [0.12, 0.04] }),
    'Slow Missiles': P({ dmgReduction: [0.04, 0.01] }),

    // ------------------------------------------------------------ HECHICERA
    'Fire Bolt': { k: 'proj', mis: 'firebolt', hit: 'firehit', el: 'fire', dmg: [16, 5], mana: 1, cd: 0.9, speed: 430, sfx: 'firebolt', essence: true },
    'Inferno': { k: 'proj', mis: 'infernoflame1', el: 'fire', dmg: [3.2, 1.4], mana: 2.5, cd: 1.2, speed: 380, stream: { dur: 0.9, every: 0.06 }, spread: 6, pierce: true, range: 200, sfx: 'firecast' },
    'Fire Ball': { k: 'proj', mis: 'fireball', hit: 'explodingarrowexp', el: 'fire', dmg: [26, 8], mana: 2.5, cd: 1.1, speed: 460, explode: 75, sfx: 'fireball' },
    'Fire Wall': { k: 'zone', zone: 'firewall', el: 'fire', dmg: [14, 4], mana: 4, cd: 3.5, zoneDur: 4, wall: 6, sfx: 'firecast' },
    'Meteor': { k: 'rain', mis: 'meteor', hit: 'explodingarrowexp', mark: 'meteorcenter', el: 'fire', dmg: [55, 16], mana: 5, cd: 3, radius: 95, delay: 0.9, zone: 'meteorfire', zoneDur: 3, sfx: 'fireball' },
    'Hydra': { k: 'sentry', tok: 'hx', shoot: 'Fire Bolt', dmg: [12, 4], mana: 6, cd: 7, life: 9, rate: 0.8, max: [1, 0.15] },
    'Warmth': P({ manaRegenPct: [0.3, 0.12] }),
    'Enchant': P({ firePct: [0.1, 0.03], physPct: [0.05, 0.02] }),
    'Fire Mastery': P({ firePct: [0.25, 0.07] }),
    'Charged Bolt': { k: 'proj', mis: 'chargedbolt', el: 'ltng', dmg: [6, 1.3], mana: 1.5, cd: 0.9, speed: 330, count: [3, 1], countCap: 24, arc: 90, wobble: true, sfx: 'zap' },
    'Static Field': { k: 'blast', el: 'ltng', pctHp: [0.25, 0], // 0.8.2: 25 % de la vida actual (D2); crece el radio
         radius: [170, 6], mana: 3, cd: 4, ring: '#9ad7ff', sfx: 'zap' },
    'Nova': { k: 'proj', mis: 'nova', el: 'ltng', dmg: [14, 5], mana: 3, cd: 1.6, speed: 520, count: [24, 0], spread: 15, nova: true, pierce: true, range: 240, sfx: 'zap' },
    'Lightning': { k: 'chain', el: 'ltng', dmg: [26, 8], mana: 2.5, cd: 1.0, jumps: [0, 0], line: true, range: 520, sfx: 'zap' },
    'Chain Lightning': { k: 'chain', el: 'ltng', dmg: [22, 7], mana: 3, cd: 1.2, jumps: [3, 0.25], range: 480, sfx: 'zap' },
    'Thunder Storm': { k: 'rain', el: 'ltng', dmg: [40, 12], mana: 5, cd: 2.2, radius: 40, delay: 0.1, bolt: true, sfx: 'zap' },
    'Energy Shield': P({ manaShield: [0.2, 0.03] }),
    'Lightning Mastery': P({ ltngPct: [0.25, 0.07] }),
    'Teleport': { k: 'blocked' },
    'Ice Bolt': { k: 'proj', mis: 'icebolt', hit: 'iceexplode', el: 'cold', dmg: [12, 4], mana: 1, cd: 0.8, speed: 520, slow: 0.4, sfx: 'icebolt' },
    'Frost Nova': { k: 'proj', mis: 'frostnova', el: 'cold', dmg: [10, 4], mana: 3, cd: 1.8, speed: 480, count: [20, 0], spread: 18, nova: true, pierce: true, range: 230, slow: 0.5, sfx: 'icebolt' },
    'Ice Blast': { k: 'proj', mis: 'iceblast', hit: 'freezingarrowexp1', el: 'cold', dmg: [24, 8], mana: 2.5, cd: 1.1, speed: 520, freeze: 1.0, sfx: 'icebolt' },
    'Glacial Spike': { k: 'proj', mis: 'glacialspike', hit: 'freezingarrowexp1', el: 'cold', dmg: [30, 9], mana: 3.5, cd: 1.4, speed: 480, explode: 80, freeze: 1.6, sfx: 'icebolt' },
    'Blizzard': { k: 'rain', mis: 'blizzard1', el: 'cold', dmg: [14, 5], mana: 5, cd: 3.2, radius: 120, shards: [14, 0.5], over: 2.5, slow: 0.5, sfx: 'icebolt' },
    'Frozen Orb': { k: 'proj', mis: 'frozenorb', el: 'cold', dmg: [10, 4], mana: 5, cd: 2.2, speed: 240, pierce: true, range: 420, emit: 'frozenorbbolt', emitRate: 0.06, slow: 0.5, sfx: 'icebolt' },
    'Cold Mastery': P({ coldPct: [0.25, 0.07] }),
    'Frozen Armor': P({ armor: [4, 1.5] }),
    'Shiver Armor': P({ armor: [6, 2] }),
    'Chilling Armor': P({ armor: [8, 2.5], dmgReduction: [0.02, 0.005] }),

    // ------------------------------------------------------------ NIGROMANTE
    'Teeth': { k: 'proj', mis: 'teeth', el: 'mag', dmg: [6, 1.5], mana: 1.5, cd: 1.0, speed: 520, count: [3, 1], countCap: 24, arc: 40, sfx: 'teeth', essence: true },
    'Bone Spear': { k: 'proj', mis: 'bonespear', hit: 'bonespearexplode', el: 'mag', dmg: [24, 8], mana: 2.5, cd: 1.1, speed: 700, pierce: true, sfx: 'teeth' },
    'Bone Spirit': { k: 'proj', mis: 'bonespirit', el: 'mag', dmg: [40, 12], mana: 4, cd: 1.6, speed: 420, homing: true, sfx: 'teeth' },
    'Poison Dagger': { k: 'strike', el: 'pois', mult: [1.0, 0.05], cd: 0.8, mana: 1, range: 95, poison: [12, 4], sfx: 'swing' },
    'Corpse Explosion': { k: 'blast', el: 'fire', corpses: [3, 0.25], pctMaxHp: [0.35, 0.03], radius: [80, 3], mana: 3, cd: 2.2, fx: 'corpseexplosion', sfx: 'explode' },
    'Poison Explosion': { k: 'blast', el: 'pois', corpses: [3, 0.25], radius: [90, 3], dmg: [8, 3], poison: [25, 8], mana: 3, cd: 1.8, fx: 'poisonexplosioncloud', sfx: 'explode' },
    'Poison Nova': { k: 'proj', mis: 'poisonnova', el: 'pois', dmg: [4, 1], mana: 5, cd: 2.4, speed: 420, count: [24, 0], spread: 15, nova: true, pierce: true, range: 260, poison: [30, 10], sfx: 'teeth' },
    'Bone Armor': P({ dmgReduction: [0.06, 0.012], armor: [5, 1.5] }),
    'Raise Skeleton': { k: 'summon', tok: 'sk', max: [2, 0.35], hp: [45, 12], dmg: [7, 2], speed: 165, mana: 3, cd: 2.2, corpse: true, essence: true },
    'Skeleton Mastery': P({ minionPct: [0.15, 0.06] }),
    'Clay Golem': { k: 'summon', golem: true, tok: 'g1', max: [1, 0], hp: [260, 60], dmg: [10, 3], speed: 130, mana: 10, cd: 8, scale: 1.1, slowHit: 0.4 },
    'Raise Skeletal Mage': { k: 'summon', tok: 'sk', max: [1, 0.3], hp: [35, 8], dmg: [9, 3], speed: 150, mana: 4, cd: 2.6, corpse: true, ranged: 'teeth', tint: 'hue-rotate(200deg) brightness(1.2)' },
    'BloodGolem': { k: 'summon', golem: true, tok: 'g2', max: [1, 0], hp: [320, 70], dmg: [14, 4], speed: 140, mana: 14, cd: 9, scale: 1.1, lifeLink: 0.3 },
    'IronGolem': { k: 'summon', golem: true, tok: 'g4', max: [1, 0], hp: [420, 90], dmg: [18, 5], speed: 130, mana: 18, cd: 10, scale: 1.1 },
    'FireGolem': { k: 'summon', golem: true, tok: 'g3', max: [1, 0], hp: [400, 80], dmg: [22, 7], speed: 140, mana: 20, cd: 10, scale: 1.15, burnAura: [10, 4] },
    'Golem Mastery': P({ minionPct: [0.2, 0.06] }),
    'Summon Resist': P({ minionPct: [0.1, 0.04] }),
    'Amplify Damage': { k: 'curse', mis: 'curseamplifydamage', amp: [0.25, 0.03], radius: [110, 5], dur: 6, mana: 3, cd: 4, tint: '#c03030' },
    'Weaken': { k: 'curse', mis: 'curseamplifydamage', weaken: [0.3, 0.02], radius: [120, 5], dur: 6, mana: 2, cd: 4, tint: '#808080' },
    'Iron Maiden': { k: 'curse', mis: 'curseamplifydamage', reflect: [1.0, 0.25], radius: [110, 5], dur: 6, mana: 3, cd: 4, tint: '#c08040' },
    'Life Tap': { k: 'curse', mis: 'curseamplifydamage', tap: [0.12, 0.02], radius: [110, 5], dur: 6, mana: 4, cd: 5, tint: '#ff3060' },
    'Decrepify': { k: 'curse', mis: 'curseamplifydamage', amp: [0.2, 0.02], slow: 0.5, radius: [120, 5], dur: 5, mana: 5, cd: 5, tint: '#40a040' },
    'Lower Resist': { k: 'curse', mis: 'curseamplifydamage', elemAmp: [0.3, 0.03], radius: [130, 5], dur: 6, mana: 5, cd: 5, tint: '#a040c0' },

    // ------------------------------------------------------------ PALADÍN
    'Sacrifice': { k: 'strike', el: 'phys', mult: [1.6, 0.12], cd: 0.9, range: 100, selfHit: 0.04, sfx: 'swing' },
    'Smite': { k: 'strike', el: 'phys', alwaysHit: true, mult: [1.3, 0.1], cd: 0.9, range: 95, stun: 0.8, knock: 30, sfx: 'swing' },
    'Holy Bolt': { k: 'proj', mis: 'holybolt', el: 'mag', dmg: [18, 6], mana: 1.5, cd: 0.9, speed: 520, pierce: true, sfx: 'holybolt' },
    'Zeal': { k: 'strike', el: 'phys', mult: [0.9, 0.06], hits: [2, 1], hitsCap: 5, cd: 0.9, range: 105, sfx: 'swing' },
    'Charge': { k: 'blocked' },
    'Vengeance': { k: 'strike', el: 'fire', mult: [1.3, 0.1], cd: 0.9, mana: 2, range: 105, elemBurst: ['firehit', 'iceexplode'], sfx: 'swing' },
    'Blessed Hammer': { k: 'proj', mis: 'blessedhammer', el: 'mag', dmg: [20, 7], mana: 2.5, cd: 0.9, speed: 260, spiral: true, pierce: true, range: 900, sfx: 'hammer' },
    'Holy Shield': P({ dmgReduction: [0.06, 0.01], armor: [6, 2], blockPct: [0.25, 0.015] }),
    'Fist of the Heavens': { k: 'chain', el: 'ltng', dmg: [45, 14], mana: 5, cd: 2.0, jumps: [0, 0], fromSky: true, bolts: [6, 0.3], boltMis: 'fistoftheheavensbolt', range: 480, sfx: 'zap' },
    'Might': { k: 'aura', over: 'mightback', front: 'mightfront', mods: { dmgPct: [0.25, 0.05] }, essence: true },
    'Holy Fire': { k: 'aura', over: 'auraholyfireback', front: 'auraholyfirefront', pulse: { el: 'fire', dmg: [8, 3], radius: [140, 6], every: 1, hitFx: 'auraholyfirehit' } },
    'Thorns': { k: 'aura', over: 'aurathornsback', front: 'aurathornsfront', mods: { thorns: [2, 0.5] } },
    'Blessed Aim': { k: 'aura', over: 'blessedaim_back', front: 'blessedaim_front', mods: { critChance: [0.08, 0.02] } },
    'Concentration': { k: 'aura', over: 'concentration_back', front: 'concentration_front', mods: { dmgPct: [0.35, 0.06] } },
    'Holy Freeze': { k: 'aura', over: 'holyfreeze', pulse: { el: 'cold', dmg: [6, 2], radius: [150, 6], every: 1, slow: 0.4, hitFx: 'iceexplode' } },
    'Holy Shock': { k: 'aura', over: 'holyshock_back', front: 'holyshock_front', pulse: { el: 'ltng', dmg: [10, 4], radius: [150, 6], every: 0.8, hitFx: 'holyshockhit' } },
    'Sanctuary': { k: 'aura', over: 'sanctuaryaura_back', front: 'sanctuaryaura_front', pulse: { el: 'mag', dmg: [10, 3], radius: [110, 4], every: 1, knock: 40 } },
    'Fanaticism': { k: 'aura', over: 'fanaticism_back', front: 'fanaticism_front', mods: { dmgPct: [0.3, 0.05], cooldownPct: [0.1, 0.012] } },
    'Conviction': { k: 'aura', over: 'conviction', mods: { elemTakenAll: [0.25, 0.03] } },
    'Prayer': { k: 'aura', over: 'auraprayerback', front: 'auraprayerfront', mods: { regen: [2, 0.8] } },
    'Resist Fire': { k: 'aura', over: 'auraresistfirefront', mods: { res_fire: [0.35, 0.04] } },
    'Resist Cold': { k: 'aura', over: 'auraresistcoldback', mods: { res_cold: [0.35, 0.04] } },
    'Resist Lightning': { k: 'aura', over: 'auraresistlightningback', mods: { res_ltng: [0.35, 0.04] } },
    'Defiance': { k: 'aura', over: 'auradefianceback', front: 'auradefiancefront', mods: { armor: [8, 3] } },
    'Cleansing': { k: 'aura', over: 'cleansing_back', front: 'cleansing_front', mods: { dmgReduction: [0.05, 0.01] } },
    'Vigor': { k: 'aura', over: 'auraprayerback', mods: { speedPct: [0.12, 0.02] }, tint: 'hue-rotate(40deg)' },
    'Meditation': { k: 'aura', over: 'meditation', mods: { manaRegenPct: [0.6, 0.15] } },
    'Redemption': { k: 'aura', over: 'redemption', redeem: [0.25, 0.03] },
    'Salvation': { k: 'aura', over: 'auraresistallback', front: 'auraresistallfront', mods: { resAll: [0.25, 0.03] } },

    // ------------------------------------------------------------ BÁRBARO
    'Bash': { k: 'strike', el: 'phys', mult: [1.5, 0.1], cd: 0.9, range: 100, knock: 60, sfx: 'swing_big' },
    'Leap': { k: 'blocked' },
    'Double Swing': { k: 'strike', el: 'phys', mult: [1.0, 0.08], hits: 2, cd: 0.6, range: 105, sfx: 'swing' },
    'Stun': { k: 'strike', el: 'phys', mult: [1.2, 0.08], cd: 1.0, range: 100, stun: 1.2, sfx: 'swing_big' },
    'Double Throw': { k: 'proj', mis: 'throwaxe', el: 'phys', dmg: [14, 4], cd: 0.7, speed: 640, count: [2, 0], spread: 14, sfx: 'swing' },
    'Leap Attack': { k: 'blocked' },
    'Concentrate': { k: 'strike', el: 'phys', mult: [1.6, 0.12], cd: 1.0, range: 105, sfx: 'swing_big' },
    'Frenzy': { k: 'strike', el: 'phys', mult: [1.1, 0.08], hits: 2, cd: 0.45, range: 105, sfx: 'swing' },
    'Whirlwind': { k: 'strike', el: 'phys', mult: [0.8, 0.06], hits: 6, spin: true, cd: 1.6, mana: 2, range: 125, sfx: 'swing_big' },
    'Berserk': { k: 'strike', el: 'mag', mult: [2.0, 0.15], cd: 1.1, mana: 1, range: 105, sfx: 'swing_big' },
    'Sword Mastery': P({ physPct: [0.15, 0.05], critChance: [0.02, 0.005] }),
    'Axe Mastery': P({ physPct: [0.18, 0.06], critChance: [0.02, 0.005] }),
    'Mace Mastery': P({ physPct: [0.16, 0.055] }),
    'Pole Arm Mastery': P({ physPct: [0.15, 0.05], critChance: [0.02, 0.005] }),
    'Throwing Mastery': P({ physPct: [0.12, 0.04], critChance: [0.02, 0.005] }),
    'Spear Mastery': P({ physPct: [0.12, 0.04], critChance: [0.02, 0.005] }),
    'Increased Stamina': P({ maxHpPct: [0.05, 0.02] }),
    'Iron Skin': P({ armor: [6, 2] }),
    'Increased Speed': P({ speedPct: [0.08, 0.015] }),
    'Natural Resistance': P({ resAll: [0.12, 0.02] }),
    'Howl': { k: 'blast', el: 'phys', radius: [160, 6], knock: 120, stun: 0.6, cd: 5, mana: 2, fx: 'warcry', sfx: 'howl' },
    'Find Potion': P({ potionDrop: [0.03, 0.01] }),
    'Shout': P({ armor: [8, 2.5] }),
    'Find Item': P({ magicFind: [0.1, 0.03] }),
    'Battle Cry': { k: 'blast', el: 'phys', radius: [180, 6], weaken: [0.25, 0.02], dur: 6, cd: 5, mana: 3, fx: 'warcry', sfx: 'warcry' },
    'Battle Orders': P({ maxHpPct: [0.1, 0.03], maxManaPct: [0.1, 0.03] }),
    'War Cry': { k: 'blast', el: 'phys', dmg: [30, 9], radius: [170, 6], stun: 1.0, cd: 3.5, mana: 4, fx: 'warcry', sfx: 'warcry' },
    'Battle Command': P({ dmgPct: [0.1, 0.03] }),

    // ------------------------------------------------------------ DRUIDA
    'Raven': { k: 'summon', tok: 'hk', max: [1, 1], maxCap: 5, hp: [30, 6], dmg: [6, 2], speed: 260, mana: 3, cd: 3, fly: true },
    'Oak Sage': P({ maxHpPct: [0.15, 0.04] }),
    'Summon Spirit Wolf': { k: 'summon', tok: 'wf', max: [1, 1], maxCap: 5, hp: [70, 18], dmg: [9, 3], speed: 230, mana: 5, cd: 5, tint: 'hue-rotate(160deg) brightness(1.3)', essence: true },
    'Heart of Wolverine': P({ dmgPct: [0.2, 0.05] }),
    'Summon Fenris': { k: 'summon', tok: 'wf', max: [1, 1], maxCap: 3, hp: [140, 30], dmg: [16, 5], speed: 220, mana: 8, cd: 7, scale: 1.25, tint: 'saturate(1.6) brightness(0.8)' },
    'Spirit of Barbs': P({ thorns: [3, 0.8] }),
    'Summon Grizzly': { k: 'summon', tok: 'b7', max: [1, 0], hp: [500, 100], dmg: [30, 8], speed: 160, mana: 18, cd: 10, scale: 1.1 },
    'Shape Shifting': P({ maxHpPct: [0.12, 0.03] }),
    'Firestorm': { k: 'proj', mis: 'firestormmaker', el: 'fire', dmg: [10, 4], mana: 2, cd: 1.2, speed: 380, count: [3, 0], spread: 10, pierce: true, range: 330, trail: 'firestorm', sfx: 'firecast' },
    'Molten Boulder': { k: 'proj', mis: 'moltenboulder', el: 'fire', dmg: [30, 9], mana: 4, cd: 1.8, speed: 260, pierce: true, knock: 50, range: 500, trail: 'firestorm', sfx: 'firecast' },
    'Arctic Blast': { k: 'proj', mis: 'arcticblast1', el: 'cold', dmg: [3.4, 1.5], mana: 3, cd: 1.2, speed: 420, stream: { dur: 0.9, every: 0.06 }, spread: 10, pierce: true, range: 210, slow: 0.5, sfx: 'icebolt' },
    // 0.8.1: Fisura como en D2: grietas en el suelo que escupen fuego (antes usaba el Volcán cayendo del cielo)
    'Eruption': { k: 'rain', mark: 'eruptioncrack', hit: 'eruptionsmoke', el: 'fire', dmg: [24, 8], mana: 5, cd: 2.6, radius: 50, shards: [6, 0.3], over: 1.5, delay: 0.25, sfx: 'firecast' },
    'Cyclone Armor': P({ elemReduction: [0.12, 0.02] }),
    'Twister': { k: 'proj', mis: 'twister', el: 'phys', dmg: [12, 4], mana: 3, cd: 1.1, speed: 360, count: [3, 0], spread: 12, pierce: true, stun: 0.4, sfx: 'windcast' },
    'Volcano': { k: 'zone', zone: 'volcano', el: 'fire', dmg: [30, 9], mana: 6, cd: 4, zoneDur: 5, every: 0.6, radius: 90, sfx: 'firecast' },
    'Tornado': { k: 'proj', mis: 'tornado', el: 'phys', dmg: [30, 9], mana: 4, cd: 1.2, speed: 320, pierce: true, range: 420, wobble: true, sfx: 'windcast' },
    'Armageddon': { k: 'rain', mis: 'armageddonrock', hit: 'explodingarrowexp', el: 'fire', dmg: [40, 12], mana: 8, cd: 3, radius: 70, shards: [5, 0.25], over: 3, aroundSelf: true, sfx: 'firecast' },
    'Hurricane': { k: 'blast', el: 'cold', dmg: [12, 4], radius: [190, 6], slow: 0.5, cd: 1.5, mana: 3, fx: 'hurricaneswoosh', sfx: 'windcast' },

    // ------------------------------------------------------------ ASESINA
    'Fire Trauma': { k: 'proj', mis: 'firetrap', el: 'fire', dmg: [14, 5], mana: 1.5, cd: 1.5, lob: true, explode: 75, hit: 'fireexplode', sfx: 'trap', essence: true },
    // Red de conmoción: púas lanzadas que forman una red de rayos en el suelo (como en D2)
    'Shock Field': { k: 'zone', air: 'shockfieldair', zone: 'shockfield', web: [3, 0.25], el: 'ltng', dmg: [10, 3.5], mana: 2.5, cd: 1.4, zoneDur: 2.2, range: 380, sfx: 'zap' },
    'Charged Bolt Sentry': { k: 'sentry', tok: 'lg', shoot: 'Charged Bolt', dmg: [6, 2], mana: 4, cd: 4, life: 10, rate: 1.2, max: [2, 0.15] },
    'Wake of Fire Sentry': { k: 'sentry', tok: 'lg', shoot: 'Inferno', dmg: [8, 3], mana: 5, cd: 5, life: 10, rate: 1.0, max: [2, 0.15] },
    'Blade Fury': { k: 'proj', mis: 'bladefragment1', el: 'phys', dmg: [5, 1.5], mana: 2, cd: 1.2, speed: 620, stream: { dur: 1.0, every: 0.12 }, spread: 4, pierce: true, sfx: 'swing' },
    'Lightning Sentry': { k: 'sentry', tok: 'lg', shoot: 'Lightning', dmg: [24, 8], mana: 7, cd: 6, life: 10, rate: 1.0, max: [2, 0.15] },
    'Inferno Sentry': { k: 'sentry', tok: 'lg', shoot: 'Inferno', dmg: [16, 5], mana: 8, cd: 6, life: 10, rate: 0.8, max: [2, 0.15] },
    'Death Sentry': { k: 'sentry', tok: 'lg', shoot: 'Lightning', dmg: [20, 6], mana: 9, cd: 7, life: 10, rate: 1.0, max: [2, 0.15], corpseBoom: true },
    'Blade Shield': P({ thorns: [4, 1.2] }),
    'Dragon Flight': { k: 'blocked' },
    'Claw Mastery': P({ physPct: [0.15, 0.05], critChance: [0.03, 0.006] }),
    'Psychic Hammer': { k: 'proj', mis: 'mindblast center', el: 'mag', dmg: [16, 5], mana: 2, cd: 1.0, speed: 520, knock: 40, sfx: 'hammer' },
    'Quickness': P({ speedPct: [0.12, 0.02], cooldownPct: [0.05, 0.01] }),
    'Weapon Block': P({ blockPct: [0.24, 0.012] }),
    'Cloak of Shadows': { k: 'blast', el: 'mag', radius: [200, 6], slow: 0.6, dur: 3, cd: 6, mana: 3, ring: '#303050', sfx: 'cloak' },
    'Fade': P({ resAll: [0.15, 0.02], dmgReduction: [0.03, 0.005] }),
    'Shadow Warrior': { k: 'summon', tok: 'ai', chars: true, max: [1, 0], hp: [200, 40], dmg: [16, 5], speed: 200, mana: 10, cd: 8, tint: 'brightness(0.35) saturate(0.2)' },
    'Mind Blast': { k: 'rain', mis: 'mindblast center', el: 'mag', dmg: [16, 5], mana: 3, cd: 2, radius: 70, delay: 0.2, stun: 0.6, sfx: 'hammer' },
    'Venom': P({ poisonOnHit: [6, 2] }),
    'Shadow Master': { k: 'summon', tok: 'ai', chars: true, max: [1, 0], hp: [320, 60], dmg: [24, 7], speed: 210, mana: 14, cd: 9, tint: 'brightness(0.5) hue-rotate(180deg)' },
    'Tiger Strike': { k: 'strike', charge: true, el: 'phys', mult: [1.5, 0.12], cd: 0.7, range: 95, sfx: 'swing' },
    'Dragon Talon': { k: 'strike', finisher: true, el: 'phys', mult: [1.2, 0.1], hits: 2, cd: 0.6, range: 95, sfx: 'swing' },
    'Fists of Fire': { k: 'strike', charge: true, el: 'fire', mult: [1.2, 0.1], cd: 0.6, mana: 1, range: 95, elemBurst: ['fistsoffireexplode'], burstDmg: [10, 4], sfx: 'swing' },
    'Dragon Claw': { k: 'strike', finisher: true, el: 'phys', mult: [1.0, 0.08], hits: 2, cd: 0.5, range: 95, sfx: 'swing' },
    'Cobra Strike': { k: 'strike', charge: true, el: 'phys', mult: [1.3, 0.1], cd: 0.7, range: 95, lifeSteal: 0.1, sfx: 'swing' },
    'Claws of Thunder': { k: 'strike', charge: true, el: 'ltng', mult: [1.2, 0.1], cd: 0.7, mana: 1.5, range: 95, bolts: [4, 0.25], boltMis: 'chargedbolt', sfx: 'zap' },
    'Dragon Tail': { k: 'strike', finisher: true, el: 'fire', mult: [1.6, 0.12], cd: 1.0, mana: 1.5, range: 95, elemBurst: ['explodingarrowexp'], burstDmg: [20, 6], burstRadius: 80, sfx: 'swing_big' },
    'Blades of Ice': { k: 'strike', charge: true, el: 'cold', mult: [1.2, 0.1], cd: 0.7, mana: 1.5, range: 95, elemBurst: ['bladesoficeexplode'], burstDmg: [14, 5], burstRadius: 70, slow: 0.5, sfx: 'swing' },
    // 0.5 · caminos de clase: habilidades que faltaban
    'Power Strike': { k: 'strike', el: 'ltng', mult: [1.3, 0.12], cd: 0.8, range: 105, elemBurst: ['chargedstrikebolt'], burstDmg: [14, 5], burstRadius: 60, sfx: 'zap' },
    'Lightning Strike': { k: 'strike', el: 'ltng', mult: [1.25, 0.1], cd: 1.0, range: 105, chainAfter: [3, 0.25], chainDmg: [16, 6], sfx: 'zap' },
    'Revive': { k: 'summon', revive: true, max: [1, 1], maxCap: 20, hp: [140, 30], dmg: [14, 4], speed: 170, cd: 4, corpse: true, ttl: 180 }, // 0.8.2: tantos como nivel, 180 s
    // 0.8.2: Hombre oso (sprite TG de D2): más vida y defensa, algo más lento; Destrozar acumula golpes y Onda de choque aturde
    'Wearbear': { k: 'passive', transform: 'TG', mods: { maxHpPct: [0.25, 0.03], armor: [10, 4], damagePct: [0.15, 0.03], speedPct: [-0.08, 0] } },
    'Maul': { k: 'strike', el: 'phys', mult: [1.3, 0.1], cd: 0.9, range: 110, knock: 40, stack: 3, sfx: 'swing_big' },
    'Shock Wave': { k: 'blast', el: 'phys', dmg: [20, 6], radius: [150, 5], stun: 1.0, cd: 3, mana: 3, fx: 'warcry', sfx: 'warcry' },
    'Wearwolf': { k: 'passive', transform: '40', mods: { maxHpPct: [0.15, 0.02], speedPct: [0.12, 0.01], cooldownPct: [0.1, 0.01], damagePct: [0.1, 0.02] } },
    'Fury': { k: 'strike', el: 'phys', mult: [0.85, 0.07], hits: 5, cd: 0.9, range: 100, sfx: 'swing' },
    'Feral Rage': { k: 'strike', el: 'phys', mult: [1.15, 0.09], hits: 2, cd: 0.6, range: 100, lifeSteal: 0.05, sfx: 'swing' },
    // 0.76: para que el Hombre lobo llene sus casillas (como en D2, solo en forma de bestia)
    'Fire Claws': { k: 'strike', el: 'fire', mult: [1.2, 0.1], cd: 0.9, range: 100, hit: 'firehit', sfx: 'swing' },
    'Hunger': { k: 'strike', el: 'phys', mult: [1.05, 0.07], cd: 0.8, range: 100, lifeSteal: 0.12, sfx: 'swing' },
    'Rabies': { k: 'strike', el: 'pois', mult: [1.0, 0.06], cd: 1.1, range: 100, poison: [24, 7], spreadPoison: 140, sfx: 'swing' },
    'Royal Strike': { k: 'strike', charge: true, el: 'fire', mult: [1.5, 0.12], cd: 1.0, mana: 2, range: 100, elemBurst: ['explodingarrowexp', 'freezingarrowexp1'], burstDmg: [26, 8], burstRadius: 90, sfx: 'swing_big' }
};

/** Habilidad inicial (esencia) por clase: van fijas y con 1 punto gratis. */
export const ESSENCE = {
    amazon: [],
    sorceress: ['Fire Bolt'],
    necromancer: ['Teeth', 'Raise Skeleton'],
    paladin: ['Might'],
    barbarian: [],
    druid: ['Summon Spirit Wolf'],
    assassin: ['Fire Trauma']
};

/** Build típica por clase para el auto-aprender (en orden de prioridad). */
export const AUTO_BUILD = {
    amazon: ['Magic Arrow', 'Critical Strike', 'Multiple Shot', 'Cold Arrow', 'Dodge', 'Guided Arrow', 'Penetrate', 'Ice Arrow', 'Strafe', 'Freezing Arrow', 'Pierce', 'Valkyrie', 'Fire Arrow', 'Exploding Arrow', 'Immolation Arrow'],
    sorceress: ['Fire Bolt', 'Warmth', 'Fire Ball', 'Charged Bolt', 'Frost Nova', 'Meteor', 'Fire Mastery', 'Nova', 'Chain Lightning', 'Frozen Orb', 'Fire Wall', 'Blizzard'],
    necromancer: ['Teeth', 'Raise Skeleton', 'Skeleton Mastery', 'Amplify Damage', 'Bone Spear', 'Clay Golem', 'Corpse Explosion', 'Raise Skeletal Mage', 'Bone Armor', 'Poison Nova', 'Bone Spirit', 'Decrepify'],
    paladin: ['Might', 'Smite', 'Holy Bolt', 'Zeal', 'Holy Fire', 'Blessed Hammer', 'Holy Shield', 'Concentration', 'Fist of the Heavens', 'Fanaticism', 'Holy Freeze', 'Holy Shock'],
    barbarian: ['Bash', 'Axe Mastery', 'Double Swing', 'Howl', 'Increased Stamina', 'War Cry', 'Frenzy', 'Iron Skin', 'Battle Orders', 'Whirlwind', 'Natural Resistance', 'Berserk', 'Increased Speed'],
    druid: ['Summon Spirit Wolf', 'Firestorm', 'Raven', 'Oak Sage', 'Molten Boulder', 'Heart of Wolverine', 'Summon Fenris', 'Arctic Blast', 'Twister', 'Tornado', 'Summon Grizzly', 'Volcano', 'Armageddon', 'Hurricane', 'Shape Shifting'],
    assassin: ['Fire Trauma', 'Tiger Strike', 'Claw Mastery', 'Charged Bolt Sentry', 'Fists of Fire', 'Quickness', 'Blade Fury', 'Lightning Sentry', 'Fade', 'Claws of Thunder', 'Shadow Warrior', 'Death Sentry', 'Royal Strike']
};

/** Espacios: activas y pasivas desbloqueadas por nivel de personaje. */
// 0.5: ataque básico (esencia) fijo + 5 activas; 6 pasivas.
export const ACTIVE_UNLOCKS = [2, 6, 12, 18, 24];
export const PASSIVE_UNLOCKS = [12, 18, 24, 30];
export function activeSlots(level) {
    return ACTIVE_UNLOCKS.filter((l) => level >= l).length;
}
export function passiveSlots(level) {
    return 2 + PASSIVE_UNLOCKS.filter((l) => level >= l).length;
}

export function isPassive(key) {
    return SKILL_DB[key]?.k === 'passive';
}
export function isAura(key) {
    return SKILL_DB[key]?.k === 'aura';
}
export function isActive(key) {
    const k = SKILL_DB[key]?.k;
    return !!k && k !== 'passive' && k !== 'aura' && k !== 'blocked';
}

/** Valor [base, porNivel] en un nivel dado. */
export function lv(v, level) {
    if (!Array.isArray(v)) return v;
    return v[0] + v[1] * (level - 1);
}
