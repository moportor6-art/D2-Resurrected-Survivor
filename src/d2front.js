/**
 * 0.8: el frontend original de Diablo II.
 *
 *  - Menú principal: fondo de LoD, logo en llamas animado y botones de piedra.
 *    Sus submenús llaman a los mismos botones de siempre (nada se pierde: diario, speedrun, logros, repetición…).
 *  - Selección de personaje: lista de personajes con nombre (crear, borrar, aceptar). Uno con partida guardada
 *    la continúa («Guardar y salir»).
 *  - Crear personaje: las 7 clases junto a la hoguera con sus animaciones originales (quieto, se acerca al
 *    elegirlo y vuelve a su sitio), nombre y Aceptar.
 *
 * Todo se dibuja en un lienzo de 800×600 (las coordenadas de D2) escalado a la pantalla; encima van botones
 * DOM transparentes para el tacto, el ratón y el teclado.
 */
import { Animator, loadBitmap } from './d2sprites.js';
import { VILLAINS, villainOf, villainUnlocked } from './d2villains.js';
import { CLASSES } from './rpg-data.js';
import { NAME_MAX, createChar, currentCharId, deleteChar, loadChars, nameError, runLabel, setCurrentChar } from './d2chars.js';
import { confirmD2, safeTap } from './d2confirm.js';
import { CINEMATICS, playCinematics } from './d2cine.js';
import { DIFFS } from './d2rules.js';
import { ACT_NAMES, isUnlocked, unlockAct } from './d2unlocks.js';

const DIR = './assets/d2/front/';
const W = 800;
const H = 600;
const FPS = 25; // velocidad de las animaciones del frontend de D2
// Hoguera: posición de cada clase (coordenadas de D2) y orden de izquierda a derecha
const POS = {
    amazon: [100, 339], assassin: [231, 365], necromancer: [300, 335], barbarian: [400, 330],
    paladin: [521, 338], sorceress: [626, 352], druid: [720, 370]
};
const FIRE = [380, 335];
const LOGO = [400, 120];
const ROWS = 4; // por columna en la lista (2 columnas, como D2)
const MENU_Y = 262;
const MENU_STEP = 42;

let ASSETS = null; // { meta, img: {archivo: bitmap} } — fondos y botones; las animaciones se cargan al verse
let loading = null;
const animState = new Map(); // nombre -> 'loading' | 'ready'

function loadAssets() {
    if (loading) return loading;
    loading = fetch(DIR + 'front.json')
        .then((r) => r.json())
        .then(async (meta) => {
            const files = new Set();
            Object.values(meta.screens).forEach((f) => files.add(f));
            Object.values(meta.buttons).forEach((l) => l.forEach((f) => files.add(f)));
            const img = {};
            await Promise.all([...files].map((f) => loadBitmap(DIR + f).then((b) => (img[f] = b))));
            ASSETS = { meta, img };
        })
        .catch((e) => {
            console.warn('[d2front]', e);
            loading = null;
        });
    return loading;
}

/**
 * Carga (una vez) las hojas de estas animaciones y de su capa «s». Las 7 clases a ×2 con todas sus
 * animaciones ocuparían ~600 MB: solo se carga lo que se ve (quietos al lado de la hoguera, y el resto
 * solo de la clase elegida).
 */
function want(names) {
    if (!ASSETS) return;
    for (const base of names) {
        for (const name of [base, base + 's']) {
            const a = ASSETS.meta.anims[name];
            if (!a || animState.has(name)) continue;
            animState.set(name, 'loading');
            Promise.all(a.sheets.map((f) => (ASSETS.img[f] ? ASSETS.img[f] : loadBitmap(DIR + f).then((b) => (ASSETS.img[f] = b))))).then(() =>
                animState.set(name, 'ready')
            );
        }
    }
}

/** Libera las animaciones (al entrar a jugar): la memoria vuelve a la partida. */
function releaseAnims() {
    if (!ASSETS) return;
    for (const [name] of animState) {
        for (const f of ASSETS.meta.anims[name]?.sheets || []) {
            ASSETS.img[f]?.close?.();
            delete ASSETS.img[f];
        }
    }
    animState.clear();
}

function anim(name) {
    return ASSETS?.meta.anims[name] || null;
}

/** Dibuja el fotograma `fi` de una animación anclada en (x, y) de D2. */
function drawAnim(ctx, name, fi, x, y, { alpha = 1, scale = 1 } = {}) {
    const a = anim(name);
    if (!a || animState.get(name) !== 'ready') return;
    const r = a.frames[((fi % a.frames.length) + a.frames.length) % a.frames.length];
    if (!r) return;
    const [si, sx, sy, w, h, ox, oy] = r;
    const im = ASSETS.img[a.sheets[si]];
    if (!im) return;
    const S = ASSETS.meta.scale || 1;
    const prevA = ctx.globalAlpha;
    const prevOp = ctx.globalCompositeOperation;
    if (a.add) ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = prevA * alpha;
    ctx.drawImage(im, sx, sy, w, h, x + ox * scale, y + oy * scale, (w / S) * scale, (h / S) * scale);
    ctx.globalAlpha = prevA;
    ctx.globalCompositeOperation = prevOp;
}

function frameCount(name) {
    return anim(name)?.frames.length || 1;
}

