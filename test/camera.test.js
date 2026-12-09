import { test } from 'node:test';
import assert from 'node:assert/strict';
import { camCenter, clampZoom, ZMIN, ZMAX } from '../src/d2camera.js';

test('0.975: cámara centrada y rígida sigue al héroe exacto; sin dt se coloca de golpe', () => {
    const st = {};
    const p = { x: 500, y: 300, mvx: 1, mvy: 0 };
    assert.deepEqual(camCenter(st, p, { look: false, follow: 'rigid' }, 0.016), [500, 300]);
    p.x = 520;
    assert.deepEqual(camCenter(st, p, { look: false, follow: 'rigid' }, 0.016), [520, 300]);
});

test('0.975: la adelantada mira hacia donde caminas y la suave se acerca poco a poco', () => {
    const st = {};
    const p = { x: 0, y: 0, mvx: 1, mvy: 0 };
    camCenter(st, p, { look: true, follow: 'smooth' }); // de golpe: ya adelantada
    assert.ok(st.cx > 50 && Math.abs(st.cy) < 1);
    p.x = 300;
    const [cx] = camCenter(st, p, { look: true, follow: 'smooth' }, 0.016);
    assert.ok(cx > st.lx && cx < 300 + st.lx, 'suave: aún no ha llegado');
    assert.equal(clampZoom(5), ZMAX);
    assert.equal(clampZoom(0.1), ZMIN);
});
