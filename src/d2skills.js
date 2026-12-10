/**
 * @module d2skills
 * @description Motor de habilidades de D2 para el survivor: lanza cada
 * habilidad del árbol según su comportamiento (ver d2skilldb.js), gestiona
 * espacios (6 activas + 4 pasivas + aura), aprender / auto-aprender y los
 * modificadores de pasivas y auras.
 */

import { Animator, drawShadow } from './d2sprites.js';
import { Minion } from './d2combat.js';
import { manaCost } from './d2mana.js';
import { playerHits } from './d2rules.js';
import { setSkillNames, skillBonus } from './d2props.js';
import { PATH_LEVEL, UNIVERSAL, pathBuild, pathById, pathExcludes, pathNoEquip } from './d2paths.js';
import { VILLAINS, injectVillainTrees } from './d2villains.js';
import {
    AUTO_BUILD,
    ESSENCE,
    SKILL_DB,
    activeSlots,
    isActive,
    isAura,
    isPassive,
    lv,
    passiveSlots
} from './d2skilldb.js';
import { D2SKILLDMG } from './d2skilldmg-data.js';

/** 1.0: en la Historia, las habilidades de daño directo usan el daño de D2 por nivel (skills.txt) en vez del del
 *  Survivor (la Bola de fuego del nivel 1 hacía 16 en vez de 3-6). Las de daño por tiempo, flechas que suman el
 *  arma, trampas e invocaciones siguen con el suyo (su significado en D2 no es «daño por golpe»). */
const STORY_D2 = new Set([
    'Fire Bolt', 'Ice Bolt', 'Charged Bolt', 'Frost Nova', 'Ice Blast', 'Fire Ball', 'Nova', 'Lightning', 'Chain Lightning',
    'Glacial Spike', 'Meteor', 'Thunder Storm', 'Teeth', 'Bone Spear', 'Bone Spirit', 'Poison Nova', 'Holy Bolt',
    'Blessed Hammer', 'Fist of the Heavens', 'Lightning Bolt', 'Lightning Fury', 'War Cry', 'Molten Boulder', 'Eruption',
    'Volcano', 'Shock Wave', 'Tornado', 'Twister', 'Mind Blast', 'Psychic Hammer'
]);
function storyD2Ratio(game, key, L) {
    if (!game.world?.d2 || !STORY_D2.has(key)) return 1;
    const t = D2SKILLDMG[key];
    const db = SKILL_DB[key];
    if (!t || !db?.dmg) return 1;
    const surv = lv(db.dmg, L);
    return surv > 0 ? t[Math.max(0, Math.min(t.length - 1, Math.round(L) - 1))] / surv : 1;
}

// ------------------------------------------------------------------ datos
let TREE = null;
export async function loadTree() {
    if (TREE) return TREE;
    try {
        TREE = injectVillainTrees(await (await fetch('./assets/d2/skills/tree.json')).json()); // 0.96: + villanos
        // nombres en español para las propiedades de los objetos (+2 a Flecha mágica…)
        const names = {};
        for (const c of Object.values(TREE)) for (const sk of c.skills || []) names[sk.key] = sk.name;
        setSkillNames(names);
    } catch {
        TREE = {};
    }
    return TREE;
}
export function treeFor(classId) {
    return TREE?.[classId] || null;
}
export function skillInfo(classId, key) {
    return treeFor(classId)?.skills.find((s) => s.key === key) || null;
}

const EL_COLOR = { fire: '#ff8a3a', cold: '#8fd0ff', ltng: '#fff3a0', pois: '#7dff6a', mag: '#d8a0ff', phys: '#ffffff' };
const EL_MOD = { fire: 'firePct', cold: 'coldPct', ltng: 'ltngPct', pois: 'poisPct', mag: 'magPct', phys: 'physPct' };

// ------------------------------------------------------------------ espacios y aprendizaje
/**
 * Modelo de la 0.5:
 *  rpg.skills  → puntos aprendidos (todas, equipadas o no: cuentan para sinergias)
 *  rpg.active  → activas equipadas (esencia fija + hasta 5)
 *  rpg.passive → pasivas equipadas (hasta 6)
 *  rpg.aura / rpg.aura2 → aura principal y secundaria (50 %) del Paladín
 *  rpg.spirit  → espíritu del Druida (casilla propia)
 *  rpg.path    → camino elegido (id), 'libre' o null (universal, niveles 1–11)
 */
export function initSkills(rpg) {
    rpg.skills = {};
    rpg.active = [];
    rpg.passive = [];
    rpg.aura = null;
    rpg.aura2 = null;
    rpg.spirit = null;
    rpg.path = VILLAINS[rpg.classId] ? 'libre' : null; // 0.96: los villanos no eligen camino
    for (const k of ESSENCE[rpg.classId] || []) {
        rpg.skills[k] = 1;
        if (isAura(k)) rpg.aura = k;
        else if (isActive(k)) rpg.active.push(k);
    }
    rpg.essence = [...(ESSENCE[rpg.classId] || [])];
    rpg.essenceCount = rpg.active.length;
}

export function currentPath(rpg) {
    return rpg.path && rpg.path !== 'libre' ? pathById(rpg.classId, rpg.path) : null;
}

/** Habilidades que funcionan siempre sin casilla (sinergias, gritos, transformación). */
export function isFree(rpg, key) {
    const p = currentPath(rpg);
    if (p?.free?.includes(key)) return true;
    const db = SKILL_DB[key];
    return !db || db.k === 'blocked'; // sin efecto propio: solo puntos (sinergia/prerrequisito)
}

/** 1.0: en la Historia están todas las habilidades y pasivas del árbol de D2, con su nivel requerido original: sin
 *  límite de casillas ni de camino (el maná y los puntos ponen el límite, como en D2). */
export function storySkills(rpg) {
    return !!(rpg?.game?.world || rpg?.game?.storyMode);
}

/** 1.0: Historia como D2: solo dos habilidades a la vez, una por mano (izquierda y derecha). 'attack' = ataque normal
 *  con el arma. Devuelve las dos manos válidas (lo que ya no se sabe o no es activa vuelve al ataque normal / vacío). */
export function storyHands(rpg) {
    const ok = (k) => k === 'attack' || (k && rpg.skills?.[k] && isActive(k));
    let h = Array.isArray(rpg.hands) ? rpg.hands.slice(0, 2) : null;
    if (!h) {
        const learned = (rpg.active || []).filter((k) => isActive(k));
        const ess = (rpg.essence || []).find((k) => isActive(k));
        h = [ess || 'attack', learned.find((k) => k !== ess) || null];
    }
    h = [ok(h[0]) ? h[0] : 'attack', ok(h[1]) && h[1] !== h[0] ? h[1] : null];
    rpg.hands = h;
    return h;
}

export function slotInfo(rpg) {
    const lvl = rpg.level;
    const all = storySkills(rpg);
    return {
        activeMax: all ? 99 : activeSlots(lvl),
        activeUsed: rpg.active.length - rpg.essenceCount,
        passiveMax: all ? 99 : passiveSlots(lvl),
        passiveUsed: rpg.passive.length
    };
}

/** ¿Se puede poner un punto? Devuelve {ok, reason}. (Las casillas ya no bloquean: se aprende y se equipa si cabe.) */
export function canLearn(rpg, key) {
    const info = skillInfo(rpg.classId, key);
    if (!info) return { ok: false, reason: 'Habilidad desconocida' };
    const cur = rpg.skills[key] || 0;
    if (rpg.skillPoints <= 0) return { ok: false, reason: 'Sin puntos de habilidad' };
    if (cur >= 20) return { ok: false, reason: 'Nivel máximo' };
    if (rpg.level < info.reqlevel) return { ok: false, reason: `Requiere nivel ${info.reqlevel}` };
    if (!storySkills(rpg) && pathExcludes(rpg.path, key)) return { ok: false, reason: 'No es de tu camino (otra arma)' };
    for (const r of info.reqs) {
        if (!rpg.skills[r]) {
            const ri = skillInfo(rpg.classId, r);
            return { ok: false, reason: `Requiere ${ri?.name || r}` };
        }
    }
    return { ok: true };
}

export function isEquipped(rpg, key) {
    return rpg.active.includes(key) || rpg.passive.includes(key) || rpg.aura === key || rpg.aura2 === key || rpg.spirit === key;
}