/** Rectángulo (en px de D2) del fotograma 0 de una animación anclada en (x, y). */
function animRect(name, x, y) {
    const r = anim(name)?.frames[0];
    if (!r) return [x - 40, y - 150, 80, 170];
    const S = ASSETS.meta.scale || 1;
    return [x + r[5], y + r[6], r[3] / S, r[4] / S];
}

export class D2Front {
    constructor(game) {
        this.game = game;
        this.visible = false;
        this.screen = 'main';
        this.t = 0;
        this.raf = 0;
        this.sel = 0; // personaje marcado en la lista
        this.page = 0;
        this.cls = null; // clase elegida al crear
        this.hover = null;
        this.st = {}; // estado de animación por clase: { a, t, once, next }
        this.pressed = null;
        this.buttons = [];
        this.version = '';
        this._build();
        fetch('./update/manifest.json')
            .then((r) => r.json())
            .then((m) => (this.version = m.version || ''))
            .catch(() => {});
    }

    // ------------------------------------------------------------------ DOM
    _build() {
        const host = document.getElementById('startScreen') || document.body;
        this.root = document.createElement('div');
        this.root.className = 'd2front';
        this.root.style.display = 'none';
        this.stage = document.createElement('div');
        this.stage.className = 'd2front-stage';
        this.canvas = document.createElement('canvas');
        this.canvas.className = 'd2front-canvas';
        this.layer = document.createElement('div');
        this.layer.className = 'd2front-layer';
        this.stage.append(this.canvas, this.layer);
        this.root.appendChild(this.stage);
        host.appendChild(this.root);
        this.ctx = this.canvas.getContext('2d');
        // nombre del personaje (campo de texto real: teclado del móvil, pegar, acentos…)
        this.name = document.createElement('input');
        this.name.className = 'd2front-name';
        this.name.maxLength = NAME_MAX;
        this.name.autocomplete = 'off';
        this.name.spellcheck = false;
        this.name.setAttribute('aria-label', 'Nombre del personaje');
        this.name.addEventListener('input', () => this._updateOk());
        this.name.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') this._okCreate();
        });
        this.canvas.addEventListener('pointermove', (e) => this._onMove(e));
        this.canvas.addEventListener('pointerdown', (e) => this._onDown(e));
        this.canvas.addEventListener('wheel', (e) => this._scroll(Math.sign(e.deltaY)), { passive: true });
        window.addEventListener('resize', () => this.visible && this._fit());
        window.addEventListener('keydown', (e) => this._onKey(e));
    }

    /**
     * 0.8.1: pantalla completa. La escena de 800×600 se escala por la altura y queda centrada; lo que sobra a los
     * lados (VW > 800) se rellena prolongando el fondo (ver _extBg). En pantallas más estrechas que 4:3 se ajusta al ancho.
     */
    _fit() {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const wide = vw / vh >= W / H;
        const k = wide ? vh / H : vw / W;
        const VW = wide ? Math.round(vw / k) : W;
        const changed = VW !== this.VW;
        this.k = k;
        this.VW = VW;
        this.ox = (VW - W) / 2;
        this.stage.style.width = VW + 'px';
        this.canvas.style.width = VW + 'px';
        this.stage.style.transform = `translate(-50%, -50%) scale(${k})`;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const bk = Math.min(2, Math.max(1, k * dpr)); // nitidez sin pasarse de memoria
        if (this.canvas.width !== Math.round(VW * bk) || this.canvas.height !== Math.round(H * bk)) {
            this.canvas.width = Math.round(VW * bk);
            this.canvas.height = Math.round(H * bk);
        }
        this.bk = bk;
        if (changed && this.visible) this._layout();
    }

    /** Fondo prolongado a lo ancho: la escena en espejo a los lados, difuminada y oscurecida hacia el borde (una vez por tamaño). */
    _extBg(key) {
        const img = ASSETS?.img[ASSETS.meta.screens[key]];
        if (!img) return null;
        // la selección es la escena del menú con un marco encima: los lados salen del menú (sin copiar el marco)
        const sideImg = (key === 'select' && ASSETS.img[ASSETS.meta.screens.menu]) || img;
        const id = key + '|' + this.VW;
        if (this._ext?.id === id) return this._ext.c;
        const S = img.width / W;
        const side = Math.ceil(this.ox * S);
        const c = document.createElement('canvas');
        c.width = img.width + side * 2;
        c.height = img.height;
        const g = c.getContext('2d');
        g.drawImage(img, side, 0);
        if (side > 0) {
            // solo los 200 px exteriores (sin el texto «Expansion Set» ni el marco), estirados si hace falta
            const strip = Math.min(side, Math.round(200 * S));
            g.save();
            g.filter = 'blur(5px)';
            // izquierda: la franja izquierda en espejo
            g.setTransform(-1, 0, 0, 1, side, 0);
            g.drawImage(sideImg, 0, 0, strip, img.height, 0, 0, side, img.height);
            // derecha: la franja derecha en espejo
            g.setTransform(-1, 0, 0, 1, side * 2 + img.width, 0);
            g.drawImage(sideImg, img.width - strip, 0, strip, img.height, 0, 0, side, img.height);
            g.restore();
            for (const [x0, x1] of [[side, 0], [side + img.width, c.width]]) {
                const gr = g.createLinearGradient(x0, 0, x1, 0);
                gr.addColorStop(0, 'rgba(0,0,0,0.25)');
                gr.addColorStop(1, 'rgba(0,0,0,0.8)');
                g.fillStyle = gr;
                g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), c.height);
            }
        }
        this._ext = { id, c };
        return c;
    }

    /** Reproduce cinemáticas sobre el menú (la música se pausa mientras). */
    playCine(ids) {
        const m = this.game.music;
        this.cine = true;
        m?.pause();
        return playCinematics(ids).then(() => {
            this.cine = false;
            m?.resume();
        });
    }

    show() {
        if (this.visible) return;
        this.visible = true;
        this.game.talk?._prompt(null);
        if (!this.cine) this.game.music?.play('introedit');
        this.root.style.display = 'block';
        this._fit();
        this.go('main');
        loadAssets().then(() => {
            this._layout();
            this._want();
        });
        this._loop();
    }

    hide() {
        if (this.visible) releaseAnims();
        this.visible = false;
        this.root.style.display = 'none';
        this.name.blur();
        cancelAnimationFrame(this.raf);
        this.raf = 0;
    }

    /** Cambia de pantalla. */
    go(screen) {
        this.screen = screen;
        this.pressed = null;
        if (screen === 'select') {
            const list = loadChars();
            if (!list.length) return this.go('create'); // sin personajes: directo a crear (como D2)
            const cur = list.findIndex((c) => c.id === currentCharId());
            this.sel = Math.max(0, cur);
            this.page = Math.floor(this.sel / (ROWS * 2));
        }
        if (screen === 'create') {
            this.cls = null;
            this.st = {};
            this.name.value = '';
        }
        this._layout();
        this._want();
    }

    /** Animaciones que necesita la pantalla actual. */
    _want() {
        if (!ASSETS) return;
        const s = this.screen;
        if (s === 'main' || s === 'opts' || s === 'modes' || s === 'help' || s === 'cine') want(['logo_black_l', 'logo_black_r', 'logo_fire_l', 'logo_fire_r']);
        else if (s === 'select') want([...new Set(loadChars().map((c) => c.classId + '_nu1'))]);
        else if (s === 'create') {
            want(['fire', ...Object.keys(POS).flatMap((c) => [c + '_nu1', c + '_nu2'])]);
            if (this.cls) want(['fw', 'nu3', 'bw'].map((a) => `${this.cls}_${a}`));
        }
    }

    _click(id) {
        document.getElementById(id)?.click();
    }

    _sfx() {
        this.game.sfx?.play?.('button', 0.5);
    }

    /** Botones (DOM transparentes) de la pantalla actual. */
    _layout() {
        this.layer.textContent = '';
        this.buttons = [];
        this.okBtn = null;
        const ox = this.ox || 0;
        // pin: 'l' / 'r' = pegado al borde de la pantalla (x es el margen), como en D2 Resurrected
        const add = (kind, x, y, label, fn, { enabled = true, pin = '' } = {}) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'd2front-btn';
            const im = ASSETS?.img[ASSETS.meta.buttons[kind]?.[0]];
            const S = ASSETS?.meta.scale || 1;
            const w = im ? im.width / S : 272;
            const h = im ? im.height / S : 35;
            if (pin === 'l') x -= ox;
            else if (pin === 'r') x = W + ox - x - w;
            Object.assign(b.style, { left: x + ox + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
            b.setAttribute('aria-label', label);
            b.disabled = !enabled;
            const rec = { kind, x, y, w, h, label, enabled, el: b };
            b.addEventListener('pointerdown', () => (this.pressed = rec));
            b.addEventListener('pointerleave', () => {
                if (this.pressed === rec) this.pressed = null;
                if (this.hoverBtn === rec) this.hoverBtn = null;
            });
            // 0.82: en PC, el botón bajo el ratón cambia de tinte
            b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && rec.enabled && (this.hoverBtn = rec));
            safeTap(b, () => {
                this.pressed = null;
                if (!rec.enabled) return;
                this._sfx();
                fn();
            });
            this.layer.appendChild(b);
            this.buttons.push(rec);
            return rec;
        };
        const menu = (items, back) => {
            const n = items.length + (back ? 1 : 0);
            const step = Math.min(MENU_STEP, (585 - 35 - MENU_Y) / Math.max(1, n - 1));
            items.forEach(([label, fn], i) => add('wide', 264, MENU_Y + i * step, label, fn));
            if (back) add('wide', 264, MENU_Y + items.length * step, 'VOLVER', () => this.go(back));
        };
        const g = this.game;
        const s = this.screen;
        if (s !== 'create' || !this.cls) this.name.remove();
        if (s === 'main') {
            menu([
                ['UN JUGADOR', () => this.go('select')],
                ['OPCIONES', () => this.go('opts')],
                ['MODOS DE JUEGO', () => this.go('modes')],
                ['LOGROS Y AYUDA', () => this.go('help')],
                ['CINEMÁTICAS', () => this.go('cine')],
                ['ACTUALIZAR', () => this._click('btnUpdate')] // 1.0: buscar e instalar la versión nueva desde el menú principal
            ]);
        } else if (s === 'cine') {
            menu(CINEMATICS.map((c) => [c.title.toUpperCase(), () => this.playCine([c.id])]), 'main');
        } else if (s === 'opts') {
            menu([
                ['SONIDO', () => g.soundPanel?.open()],
                ['VÍDEO', () => this._click('btnGfxMenu')],
                ['AUTOMAPA', () => g.mapPanel?.open()],
                ['CONFIGURAR CONTROLES', () => g.ctrlPanel?.open()],
                ['POCIONES AUTOMÁTICAS', () => this._click('btnPotMenu')],
                ['BOTÍN Y FILTRO', () => this._click('btnLootMenu')],
                ['MÁS AJUSTES', () => this._click('btnSettings')]
            ], 'main');
        } else if (s === 'modes') {
            const stage = document.getElementById('btnStageChip')?.textContent?.replace(/^\W+/u, '').trim();
            menu([
                ['DESAFÍO DIARIO', () => this._click('btnDaily')],
                ['VER RACHA', () => this._click('btnViewStreak')],
                ['SPEEDRUN', () => this._click('btnSpeedrun')],
                ['CLASIFICACIÓN', () => this._click('btnLeaderboard')],
                ['REPETICIÓN', () => this._click('btnReplay')],
                [stage ? 'ZONA: ' + stage.toUpperCase() : 'ZONA', () => this._click('btnStage')]
            ], 'main');
        } else if (s === 'help') {
            menu([
                ['CÓMO SE JUEGA', () => this._click('btnHowTo')],
                ['VER TUTORIAL', () => this._click('btnTutorial')],
                ['LOGROS', () => this._click('btnAchievements')],
                ['BUSCAR ACTUALIZACIONES', () => this._click('btnUpdate')]
            ], 'main');
        } else if (s === 'select') {
            const list = loadChars();
            add('tall', 33, 468, 'CREAR PERSONAJE NUEVO', () => this.go('create'));
            add('tall', 433, 468, 'BORRAR PERSONAJE', () => this._askDelete(), { enabled: list.length > 0 });
            add('medium', 33, 540, 'SALIR', () => this.go('main'), { pin: 'l' });
            add('medium', 33, 540, 'ACEPTAR', () => this._play(), { enabled: list.length > 0, pin: 'r' });
            // casillas de la lista (tocar = marcar; tocar la marcada = jugar)
            const per = ROWS * 2;
            list.slice(this.page * per, this.page * per + per).forEach((c, j) => {
                const i = this.page * per + j;
                const [x, y] = this._boxXY(j);
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'd2front-btn';
                Object.assign(b.style, { left: x + ox + 'px', top: y + 'px', width: '272px', height: '93px' });
                b.setAttribute('aria-label', `${c.name}, ${CLASSES[c.classId].name}, ${runLabel(c)}`);
                safeTap(b, () => {
                    if (this.sel === i) return this._play();
                    this.sel = i;
                    this._sfx();
                });
                this.layer.appendChild(b);
            });
            if (list.length > per) {
                add('cancel', 600, 87, 'ANTERIORES', () => this._scroll(-1), { enabled: this.page > 0 });
                add('cancel', 600, 432, 'SIGUIENTES', () => this._scroll(1), { enabled: (this.page + 1) * per < list.length });
            }
        } else if (s === 'create') {
            add('medium', 33, 537, 'SALIR', () => this.go(loadChars().length ? 'select' : 'main'), { pin: 'l' });
            // 0.96: flecha para cambiar entre el roster de héroes y el de villanos
            add('medium', 12, 8, this.villains ? '< HÉROES' : 'VILLANOS >', () => this._toggleRoster(), { pin: 'r' });
            this.okBtn = add('medium', 33, 537, 'ACEPTAR', () => this._okCreate(), { pin: 'r' });
            if (this.cls && !this.name.isConnected) {
                Object.assign(this.name.style, { left: 316 + ox + 'px', top: '512px' });
                this.stage.appendChild(this.name);
            }
            this._updateOk();
        }
    }

    /** Aceptar solo con clase y nombre válido; el error se ve bajo el nombre en cuanto hay algo escrito. */
    _updateOk() {
        if (!this.okBtn) return;
        const err = this.cls ? nameError(this.name.value) : 'Elige una clase';
        this.okBtn.enabled = !err;
        this.okBtn.el.disabled = !!err;
        this.nameErr = this.cls && this.name.value ? err : '';
    }

    _boxXY(j) {
        const col = j < ROWS ? 0 : 1;
        return [col ? 309 : 37, 86 + (j % ROWS) * 95];
    }

    _scroll(d) {
        if (this.screen !== 'select') return;
        const n = loadChars().length;
        const per = ROWS * 2;
        const p = Math.max(0, Math.min(Math.ceil(n / per) - 1, this.page + d));
        if (p !== this.page) {
            this.page = p;
            this.sel = p * per;
            this._layout();
        }
    }

    _play() {
        const c = loadChars()[this.sel];
        if (!c) return;
        const go = (d) => {
            this.game.startDiff = d;
            setCurrentChar(c);
            this.hide();
            this._click('btnStart');
        };
        // una partida guardada sigue en su modo y su dificultad
        if (c.run) {
            this.game.storyMode = c.run.mode === 'story';
            return go(0);
        }
        // 0.85: modo Historia o Survivor; 0.83: con Pesadilla o Infierno desbloqueados, además la dificultad
        const pickDiff = () => (c.diffMax ? this._askDiff(c, go) : go(0));
        confirmD2({
            title: 'ELIGE EL MODO',
            no: 'Cancelar',
            sfx: this.game.sfx,
            choices: [
                { label: 'Historia', enabled: !villainOf(c.classId), note: villainOf(c.classId) ? 'Los villanos solo juegan el Survivor' : 'El campamento, sus misiones y su gente', fn: () => ((this.game.storyMode = true), setTimeout(pickDiff, 0)) },
                { label: 'Survivor', note: 'Hordas sin fin, acto tras acto', fn: () => ((this.game.storyMode = false), setTimeout(pickDiff, 0)) }
            ]
        });
    }

    _askDiff(c, go) {
        confirmD2({
            title: 'ELIGE LA DIFICULTAD',
            no: 'Cancelar',
            sfx: this.game.sfx,
            choices: DIFFS.map((d, i) => ({
                label: d.name,
                enabled: i <= c.diffMax,
                note: i > c.diffMax ? 'Vence a Baal en ' + DIFFS[i - 1].name : i ? `Resistencias ${Math.round(d.resPen * 100)} %` : '',
                fn: () => go(i)
            }))
        });
    }

    _askDelete() {
        const c = loadChars()[this.sel];
        if (!c) return;
        confirmD2({
            title: '¿BORRAR PERSONAJE?',
            text: `${c.name} (${CLASSES[c.classId].name}) se borrará para siempre${c.run ? ', con su partida guardada' : ''}. El alijo no se toca.`,
            yes: 'Borrar',
            no: 'Cancelar',
            sfx: this.game.sfx,
            onYes: () => {
                deleteChar(c.id);
                this.sel = Math.max(0, this.sel - 1);
                this.go('select');
            }
        });
    }

    _okCreate() {
        if (!this.cls) return;
        const err = nameError(this.name.value);
        if (err) {
            this.nameErr = err;
            return;
        }
        const c = createChar(this.name.value, this.cls);
        setCurrentChar(c);
        // como D2: al crear el personaje se entra a jugar (0.85: antes se elige el modo)
        this.go('select');
        this.sel = Math.max(0, loadChars().findIndex((x) => x.id === c.id));
        this._play();
    }

    // ---------------------------------------------------------- crear: clases
    _toggleRoster() {
        this.villains = !this.villains;
        if (this.cls) this.st[this.cls] = { a: 'nu1', t: 0 };
        this.cls = null;
        this.hover = null;
        this.lockMsg = null;
        this.game.sfx?.play?.('button', 0.4);
        this._layout();
    }

    /** 0.96: casillas del roster de villanos: una fila por acto y otra para los mercenarios. */
    _vCells() {
        if (this._cells) return this._cells;
        const rows = [1, 2, 3, 4, 5].map((a) => Object.keys(VILLAINS).filter((id) => VILLAINS[id].act === a && !VILLAINS[id].merc));
        rows.push(Object.keys(VILLAINS).filter((id) => VILLAINS[id].merc));
        const cells = [];
        rows.forEach((ids, r) =>
            ids.forEach((id, i) => cells.push({ id, row: r, x: 110 + i * 96 + ((7 - ids.length) * 96) / 2, y: 92 + r * 66, w: 90, h: 62 }))
        );
        return (this._cells = cells);
    }

    _vAnim(id) {
        this._va ||= {};
        if (!this._va[id]) {
            const a = new Animator('monsters', VILLAINS[id].tok);
            a.dirVec = { x: 0.3, y: 1 };
            a.play('nu');
            this._va[id] = a;
        }
        return this._va[id];
    }

    _pickClass(cls) {
        if (cls === this.cls) return;
        if (villainOf(cls)) {
            if (!villainUnlocked(this.game.save, cls)) {
                this.lockMsg = { cls, t: 2.5 };
                this.game.sfx?.play?.('cantdo', 0.4);
                return;
            }
            this.cls = cls;
            const va = this._vAnim(cls);
            va.play((VILLAINS[cls].cast && ['sc', 's1', 'a2'].find((m) => va.has(m))) || 'a1', true);
            this.game.sfx?.play?.('window', 0.4);
            this._layout();
            setTimeout(() => this.visible && this.screen === 'create' && this.name.focus({ preventScroll: true }), 50);
            return;
        }
        // 0.93: roster bloqueado: cada mapa del Survivor completado desbloquea una clase
        if (!isUnlocked(this.game.save, cls)) {
            this.lockMsg = { cls, t: 2.5 };
            this.game.sfx?.play?.('cantdo', 0.4);
            return;
        }
        const prev = this.cls;
        if (prev) this.st[prev] = { a: 'bw', t: 0, once: true, next: 'nu1' };
        this.cls = cls;
        want(['fw', 'nu3', 'bw'].map((a) => `${cls}_${a}`));
        this.st[cls] = { a: 'fw', t: 0, once: true, next: 'nu3' };
        this.game.sfx?.play?.('window', 0.4);
        this._layout();
        setTimeout(() => this.visible && this.screen === 'create' && this.name.focus({ preventScroll: true }), 50);
    }

    _clsAt(x, y) {
        if (this.villains) {
            for (const c of this._vCells()) if (x >= c.x - c.w / 2 && x <= c.x + c.w / 2 && y >= c.y && y <= c.y + c.h) return c.id;
            return null;
        }
        for (const cls of Object.keys(POS)) {
            const [px, py] = POS[cls];
            const [rx, ry, rw, rh] = animRect(cls + '_nu1', px, py);
            if (x >= rx && x <= rx + rw && y >= ry && y <= ry + rh) return cls;
        }
        return null;
    }

    _toStage(e) {
        const r = this.canvas.getBoundingClientRect();
        return [((e.clientX - r.left) / r.width) * this.VW - this.ox, ((e.clientY - r.top) / r.height) * H];
    }

    _onMove(e) {
        if (this.screen !== 'create') return;
        const [x, y] = this._toStage(e);
        this.hover = this._clsAt(x, y);
        this.canvas.style.cursor = this.hover ? 'pointer' : '';
    }

    _onDown(e) {
        if (this.screen !== 'create') return;
        const [x, y] = this._toStage(e);
        const c = this._clsAt(x, y);
        if (c) this._pickClass(c);
    }

    _onKey(e) {
        if (!this.visible || (document.activeElement === this.name && e.key !== 'Escape')) return;
        if (e.key === 'Escape') {
            const back = { cine: 'main', opts: 'main', modes: 'main', help: 'main', select: 'main', create: loadChars().length ? 'select' : 'main' };
            if (back[this.screen]) {
                e.preventDefault();
                this.go(back[this.screen]);
            }
        } else if (this.screen === 'select') {
            const n = loadChars().length;
            const mv = { ArrowDown: 1, ArrowUp: -1, ArrowRight: ROWS, ArrowLeft: -ROWS }[e.key];
            if (mv && n) {
                this.sel = Math.max(0, Math.min(n - 1, this.sel + mv));
                const p = Math.floor(this.sel / (ROWS * 2));
                if (p !== this.page) {
                    this.page = p;
                    this._layout();
                }
            } else if (e.key === 'Enter') this._play();
        }
    }

    // ---------------------------------------------------------------- dibujo
    _loop() {
        cancelAnimationFrame(this.raf);
        let last = performance.now();
        let acc = 0;
        const step = (now) => {
            if (!this.visible) return;
            const dt = Math.min(0.1, (now - last) / 1000);
            last = now;
            acc += dt;
            this.t += dt;
            // 30 fps bastan para animaciones a 25 (ahorra batería en el menú)
            if (acc >= 1 / 30) {
                this._tick(acc);
                acc = 0;
                this._render();
            }
            this.raf = requestAnimationFrame(step);
        };
        this.raf = requestAnimationFrame(step);
    }

    _tick(dt) {
        if (this.lockMsg) this.lockMsg.t -= dt;
        if (this.villains && this.screen === 'create')
            for (const [id, a] of Object.entries(this._va || {})) {
                a.update(dt);
                if (a.done) a.play('nu');
            }
        for (const [cls, s] of Object.entries(this.st)) {
            s.t += dt;
            if (s.once && s.t * FPS >= frameCount(`${cls}_${s.a}`)) this.st[cls] = { a: s.next, t: 0 };
        }
    }

    _txt(str, x, y, o = {}) {
        this.game.hud?.text(this.ctx, str, x, y, { shadow: true, ...o });
    }

    _render() {
        const ctx = this.ctx;
        ctx.setTransform(this.bk, 0, 0, this.bk, 0, 0);
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, this.VW, H);
        ctx.setTransform(this.bk, 0, 0, this.bk, this.ox * this.bk, 0); // coordenadas de la escena de D2
        if (!ASSETS) {
            this._txt('CARGANDO…', W / 2, H / 2, { align: 'center', font: 'font30', scale: 0.9 });
            return;
        }
        const s = this.screen;
        const bg = { cine: 'menu', main: 'menu', opts: 'menu', modes: 'menu', help: 'menu', select: 'select', create: 'create' }[s];
        const ext = this._extBg(bg);
        if (ext) ctx.drawImage(ext, -this.ox, 0, this.VW, H);
        const f = Math.floor(this.t * FPS);
        if (s === 'main' || s === 'opts' || s === 'modes' || s === 'help' || s === 'cine') {
            for (const n of ['logo_black_l', 'logo_black_r', 'logo_fire_l', 'logo_fire_r']) drawAnim(ctx, n, f, LOGO[0], LOGO[1]);
            this._txt('Fangame sin ánimo de lucro', W / 2, 578, { align: 'center', font: 'font16', scale: 0.55, color: '#8a8070' });
            if (this.version) this._txt('v' + this.version, 10 - this.ox, 578, { font: 'font16', scale: 0.55, color: '#8a8070' });
        } else if (s === 'select') this._renderSelect(ctx, f);
        else if (s === 'create') this._renderCreate(ctx, f);
        for (const b of this.buttons) this._renderButton(ctx, b);
    }

    _renderButton(ctx, b) {
        const states = ASSETS.meta.buttons[b.kind] || [];
        const down = this.pressed === b && states.length > 1;
        const im = ASSETS.img[states[down ? 1 : 0]];
        const hov = this.hoverBtn === b && b.el?.isConnected;
        if (hov) ctx.filter = 'brightness(1.35) sepia(0.55) saturate(1.6)';
        if (im) ctx.drawImage(im, b.x, b.y, b.w, b.h);
        ctx.filter = 'none';
        const lines = b.kind === 'tall' ? this._wrap(b.label, 16) : [b.label];
        // 0.93: letra más grande y legible en móvil (se encoge solo si no cabe en el botón)
        const want = b.kind === 'cancel' ? 0.46 : 0.66;
        const hud = this.game.hud;
        const sc = Math.min(want, ...lines.map((ln) => (b.w - 26) / Math.max(1, hud?.textWidth?.(ln, 'font30', 1) || 1)));
        const lh = 22 * (sc / 0.66);
        const y0 = b.y + b.h / 2 - (lines.length * lh) / 2 + (down ? 2 : 0) - 1;
        ctx.globalAlpha = b.enabled ? 1 : 0.45;
        // dos pasadas desplazadas: trazo más grueso y oscuro, legible en pantallas pequeñas
        for (const dx of [0, 0.8])
            lines.forEach((ln, i) =>
                this._txt(ln, b.x + b.w / 2 + dx + (down ? -1 : 0), y0 + i * lh, { align: 'center', font: 'font30', scale: sc, color: hov ? '#4a1200' : '#000000', shadow: false })
            );
        ctx.globalAlpha = 1;
    }

    _wrap(str, max) {
        const out = [];
        let cur = '';
        for (const w of str.split(' ')) {
            if (cur && (cur + ' ' + w).length > max) {
                out.push(cur);
                cur = w;
            } else cur = cur ? cur + ' ' + w : w;
        }
        if (cur) out.push(cur);
        return out;
    }

    _renderSelect(ctx, f) {
        const list = loadChars();
        const per = ROWS * 2;
        const cur = list[this.sel];
        if (cur) {
            this._txt(cur.name, 318, 22, { align: 'center', font: 'font30', scale: 1.05, color: '#e0c060' });
        }
        list.slice(this.page * per, this.page * per + per).forEach((c, j) => {
            const i = this.page * per + j;
            const [x, y] = this._boxXY(j);
            if (i === this.sel) {
                const sb = ASSETS.img[ASSETS.meta.buttons.selbox?.[0]];
                if (sb) ctx.drawImage(sb, x, y, 272, 93);
            }
            // la clase en miniatura (la marcada se mueve)
            // 0.93: textos y figura más grandes (se ajustan al ancho del recuadro)
            if (villainOf(c.classId)) {
                const a = this._vAnim(c.classId);
                const fr = a.sprite?.data.anims.nu?.frames?.[0]?.[0];
                const kb = a.sprite ? (0.74 * 2) / (a.sprite.data.scale || 2) : 1;
                if (i === this.sel) a.update(1 / 60);
                a.draw(ctx, x + 40, y + 84, { scale: fr ? Math.min(1, 74 / (fr[4] * kb)) : 0.5, filter: villainOf(c.classId).tint });
            } else drawAnim(ctx, c.classId + '_nu1', i === this.sel ? f : 0, x + 40, y + 86, { scale: 0.48 });
            const fit = (t, s) => Math.min(s, 180 / Math.max(1, this.game.hud?.textWidth?.(t, 'font16', 1) || 1));
            this._txt(c.name, x + 80, y + 6, { font: 'font16', scale: fit(c.name, 1.1), color: '#e0c060' });
            this._txt(CLASSES[c.classId].name, x + 80, y + 36, { font: 'font16', scale: fit(CLASSES[c.classId].name, 0.92), color: '#f0f0f0' });
            this._txt(runLabel(c), x + 80, y + 63, { font: 'font16', scale: fit(runLabel(c), 0.86), color: c.run ? '#5fc05f' : '#a89880' });
        });
    }

    _renderCreate(ctx, f) {
        if (this.villains) return this._renderVillains(ctx);
        const info = this.cls ? CLASSES[this.cls] : null;
        this._txt(info ? info.name.toUpperCase() : 'SELECCIONA UNA CLASE', W / 2, 18, { align: 'center', font: 'font30', scale: 0.85, color: '#c7b377' });
        if (this.lockMsg?.t > 0) {
            const n = unlockAct(this.lockMsg.cls);
            this._txt(`${CLASSES[this.lockMsg.cls].name}: completa el Acto ${ACT_NAMES[n]} del Survivor para desbloquearla`, W / 2, 58, { align: 'center', font: 'font16', scale: 0.74, color: '#e05040' });
        } else if (info?.desc) this._txt(info.desc, W / 2, 58, { align: 'center', font: 'font16', scale: 0.78, color: '#f0f0f0' });
        else if (this.hover) this._txt(CLASSES[this.hover].name, W / 2, 58, { align: 'center', font: 'font16', scale: 0.78, color: '#f0f0f0' });
        // de atrás adelante; la elegida (o la que se mueve) por delante de la hoguera
        const order = Object.keys(POS).sort((a, b) => POS[a][1] - POS[b][1]);
        const front = order.filter((c) => this.st[c] && this.st[c].a !== 'nu1');
        for (const c of order) if (!front.includes(c)) this._drawClass(ctx, c, f);
        drawAnim(ctx, 'fire', f, FIRE[0], FIRE[1]);
        for (const c of front) this._drawClass(ctx, c, f);
        if (this.cls) {
            this._txt('Nombre del personaje', 400, 490, { align: 'center', font: 'font16', scale: 0.72, color: '#e0c060' });
            const tb = ASSETS.img[ASSETS.meta.buttons.textbox?.[0]];
            if (tb) ctx.drawImage(tb, 316, 510, 169, 26);
            if (this.nameErr) this._txt(this.nameErr, 400, 542, { align: 'center', font: 'font16', scale: 0.66, color: '#e05040' });
        }
    }

    /** 0.96: roster de villanos: cada jefe con su sprite real; en sombra hasta vencerlo en el Survivor. */
    _renderVillains(ctx) {
        const info = this.cls ? VILLAINS[this.cls] : null;
        this._txt(info ? info.name.toUpperCase() : 'ROSTER DE VILLANOS', W / 2, 18, { align: 'center', font: 'font30', scale: 0.85, color: '#e05040' });
        const hud = this.game.hud;
        const fitS = (t, s) => Math.min(s, 760 / Math.max(1, hud?.textWidth?.(t, 'font16', 1) || 1));
        let sub;
        let col = '#f0f0f0';
        if (this.lockMsg?.t > 0) {
            const v = VILLAINS[this.lockMsg.cls];
            sub = v.merc ? `${v.name}: completa el Acto ${['I', 'II', 'III', 'IV', 'V'][v.act - 1]} del Survivor para contratarlo` : `${v.name}: véncelo en el Survivor para jugar con él`;
            col = '#e05040';
        } else if (info) sub = info.desc;
        else if (this.hover) sub = VILLAINS[this.hover].name;
        else sub = 'Vence a cada jefe en el Survivor para jugar con él';
        this._txt(sub, W / 2, 56, { align: 'center', font: 'font16', scale: fitS(sub, 0.9), color: col });
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(16, 84, W - 32, 6 * 66 + 8);
        const ROWN = ['I', 'II', 'III', 'IV', 'V', 'MERC'];
        for (let r = 0; r < 6; r++) this._txt(ROWN[r], 40, 92 + r * 66 + 22, { align: 'center', font: 'font16', scale: 0.7, color: '#c7b377' });
        for (const c of this._vCells()) {
            const v = VILLAINS[c.id];
            const a = this._vAnim(c.id);
            const sp = a.sprite;
            const fr = sp?.data.anims.nu?.frames?.[0]?.[0];
            const kb = sp ? (0.74 * 2) / (sp.data.scale || 2) : 1;
            const sc = fr ? Math.min(1.2, 56 / (fr[4] * kb)) : 0.5;
            const locked = !villainUnlocked(this.game.save, c.id);
            const sel = this.cls === c.id;
            if (sel || this.hover === c.id) {
                ctx.fillStyle = sel ? 'rgba(224,80,64,0.22)' : 'rgba(199,179,119,0.15)';
                ctx.fillRect(c.x - c.w / 2, c.y, c.w, c.h);
            }
            if (locked) ctx.filter = 'grayscale(1) brightness(0.55)';
            a.draw(ctx, c.x, c.y + c.h - 4, { scale: sc, filter: locked ? undefined : v.tint });
            ctx.filter = 'none';
            if (locked && this.hover === c.id) this._txt('BLOQUEADO', c.x, c.y + 20, { align: 'center', font: 'font16', scale: 0.6, color: '#d04030' });
        }
        if (this.cls) {
            this._txt('Nombre del personaje', 400, 490, { align: 'center', font: 'font16', scale: 0.72, color: '#e0c060' });
            const tb = ASSETS.img[ASSETS.meta.buttons.textbox?.[0]];
            if (tb) ctx.drawImage(tb, 316, 510, 169, 26);
            if (this.nameErr) this._txt(this.nameErr, 400, 542, { align: 'center', font: 'font16', scale: 0.66, color: '#e05040' });
        }
    }

    _drawClass(ctx, cls, f) {
        const [x, y] = POS[cls];
        const s = this.st[cls] || { a: 'nu1', t: 0 };
        const a = s.a === 'nu1' && this.hover === cls && !this.cls ? 'nu2' : s.a;
        const fi = s.once || s.a !== 'nu1' ? Math.floor(s.t * FPS) : f;
        const locked = !isUnlocked(this.game.save, cls);
        if (locked) ctx.filter = 'grayscale(1) brightness(0.35)'; // bloqueada: en sombra junto a la hoguera
        if (animState.get(`${cls}_${a}`) !== 'ready') drawAnim(ctx, `${cls}_nu1`, f, x, y); // mientras carga, quieta
        else {
            drawAnim(ctx, `${cls}_${a}`, fi, x, y);
            if (anim(`${cls}_${a}s`)) drawAnim(ctx, `${cls}_${a}s`, fi, x, y);
        }
        ctx.filter = 'none';
        if (locked && (this.hover === cls || this.lockMsg?.cls === cls)) this._txt('BLOQUEADO', x, y + 6, { align: 'center', font: 'font16', scale: 0.8, color: '#d04030' });
    }
}

/** Monta el frontend: se muestra en lugar de la pantalla de inicio de la plantilla. */
export function installFront(game) {
    if (typeof document === 'undefined') return null;
    const front = new D2Front(game);
    const ui = game.ui;
    const show = ui.showStart.bind(ui);
    const hide = ui.hideStart.bind(ui);
    ui.showStart = () => {
        show();
        front.show();
    };
    ui.hideStart = () => {
        hide();
        front.hide();
    };
    if (ui.els.startScreen?.style.display !== 'none') {
        front.show();
        front.playCine(['d2intro', 'd2xintro']); // 0.82: intros al abrir, se saltan con un toque o tecla
    }
    loadAssets();
    return front;
}
