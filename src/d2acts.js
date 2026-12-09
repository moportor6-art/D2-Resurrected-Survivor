/**
 * 0.83: Actos II–V del survivor (monstruos de levels.txt de cada zona, sus jefes y la música original).
 * Cada acto dura como el I (~15 min): seis zonas de 150 s y su jefe final a los 900 s.
 * Tags de comportamiento (d2act1.behave): archer (dispara; `missile` y `el`), caster (lanza a media distancia),
 * leaper (salta sobre el héroe), crow (golpea y se aleja volando), lord (jefe con `casts`, `summon` y `aura`).
 */

/** Sprites (todos SD originales por ahora; el HD con IA llega en la fase de pulido). `act` = cuándo se cargan. */
export const ACT_SPRITES = {
    2: { a2_leaper: 'SL', a2_huntress: 'PW', a2_vulture: 'VD', a2_scarab: 'SC', a2_maggot: 'SM', a2_swarm: 'SW', a2_raider: 'SR', a2_mummy: 'MM', a2_unraveler: 'GY', a2_viper: 'SD', a2_bat: 'BT', a2_vampire: 'VA', a2_blunder: 'PN', b_radament: 'RD', b_coldworm: 'MQ', b_summoner: 'SU', b_duriel: 'DU' },
    3: { a3_hunter: 'BB', a3_mosquito: 'MO', a3_thorn: 'TH', a3_fetish: 'FE', a3_blow: 'FC', a3_fshaman: 'FW', a3_frog: 'FD', a3_wisp: 'WW', a3_zealot: 'ZZ', a3_cantor: 'ZP', a3_spider: 'SP', a3_bonefetish: 'FK', b_sszark: 'SP', b_endugu: 'FW', b_council: 'ZZ', b_mephisto: 'MP' },
    4: { a4_vile: 'VM', a4_finger: 'FR', a4_regurg: 'CS', a4_doom: 'UM', a4_venom: 'DM', b_izual: '22', b_hephasto: '5p', b_diablo: 'DI' },
    5: { a5_minion: 'xx', a5_mauler: 'm5', a5_overseer: 'os', a5_imp: 'ip', a5_siege: 'ox', a5_horror: 'f0', a5_succubus: '0B', a5_bloodlord: 'L3', a5_yeti: 'io', a5_horde: 're', a5_defiler: '45', a5_witch: '0C', b_shenk: 'os', b_nihlathak: 'XU', b_talic: '0D', b_madawc: '0F', b_korlic: '0E', b_baal: '42' }
};
/** Tintes de los únicos que comparten modelo con monstruos normales. */
export const SPRITE_TINT = {
    b_sszark: { scale: 1.3, tint: 'hue-rotate(80deg) saturate(1.6)' },
    b_endugu: { scale: 1.35, tint: 'hue-rotate(-40deg) saturate(1.8) brightness(1.1)' },
    b_council: { scale: 1.25, tint: 'saturate(1.7) brightness(1.15)' },
    b_hephasto: { scale: 1.5, tint: 'hue-rotate(-20deg) saturate(1.6) brightness(1.05)' },
    b_shenk: { scale: 1.3, tint: 'hue-rotate(30deg) saturate(1.6)' },
    b_radament: { scale: 1.25 },
    b_coldworm: { scale: 1.2 },
    b_duriel: { scale: 1.15 },
    b_mephisto: { scale: 1.15 },
    b_diablo: { scale: 1.1 },
    b_baal: { scale: 1.15 },
    a5_siege: { scale: 0.95 }
};

const m = (id, name, hp, speed, damage, exp, size, o = {}) => ({ id, name, hp, speed, damage, exp, size, color: '#a08060', archetype: 'chaser', ...o });

