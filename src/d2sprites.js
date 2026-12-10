/**
 * @module d2sprites
 * @description Sprites de Diablo II (extraídos del cliente y escalados x2 con
 * IA, ver tools/d2). Carga atlas WebP + JSON y anima personajes/monstruos en
 * 8 o 16 direcciones.
 *
 * Direcciones en el JSON: índice 0 = Sur (mirando a cámara) y en sentido
 * horario (Sur → Oeste → Norte → Este).
 */

import { GFX } from './gfx.js';

// Juego de sprites: 'sd' = originales de D2 (calidad Alta), 'hd' = mejorados con IA (Ultra).
let BASE = './assets/d2sd/';
let SPRITE_SET = 'sd';
export function setSpriteSet(set) {
    SPRITE_SET = set === 'hd' ? 'hd' : 'sd';
    BASE = SPRITE_SET === 'hd' ? './assets/d2/' : './assets/d2sd/';
}
export function spriteSet() {
    return SPRITE_SET;
}

/** Clase RPG → token del personaje en los MPQ. */
export const CLASS_TOKENS = {
    barbarian: 'ba',
    amazon: 'am',
    sorceress: 'so',
    necromancer: 'ne',
    paladin: 'pa',
    assassin: 'ai',
    druid: 'dz'
};

/** Clases cuyo ataque automático se ve mejor con la animación de lanzar hechizo. */
const CASTER_CLASSES = new Set(['so', 'ne', 'dz']);

/**
 * Enemigo de la plantilla → monstruo de D2.
 * scale: tamaño relativo; tint: filtro CSS opcional para variantes.
 */
export const ENEMY_SPRITES = {
    bat: { tok: 'si', scale: 1 },
    zombie: { tok: 'zm', scale: 1 },
    skeleton: { tok: 'sk', scale: 1 },
    wolf: { tok: 'fa', scale: 1.05, tint: 'saturate(1.3)' },
    golem: { tok: 'bh', scale: 0.8 },
    ghost: { tok: 'cr', scale: 1, alpha: 0.75, tint: 'hue-rotate(180deg) brightness(1.2)', noCorpse: true },
    mage: { tok: 'fs', scale: 1 },
    slime: { tok: 'zm', scale: 1.15, tint: 'hue-rotate(70deg) saturate(1.6)' },
    slimeling: { tok: 'fa', scale: 0.8, tint: 'hue-rotate(90deg)' },
    bomber: { tok: 'fa', scale: 1, tint: 'hue-rotate(-20deg) saturate(2) brightness(1.2)' },
    illusionist: { tok: 'cr', scale: 1, tint: 'hue-rotate(260deg)' },
    // Jefes
    reaper: { tok: 'an', scale: 1.2 },
    necromancer: { tok: 'fs', scale: 1.9, tint: 'hue-rotate(200deg) saturate(1.4)' },
    void_lord: { tok: 'bh', scale: 1.3, tint: 'hue-rotate(260deg) saturate(1.3)' },
    ice_queen: { tok: 'cr', scale: 1.7, tint: 'hue-rotate(170deg) brightness(1.3)' },
    chrono_lich: { tok: 'an', scale: 1.45, tint: 'hue-rotate(220deg) brightness(1.1)' }
};

