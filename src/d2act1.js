/**
 * Acto I "en serio" (0.4): el modo Survivor recorre las zonas del Acto I en
 * 15 minutos con sus monstruos reales, sus comportamientos de D2, campeones y
 * únicos con afijos, y los jefes del acto hasta Andariel.
 *
 *  0:00 Páramo de Sangre · 2:30 Campo Frío · 5:00 Cementerio ·
 *  7:30 Campos de Piedra y Tristram · 10:00 Monasterio · 12:30 Catacumbas ·
 *  15:00 Andariel.
 *
 * El suelo y los árboles son las losetas originales del Páramo (DT1).
 */
import { CONFIG, spawnRadius } from './config.js';
import { Enemy } from './entities.js';
import { Animator, ENEMY_SPRITES, D2_PX, spriteSet, loadBitmap, loadSprite, releaseSprite } from './d2sprites.js';
import { GFX } from './gfx.js';
import { monsterHits, playerRes, MLVL, DIFFS, ACT_TIME } from './d2rules.js';
import { currentCharId, getChar, updateChar } from './d2chars.js';
import { ZONE_MUSIC, BOSS_MUSIC } from './d2music.js';
import { ACTS, ACT_MONSTERS, ACT_SPRITES, SPRITE_TINT, EXTRA_BOSSES } from './d2acts.js';
import { unlockForAct } from './d2unlocks.js';
import { unlockVillainsFor } from './d2villains.js';
import { CLASSES } from './rpg-data.js';

// ------------------------------------------------------------------ sprites
Object.assign(ENEMY_SPRITES, {
    a1_fallen: { tok: 'fa', scale: 1 },
    a1_shaman: { tok: 'fs', scale: 1 },
    a1_zombie: { tok: 'zm', scale: 1 },
    a1_quill: { tok: 'si', scale: 1 },
    a1_crow: { tok: 'bk', scale: 1.1 },
    a1_hunter: { tok: 'cr', scale: 1 },
    a1_archer: { tok: 'ca', scale: 1 },
    a1_skeleton: { tok: 'sk', scale: 1 },
    a1_skarcher: { tok: 'sa', scale: 1 },
    a1_ghost: { tok: 'wr', scale: 1, alpha: 0.78, noCorpse: true }, // como en D2, el espectro se desvanece sin dejar cadáver
    a1_goat: { tok: 'gm', scale: 1 },
    a1_brute: { tok: 'ye', scale: 0.95 },
    // jefes
    b_corpsefire: { tok: 'zm', scale: 1.35, tint: 'hue-rotate(60deg) saturate(1.6) brightness(0.9)' },
    b_bishibosh: { tok: 'fs', scale: 1.3, tint: 'hue-rotate(-30deg) saturate(1.8) brightness(1.15)' },
    b_bloodraven: { tok: 'ca', scale: 1.25, tint: 'saturate(1.6) hue-rotate(-15deg) brightness(1.1)' },
    b_griswold: { tok: 'gz', scale: 1.35 },
    b_smith: { tok: '5p', scale: 1.15 },
    b_andariel: { tok: 'an', scale: 1.3 }
});

/** Monstruos del Acto I (valores en la escala del survivor). */
const M = {
    fallen: { id: 'a1_fallen', name: 'Caído', hp: 14, speed: 108, damage: 9, exp: 9, color: '#c04030', size: 13, tag: 'fallen' },
    shaman: { id: 'a1_shaman', name: 'Chamán caído', hp: 20, speed: 80, damage: 8, exp: 16, color: '#d06030', size: 13, tag: 'shaman', res: { fire: 25 } },
    zombie: { id: 'a1_zombie', name: 'Zombi', hp: 34, speed: 55, damage: 15, exp: 14, color: '#5a7a40', size: 17, res: { pois: 50 } },
    quill: { id: 'a1_quill', name: 'Rata espinosa', hp: 12, speed: 90, damage: 6, exp: 9, color: '#806040', size: 12, tag: 'quill' },
    crow: { id: 'a1_crow', name: 'Cuervo inmundo', hp: 8, speed: 175, damage: 6, exp: 8, color: '#404060', size: 11, tag: 'crow' },
    hunter: { id: 'a1_hunter', name: 'Cazadora oscura', hp: 26, speed: 112, damage: 13, exp: 16, color: '#a03050', size: 14 },
    archer: { id: 'a1_archer', name: 'Arquera oscura', hp: 20, speed: 95, damage: 8, exp: 17, color: '#a03050', size: 14, tag: 'archer', missile: 'arrow' },
    skeleton: { id: 'a1_skeleton', name: 'Esqueleto', hp: 26, speed: 92, damage: 12, exp: 13, color: '#d8d0b0', size: 14, res: { pois: 50 } },
    skarcher: { id: 'a1_skarcher', name: 'Arquero esqueleto', hp: 20, speed: 85, damage: 8, exp: 15, color: '#d8d0b0', size: 14, tag: 'archer', missile: 'arrow', res: { pois: 50 } },
    ghost: { id: 'a1_ghost', name: 'Espectro', hp: 22, speed: 100, damage: 10, exp: 18, color: '#8080ff', size: 14, tag: 'ghost', res: { phys: 20, pois: 50 } },
    goat: { id: 'a1_goat', name: 'Clan Lunar', hp: 40, speed: 100, damage: 17, exp: 22, color: '#806040', size: 16 },
    brute: { id: 'a1_brute', name: 'Bestia gargantúa', hp: 75, speed: 70, damage: 24, exp: 34, color: '#604020', size: 22, tag: 'brute' }
};
for (const k in M) M[k].archetype = 'chaser';

/** Jefes del Acto I (únicos con nombre, sus súbditos y sus afijos). */
const BOSSES = [
    { at: 120, id: 'b_corpsefire', name: 'Cadáver Ensangrentado', base: 'zombie', hp: 420, speed: 60, damage: 22, exp: 260, size: 26, minions: ['zombie', 5], affixes: ['spectral'], quote: 'La Guarida del Mal', res: { pois: 50 } },
    { at: 270, id: 'b_bishibosh', name: 'Bishibosh', base: 'shaman', hp: 360, speed: 85, damage: 16, exp: 300, size: 22, minions: ['fallen', 8], affixes: ['fire', 'magicres'], tag: 'shaman', quote: 'Campo Frío', res: { fire: 25 } },
    { at: 420, id: 'b_bloodraven', name: 'Cuervo de Sangre', base: 'archer', hp: 620, speed: 110, damage: 18, exp: 420, size: 22, minions: null, affixes: ['multishot'], tag: 'bloodraven', missile: 'firearrow', quote: 'El Cementerio', res: { fire: 50, cold: 50, ltng: 50, pois: 50 } },
    { at: 570, id: 'b_griswold', name: 'Griswold', base: 'zombie', hp: 1100, speed: 62, damage: 34, exp: 520, size: 26, minions: ['zombie', 4], affixes: ['cursed', 'strong'], quote: 'Tristram', res: { pois: 50 } },
    { at: 720, id: 'b_smith', name: 'El Herrero', base: 'brute', hp: 1300, speed: 78, damage: 40, exp: 600, size: 28, minions: ['hunter', 4], affixes: ['strong'], quote: 'El Cuartel', res: { pois: -50 } },
    // 0.96: jefes de la Historia también en el Survivor (desbloquean su villano)
    { at: 810, id: 'b_countess', name: 'La Condesa', base: 'hunter', hp: 1700, speed: 105, damage: 30, exp: 900, size: 20, minions: ['ghost', 4], affixes: ['fire'], quote: 'La Torre Olvidada', res: { fire: 50, cold: 50 } },
    { at: 900, id: 'b_andariel', name: 'Andariel', base: 'hunter', hp: 3600, speed: 98, damage: 38, exp: 2000, size: 34, minions: null, affixes: [], tag: 'andariel', quote: 'Doncella de la Angustia', final: true, res: { fire: -50, cold: 50, ltng: 50, pois: 80 } }
];