/** Monstruos de los Actos II–V (valores en la escala del survivor; resistencias como monstats en Normal). */
export const ACT_MONSTERS = {
    // ---- Acto II
    leaper: m('a2_leaper', 'Saltador de arena', 30, 120, 14, 22, 15, { tag: 'leaper' }),
    huntress: m('a2_huntress', 'Cazadora', 36, 115, 16, 24, 15),
    vulture: m('a2_vulture', 'Buitre carroñero', 22, 170, 12, 20, 14, { tag: 'crow' }),
    scarab: m('a2_scarab', 'Escarabajo', 44, 85, 18, 26, 16, { res: { ltng: 50 } }),
    maggot: m('a2_maggot', 'Gusano de arena', 50, 50, 14, 28, 18, { tag: 'archer', missile: 'poisonjav', el: 'pois', res: { pois: 50 } }),
    swarm: m('a2_swarm', 'Enjambre', 16, 140, 8, 14, 12, { tag: 'crow', res: { phys: 20 } }),
    raider: m('a2_raider', 'Saqueador de arena', 48, 100, 20, 30, 16, { res: { fire: 50 } }),
    mummy: m('a2_mummy', 'Momia', 60, 55, 22, 32, 17, { res: { pois: 50 } }),
    unraveler: m('a2_unraveler', 'Desenmarañador', 70, 75, 26, 40, 18, { tag: 'caster', missile: 'bonespear', el: 'phys', res: { pois: 50 } }),
    viper: m('a2_viper', 'Víbora de garras', 46, 110, 22, 34, 16, { res: { pois: 50 } }),
    bat: m('a2_bat', 'Demonio murciélago', 28, 160, 14, 26, 14, { tag: 'crow', el: 'ltng', res: { ltng: 50 } }),
    vampire: m('a2_vampire', 'Señor fantasmal', 66, 80, 20, 44, 17, { tag: 'caster', missile: 'fireball', el: 'fire', res: { fire: 50 } }),
    blunder: m('a2_blunder', 'Atronador', 110, 70, 34, 52, 24, { tag: 'brute' }),
    // ---- Acto III
    jhunter: m('a3_hunter', 'Cazador de la jungla', 60, 110, 24, 40, 17),
    mosquito: m('a3_mosquito', 'Mosquito', 34, 160, 14, 34, 13, { tag: 'crow', res: { pois: 50 } }),
    thorn: m('a3_thorn', 'Gigante de espinas', 120, 80, 36, 60, 24, { tag: 'brute' }),
    fetish: m('a3_fetish', 'Fetiche', 34, 130, 18, 30, 13),
    blow: m('a3_blow', 'Fetiche cerbatana', 30, 100, 14, 32, 13, { tag: 'archer', missile: 'arrow', el: 'pois' }),
    fshaman: m('a3_fshaman', 'Chamán fetiche', 40, 85, 18, 38, 13, { tag: 'caster', missile: 'firebolt', el: 'fire', res: { fire: 50 } }),
    frog: m('a3_frog', 'Demonio rana', 64, 95, 24, 44, 17, { tag: 'leaper' }),
    wisp: m('a3_wisp', 'Fuego fatuo', 40, 120, 20, 46, 14, { tag: 'caster', missile: 'chargedbolt', el: 'ltng', res: { ltng: 100 } }),
    zealot: m('a3_zealot', 'Fanático', 80, 100, 30, 52, 17),
    cantor: m('a3_cantor', 'Cantor', 64, 85, 26, 56, 16, { tag: 'caster', missile: 'holybolt', el: 'fire' }),
    spider: m('a3_spider', 'Araña gigante', 70, 115, 26, 50, 18, { tag: 'archer', missile: 'poisonjav', el: 'pois', res: { pois: 50 } }),
    bonefetish: m('a3_bonefetish', 'Fetiche de hueso', 44, 130, 22, 40, 13, { res: { pois: 50 } }),
    // ---- Acto IV
    vile: m('a4_vile', 'Madre vil', 120, 70, 32, 70, 22, { tag: 'brute' }),
    finger: m('a4_finger', 'Mago dedo', 90, 85, 30, 74, 18, { tag: 'caster', missile: 'iceblast', el: 'cold', res: { cold: 50 } }),
    regurg: m('a4_regurg', 'Regurgitador', 140, 65, 40, 80, 24, { res: { pois: 50 } }),
    doom: m('a4_doom', 'Caballero de la ruina', 120, 100, 42, 84, 18, { res: { fire: 50, cold: 50 } }),
    venom: m('a4_venom', 'Señor del veneno', 160, 105, 50, 110, 22, { tag: 'archer', missile: 'poisonjav', el: 'pois', res: { pois: 75, fire: 50 } }),
    // ---- Acto V
    minion: m('a5_minion', 'Esbirro de la destrucción', 110, 95, 40, 90, 18),
    mauler: m('a5_mauler', 'Mutilador de la muerte', 160, 80, 52, 110, 22, { tag: 'brute' }),
    overseer: m('a5_overseer', 'Supervisor', 180, 85, 46, 120, 22, { res: { cold: 50 } }),
    imp: m('a5_imp', 'Diablillo', 70, 140, 30, 90, 13, { tag: 'caster', missile: 'fireball', el: 'fire', res: { fire: 50 } }),
    siege: m('a5_siege', 'Bestia de asedio', 260, 70, 64, 160, 28, { tag: 'brute' }),
    horror: m('a5_horror', 'Horror congelado', 170, 80, 48, 130, 22, { res: { cold: 75 } }),
    succubus: m('a5_succubus', 'Súcubo', 120, 110, 40, 120, 16, { tag: 'caster', missile: 'bonespirit', el: 'mag' }),
    bloodlord: m('a5_bloodlord', 'Señor de la sangre', 200, 100, 56, 150, 20, { res: { fire: 50 } }),
    yeti: m('a5_yeti', 'Yeti de nieve', 180, 90, 50, 130, 22, { res: { cold: 75 } }),
    bovine: m('a1_bovine', 'Bovino del Infierno', 110, 105, 34, 70, 19), // 0.99.9: nivel secreto de la vaca
    horde: m('a5_horde', 'Horda reanimada', 150, 90, 48, 120, 18, { res: { pois: 50 } }),
    defiler: m('a5_defiler', 'Profanador pútrido', 200, 60, 40, 140, 24, { tag: 'caster', missile: 'poisonnova', el: 'pois', res: { pois: 75 } }),
    witch: m('a5_witch', 'Bruja súcubo', 130, 105, 42, 130, 16, { tag: 'caster', missile: 'mindblast_center', el: 'mag' })
};

