// 0.85: doble arma como D2 (Asesina: dos garras; Bárbaro: dos armas a una mano, mandobles a una mano)
import test from 'node:test';
import assert from 'node:assert/strict';
import { RpgState } from '../src/rpg.js';
import { generateStarterWeapon } from '../src/rpg-items.js';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const give = (r, id) => {
    const it = generateStarterWeapon(id);
    it.req = 1;
    it.reqStr = it.reqDex = 0;
    return r.equipFromBag(r._put('bag', it));
};

test('Asesina: dos katares, uno en cada mano', () => {
    const r = new RpgState({ classId: 'assassin', starter: true });
    assert.equal(give(r, 'katar').ok, true);
    assert.equal(r.equip.weapon?.name, 'Katar');
    assert.equal(r.equip.shield?.name, 'Katar');
    assert.equal(r.mods.dualWield, 1);
});

test('Bárbaro: dos hachas y mandoble a una mano con otra arma', () => {
    const r = new RpgState({ classId: 'barbarian', starter: true });
    assert.equal(give(r, 'hand_axe').ok, true);
    assert.ok(r.equip.shield, 'segunda hacha en la izquierda');
    assert.equal(give(r, 'two_hand_sword').ok, true);
    assert.ok(r.equip.weapon && r.equip.shield, 'el mandoble no obliga a soltar la otra arma');
});

test('Con las dos manos llenas se cambia la peor', () => {
    const r = new RpgState({ classId: 'barbarian', starter: true });
    give(r, 'hand_axe');
    r.equip.weapon.mods = { damagePct: 0.5 };
    r.equip.shield.mods = { damagePct: 0.01 };
    give(r, 'hand_axe');
    assert.equal(r.equip.weapon.mods.damagePct, 0.5, 'la buena sigue en la derecha');
});
