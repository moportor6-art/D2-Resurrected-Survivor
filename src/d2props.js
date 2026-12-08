/**
 * Propiedades de los objetos de D2 (0.65): convierte cada propiedad original
 * (dmg%, res-fire, allskills, crush, hit-skill…) en los modificadores del juego
 * y la describe en español como en el D2 original.
 *
 * Escala: el juego es un survivor de ~30 niveles por partida, así que los valores
 * de D2 se convierten con factores fijos (p. ej. +200 % de daño mejorado = +50 %
 * de daño del juego). Las propiedades sin efecto en un survivor (durabilidad,
 * radio de luz, aguante…) se muestran pero no hacen nada.
 */
import { D2DB } from './d2itemdb-data.js';

/** Factor de escala D2 → juego para nivel de objeto, requisitos y Fuerza/Destreza. */
export const D2_SCALE = 0.5;

const CLS_IDX = ['amazon', 'sorceress', 'necromancer', 'paladin', 'barbarian', 'druid', 'assassin'];
const CLS_NAME = { amazon: 'Amazona', sorceress: 'Hechicera', necromancer: 'Nigromante', paladin: 'Paladín', barbarian: 'Bárbaro', druid: 'Druida', assassin: 'Asesina' };
const CLS3 = { ama: 'amazon', sor: 'sorceress', nec: 'necromancer', pal: 'paladin', bar: 'barbarian', dru: 'druid', ass: 'assassin' };
const TAB_NAMES = [
    'Arco y ballesta', 'Habilidades pasivas y mágicas', 'Jabalina y lanza',
    'Hechizos de fuego', 'Hechizos de relámpago', 'Hechizos de frío',
    'Maldiciones', 'Hechizos de veneno y hueso', 'Hechizos de invocación',
    'Habilidades de combate', 'Auras ofensivas', 'Auras defensivas',
    'Habilidades de combate', 'Dominios de combate', 'Gritos de guerra',
    'Hechizos de invocación', 'Habilidades de cambio de forma', 'Hechizos elementales',
    'Trampas', 'Disciplinas de sombra', 'Artes marciales'
];
const EL_ES = { fire: 'fuego', cold: 'frío', ltng: 'rayos', pois: 'veneno', mag: 'magia' };

// nombres de habilidades en español (los pone el árbol al cargarse)
let SKILL_ES = {};
export function setSkillNames(map) {
    SKILL_ES = map || {};
}
// habilidades de monstruos que aparecen en objetos únicos
const EXTRA_ES = { DiabWall: 'Tormenta de fuego', Hydra: 'Hidra' };
const skillEs = (k) => SKILL_ES[k] || EXTRA_ES[k] || k;
const skillClass = (k) => {
    for (const v of Object.values(D2DB.skills)) if (v[0] === k) return v[1] || null;
    return null;
};

/** Contexto para propiedades por nivel (/lvl) y % de defensa. */
const CTX = { level: 1, classId: null };
export function setPropCtx(level, classId) {
    CTX.level = level || 1;
    CTX.classId = classId || null;
}

const add = (m, k, v) => {
    if (v) m[k] = (m[k] || 0) + v;
};
const perLvl = (param) => (Number(param) || 0) / 8 * CTX.level;

/**
 * Suma una propiedad rolada [code, param, v, v2] a los modificadores.
 * `base` = base de D2 del objeto (para «% de defensa mejorada»).
 */
