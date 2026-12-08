/**
 * Opciones gráficas (0.4.1): calidad, sprites, resolución de render, límite de
 * FPS, contador, efectos y ajuste automático. Se guardan en localStorage.
 *
 *  Baja / Media / Alta → sprites ORIGINALES de D2.
 *  Ultra              → sprites mejorados con IA (hojas pequeñas, estable).
 */
import { d2Label } from './d2menu.js';
import { safeTap } from './d2confirm.js';

const KEY = 'd2rs_gfx_v1';

export const PRESETS = {
    baja: { sprites: 'sd', render: '75', fpsCap: 60, shadows: false, light: false, trees: false, particles: 0.3, corpses: 20, damageNumbers: false, smooth: 'suave' },
    media: { sprites: 'sd', render: '100', fpsCap: 60, shadows: true, light: true, trees: true, particles: 0.6, corpses: 40, damageNumbers: true, smooth: 'suave' },
    alta: { sprites: 'sd', render: '100', fpsCap: 60, shadows: true, light: true, trees: true, particles: 1, corpses: 80, damageNumbers: true, smooth: 'suave' },
    ultra: { sprites: 'hd', render: 'nativa', fpsCap: 120, shadows: true, light: true, trees: true, particles: 1, corpses: 120, damageNumbers: true, smooth: 'suave' }
};

const DEFAULTS = { preset: 'alta', ...PRESETS.alta, showFps: false, shake: true, auto: true };

let cur = load();

function load() {
    try {
        const s = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (s) return { ...DEFAULTS, ...s };
    } catch {
        /* sin almacenamiento */
    }
    return { ...DEFAULTS };
}

function save() {
    try {
        localStorage.setItem(KEY, JSON.stringify(cur));
    } catch {
        /* sin almacenamiento */
    }
}

export const GFX = {
    get: () => cur,
    set(patch) {
        cur = { ...cur, ...patch };
        save();
    }
};

/** Multiplicador de resolución de render respecto a la pantalla real. */
export function renderScale(screenScale, dpr) {
    const native = Math.min(2, Math.max(1, screenScale * dpr));
    switch (cur.render) {
        case '50':
            return 0.5;
        case '75':
            return 0.75;
        case '100':
            return 1;
        default:
            return native;
    }
}

// ------------------------------------------------------------------ panel
const ROWS = [
    ['preset', 'Calidad', [['baja', 'Baja'], ['media', 'Media'], ['alta', 'Alta (D2 original)'], ['ultra', 'Ultra (mejorado IA)'], ['custom', 'Personalizada']]],
    ['sprites', 'Sprites', [['sd', 'Originales de D2'], ['hd', 'Mejorados con IA']]],
    ['render', 'Resolución', [['50', '50 %'], ['75', '75 %'], ['100', '100 %'], ['nativa', 'Nativa']]],
    ['fpsCap', 'Límite de FPS', [[30, '30'], [60, '60'], [90, '90'], [120, '120'], [0, 'Sin límite']]],
    ['showFps', 'Mostrar FPS', [[false, 'No'], [true, 'Sí']]],
    ['smooth', 'Escalado', [['suave', 'Suave'], ['nitido', 'Nítido (píxel)']]],
    ['shadows', 'Sombras', [[true, 'Sí'], [false, 'No']]],
    ['light', 'Radio de luz', [[true, 'Sí'], [false, 'No']]],
    ['trees', 'Árboles y decorado', [[true, 'Sí'], [false, 'No']]],
    ['particles', 'Partículas', [[0.3, 'Pocas'], [0.6, 'Normales'], [1, 'Todas']]],
    ['corpses', 'Cadáveres', [[20, '20'], [40, '40'], [80, '80'], [120, '120']]],
    ['damageNumbers', 'Números de daño', [[true, 'Sí'], [false, 'No']]],
    ['shake', 'Temblor de cámara', [[true, 'Sí'], [false, 'No']]],
    ['auto', 'Ajuste automático', [[true, 'Sí'], [false, 'No']]]
];

/**
 * Panel de opciones con estilo D2 (flechas ◀ ▶ por fila). Lo usan las
 * opciones gráficas y las pociones automáticas.
 */
export class OptionsPanel {
    constructor(game, cfg) {
        this.game = game;
        this.cfg = cfg;
        this.el = null;
        this.isOpen = false;
    }

    open(onClose) {
        this.onClose = onClose;
        if (!this.el) this._build();
        this.cfg.onOpen?.(this);
        this._fill();
        this.el.style.display = 'flex';
        this.isOpen = true;
        window.dispatchEvent(new Event('d2-panel')); // 0.76: protege los botones de debajo
        this.game.sfx?.play('window', 0.5);
    }

    close() {
        if (!this.el) return;
        this.el.style.display = 'none';
        this.isOpen = false;
        window.dispatchEvent(new Event('d2-panel'));
        this.onClose?.();
        this.cfg.onClose?.(this);
    }

