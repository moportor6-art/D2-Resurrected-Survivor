// 0.78: hechizos (talismanes) como en D2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../src/entities.js';
import { RpgState } from '../src/rpg.js';
import { RPG } from '../src/rpg-data.js';
import { generateItem, generateUniqueCharm } from '../src/rpg-items.js';

function hero(classId = 'sorceress', level = 60) {
    const p = new Player(0, 0);
    const rpg = new RpgState({ classId, stash: new Array(RPG.STASH_SIZE).fill(null), rng: () => 0.5 });
    rpg.attach(p);
    for (let i = 1; i < level; i++) p.gainExp(p.expToNext + 1);
    return rpg;
}

test('los hechizos funcionan desde la mochila sin tope', () => {
    const rpg = hero();
    const before = rpg.mods.maxMana || 0;
    for (let i = 0; i < 10; i++) {
        const c = generateItem({ ilvl: 40, slot: 'charm', allow: (b) => b.code === 'cm1' });
        c.props = [['mana', '', 5]];
        c.req = 1;
        rpg._put('bag', c);
    }
    rpg.recompute();
    assert.equal((rpg.mods.maxMana || 0) - before, 50);
});

test('de cada hechizo único solo cuenta uno, y la Antorcha es de tu clase', () => {
    const rpg = hero('sorceress');
    const a = generateUniqueCharm(60, () => 0.5, 'sorceress', 'Annihilus');
    const b = generateUniqueCharm(60, () => 0.5, 'sorceress', 'Annihilus');
    rpg._put('bag', a);
    rpg.recompute();
    const one = rpg.mods.allSkills || 0;
    rpg._put('bag', b);
    rpg.recompute();
    assert.equal(rpg.mods.allSkills || 0, one);
    const t = generateUniqueCharm(60, () => 0.5, 'sorceress', 'Hellfire Torch');
    assert.ok(t.props.some((p) => p[0] === 'sor' && p[2] === 3));
});
