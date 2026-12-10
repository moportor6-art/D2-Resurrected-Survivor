import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSafe, writeSafe } from '../src/safestore.js';

const mem = (cap = Infinity) => {
    const m = new Map();
    return {
        m,
        getItem: (k) => (m.has(k) ? m.get(k) : null),
        setItem(k, v) {
            const size = [...m].reduce((a, [kk, vv]) => a + (kk === k ? 0 : vv.length), 0) + v.length;
            if (size > cap) throw new Error('quota');
            m.set(k, String(v));
        },
        removeItem: (k) => m.delete(k)
    };
};

test('guarda copia de la versión anterior y la recupera si la principal se daña', () => {
    const s = mem();
    assert.ok(writeSafe(s, 'k', [1]));
    assert.ok(writeSafe(s, 'k', [1, 2]));
    assert.equal(s.getItem('k.bak'), '[1]');
    s.setItem('k', '[1, 2'); // dañada (escritura cortada)
    assert.deepEqual(readSafe(s, 'k', Array.isArray), [1]);
    // una principal dañada no pisa la copia buena
    writeSafe(s, 'k', [3]);
    assert.equal(s.getItem('k.bak'), '[1]');
    assert.deepEqual(readSafe(s, 'k', Array.isArray), [3]);
});

test('sin espacio: sacrifica la copia y guarda lo nuevo', () => {
    const s = mem(30);
    writeSafe(s, 'k', 'a'.repeat(10));
    assert.ok(writeSafe(s, 'k', 'b'.repeat(16)));
    assert.equal(JSON.parse(s.getItem('k')), 'b'.repeat(16));
});
