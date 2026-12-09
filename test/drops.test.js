import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { _setDropsForTests, rollTC, quality } from '../src/d2drop.js';

_setDropsForTests(JSON.parse(readFileSync('assets/d2/data/drops.json', 'utf8')));
const many = (o, n = 4000) => {
    let items = 0, nothing = 0, gold = 0;
    const q = {};
    for (let i = 0; i < n; i++) {
        const l = rollTC(o);
        if (!l.length) nothing++;
        for (const d of l) {
            if (d.gold) gold++;
            else items++;
            if (d.q) q[d.q] = (q[d.q] || 0) + 1;
        }
    }
    return { items: items / n, nothing: nothing / n, gold: gold / n, q };
};

test('0.98: un zombi del Páramo casi nunca suelta nada; Andariel suelta un montón', () => {
    const z = many({ key: 'zombie', mlvl: 2 });
    assert.ok(z.nothing > 0.5 && z.nothing < 0.85, 'zombi: ' + z.nothing);
    const a = many({ key: 'b_andariel', boss: true, mlvl: 12 }, 500);
    assert.ok(a.items + a.gold > 3, 'Andariel: ' + (a.items + a.gold));
    const aq = many({ key: 'b_andariel', boss: true, quest: true, mlvl: 12 }, 500);
    const eq = (r) => Object.values(r.q).reduce((x, y) => x + y, 0);
    assert.ok(eq(aq) > eq(a), 'la de misión da más equipo');
});

test('0.98: la calidad sigue ItemRatio y el Hallazgo mágico la mejora', () => {
    const rate = (mf) => {
        let u = 0;
        for (let i = 0; i < 20000; i++) if (quality('hax', 30, mf) === 'unique') u++;
        return u / 20000;
    };
    const r0 = rate(0), r300 = rate(300);
    assert.ok(r0 > 0.001 && r0 < 0.05, 'único sin HM ' + r0);
    assert.ok(r300 > r0 * 1.5, 'con 300 % de HM más únicos ' + r300);
});

test('0.98: la clase de tesoro sube con el nivel del monstruo (más tarde, mejores bases)', () => {
    const D = JSON.parse(readFileSync('assets/d2/data/drops.json', 'utf8'));
    const avg = (o) => {
        let s = 0, n = 0;
        for (let i = 0; i < 3000; i++) for (const d of rollTC(o)) if (d.q && D.base[d.code]) (s += D.base[d.code][0]), n++;
        return s / Math.max(1, n);
    };
    assert.ok(avg({ key: 'zombie', mlvl: 70, diff: 2 }) > avg({ key: 'zombie', mlvl: 2 }) + 20);
});
