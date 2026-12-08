// 0.76: cambio de camino en los 7 personajes y sus 14 caminos.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Player } from '../src/entities.js';
import { RpgState } from '../src/rpg.js';
import { RPG } from '../src/rpg-data.js';
import { autoLearn, choosePath, loadTree, slotInfo } from '../src/d2skills.js';
import { PATHS, pathBuild, pathExcludes } from '../src/d2paths.js';
import { baseOf, canUseItem } from '../src/d2items.js';

globalThis.fetch = async (u) => ({ json: async () => JSON.parse(fs.readFileSync(new URL('../' + u.replace('./', ''), import.meta.url), 'utf8')) });
await loadTree();

function heroAt(classId, level) {
    const p = new Player(0, 0);
    const rpg = new RpgState({ classId, stash: new Array(RPG.STASH_SIZE).fill(null), rng: () => 0.5 });
    rpg.attach(p);
    rpg.auto.skills = true;
    for (let i = 1; i < level; i++) p.gainExp(p.expToNext + 1);
    autoLearn(rpg);
    return rpg;
}

for (const [cls, paths] of Object.entries(PATHS)) {
    for (const path of paths) {
        test(`camino ${cls}/${path.id}: borra todo, devuelve los puntos y llena las casillas`, () => {
            const rpg = heroAt(cls, 30);
            const spent = Object.entries(rpg.skills).reduce((a, [k, L]) => a + (rpg.essence.includes(k) ? L - 1 : L), 0) + rpg.skillPoints;
            choosePath(rpg, path.id);
            // todo lo anterior (activas y pasivas) se borró y se devolvieron los puntos
            assert.equal(rpg.skillPoints, spent);
            assert.deepEqual(rpg.passive, []);
            assert.deepEqual(rpg.active.filter((k) => !rpg.essence.includes(k)), []);
            autoLearn(rpg);
            const build = pathBuild(path);
            for (const k of [...rpg.active, ...rpg.passive]) {
                assert.ok(!pathExcludes(path.id, k), `${k} no es del camino`);
                assert.ok(build.includes(k) || rpg.essence.includes(k), `${k} equipada sin ser del camino`);
            }
            const s = slotInfo(rpg);
            assert.equal(s.activeUsed, s.activeMax, 'activas llenas');
            assert.equal(s.passiveUsed, s.passiveMax, 'pasivas llenas');
            // el arma del camino
            rpg.ensurePathGear();
            assert.ok(rpg.equip.weapon, 'lleva arma');
            assert.ok(canUseItem(rpg, rpg.equip.weapon), `${rpg.equip.weapon.name} sirve al camino`);
            if (rpg.equip.shield) assert.ok(canUseItem(rpg, rpg.equip.shield));
        });
    }
}

test('Lancera: el arco inicial va a la mochila y se equipa una jabalina', () => {
    const rpg = heroAt('amazon', 12);
    assert.equal(baseOf(rpg.equip.weapon).wtype, 'bow');
    choosePath(rpg, 'javazon');
    const r = rpg.ensurePathGear();
    assert.ok(['javelin', 'spear'].includes(baseOf(rpg.equip.weapon).wtype));
    assert.ok(r.removed.length === 1 && rpg.bag.some((it) => it && baseOf(it)?.wtype === 'bow'));
});
