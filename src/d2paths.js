/**
 * Caminos de clase (0.5): las builds del documento del autor, adaptadas a las
 * casillas del survivor (5 activas + 6 pasivas) y sin habilidades de
 * movimiento. Del nivel 1 al 11 el personaje es universal; al 12 se elige.
 *
 *  actives  → las 5 activas del camino (en orden de prioridad)
 *  passives → pasivas que ocupan casilla (hasta 6; la 6.ª queda libre)
 *  free     → siempre activas sin casilla: sinergias, gritos, aura secundaria…
 *  aura     → aura principal del Paladín; aura2 → secundaria al 50 %
 *  stats    → reparto automático de atributos (fracciones; Energía 10–15 %)
 *  weapon   → tipo de arma permitido (lo usa Equipar lo mejor en la 0.6)
 *  support  → (0.76) las más populares para rellenar casillas que el camino aún no llena:
 *              pasivas normales, auras de apoyo al 50 % o activas que se lanzan solas
 */
export const PATH_LEVEL = 12;
export const PATH_FORCE_LEVEL = 15;

export const PATHS = {
    amazon: [
        {
            id: 'javazon',
            name: 'Jabalinas de rayos',
            desc: 'Jabalinas y lanzas cargadas de rayos. Limpia hordas con Furia de rayos y castiga a los jefes con Golpe cargado.',
            actives: ['Lightning Fury', 'Charged Strike', 'Lightning Strike', 'Power Strike', 'Jab'],
            passives: ['Critical Strike', 'Pierce', 'Penetrate', 'Dodge', 'Avoid'],
            stats: { str: 0.3, dex: 0.25, vit: 0.33, ene: 0.12 },
            weapon: 'javelin',
            support: ['Evade', 'Inner Sight', 'Slow Missiles', 'Poison Javelin', 'Plague Javelin']
        },
        {
            id: 'bowazon',
            name: 'Arquera',
            desc: 'Arcos y ballestas: Ráfaga, Disparo múltiple y Flecha guiada desde lejos. Nunca escudo ni espada.',
            actives: ['Strafe', 'Multiple Shot', 'Guided Arrow', 'Magic Arrow', 'Exploding Arrow'],
            passives: ['Critical Strike', 'Pierce', 'Penetrate', 'Dodge', 'Evade'],
            stats: { str: 0.15, dex: 0.45, vit: 0.28, ene: 0.12 },
            weapon: 'bow',
            support: ['Avoid', 'Inner Sight', 'Slow Missiles', 'Cold Arrow', 'Freezing Arrow', 'Fire Arrow']
        }
    ],
    barbarian: [
        {
            id: 'whirlwind',
            name: 'Torbellino',
            desc: 'Gira sobre sí mismo arrasando todo a su alrededor (sin desplazarse). Gritos automáticos.',
            actives: ['Whirlwind', 'Berserk', 'Concentrate', 'Bash', 'Double Swing'],
            passives: ['Sword Mastery', 'Iron Skin', 'Natural Resistance', 'Increased Speed', 'Increased Stamina'],
            free: ['Shout', 'Battle Orders', 'Battle Command'],
            stats: { str: 0.4, dex: 0.2, vit: 0.32, ene: 0.08 },
            weapon: 'twohand',
            support: ['Find Item', 'Find Potion', 'Stun', 'Howl']
        },
        {
            id: 'frenzy',
            name: 'Frenesí',
            desc: 'Dos armas a toda velocidad: cada golpe acelera al siguiente. Gritos automáticos.',
            actives: ['Frenzy', 'Double Swing', 'Berserk', 'Double Throw', 'Stun'],
            passives: ['Sword Mastery', 'Iron Skin', 'Natural Resistance', 'Increased Speed', 'Throwing Mastery'],
            free: ['Shout', 'Battle Orders', 'Battle Command'],
            stats: { str: 0.38, dex: 0.24, vit: 0.3, ene: 0.08 },
            weapon: 'dual',
            support: ['Increased Stamina', 'Find Item', 'Find Potion', 'Bash']
        }
    ],
    necromancer: [
        {
            id: 'summoner',
            name: 'Invocador',
            desc: 'Un ejército de esqueletos, magos y gólems, revividos y explosiones de cadáveres.',
            actives: ['Corpse Explosion', 'Amplify Damage', 'Raise Skeletal Mage', 'Clay Golem', 'Revive'],
            passives: ['Skeleton Mastery', 'Golem Mastery', 'Summon Resist', 'Bone Armor'],
            free: ['Bone Wall'],
            stats: { str: 0.15, dex: 0.15, vit: 0.55, ene: 0.15 },
            weapon: 'wand',
            support: ['Decrepify', 'Weaken', 'Bone Spear', 'Iron Maiden']
        },
        {
            id: 'poisonnova',
            name: 'Nova de veneno',
            desc: 'Anillos de veneno que pudren hordas enteras, con Reducir resistencias y explosiones.',
            actives: ['Poison Nova', 'Corpse Explosion', 'Lower Resist', 'Poison Explosion', 'Amplify Damage'],
            passives: ['Bone Armor', 'Golem Mastery', 'Summon Resist', 'Skeleton Mastery'],
            free: ['Poison Dagger', 'Bone Wall'],
            stats: { str: 0.12, dex: 0.13, vit: 0.5, ene: 0.25 },
            weapon: 'wand',
            support: ['Clay Golem', 'Decrepify', 'Bone Spear', 'Weaken']
        },
        {
            // 0.8.1: la build clásica de huesos (Dientes era la habilidad de inicio y se quedaba en nivel 1)
            id: 'bone',
            name: 'Huesos',
            desc: 'Dientes, Lanza y Espíritu de hueso: magia pura que atraviesa hordas y no falla, con Explosión de cadáver.',
            actives: ['Teeth', 'Bone Spear', 'Bone Spirit', 'Corpse Explosion', 'Amplify Damage', 'Decrepify'],
            passives: ['Bone Armor', 'Golem Mastery', 'Summon Resist', 'Skeleton Mastery'],
            free: ['Bone Wall'],
            stats: { str: 0.1, dex: 0.1, vit: 0.5, ene: 0.3 },
            weapon: 'wand',
            support: ['Clay Golem', 'Lower Resist', 'Weaken', 'Iron Maiden']
        }
    ],
    paladin: [
        {
            id: 'hammerdin',
            name: 'Martillos',
            desc: 'Martillos benditos girando a su alrededor con el aura de Concentración y Meditación de apoyo.',
            actives: ['Blessed Hammer', 'Holy Bolt', 'Fist of the Heavens', 'Smite', 'Zeal'],
            passives: ['Holy Shield'],
            aura: 'Concentration',
            aura2: 'Meditation',
            free: ['Blessed Aim', 'Vigor'],
            stats: { str: 0.2, dex: 0.15, vit: 0.5, ene: 0.15 },
            weapon: 'shield',
            support: ['Prayer', 'Defiance', 'Cleansing', 'Resist Fire', 'Salvation', 'Redemption']
        },
        {
            id: 'smiter',
            name: 'Castigador',
            desc: 'Golpes con el escudo que siempre aciertan. Fanatismo y Convicción. (Carga cambiada por Celo.)',
            actives: ['Smite', 'Zeal', 'Vengeance', 'Sacrifice', 'Holy Bolt'],
            passives: ['Holy Shield'],
            aura: 'Fanaticism',
            aura2: 'Conviction',
            stats: { str: 0.35, dex: 0.25, vit: 0.32, ene: 0.08 },
            weapon: 'shield',
            support: ['Prayer', 'Defiance', 'Cleansing', 'Resist Fire', 'Salvation', 'Redemption']
        }
    ],
    sorceress: [
        {
            id: 'blizzard',
            name: 'Ventisca',
            desc: 'Tormentas de hielo, Orbe congelado y Campo estático. Todo se congela a tu alrededor.',
            actives: ['Blizzard', 'Frozen Orb', 'Glacial Spike', 'Ice Blast', 'Static Field'],
            passives: ['Cold Mastery', 'Shiver Armor', 'Energy Shield', 'Warmth', 'Chilling Armor'],
            free: ['Telekinesis'],
            stats: { str: 0.12, dex: 0.12, vit: 0.4, ene: 0.36 },
            weapon: 'orb',
            support: ['Frozen Armor', 'Enchant', 'Frost Nova', 'Ice Bolt']
        },
        {
            id: 'lightning',
            name: 'Rayos',
            desc: 'Rayo, Rayo en cadena y Nova: descargas que saltan de enemigo en enemigo.',
            actives: ['Chain Lightning', 'Lightning', 'Nova', 'Charged Bolt', 'Static Field'],
            passives: ['Lightning Mastery', 'Energy Shield', 'Warmth', 'Shiver Armor', 'Frozen Armor'],
            free: ['Telekinesis'],
            stats: { str: 0.12, dex: 0.12, vit: 0.4, ene: 0.36 },
            weapon: 'orb',
            support: ['Chilling Armor', 'Enchant', 'Frost Nova', 'Fire Ball']
        }
    ],
    assassin: [
        {
            id: 'trapsin',
            name: 'Trampas de rayos',
            desc: 'Centinelas que llenan la pantalla de rayos y hacen estallar los cadáveres.',
            actives: ['Lightning Sentry', 'Death Sentry', 'Charged Bolt Sentry', 'Shock Field', 'Wake of Fire Sentry'],
            passives: ['Fade', 'Weapon Block', 'Claw Mastery', 'Venom', 'Quickness'],
            stats: { str: 0.2, dex: 0.25, vit: 0.4, ene: 0.15 },
            weapon: 'claw',
            support: ['Blade Shield', 'Blade Fury', 'Psychic Hammer']
        },
        {
            id: 'martial',
            name: 'Artes marciales',
            desc: 'Cargas de Golpe del tigre, Puños de fuego y Garras de trueno que estallan en combo.',
            actives: ['Tiger Strike', 'Fists of Fire', 'Claws of Thunder', 'Cobra Strike', 'Dragon Claw'],
            passives: ['Claw Mastery', 'Weapon Block', 'Fade', 'Venom', 'Quickness'],
            stats: { str: 0.3, dex: 0.3, vit: 0.3, ene: 0.1 },
            weapon: 'claw',
            support: ['Blade Shield', 'Dragon Talon', 'Psychic Hammer']
        }
    ],
    druid: [
        {
            id: 'wind',
            name: 'Viento',
            desc: 'Tornados y huracanes que persiguen y aturden, con el Sabio roble como espíritu.',
            actives: ['Tornado', 'Hurricane', 'Twister', 'Arctic Blast', 'Raven'],
            passives: ['Cyclone Armor', 'Heart of Wolverine', 'Spirit of Barbs'],
            spirit: 'Oak Sage',
            stats: { str: 0.12, dex: 0.13, vit: 0.45, ene: 0.3 },
            weapon: 'pelt',
            support: ['Molten Boulder', 'Eruption', 'Summon Grizzly', 'Summon Fenris', 'Firestorm']
        },
        {
            id: 'werewolf',
            name: 'Hombre lobo',
            desc: 'Se transforma en lobo: Furia, Rabia salvaje y Rabia contagiosa a toda velocidad.',
            actives: ['Fury', 'Feral Rage', 'Rabies', 'Summon Grizzly', 'Summon Fenris'],
            passives: ['Shape Shifting', 'Spirit of Barbs'],
            spirit: 'Heart of Wolverine',
            free: ['Wearwolf'],
            stats: { str: 0.35, dex: 0.25, vit: 0.32, ene: 0.08 },
            weapon: 'pelt',
            support: ['Oak Sage', 'Raven', 'Fire Claws', 'Hunger']
        },
        {
            // 0.8.2: tercer camino de la Druida, como el Hombre oso de D2
            id: 'werebear',
            name: 'Hombre oso',
            desc: 'Se transforma en oso: mucha vida y defensa; Destrozar pega más fuerte a cada golpe y la Onda de choque aturde.',
            actives: ['Maul', 'Shock Wave', 'Summon Grizzly', 'Fire Claws', 'Hunger'],
            passives: ['Shape Shifting', 'Spirit of Barbs'],
            spirit: 'Oak Sage',
            free: ['Wearbear'],
            stats: { str: 0.35, dex: 0.18, vit: 0.4, ene: 0.07 },
            weapon: 'pelt',
            support: ['Heart of Wolverine', 'Raven', 'Summon Fenris', 'Cyclone Armor']
        }
    ]
};