/** Equipa una habilidad aprendida si hay casilla. Devuelve true si quedó equipada. */
export function equip(rpg, key) {
    if (!rpg.skills[key] || isEquipped(rpg, key)) return false;
    if (!storySkills(rpg) && pathExcludes(rpg.path, key)) return false;
    // 0.8.2: Hombre lobo / Hombre oso son prerrequisitos entre sí (Licantropía, Garras de fuego): la transformación
    // que no es del camino se aprende pero no ocupa casilla ni transforma
    if (SKILL_DB[key]?.transform || pathNoEquip(rpg.path, key)) return false;
    const p = currentPath(rpg);
    const s = slotInfo(rpg);
    if (p?.spirit === key) {
        rpg.spirit = key;
        return true;
    }
    const support = !!p?.support?.includes(key);
    // (0.76) apoyo en una casilla pasiva libre: aura al 50 % o activa que se lanza sola
    const asSupport = () => {
        if (!support || s.passiveUsed >= s.passiveMax) return false;
        rpg.passive.push(key);
        return true;
    };
    if (isAura(key)) {
        if (!rpg.aura) rpg.aura = key;
        else if (p?.aura2 === key || (p && p.aura === rpg.aura && !rpg.aura2 && rpg.level >= PATH_LEVEL)) rpg.aura2 = key;
        else if (!p) rpg.aura = rpg.skills[key] > (rpg.skills[rpg.aura] || 0) ? key : rpg.aura;
        else return asSupport();
        return true;
    }
    if (isFree(rpg, key)) return false;
    if (isActive(key) && s.activeUsed < s.activeMax) {
        rpg.active.push(key);
        return true;
    }
    // una activa del camino desplaza a una "de relleno" (ajena al camino)
    if (isActive(key) && p?.actives.includes(key)) {
        const filler = rpg.active.find((k) => !rpg.essence.includes(k) && !p.actives.includes(k));
        if (filler) {
            rpg.active[rpg.active.indexOf(filler)] = key;
            return true;
        }
    }
    if (isPassive(key) && s.passiveUsed < s.passiveMax) {
        rpg.passive.push(key);
        return true;
    }
    // una pasiva del camino desplaza a una de apoyo o ajena
    if (isPassive(key) && p?.passives.includes(key)) {
        const filler = rpg.passive.find((k) => !p.passives.includes(k));
        if (filler) {
            rpg.passive[rpg.passive.indexOf(filler)] = key;
            return true;
        }
    }
    // una de apoyo desplaza a una ajena al camino (aprendida antes de elegirlo)
    if (support && s.passiveUsed >= s.passiveMax) {
        // primero una ajena; si no, una activa de apoyo cede el sitio a una pasiva de verdad
        const foreign =
            rpg.passive.find((k) => !p.passives.includes(k) && !p.support.includes(k)) ||
            (isPassive(key) ? rpg.passive.find((k) => isActive(k)) : null);
        if (foreign) {
            rpg.passive[rpg.passive.indexOf(foreign)] = key;
            return true;
        }
    }
    return asSupport();
}

/** Activas de apoyo en casillas pasivas (se lanzan solas como las demás). */
export function castableSupport(rpg) {
    return rpg.passive.filter((k) => isActive(k));
}

export function unequip(rpg, key) {
    if (rpg.essence.includes(key)) return false;
    rpg.active = rpg.active.filter((k) => k !== key);
    rpg.passive = rpg.passive.filter((k) => k !== key);
    if (rpg.aura2 === key) rpg.aura2 = null;
    if (rpg.spirit === key) rpg.spirit = null;
    return true;
}

/** Rellena las casillas libres: primero lo del camino, luego lo aprendido. */
export function fillSlots(rpg) {
    const p = currentPath(rpg);
    const order = p ? pathBuild(p) : UNIVERSAL[rpg.classId] || [];
    if (p?.aura && rpg.skills[p.aura]) rpg.aura = p.aura;
    for (const k of order) if (rpg.skills[k]) equip(rpg, k);
    // con camino, lo que no es del camino solo entra si sobra sitio en pasivas (la casilla libre)
    const rest = Object.keys(rpg.skills).sort((a, b) => rpg.skills[b] - rpg.skills[a]);
    // mientras las del camino no estén disponibles, las casillas libres se llenan con lo aprendido
    for (const k of rest) equip(rpg, k);
}

export function learn(rpg, key) {
    const c = canLearn(rpg, key);
    if (!c.ok) return c;
    const first = !rpg.skills[key];
    rpg.skills[key] = (rpg.skills[key] || 0) + 1;
    rpg.skillPoints--;
    if (first && storySkills(rpg) && isActive(key)) {
        const h = storyHands(rpg);
        if (!h[1]) h[1] = key; // 1.0: la primera activa nueva va a la mano libre
    }
    if (first) {
        const p = currentPath(rpg);
        // con camino, una activa ajena al camino solo ocupa casilla si sobra sitio
        if (p && isActive(key) && !p.actives.includes(key)) fillSlots(rpg);
        else equip(rpg, key);
    }
    rpg.recompute();
    rpg.game?.syncSkillWeapons?.();
    return { ok: true, first };
}

/** Elige el camino: devuelve todos los puntos (como Akara) y reparte según el camino. */
export function choosePath(rpg, id) {
    let refund = 0;
    for (const [k, L] of Object.entries(rpg.skills)) refund += rpg.essence.includes(k) ? L - 1 : L;
    rpg.skills = {};
    rpg.active = [];
    rpg.passive = [];
    rpg.aura = null;
    rpg.aura2 = null;
    rpg.spirit = null;
    for (const k of rpg.essence) {
        rpg.skills[k] = 1;
        if (isAura(k)) rpg.aura = k;
        else if (isActive(k)) rpg.active.push(k);
    }
    rpg.skillPoints += refund;
    rpg.path = id;
    rpg.pathChanges = (rpg.pathChanges || 0) + (rpg._pathChosenOnce ? 1 : 0);
    rpg._pathChosenOnce = true;
    rpg.recompute();
    rpg.game?.syncSkillWeapons?.();
    return refund;
}

/** Lista de habilidades a seguir por el auto-aprender. */
function buildList(rpg) {
    const p = currentPath(rpg);
    if (p) return pathBuild(p);
    if (rpg.path === 'libre') return AUTO_BUILD[rpg.classId] || [];
    return UNIVERSAL[rpg.classId] || AUTO_BUILD[rpg.classId] || [];
}

/** Auto-aprender: sigue la build del camino (o la universal antes del nivel 12). */
export function autoLearn(rpg) {
    const build = buildList(rpg);
    const learned = [];
    let guard = 0;
    while (rpg.skillPoints > 0 && guard++ < 300) {
        let pick = null;
        // 1) la primera habilidad de la build aún no aprendida (con prerrequisitos)
        for (const k of build) {
            if (rpg.skills[k]) continue;
            const path = pathTo(rpg, k);
            const step = path.find((p) => !rpg.skills[p] && canLearn(rpg, p).ok);
            if (step) {
                pick = step;
                break;
            }
        }
        // 2) si no, repartir entre las aprendidas: la de menor nivel (prioridad en empate)
        if (!pick) {
            let best = Infinity;
            const sup = currentPath(rpg)?.support || [];
            build.forEach((k, i) => {
                if (!rpg.skills[k] || !canLearn(rpg, k).ok) return;
                if (sup.includes(k)) return; // las de apoyo se quedan en 1 punto
                const score = rpg.skills[k] + i * 0.3;
                if (score < best) {
                    best = score;
                    pick = k;
                }
            });
        }
        if (!pick) pick = Object.keys(rpg.skills).find((k) => canLearn(rpg, k).ok);
        if (!pick) break;
        learn(rpg, pick);
        learned.push(pick);
    }
    fillSlots(rpg);
    rpg.recompute();
    rpg.game?.syncSkillWeapons?.();
    return learned;
}

/** Prerrequisitos necesarios (en orden) para llegar a una habilidad. */
function pathTo(rpg, key, seen = new Set()) {
    if (seen.has(key)) return [];
    seen.add(key);
    const info = skillInfo(rpg.classId, key);
    if (!info) return [];
    let out = [];
    for (const r of info.reqs) if (!rpg.skills[r]) out = out.concat(pathTo(rpg, r, seen));
    out.push(key);
    return out;
}

/** Suma de modificadores de pasivas equipadas y del aura activa. */
// efectos al golpear de los objetos (d2hit.js lo registra; evita importación circular)
let onHitHook = null;
export function setOnHitHook(fn) {
    onHitHook = fn;
}

