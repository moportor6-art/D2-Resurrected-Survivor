/**
 * Reglas de combate de D2 (0.5.1): índice de ataque contra defensa, bloqueo,
 * resistencias elementales y nivel de monstruo.
 *
 *  Probabilidad de acertar = 2 · AR/(AR+DEF) · nivelAtacante/(nivelAtacante+nivelDefensor)
 *  limitada entre 5 % y 95 % (como en D2). Los hechizos no usan esta tirada.
 */

/** Bono de índice de ataque por clase (D2: "ToHitFactor" de charstats). */
const CLASS_AR = { amazon: 5, assassin: 15, barbarian: 20, necromancer: -10, paladin: 20, sorceress: -15, druid: 5 };

export const RES_CAP = 0.75;
export const ELEMENTS = ['fire', 'cold', 'ltng', 'pois'];
export const EL_NAME = { fire: 'Fuego', cold: 'Frío', ltng: 'Rayo', pois: 'Veneno' };

export function hitChance(ar, def, alvl, dlvl) {
    const c = 2 * (ar / Math.max(1, ar + def)) * (alvl / Math.max(1, alvl + dlvl));
    return Math.max(0.05, Math.min(0.95, c));
}

/** Índice de ataque del héroe. (Hasta que llegue el equipo, +10 por nivel hace de arma.) */
export function playerAR(rpg, level) {
    const dex = rpg?.attrs?.dex ?? 20;
    const base = dex * 5 - 35 + (CLASS_AR[rpg?.classId] || 0) + 10 * (level - 1) + (rpg?.mods?.attackRating || 0);
    return Math.max(1, base * (1 + (rpg?.mods?.arPct || 0)));
}

/** Defensa del héroe: armadura + Destreza/4 (+3 por nivel en lugar de la armadura que llegará con el equipo). */
export function playerDefense(rpg, level) {
    const dex = rpg?.attrs?.dex ?? 20;
    return 2 + (rpg?.mods?.armor || 0) * 4 + dex / 4 + 3 * (level - 1);
}

/** Probabilidad de bloqueo (D2: bloqueo · (Destreza−15)/(nivel·2), máx. 75 %). */
export function playerBlock(rpg, level) {
    const b = rpg?.mods?.blockPct || 0;
    if (b <= 0) return 0;
    const dex = rpg?.attrs?.dex ?? 20;
    return Math.max(0, Math.min(0.75, (b * Math.max(5, dex - 15)) / Math.max(2, level * 2) * 2.2));
}

/** Resistencia del héroe a un elemento (0..0,75). */
export function playerRes(rpg, el) {
    const m = rpg?.mods || {};
    // 0.83: Pesadilla −40 %, Infierno −100 % (como D2 LoD)
    const v = (m['res_' + el] || 0) + (m.resAll || 0) + (DIFFS[MLVL.diff]?.resPen || 0);
    return Math.max(-1, Math.min(RES_CAP, v));
}

/** 0.83: niveles de monstruo de cada acto [mínimo, máximo] por dificultad (como D2). */
export const ACT_MLVL = [
    [[1, 14], [14, 24], [24, 33], [33, 40], [40, 48]], // Normal
    [[36, 45], [45, 54], [54, 62], [62, 66], [66, 72]], // Pesadilla
    [[67, 75], [75, 82], [82, 85], [85, 88], [88, 95]] // Infierno
];
/** Dificultades de D2: penalización de resistencias y extra de resistencia de los monstruos. */
export const DIFFS = [
    { id: 'normal', name: 'Normal', resPen: 0, monRes: 0 },
    { id: 'nightmare', name: 'Pesadilla', resPen: -0.4, monRes: 25 },
    { id: 'hell', name: 'Infierno', resPen: -1, monRes: 60 }
];
/** 0.95: cada mapa (acto) del Survivor dura 30 min en vez de 15: zonas, jefes y subida de nivel se estiran ×2. */
export const ACT_TIME = 2;
/** Estado de la partida: acto, dificultad y segundo en que empezó el acto (lo fija d2act1). */
export const MLVL = { act: 0, diff: 0, t0: 0 };
export function baseLevel(gameTime) {
    const [lo, hi] = (ACT_MLVL[MLVL.diff] || ACT_MLVL[0])[MLVL.act] || ACT_MLVL[0][0];
    // sube a lo largo del acto (~30 min) dentro de su rango
    const k = Math.max(0, Math.min(1, (gameTime - MLVL.t0) / (900 * ACT_TIME)));
    return Math.round(lo + (hi - lo) * k);
}

/** Nivel de un monstruo (crece con el tiempo de partida dentro del rango del acto; élites +2/+3). */
export function monsterLevel(e, gameTime) {
    if (e._mlvl === undefined) {
        let l = baseLevel(gameTime);
        if (e._elite === 'champion') l += 2;
        else if (e._elite === 'unique' || e._elite === 'minion') l += 3;
        if (e.boss) l = Math.max(l, e._boss?.final ? (MLVL.act || MLVL.diff ? ACT_MLVL[MLVL.diff][MLVL.act][1] : 12) : l + 2);
        e._mlvl = l;
    }
    return e._mlvl;
}

export function monsterDefense(e, gameTime) {
    const l = monsterLevel(e, gameTime);
    let d = e._ac ?? 6 + l * 6; // 0.93: en la Historia, la defensa de D2 (monstats × MonLvl)
    if (e._elite === 'champion') d *= 1.2;
    if (e._elite === 'unique' || e.boss) d *= 1.5;
    if (e.dr) d *= 1.5; // Piel de piedra
    return d;
}

export function monsterAR(e, gameTime) {
    const l = monsterLevel(e, gameTime);
    if (e._th !== undefined) return e._th * (e._elite ? 1.2 : 1); // 0.93: acierto de D2 en la Historia
    return 15 + l * 12 * (e._elite ? 1.2 : 1);
}

/** Tirada de acierto del héroe contra un monstruo (ataques físicos). Muestra "Fallo" si falla. */
export function playerHits(game, e) {
    const p = game.player;
    if (!p || !game.rpg || !e) return true;
    const t = game.gameTime || 0;
    const ch = hitChance(playerAR(game.rpg, p.level), monsterDefense(e, t), p.level, monsterLevel(e, t));
    if (Math.random() < ch) return true;
    const now = performance.now();
    if (!e._missT || now - e._missT > 450) {
        e._missT = now;
        game.createFloatingText?.('Fallo', e.x, e.y - 30, '#9a9a9a');
    }
    return false;
}

/** ¿El golpe físico de un monstruo alcanza al héroe? Devuelve 'hit' | 'miss' | 'block'. */
export function monsterHits(game, e) {
    const p = game.player;
    const rpg = game.rpg;
    if (!p || !rpg) return 'hit';
    const t = game.gameTime || 0;
    const ml = e ? monsterLevel(e, t) : baseLevel(t);
    const ar = e ? monsterAR(e, t) : 15 + ml * 12;
    if (Math.random() >= hitChance(ar, playerDefense(rpg, p.level), ml, p.level)) return 'miss';
    if (Math.random() < playerBlock(rpg, p.level)) return 'block';
    return 'hit';
}
