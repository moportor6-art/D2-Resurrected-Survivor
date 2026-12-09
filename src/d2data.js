/**
 * @module d2data
 * @description Datos de Diablo II por clase: vida/maná (CharStats.txt),
 * ataque inicial (esencia de la clase) y perfil de auto-reparto de atributos.
 *
 * LIFE_SCALE adapta la vida de D2 (50 en una Amazona de nivel 1) al daño de
 * las hordas de un survivor sin tocar las proporciones entre clases.
 */

export const D2 = {
    LIFE_SCALE: 2,
    // D2 regenera el maná completo en 120 s; en un survivor se lanza mucho
    // más a menudo, así que se acelera manteniendo la dependencia de Energía.
    MANA_REGEN_FULL_SECONDS: 70, // D2 ~120 s; más lento que antes para que la Energía importe
    // 0.77: los magos regeneran antes (aquí se lanza mucho más que en D2): segundos para llenar la barra
    MANA_REGEN_SECONDS: { sorceress: 45, necromancer: 50, druid: 55, assassin: 60, amazon: 65, paladin: 65, barbarian: 70 },
    // 0.77: cada punto de Energía por encima del inicial da además +1 % de regeneración de maná
    ENE_REGEN_PER_POINT: 0.01,
    ENE_REGEN_MAX: 1.5, // hasta +150 % (150 puntos de Energía)
    POTION_DURATION: 2.5, // la vida/maná de una poción entra poco a poco
    AUTO_PREFS_KEY: 'd2rs_auto_v1'
};

/**
 * Valores de CharStats.txt de D2: vida/maná iniciales, por nivel y por punto.
 * base = atributos iniciales (Fue/Des/Vit/Ene).
 */
export const D2CLASS = {
    amazon: {
        tok: 'am',
        base: { str: 20, dex: 25, vit: 20, ene: 15 },
        life: 50, lifeLvl: 2, lifeVit: 3,
        mana: 15, manaLvl: 1.5, manaEne: 1.5,
        starters: ['d2_arrow'],
        profile: { str: 0, dex: 45, vit: 40, ene: 15 },
        reqStr: 0
    },
    barbarian: {
        tok: 'ba',
        base: { str: 30, dex: 20, vit: 25, ene: 10 },
        life: 55, lifeLvl: 2, lifeVit: 4,
        mana: 10, manaLvl: 1, manaEne: 1,
        starters: ['d2_strike_ba'],
        profile: { str: 35, dex: 15, vit: 45, ene: 5 }
    },
    paladin: {
        tok: 'pa',
        base: { str: 25, dex: 20, vit: 25, ene: 15 },
        life: 55, lifeLvl: 2, lifeVit: 3,
        mana: 15, manaLvl: 1.5, manaEne: 1.5,
        starters: ['d2_strike_pa'],
        profile: { str: 25, dex: 20, vit: 45, ene: 10 }
    },
    assassin: {
        tok: 'ai',
        base: { str: 20, dex: 20, vit: 20, ene: 25 },
        life: 50, lifeLvl: 2, lifeVit: 3,
        mana: 25, manaLvl: 1.5, manaEne: 1.75,
        starters: ['d2_strike_ai'],
        profile: { str: 20, dex: 35, vit: 35, ene: 10 }
    },
    sorceress: {
        tok: 'so',
        base: { str: 10, dex: 25, vit: 10, ene: 35 },
        life: 40, lifeLvl: 1, lifeVit: 2,
        mana: 35, manaLvl: 2, manaEne: 2,
        starters: [],
        profile: { str: 0, dex: 0, vit: 50, ene: 50 }
    },
    necromancer: {
        tok: 'ne',
        base: { str: 15, dex: 25, vit: 15, ene: 25 },
        life: 45, lifeLvl: 1.5, lifeVit: 2,
        mana: 25, manaLvl: 2, manaEne: 2,
        starters: [],
        profile: { str: 0, dex: 0, vit: 55, ene: 45 }
    },
    druid: {
        tok: 'dz',
        base: { str: 15, dex: 20, vit: 25, ene: 20 },
        life: 55, lifeLvl: 1.5, lifeVit: 2,
        mana: 20, manaLvl: 2, manaEne: 2,
        starters: ['d2_strike_dz'],
        profile: { str: 15, dex: 15, vit: 45, ene: 25 }
    }
};