/** Nivel efectivo de una habilidad: puntos + bonificaciones de objetos (+todas, +clase, +pestaña, +habilidad). */
export function effLevel(rpg, key, mods = rpg.mods) {
    const L = rpg.skills?.[key] || 0;
    if (!L) return 0;
    const info = skillInfo(rpg.classId, key);
    return L + skillBonus(mods, rpg.classId, key, info?.page, SKILL_DB[key]?.el);
}

/** Auras que dan los objetos (Perspicacia: Meditación, Infinito: Convicción…). */
export function itemAuraMods(mods) {
    for (const k of Object.keys(mods)) {
        if (!k.startsWith('aura:')) continue;
        const db = SKILL_DB[k.slice(5)];
        const L = Math.max(1, Math.round(mods[k] * 0.5));
        if (db?.mods) for (const [m, v] of Object.entries(db.mods)) {
            const key = m === 'dmgPct' ? 'damagePct' : m;
            mods[key] = (mods[key] || 0) + lv(v, L);
        }
    }
}

export function skillMods(rpg, mods) {
    const add = (src, L, f = 1) => {
        for (const [m, v] of Object.entries(src)) {
            const key = m === 'dmgPct' ? 'damagePct' : m;
            mods[key] = (mods[key] || 0) + lv(v, L) * f;
        }
    };
    const on = new Set(rpg.passive);
    if (rpg.spirit) on.add(rpg.spirit);
    // pasivas "libres" del camino (gritos, transformación…): siempre activas
    for (const k of currentPath(rpg)?.free || []) if (rpg.skills[k] && SKILL_DB[k]?.k === 'passive') on.add(k);
    for (const k of on) {
        const db = SKILL_DB[k];
        // un aura en casilla pasiva (apoyo del Paladín) funciona al 50 %
        if (db?.mods) add(db.mods, effLevel(rpg, k, mods) || 1, db.k === 'aura' ? 0.5 : 1);
    }
    if (rpg.aura) {
        const db = SKILL_DB[rpg.aura];
        if (db?.mods) add(db.mods, effLevel(rpg, rpg.aura, mods) || 1);
    }
    if (rpg.aura2 && rpg.aura2 !== rpg.aura) {
        const db = SKILL_DB[rpg.aura2];
        if (db?.mods) add(db.mods, effLevel(rpg, rpg.aura2, mods) || 1, 0.5);
    }
    itemAuraMods(mods);
}

/** Transformación activa (Hombre lobo): token del sprite o null. */
export function transformOf(rpg) {
    for (const k of currentPath(rpg)?.free || []) {
        const db = SKILL_DB[k];
        if (db?.transform && rpg.skills[k]) return db.transform;
    }
    return null;
}

/** Bonificación por sinergia: +4% por cada nivel de otras habilidades de la misma pestaña y elemento. */
function synergy(rpg, key) {
    const info = skillInfo(rpg.classId, key);
    const el = SKILL_DB[key]?.el;
    if (!info || !el) return 1;
    let lv2 = 0;
    for (const [k, L] of Object.entries(rpg.skills)) {
        if (k === key) continue;
        const i2 = skillInfo(rpg.classId, k);
        if (i2 && i2.page === info.page && SKILL_DB[k]?.el === el) lv2 += L;
    }
    return 1 + 0.04 * lv2;
}

// ------------------------------------------------------------------ lanzamiento
/** Daño final de una habilidad. */
function skillDamage(game, key, L, base) {
    const p = game.player;
    const db = SKILL_DB[key];
    const rpg = game.rpg;
    let d = base * p.getDamageMult() * synergy(rpg, key) * storyD2Ratio(game, key, L);
    const em = rpg?.mods?.[EL_MOD[db.el]] || 0;
    d *= 1 + em;
    if (db.el === 'phys') d *= p.getPhysMult(db.k === 'proj'); // arcos/jabalinas: Destreza; cuerpo a cuerpo: Fuerza
    return d;
}

function nearestEnemy(game, x, y, r) {
    return game.spatial.findNearestEnemy(x, y, r) || null;
}

function hitEnemy(game, e, dmg, db, opts = {}) {
    if (!e || e.hp <= 0) return;
    const p = game.player;
    // ataques físicos del héroe: índice de ataque contra defensa (los hechizos no fallan)
    if (db.el === 'phys' && !db.alwaysHit && !opts.noRoll && !opts.quiet && !playerHits(game, e)) return;
    let d = dmg;
    let color = EL_COLOR[db.el] || '#fff';
    if (!opts.noCrit && Math.random() < p.getCritChance()) {
        d *= 2;
        color = '#ffee44';
    }
    const hp0 = e.hp;
    const pierce = game.rpg?.mods?.['pierce_' + (db.el === 'poison' ? 'pois' : db.el)] || 0;
    e.takeDamage(d, { el: db.el, noSplash: opts.noSplash, pierce });
    if (!opts.quiet && !opts.noProc) onHitHook?.(game, e, db.el === 'phys' || !db.el);
    if (game.save?.settings?.damageNumbers !== false && !opts.quiet) {
        // número real tras resistencias; «Inmune» si no le hace nada (como en D2)
        const real = Math.max(0, hp0 - e.hp);
        if (e._immuneT > 0 && real <= 0) {
            if (!e._immTxt || game.gameTime - e._immTxt > 1.2) {
                e._immTxt = game.gameTime;
                game.createFloatingText('Inmune', e.x, e.y - 26, '#c7b377');
            }
        } else game.createFloatingText(Math.round(real || d), e.x, e.y - 26, color);
    }
    const L = opts.L || 1;
    if (db.slow) e.applyStatus?.({ slow: db.slow, dur: 2 });
    if (db.freeze) e.applyStatus?.({ freeze: db.freeze });
    if (db.stun) e.applyStatus?.({ stun: db.stun });
    if (db.poison) e.applyStatus?.({ poison: lv(db.poison, L) * p.getDamageMult(), dur: 3 });
    if (db.burn) e.applyStatus?.({ burn: db.burn * L, dur: 2 });
    if (db.knock && opts.from) {
        const dx = e.x - opts.from.x;
        const dy = e.y - opts.from.y;
        const dd = Math.hypot(dx, dy) || 1;
        e.applyStatus?.({ knockX: (dx / dd) * db.knock * 6, knockY: (dy / dd) * db.knock * 6 });
    }
    const pv = game.rpg?.mods?.poisonOnHit;
    if (pv && db.el === 'phys') e.applyStatus?.({ poison: pv, dur: 2 });
}

/** Lanza la habilidad `key` (nivel L). origin: {x,y} para centinelas/invocaciones. Devuelve false si no hay objetivo. */
export function castSkill(game, key, L, origin = null) {
    const db = SKILL_DB[key];
    if (!db) return false;
    const p = game.player;
    const o = origin || { x: p.x, y: p.y };
    const fromHero = !origin;
    // coste real de D2 (skills.txt); las auras y pasivas no pasan por aquí
    const mana = manaCost(key, L) ?? (db.mana ? db.mana * (1 + (L - 1) * 0.05) : 0);
    // sin maná no se busca objetivo (se comprueba antes: ahorra trabajo cada fotograma)
    if (fromHero && mana && p.maxMana > 0 && p.mana < mana) return 'nomana';
    const range = db.range || 480;
    const needsTarget = ['proj', 'chain', 'strike', 'rain', 'zone', 'curse', 'sentry'].includes(db.k);
    const target = nearestEnemy(game, o.x, o.y, db.k === 'strike' ? (db.range || 100) + 30 : range * p.getAreaMult());
    if (needsTarget && !target && !db.aroundSelf) return false;
    // no repetir una maldición sobre quien ya la tiene (ahorra maná)
    if (db.k === 'curse' && target && target.st?.curseT > 1.5) return false;
    // explosiones de cadáveres solo si hay enemigos cerca de algún cadáver
    if (db.k === 'blast' && db.corpses && !game.corpses.some((c) => !c.raised && game.spatial.queryRect(c.x, c.y, 90).length)) return false;
    const ok = runSkill(game, key, L, db, o, target, fromHero);
    // el maná solo se gasta si la habilidad hizo algo
    if (ok && fromHero && mana && p.maxMana > 0) p.mana -= mana;
    return ok;
}