export function applyProp(m, p, base) {
    const [code, param, v = 0, v2 = v] = p;
    const avg = (v + v2) / 2;
    switch (code) {
        // ---- daño
        case 'dmg%': return add(m, 'damagePct', v * 0.002);
        case 'dmg%/lvl': return add(m, 'damagePct', perLvl(param) * 0.0025);
        case 'dmg/lvl': return add(m, 'damagePct', perLvl(param) * 0.006);
        case 'dmg-min': case 'dmg-max': return add(m, 'damagePct', v * 0.003);
        case 'dmg-norm': case 'dmg': return add(m, 'damagePct', avg * 0.006);
        case 'dmg-undead': case 'dmg-demon': return add(m, 'damagePct', v * 0.0006);
        case 'dmg-und/lvl': case 'dmg-dem/lvl': return add(m, 'damagePct', perLvl(param) * 0.0006);
        case 'dmg-ac': return null;
        case 'deadly': return add(m, 'critChance', v * 0.005);
        case 'deadly/lvl': return add(m, 'critChance', perLvl(param) * 0.005);
        case 'crush': return add(m, 'crushChance', v / 100);
        case 'openwounds': return add(m, 'openWounds', v / 100);
        case 'ignore-ac': return add(m, 'ignoreAC', 1);
        case 'pierce': return add(m, 'pierceChance', v / 100);
        case 'slow': return add(m, 'slowOnHit', v / 100);
        case 'freeze': return add(m, 'freezeOnHit', v * 0.3);
        // ---- daño elemental añadido a los golpes físicos
        case 'dmg-fire': case 'fire-min': case 'fire-max': case 'dmg-cold': case 'cold-min': case 'cold-max':
        case 'dmg-ltng': case 'ltng-min': case 'ltng-max': case 'dmg-mag': case 'mag-min': case 'mag-max': {
            const el = code.startsWith('dmg-') ? code.slice(4) : code.slice(0, code.indexOf('-'));
            if (code.endsWith('-min')) return add(m, el + 'DmgMin', v);
            if (code.endsWith('-max')) return add(m, el + 'DmgMax', v);
            add(m, el + 'DmgMin', v);
            return add(m, el + 'DmgMax', v2);
        }
        case 'dmg-elem':
            for (const el of ['fire', 'cold', 'ltng']) {
                add(m, el + 'DmgMin', v);
                add(m, el + 'DmgMax', v2);
            }
            return null;
        case 'dmg-pois': {
            // D2: daño por fotograma ×256; total = min·dur/256 en «param» fotogramas
            const len = Number(param) || 50;
            add(m, 'poisDmg', Math.round((avg * len) / 256));
            return add(m, 'poisLen', len / 25);
        }
        case 'pois-min': return add(m, 'poisDmg', Math.round((v * 75) / 256));
        case 'pois-max': return null;
        case 'pois-len': return add(m, 'poisLen', v / 25);
        case 'cold-len': return null;
        case 'extra-fire': return add(m, 'firePct', v / 100);
        case 'extra-cold': return add(m, 'coldPct', v / 100);
        case 'extra-ltng': return add(m, 'ltngPct', v / 100);
        case 'extra-pois': return add(m, 'poisPct', v / 100);
        case 'pierce-fire': return add(m, 'pierce_fire', v);
        case 'pierce-cold': return add(m, 'pierce_cold', v);
        case 'pierce-ltng': return add(m, 'pierce_ltng', v);
        case 'pierce-pois': return add(m, 'pierce_pois', v);
        // ---- defensa
        case 'ac': return add(m, 'armor', v * 0.3);
        case 'ac%': {
            const acAvg = base?.ac ? (base.ac[0] + base.ac[1]) / 2 : 0;
            return add(m, 'armor', acAvg * (v / 100) * 0.3 + v * 0.02);
        }
        case 'ac/lvl': return add(m, 'armor', perLvl(param) * 0.3);
        case 'ac-miss': case 'ac-hth': return add(m, 'armor', v * 0.1);
        case 'block': case 'block1': case 'block2': case 'block3':
            return code === 'block' ? add(m, 'blockPct', v / 100) : add(m, 'dmgReduction', v * 0.0005);
        case 'red-dmg': return add(m, 'dmgReduction', v * 0.004);
        case 'red-dmg%': return add(m, 'dmgReduction', v / 100);
        case 'red-mag': return add(m, 'dmgReduction', v * 0.002);
        case 'balance1': case 'balance2': case 'balance3': return add(m, 'dmgReduction', v * 0.0008);
        case 'thorns': case 'light-thorns': return add(m, 'thornsFlat', v);
        case 'thorns/lvl': return add(m, 'thornsFlat', perLvl(param));
        case 'nofreeze': return add(m, 'noFreeze', 1);
        case 'half-freeze': return add(m, 'halfFreeze', 1);
        // ---- resistencias (fracción 0..1)
        case 'res-fire': return add(m, 'res_fire', v / 100);
        case 'res-cold': return add(m, 'res_cold', v / 100);
        case 'res-ltng': return add(m, 'res_ltng', v / 100);
        case 'res-pois': return add(m, 'res_pois', v / 100);
        case 'res-all': return add(m, 'resAll', v / 100);
        case 'res-ltng/lvl': return add(m, 'res_ltng', perLvl(param) / 100);
        case 'abs-fire%': return add(m, 'res_fire', v / 200);
        case 'abs-cold%': return add(m, 'res_cold', v / 200);
        case 'abs-ltng%': return add(m, 'res_ltng', v / 200);
        case 'abs-fire': case 'abs-fire/lvl': return add(m, 'res_fire', v * 0.004);
        case 'abs-cold': case 'abs-cold/lvl': return add(m, 'res_cold', v * 0.004);
        case 'abs-ltng': return add(m, 'res_ltng', v * 0.004);
        // ---- atributos
        case 'str': return add(m, 'str', v);
        case 'dex': return add(m, 'dex', v);
        case 'vit': return add(m, 'vit', v);
        case 'enr': return add(m, 'ene', v);
        case 'all-stats': for (const k of ['str', 'dex', 'vit', 'ene']) add(m, k, v); return null;
        case 'str/lvl': return add(m, 'str', Math.floor(perLvl(param)));
        case 'dex/lvl': return add(m, 'dex', Math.floor(perLvl(param)));
        case 'vit/lvl': return add(m, 'vit', Math.floor(perLvl(param)));
        // ---- vida y maná
        case 'hp': return add(m, 'maxHp', v * 2);
        case 'hp%': return add(m, 'maxHpPct', v / 100);
        case 'hp/lvl': return add(m, 'maxHp', perLvl(param) * 2);
        case 'mana': return add(m, 'maxMana', v);
        case 'mana%': return add(m, 'maxManaPct', v / 100);
        case 'mana/lvl': return add(m, 'maxMana', perLvl(param));
        case 'regen': return add(m, 'regen', v * 0.3);
        case 'regen-mana': return add(m, 'manaRegenPct', v / 100);
        case 'lifesteal': return add(m, 'lifesteal', v * 0.006);
        case 'manasteal': return add(m, 'manasteal', v * 0.01);
        case 'heal-kill': return add(m, 'lifeOnKill', v * 2);
        case 'mana-kill': return add(m, 'manaOnKill', v);
        case 'dmg-to-mana': return add(m, 'dmgToMana', v / 100);
        // ---- velocidad
        case 'swing1': case 'swing2': case 'swing3': return add(m, 'cooldownPct', v * 0.0035);
        case 'cast1': case 'cast2': case 'cast3': return add(m, 'cooldownPct', v * 0.0035);
        case 'move1': case 'move2': case 'move3': return add(m, 'speedPct', v * 0.005);
        // ---- precisión
        case 'att': return add(m, 'attackRating', v);
        case 'att%': return add(m, 'arPct', v / 100);
        case 'att/lvl': return add(m, 'attackRating', perLvl(param));
        case 'att%/lvl': return add(m, 'arPct', perLvl(param) / 100);
        case 'att-undead': case 'att-demon': case 'att-und/lvl': case 'att-dem/lvl': return add(m, 'attackRating', v * 0.2);
        // ---- botín y experiencia
        case 'mag%': return add(m, 'magicFind', v / 100);
        case 'mag%/lvl': return add(m, 'magicFind', perLvl(param) / 100);
        case 'gold%': return add(m, 'goldFind', v / 100);
        case 'gold%/lvl': return add(m, 'goldFind', perLvl(param) / 100);
        case 'addxp': return add(m, 'expPct', v / 100);
        case 'cheap': return add(m, 'cheapPct', v / 100);
        // ---- habilidades
        case 'allskills': return add(m, 'allSkills', v);
        case 'ama': case 'sor': case 'nec': case 'pal': case 'bar': case 'dru': case 'ass':
            return add(m, 'cls:' + CLS3[code], v);
        case 'skilltab': return add(m, 'tab:' + (Number(param) || 0), v);
        case 'skill': case 'oskill': return add(m, 'sk:' + param, v);
        case 'fireskill': return add(m, 'el:fire', v);
        case 'aura': return add(m, 'aura:' + param, v);
        default:
            return null; // sin efecto en el survivor (durabilidad, luz, aguante…)
    }
}