/** Zonas del acto: monstruos, tono del suelo y árboles. */
const ZONES = [
    { from: 0, name: 'PÁRAMO DE SANGRE', pool: { fallen: 4, zombie: 3, quill: 3, crow: 2 }, camp: 'fallen', shade: null, trees: 1 },
    { from: 150, name: 'CAMPO FRÍO', pool: { fallen: 3, hunter: 3, crow: 3, archer: 2, quill: 1 }, camp: 'fallen', shade: 'rgba(40,60,90,0.12)', trees: 1 },
    { from: 300, name: 'EL CEMENTERIO', pool: { skeleton: 4, zombie: 3, skarcher: 3, ghost: 2 }, camp: null, shade: 'rgba(20,15,40,0.32)', trees: 0.5 },
    { from: 450, name: 'CAMPOS DE PIEDRA · TRISTRAM', pool: { fallen: 2, goat: 3, brute: 2, zombie: 2, skeleton: 2, quill: 1 }, camp: 'fallen', shade: 'rgba(60,40,20,0.14)', trees: 0.8 },
    { from: 600, name: 'EL MONASTERIO', pool: { hunter: 3, archer: 3, ghost: 2, goat: 2, brute: 2 }, camp: null, shade: 'rgba(30,20,20,0.3)', trees: 0.4 },
    { from: 750, name: 'LAS CATACUMBAS', pool: { ghost: 3, skeleton: 2, skarcher: 2, hunter: 3, archer: 2, brute: 1 }, camp: null, shade: 'rgba(0,0,0,0.5)', trees: 0 }
];

// 0.83: Actos II–V
Object.assign(M, ACT_MONSTERS);
for (const [act, map] of Object.entries(ACT_SPRITES)) {
    for (const [id, tok] of Object.entries(map)) ENEMY_SPRITES[id] = { tok, scale: 1, ...SPRITE_TINT[id], act: +act };
}
ZONES.forEach((z, i) => (z.music = ZONE_MUSIC[i]));
const ACT_LIST = [{ n: 1, name: 'ACTO I', zones: ZONES, bosses: BOSSES, tiles: 'act1' }, ...ACTS.map((a) => ({ ...a, tiles: 'act' + a.n }))];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

/** Tokens de sprite que usa un acto (sus zonas, jefes, súbditos e invocaciones). */
export function actTokens(a) {
    const keys = new Set();
    for (const z of a.zones) for (const k in z.pool) keys.add(k);
    const toks = new Set();
    for (const b of a.bosses) {
        for (const bb of [b, ...(b.also || []).map((id) => EXTRA_BOSSES[id])]) {
            keys.add(bb.base);
            if (bb.minions) keys.add(bb.minions[0]);
            if (bb.summon) keys.add(bb.summon[0]);
            if (ENEMY_SPRITES[bb.id]) toks.add(ENEMY_SPRITES[bb.id].tok);
        }
    }
    for (const k of keys) if (M[k] && ENEMY_SPRITES[M[k].id]) toks.add(ENEMY_SPRITES[M[k].id].tok);
    return toks;
}

const AFFIX_NAMES = {
    fast: 'Extra rápido',
    strong: 'Extra fuerte',
    fire: 'Encantado de fuego',
    cold: 'Encantado de frío',
    light: 'Encantado de rayos',
    stone: 'Piel de piedra',
    cursed: 'Maldito',
    manaburn: 'Quemamaná',
    spectral: 'Golpe espectral',
    magicres: 'Resistente a la magia',
    multishot: 'Disparo múltiple',
    poisonres: 'Inmune al veneno'
};
const IMMUNE_NAMES = { phys: 'Inmune a lo físico', fire: 'Inmune al fuego', cold: 'Inmune al frío', ltng: 'Inmune a los rayos', pois: 'Inmune al veneno', mag: 'Inmune a la magia' };
function addRes(e, el, v) {
    e.res = e.res || {};
    e.res[el] = (e.res[el] || 0) + v;
}
export function immunities(e) {
    return Object.entries(e.res || {})
        .filter(([, v]) => v >= 100)
        .map(([k]) => IMMUNE_NAMES[k]);
}
const RANDOM_AFFIXES = ['fast', 'strong', 'fire', 'cold', 'light', 'stone', 'cursed', 'manaburn'];
const UNIQUE_PREFIX = ['Sangre', 'Hueso', 'Muerte', 'Sombra', 'Grieta', 'Fuego', 'Hiel', 'Plaga', 'Ruina', 'Furia'];
const UNIQUE_SUFFIX = ['Mordisco', 'Garra', 'Hacha', 'Aullido', 'Rasgador', 'Colmillo', 'Brasa', 'Tumba', 'Espina'];

const rnd = (a, b) => a + Math.random() * (b - a);
const pickW = (pool) => {
    let tot = 0;
    for (const k in pool) tot += pool[k];
    let r = Math.random() * tot;
    for (const k in pool) {
        r -= pool[k];
        if (r <= 0) return k;
    }
    return Object.keys(pool)[0];
};