function runSkill(game, key, L, db, o, target, fromHero) {
    const p = game.player;
    const sfx = (ev, v = 0.45) => ev && game.sfx?.play(ev, v, 0.08);
    switch (db.k) {
        case 'proj':
            fireProj(game, key, L, db, o, target, fromHero);
            sfx(db.sfx);
            break;
        case 'chain':
            fireChain(game, key, L, db, o, target);
            sfx(db.sfx);
            break;
        case 'rain':
            fireRain(game, key, L, db, target || p);
            sfx(db.sfx);
            break;
        case 'zone':
            fireZone(game, key, L, db, o, target);
            sfx(db.sfx);
            break;
        case 'blast':
            if (!fireBlast(game, key, L, db, o)) return false;
            sfx(db.sfx, 0.6);
            break;
        case 'strike':
            fireStrikeSkill(game, key, L, db, target);
            sfx(db.sfx, 0.5);
            break;
        case 'summon':
            if (!fireSummonSkill(game, key, L, db)) return false;
            sfx('raise', 0.5);
            break;
        case 'sentry':
            if (!placeSentry(game, key, L, db, target)) return false;
            sfx('trap', 0.4);
            break;
        case 'curse':
            fireCurse(game, key, L, db, target);
            sfx('curse', 0.4);
            break;
        default:
            return false;
    }
    return true;
}

// ---- proyectiles
function fireProj(game, key, L, db, o, target, fromHero) {
    const p = game.player;
    // cantidad de proyectiles como en D2 (skills.txt), con tope para no saturar
    const count = Math.min(db.countCap || 99, Math.floor(lv(db.count || [1, 0], L)));
    const dmg = skillDamage(game, key, L, lv(db.dmg, L));
    const oy = fromHero ? o.y - 30 : o.y - 20;
    let base = target ? Math.atan2(target.y - oy, target.x - o.x) : Math.random() * Math.PI * 2;
    // 0.8.1: con `arc` el abanico total es fijo (pocos proyectiles bien separados, muchos en un cono denso)
    const spread = ((db.arc && count > 1 ? db.arc / (count - 1) : db.spread || 8) * Math.PI) / 180;
    const range = (db.range || 480) * p.getAreaMult();
    if (db.lob && target) {
        game.d2Missiles.push(new SkillBomb(game, key, L, db, o.x, oy, target.x, target.y, dmg));
        return;
    }
    // 0.8.2: chorro continuo (Infierno, Ráfaga ártica, Furia de cuchillas) como al canalizar en D2
    if (db.stream) {
        game.d2Missiles.push(new SkillStream(game, key, L, db, o, fromHero, dmg, range));
        return;
    }
    const targets = db.each ? game.spatial.queryRect(o.x, o.y, range).filter((e) => Math.hypot(e.x - o.x, e.y - o.y) < range).slice(0, count) : null;
    for (let i = 0; i < count; i++) {
        let a;
        if (db.nova) a = (i / count) * Math.PI * 2;
        else if (targets && targets[i]) a = Math.atan2(targets[i].y - oy, targets[i].x - o.x);
        else a = base + (i - (count - 1) / 2) * spread;
        game.d2Missiles.push(new SkillMissile(game, key, L, db, o.x, oy, a, dmg, range));
    }
}

/** 0.8.2: emite un proyectil cada `stream.every` s durante `stream.dur` s hacia el enemigo más cercano. */
class SkillStream {
    constructor(game, key, L, db, o, fromHero, dmg, range) {
        Object.assign(this, { key, L, db, o: { x: o.x, y: o.y }, fromHero, dmg, range, t: 0, next: 0, shouldRemove: false });
    }
    update(dt, game) {
        this.t += dt;
        const { dur, every } = this.db.stream;
        while (this.next <= this.t && this.next < dur) {
            this.next += every;
            const p = game.player;
            const ox = this.fromHero ? p.x : this.o.x;
            const oy = this.fromHero ? p.y - 30 : this.o.y - 20;
            const tgt = nearestEnemy(game, ox, oy, this.range);
            if (!tgt) continue;
            // un poco de vaivén para que parezca un chorro y no una línea
            const a = Math.atan2(tgt.y - oy, tgt.x - ox) + (Math.random() - 0.5) * (((this.db.spread || 6) * Math.PI) / 180);
            game.d2Missiles.push(new SkillMissile(game, this.key, this.L, this.db, ox, oy, a, this.dmg, this.range));
        }
        if (this.t >= dur) this.shouldRemove = true;
    }
    render() {}
}

export class SkillMissile {
    constructor(game, key, L, db, x, y, ang, dmg, range) {
        this.key = key;
        this.L = L;
        this.db = db;
        this.x = x;
        this.y = y;
        this.ox = x;
        this.oy = y;
        this.ang = ang;
        this.speed = db.speed || 500;
        this.vx = Math.cos(ang) * this.speed;
        this.vy = Math.sin(ang) * this.speed;
        this.dmg = dmg;
        this.range = range;
        this.dist = 0;
        this.t = 0;
        this.hit = new Set();
        const pierceBonus = game.rpg?.mods?.pierceChance || 0;
        this.pierce = db.pierce || Math.random() < pierceBonus;
        this.shouldRemove = false;
        this.anim = new Animator('missiles', db.mis);
        this.anim.play('all');
        this.anim.face(this.vx, this.vy);
        this.emitT = 0;
        this.trailD = 0;
        this.spiralR = 10;
    }

    update(dt, game) {
        const db = this.db;
        this.t += dt;
        this.anim.update(dt);
        if (db.spiral) {
            // Martillo Bendito: espiral alrededor del héroe
            const p = game.player;
            this.spiralR += 70 * dt;
            this.ang += (3.2 * dt * 160) / Math.max(60, this.spiralR);
            this.x = p.x + Math.cos(this.ang) * this.spiralR;
            this.y = p.y - 30 + Math.sin(this.ang) * this.spiralR * 0.8;
            if (this.t > 2.4) this.shouldRemove = true;
        } else {
            if (db.homing && this.hit.size === 0) {
                const tg = nearestEnemy(game, this.x, this.y + 30, 500);
                if (tg) {
                    const ta = Math.atan2(tg.y - 30 - this.y, tg.x - this.x);
                    let d = ta - this.ang;
                    while (d > Math.PI) d -= Math.PI * 2;
                    while (d < -Math.PI) d += Math.PI * 2;
                    this.ang += d * Math.min(1, 7 * dt);
                }
            }
            if (db.wobble) this.ang += (Math.random() - 0.5) * 6 * dt;
            this.vx = Math.cos(this.ang) * this.speed;
            this.vy = Math.sin(this.ang) * this.speed;
            this.x += this.vx * dt;
            this.y += this.vy * dt;
            this.dist += this.speed * dt;
            this.anim.face(this.vx, this.vy);
            if (this.dist > this.range) {
                this._end(game);
                return;
            }
        }
        // Orbe Helado: suelta saetas a su paso
        if (db.emit) {
            this.emitT -= dt;
            if (this.emitT <= 0) {
                this.emitT = db.emitRate || 0.08;
                const a = this.t * 9;
                const sub = { ...db, mis: db.emit, emit: null, pierce: false, speed: 420, range: 200 };
                game.d2Missiles.push(new SkillMissile(game, this.key, this.L, sub, this.x, this.y, a, this.dmg * 0.6, 200));
            }
        }
        // estela (Tormenta de fuego, Roca fundida)
        if (db.trail) {
            this.trailD += this.speed * dt;
            if (this.trailD > 34) {
                this.trailD = 0;
                game.d2Zones.push(new SkillZone(game, this.key, this.L, { ...db, zone: db.trail }, this.x, this.y + 30, 2.2, this.dmg * 0.4, 28));
            }
        }
        for (const e of game.spatial.queryRect(this.x, this.y + 30, 40)) {
            if (this.hit.has(e)) continue;
            if (Math.hypot(e.x - this.x, e.y - (this.y + 30)) < e.size + 12) {
                this.hit.add(e);
                this._impact(game, e);
                if (!this.pierce) {
                    this.shouldRemove = true;
                    return;
                }
            }
        }
    }

