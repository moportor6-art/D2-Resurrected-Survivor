import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { VILLAINS, injectVillainTrees, unlockVillainsFor, villainUnlocked, baseClass } from '../src/d2villains.js';
import { CLASSES } from '../src/rpg-data.js';
import { SKILL_DB } from '../src/d2skilldb.js';

test('0.96: cada villano tiene clase, sprite y todas sus habilidades en el árbol', () => {
    const tree = injectVillainTrees(JSON.parse(readFileSync('assets/d2/skills/tree.json', 'utf8')));
    for (const [id, v] of Object.entries(VILLAINS)) {
        assert.ok(CLASSES[id]?.villain, id);
        assert.ok(CLASSES[baseClass(id)], id);
        assert.ok(existsSync(`assets/d2sd/monsters/${v.tok}/sprite.json`), `${id}: sprite ${v.tok}`);
        assert.equal(tree[id].skills.length, v.skills.length, `${id}: falta alguna habilidad en el árbol`);
        for (const k of v.skills) assert.ok(SKILL_DB[k], `${id}: ${k}`);
    }
});

test('0.96: vencer a un jefe desbloquea su villano (y el mercenario del acto)', () => {
    const save = {};
    assert.deepEqual(unlockVillainsFor(save, 'b_andariel').sort(), ['Andariel', 'Pícara'].sort());
    assert.ok(villainUnlocked(save, 'v_andariel') && villainUnlocked(save, 'm_rogue'));
    assert.equal(villainUnlocked(save, 'v_duriel'), false);
    assert.deepEqual(unlockVillainsFor(save, 'b_andariel'), []);
});