    _build() {
        const el = document.createElement('div');
        el.className = 'd2opts';
        // 0.77: con la fuente de los menús de D2; «Menú anterior» abajo (nunca encima de «Salir»)
        el.innerHTML = `<div class="d2opts-card">
            <div class="d2opts-title"></div>
            <div class="d2opts-rows"></div>
            <div class="d2opts-note"></div>
            <div class="d2opts-buttons"><button class="d2opts-close" type="button"></button></div>
        </div>`;
        el.querySelector('.d2opts-title').appendChild(d2Label(this.cfg.title, 30));
        el.querySelector('.d2opts-close').appendChild(d2Label('Menú anterior', 28));
        // 0.8: botones de acción (p. ej. «Cambiar teclas»), antes de «Menú anterior»
        for (const [label, fn] of this.cfg.actions || []) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'd2opts-close';
            b.appendChild(d2Label(label, 28));
            safeTap(b, () => fn(this));
            el.querySelector('.d2opts-buttons').prepend(b);
        }
        el.addEventListener('pointerdown', (e) => e.stopPropagation());
        safeTap(el.querySelector('.d2opts-close'), () => this.close());
        (document.getElementById('gameContainer') || document.body).appendChild(el);
        this.el = el;
    }

    _fill() {
        const cur = this.cfg.get();
        const rows = this.el.querySelector('.d2opts-rows');
        rows.innerHTML = '';
        for (const [key, label, opts] of this.cfg.rows) {
            const row = document.createElement('div');
            row.className = 'd2opts-row';
            const val = opts.find(([v]) => v === cur[key]) || opts[0];
            row.innerHTML = `<span class="d2opts-label"></span>
                <button class="d2opts-arrow" data-d="-1" type="button"></button>
                <span class="d2opts-value"></span>
                <button class="d2opts-arrow" data-d="1" type="button"></button>`;
            row.querySelector('.d2opts-label').appendChild(d2Label(label, 19));
            row.querySelector('.d2opts-value').appendChild(d2Label(val[1], 19, 'val'));
            const [prev, next] = row.querySelectorAll('.d2opts-arrow');
            prev.appendChild(d2Label('<', 26));
            next.appendChild(d2Label('>', 26));
            const step = (d) => {
                const now = this.cfg.get();
                const i = Math.max(0, opts.findIndex(([v]) => v === now[key]));
                const n = opts[(i + d + opts.length) % opts.length][0];
                this.cfg.change(key, n, this);
                this.game.sfx?.play('button', 0.4);
                this._fill();
            };
            safeTap(prev, () => step(-1));
            safeTap(next, () => step(1));
            rows.appendChild(row);
        }
        this.el.querySelector('.d2opts-note').textContent = this.cfg.note?.(this) || '';
    }
}

export class GfxPanel extends OptionsPanel {
    constructor(game) {
        super(game, {
            title: 'OPCIONES DE VÍDEO',
            rows: ROWS,
            get: () => cur,
            onOpen: (pn) => {
                pn._spritesAtOpen = pn._spritesAtOpen ?? cur.sprites;
            },
            onClose: (pn) => {
                // 0.76.1: antes se recargaba la página y te sacaba de la partida; ahora se cambian en caliente
                if (cur.sprites !== pn._spritesAtOpen) game.swapSprites?.(cur.sprites);
                pn._spritesAtOpen = cur.sprites;
            },
            note: (pn) =>
                cur.sprites !== pn._spritesAtOpen
                    ? 'Los sprites se cambian al aceptar, sin salir de la partida (el suelo, en la siguiente).'
                    : cur.preset === 'ultra'
                      ? 'Ultra usa los sprites mejorados con IA.'
                      : '',
            change: (key, v) => {
                if (key === 'preset') {
                    if (v !== 'custom') GFX.set({ preset: v, ...PRESETS[v] });
                    else GFX.set({ preset: 'custom' });
                } else GFX.set({ [key]: v, preset: 'custom' });
                game.applyGfx?.();
            }
        });
    }
}

// ------------------------------------------------------- ajuste automático
/**
 * Si los FPS se quedan por debajo del objetivo varios segundos seguidos, baja
 * un escalón la calidad (resolución → partículas → árboles → sombras).
 */
export class AutoTuner {
    constructor(game) {
        this.game = game;
        this.acc = 0;
        this.frames = 0;
        this.bad = 0;
        this.cool = 8;
    }
    tick(dt) {
        if (!cur.auto) return;
        this.acc += dt;
        this.frames++;
        if (this.cool > 0) this.cool -= dt;
        if (this.acc < 2) return;
        const fps = this.frames / this.acc;
        this.acc = 0;
        this.frames = 0;
        const target = Math.min(cur.fpsCap || 60, 60) * 0.8;
        if (fps < target) this.bad++;
        else this.bad = 0;
        if (this.bad >= 3 && this.cool <= 0) {
            this.bad = 0;
            this.cool = 10;
            const step = this._step();
            if (step) {
                GFX.set({ ...step, preset: 'custom' });
                this.game.applyGfx?.();
                this.game.hud?.showBanner('CALIDAD AJUSTADA', '#a0a0a0', 1.4);
            }
        }
    }
    _step() {
        if (cur.render === 'nativa') return { render: '100' };
        if (cur.particles > 0.6) return { particles: 0.6 };
        if (cur.corpses > 40) return { corpses: 40 };
        if (cur.render === '100') return { render: '75' };
        if (cur.trees) return { trees: false };
        if (cur.light) return { light: false };
        if (cur.shadows) return { shadows: false };
        if (cur.particles > 0.3) return { particles: 0.3 };
        return null;
    }
}