// Tintes por fotograma (no por hoja): una hoja de 2048 px copiada por cada
// color de campeón/estado llenaba la memoria del móvil. Aquí solo se guardan
// los fotogramas usados, con un límite (se descartan los más antiguos).
const tintCache = new Map(); // clave -> canvas
const TINT_MAX = 700; // 0.79: antes 3000 lienzos teñidos (mucha memoria de vídeo en el móvil)
// Presupuesto de tintes nuevos por fotograma: crear un lienzo con filtro es lo
// caro; si se acaba, ese monstruo se dibuja sin tinte en este fotograma y lo
// recibe en el siguiente (no se nota y evita los tirones con hordas).
let tintBudget = 6;
export function resetTintBudget(n = 6) {
    tintBudget = n;
}
export function tintedFrame(img, sx, sy, sw, sh, filter, key, full = false) {
    let c = tintCache.get(key);
    if (c) {
        tintCache.delete(key);
        tintCache.set(key, c); // más reciente
        return c;
    }
    if (typeof document === 'undefined' || tintBudget <= 0) return null;
    tintBudget--;
    // en Ultra (hojas x2) la copia teñida de los monstruos se guarda a media resolución: 4 veces menos memoria
    // y trabajo; el héroe (0.76) siempre a resolución completa para que no se vea pixelado al recibir un estado
    const f = SPRITE_SET === 'hd' && !full ? 0.5 : 1;
    c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * f));
    c.height = Math.max(1, Math.round(sh * f));
    const g = c.getContext('2d');
    g.filter = filter;
    g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    tintCache.set(key, c);
    if (tintCache.size > TINT_MAX) tintCache.delete(tintCache.keys().next().value);
    return c;
}

/** Escala de dibujo: píxeles del atlas (x2) → píxeles del mundo. */
export const DRAW_SCALE = 0.74;
/** Píxeles de D2 → píxeles del mundo (1,48), sea cual sea el juego de sprites. */
export const D2_PX = DRAW_SCALE * 2;

const sprites = new Map(); // key 'chars/ba' -> { data, images:{mode:[img]} }
const loading = new Map();

/**
 * 0.79.1: carga una imagen como ImageBitmap decodificado FUERA del hilo principal (fetch → blob →
 * createImageBitmap). Con <img> + decode() el navegador podía tirar la decodificación y repetirla en el
 * primer dibujo: tirones de 0,1–0,5 s al subir de nivel o al golpear con algo nuevo.
 * Si algo falla (navegador viejo…), vuelve al <img> de siempre. null si la imagen no existe.
 */
/* global createImageBitmap */
export function loadBitmap(src) {
    const viaImg = () =>
        new Promise((ok) => {
            const im = new Image();
            im.onload = () => (im.decode ? im.decode().catch(() => null).then(() => ok(im)) : ok(im));
            im.onerror = () => ok(null);
            im.src = src;
        });
    if (typeof createImageBitmap !== 'function' || typeof fetch !== 'function') return viaImg();
    return fetch(src)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status))))
        .then((b) => createImageBitmap(b))
        .catch(viaImg);
}

function loadImage(src) {
    return loadBitmap(src).then((im) => im || Promise.reject(new Error('No se pudo cargar ' + src)));
}

const SETS = new Set(['chars', 'monsters', 'missiles']);
const EAGER = ['nu', 'wl', 'a1', 'dt', 'all'];

/**
 * 1.0: «calienta» una imagen recién cargada dibujándola una vez fuera de pantalla, en un momento libre, para que la
 * GPU la suba antes del combate (en el móvil, la primera vez que se dibujaba una hoja nueva daba un tirón).
 */
let warmCtx = null;
const warmQ = [];
function warmTick() {
    const t0 = performance.now();
    while (warmQ.length && performance.now() - t0 < 4) {
        const im = warmQ.shift();
        try {
            warmCtx.drawImage(im, 0, 0, 2, 2);
        } catch {
            /* imagen no válida */
        }
    }
    if (warmQ.length) setTimeout(warmTick, 30);
}
export function warmImage(im) {
    if (!im || typeof document === 'undefined') return;
    if (!warmCtx) {
        const c = document.createElement('canvas');
        c.width = c.height = 256; // a partir de este tamaño el lienzo va por GPU
        warmCtx = c.getContext('2d');
    }
    if (!warmCtx) return;
    warmQ.push(im);
    if (warmQ.length === 1) setTimeout(warmTick, 30);
}

/** Carga las hojas de una animación (solo cuando hace falta). */
function loadMode(sp, mode) {
    if (sp.images[mode] || sp.pending[mode] || !sp.data.anims[mode]) return sp.pending[mode] || Promise.resolve();
    const a = sp.data.anims[mode];
    const p = Promise.all(a.sheets.map((s) => loadImage(`${sp.base}${sp.key}/${s}`)))
        .then((imgs) => {
            sp.images[mode] = imgs;
            for (const im of imgs) warmImage(im);
        })
        .catch((e) => console.warn('[d2sprites]', e.message));
    sp.pending[mode] = p;
    return p;
}

