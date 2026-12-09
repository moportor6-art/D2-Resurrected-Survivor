/**
 * 0.96: roster de villanos (Survivor). Los jefes de D2 y los mercenarios como personajes jugables.
 *
 * Cada uno es una «clase» más (id v_… o m_…) que se registra en las tablas de clases al importar este módulo:
 * - cuerpo: el sprite original del monstruo (andar, atacar o lanzar, recibir golpe, morir), con su tamaño y color;
 * - estadísticas y equipo: los de una clase de D2 parecida (baseClass);
 * - habilidades: las que usa en D2 o las más parecidas del juego, en un árbol de una pestaña;
 * - resistencias propias (las de monstats en Normal), también sus debilidades.
 * Se desbloquea al vencer a ese jefe en el Survivor (los mercenarios, al jefe final de su acto).
 */
import { CLASSES } from './rpg-data.js';
import { D2, D2CLASS } from './d2data.js';
import { CLASS_TOKENS } from './d2sprites.js';
import { AUTO_BUILD, ESSENCE } from './d2skilldb.js';
import { saveSave } from './storage.js';

const V = (id, o) => [id, o];

/** Personajes: name, tok (sprite de monstruo), base (clase de D2 para estadísticas), unlock (jefe), cast (usa su animación de hechizo), skills (orden de aprendizaje). */
export const VILLAINS = Object.fromEntries([
    // ---------------------------------------------------------------- Acto I
    V('v_corpsefire', { act: 1, name: 'Cadáver Ensangrentado', tok: 'zm', scale: 1.35, tint: 'hue-rotate(60deg) saturate(1.6) brightness(0.9)', base: 'barbarian', unlock: 'b_corpsefire', desc: 'Zombi espectral de la Guarida del Mal: lento, duro y venenoso; hace estallar a los caídos.', res: { pois: 50 }, skills: ['Bash', 'Poison Explosion', 'Corpse Explosion', 'Iron Skin', 'Raise Skeleton', 'Natural Resistance', 'Revive'] }),
    V('v_bishibosh', { act: 1, name: 'Bishibosh', tok: 'fs', scale: 1.3, tint: 'hue-rotate(-30deg) saturate(1.8) brightness(1.15)', base: 'sorceress', unlock: 'b_bishibosh', cast: true, desc: 'Chamán caído: bolas de fuego y resucita a su tribu.', res: { fire: 25 }, skills: ['Fire Bolt', 'Fire Ball', 'Revive', 'Warmth', 'Fire Wall', 'Fire Mastery', 'Inferno'] }),
    V('v_bloodraven', { act: 1, name: 'Cuervo de Sangre', tok: 'ca', scale: 1.25, tint: 'saturate(1.6) hue-rotate(-15deg) brightness(1.1)', base: 'amazon', unlock: 'b_bloodraven', desc: 'Pícara corrompida: flechas de fuego y levanta a los muertos del cementerio.', res: { fire: 50, cold: 50, ltng: 50, pois: 50 }, skills: ['Fire Arrow', 'Multiple Shot', 'Raise Skeleton', 'Critical Strike', 'Immolation Arrow', 'Dodge', 'Revive'] }),
    V('v_griswold', { act: 1, name: 'Griswold', tok: 'gz', scale: 1.35, base: 'barbarian', unlock: 'b_griswold', desc: 'El herrero de Tristán, maldito: golpes lentos y aplastantes, aguanta muchísimo.', res: { pois: 50 }, skills: ['Bash', 'Stun', 'Amplify Damage', 'Iron Skin', 'Maul', 'Increased Stamina', 'Berserk'] }),
    V('v_smith', { act: 1, name: 'El Herrero', tok: '5p', scale: 1.15, base: 'barbarian', unlock: 'b_smith', desc: 'Guardián del Malaise en el Cuartel: martillazos brutales.', res: {}, skills: ['Bash', 'Double Swing', 'Power Strike', 'Axe Mastery', 'Frenzy', 'Iron Skin', 'War Cry'] }),
    V('v_countess', { act: 1, name: 'La Condesa', tok: 'cr', scale: 1.25, tint: 'hue-rotate(300deg) saturate(1.5)', base: 'sorceress', unlock: 'b_countess', cast: true, desc: 'Bruja de la Torre olvidada: fuego infernal; suelta más runas.', res: { fire: 50, cold: 50 }, skills: ['Fire Bolt', 'Fire Ball', 'Fire Wall', 'Warmth', 'Inferno', 'Fire Mastery', 'Meteor'] }),
    V('v_andariel', { act: 1, name: 'Andariel', tok: 'an', scale: 1.3, base: 'assassin', unlock: 'b_andariel', desc: 'Doncella de la Angustia: garras rápidas y veneno que se acumula.', res: { fire: -50, cold: 50, ltng: 50, pois: 80 }, skills: ['Poison Dagger', 'Poison Nova', 'Venom', 'Quickness', 'Fury', 'Poison Explosion', 'Plague Javelin'] }),
    // ---------------------------------------------------------------- Acto II
    V('v_radament', { act: 2, name: 'Radament', tok: 'RD', scale: 1.3, base: 'necromancer', unlock: 'b_radament', desc: 'Momia del Horadrim: veneno y levanta a los muertos de las cloacas.', res: { pois: 75, fire: -25 }, skills: ['Poison Dagger', 'Raise Skeleton', 'Poison Nova', 'Skeleton Mastery', 'Revive', 'Bone Armor', 'Raise Skeletal Mage'] }),
    V('v_bloodwitch', { act: 2, name: 'Bloodwitch la Salvaje', tok: 'PW', scale: 1.3, tint: 'hue-rotate(-40deg) saturate(1.7)', base: 'amazon', unlock: 'b_bloodwitch', desc: 'Cazadora de las Salas de la Muerte: rápida y certera con la lanza.', res: { pois: 30 }, skills: ['Jab', 'Charged Strike', 'Dodge', 'Critical Strike', 'Lightning Strike', 'Avoid', 'Penetrate'] }),
    V('v_fangskin', { act: 2, name: 'Fangskin', tok: 'SD', scale: 1.35, tint: 'hue-rotate(70deg) saturate(1.6) brightness(1.1)', base: 'sorceress', unlock: 'b_fangskin', desc: 'Víbora del Templo: rayos y veneno.', res: { ltng: 75, pois: 50 }, skills: ['Charged Bolt', 'Poison Javelin', 'Lightning', 'Static Field', 'Lightning Mastery', 'Chain Lightning', 'Plague Javelin'] }),
    V('v_summoner', { act: 2, name: 'El Invocador', tok: 'SU', scale: 1.2, base: 'sorceress', unlock: 'b_summoner', cast: true, desc: 'Mago del Santuario Arcano: hielo, fuego y rayo; frágil y letal.', res: { fire: 30, cold: 30, ltng: 30 }, skills: ['Ice Bolt', 'Frost Nova', 'Fire Ball', 'Energy Shield', 'Lightning', 'Cold Mastery', 'Glacial Spike'] }),
    V('v_duriel', { act: 2, name: 'Duriel', tok: 'DU', scale: 1.15, base: 'barbarian', unlock: 'b_duriel', desc: 'Señor del Dolor: aura de escarcha que frena a todos y golpes salvajes.', res: { cold: 75, fire: 25 }, skills: ['Bash', 'Holy Freeze', 'Frenzy', 'Iron Skin', 'Natural Resistance', 'Berserk', 'Shout'] }),
    // ---------------------------------------------------------------- Acto III
    V('v_sszark', { act: 3, name: 'Sszark el Ardiente', tok: 'SP', scale: 1.35, tint: 'hue-rotate(-60deg) saturate(2)', base: 'druid', unlock: 'b_sszark', desc: 'Araña gigante: mordiscos venenosos y rapidez.', res: { pois: 50 }, skills: ['Rabies', 'Poison Javelin', 'Hunger', 'Quickness', 'Venom', 'Fury'] }),
    V('v_endugu', { act: 3, name: 'Brujo Endugu', tok: 'FW', scale: 1.4, tint: 'hue-rotate(30deg) saturate(1.6)', base: 'necromancer', unlock: 'b_endugu', cast: true, desc: 'Chamán fetiche: fuego y resucita a sus fetiches.', res: { fire: 75 }, skills: ['Fire Bolt', 'Inferno', 'Revive', 'Warmth', 'Raise Skeleton', 'Fire Wall'] }),
    V('v_sarina', { act: 3, name: 'Sarina la Doncella Guerrera', tok: 'ZZ', scale: 1.3, tint: 'hue-rotate(200deg) saturate(1.6)', base: 'paladin', unlock: 'b_sarina', desc: 'Zelote del templo: golpes rapidísimos con fanatismo.', res: { fire: 30, cold: 30 }, skills: ['Zeal', 'Fanaticism', 'Smite', 'Holy Shield', 'Vengeance', 'Holy Fire'] }),
    V('v_ismail', { act: 3, name: 'Ismail Látigo Vil', tok: 'ZZ', scale: 1.3, tint: 'hue-rotate(110deg) saturate(1.8) brightness(0.9)', base: 'sorceress', unlock: 'b_council', cast: true, desc: 'Miembro del Gran Consejo: hidras, meteoros y escarcha.', res: { fire: 50, cold: 50 }, skills: ['Fire Ball', 'Hydra', 'Frost Nova', 'Fire Mastery', 'Meteor', 'Frozen Orb', 'Blizzard'] }),
    V('v_mephisto', { act: 3, name: 'Mefisto', tok: 'MP', scale: 1.2, base: 'sorceress', unlock: 'b_mephisto', cast: true, desc: 'Señor del Odio: rayos cargados, nova de escarcha y calaveras de veneno.', res: { ltng: 75, cold: 75, pois: 75 }, skills: ['Charged Bolt', 'Frost Nova', 'Lightning', 'Poison Nova', 'Lightning Mastery', 'Chain Lightning', 'Thunder Storm'] }),
    // ---------------------------------------------------------------- Acto IV
    V('v_izual', { act: 4, name: 'Izual', tok: '22', scale: 1.15, base: 'paladin', unlock: 'b_izual', desc: 'El ángel caído: espadazos y novas de escarcha.', res: { cold: 75, fire: 50 }, skills: ['Smite', 'Frost Nova', 'Holy Freeze', 'Zeal', 'Holy Shield', 'Glacial Spike'] }),
    V('v_hephasto', { act: 4, name: 'Hefasto el Armero', tok: '5p', scale: 1.4, tint: 'hue-rotate(-20deg) saturate(1.6) brightness(1.05)', base: 'barbarian', unlock: 'b_hephasto', desc: 'Guardián de la Forja del Infierno: martillo y ondas de choque.', res: { fire: 75 }, skills: ['Bash', 'Stun', 'Shock Wave', 'Iron Skin', 'Maul', 'Natural Resistance', 'Fire Claws'] }),
    V('v_vizier', { act: 4, name: 'Gran Visir del Caos', tok: 'UM', scale: 1.3, tint: 'hue-rotate(-30deg) saturate(1.6)', base: 'sorceress', unlock: 'b_vizier', cast: true, desc: 'Guardián del sello: fuego del Infierno.', res: { fire: 75 }, skills: ['Fire Ball', 'Fire Wall', 'Warmth', 'Meteor', 'Fire Mastery', 'Inferno'] }),
    V('v_deseis', { act: 4, name: 'Lord De Seis', tok: 'UM', scale: 1.3, tint: 'hue-rotate(200deg) saturate(1.5)', base: 'barbarian', unlock: 'b_deseis', desc: 'Caballero de la ruina con aura de fanatismo: furia de espadas.', res: { cold: 50 }, skills: ['Frenzy', 'Fanaticism', 'Sword Mastery', 'Whirlwind', 'Increased Speed', 'Berserk'] }),
    V('v_infector', { act: 4, name: 'Infector de Almas', tok: 'DM', scale: 1.3, tint: 'hue-rotate(80deg) saturate(1.6)', base: 'necromancer', unlock: 'b_infector', desc: 'Señor del veneno: plagas y almas que estallan.', res: { pois: 75, ltng: 50 }, skills: ['Poison Javelin', 'Poison Nova', 'Lower Resist', 'Venom', 'Plague Javelin', 'Corpse Explosion', 'Decrepify'] }),
    V('v_diablo', { act: 4, name: 'Diablo', tok: 'DI', scale: 1.05, base: 'sorceress', unlock: 'b_diablo', cast: true, desc: 'Señor del Terror: llamas de rayo, anillo de fuego y la ira del Infierno.', res: { fire: 75, ltng: 75, pois: 50 }, skills: ['Fire Ball', 'Lightning', 'Fire Wall', 'Fire Mastery', 'Inferno', 'Lightning Mastery', 'Nova', 'Armageddon'] }),
    // ---------------------------------------------------------------- Acto V
    V('v_shenk', { act: 5, name: 'Shenk el Supervisor', tok: 'os', scale: 1.25, base: 'barbarian', unlock: 'b_shenk', desc: 'Capataz del asedio: látigo y gritos que enardecen a su horda.', res: { fire: 50 }, skills: ['Bash', 'War Cry', 'Shout', 'Battle Orders', 'Howl', 'Battle Command'] }),
    V('v_frozenstein', { act: 5, name: 'Frozenstein', tok: 'f0', scale: 1.35, tint: 'hue-rotate(160deg) saturate(1.4) brightness(1.15)', base: 'barbarian', unlock: 'b_frozenstein', desc: 'Horror helado del río: golpes de escarcha que congelan.', res: { cold: 75 }, skills: ['Blades of Ice', 'Frost Nova', 'Frozen Armor', 'Iron Skin', 'Glacial Spike', 'Chilling Armor'] }),
    V('v_nihlathak', { act: 5, name: 'Nihlathak', tok: 'XU', scale: 1.2, base: 'necromancer', unlock: 'b_nihlathak', cast: true, desc: 'El traidor de Harrogath: hace estallar los cadáveres a su alrededor.', res: { pois: 50, cold: 50 }, skills: ['Corpse Explosion', 'Bone Spear', 'Decrepify', 'Bone Armor', 'Life Tap', 'Bone Spirit', 'Raise Skeletal Mage'] }),
    V('v_talic', { act: 5, name: 'Talic el Defensor', tok: '0D', scale: 1.15, base: 'barbarian', unlock: 'b_talic', desc: 'Antiguo del Arreat: torbellino imparable.', res: { fire: 50, cold: 50, ltng: 50 }, skills: ['Bash', 'Sword Mastery', 'Whirlwind', 'Natural Resistance', 'Berserk', 'Increased Speed'] }),
    V('v_madawc', { act: 5, name: 'Madawc el Guardián', tok: '0F', scale: 1.15, base: 'barbarian', unlock: 'b_madawc', desc: 'Antiguo del Arreat: lanza hachas sin parar.', res: { fire: 50, cold: 50, ltng: 50 }, skills: ['Double Throw', 'Throwing Mastery', 'War Cry', 'Iron Skin', 'Battle Orders', 'Howl'] }),
    V('v_korlic', { act: 5, name: 'Korlic el Protector', tok: '0E', scale: 1.15, base: 'barbarian', unlock: 'b_korlic', desc: 'Antiguo del Arreat: saltos y golpes concentrados.', res: { fire: 50, cold: 50, ltng: 50 }, skills: ['Bash', 'Concentrate', 'Mace Mastery', 'Frenzy', 'Iron Skin', 'Battle Cry'] }),
    V('v_baal', { act: 5, name: 'Baal', tok: '42', scale: 1.05, base: 'sorceress', unlock: 'b_baal', cast: true, desc: 'Señor de la Destrucción: hielo, desgarro de maná y su clon de sombra.', res: { fire: 50, cold: 75, ltng: 50, pois: 50 }, skills: ['Ice Bolt', 'Frost Nova', 'Static Field', 'Shadow Master', 'Cold Mastery', 'Blizzard', 'Poison Nova'] }),
    // ---------------------------------------------------------------- mercenarios (héroes que no se podían jugar)
    V('m_rogue', { act: 1, merc: true, name: 'Pícara', tok: 'RG', scale: 1.1, base: 'amazon', unlock: 'b_andariel', desc: 'Arquera de la Hermandad del Ojo Ciego: flechas de fuego y de frío.', res: {}, skills: ['Magic Arrow', 'Fire Arrow', 'Cold Arrow', 'Critical Strike', 'Multiple Shot', 'Dodge', 'Inner Sight'] }),
    V('m_guard', { act: 2, merc: true, name: 'Guardia del desierto', tok: 'GU', scale: 1.1, base: 'paladin', unlock: 'b_duriel', desc: 'Lancero de Lut Gholein con auras: Poderío, Espinas y Escarcha sagrada.', res: {}, skills: ['Jab', 'Might', 'Charged Strike', 'Thorns', 'Prayer', 'Holy Freeze', 'Defiance'] }),
    V('m_ironwolf', { act: 3, merc: true, name: 'Lobo de Hierro', tok: 'IW', scale: 1.1, base: 'sorceress', unlock: 'b_mephisto', desc: 'Espadachín y mago de Kurast: fuego, hielo y rayo.', res: {}, skills: ['Fire Ball', 'Ice Blast', 'Energy Shield', 'Lightning', 'Warmth', 'Glacial Spike'] }),
    V('m_barbarian', { act: 5, merc: true, name: 'Bárbaro de Harrogath', tok: '0A', scale: 1.1, base: 'barbarian', unlock: 'b_baal', desc: 'Guerrero de Harrogath: Golpe y Aturdir.', res: {}, skills: ['Bash', 'Stun', 'Double Swing', 'Sword Mastery', 'Frenzy', 'Iron Skin'] })
]);