const nova = (sprite, el, dmg, cd, n = 16) => ({ sprite, el, dmg, cd, count: n, nova: true, speed: 260 });
const fan = (sprite, el, dmg, cd, n = 5, spread = 0.16, speed = 360) => ({ sprite, el, dmg, cd, count: n, spread, speed });

/** Actos II–V: zonas (por segundos desde que empieza el acto) y jefes. */
export const ACTS = [
    {
        n: 2,
        name: 'ACTO II · LA OSCURIDAD SE CIERNE SOBRE EL DESIERTO',
        zones: [
            { from: 0, name: 'ARENAS ROCOSAS', pool: { leaper: 4, huntress: 3, vulture: 3, scarab: 2 }, shade: null, trees: 0.6, music: 'desert' },
            { from: 150, name: 'OASIS LEJANO', pool: { maggot: 3, swarm: 3, scarab: 3, vulture: 2 }, shade: 'rgba(40,60,20,0.1)', trees: 1, music: 'desert' },
            { from: 300, name: 'LA CIUDAD PERDIDA', pool: { raider: 4, leaper: 2, huntress: 3, mummy: 2 }, shade: 'rgba(60,40,10,0.12)', trees: 0.4, music: 'valley' },
            { from: 450, name: 'CLOACAS DE LUT GHOLEIN', pool: { mummy: 4, raider: 3, bat: 2 }, shade: 'rgba(10,20,10,0.45)', trees: 0, music: 'sewer' },
            { from: 600, name: 'VALLE DE LAS SERPIENTES', pool: { viper: 4, mummy: 2, unraveler: 2, scarab: 2 }, shade: 'rgba(50,30,10,0.18)', trees: 0.3, music: 'valley' },
            { from: 750, name: 'TUMBAS DE TAL RASHA', pool: { unraveler: 3, mummy: 3, scarab: 2, vampire: 2, blunder: 1, bat: 1 }, shade: 'rgba(0,0,0,0.5)', trees: 0, music: 'tombs' }
        ],
        bosses: [
            { at: 120, id: 'b_coldworm', name: 'Coldworm el Excavador', base: 'maggot', hp: 1400, speed: 0, damage: 30, exp: 900, size: 30, minions: ['maggot', 4], affixes: ['cold'], tag: 'lord', quote: 'La Guarida de los Gusanos', casts: [fan('icebolt', 'cold', 0.6, [1.6, 2.2], 5, 0.25)], summon: ['swarm', 3, 8], res: { cold: 50, pois: 50 } },
            // 0.96: jefes de la Historia también en el Survivor (desbloquean su villano)
            { at: 270, id: 'b_bloodwitch', name: 'Bloodwitch la Salvaje', base: 'huntress', hp: 1900, speed: 120, damage: 34, exp: 1000, size: 20, minions: ['huntress', 4], affixes: ['fast'], quote: 'Las Salas de la Muerte', res: { pois: 30 } },
            { at: 560, id: 'b_fangskin', name: 'Fangskin', base: 'viper', hp: 2600, speed: 110, damage: 42, exp: 1400, size: 22, minions: ['viper', 5], affixes: ['ltng'], quote: 'La Guarida de las Víboras', res: { ltng: 75, pois: 50 } },
            { at: 420, id: 'b_radament', name: 'Radament', base: 'mummy', hp: 2000, speed: 70, damage: 40, exp: 1200, size: 26, minions: ['mummy', 4], affixes: ['magicres'], tag: 'lord', quote: 'Las Cloacas', casts: [fan('poisonjav', 'pois', 0.5, [2.4, 3.2], 5)], summon: ['mummy', 2, 10], music: 'sewer', res: { pois: 75 } },
            { at: 690, id: 'b_summoner', name: 'El Invocador', base: 'vampire', hp: 1800, speed: 90, damage: 34, exp: 1300, size: 22, minions: ['bat', 4], affixes: [], tag: 'lord', quote: 'El Santuario Arcano', keep: 300, casts: [nova('frostnova', 'cold', 0.5, [3.5, 4.5], 14), fan('firebolt', 'fire', 0.6, [1.4, 2], 3)], res: { fire: 50, cold: 50, ltng: 50 } },
            { at: 900, id: 'b_duriel', name: 'Duriel', base: 'blunder', hp: 6500, speed: 120, damage: 60, exp: 4000, size: 34, minions: null, affixes: [], tag: 'lord', quote: 'Señor del Dolor', final: true, aura: { el: 'cold', r: 260 }, casts: [nova('iceblast', 'cold', 0.4, [5, 6], 12)], res: { cold: 50, pois: 75 } }
        ]
    },
    {
        n: 3,
        name: 'ACTO III · EL INFAME CORAZÓN DE ODIO',
        zones: [
            { from: 0, name: 'BOSQUE DE ARAÑAS', pool: { jhunter: 3, mosquito: 3, thorn: 1, fetish: 3, spider: 2 }, shade: null, trees: 1, music: 'jungle' },
            { from: 150, name: 'GRAN PANTANO', pool: { frog: 3, thorn: 2, fshaman: 2, wisp: 2, fetish: 3 }, shade: 'rgba(20,40,30,0.2)', trees: 0.9, music: 'jungle' },
            { from: 300, name: 'JUNGLA BAJA', pool: { fetish: 4, fshaman: 2, blow: 3, frog: 2 }, shade: 'rgba(10,30,10,0.2)', trees: 1, music: 'spider' },
            { from: 450, name: 'KURAST INFERIOR', pool: { jhunter: 3, zealot: 3, leaper: 2, vulture: 2 }, shade: 'rgba(40,30,20,0.15)', trees: 0.4, music: 'kurast' },
            { from: 600, name: 'TRAVINCAL', pool: { zealot: 3, cantor: 3, thorn: 2, bonefetish: 2 }, shade: 'rgba(30,20,10,0.2)', trees: 0.2, music: 'kurast' },
            { from: 750, name: 'LA PRISIÓN DEL ODIO', pool: { bonefetish: 3, vampire: 2, blunder: 2, mummy: 2, cantor: 2 }, shade: 'rgba(0,0,0,0.5)', trees: 0, music: 'kurastsewer' }
        ],
        bosses: [
            { at: 120, id: 'b_sszark', name: 'Sszark el Ardiente', base: 'spider', hp: 2400, speed: 120, damage: 46, exp: 1600, size: 22, minions: ['spider', 4], affixes: ['fire', 'fast'], tag: 'lord', quote: 'La Cueva de las Arañas', casts: [fan('poisonjav', 'pois', 0.5, [2, 2.8], 5)], res: { pois: 50 } },
            { at: 420, id: 'b_endugu', name: 'Brujo Endugu', base: 'fshaman', hp: 2600, speed: 90, damage: 40, exp: 1800, size: 18, minions: ['fetish', 8], affixes: ['fire'], tag: 'lord', quote: 'El Templo en Ruinas', keep: 260, casts: [fan('fireball', 'fire', 0.6, [1.6, 2.2], 3, 0.3, 300)], summon: ['fetish', 3, 9], res: { fire: 75 } },
            { at: 570, id: 'b_sarina', name: 'Sarina la Doncella Guerrera', base: 'zealot', hp: 3000, speed: 110, damage: 46, exp: 1700, size: 20, minions: ['zealot', 4], affixes: ['fast'], quote: 'El Templo en Ruinas', res: { fire: 30, cold: 30 } },
            { at: 720, id: 'b_council', name: 'Ismail Látigo Vil', base: 'zealot', hp: 3200, speed: 110, damage: 50, exp: 2200, size: 20, minions: ['zealot', 6], affixes: ['magicres', 'cursed'], tag: 'lord', quote: 'El Alto Consejo', casts: [nova('nova', 'ltng', 0.5, [4, 5], 16)], res: { fire: 40, cold: 40, ltng: 40 } },
            { at: 900, id: 'b_mephisto', name: 'Mefisto', base: 'cantor', hp: 9000, speed: 95, damage: 60, exp: 6000, size: 30, minions: ['vampire', 3], affixes: [], tag: 'lord', quote: 'Señor del Odio', final: true, keep: 220, casts: [fan('chargedbolt', 'ltng', 0.4, [1.6, 2.2], 7, 0.22, 300), nova('frostnova', 'cold', 0.5, [5, 6], 16), fan('bonespirit', 'mag', 0.8, [3, 4], 1)], res: { cold: 75, ltng: 75, pois: 75 } }
        ]
    },
    {
        n: 4,
        name: 'ACTO IV · EL SEÑOR DEL TERROR',
        zones: [
            { from: 0, name: 'ESTEPAS EXTERIORES', pool: { finger: 3, regurg: 2, vile: 3, doom: 2 }, shade: null, trees: 0, music: 'mesa' },
            { from: 150, name: 'LLANURAS DE LA DESESPERACIÓN', pool: { doom: 3, vile: 2, finger: 2, venom: 1 }, shade: 'rgba(60,10,0,0.15)', trees: 0, music: 'mesa' },
            { from: 300, name: 'CIUDAD DE LOS CONDENADOS', pool: { regurg: 3, doom: 3, bat: 2, finger: 2 }, shade: 'rgba(60,10,0,0.25)', trees: 0, music: 'mesa' },
            { from: 450, name: 'RÍO DE LLAMAS', pool: { venom: 2, doom: 3, finger: 2, regurg: 2 }, shade: 'rgba(140,30,0,0.32)', trees: 0, music: 'mesa' },
            { from: 600, name: 'SANTUARIO DEL CAOS', pool: { venom: 3, doom: 3, finger: 2 }, shade: 'rgba(40,0,0,0.45)', trees: 0, music: 'diablo' },
            { from: 750, name: 'LOS SELLOS DEL CAOS', pool: { venom: 3, doom: 3, vile: 2, finger: 2 }, shade: 'rgba(20,0,0,0.55)', trees: 0, music: 'diablo' }
        ],
        bosses: [
            { at: 150, id: 'b_izual', name: 'Izual', base: 'doom', hp: 5000, speed: 120, damage: 60, exp: 3000, size: 26, minions: null, affixes: [], tag: 'lord', quote: 'El Ángel Caído', casts: [nova('frostnova', 'cold', 0.6, [3.5, 4.5], 16)], res: { cold: 75, fire: 50 } },
            { at: 480, id: 'b_hephasto', name: 'Hefasto el Armero', base: 'regurg', hp: 6000, speed: 80, damage: 70, exp: 3400, size: 30, minions: ['doom', 4], affixes: ['strong', 'fire'], tag: 'lord', quote: 'La Forja Infernal', casts: [fan('firebolt', 'fire', 0.5, [2, 2.6], 5)], res: { fire: 75 } },
            { at: 620, id: 'b_vizier', name: 'Gran Visir del Caos', base: 'doom', hp: 6000, speed: 100, damage: 80, exp: 5000, size: 22, minions: ['doom', 4], affixes: ['fire'], tag: 'lord', quote: 'Los Sellos del Caos', res: { fire: 50 } },
            { at: 720, id: 'b_deseis', name: 'Lord De Seis', base: 'doom', hp: 6500, speed: 105, damage: 85, exp: 5000, size: 22, minions: ['doom', 4], affixes: ['strong'], tag: 'lord', quote: 'Caballero de la Ruina', res: { cold: 50 } },
            { at: 810, id: 'b_infector', name: 'Infector de Almas', base: 'venom', hp: 7000, speed: 110, damage: 90, exp: 5500, size: 24, minions: ['venom', 4], affixes: ['fast'], tag: 'lord', quote: 'Infector de Almas', res: { ltng: 50 } },
            { at: 900, id: 'b_diablo', name: 'Diablo', base: 'venom', hp: 16000, speed: 100, damage: 80, exp: 10000, size: 34, minions: ['venom', 2], affixes: [], tag: 'lord', quote: 'Señor del Terror', final: true, casts: [nova('firebolt', 'fire', 0.5, [3.5, 4.5], 20), fan('lightningfury', 'ltng', 0.35, [2.2, 3], 9, 0.12, 420)], summon: ['doom', 2, 14], res: { fire: 75, ltng: 75, pois: 75 } }
        ]
    },
    {
        n: 5,
        name: 'ACTO V · EL SEÑOR DE LA DESTRUCCIÓN',
        zones: [
            { from: 0, name: 'COLINAS SANGRIENTAS', pool: { minion: 3, imp: 3, overseer: 1, mauler: 2 }, shade: null, trees: 0.8, music: 'siege' },
            { from: 150, name: 'TIERRAS ALTAS GÉLIDAS', pool: { imp: 3, siege: 1, minion: 3, horror: 2 }, shade: 'rgba(40,60,90,0.12)', trees: 0.8, music: 'siege' },
            { from: 300, name: 'MESETA DE ARREAT', pool: { horror: 3, yeti: 3, succubus: 2, bloodlord: 1 }, shade: 'rgba(40,60,90,0.18)', trees: 0.5, music: 'icecaves' },
            { from: 450, name: 'TUNDRA CRISTALINA', pool: { yeti: 3, horde: 3, succubus: 2, mauler: 2 }, shade: 'rgba(30,50,90,0.22)', trees: 0.4, music: 'icecaves' },
            { from: 600, name: 'CUMBRE DEL ARREAT', pool: { horde: 3, bloodlord: 3, defiler: 2, mauler: 2 }, shade: 'rgba(20,20,40,0.3)', trees: 0.2, music: 'xtemple' },
            { from: 750, name: 'LA FORTALEZA DE LA PIEDRA DEL MUNDO', pool: { bloodlord: 3, witch: 3, horde: 2, defiler: 2, imp: 2 }, shade: 'rgba(30,0,20,0.45)', trees: 0, music: 'baal' }
        ],
        bosses: [
            { at: 120, id: 'b_shenk', name: 'Shenk el Supervisor', base: 'overseer', hp: 6000, speed: 95, damage: 70, exp: 4000, size: 26, minions: ['minion', 6], affixes: ['fire', 'strong'], tag: 'lord', quote: 'Las Colinas Sangrientas', casts: [fan('fireball', 'fire', 0.4, [2.2, 3], 3, 0.25, 300)], res: { fire: 75, cold: 50 } },
            { at: 270, id: 'b_frozenstein', name: 'Frozenstein', base: 'horror', hp: 5200, speed: 85, damage: 70, exp: 4000, size: 24, minions: ['horror', 5], affixes: ['cold'], tag: 'lord', quote: 'El Río Helado', res: { cold: 75 } },
            { at: 420, id: 'b_nihlathak', name: 'Nihlathak', base: 'succubus', hp: 6500, speed: 90, damage: 60, exp: 4600, size: 20, minions: ['horde', 4], affixes: [], tag: 'lord', quote: 'Los Salones de Vaught', keep: 280, casts: [fan('bonespear', 'phys', 0.6, [1.6, 2.2], 3, 0.2, 380)], summon: ['horde', 2, 9], res: { fire: 50, cold: 50, ltng: 50, pois: 50 } },
            { at: 690, id: 'b_talic', name: 'Talic el Defensor', base: 'mauler', hp: 7000, speed: 120, damage: 80, exp: 5000, size: 26, minions: null, affixes: ['fast'], tag: 'lord', quote: 'Los Ancestros', res: { fire: 50, cold: 50, ltng: 50, pois: 50 }, also: ['b_madawc', 'b_korlic'] },
            { at: 900, id: 'b_baal', name: 'Baal', base: 'bloodlord', hp: 24000, speed: 90, damage: 90, exp: 20000, size: 36, minions: ['minion', 4], affixes: [], tag: 'lord', quote: 'Señor de la Destrucción', final: true, keep: 200, casts: [fan('frozenorbbolt', 'cold', 0.35, [1.8, 2.4], 9, 0.18, 320), nova('nova', 'ltng', 0.45, [4, 5], 18), fan('glacialspike', 'cold', 0.6, [3, 4], 1)], summon: ['minion', 3, 12], res: { fire: 50, cold: 75, ltng: 50, pois: 50 } }
        ]
    }
];

