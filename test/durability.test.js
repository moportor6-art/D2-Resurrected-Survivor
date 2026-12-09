import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RpgState, ensureDur, DUR_MULT } from '../src/rpg.js';
import { generateItem } from '../src/rpg-items.js';
import { D2DUR } from '../src/d2dur-data.js';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };

test('durabilidad: la de D2 ×DUR_MULT; las joyas no tienen', () => {
    const sw = generateItem({ ilvl: 5, code: 'ssd', rarity: 'normal', rng: () => 0.5 });
    ensureDur(sw);
    assert.equal(sw.maxDur, D2DUR.ssd * DUR_MULT);
    assert.equal(sw.dur, sw.maxDur);
    const ring = generateItem({ ilvl: 5, code: 'rin', rarity: 'magic', rng: () => 0.5 });
    ensureDur(ring);
    assert.equal(ring.maxDur, 0);
});

test('solo se gasta en la Historia; roto no cuenta; reparar lo deja nuevo', () => {
    const r = new RpgState({ classId: 'barbarian', starter: true });
    r.gold = 100000;
    const w = (r.equip.weapon = generateItem({ ilvl: 1, code: 'ssd', rarity: 'normal', rng: () => 0.5 }));
    w.req = 1;
    ensureDur(w);
    const rnd = Math.random;
    Math.random = () => 0;
    try {
        r.wear('weapon');
        assert.equal(w.dur, w.maxDur); // Survivor: sin desgaste
        r.game = { world: {}, hud: null };
        w.dur = 1;
        r.wear('weapon');
        assert.equal(w.dur, 0);
        assert.equal(r.isActive(w), false);
        assert.ok(r.repairCost() > 0);
        assert.ok(r.repairAll().ok);
        assert.equal(w.dur, w.maxDur);
        assert.equal(r.isActive(w), true);
    } finally {
        Math.random = rnd;
    }
});