    _impact(game, e) {
        const db = this.db;
        hitEnemy(game, e, this.dmg, db, { L: this.L, from: { x: this.x, y: this.y + 30 } });
        if (db.hit) game.spawnFx(db.hit, e.x, e.y - 10, { scale: db.explode ? db.explode / 55 : 1 });
        if (db.explode) {
            for (const o of game.spatial.queryRect(e.x, e.y, db.explode)) {
                if (o !== e && Math.hypot(o.x - e.x, o.y - e.y) < db.explode + o.size) {
                    hitEnemy(game, o, this.dmg * 0.7, db, { L: this.L, noSplash: true, quiet: true });
                }
            }
            game.sfx?.play('explode', 0.35, 0.1);
        }
        if (db.zone) game.d2Zones.push(new SkillZone(game, this.key, this.L, db, e.x, e.y, db.zoneDur || 2, this.dmg * 0.25, 45));
        if (db.chainOnHit) chainFrom(game, this.key, this.L, db, e, Math.min(db.chainCap || 99, Math.floor(lv(db.chainOnHit, this.L))), this.dmg * 0.6);
        game.sfx?.play(EL_HIT[db.el], 0.3, 0.08);
    }

    _end(game) {
        this.shouldRemove = true;
        if (this.db.explode && this.db.hit) game.spawnFx(this.db.hit, this.x, this.y + 20, { scale: 1 });
    }

