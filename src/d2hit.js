/**
 * Efectos de los objetos de D2 al golpear (0.65): daño elemental añadido a los
 * golpes físicos, golpe aplastante, heridas abiertas, ralentizar/congelar y
 * «probabilidad de lanzar habilidad» al golpear, al recibir golpe o al matar.
 */
import { castSkill, setOnHitHook } from './d2skills.js';
import { SKILL_DB } from './d2skilldb.js';

const ELS = ['fire', 'cold', 'ltng', 'mag'];

/** Llamar tras un golpe del héroe que acierta. `phys`: ataque físico (arma). */
export function onPlayerHit(game, e, phys) {
    const m = game.rpg?.mods;
    if (!m || !e || e.hp <= 0) return;
    if (phys) {
        // daño elemental del arma/anillos (Añade X-Y de daño de fuego…)
        for (const el of ELS) {
            const lo = m[el + 'DmgMin'] || 0;
            const hi = Math.max(lo, m[el + 'DmgMax'] || 0);
            if (hi <= 0) continue;
            const d = (lo + Math.random() * (hi - lo)) * 0.6 * (1 + (m[el + 'Pct'] || 0));
            e.takeDamage(d, { el, noSplash: true, pierce: m['pierce_' + el] || 0 });
            if (el === 'cold') e.applyStatus?.({ slow: 0.35, dur: 1.5 });
        }
        if (m.poisDmg > 0) {
            const len = Math.max(1, m.poisLen || 3);
            e.applyStatus?.({ poison: (m.poisDmg / len) * (1 + (m.poisPct || 0)), dur: len });
        }
        // golpe aplastante: ¼ de la vida actual (⅛ a los jefes)
        if (m.crushChance && Math.random() < m.crushChance) {
            const d = e.hp * (e.boss ? 0.125 : 0.25);
            e.takeDamage(d, { el: 'phys', noSplash: true });
            game.createFloatingText?.('Aplastante', e.x, e.y - 40, '#ffb060');
        }
        if (m.openWounds && Math.random() < m.openWounds) e.applyStatus?.({ bleed: 2 + (game.player?.level || 1) * 0.6, dur: 4 });
        if (m.slowOnHit) e.applyStatus?.({ slow: Math.min(0.5, m.slowOnHit), dur: 2 });
        if (m.freezeOnHit) e.applyStatus?.({ freeze: m.freezeOnHit });
    }
    proc(game, 'hit', e);
}

let lastProc = 0;
/** Lanza las habilidades «al golpear / recibir golpe / matar / subir nivel» de los objetos. */
export function proc(game, when, target) {
    const list = game.rpg?.procs;
    if (!list?.length) return;
    const now = game.gameTime || 0;
    if (now - lastProc < 0.2) return; // como mucho 5 por segundo
    for (const p of list) {
        if (p.when !== when && !(when === 'hit' && p.when === 'att')) continue;
        if (!SKILL_DB[p.skill] || Math.random() >= p.chance) continue;
        lastProc = now;
        const o = target && when !== 'gethit' ? { x: game.player.x, y: game.player.y } : { x: game.player.x, y: game.player.y };
        castSkill(game, p.skill, p.L, o);
        return;
    }
}

/** Lo llama main.js una vez cargado todo (evita el ciclo de importaciones). */
export function installHitHooks() {
    setOnHitHook(onPlayerHit);
}