/** Carga (una vez) el sprite `kind/tok`. Devuelve una promesa. */
export function loadSprite(kind, tok) {
    const key = `${kind}/${tok}`;
    if (sprites.has(key)) return Promise.resolve(sprites.get(key));
    if (loading.has(key)) return loading.get(key);
    let base = SETS.has(kind) ? BASE : './assets/d2/';
    const p = (async () => {
        let res = await fetch(`${base}${key}/sprite.json`).catch(() => null);
        // 0.83: los monstruos de los Actos II–V aún no tienen HD; se usan los originales
        if (!res?.ok && base === './assets/d2/' && SETS.has(kind)) {
            base = './assets/d2sd/';
            res = await fetch(`${base}${key}/sprite.json`);
        }
        if (!res?.ok) throw new Error('sin sprite ' + key);
        const data = await res.json();
        const sp = { key, base, data, images: {}, pending: {} };
        // las animaciones habituales primero; el resto, al usarse
        const modes = Object.keys(data.anims);
        const eager = modes.filter((m) => EAGER.includes(m));
        await Promise.all((eager.length ? eager : modes.slice(0, 1)).map((m) => loadMode(sp, m)));
        sprites.set(key, sp);
        return sp;
    })();
    loading.set(key, p);
    // Un fallo queda recordado: no se reintenta en cada enemigo.
    p.catch((e) => console.warn('[d2sprites]', e.message));
    return p;
}

/**
 * 0.76.1: cambia entre sprites clásicos y escalados SIN recargar la página (antes, al aceptar,
 * el juego se recargaba y te sacaba de la partida). Vuelve a cargar todo lo que ya estaba cargado.
 */
export function swapSpriteSet(set) {
    const prev = SPRITE_SET;
    setSpriteSet(set);
    if (prev === SPRITE_SET) return Promise.resolve();
    const keys = [...sprites.keys(), ...loading.keys()].filter((k) => SETS.has(k.split('/')[0]));
    const uniq = [...new Set(keys)];
    for (const k of uniq) {
        sprites.delete(k);
        loading.delete(k);
    }
    tintCache.clear();
    return Promise.allSettled(uniq.map((k) => loadSprite(...k.split('/'))));
}

/** 0.83: suelta un sprite que ya no se usa (monstruos del acto anterior) para no llenar la memoria. */
export function releaseSprite(kind, tok) {
    const key = `${kind}/${tok}`;
    const sp = sprites.get(key);
    sprites.delete(key);
    loading.delete(key);
    for (const imgs of Object.values(sp?.images || {})) for (const im of imgs) im?.close?.();
}

export function getSprite(kind, tok) {
    return sprites.get(`${kind}/${tok}`) || null;
}

/** 0.79: efectos que se usarán (habilidades de la clase, golpes): se cargan al empezar, no en mitad del combate. */
let extraPreload = [];
export function setExtraPreload(list) {
    extraPreload = list || [];
}

/** Precarga la clase elegida y todos los monstruos usados. */
export function preloadAll(classId, onProgress) {
    const jobs = extraPreload.map((t) => ['missiles', t]);
    const tok = CLASS_TOKENS[classId];
    if (tok) jobs.push(['chars', tok]);
    if (tok === 'dz') jobs.push(['monsters', '40'], ['monsters', 'TG']); // Hombre lobo y Hombre oso (caminos de la Druida)
    const mons = new Set(Object.values(ENEMY_SPRITES).filter((m) => !m.act).map((m) => m.tok)); // 0.83: cada acto carga los suyos
    for (const m of mons) jobs.push(['monsters', m]);
    let done = 0;
    return Promise.allSettled(
        jobs.map(([k, t]) =>
            loadSprite(k, t).finally(() => {
                done++;
                onProgress?.(done / jobs.length);
            })
        )
    );
}