// ------------------------------------------------------- proyectiles de D2
const EL_HIT_COLOR = { fire: '#ff8a3a', cold: '#8fd0ff', ltng: '#fff3a0', pois: '#7dff6a', phys: '#ff6644' };
/** Proyectil enemigo con sprite de D2 (flechas, bolas de fuego, veneno…). */
class D2EnemyMissile {
    constructor(x, y, ang, o) {
        this.x = x;
        this.y = y;
        this.vx = Math.cos(ang) * o.speed;
        this.vy = Math.sin(ang) * o.speed;
        this.damage = o.damage;
        this.el = o.el === 'light' ? 'ltng' : o.el === 'poison' ? 'pois' : o.el || 'phys';
        this.owner = o.owner || null;
        this.life = o.life || 2.6;
        this.size = o.size || 7;
        this.scale = o.scale || 1;
        this.shouldRemove = false;
        this.anim = new Animator('missiles', o.sprite || 'arrow');
        this.anim.play('all');
        this.anim.face(this.vx, this.vy);
    }
    update(dt, game) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.life -= dt;
        this.anim.update(dt);
        if (this.life <= 0) {
            this.shouldRemove = true;
            return;
        }
        const p = game.player;
        if (Math.hypot(this.x - p.x, this.y - p.y) < p.size + this.size) {
            this.shouldRemove = true;
            if (p.invincible) return;
            if (this.el === 'phys') {
                // flechas: índice de ataque contra defensa y bloqueo con escudo (D2)
                const r = monsterHits(game, this.owner || null);
                if (r === 'block') {
                    game.createFloatingText('Bloqueo', p.x, p.y - 40, '#c7b377');
                    return;
                }
                if (r === 'miss') return;
            }
            const hp0 = p.hp;
            p.takeDamage(this.damage, game, { el: this.el });
            const dealt = Math.max(0, hp0 - p.hp);
            game.createFloatingText(Math.round(dealt), p.x, p.y - 30, EL_HIT_COLOR[this.el] || '#ff6644');
            game.act1?.onElementalHit(this.el, this.damage);
        }
    }
    render(ctx) {
        if (!this.anim.draw(ctx, this.x, this.y + 8, { scale: this.scale * 0.85, blend: this.el !== 'phys' ? 'lighter' : null })) {
            ctx.fillStyle = this.el === 'fire' ? '#ff8030' : this.el === 'pois' ? '#60ff40' : '#e0d0a0';
            ctx.beginPath();
            ctx.arc(this.x, this.y, 4, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

function shoot(game, e, o) {
    const p = game.player;
    const base = Math.atan2(p.y - e.y, p.x - e.x);
    const n = o.count || 1;
    const spread = o.spread ?? 0.18;
    for (let i = 0; i < n; i++) {
        const a = base + (i - (n - 1) / 2) * spread + rnd(-0.04, 0.04);
        game.enemyProjectiles.push(
            new D2EnemyMissile(e.x, e.y - 4, a, {
                speed: o.speed || 330,
                damage: o.damage,
                sprite: o.sprite,
                el: o.el,
                scale: o.scale,
                life: o.life,
                owner: e
            })
        );
    }
    if (e.anim) {
        e.anim.face(p.x - e.x, p.y - e.y);
        e.anim.play('a1', true, 1.4);
    }
    game.sfx?.play(o.sfx || 'bow', 0.25, 0.08);
}

// ------------------------------------------------------- comportamientos
/** Mantener distancia y disparar (arqueras, chamanes, ratas espinosas). */
function rangedMove(e, dt, d, tx, ty, keep) {
    const dir = d > keep + 40 ? 1 : d < keep - 40 ? -0.8 : 0;
    // ligero desplazamiento lateral para no quedarse quietos
    const side = Math.sin((e._phase || 0) + performance.now() / 900) * 0.45;
    const sm = e.slowTimer > 0 ? 1 - (e.slowPct || 0) : 1;
    return { vx: (tx * dir - ty * side) * e.speed * sm, vy: (ty * dir + tx * side) * e.speed * sm };
}

function behave(e, dt, game, d, dx, dy) {
    const tag = e._tag;
    if (!tag && !e._flee) return null;
    const tx = d > 0 ? dx / d : 0;
    const ty = d > 0 ? dy / d : 0;
    const sm = e.slowTimer > 0 ? 1 - (e.slowPct || 0) : 1;
    // Los Caídos huyen un momento cuando cae uno de los suyos (como en D2)
    if (e._flee > 0) {
        e._flee -= dt;
        return { vx: -tx * e.speed * 1.15 * sm, vy: -ty * e.speed * 1.15 * sm };
    }
    const dmg = game.enemyDmgMult || 1;
    // D2: enfriado dispara/lanza a la mitad de velocidad
    e._cd = (e._cd ?? rnd(0.5, 2)) - dt * (e.slowTimer > 0 ? 0.5 : 1);
    switch (tag) {
        case 'archer': {
            if (e._cd <= 0 && d < 560) {
                const multi = e._affix?.includes('multishot');
                shoot(game, e, { damage: e.type.damage * dmg, sprite: e.type.missile || 'arrow', el: e.type.el, count: multi ? 3 : 1, speed: 380 });
                e._cd = rnd(1.8, 2.6);
            }
            return rangedMove(e, dt, d, tx, ty, 300);
        }
        case 'quill': {
            if (e._cd <= 0 && d < 380) {
                shoot(game, e, { damage: e.type.damage * dmg, sprite: 'arrow', speed: 300, scale: 0.6, life: 1.4, sfx: 'hit_arrow' });
                e._cd = rnd(2.2, 3.2);
            }
            return rangedMove(e, dt, d, tx, ty, 200);
        }
        case 'shaman': {
            if (e._cd <= 0 && d < 480) {
                shoot(game, e, { damage: e.type.damage * dmg * 1.2, sprite: 'firebolt', el: 'fire', speed: 260, sfx: 'firecast' });
                e._cd = rnd(2.4, 3.4);
            }
            // resucita Caídos muertos cerca
            e._rez = (e._rez ?? rnd(2, 4)) - dt;
            if (e._rez <= 0) {
                e._rez = e.boss ? 3.5 : 5;
                game.act1?.reviveNear(e, 260, e.boss ? 3 : 1);
            }
            return rangedMove(e, dt, d, tx, ty, 240);
        }
        case 'crow': {
            // ataca y se aleja volando
            if (e._back > 0) {
                e._back -= dt;
                return { vx: (-tx * 0.9 + ty * 0.5) * e.speed * sm, vy: (-ty * 0.9 - tx * 0.5) * e.speed * sm };
            }
            if (d < e.size + game.player.size + 10) e._back = 0.7;
            const w = Math.sin(performance.now() / 160 + (e._phase || 0)) * 0.6;
            return { vx: (tx - ty * w) * e.speed * sm, vy: (ty + tx * w) * e.speed * sm };
        }
        case 'bloodraven': {
            if (e._cd <= 0 && d < 620) {
                shoot(game, e, { damage: e.type.damage * dmg, sprite: 'firearrow', el: 'fire', count: 3, spread: 0.22, speed: 400 });
                e._cd = rnd(1.4, 2);
            }
            e._rez = (e._rez ?? 4) - dt;
            if (e._rez <= 0) {
                // levanta zombis de la tierra a su alrededor
                e._rez = 9;
                game.sfx?.play('raiseundead', 0.6);
                game.act1?.spawnAround(e, 'zombie', 2, 90);
            }
            return rangedMove(e, dt, d, tx, ty, 330);
        }
        case 'andariel': {
            if (e._cd <= 0 && d < 420) {
                // rociada de veneno en abanico
                shoot(game, e, { damage: e.type.damage * dmg * 0.45, sprite: 'poisonjav', el: 'poison', count: 7, spread: 0.16, speed: 300, life: 1.5, sfx: 'pois_hit' });
                e._cd = rnd(2.6, 3.6);
            }
            return null; // persigue cuerpo a cuerpo
        }
        // ---- 0.83: Actos II–V
        case 'caster': {
            if (e._cd <= 0 && d < 500) {
                shoot(game, e, { damage: e.type.damage * dmg, sprite: e.type.missile, el: e.type.el, speed: 270, sfx: e.type.el === 'cold' ? 'icebolt' : 'firecast' });
                e._cd = rnd(2.2, 3.2);
            }
            return rangedMove(e, dt, d, tx, ty, 260);
        }
        case 'leaper': {
            // salta sobre el héroe desde media distancia (Saltadores de arena, Demonios rana)
            if (e._leap > 0) {
                e._leap -= dt;
                return { vx: e._lx * e.speed * 3.2 * sm, vy: e._ly * e.speed * 3.2 * sm };
            }
            if (e._cd <= 0 && d < 260 && d > 90) {
                e._leap = 0.28;
                e._lx = tx;
                e._ly = ty;
                e._cd = rnd(2.5, 3.5);
                e.anim?.play('a1', true, 1.2);
            }
            return null;
        }
        case 'lord':
            return lordMove(e, dt, game, d, tx, ty, dmg);
        default:
            return null;
    }
}

/** Jefes de los Actos II–V: hechizos (`casts`, en abanico o nova), invocaciones (`summon`) y aura de frío. */
function lordMove(e, dt, game, d, tx, ty, dmg) {
    const b = e._boss || {};
    e._casts = e._casts || (b.casts || []).map((c) => rnd(1, c.cd[1]));
    (b.casts || []).forEach((c, i) => {
        e._casts[i] -= dt * (e.slowTimer > 0 ? 0.5 : 1);
        if (e._casts[i] > 0 || d > 640) return;
        e._casts[i] = rnd(c.cd[0], c.cd[1]);
        shoot(game, e, { damage: e.damage * c.dmg * dmg, sprite: c.sprite, el: c.el, count: c.count, spread: c.nova ? (Math.PI * 2) / c.count : c.spread, speed: c.speed, life: c.nova ? 1.6 : 2.4, sfx: c.el === 'cold' ? 'icebolt' : 'firecast' });
    });
    if (b.summon) {
        const [key, n, every] = b.summon;
        e._sum = (e._sum ?? every * 0.5) - dt;
        if (e._sum <= 0) {
            e._sum = every;
            game.act1?.spawnAround(e, key, n, 90);
        }
    }
    // Duriel: aura Congelación Sagrada (ralentiza al héroe cerca)
    if (b.aura && d < b.aura.r) game.act1.chill = Math.max(game.act1.chill, 0.4);
    if (b.speed === 0) return { vx: 0, vy: 0 }; // Coldworm no se mueve
    return b.keep ? rangedMove(e, dt, d, tx, ty, b.keep) : null;
}

// ------------------------------------------------------- director del acto
export class Act1 {
    constructor(game) {
        this.game = game;
        this.zoneIdx = -1;
        this._bossMusic = null;
        this.act = 0; // 0.83: índice en ACT_LIST (0 = Acto I)
        this.diff = game.startDiff || 0; // 0 Normal, 1 Pesadilla, 2 Infierno
        Object.assign(MLVL, { act: 0, diff: this.diff, t0: 0 });
        this.actT0 = 0; // segundo de partida en que empezó el acto
        this.transition = 0; // pausa entre actos
        this.loadingAct = false;
        this.campT = 25;
        this.champT = 45;
        this.uniqueT = 80;
        this.bossesDone = new Set();
        this.bossWarned = new Set();
        this.completed = false;
        this.shade = null;
        this.shadeFrom = null;
        this.shadeK = 1;
        this.chill = 0;
        this.poison = 0;
        this.poisonDps = 0;
        this.cursed = 0;
        this.trees = [];
        this.tiles = null;
        this._load();
    }

    get actData() {
        return ACT_LIST[this.act];
    }
    get zones() {
        return ACT_LIST[this.act].zones;
    }

    // ------------------------------------------------------------- recursos
    _load() {
        if (typeof Image === 'undefined') return;
        const name = this.actData.tiles + '.json';
        let base = spriteSet() === 'hd' ? './assets/d2/tiles/' : './assets/d2sd/tiles/';
        // 0.83: los suelos de los Actos II–V solo existen en SD por ahora
        const get = () => fetch(base + name).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
        get()
            .catch(() => ((base = './assets/d2sd/tiles/'), get()))
            .then((meta) => {
                if (meta.ground.length === 0) return;
                const g = new Image();
                g.src = base + meta.ground[meta.ground.length > 1 ? 1 : 0].file;
                this.tiles = { meta, ground: g, trees: null, groundCanvas: null, ds: D2_PX / (meta.scale || 2) };
                g.onload = () => this._prescaleGround();
                // 0.79.1: el atlas de árboles HD (2048×2796) se redecodificaba al dibujarse (tirón de ~0,1 s)
                if (!meta.propsFile) return (this.trees = []);
                loadBitmap(base + meta.propsFile).then((bm) => {
                    if (!bm || !this.tiles) return;
                    this.tiles.trees = bm;
                    this.tiles.treesReady = true;
                    this._placeTrees();
                });
            })
            .catch(() => {});
    }

    /**
     * Escala el suelo UNA vez a los píxeles reales de la pantalla (y con el tono
     * de la zona ya aplicado): cada fotograma solo se copia 1:1, sin re-escalar.
     */
    _prescaleGround() {
        const img = this.tiles?.ground;
        if (!img?.complete || !img.naturalWidth) return;
        // 0.975: al zoom elegido (mientras el zoom cambia, el mosaico se estira un poco)
        const K = (this.game.pixelScale || 1) * (this.game._camPrefs?.zoom ?? CONFIG.ZOOM);
        const f = this.tiles.ds * K;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * f));
        c.height = Math.max(1, Math.round(img.naturalHeight * f));
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, c.width, c.height);
        if (this.shade) {
            g.fillStyle = this.shade;
            g.fillRect(0, 0, c.width, c.height);
        }
        this.tiles.groundCanvas = c;
        this.tiles.groundK = K;
        this.tiles.groundShade = this.shade;
    }

    _placeTrees() {
        const props = this.tiles.meta.props;
        const W = CONFIG.ARENA_WIDTH;
        const H = CONFIG.ARENA_HEIGHT;
        const n = Math.round((W * H) / 420000);
        const out = [];
        let guard = 0;
        while (out.length < n && guard++ < 500) {
            const x = rnd(80, W - 80);
            const y = rnd(140, H - 40);
            if (Math.hypot(x - W / 2, y - H / 2) < 260) continue;
            if (out.some((t) => Math.hypot(t.x - x, t.y - y) < 420)) continue;
            const p = props[Math.floor(Math.random() * props.length)];
            out.push({ x, y, p, a: 1, d: Math.random() });
        }
        this.trees = out;
    }

    // --------------------------------------------------------------- dibujo
    drawGround(ctx) {
        if (this.game.story) return this.game.story.drawGround(ctx);
        const cam = this.game.camera;
        const K = (this.game.pixelScale || 1) * CONFIG.ZOOM;
        const KP = (this.game.pixelScale || 1) * (this.game._camPrefs?.zoom ?? CONFIG.ZOOM);
        const t = this.tiles;
        if (t && t.ground?.complete && (t.groundK !== KP || t.groundShade !== this.shade)) this._prescaleGround();
        const gc = t?.groundCanvas;
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const SW = ctx.canvas.width;
        const SH = ctx.canvas.height;
        if (gc) {
            // esquina del mundo visible en píxeles de pantalla; mosaico 1:1
            const wx = (cam.worldX - cam.x) * K;
            const wy = (cam.worldY - cam.y) * K;
            const r = K / (t.groundK || K);
            const W = gc.width * r;
            const H = gc.height * r;
            const ox = -(((wx % W) + W) % W);
            const oy = -(((wy % H) + H) % H);
            if (Math.abs(r - 1) < 1e-3) for (let y = Math.round(oy); y < SH; y += gc.height) for (let x = Math.round(ox); x < SW; x += gc.width) ctx.drawImage(gc, x, y);
            else for (let y = oy; y < SH; y += H) for (let x = ox; x < SW; x += W) ctx.drawImage(gc, x, y, W + 0.5, H + 0.5);
        } else {
            ctx.fillStyle = '#1d1a12';
            ctx.fillRect(0, 0, SW, SH);
        }
        ctx.restore();
    }

    /** Árboles como actores (se ordenan por profundidad con los monstruos). */
    actors() {
        if (this.game.story || !this.tiles?.treesReady || !GFX.get().trees) return [];
        const z = this.zones[Math.max(0, this.zoneIdx)];
        // 0.79.1: solo los árboles que se ven (antes se dibujaban todos en cada fotograma)
        const cam = this.game.camera;
        const x0 = cam.worldX - cam.x;
        const y0 = cam.worldY - cam.y;
        const x1 = x0 + CONFIG.VIEW_W;
        const y1 = y0 + CONFIG.VIEW_H;
        const s = this.tiles.ds;
        const out = this._treeBuf || (this._treeBuf = []);
        out.length = 0;
        for (const t of this.trees) {
            if (t.d >= z.trees) continue;
            const p = t.p;
            const l = t.x - p.ax * s;
            const top = t.y - p.ay * s;
            if (l > x1 || l + p.w * s < x0 || top > y1 || top + p.h * s + 40 < y0) continue;
            out.push(t);
        }
        return out;
    }

    renderTree(ctx, t) {
        const p = t.p;
        const s = this.tiles.ds;
        const pl = this.game.player;
        // transparente si el héroe queda detrás del árbol
        const behind = pl && pl.y < t.y && pl.y > t.y - p.ay * s && Math.abs(pl.x - t.x) < p.w * s * 0.45;
        t.a += ((behind ? 0.4 : 1) - t.a) * 0.15;
        ctx.save();
        ctx.globalAlpha = t.a;
        // sombra suave al pie del tronco: abajo al centro de la imagen (el ancla de D2 queda ~170 px más abajo
        // y la sombra salía suelta en el suelo como un círculo oscuro)
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(t.x + (p.w / 2 - p.ax) * s, t.y + (p.h - 10 - p.ay) * s, 60 * (p.size || 2) * 0.5, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.drawImage(this.tiles.trees, p.x, p.y, p.w, p.h, t.x - p.ax * s, t.y - p.ay * s, p.w * s, p.h * s);
        ctx.restore();
    }

    /** Nombres de campeones/únicos sobre la cabeza. */
    renderNames(ctx) {
        this.renderPlayerStatus(ctx);
        const hud = this.game.hud;
        for (const e of this.game.enemies) {
            if (!e._elite || e._elite === 'minion') continue;
            const y = e.y - e.size * 3.2 - 30;
            hud.text(ctx, e._label, e.x, y, { align: 'center', color: e._elite === 'champion' ? '#7a9cff' : '#c7b377', scale: 0.95 });
        }
    }

    /** Icono de maldición sobre el héroe (Amplificar daño). */
    renderPlayerStatus(ctx) {
        const p = this.game.player;
        if (!p || !(this.cursed > 0)) return;
        if (!this._curseAnim) {
            this._curseAnim = new Animator('missiles', 'curseamplifydamage');
            this._curseAnim.play('all');
        }
        this._curseAnim.update(1 / 60);
        this._curseAnim.draw(ctx, p.x, p.y - 95, { scale: 0.9, alpha: 0.9 });
    }

    /** Barra superior del monstruo más importante (como al señalar en D2). */
    renderTopBar(ctx) {
        let best = null;
        for (const e of this.game.enemies) {
            if (!e._elite || !e._label) continue;
            const pr = e._elite === 'boss' ? 3 : e._elite === 'unique' ? 2 : 1;
            const d = Math.hypot(e.x - this.game.player.x, e.y - this.game.player.y);
            if (d > 700) continue;
            const sc = pr * 10000 - d;
            if (!best || sc > best.sc) best = { e, sc };
        }
        if (!best) return;
        const e = best.e;
        const W = CONFIG.CANVAS_WIDTH;
        const bw = 360;
        const x = (W - bw) / 2;
        const y = 12;
        const bh = 28; // 0.965: barra más alta con el nombre centrado dentro
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.8)';
        ctx.fillRect(x - 3, y - 3, bw + 6, bh + 6);
        ctx.fillStyle = '#4a0000';
        ctx.fillRect(x, y, bw, bh);
        ctx.fillStyle = '#b01010';
        ctx.fillRect(x, y, bw * Math.max(0, e.hp / e.maxHp), bh);
        ctx.strokeStyle = '#8a7a50';
        ctx.strokeRect(x - 3, y - 3, bw + 6, bh + 6);
        const hud = this.game.hud;
        const col = e._elite === 'champion' ? '#b0c4ff' : '#f4e6b0';
        const ns = Math.min(1.35, (bw - 16) / Math.max(1, hud.textWidth(e._label, 'font16', 1)));
        hud.text(ctx, e._label, W / 2, y + (bh - 16 * ns) / 2 + 1, { align: 'center', color: col, scale: ns });
        // afijos e inmunidades debajo, sobre una franja oscura para que se lean encima del mapa
        const aff = (e._affix || []).filter((a) => a !== 'poisonres').map((a) => AFFIX_NAMES[a]);
        const imm = immunities(e);
        const rows = [aff.length && [aff.join(', '), '#e0e0e0'], imm.length && [imm.join(', '), '#e0c060']].filter(Boolean);
        rows.forEach(([t, c], i) => {
            const s = Math.min(1.15, (W * 0.8) / Math.max(1, hud.textWidth(t, 'font16', 1)));
            const tw = hud.textWidth(t, 'font16', s);
            const ty = y + bh + 8 + i * 22;
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(W / 2 - tw / 2 - 8, ty - 2, tw + 16, 21);
            hud.text(ctx, t, W / 2, ty, { align: 'center', color: c, scale: s });
        });
        ctx.restore();
    }

    // ------------------------------------------------------------ creación
    _make(key, x, y, hpMult, dmgMult, extra) {
        const def = M[key];
        // 1.0 (Survivor): los monstruos ya no caen de un golpe al empezar: ×2,2 de vida al principio, ×1,5 desde el minuto 15
        if (!this.game.world) hpMult *= 1.5 + 0.7 * Math.max(0, 1 - (this.game.gameTime || 0) / 900);
        const e = new Enemy(x, y, def, hpMult, dmgMult);
        e._tag = def.tag || null;
        e._phase = Math.random() * 6.28;
        e._key = key;
        e.res = this._diffRes(def.res); // resistencias de monstats.txt (+ las de Pesadilla/Infierno)
        e._hpMult = hpMult;
        e._dmgMult = dmgMult;
        this.game.world?.d2Stats?.(e, key, hpMult, dmgMult); // 0.93: valores de D2 en la Historia
        if (extra) extra(e);
        this.game.enemies.push(e);
        return e;
    }

    /** 0.83: en Pesadilla e Infierno las resistencias que ya tiene el monstruo suben (en Infierno, inmunidades). */
    _diffRes(res) {
        const out = { ...(res || {}) };
        const add = DIFFS[this.diff]?.monRes || 0;
        if (add) for (const k in out) if (out[k] > 0) out[k] += add;
        return out;
    }

    _pos(dist) {
        const p = this.game.player;
        const r = dist ?? spawnRadius() + Math.random() * 120;
        const st = this.game.story;
        // 0.97.5: en un campo con mapa, nunca dentro de árboles, muros o fuera del mapa
        for (let i = 0; i < 12; i++) {
            const a = Math.random() * Math.PI * 2;
            const q = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };
            if (!st?.ready || !st.blocked(q.x, q.y)) return q;
        }
        return { x: p.x, y: p.y - 300 };
    }

    _applyAffixes(e, list) {
        e._affix = list;
        for (const a of list) {
            if (a === 'fast') e.speed *= 1.55;
            else if (a === 'strong') e.damage *= 1.9;
            else if (a === 'stone') e.dr = Math.max(e.dr || 0, 0.5);
            // como en D2: los encantados suman +75 % a su elemento y Resistente a la magia +40 % a fuego, frío y rayo;
            // al llegar a 100 % son inmunes (p. ej. Bishibosh: 25 + 75 + 40 → inmune al fuego)
            else if (a === 'fire') addRes(e, 'fire', 75);
            else if (a === 'cold') addRes(e, 'cold', 75);
            else if (a === 'light') addRes(e, 'ltng', 75);
            else if (a === 'magicres') for (const el of ['fire', 'cold', 'ltng']) addRes(e, el, 40);
            else if (a === 'poisonres') addRes(e, 'pois', 100);
        }
    }

    spawnChampions(hpMult, dmgMult) {
        const z = this.zones[this.zoneIdx];
        const key = pickW(z.pool);
        const c = this._pos();
        const n = 3 + Math.floor(Math.random() * 2);
        const aff = Math.random() < 0.5 ? ['fast'] : [];
        for (let i = 0; i < n; i++) {
            this._make(key, c.x + rnd(-50, 50), c.y + rnd(-50, 50), hpMult * 3, dmgMult * (this.game.world?.d2 ? 1.9 : 1.4), (e) => { // 1.0: Historia: +90% de daño de los campeones de D2
                e._elite = 'champion';
                e._label = 'Campeón ' + M[key].name.toLowerCase();
                e.speed *= 1.2;
                e.expValue *= 3;
                e.d2 = { ...e.d2, tint: 'saturate(1.6) brightness(1.15) hue-rotate(200deg)' };
                this._applyAffixes(e, aff);
            });
        }
        this.game.sfx?.play('champion', 0.5);
    }

    spawnUnique(hpMult, dmgMult) {
        const z = this.zones[this.zoneIdx];
        const key = pickW(z.pool);
        const c = this._pos();
        const a1 = RANDOM_AFFIXES[Math.floor(Math.random() * RANDOM_AFFIXES.length)];
        let a2 = RANDOM_AFFIXES[Math.floor(Math.random() * RANDOM_AFFIXES.length)];
        if (a2 === a1 || Math.random() < 0.4) a2 = null;
        const name =
            UNIQUE_PREFIX[Math.floor(Math.random() * UNIQUE_PREFIX.length)] +
            UNIQUE_SUFFIX[Math.floor(Math.random() * UNIQUE_SUFFIX.length)].toLowerCase() +
            ' el ' +
            ['Cruel', 'Profano', 'Maldito', 'Hambriento', 'Oscuro', 'Salvaje'][Math.floor(Math.random() * 6)];
        this._make(key, c.x, c.y, hpMult * (this.game.world?.d2 ? 4 : 6), dmgMult * (this.game.world?.d2 ? 1.9 : 1.6), (e) => { // 1.0: Historia: vida ×4 y +90% de daño (únicos de D2 en Normal)
            e._elite = 'unique';
            e._label = name;
            e.size *= 1.15;
            e.expValue *= 8;
            e.d2 = { ...e.d2, scale: (e.d2.scale || 1) * 1.15, tint: 'saturate(1.5) brightness(1.1) sepia(0.25)' };
            this._applyAffixes(e, [a1, a2].filter(Boolean));
        });
        for (let i = 0; i < 4; i++) {
            this._make(key, c.x + rnd(-60, 60), c.y + rnd(-60, 60), hpMult * 2, dmgMult * 1.2, (e) => {
                e._elite = 'minion';
                e.expValue *= 2;
            });
        }
        this.game.sfx?.play('champion', 0.6);
    }

    /** 0.85: definición de un jefe del acto por id (la Historia los coloca en su sala). */
    bossDef(id) {
        for (const a of ACT_LIST) for (const b of a.bosses) if (b.id === id) return b;
        return EXTRA_BOSSES[id] || null;
    }

    spawnBoss(b, hpMult, dmgMult, at = null) {
        const g = this.game;
        const c = at || this._pos(spawnRadius() * 0.85);
        const def = {
            ...M[b.base],
            id: b.id,
            name: b.name,
            hp: b.hp,
            speed: b.speed,
            damage: b.damage,
            exp: b.exp,
            size: b.size,
            tag: b.tag || M[b.base].tag,
            missile: b.missile || M[b.base].missile,
            boss: true,
            color: '#c7b377'
        };
        // escala con la dificultad pero sin el multiplicador de tiempo completo
        const e = new Enemy(c.x, c.y, def, Math.max(1, hpMult * 0.55), Math.max(1, dmgMult * 0.6));
        e._tag = def.tag || null;
        if (BOSS_MUSIC[e._tag]) g.music?.play((this._bossMusic = BOSS_MUSIC[e._tag]));
        e._elite = 'boss';
        e._label = b.name;
        e._boss = b;
        e.res = this._diffRes(b.res || M[b.base].res);
        e.ability = null; // las habilidades las llevan los comportamientos
        this.game.world?.d2Stats?.(e, b.base, 1, 1, b);
        this._applyAffixes(e, b.affixes || []);
        g.enemies.push(e);
        if (b.minions) {
            const [k, n] = b.minions;
            for (let i = 0; i < n; i++) {
                this._make(k, c.x + rnd(-80, 80), c.y + rnd(-80, 80), hpMult * 2, dmgMult * 1.2, (m) => {
                    m._elite = 'minion';
                    m.expValue *= 2;
                });
            }
        }
        g.hud.showBanner(b.name.toUpperCase(), '#c7b377', 2.4);
        g.audio?.bossSpawn?.();
        g.shake?.(1.2);
        g.haptics?.bossSpawn?.();
    }

    spawnAround(e, key, n, r) {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            this._make(key, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, e._hpMult || 1, e._dmgMult || 1);
        }
        this.game.createParticles(e.x, e.y, '#802020', 14);
    }

    /** El Chamán caído devuelve a la vida a los Caídos muertos cerca. */
    reviveNear(e, r, max) {
        let n = 0;
        for (const c of this.game.corpses) {
            if (n >= max) break;
            if (c.raised || c.revived || c.typeId !== 'a1_fallen') continue;
            if (Math.hypot(c.x - e.x, c.y - e.y) > r) continue;
            c.revived = true;
            c.shouldRemove = true;
            this._make('fallen', c.x, c.y, c.hpMult || 1, c.dmgMult || 1);
            this.game.ringFx?.(c.x, c.y, 40, '#ff6020');
            n++;
        }
        if (n && e.anim) e.anim.play('a1', true, 1.2);
    }

    // ------------------------------------------------------- eventos
    onKilled(e) {
        const g = this.game;
        g.world?.onKilled(e); // 0.85: jefes de misión de la Historia
        if (e._key === 'fallen' || e._tag === 'shaman') {
            for (const o of g.enemies) {
                if (o._key === 'fallen' && o !== e && !o._elite && Math.hypot(o.x - e.x, o.y - e.y) < 220) o._flee = 1.1;
            }
        }
        if (e._affix?.includes('fire')) {
            // explosión de fuego al morir
            g.ringFx?.(e.x, e.y, 90, '#ff7020');
            g.sfx?.play('explode', 0.5);
            const p = g.player;
            if (Math.hypot(p.x - e.x, p.y - e.y) < 95 && !p.invincible) p.takeDamage(e.damage * 0.9, g, { el: 'fire' });
        }
        if (e._affix?.includes('cold')) {
            g.ringFx?.(e.x, e.y, 110, '#80c0ff');
            const p = g.player;
            if (Math.hypot(p.x - e.x, p.y - e.y) < 115) {
                if (!p.invincible) p.takeDamage(e.damage * 0.5, g, { el: 'cold' });
                this.onElementalHit('cold', e.damage * 0.5, 3);
            }
        }
        if (e._boss) {
            const b = e._boss;
            g.hud.showBanner(`${b.name.toUpperCase()} HA CAÍDO`, '#c7b377', 2.6);
            // 0.96: en el Survivor, vencer a un jefe lo desbloquea como personaje (roster de villanos)
            if (!g.world) {
                const got = unlockVillainsFor(g.save, b.id);
                if (got.length) setTimeout(() => g.hud?.showBanner('VILLANO DESBLOQUEADO: ' + got.join(' · ').toUpperCase(), '#e05040', 4), 2800);
            }
            if (b.final && !this.completed && !g.world) {
                this.completed = true;
                const last = this.act === ACT_LIST.length - 1;
                const msg = last ? `¡${DIFFS[this.diff].name.toUpperCase()} COMPLETADO!` : `ACTO ${ROMAN[this.act]} COMPLETADO`;
                if (last) this._unlockDiff(this.diff + 1);
                setTimeout(() => g.hud.showBanner(msg, '#ffd060', 3.5), 2700);
                g.sfx?.play('levelup', 0.8);
                g.ringFx?.(e.x, e.y, 220, '#ffd060');
                // 0.83: tras el jefe final, el siguiente acto; tras Baal, la siguiente dificultad (en Infierno sigue sin fin)
                if (!last || this.diff < DIFFS.length - 1) this.transition = last ? 10 : 7;
            }
        }
    }

    onHurt(e, dmg) {
        // Encantado de rayos: suelta chispas al recibir golpes
        if (e._affix?.includes('light') && Math.random() < 0.25) {
            const g = this.game;
            for (let i = 0; i < 4; i++) {
                const a = Math.random() * Math.PI * 2;
                g.enemyProjectiles.push(new D2EnemyMissile(e.x, e.y, a, { speed: 240, damage: e.damage * 0.35, sprite: 'chargedbolt', el: 'ltng', life: 1.3 }));
            }
        }
    }

    /** Golpe cuerpo a cuerpo al héroe: afijos que maldicen o queman maná. */
    onPlayerHit(e) {
        const p = this.game.player;
        if (e._affix?.includes('cursed') || e._affix?.includes('spectral')) this.cursed = 4;
        if (e._affix?.includes('cold')) this.onElementalHit('cold', e.damage * 0.5);
        if ((e._affix?.includes('manaburn') || e._tag === 'ghost') && p.maxMana > 0) {
            p.mana = Math.max(0, p.mana - (e._tag === 'ghost' ? 3 : 8));
        }
        if (e._tag === 'andariel') this.onElementalHit('pois', e.damage);
    }

    /** Estados de D2 en el héroe: el frío enfría (azul, lento), el veneno quema la vida poco a poco. */
    onElementalHit(el, dmg, dur) {
        const rpg = this.game.rpg;
        if (el === 'cold') {
            // la resistencia al frío acorta el enfriamiento
            const r = Math.max(0, playerRes(rpg, 'cold'));
            // objetos: «No se puede congelar» y «Duración de congelación a la mitad»
            const k = rpg?.mods?.noFreeze ? 0.25 : rpg?.mods?.halfFreeze ? 0.5 : 1;
            this.chill = Math.max(this.chill, (dur || 2) * (1 - r * 0.6) * k);
        }
        if (el === 'pois' || el === 'poison') {
            const r = playerRes(rpg, 'pois');
            this.poison = Math.max(this.poison, 3 * (1 - Math.max(0, r) * 0.5));
            this.poisonDps = Math.max(this.poisonDps, dmg * 0.3 * (1 - r));
        }
    }

    /** Tinte del héroe según su estado (enfriado azul, envenenado verde). */
    get playerTint() {
        if (this.chill > 0) return 'hue-rotate(185deg) saturate(1.8) brightness(1.15)';
        if (this.poison > 0) return 'hue-rotate(75deg) saturate(1.5)';
        return undefined;
    }

    /** Multiplicador de daño recibido (Amplificar daño de los malditos). */
    get damageTakenMult() {
        return this.cursed > 0 ? 1.5 : 1;
    }

    get speedMult() {
        return this.chill > 0 ? 0.6 : 1;
    }

    // --------------------------------------------------------- bucle
    update(dt, hpMult, dmgMult, spawnMult) {
        const g = this.game;
        const T = g.gameTime;
        this._status(dt);
        if (g.world?.peaceful) return; // 0.85: en el campamento y los calabozos de la Historia no hay oleadas
        // 0.83: entre actos no aparece nada hasta que el siguiente está cargado
        if (this.transition > 0) {
            this.transition -= dt;
            if (this.transition <= 0) this._nextAct();
            return;
        }
        if (this.loadingAct) return;
        const t = T - this.actT0; // segundos dentro del acto
        const ZONES = this.zones;
        // zona actual
        let zi = 0;
        for (let i = 0; i < ZONES.length; i++) if (t >= ZONES[i].from * ACT_TIME) zi = i; // 0.95: zonas de 5 min
        if (zi !== this.zoneIdx) {
            this.shadeFrom = this.shade;
            this.shade = ZONES[zi].shade;
            this.shadeK = 0;
            this.zoneIdx = zi;
            g.hud.showBanner(ZONES[zi].name, '#c8b890', 2.6);
            g.sfx?.play('portal', 0.4);
            if (!this._bossMusic) g.music?.play(ZONES[zi].music);
        }
        if (this.shadeK < 1) this.shadeK = Math.min(1, this.shadeK + dt / 3);
        const z = ZONES[zi];

        // oleada continua
        // 0.95: la densidad sube al mismo ritmo a lo largo de los 30 minutos del mapa (sin picos)
        const TT = T / ACT_TIME;
        const maxEnemies = Math.min(CONFIG.MAX_ENEMIES, 22 + Math.floor(TT / 9));
        const interval = Math.max(0.22, 1.15 - TT / 220) / (spawnMult || 1);
        this._acc = (this._acc || 0) + dt;
        while (this._acc >= interval && g.enemies.length < maxEnemies) {
            this._acc -= interval;
            const p = this._pos();
            this._make(pickW(z.pool), p.x, p.y, hpMult, dmgMult);
        }
        if (g.enemies.length >= maxEnemies) this._acc = Math.min(this._acc, interval);

        // campamentos de Caídos con su chamán
        this.campT -= dt;
        if (this.campT <= 0) {
            this.campT = rnd(28, 40);
            if (z.camp) {
                const c = this._pos();
                this._make('shaman', c.x, c.y, hpMult, dmgMult);
                if (t > 200) this._make('shaman', c.x + 30, c.y + 20, hpMult, dmgMult);
                for (let i = 0; i < 5; i++) this._make('fallen', c.x + rnd(-70, 70), c.y + rnd(-70, 70), hpMult, dmgMult);
            }
        }
        // campeones y únicos
        this.champT -= dt;
        if (this.champT <= 0) {
            this.champT = rnd(40, 55);
            this.spawnChampions(hpMult, dmgMult);
        }
        this.uniqueT -= dt;
        if (this.uniqueT <= 0) {
            this.uniqueT = rnd(70, 95);
            this.spawnUnique(hpMult, dmgMult);
        }
        // jefes del acto
        for (const b of g.world ? [] : this.actData.bosses) {
            const at = b.at * ACT_TIME; // 0.95: el jefe final del mapa llega al minuto 30
            if (t >= at - 5 && !this.bossWarned.has(b.id)) {
                this.bossWarned.add(b.id);
                g.audio?.bossWarn?.();
                g.hud.showBanner(b.quote.toUpperCase(), '#a08060', 2);
            }
            if (t >= at && !this.bossesDone.has(b.id)) {
                this.bossesDone.add(b.id);
                this.spawnBoss(b, hpMult, dmgMult);
                for (const id of b.also || []) this.spawnBoss(EXTRA_BOSSES[id], hpMult, dmgMult);
            }
        }
    }

    /** 0.83: pasa al acto siguiente: suelo, música, monstruos (se cargan antes de aparecer) y jefes nuevos. */
    _nextAct() {
        const g = this.game;
        const old = actTokens(this.actData);
        // 0.93: completar un mapa del Survivor desbloquea una clase nueva para crear personajes
        const cls = unlockForAct(g.save, this.act);
        if (cls) setTimeout(() => g.hud?.showBanner('NUEVO PERSONAJE DESBLOQUEADO: ' + (CLASSES[cls]?.name || cls).toUpperCase(), '#ffd060', 4), 4500);
        if (this.act === ACT_LIST.length - 1) {
            this.act = 0;
            this.diff++;
        } else this.act++;
        const need = actTokens(this.actData);
        this.actT0 = g.gameTime;
        this.zoneIdx = -1;
        this.bossesDone.clear();
        this.bossWarned.clear();
        this.completed = false;
        this._bossMusic = null;
        this.campT = 25;
        this.champT = 45;
        this.uniqueT = 80;
        // los que quedan del acto anterior se desvanecen
        for (const e of g.enemies) g.createParticles?.(e.x, e.y, '#c7b377', 6);
        g.enemies.length = 0;
        g.enemyProjectiles.length = 0;
        g.corpses.length = 0;
        g.hud.showBanner((this.diff ? DIFFS[this.diff].name.toUpperCase() + ' · ' : '') + this.actData.name, '#ffd060', 4);
        g.sfx?.play('portal', 0.6);
        this._enterAct(need, old);
    }

    /** Carga el suelo y los monstruos del acto actual; no aparece nada hasta que están listos. */
    _enterAct(need = actTokens(this.actData), old = new Set()) {
        Object.assign(MLVL, { act: this.act, diff: this.diff, t0: this.actT0 });
        this.tiles = null;
        this.trees = [];
        this._load();
        this.loadingAct = true;
        Promise.allSettled([...need].map((tok) => loadSprite('monsters', tok))).then(() => {
            this.loadingAct = false;
            for (const tok of old) if (!need.has(tok)) releaseSprite('monsters', tok);
        });
    }

    /** Al continuar una partida guardada en el Acto II o más allá. */
    resumeAct() {
        this.zoneIdx = -1;
        Object.assign(MLVL, { act: this.act, diff: this.diff || 0, t0: this.actT0 || 0 });
        if (this.act > 0) this._enterAct();
    }

    /** Vencer a Baal desbloquea la dificultad siguiente para este personaje. */
    _unlockDiff(d) {
        const id = currentCharId();
        const c = id && getChar(id);
        if (c && d < DIFFS.length && (c.diffMax || 0) < d) {
            updateChar(id, { diffMax: d });
            setTimeout(() => this.game.hud.showBanner(`${DIFFS[d].name.toUpperCase()} DESBLOQUEADO`, '#ff8040', 3.5), 6500);
        }
    }

    /** Estados del héroe (frío, maldición, veneno); siguen también entre actos. */
    _status(dt) {
        const g = this.game;
        if (this.chill > 0) this.chill -= dt;
        if (this.cursed > 0) this.cursed -= dt;
        if (this.poison > 0) {
            this.poison -= dt;
            this._pt = (this._pt || 0) + dt;
            if (this._pt >= 0.5) {
                this._pt = 0;
                const p = g.player;
                const d = this.poisonDps * 0.5;
                p.hp -= d; // como en D2, el veneno puede matar
                if (p.hp <= 0) {
                    p.hp = 0;
                    p.dead = true;
                }
                g.createFloatingText(Math.round(d), p.x, p.y - 30, '#60ff40');
            }
            if (this.poison <= 0) this.poisonDps = 0;
        }
        if (g.player) g.player.poisoned = this.poison > 0; // globo de vida verde
    }
}

/** Gancho de comportamiento que llama Enemy.update. */
Enemy.behave = behave;
