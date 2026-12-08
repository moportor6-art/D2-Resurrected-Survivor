/**
 * 0.77: menú de pausa y de opciones como el de Diablo II.
 *
 * Usa la fuente original de los menús de D2 (font42, dorada) y el pentagrama
 * giratorio (pentspin) a ambos lados de la opción señalada, igual que al pulsar
 * Esc en el juego original:
 *
 *      OPCIONES
 *      SALIR DE LA PARTIDA
 *      VOLVER A LA PARTIDA
 *
 * Opciones → Vídeo / Pociones automáticas / Botín / Menú anterior.
 * «Menú anterior» queda abajo, en el mismo sitio que «Volver a la partida»,
 * así un toque de más nunca cae sobre «Salir».
 */
import { safeTap } from './d2confirm.js';

const DIR = './assets/d2/menu/';
let FONT = null; // { meta, img }
let PENT = null; // { meta, img }
const cache = new Map();

export function loadMenuAssets() {
    if (FONT && PENT) return Promise.resolve();
    const img = (src) =>
        new Promise((res, rej) => {
            const im = new Image();
            im.onload = () => res(im);
            im.onerror = rej;
            im.src = src;
        });
    return Promise.all([
        fetch(DIR + 'font42.json').then((r) => r.json()),
        img(DIR + 'font42.png'),
        fetch(DIR + 'pentspin.json').then((r) => r.json()),
        img(DIR + 'pentspin.png')
    ])
        .then(([fm, fi, pm, pi]) => {
            FONT = { meta: fm, img: fi };
            PENT = { meta: pm, img: pi };
        })
        .catch(() => {});
}
export function menuAssetsReady() {
    return !!FONT;
}

/** Texto con la fuente de D2 en un <canvas> (alto 41 px de D2). */
export function d2Text(text) {
    const key = text;
    if (cache.has(key)) return cache.get(key);
    const g = FONT?.meta.glyphs || {};
    const up = String(text).toUpperCase();
    let w = 0;
    for (const ch of up) w += (g[ch.charCodeAt(0)] || g[32] || [0, 0, 0, 0, 12])[4];
    const c = document.createElement('canvas');
    c.width = Math.max(1, w + 12);
    c.height = 41;
    if (FONT) {
        const ctx = c.getContext('2d');
        let x = 2;
        for (const ch of up) {
            const gl = g[ch.charCodeAt(0)];
            if (!gl) {
                x += 12;
                continue;
            }
            const [sx, sy, gw, gh, adv] = gl;
            ctx.drawImage(FONT.img, sx, sy, gw, gh, x, 0, gw, gh);
            x += adv;
        }
        cache.set(key, c);
    }
    return c;
}

/** Elemento con el texto de D2 (o texto normal mientras carga la fuente). */
export function d2Label(text, h = 34, cls = '') {
    const span = document.createElement('span');
    span.className = 'd2txt ' + cls;
    if (FONT) {
        const src = d2Text(text);
        const c = document.createElement('canvas');
        c.width = src.width;
        c.height = src.height;
        c.getContext('2d').drawImage(src, 0, 0);
        c.style.height = h + 'px';
        c.style.width = (src.width * h) / 41 + 'px';
        span.appendChild(c);
    } else {
        span.textContent = text;
        span.style.fontSize = h * 0.6 + 'px';
    }
    span.setAttribute('aria-label', text);
    return span;
}

/** Pentagrama giratorio (canvas animado mientras el menú esté abierto). */
class Pent {
    constructor(size) {
        this.c = document.createElement('canvas');
        this.c.className = 'd2pent';
        this.c.width = PENT?.meta.w || 52;
        this.c.height = PENT?.meta.h || 53;
        this.c.style.height = size + 'px';
        this.c.style.width = (this.c.width * size) / this.c.height + 'px';
        this.reverse = false;
    }
    draw(t) {
        if (!PENT) return;
        const { w, h, n } = PENT.meta;
        let f = Math.floor(t * 12) % n;
        if (this.reverse) f = n - 1 - f;
        const ctx = this.c.getContext('2d');
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(PENT.img, f * w, 0, w, h, 0, 0, w, h);
    }
}

/**
 * Menú de Esc de D2. `pages` = { id: [{ label, action, page? }] }.
 * Se dibuja dentro de `host` (el antiguo #pauseMenu).
 */
export class D2EscMenu {
    constructor(host, { pages, onBack, sfx }) {
        this.host = host;
        this.pages = pages;
        this.onBack = onBack;
        this.sfx = sfx;
        this.page = 'main';
        this.sel = -1;
        this.raf = 0;
        this.root = document.createElement('div');
        this.root.className = 'd2esc';
        host.appendChild(this.root);
        this.left = null;
        this.right = null;
    }

    /** Opciones visibles de una página (0.8: `when` oculta las que no aplican, p. ej. Guardar y salir). */
    _items(page) {
        return this.pages[page].filter((it) => !it.when || it.when());
    }

    show(page = 'main') {
        this.page = page;
        const items = this._items(page);
        // en D2 el pentagrama empieza en la última opción (Volver a la partida / Menú anterior)
        this.sel = items.length - 1;
        this._build();
        this._loop();
    }

    hide() {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
    }

    _build() {
        // 0.8: con más opciones (Opciones tiene 7) la letra baja para que todo quepa en el móvil
        const n = this._items(this.page).length;
        const size = Math.min(46, Math.max(22, Math.min(window.innerHeight * 0.085, (window.innerHeight * 0.72) / (n * 1.5))));
        this.root.innerHTML = '';
        const list = document.createElement('div');
        list.className = 'd2esc-list';
        this.root.appendChild(list);
        this.left = new Pent(size * 1.1);
        this.right = new Pent(size * 1.1);
        this.right.reverse = true;
        this.rows = this._items(this.page).map((it, i) => {
            const row = document.createElement('button');
            row.className = 'd2esc-item';
            row.type = 'button';
            row.appendChild(d2Label(it.label, size));
            row.addEventListener('pointerdown', () => this._select(i));
            // 0.82: en PC el pentagrama sigue al ratón
            row.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && this._select(i));
            safeTap(row, () => {
                this._select(i);
                this.sfx?.play?.('button', 0.5);
                if (it.page) this.show(it.page);
                else it.action?.();
            });
            list.appendChild(row);
            return row;
        });
        this._select(this.sel);
    }

    _select(i) {
        this.sel = i;
        const row = this.rows?.[i];
        if (!row) return;
        row.prepend(this.left.c);
        row.append(this.right.c);
    }

    _loop() {
        cancelAnimationFrame(this.raf);
        const step = (now) => {
            if (!this.root.isConnected || this.host.style.display === 'none') {
                this.raf = 0;
                return;
            }
            this.left.draw(now / 1000);
            this.right.draw(now / 1000);
            this.raf = requestAnimationFrame(step);
        };
        this.raf = requestAnimationFrame(step);
    }
}