/** Índice de dirección (0 = Sur, sentido horario) a partir de un vector. */
export function dirIndex(dx, dy, ndirs) {
    if (!dx && !dy) return 0;
    // 1.0: como D2, las direcciones son uniformes en el mundo isométrico (subceldas), no en pantalla: la diagonal
    // del rombo (2:1) es una dirección principal. Antes el cuerpo apuntaba ~18° fuera del paso y parecía resbalar.
    const wx = dx / 32 + dy / 16;
    const wy = dy / 16 - dx / 32;
    let a = Math.atan2(wy, wx) - Math.PI / 4;
    const step = (Math.PI * 2) / ndirs;
    let i = Math.round(a / step) % ndirs;
    if (i < 0) i += ndirs;
    return i;
}

/**
 * Reproductor de animaciones para una entidad.
 * mode: 'nu' quieto, 'rn'/'wl' moverse, 'a1' ataque, 'sc' hechizo,
 *       'gh' recibir golpe, 'dt' muerte.
 */
export class Animator {
    constructor(kind, tok) {
        this.kind = kind;
        this.tok = tok;
        this.mode = 'nu';
        this.t = 0;
        this.once = false;
        this.done = false;
        this.dirVec = { x: 0, y: 1 };
        this.speedMul = 1;
        loadSprite(kind, tok);
    }

    get sprite() {
        return getSprite(this.kind, this.tok);
    }

    has(mode) {
        return !!this.sprite?.data.anims[mode];
    }

    /** Cambia de animación. `once` = no repetir (ataques, golpe, muerte). */
    play(mode, once = false, speedMul = 1) {
        if (!this.has(mode)) {
            // alternativas razonables
            const alt = { rn: 'wl', wl: 'rn', sc: 'a1', gh: null, dt: null }[mode];
            if (alt && this.has(alt)) mode = alt;
            else if (!this.sprite) {
                // aún cargando: recordar también si es de una sola vez (si no, un efecto o
                // una caída se repetiría en bucle al terminar de cargar)
                this.mode = mode;
                this.t = 0;
                this.once = once;
                this.done = false;
                this.speedMul = speedMul;
                return;
            } else return;
        }
        if (this.mode === mode && !once && !this.once) {
            this.speedMul = speedMul;
            return;
        }
        this.mode = mode;
        this.t = 0;
        this.once = once;
        this.done = false;
        this.speedMul = speedMul;
    }

    /** ¿Está reproduciendo una animación de una sola vez sin terminar? */
    get busy() {
        return this.once && !this.done;
    }

    face(dx, dy) {
        if (dx || dy) {
            this.dirVec.x = dx;
            this.dirVec.y = dy;
        }
    }

    update(dt) {
        this.t += dt * this.speedMul;
        const a = this.sprite?.data.anims[this.mode];
        if (a && this.once && this.t * a.fps >= a.n) this.done = true;
    }

    /** Fracción de la animación actual (0..1). */
    get progress() {
        const a = this.sprite?.data.anims[this.mode];
        if (!a) return 1;
        return Math.min(1, (this.t * a.fps) / a.n);
    }