export function pathsFor(classId) {
    return PATHS[classId] || [];
}

export function pathById(classId, id) {
    return pathsFor(classId).find((p) => p.id === id) || null;
}

/** Todas las habilidades del camino (para el auto-aprender), en orden. */
export function pathBuild(p) {
    if (!p) return [];
    const out = [];
    const push = (k) => k && !out.includes(k) && out.push(k);
    // primero la principal y su pasiva clave, luego el resto intercalado
    const a = p.actives || [];
    const s = p.passives || [];
    push(p.aura);
    push(p.free?.find((k) => k === 'Wearwolf' || k === 'Wearbear') || null);
    for (let i = 0; i < Math.max(a.length, s.length); i++) {
        push(a[i]);
        push(s[i]);
    }
    push(p.spirit);
    push(p.aura2);
    for (const k of p.free || []) push(k);
    for (const k of p.support || []) push(k);
    return out;
}

/**
 * Universal (niveles 1–11): habilidades básicas de las tres pestañas de cada
 * clase, para probar un poco de todo antes de elegir camino.
 */
/** Habilidades que no tienen sentido en un camino (otra arma): no se aprenden ni se equipan. */
const BOW = ['Magic Arrow', 'Fire Arrow', 'Cold Arrow', 'Multiple Shot', 'Exploding Arrow', 'Ice Arrow', 'Guided Arrow', 'Strafe', 'Immolation Arrow', 'Freezing Arrow'];
const SPEAR = ['Jab', 'Power Strike', 'Poison Javelin', 'Impale', 'Lightning Bolt', 'Charged Strike', 'Plague Javelin', 'Fend', 'Lightning Strike', 'Lightning Fury'];
// Druida: transformado no lanza hechizos elementales (como en D2), y el elemental no ataca en forma de bestia
const DRUID_ELEM = ['Firestorm', 'Molten Boulder', 'Arctic Blast', 'Fissure', 'Eruption', 'Twister', 'Tornado', 'Hurricane', 'Volcano', 'Armageddon'];
const DRUID_SHIFT = ['Feral Rage', 'Rabies', 'Fury', 'Maul', 'Shock Wave', 'Fire Claws', 'Hunger'];
export const PATH_EXCLUDE = {
    javazon: BOW,
    bowazon: SPEAR,
    werewolf: DRUID_ELEM,
    // 0.8.2: Rabia y Furia son solo del lobo (Cólera salvaje y Destrozar se quedan: son prerrequisitos de Garras de fuego)
    werebear: [...DRUID_ELEM.filter((k) => k !== 'Arctic Blast'), 'Rabies', 'Fury'], // Ráfaga ártica: 1 punto para Armadura ciclónica
    wind: DRUID_SHIFT
};
/** 0.8.2: se aprenden como prerrequisito pero no se equipan en ese camino (Cólera salvaje → Garras de fuego del oso). */
export const PATH_NOEQUIP = { werebear: ['Feral Rage', 'Arctic Blast'] };
export function pathNoEquip(pathId, key) {
    return !!PATH_NOEQUIP[pathId]?.includes(key);
}
export function pathExcludes(pathId, key) {
    return !!PATH_EXCLUDE[pathId]?.includes(key);
}

export const UNIVERSAL = {
    amazon: ['Magic Arrow', 'Jab', 'Critical Strike', 'Multiple Shot', 'Dodge', 'Poison Javelin'],
    sorceress: ['Charged Bolt', 'Warmth', 'Ice Bolt', 'Frost Nova', 'Static Field', 'Frozen Armor'],
    necromancer: ['Teeth', 'Amplify Damage', 'Skeleton Mastery', 'Corpse Explosion', 'Clay Golem', 'Bone Armor', 'Weaken'],
    paladin: ['Smite', 'Holy Bolt', 'Holy Fire', 'Sacrifice', 'Thorns'],
    barbarian: ['Bash', 'Sword Mastery', 'Howl', 'Double Swing', 'Shout'],
    druid: ['Firestorm', 'Raven', 'Molten Boulder', 'Arctic Blast', 'Oak Sage'],
    assassin: ['Tiger Strike', 'Claw Mastery', 'Psychic Hammer', 'Shock Field', 'Quickness', 'Dragon Claw']
};