export const isVillain = (id) => !!VILLAINS[id];
export const villainOf = (id) => VILLAINS[id] || null;
/** Clase de D2 que da las estadísticas y el equipo a un villano (o la propia clase). */
export const baseClass = (id) => VILLAINS[id]?.base || id;

// ---------------------------------------------------------------- registro en las tablas de clases
for (const [id, v] of Object.entries(VILLAINS)) {
    const b = CLASSES[v.base];
    CLASSES[id] = { ...b, id, name: v.name, icon: '☠', desc: v.desc, villain: true, merc: !!v.merc, baseClass: v.base };
    D2CLASS[id] = { ...D2CLASS[v.base] };
    D2.MANA_REGEN_SECONDS[id] = D2.MANA_REGEN_SECONDS[v.base];
    CLASS_TOKENS[id] = CLASS_TOKENS[v.base];
    ESSENCE[id] = [v.skills[0]];
    AUTO_BUILD[id] = [...v.skills];
}

/** Árbol de una pestaña para cada villano: sus habilidades con el icono y el nombre de su árbol de D2 original. */
export function injectVillainTrees(tree) {
    if (!tree || tree._villains) return tree;
    const byKey = {};
    for (const [cls, t] of Object.entries(tree)) for (const s of t.skills || []) byKey[s.key] = { ...s, iconCls: cls };
    const REQ = [1, 1, 6, 12, 18, 24, 30, 30];
    for (const [id, v] of Object.entries(VILLAINS)) {
        const skills = v.skills
            .map((k, i) => {
                const o = byKey[k];
                if (!o) return null;
                return { ...o, page: 1, row: Math.floor(i / 2) + 1, col: (i % 2) * 2 + 1, reqlevel: REQ[i] || 30, reqs: [] };
            })
            .filter(Boolean);
        tree[id] = { tabs: [v.merc ? 'Habilidades de ' + v.name : 'Poderes de ' + v.name, '', ''], iconRows: 6, skills, bgCls: v.base, villain: true };
    }
    Object.defineProperty(tree, '_villains', { value: true });
    return tree;
}

// ---------------------------------------------------------------- desbloqueo
export function villainUnlocked(save, id) {
    return !!save?.unlockedVillains?.includes(id);
}
/** Al vencer a un jefe en el Survivor: desbloquea a quien corresponda. Devuelve los nombres nuevos. */
export function unlockVillainsFor(save, bossId) {
    if (!save || !bossId) return [];
    const got = [];
    for (const [id, v] of Object.entries(VILLAINS)) {
        if (v.unlock !== bossId || villainUnlocked(save, id)) continue;
        save.unlockedVillains = [...(save.unlockedVillains || []), id];
        got.push(v.name);
    }
    if (got.length) saveSave(save);
    return got;
}
