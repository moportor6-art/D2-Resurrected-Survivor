import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MLVL, baseLevel, playerRes, monsterLevel, ACT_MLVL, ACT_TIME } from '../src/d2rules.js';

const rpg = { mods: { res_fire: 0.75 } };

test('0.83: Pesadilla −40 % e Infierno −100 % de resistencias', () => {
    Object.assign(MLVL, { act: 0, diff: 0, t0: 0 });
    assert.equal(playerRes(rpg, 'fire'), 0.75);
    MLVL.diff = 1;
    assert.ok(Math.abs(playerRes(rpg, 'fire') - 0.35) < 1e-9);
    MLVL.diff = 2;
    assert.ok(Math.abs(playerRes(rpg, 'fire') + 0.25) < 1e-9);
    Object.assign(MLVL, { diff: 0 });
});

test('0.95: el nivel de monstruo recorre el rango del acto en ~30 min', () => {
    for (const [d, a] of [[0, 0], [0, 4], [1, 2], [2, 4]]) {
        Object.assign(MLVL, { act: a, diff: d, t0: 1000 });
        const [lo, hi] = ACT_MLVL[d][a];
        assert.equal(baseLevel(1000), lo);
        assert.equal(baseLevel(1000 + 900 * ACT_TIME), hi);
        assert.ok(baseLevel(1000 + 900) < hi || lo === hi); // a los 15 min aún no ha llegado al tope
        assert.equal(baseLevel(5000), hi);
    }
    Object.assign(MLVL, { act: 4, diff: 0, t0: 0 });
    assert.equal(monsterLevel({ boss: true, _boss: { final: true } }, 0), 48); // Baal en Normal
    Object.assign(MLVL, { act: 0, diff: 0, t0: 0 });
});
