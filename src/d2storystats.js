/**
 * 0.93: dificultad del D2 original en el modo Historia. Los valores salen de los archivos de D2
 * (tools/d2/extract_story_stats.py): MonLvl.txt por nivel, monstats.txt por monstruo y Levels.txt por área.
 *
 *   vida   = MonLvl.HP[nivel] × (mín…máx de monstats) / 100
 *   daño   = MonLvl.DM[nivel] × (mín…máx de monstats) / 100
 *   defensa, acierto y experiencia igual, con sus columnas
 *
 * Nivel del monstruo = nivel del área según la dificultad (+2 campeones, +3 únicos y esbirros); los jefes con fila propia
 * (Andariel, Duriel, Mefisto…) usan su nivel de monstats. Los multiplicadores de campeones y únicos (×3 / ×6 vida…)
 * se conservan encima de estos valores. El Survivor no pasa por aquí.
 */
const URL = './assets/d2/data/story_stats.json';

let DATA = null;
export function loadStoryStats() {
    if (DATA || typeof fetch === 'undefined') return Promise.resolve(DATA);
    return fetch(URL)
        .then((r) => r.json())
        .then((d) => (DATA = d))
        .catch(() => null);
}
export const storyStatsReady = () => !!DATA;
export const _setStoryStatsForTests = (d) => (DATA = d);

const rnd = (a, b) => a + Math.random() * (b - a);

/** Nivel de los monstruos del área en esa dificultad (0 si el área no está en la tabla). */
export function areaLevel(area, diff) {
    return DATA?.areas[area]?.[diff] || 0;
}

/**
 * Valores de D2 de un monstruo. `key` = monstruo del juego (zombie, mummy…) o jefe (b_andariel);
 * `base` = familia para los jefes sin fila propia (Cuervo Sangriento usa la suya; la Condesa, la de su familia).
 */
export function d2Monster(key, base, area, diff, elite) {
    if (!DATA) return null;
    const row = DATA.mon[key] || DATA.mon[base];
    if (!row) return null;
    const own = !!DATA.mon[key] && key.startsWith('b_');
    let lvl = own ? row.lvl[diff] : areaLevel(area, diff);
    if (!lvl) return null;
    if (!own) lvl += elite === 'champion' ? 2 : elite === 'unique' || elite === 'minion' || elite === 'boss' ? 3 : 0;
    lvl = Math.max(1, Math.min(110, lvl));
    const L = DATA.lvl;
    const [h0, h1] = row.hp[diff];
    const [d0, d1] = row.dm[diff];
    return {
        lvl,
        hp: Math.max(1, Math.round((L.hp[diff][lvl] * rnd(h0, Math.max(h0, h1))) / 100)),
        dmgMin: Math.max(1, (L.dm[diff][lvl] * d0) / 100),
        dmgMax: Math.max(1, (L.dm[diff][lvl] * Math.max(d0, d1)) / 100),
        ac: Math.round((L.ac[diff][lvl] * row.ac[diff]) / 100),
        th: Math.round((L.th[diff][lvl] * row.th[diff]) / 100),
        xp: Math.round((L.xp[diff][lvl] * row.xp[diff]) / 100)
    };
}

/** Experiencia total de D2 para llegar a un nivel (experience.txt). */
export function d2ExpFor(level) {
    return DATA?.exp?.[level] ?? null;
}