/** Los otros dos Ancestros salen junto a Talic. */
export const EXTRA_BOSSES = {
    b_madawc: { id: 'b_madawc', name: 'Madawc el Guardián', base: 'mauler', hp: 6000, speed: 100, damage: 70, exp: 5000, size: 26, minions: null, affixes: [], tag: 'lord', quote: '', casts: [fan('throwaxe', 'phys', 0.5, [2, 2.6], 3, 0.2, 380)], res: { fire: 50, cold: 50, ltng: 50, pois: 50 } },
    b_korlic: { id: 'b_korlic', name: 'Korlic el Protector', base: 'mauler', hp: 6000, speed: 110, damage: 76, exp: 5000, size: 26, minions: null, affixes: ['strong'], tag: 'lord', quote: '', res: { fire: 50, cold: 50, ltng: 50, pois: 50 } }
};

/**
 * Balance: el daño de los monstruos ya crece con el tiempo de partida; sumado al de cada acto, el final llegaba a ~14×
 * el del Acto I (en D2 ronda 8×). Se recorta en los actos altos; la vida queda como está (~20× como en D2).
 */
const DMG_TRIM = { 3: 0.9, 4: 0.8, 5: 0.72 };
for (const k in ACT_MONSTERS) {
    const m = ACT_MONSTERS[k];
    m.damage = Math.round(m.damage * (DMG_TRIM[+m.id[1]] || 1));
}
for (const a of ACTS) {
    const t = DMG_TRIM[a.n] || 1;
    for (const b of a.bosses) b.damage = Math.round(b.damage * t);
    if (a.n === 5) for (const b of Object.values(EXTRA_BOSSES)) b.damage = Math.round(b.damage * t);
}
