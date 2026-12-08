// 0.8.1: candado en los objetos — «Vender todo» y vender no tocan lo bloqueado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RpgState } from '../src/rpg.js';
import { RPG } from '../src/rpg-data.js';

const gear = (name) => ({ kind: 'gear', name, rarity: 'magic', slot: 'ring', affixes: [], socketed: [], mods: {}, req: 1, ilvl: 1, sockets: 0, w: 1, h: 1, price: 100 });

test('candado: Vender todo y vender respetan los objetos bloqueados', () => {
    const rpg = new RpgState({ classId: 'barbarian', stash: new Array(RPG.STASH_SIZE).fill(null), starter: false });
    rpg.bag[0] = gear('Anillo A');
    rpg.bag[1] = gear('Anillo B');
    assert.equal(rpg.toggleLock('bag', 0).locked, true);
    assert.equal(rpg.sell('bag', 0).ok, false);
    const r = rpg.sellAll(false);
    assert.equal(r.n, 1);
    assert.equal(rpg.bag[0].name, 'Anillo A');
    assert.equal(rpg.bag[1], null);
    assert.equal(rpg.toggleLock('bag', 0).locked, false);
    assert.equal(rpg.sell('bag', 0).ok, true);
});
