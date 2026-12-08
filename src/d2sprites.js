/**
 * @module d2sprites
 * @description Sprites de Diablo II (extraídos del cliente y escalados x2 con
 * IA, ver tools/d2). Carga atlas WebP + JSON y anima personajes/monstruos en
 * 8 o 16 direcciones.
 *
 * Direcciones en el JSON: índice 0 = Sur (mirando a cámara) y en sentido
 * horario (Sur → Oeste → Norte → Este).
 */

const BASE = './assets/d2/';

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
    ghost: { tok: 'cr', scale: 1, alpha: 0.75, tint: 'hue-rotate(180deg) brightness(1.2)' },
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

const tintCache = new Map(); // img -> Map(filter -> canvas)

/** Copia de una hoja con un filtro CSS aplicado (se calcula una sola vez). */
function tinted(img, filter) {
    let m = tintCache.get(img);
    if (!m) tintCache.set(img, (m = new Map()));
    let c = m.get(filter);
    if (c) return c;
    if (typeof document === 'undefined') return img;
    c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const g = c.getContext('2d');
    g.filter = filter;
    g.drawImage(img, 0, 0);
    m.set(filter, c);
    return c;
}

/** Escala de dibujo: píxeles del atlas (x2) → píxeles del mundo. */
export const DRAW_SCALE = 0.74;

const sprites = new Map(); // key 'chars/ba' -> { data, images:{mode:[img]} }
const loading = new Map();

function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('No se pudo cargar ' + src));
        img.src = src;
    });
}

/** Carga (una vez) el sprite `kind/tok`. Devuelve una promesa. */
export function loadSprite(kind, tok) {
    const key = `${kind}/${tok}`;
    if (sprites.has(key)) return Promise.resolve(sprites.get(key));
    if (loading.has(key)) return loading.get(key);
    const p = (async () => {
        const res = await fetch(`${BASE}${key}/sprite.json`);
        if (!res.ok) throw new Error('sin sprite ' + key);
        const data = await res.json();
        const images = {};
        await Promise.all(
            Object.entries(data.anims).map(async ([mode, a]) => {
                images[mode] = await Promise.all(a.sheets.map((s) => loadImage(`${BASE}${key}/${s}`)));
            })
        );
        const sp = { key, data, images };
        sprites.set(key, sp);
        return sp;
    })();
    loading.set(key, p);
    // Un fallo queda recordado: no se reintenta en cada enemigo.
    p.catch((e) => console.warn('[d2sprites]', e.message));
    return p;
}

export function getSprite(kind, tok) {
    return sprites.get(`${kind}/${tok}`) || null;
}

/** Precarga la clase elegida y todos los monstruos usados. */
export function preloadAll(classId, onProgress) {
    const jobs = [];
    const tok = CLASS_TOKENS[classId];
    if (tok) jobs.push(['chars', tok]);
    const mons = new Set(Object.values(ENEMY_SPRITES).map((m) => m.tok));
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
    // En pantalla (y hacia abajo) el ángulo crece en sentido horario; Sur = 90°.
    let a = Math.atan2(dy, dx) - Math.PI / 2;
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
                this.mode = mode;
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
        const a = sp.data.anims[this.mode] || sp.data.anims.nu || Object.values(sp.data.anims)[0];
        const imgs = sp.images[this.mode] || sp.images.nu || Object.values(sp.images)[0];
        const di = dirIndex(this.dirVec.x, this.dirVec.y, a.dirs);
        let fi = Math.floor(this.t * a.fps);
        fi = this.once ? Math.min(fi, a.n - 1) : fi % a.n;
        const f = a.frames[di]?.[fi];
        if (!f) return true;
        const [si, sx, sy, sw, sh, ox, oy] = f;
        const k = DRAW_SCALE * (opts.scale ?? 1);
        const prevA = ctx.globalAlpha;
        if (opts.alpha !== undefined) ctx.globalAlpha = prevA * opts.alpha;
        // Los tintes se pre-renderizan una vez por hoja: ctx.filter por dibujo es
        // muy lento en móviles con cientos de enemigos.
        const src = opts.filter ? tinted(imgs[si], opts.filter) : imgs[si];
        const dx = x + ox * k, dy = y + oy * k, dw = sw * k, dh = sh * k;
        const op0 = ctx.globalCompositeOperation;
        if (opts.blend === 'add' || sp.data.blend === 'add') ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
        ctx.globalCompositeOperation = op0;
        if (opts.flash) {
            // destello de golpe: segunda pasada aditiva
            const op = ctx.globalCompositeOperation;
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = prevA * 0.55;
            ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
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
export function drawShadow(ctx, x, y, r) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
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
        if (this.life <= 0 || !this.anim.sprite) this.shouldRemove = true;
    }

    render(ctx) {
        const alpha = Math.min(1, this.life / 1.5) * (this.map.alpha ?? 1);
        this.anim.draw(ctx, this.x, this.y, { scale: this.map.scale, alpha, filter: this.map.tint });
    }
}