    render(ctx) {
        if (!this.anim.draw(ctx, this.x, this.y, { scale: 1.1 })) {
            ctx.fillStyle = EL_COLOR[this.db.el] || '#fff';
            ctx.beginPath();
            ctx.arc(this.x, this.y, 5, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

const EL_HIT = { fire: 'fire_hit', cold: 'cold_hit', ltng: 'zap_hit', pois: 'pois_hit', mag: 'hit_blunt', phys: 'hit_sword' };

/** Proyectil en parábola (bomba de la Asesina). */
class SkillBomb {
    constructor(game, key, L, db, x, y, tx, ty, dmg) {
        Object.assign(this, { key, L, db, sx: x, sy: y, tx, ty, dmg, t: 0, dur: 0.45, x, y, shouldRemove: false });
        this.anim = new Animator('missiles', db.mis);
        this.anim.play('all');
    }
    update(dt, game) {
        this.t += dt;
        this.anim.update(dt);
        const k = Math.min(1, this.t / this.dur);
        this.x = this.sx + (this.tx - this.sx) * k;
        this.y = this.sy + (this.ty - this.sy) * k - Math.sin(k * Math.PI) * 70;
        if (k < 1) return;
        this.shouldRemove = true;
        const r = (this.db.explode || 70) * game.player.getAreaMult();
        for (const e of game.spatial.queryRect(this.tx, this.ty, r)) {
            if (Math.hypot(e.x - this.tx, e.y - this.ty) < r + e.size) hitEnemy(game, e, this.dmg, this.db, { L: this.L, noSplash: true });
        }
        if (this.db.hit) game.spawnFx(this.db.hit, this.tx, this.ty, { scale: r / 55 });
        game.sfx?.play('explode', 0.5, 0.1);
        game.shake?.(0.06);
    }
    render(ctx) {
        this.anim.draw(ctx, this.x, this.y, { scale: 1.6 });
    }
}

// ---- relámpagos en cadena
function fireChain(game, key, L, db, o, target) {
    const dmg = skillDamage(game, key, L, lv(db.dmg, L));
    if (db.fromSky) {
        // Puño de los Cielos: rayo desde el cielo + saetas sagradas alrededor
        game.d2Bolts.push(new LightningFx([{ x: target.x + 10, y: target.y - 420 }, { x: target.x, y: target.y - 20 }], '#fff6c8'));
        hitEnemy(game, target, dmg, db, { L });
        const n = Math.floor(lv(db.bolts || [6, 0], L));
        const sub = { ...db, k: 'proj', mis: db.boltMis, el: 'mag', pierce: true, speed: 420, range: 220 };
        for (let i = 0; i < n; i++) {
            game.d2Missiles.push(new SkillMissile(game, key, L, sub, target.x, target.y - 20, (i / n) * Math.PI * 2, dmg * 0.35, 220));
        }
        game.shake?.(0.1);
        return;
    }
    if (db.line) {
        // Relámpago: atraviesa todo en línea recta
        const a = Math.atan2(target.y - o.y, target.x - o.x);
        const len = (db.range || 500) * game.player.getAreaMult();
        const ex = o.x + Math.cos(a) * len;
        const ey = o.y + Math.sin(a) * len;
        game.d2Bolts.push(new LightningFx([{ x: o.x, y: o.y - 35 }, { x: ex, y: ey - 35 }], '#d8ecff'));
        for (const e of game.enemies) {
            const t = ((e.x - o.x) * Math.cos(a) + (e.y - o.y) * Math.sin(a));
            if (t < 0 || t > len) continue;
            const px = o.x + Math.cos(a) * t;
            const py = o.y + Math.sin(a) * t;
            if (Math.hypot(e.x - px, e.y - py) < e.size + 16) hitEnemy(game, e, dmg, db, { L });
        }
        return;
    }
    game.d2Bolts.push(new LightningFx([{ x: o.x, y: o.y - 35 }, { x: target.x, y: target.y - 25 }], '#d8ecff'));
    hitEnemy(game, target, dmg, db, { L });
    chainFrom(game, key, L, db, target, Math.floor(lv(db.jumps || [0, 0], L)), dmg * 0.85);
}

function chainFrom(game, key, L, db, from, jumps, dmg) {
    const hit = new Set([from]);
    let cur = from;
    for (let j = 0; j < jumps; j++) {
        let best = null;
        let bd = 220;
        for (const e of game.spatial.queryRect(cur.x, cur.y, 220)) {
            if (hit.has(e)) continue;
            const d = Math.hypot(e.x - cur.x, e.y - cur.y);
            if (d < bd) {
                bd = d;
                best = e;
            }
        }
        if (!best) break;
        game.d2Bolts.push(new LightningFx([{ x: cur.x, y: cur.y - 25 }, { x: best.x, y: best.y - 25 }], '#d8ecff'));
        hitEnemy(game, best, dmg, db, { L, noSplash: true });
        hit.add(best);
        cur = best;
        dmg *= 0.9;
    }
}

/** Rayo dibujado (zigzag) que dura un instante. */
export class LightningFx {
    constructor(pts, color) {
        this.pts = pts;
        this.color = color;
        this.t = 0;
        this.life = 0.22;
        this.shouldRemove = false;
        this.seed = Math.random() * 1000;
    }
    update(dt) {
        this.t += dt;
        if (this.t > this.life) this.shouldRemove = true;
    }
    render(ctx) {
        const k = 1 - this.t / this.life;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let pass = 0; pass < 2; pass++) {
            ctx.strokeStyle = pass ? `rgba(255,255,255,${k})` : this.color;
            ctx.globalAlpha = pass ? 1 : 0.6 * k;
            ctx.lineWidth = pass ? 1.6 : 6;
            ctx.beginPath();
            for (let i = 0; i < this.pts.length - 1; i++) {
                const a = this.pts[i];
                const b = this.pts[i + 1];
                const segs = Math.max(4, Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / 22));
                ctx.moveTo(a.x, a.y);
                for (let s = 1; s <= segs; s++) {
                    const t = s / segs;
                    const j = s === segs ? 0 : (Math.sin(this.seed + s * 12.9 + this.t * 60) * 12);
                    ctx.lineTo(a.x + (b.x - a.x) * t + j, a.y + (b.y - a.y) * t + j * 0.5);
                }
            }
            ctx.stroke();
        }
        ctx.restore();
    }
}

// ---- lluvia del cielo
function fireRain(game, key, L, db, target) {
    const dmg = skillDamage(game, key, L, lv(db.dmg, L));
    const p = game.player;
    const center = db.aroundSelf ? p : target;
    const n = db.shards ? Math.floor(lv(db.shards, L)) : 1;
    const over = db.over || 0;
    for (let i = 0; i < n; i++) {
        const spread = db.shards ? (db.aroundSelf ? 260 : 110) : 0;
        const x = center.x + (Math.random() - 0.5) * spread * 2;
        const y = center.y + (Math.random() - 0.5) * spread * 1.4;
        game.d2Missiles.push(new SkyStrike(game, key, L, db, x, y, (over * i) / n + (db.delay || 0.35), dmg));
    }
}

class SkyStrike {
    constructor(game, key, L, db, x, y, delay, dmg) {
        Object.assign(this, { key, L, db, x, y, delay, dmg, t: 0, shouldRemove: false });
        this.fall = db.mis ? new Animator('missiles', db.mis) : null;
        this.fall?.play('all');
        if (db.mark) game.spawnFx(db.mark, x, y, { scale: 1 });
    }
    update(dt, game) {
        this.t += dt;
        this.fall?.update(dt);
        if (this.t < this.delay) return;
        this.shouldRemove = true;
        const db = this.db;
        const r = (db.radius || 60) * game.player.getAreaMult();
        if (db.bolt) game.d2Bolts.push(new LightningFx([{ x: this.x + 15, y: this.y - 460 }, { x: this.x, y: this.y - 10 }], '#d8ecff'));
        for (const e of game.spatial.queryRect(this.x, this.y, r)) {
            if (Math.hypot(e.x - this.x, e.y - this.y) < r + e.size) hitEnemy(game, e, this.dmg, db, { L: this.L, noSplash: true, quiet: !!db.shards });
        }
        if (db.hit) game.spawnFx(db.hit, this.x, this.y, { scale: r / 50 });
        else if (db.mis && !db.shards) game.spawnFx(db.mis, this.x, this.y, { scale: 1.4 });
        if (db.zone) game.d2Zones.push(new SkillZone(game, this.key, this.L, db, this.x, this.y, db.zoneDur || 2, this.dmg * 0.2, r * 0.6));
        if (!db.shards) game.shake?.(0.08);
    }
    render(ctx) {
        if (!this.fall || this.t > this.delay) return;
        // el proyectil cae desde arriba durante el retardo
        const k = this.t / this.delay;
        const h = (1 - k) * 380;
        this.fall.draw(ctx, this.x + h * 0.25, this.y - h, { scale: 1.3 });
    }
}

/**
 * 0.79: Red de conmoción (Asesina) como en D2: lanza unas púas («shock field in air», las abrojos de la
 * Asesina) que caen alrededor del enemigo y se convierten en una red de rayos en el suelo («shock field on
 * ground»). Antes usaba el Rayo cargado de la Hechicera.
 */
class WebThrow {
    constructor(game, key, L, db, fx, fy, tx, ty, dmg, delay) {
        Object.assign(this, { key, L, db, fx, fy, tx, ty, dmg, t: -delay, dur: 0.38, shouldRemove: false });
        this.anim = new Animator('missiles', db.air);
        this.anim.play('all');
        this.anim.dirVec = { x: tx - fx, y: ty - fy };
    }
    update(dt, game) {
        this.t += dt;
        this.anim.update(dt);
        if (this.t < this.dur) return;
        this.shouldRemove = true;
        game.d2Zones.push(new SkillZone(game, this.key, this.L, this.db, this.tx, this.ty, this.db.zoneDur, this.dmg, 34, 0.35));
    }
    render(ctx) {
        if (this.t < 0) return;
        const k = this.t / this.dur;
        const x = this.fx + (this.tx - this.fx) * k;
        const y = this.fy + (this.ty - this.fy) * k - Math.sin(k * Math.PI) * 70;
        this.anim.draw(ctx, x, y, { scale: 1.4 });
    }
}

// ---- zonas en el suelo
function fireZone(game, key, L, db, o, target) {
    const dmg = skillDamage(game, key, L, lv(db.dmg, L));
    if (db.web) {
        const n = Math.max(1, Math.floor(lv(db.web, L)));
        const base = Math.atan2(target.y - o.y, target.x - o.x);
        for (let i = 0; i < n; i++) {
            // en abanico alrededor del enemigo, como las púas de D2
            const a = base + (i - (n - 1) / 2) * 0.5;
            const d = 24 + (i % 2) * 26;
            game.d2Zones.push(new WebThrow(game, key, L, db, o.x, o.y - 30, target.x + Math.cos(a) * d, target.y + Math.sin(a) * d, dmg, i * 0.05));
        }
        return;
    }
    if (db.wall) {
        // Muro de fuego: perpendicular a la dirección del enemigo
        const a = Math.atan2(target.y - o.y, target.x - o.x) + Math.PI / 2;
        for (let i = 0; i < db.wall; i++) {
            const t = (i - (db.wall - 1) / 2) * 34;
            game.d2Zones.push(new SkillZone(game, key, L, db, target.x + Math.cos(a) * t, target.y + Math.sin(a) * t, db.zoneDur, dmg, 26));
        }
        return;
    }
    game.d2Zones.push(new SkillZone(game, key, L, db, target.x, target.y, db.zoneDur, dmg, db.radius || 60, db.every));
}

const POIS_TINT = 'hue-rotate(-55deg) saturate(1.5)';

export class SkillZone {
    constructor(game, key, L, db, x, y, dur, dmg, radius, every = 0.5) {
        Object.assign(this, { key, L, db, x, y, dur, dmg, radius, every, t: 0, tick: 0, shouldRemove: false });
        this.anim = db.zone ? new Animator('missiles', db.zone) : null;
        this.anim?.play('all');
        if (this.anim) this.anim.t = Math.random();
    }
    update(dt, game) {
        this.t += dt;
        this.anim?.update(dt);
        this.tick -= dt;
        if (this.tick <= 0) {
            this.tick = this.every;
            for (const e of game.spatial.queryRect(this.x, this.y, this.radius)) {
                if (Math.hypot(e.x - this.x, e.y - this.y) < this.radius + e.size) {
                    hitEnemy(game, e, this.dmg * this.every * 2, this.db, { L: this.L, noSplash: true, quiet: true, noCrit: true });
                }
            }
        }
        if (this.t > this.dur) this.shouldRemove = true;
    }
    render(ctx) {
        // 0.78: las nubes (Jabalina venenosa / de plaga) se disipan poco a poco en vez de quedarse como una
        // «llama» quieta hasta desaparecer de golpe; más pequeñas y del verde del veneno de D2
        const left = 1 - this.t / this.dur;
        const a = this.db.el === 'pois' ? Math.max(0, Math.min(1, this.t / 0.25)) * (0.25 + 0.6 * left) : Math.min(1, (this.dur - this.t) / 0.4);
        const sc = (this.radius > 50 ? Math.min(1.6, this.radius / 45) : 1) * (this.db.el === 'pois' ? 0.7 + 0.5 * (1 - left) : 1);
        this.anim?.draw(ctx, this.x, this.y, { alpha: a, scale: sc, filter: this.db.el === 'pois' ? POIS_TINT : undefined });
    }
}

// ---- ondas alrededor del héroe
function fireBlast(game, key, L, db, o) {
    const p = game.player;
    const r = lv(db.radius || [150, 0], L) * p.getAreaMult();
    if (db.corpses) {
        // Explosión de cadáveres / Explosión venenosa: los cadáveres cercanos estallan
        const n = Math.floor(lv(db.corpses, L));
        const list = game.corpses.filter((c) => !c.raised && Math.hypot(c.x - p.x, c.y - p.y) < 380).slice(0, n);
        if (!list.length) return false;
        for (const c of list) {
            c.raised = true;
            c.life = Math.min(c.life, 0.3);
            const base = db.pctMaxHp ? (c.maxHp || 40) * lv(db.pctMaxHp, L) : lv(db.dmg, L);
            const dmg = skillDamage(game, key, L, base);
            for (const e of game.spatial.queryRect(c.x, c.y, r)) {
                if (Math.hypot(e.x - c.x, e.y - c.y) < r + e.size) hitEnemy(game, e, dmg, db, { L, noSplash: true });
            }
            if (db.fx) game.spawnFx(db.fx, c.x, c.y, { scale: r / 60 });
        }
        game.shake?.(0.1);
        return true;
    }
    const list = game.spatial.queryRect(p.x, p.y, r).filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < r + e.size);
    if (!list.length) return false;
    const dmg = db.dmg ? skillDamage(game, key, L, lv(db.dmg, L)) : 0;
    for (const e of list) {
        if (db.pctHp) hitEnemy(game, e, Math.max(1, e.hp * lv(db.pctHp, L)), db, { L, noSplash: true, noCrit: true });
        else if (dmg) hitEnemy(game, e, dmg, db, { L, noSplash: true, from: p });
        else hitEnemy(game, e, 0.01, db, { L, noSplash: true, quiet: true, from: p });
        if (db.weaken) e.applyStatus?.({ weaken: lv(db.weaken, L), dur: db.dur || 5 });
        if (db.slow && db.dur) e.applyStatus?.({ slow: db.slow, dur: db.dur });
    }
    if (db.fx) game.spawnFx(db.fx, p.x, p.y, { scale: r / 90 });
    if (db.ring) game.ringFx?.(p.x, p.y, r, db.ring);
    return true;
}

// ---- golpes especiales
function fireStrikeSkill(game, key, L, db, target) {
    const p = game.player;
    const basic = p.weapons[0];
    // 1.0: en la Historia, como D2: el arma equipada por el % de la habilidad (sin subir con el nivel del personaje)
    const baseDmg = (game.world?.d2 && game.rpg?.d2WeaponBase ? game.rpg.d2WeaponBase() : 14 * (1 + (p.level - 1) * 0.05)) * lv(db.mult, L);
    let dmg = skillDamage(game, key, L, baseDmg);
    if (db.stack) {
        // 0.8.2: Destrozar (D2): cada golpe seguido suma +20 % de daño (hasta `stack`); se pierde a los 4 s
        const st = (game._stack ||= {});
        const now = game.gameTime || 0;
        const cur = st[key] && now - st[key].t < 4 ? st[key].n : 0;
        dmg *= 1 + 0.2 * cur;
        st[key] = { n: Math.min(db.stack, cur + 1), t: now };
    }
    // 0.8.2: los golpes pueden subir con el nivel ([base, por nivel]), con tope (Celo: 2 → 5 como en D2)
    const hits = Math.min(db.hitsCap || 99, Math.floor(lv(db.hits || 1, L)));
    const range = (db.range || 100) * p.getAreaMult();
    const ang = Math.atan2(target.y - p.y, target.x - p.x);
    p.anim?.face(target.x - p.x, target.y - p.y);
    for (let h = 0; h < hits; h++) {
        setTimeout(() => {
            if (game.state !== 'playing' && game.state !== undefined && game.state !== 'levelup') return;
            const half = db.spin ? Math.PI : (110 * Math.PI) / 360;
            const a0 = db.spin ? ang + h * 1.2 : ang;
            for (const e of game.spatial.queryRect(p.x, p.y, range + 30)) {
                const dx = e.x - p.x;
                const dy = e.y - p.y;
                if (Math.hypot(dx, dy) > range + e.size) continue;
                let da = Math.atan2(dy, dx) - a0;
                while (da > Math.PI) da -= Math.PI * 2;
                while (da < -Math.PI) da += Math.PI * 2;
                if (Math.abs(da) > half) continue;
                hitEnemy(game, e, dmg, db, { L, from: p });
                if (db.lifeSteal && !db.charge) p.heal(dmg * db.lifeSteal); // Cobra: roba al liberar la carga
            }
            game.slashFx?.(p.x, p.y - 30, a0, range, !!db.spin);
            if (db.spin) p.anim?.face(Math.cos(a0), Math.sin(a0));
        }, h * (db.spin ? 90 : 110));
    }
    if (db.selfHit) p.hp = Math.max(1, p.hp - p.maxHp * db.selfHit * 0.2);
    if (db.charge) {
        // 0.8.2: golpe de carga de la Asesina (D2): suma una carga (hasta 3); el efecto sale al rematar
        const rpg = game.rpg;
        const ch = rpg ? (rpg.maCharges ||= {}) : {};
        ch[key] = Math.min(3, (ch[key] || 0) + 1);
        const hasFinisher = rpg?.active?.some((k) => SKILL_DB[k]?.finisher);
        // sin remate equipado, las cargas salen solas al llegar a 3 (que nunca se pierdan)
        if (!hasFinisher && ch[key] >= 3) releaseCharges(game, target);
    } else {
        strikeEffects(game, key, L, db, target, dmg, 1);
        if (db.finisher) releaseCharges(game, target); // remate: libera todas las cargas
    }
    p.anim?.play(p.caster ? 'sc' : 'a1', true, 1.8);
}

/** Efectos especiales de un golpe (ráfagas, cadenas, rayos…). `k` = cargas liberadas (0.8.2), multiplica el efecto. */
function strikeEffects(game, key, L, db, target, dmg, k) {
    const p = game.player;
    // ráfagas elementales (Puños de Fuego, Hojas de Hielo, Golpe del Fénix…)
    if (db.elemBurst) {
        const bd = skillDamage(game, key, L, lv(db.burstDmg || [10, 3], L)) * k;
        const br = (db.burstRadius || 60) * p.getAreaMult() * (k > 1 ? 1 + (k - 1) * 0.15 : 1);
        const fx = db.elemBurst[(Math.random() * db.elemBurst.length) | 0];
        game.spawnFx(fx, target.x, target.y - 10, { scale: br / 55 });
        for (const e of game.spatial.queryRect(target.x, target.y, br)) {
            if (Math.hypot(e.x - target.x, e.y - target.y) < br + e.size) hitEnemy(game, e, bd, db, { L, noSplash: true, quiet: true });
        }
    }
    // Golpe de rayo: el impacto salta en cadena a los enemigos cercanos
    if (db.chainAfter) {
        const sub = { ...db, k: 'chain', dmg: db.chainDmg || [12, 4], jumps: db.chainAfter, range: 260 };
        fireChain(game, key, L, sub, target, target);
    }
    // Rabia: el veneno se contagia a los que están cerca
    if (db.spreadPoison) {
        for (const e of game.spatial.queryRect(target.x, target.y, db.spreadPoison)) {
            if (e !== target && Math.hypot(e.x - target.x, e.y - target.y) < db.spreadPoison) hitEnemy(game, e, dmg * 0.25, db, { L, noSplash: true, quiet: true });
        }
    }
    if (db.bolts) {
        const n = Math.min(24, Math.floor(lv(db.bolts, L)) * k);
        const sub = { ...db, k: 'proj', mis: db.boltMis, speed: 320, wobble: true, pierce: false, range: 260 };
        for (let i = 0; i < n; i++) {
            game.d2Missiles.push(new SkillMissile(game, key, L, sub, target.x, target.y - 25, (i / n) * Math.PI * 2, dmg * 0.4, 260));
        }
    }
}

const CHARGE_COLOR = { 'Tiger Strike': '#ff5030', 'Cobra Strike': '#40d040', 'Fists of Fire': '#ff9020', 'Claws of Thunder': '#80c0ff', 'Blades of Ice': '#a0f0ff', 'Royal Strike': '#ffd040' };

/** 0.8.2: libera las cargas de la Asesina sobre el objetivo: cada habilidad aplica su efecto × sus cargas. */
function releaseCharges(game, target) {
    const rpg = game.rpg;
    const ch = rpg?.maCharges;
    if (!ch || !target) return;
    const p = game.player;
    for (const [k, n] of Object.entries(ch)) {
        if (!n) continue;
        const sdb = SKILL_DB[k];
        const Lk = Math.max(1, effLevel(rpg, k) || rpg.skills?.[k] || 1);
        const base = skillDamage(game, k, Lk, 14 * (1 + (p.level - 1) * 0.05) * lv(sdb.mult, Lk));
        // Golpe del tigre: daño extra por carga; Golpe de cobra: robo de vida por carga
        if (k === 'Tiger Strike') hitEnemy(game, target, base * 0.5 * n, sdb, { L: Lk, noSplash: true });
        if (sdb.lifeSteal) p.heal(base * sdb.lifeSteal * n);
        strikeEffects(game, k, Lk, sdb, target, base, n);
    }
    rpg.maCharges = {};
}

/** Orbes de cargas sobre la Asesina (como en D2). */
export function drawCharges(ctx, game) {
    const ch = game.rpg?.maCharges;
    const p = game.player;
    if (!ch || !p) return;
    const list = Object.entries(ch).filter(([, n]) => n > 0);
    if (!list.length) return;
    let i = 0;
    const total = list.reduce((a, [, n]) => a + n, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [k, n] of list) {
        for (let j = 0; j < n; j++, i++) {
            const a = (i / total) * Math.PI * 2 + performance.now() / 600;
            const x = p.x + Math.cos(a) * 18;
            const y = p.y - 95 + Math.sin(a) * 6;
            ctx.fillStyle = CHARGE_COLOR[k] || '#ffffff';
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();
}


// ---- invocaciones
function fireSummonSkill(game, key, L, db) {
    const p = game.player;
    const max = Math.min(db.maxCap || 99, Math.max(1, Math.floor(lv(db.max, L))));
    // 0.8.2: como en D2, un solo gólem a la vez: invocar otro tipo retira el anterior
    if (db.golem) for (const m of game.minions) if (m.skill !== key && SKILL_DB[m.skill]?.golem) m.dead = true;
    const mine = game.minions.filter((m) => m.skill === key);
    if (mine.length >= max) {
        // ya están todos: curar a los heridos
        for (const m of mine) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.15);
        return false;
    }
    let x = p.x + (Math.random() - 0.5) * 80;
    let y = p.y + 40;
    if (db.corpse) {
        let best = null;
        let bd = 400;
        for (const c of game.corpses) {
            if (c.raised) continue;
            const d = Math.hypot(c.x - p.x, c.y - p.y);
            if (d < bd) {
                bd = d;
                best = c;
            }
        }
        if (!best) return false;
        if (db.revive && (!best.map || best.typeId?.startsWith('b_'))) return false; // a los jefes no se les revive
        best.raised = true;
        best.life = Math.min(best.life, 0.4);
        x = best.x;
        y = best.y;
    }
    const boost = 1 + (game.rpg?.mods?.minionPct || 0);
    // Revivir: el monstruo muerto vuelve como aliado con su propio aspecto
    const revived = db.revive ? game.corpses.find((c) => c.raised && c.x === x && c.y === y) : null;
    const tok = revived ? revived.map.tok : db.tok;
    const m = new Minion(tok, x, y, {
        hp: lv(db.hp, L) * boost,
        damage: lv(db.dmg, L) * boost * p.getDamageMult(),
        speed: db.speed,
        hitSfx: 'hit_sword',
        kindRoot: db.chars ? 'chars' : 'monsters'
    });
    m.skill = key;
    m.scale = db.scale || 1;
    m.tint = db.tint || null;
    if (revived) {
        m.scale = revived.map.scale || 1;
        m.tint = 'saturate(0.5) brightness(1.25)';
        m.ttl = db.ttl || 180; // 0.8.2: tres minutos, como en D2
    }
    m.ranged = db.ranged || null;
    m.burnAura = db.burnAura ? lv(db.burnAura, L) : 0;
    m.slowHit = db.slowHit || 0;
    m.L = L;
    game.minions.push(m);
    game.spawnFx('spark', x, y - 20, { scale: 2 });
    return true;
}

// ---- centinelas (trampas, hidra)
const TRAP_MAX = 5;
function placeSentry(game, key, L, db, target) {
    // 0.8.2: como en D2, hasta 5 trampas a la vez de cualquier tipo; la sexta reemplaza a la más vieja
    const live = game.sentries.filter((s) => s.life > 0 && SKILL_DB[s.key]?.k === 'sentry' && SKILL_DB[s.key]?.tok === 'lg');
    const max = db.tok === 'lg' ? TRAP_MAX : Math.max(1, Math.floor(lv(db.max, L)));
    const mine = db.tok === 'lg' ? live : game.sentries.filter((s) => s.key === key);
    if (mine.length >= max) mine[0].life = 0; // reemplaza la más vieja
    const p = game.player;
    const x = p.x + (target.x - p.x) * 0.5 + (Math.random() - 0.5) * 40;
    const y = p.y + (target.y - p.y) * 0.5 + (Math.random() - 0.5) * 30;
    game.sentries.push(new Sentry(game, key, L, db, x, y));
    return true;
}

export class Sentry {
    constructor(game, key, L, db, x, y) {
        Object.assign(this, { key, L, db, x, y, life: db.life, cd: 0.3, shouldRemove: false });
        this.anim = new Animator('monsters', db.tok);
        this.anim.play('nu');
    }
    update(dt, game) {
        this.life -= dt;
        this.anim.update(dt);
        this.cd -= dt;
        if (this.cd <= 0) {
            this.cd = this.db.rate;
            const sub = this.db.shoot;
            const sdb = SKILL_DB[sub];
            if (sdb) {
                const prev = sdb.dmg;
                const tmp = { ...sdb, dmg: this.db.dmg, mana: 0 };
                SKILL_DB.__tmp = tmp;
                castSkill(game, '__tmp', this.L, { x: this.x, y: this.y });
                delete SKILL_DB.__tmp;
                void prev;
            }
            if (this.db.corpseBoom) {
                const c = game.corpses.find((cc) => !cc.raised && Math.hypot(cc.x - this.x, cc.y - this.y) < 260);
                if (c) {
                    c.raised = true;
                    c.life = 0.3;
                    const dmg = (c.maxHp || 40) * 0.4;
                    for (const e of game.spatial.queryRect(c.x, c.y, 90)) {
                        if (Math.hypot(e.x - c.x, e.y - c.y) < 90) e.takeDamage(dmg, { el: 'fire', noSplash: true });
                    }
                    game.spawnFx('corpseexplosion', c.x, c.y, { scale: 1.4 });
                }
            }
        }
        if (this.life <= 0) this.shouldRemove = true;
    }
    render(ctx) {
        drawShadow(ctx, this.x, this.y, 14);
        if (!this.anim.draw(ctx, this.x, this.y, { alpha: Math.min(1, this.life) })) {
            ctx.fillStyle = '#c8a040';
            ctx.fillRect(this.x - 6, this.y - 18, 12, 18);
        }
    }
}

// ---- maldiciones
function fireCurse(game, key, L, db, target) {
    const r = lv(db.radius, L) * game.player.getAreaMult();
    const st = { dur: db.dur || 5, curseTint: db.tint || '#c03030' };
    if (db.amp) st.amp = lv(db.amp, L);
    if (db.weaken) st.weaken = lv(db.weaken, L);
    if (db.reflect) st.reflect = lv(db.reflect, L);
    if (db.tap) st.tap = lv(db.tap, L);
    if (db.elemAmp) st.elemAmp = lv(db.elemAmp, L);
    if (db.slow) st.slow = db.slow;
    for (const e of game.spatial.queryRect(target.x, target.y, r)) {
        if (Math.hypot(e.x - target.x, e.y - target.y) < r + e.size) e.applyStatus?.({ ...st });
    }
    if (db.mis) game.spawnFx(db.mis, target.x, target.y - 30, { scale: r / 70 });
}

// ------------------------------------------------------------------ auras
/** Pulsos del aura del Paladín (Fuego Sagrado, Escarcha Sagrada…). */
export function tickAura(game, dt) {
    const rpg = game.rpg;
    const p = game.player;
    if (!rpg?.aura || !p) return;
    const db = SKILL_DB[rpg.aura];
    const L = rpg.skills[rpg.aura] || 1;
    if (db.pulse) {
        game._auraT = (game._auraT || 0) - dt;
        if (game._auraT <= 0) {
            game._auraT = db.pulse.every || 1;
            const r = lv(db.pulse.radius, L) * p.getAreaMult();
            const dmg = skillDamage(game, rpg.aura, L, lv(db.pulse.dmg, L));
            const pdb = { el: db.pulse.el, slow: db.pulse.slow, knock: db.pulse.knock };
            let fx = 0;
            for (const e of game.spatial.queryRect(p.x, p.y, r)) {
                if (Math.hypot(e.x - p.x, e.y - p.y) >= r + e.size) continue;
                hitEnemy(game, e, dmg, pdb, { L, noSplash: true, quiet: true, from: p });
                // 1.0: el impacto original del aura sobre cada enemigo (Fuego sagrado, Choque sagrado…), con tope
                if (db.pulse.hitFx && fx++ < 8) game.spawnFx(db.pulse.hitFx, e.x, e.y - 20, { scale: 1 });
            }
            game.ringFx?.(p.x, p.y, r, EL_COLOR[db.pulse.el]);
        }
    }
    if (db.redeem) {
        game._redeemT = (game._redeemT || 0) - dt;
        if (game._redeemT <= 0) {
            game._redeemT = 0.8;
            const c = game.corpses.find((cc) => !cc.raised && Math.hypot(cc.x - p.x, cc.y - p.y) < 220);
            if (c && Math.random() < lv(db.redeem, L) * 2) {
                c.raised = true;
                c.life = 0.3;
                p.heal(p.maxHp * 0.04);
                p.mana = Math.min(p.maxMana, p.mana + p.maxMana * 0.04);
                game.spawnFx('spark', c.x, c.y - 10, { scale: 2 });
            }
        }
    }
}

/** Overlays del aura activa (trasero, delantero) */
export function auraOverlays(rpg) {
    const db = rpg?.aura ? SKILL_DB[rpg.aura] : null;
    if (!db) return null;
    return { back: db.over, front: db.front || null, tint: db.tint || null };
}