    /**
     * Dibuja con los pies en (x, y). Devuelve false si el sprite aún no está.
     * opts: { scale, alpha, filter, flash }
     */
    draw(ctx, x, y, opts = {}) {
        const sp = this.sprite;
        if (!sp) return false;
        let mode = this.mode;
        if (!sp.images[mode]) {
            loadMode(sp, mode);
            mode = sp.images.nu ? 'nu' : Object.keys(sp.images)[0];
            if (!mode) return false;
        }
        const a = sp.data.anims[mode];
        const imgs = sp.images[mode];
        const di = dirIndex(this.dirVec.x, this.dirVec.y, a.dirs);
        let fi = Math.floor(this.t * a.fps);
        fi = this.once ? Math.min(fi, a.n - 1) : fi % a.n;
        const f = a.frames[di]?.[fi];
        if (!f) return true;
        const [si, sx, sy, sw, sh, ox, oy] = f;
        const k = ((DRAW_SCALE * 2) / (sp.data.scale || 2)) * (opts.scale ?? 1);
        const prevA = ctx.globalAlpha;
        if (opts.alpha !== undefined) ctx.globalAlpha = prevA * opts.alpha;
        let src = imgs[si];
        let fx = sx,
            fy = sy;
        let srcW = sw,
            srcH = sh;
        if (opts.filter) {
            const tf = tintedFrame(src, sx, sy, sw, sh, opts.filter, `${sp.key}|${mode}|${si}|${sx}|${sy}|${opts.filter}`, !!opts.fullTint || sp.data.scale === 1); // 0.83: un sprite SD en modo HD no se reduce más
            if (tf) {
                src = tf;
                fx = fy = 0;
                srcW = tf.width;
                srcH = tf.height;
            }
        }
        const dx = x + ox * k, dy = y + oy * k, dw = sw * k, dh = sh * k;
        const op0 = ctx.globalCompositeOperation;
        if (opts.blend === 'add' || opts.blend === 'lighter' || sp.data.blend === 'add') ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(src, fx, fy, srcW, srcH, dx, dy, dw, dh);
        ctx.globalCompositeOperation = op0;
        if (opts.flash) {
            // destello de golpe: segunda pasada aditiva
            const op = ctx.globalCompositeOperation;
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = prevA * 0.55;
            ctx.drawImage(src, fx, fy, srcW, srcH, dx, dy, dw, dh);
            ctx.globalCompositeOperation = op;
        }
        ctx.globalAlpha = prevA;
        return true;
    }
}

export function isCaster(tok) {
    return CASTER_CLASSES.has(tok);
}

/** Sombra elíptica bajo los pies. */
let shadowImg = null;
export function drawShadow(ctx, x, y, r) {
    if (!GFX.get().shadows) return;
    // sombra pre-dibujada (una imagen): mucho más barata que un trazado por actor
    if (!shadowImg && typeof document !== 'undefined') {
        shadowImg = document.createElement('canvas');
        shadowImg.width = 64;
        shadowImg.height = 28;
        const g = shadowImg.getContext('2d');
        g.fillStyle = 'rgba(0,0,0,0.38)';
        g.beginPath();
        g.ellipse(32, 14, 31, 13, 0, 0, Math.PI * 2);
        g.fill();
    }
    if (shadowImg) ctx.drawImage(shadowImg, x - r, y - r * 0.42, r * 2, r * 0.84);
}

/**
 * Cadáver: reproduce la muerte del monstruo y se desvanece. Se dibuja bajo
 * los vivos. (Sustituye a que el enemigo desaparezca de golpe.)
 */
export class Corpse {
    constructor(enemy, map) {
        this.x = enemy.x;
        this.y = enemy.y;
        this.map = map;
        this.anim = new Animator('monsters', map.tok);
        this.anim.dirVec = { ...(enemy.anim?.dirVec || { x: 0, y: 1 }) };
        this.anim.play('dt', true);
        this.maxHp = enemy.maxHp || 40; // para Explosión de cadáveres
        this.typeId = enemy.type?.id || null; // el Chamán caído resucita Caídos
        this.hpMult = enemy._hpMult || 1;
        this.dmgMult = enemy._dmgMult || 1;
        this.life = 6;
        this.shouldRemove = false;
    }

    update(dt) {
        this.anim.update(dt);
        this.life -= dt;
        // 0.78: los espectros no dejan cadáver (como en D2): antes su último fotograma, una columna de humo
        // azulada, se quedaba congelado unos segundos y parecía una «llama» fija en el suelo
        if (this.map.noCorpse && this.anim.done && this.life > 0.4) this.life = 0.4;
        if (this.life <= 0 || !this.anim.sprite) this.shouldRemove = true;
    }

    render(ctx) {
        const fade = this.map.noCorpse ? 0.4 : 1.5;
        const alpha = Math.min(1, this.life / fade) * (this.map.alpha ?? 1);
        this.anim.draw(ctx, this.x, this.y, { scale: this.map.scale, alpha, filter: this.map.tint });
    }
}