/** Golpe Devastador: % del daño que salpica y radio (crecen con el nivel). */
export function devastateStats(level) {
    return {
        pct: Math.min(0.45, 0.15 + 0.01 * (level - 1)),
        radius: Math.min(130, 70 + 2 * (level - 1))
    };
}

/** Vida y maná máximos de D2 (sin objetos ni pasivas). */
export function d2Pools(classId, level, attrs, lifeScale = D2.LIFE_SCALE) {
    const c = D2CLASS[classId];
    if (!c) return null;
    const life =
        c.life + (level - 1) * c.lifeLvl + Math.max(0, attrs.vit - c.base.vit) * c.lifeVit;
    const mana =
        c.mana + (level - 1) * c.manaLvl + Math.max(0, attrs.ene - c.base.ene) * c.manaEne;
    return { life: life * lifeScale, mana }; // 0.93: la Historia usa la vida de D2 tal cual (×1)
}

/**
 * Elige a qué atributo va el siguiente punto según el perfil de la clase.
 * Primero cubre requisitos de Fuerza/Destreza (objetos equipados o en la
 * mochila que pidan más de lo que tienes); después reparte por porcentaje.
 */
export function pickAutoStat(classId, alloc, attrs, reqs = {}, pathStats = null) {
    const c = D2CLASS[classId];
    if (!c) return 'vit';
    if (reqs.str && attrs.str < reqs.str) return 'str';
    if (reqs.dex && attrs.dex < reqs.dex) return 'dex';
    // el camino elegido manda (fracciones 0..1 → porcentaje)
    const prof = pathStats
        ? { str: pathStats.str * 100, dex: pathStats.dex * 100, vit: pathStats.vit * 100, ene: pathStats.ene * 100 }
        : c.profile;
    const total = alloc.str + alloc.dex + alloc.vit + alloc.ene + 1;
    let best = 'vit';
    let bestGap = -Infinity;
    for (const k of ['vit', 'dex', 'str', 'ene']) {
        const share = (prof[k] || 0) / 100;
        if (share <= 0) continue;
        const gap = share * total - alloc[k];
        if (gap > bestGap) {
            bestGap = gap;
            best = k;
        }
    }
    return best;
}

export function loadAutoPrefs() {
    try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(D2.AUTO_PREFS_KEY) : null;
        const p = raw ? JSON.parse(raw) : {};
        return { stats: p.stats !== false, skills: p.skills !== false };
    } catch {
        return { stats: true, skills: true };
    }
}

export function saveAutoPrefs(p) {
    try {
        localStorage.setItem(D2.AUTO_PREFS_KEY, JSON.stringify(p));
    } catch {
        /* sin almacenamiento */
    }
}

/**
 * 0.77: maná por segundo. Como en D2 depende del maná máximo (más maná, más regeneración),
 * pero cada clase llena la barra en un tiempo distinto (magos antes) y la Energía suma +1 % por punto.
 */
export function manaRegenRate(classId, maxMana, ene, regenPct = 0) {
    const secs = D2.MANA_REGEN_SECONDS[classId] || D2.MANA_REGEN_FULL_SECONDS;
    const base = D2CLASS[classId]?.base.ene ?? ene;
    const fromEne = Math.min(D2.ENE_REGEN_MAX, Math.max(0, ene - base) * D2.ENE_REGEN_PER_POINT);
    return (maxMana / secs) * (1 + regenPct + fromEne);
}