/** Efectos «al golpear / al recibir golpe / al matar» (probabilidad de lanzar habilidad). */
export function procOf(p) {
    const [code, param, v = 0, v2 = v] = p;
    const when = { 'hit-skill': 'hit', 'gethit-skill': 'gethit', 'att-skill': 'att', 'kill-skill': 'kill', 'death-skill': 'death', 'levelup-skill': 'levelup' }[code];
    if (!when) return null;
    // habilidades de monstruo en objetos: se lanza la del jugador equivalente
    const skill = { DiabWall: 'Firestorm' }[param] || param;
    return { when, skill, chance: v / 100, L: Math.max(1, Math.round(v2 * D2_SCALE)) };
}

const fmt = (v) => (v > 0 ? `+${v}` : `${v}`);

/** Texto en español de una propiedad (como en el D2 original). */
export function propText(p) {
    const [code, param, v = 0, v2 = v] = p;
    const rng = v === v2 ? `${v}` : `${v}-${v2}`;
    switch (code) {
        case 'dmg%': return `+${v}% de daño mejorado`;
        case 'dmg%/lvl': return `+${Math.floor(perLvl(param))}% de daño mejorado (según el nivel del personaje)`;
        case 'dmg/lvl': return `+${Math.floor(perLvl(param))} al daño máximo (según el nivel del personaje)`;
        case 'dmg-min': return `+${v} al daño mínimo`;
        case 'dmg-max': return `+${v} al daño máximo`;
        case 'dmg-norm': case 'dmg': return `Añade ${rng} de daño`;
        case 'dmg-undead': return `+${v}% de daño contra muertos vivientes`;
        case 'dmg-demon': return `+${v}% de daño contra demonios`;
        case 'deadly': return `${v}% de probabilidad de golpe mortal`;
        case 'deadly/lvl': return `${Math.floor(perLvl(param))}% de probabilidad de golpe mortal (según el nivel)`;
        case 'crush': return `${v}% de probabilidad de golpe aplastante`;
        case 'openwounds': return `${v}% de probabilidad de abrir heridas`;
        case 'ignore-ac': return 'Ignora la defensa del objetivo';
        case 'pierce': return `${v}% de probabilidad de perforar`;
        case 'slow': return `Ralentiza al objetivo un ${v}%`;
        case 'freeze': return `Congela al objetivo +${v}`;
        case 'dmg-fire': return `Añade ${rng} de daño de fuego`;
        case 'dmg-cold': return `Añade ${rng} de daño de frío`;
        case 'dmg-ltng': return `Añade ${rng} de daño de rayos`;
        case 'dmg-mag': return `Añade ${rng} de daño mágico`;
        case 'dmg-elem': return `Añade ${rng} de daño de fuego, frío y rayos`;
        case 'dmg-pois': return `+${Math.round(((v + v2) / 2) * (Number(param) || 50) / 256)} de daño de veneno en ${Math.round((Number(param) || 50) / 25)} s`;
        case 'fire-min': return `+${v} al daño mínimo de fuego`;
        case 'fire-max': return `+${v} al daño máximo de fuego`;
        case 'cold-min': return `+${v} al daño mínimo de frío`;
        case 'cold-max': return `+${v} al daño máximo de frío`;
        case 'ltng-min': return `+${v} al daño mínimo de rayos`;
        case 'ltng-max': return `+${v} al daño máximo de rayos`;
        case 'pois-min': return `+${Math.round((v * 75) / 256)} de daño de veneno en 3 s`;
        case 'pois-max': case 'pois-len': case 'cold-len': return null;
        case 'extra-fire': case 'extra-cold': case 'extra-ltng': case 'extra-pois':
            return `+${v}% de daño de habilidades de ${EL_ES[code.slice(6)]}`;
        case 'pierce-fire': case 'pierce-cold': case 'pierce-ltng': case 'pierce-pois':
            return `-${v}% a la resistencia del enemigo al ${EL_ES[code.slice(7)]}`;
        case 'ac': return `+${v} a la defensa`;
        case 'ac%': return `+${v}% de defensa mejorada`;
        case 'ac/lvl': return `+${Math.floor(perLvl(param))} a la defensa (según el nivel)`;
        case 'ac-miss': return `+${v} de defensa contra proyectiles`;
        case 'ac-hth': return `+${v} de defensa contra cuerpo a cuerpo`;
        case 'block': return `${v}% más de probabilidad de bloquear`;
        case 'block1': case 'block2': case 'block3': return `+${v}% de velocidad de bloqueo`;
        case 'red-dmg': return `Daño reducido en ${v}`;
        case 'red-dmg%': return `Daño reducido en un ${v}%`;
        case 'red-mag': return `Daño mágico reducido en ${v}`;
        case 'balance1': case 'balance2': case 'balance3': return `+${v}% de recuperación de impacto más rápida`;
        case 'thorns': return `El atacante recibe ${v} de daño`;
        case 'light-thorns': return `El atacante recibe ${v} de daño de rayos`;
        case 'thorns/lvl': return `El atacante recibe ${Math.floor(perLvl(param))} de daño (según el nivel)`;
        case 'nofreeze': return 'No se puede congelar';
        case 'half-freeze': return 'Duración de congelación a la mitad';
        case 'res-fire': return `Resistencia al fuego ${fmt(v)}%`;
        case 'res-cold': return `Resistencia al frío ${fmt(v)}%`;
        case 'res-ltng': return `Resistencia a los rayos ${fmt(v)}%`;
        case 'res-pois': return `Resistencia al veneno ${fmt(v)}%`;
        case 'res-all': return `Todas las resistencias ${fmt(v)}`;
        case 'res-fire-max': return `+${v}% a la resistencia máxima al fuego`;
        case 'res-cold-max': return `+${v}% a la resistencia máxima al frío`;
        case 'res-ltng-max': return `+${v}% a la resistencia máxima a los rayos`;
        case 'res-pois-max': return `+${v}% a la resistencia máxima al veneno`;
        case 'res-pois-len': return `Duración del veneno reducida en un ${v}%`;
        case 'abs-fire%': case 'abs-cold%': case 'abs-ltng%': return `+${v}% de absorción de ${EL_ES[code.slice(4, 8)]}`;
        case 'abs-fire': case 'abs-cold': case 'abs-ltng': return `+${v} de absorción de ${EL_ES[code.slice(4, 8)]}`;
        case 'str': return `${fmt(v)} a la fuerza`;
        case 'dex': return `${fmt(v)} a la destreza`;
        case 'vit': return `${fmt(v)} a la vitalidad`;
        case 'enr': return `${fmt(v)} a la energía`;
        case 'all-stats': return `${fmt(v)} a todos los atributos`;
        case 'str/lvl': return `+${Math.floor(perLvl(param))} a la fuerza (según el nivel)`;
        case 'dex/lvl': return `+${Math.floor(perLvl(param))} a la destreza (según el nivel)`;
        case 'vit/lvl': return `+${Math.floor(perLvl(param))} a la vitalidad (según el nivel)`;
        case 'hp': return `${fmt(v)} a la vida`;
        case 'hp%': return `Aumenta la vida máxima un ${v}%`;
        case 'hp/lvl': return `+${Math.floor(perLvl(param))} a la vida (según el nivel)`;
        case 'mana': return `${fmt(v)} al maná`;
        case 'mana%': return `Aumenta el maná máximo un ${v}%`;
        case 'mana/lvl': return `+${Math.floor(perLvl(param))} al maná (según el nivel)`;
        case 'regen': return `Regenera ${v} de vida`;
        case 'regen-mana': return `Regeneración de maná +${v}%`;
        case 'lifesteal': return `${v}% de vida robada por golpe`;
        case 'manasteal': return `${v}% de maná robado por golpe`;
        case 'heal-kill': return `+${v} de vida por cada muerte`;
        case 'mana-kill': return `+${v} de maná por cada muerte`;
        case 'dmg-to-mana': return `${v}% del daño recibido va al maná`;
        case 'swing1': case 'swing2': case 'swing3': return `+${v}% de velocidad de ataque aumentada`;
        case 'cast1': case 'cast2': case 'cast3': return `+${v}% de velocidad de lanzamiento más rápida`;
        case 'move1': case 'move2': case 'move3': return `+${v}% de velocidad de carrera/caminata más rápida`;
        case 'att': return `+${v} al índice de ataque`;
        case 'att%': return `+${v}% de índice de ataque`;
        case 'att/lvl': return `+${Math.floor(perLvl(param))} al índice de ataque (según el nivel)`;
        case 'att-undead': return `+${v} al índice de ataque contra muertos vivientes`;
        case 'att-demon': return `+${v} al índice de ataque contra demonios`;
        case 'mag%': return `${v}% más de probabilidad de obtener objetos mágicos`;
        case 'mag%/lvl': return `+${Math.floor(perLvl(param))}% de objetos mágicos (según el nivel)`;
        case 'gold%': return `${v}% más de oro de los monstruos`;
        case 'addxp': return `+${v}% de experiencia ganada`;
        case 'cheap': return `Los mercaderes te rebajan un ${v}%`;
        case 'allskills': return `+${v} a todas las habilidades`;
        case 'ama': case 'sor': case 'nec': case 'pal': case 'bar': case 'dru': case 'ass':
            return `+${v} a las habilidades de ${CLS_NAME[CLS3[code]]}`;
        case 'skilltab': {
            const t = Number(param) || 0;
            return `+${v} a ${TAB_NAMES[t] || 'habilidades'} (solo ${CLS_NAME[CLS_IDX[Math.floor(t / 3)]]})`;
        }
        case 'skill': {
            const c = skillClass(param);
            return `+${v} a ${skillEs(param)}${c ? ` (solo ${CLS_NAME[c]})` : ''}`;
        }
        case 'oskill': return `+${v} a ${skillEs(param)}`;
        case 'fireskill': return `+${v} a las habilidades de fuego`;
        case 'aura': return `Nivel ${v} del aura ${skillEs(param)} al estar equipado`;
        case 'hit-skill': return `${v}% de probabilidad de lanzar ${skillEs(param)} de nivel ${v2} al golpear`;
        case 'gethit-skill': return `${v}% de probabilidad de lanzar ${skillEs(param)} de nivel ${v2} al recibir un golpe`;
        case 'att-skill': return `${v}% de probabilidad de lanzar ${skillEs(param)} de nivel ${v2} al atacar`;
        case 'kill-skill': return `${v}% de probabilidad de lanzar ${skillEs(param)} de nivel ${v2} al matar`;
        case 'death-skill': return `${v}% de probabilidad de lanzar ${skillEs(param)} de nivel ${v2} al morir`;
        case 'levelup-skill': return `${v}% de probabilidad de lanzar ${skillEs(param)} de nivel ${v2} al subir de nivel`;
        case 'charged': return `${skillEs(param)} de nivel ${v2} (cargas)`;
        case 'sock': return `Ranuras (${v})`;
        case 'knock': return 'Repele al objetivo';
        case 'howl': return `Hace que el monstruo huya`;
        case 'stupidity': return `Ciega al objetivo +${v}`;
        case 'reduce-ac': return `-${v}% a la defensa del objetivo`;
        case 'noheal': return 'Impide que el monstruo se cure';
        case 'light': return `${fmt(v)} al radio de luz`;
        case 'dur': return `+${v} a la durabilidad máxima`;
        case 'indestruct': return 'Indestructible';
        case 'rep-dur': case 'rep-quant': return 'Se repara solo';
        case 'stam': case 'regen-stam': case 'stamdrain': return null;
        case 'ease': return `Requisitos ${fmt(v)}%`;
        case 'ethereal': return 'Etéreo (no se puede reparar)';
        case 'explosivearrow': return `Dispara flechas explosivas de nivel ${v}`;
        case 'magicarrow': return `Dispara flechas mágicas de nivel ${v}`;
        default:
            return null;
    }
}

/** Modificadores por habilidad: nivel extra que dan los objetos (+todas, +clase, +pestaña, +habilidad). */
export function skillBonus(mods, classId, key, page, el) {
    if (!mods) return 0;
    let b = mods.allSkills || 0;
    b += mods['cls:' + classId] || 0;
    const ci = CLS_IDX.indexOf(classId);
    if (ci >= 0 && page) b += mods['tab:' + (ci * 3 + page - 1)] || 0;
    b += mods['sk:' + key] || 0;
    if (el === 'fire') b += mods['el:fire'] || 0;
    return Math.floor(b);
}
