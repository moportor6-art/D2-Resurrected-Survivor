/**
 * @module d2tree
 * @description Panel del árbol de habilidades idéntico al de Diablo II:
 * columna de pestañas, árbol de cada pestaña con sus flechas, iconos
 * originales en su posición, niveles, requisitos, espacios activos/pasivos y
 * el botón AUTO-APRENDER.
 */

import { SKILL_DB, isActive, isAura, isPassive, lv } from './d2skilldb.js';
import { canLearn, currentPath, effLevel, equip, isEquipped, isFree, learn, skillInfo, slotInfo, treeFor, unequip } from './d2skills.js';
import { PATH_LEVEL, pathsFor } from './d2paths.js';
import { manaCost } from './d2mana.js';

const BASE = './assets/d2/skills/';
const EL_NAME = { fire: 'fuego', cold: 'frío', ltng: 'rayo', pois: 'veneno', mag: 'mágico', phys: 'físico' };
const KIND = {
    proj: 'Activa · proyectil',
    rain: 'Activa · desde el cielo',
    chain: 'Activa · rayo en cadena',
    zone: 'Activa · área en el suelo',
    blast: 'Activa · onda alrededor',
    strike: 'Activa · golpe',
    summon: 'Activa · invocación',
    sentry: 'Activa · trampa',
    curse: 'Activa · maldición',
    aura: 'Aura (una activa a la vez)',
    passive: 'Pasiva'
};

function el(tag, cls, parent, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    parent?.appendChild(e);
    return e;
}

export class D2TreeUI {
    constructor(game) {
        this.game = game;
        this.page = 1;
        this.sel = null;
        this.root = null;
        this.onClose = null;
    }

    get isOpen() {
        return !!this.root && this.root.style.display !== 'none';
    }

    open(onClose) {
        const rpg = this.game.rpg;
        if (!rpg || !treeFor(rpg.classId)) return false;
        this.onClose = onClose || null;
        if (!this.root) this._mount();
        this.root.style.display = 'flex';
        this.render();
        return true;
    }

    close() {
        if (!this.root) return;
        this.root.style.display = 'none';
        const cb = this.onClose;
        this.onClose = null;
        cb?.();
    }

    _mount() {
        const host = document.getElementById('gameContainer') || document.body;
        this.root = el('div', 'overlay d2tree', host);
        this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    }

    render() {
        const g = this.game;
        const rpg = g.rpg;
        const cls = rpg.classId;
        const tree = treeFor(cls);
        const r = this.root;
        r.innerHTML = '';
        const wrap = el('div', 'd2tree-wrap', r);

        // --- info (izquierda)
        const info = el('div', 'd2tree-info overlay-card', wrap);
        const slots = slotInfo(rpg);
        el('h2', '', info, 'Habilidades');
        el('div', 'd2tree-points', info, `Puntos restantes: ${rpg.skillPoints}`);
        const cp = currentPath(rpg);
        el('div', 'd2tree-path', info, rpg.path ? `Camino: ${cp ? cp.name : 'Libre'}` : rpg.level >= PATH_LEVEL ? 'Camino: ¡sin elegir!' : `Camino: universal (se elige al nivel ${PATH_LEVEL})`);
        el(
            'div',
            'd2tree-slots',
            info,
            (slots.activeMax >= 99 ? `Activas ${slots.activeUsed}  ·  Pasivas ${slots.passiveUsed} (todas, como D2)` : `Activas ${slots.activeUsed}/${slots.activeMax}  ·  Pasivas ${slots.passiveUsed}/${slots.passiveMax}`) +
                (rpg.aura ? `  ·  Aura: ${skillInfo(cls, rpg.aura)?.name || ''}` : '') +
                (rpg.aura2 ? ` + ${skillInfo(cls, rpg.aura2)?.name || ''} (50 %)` : '') +
                (rpg.spirit ? `  ·  Espíritu: ${skillInfo(cls, rpg.spirit)?.name || ''}` : '')
        );
        const sk = this.sel ? tree.skills.find((s) => s.key === this.sel) : null;
        const box = el('div', 'd2tree-detail', info);
        if (sk) this._detail(box, sk);
        else el('div', 'd2tree-hint', box, 'Toca una habilidad para ver su descripción y aprenderla.');
        const row = el('div', 'd2tree-buttons', info);
        const auto = el('button', 'btn d2tree-auto' + (rpg.auto.skills ? ' on' : ''), row, rpg.auto.skills ? 'AUTO-APRENDER: SÍ' : 'AUTO-APRENDER: NO');
        auto.addEventListener('click', () => {
            g.toggleAutoSkills();
            this.render();
        });
        if (rpg.level >= PATH_LEVEL && pathsFor(cls).length && (!rpg.path || !(rpg.pathChanges >= 1))) {
            const pb = el('button', 'btn ' + (rpg.path ? 'ghost' : 'primary d2tree-pathbtn'), row, rpg.path ? 'Cambiar camino (1 vez)' : 'ELEGIR CAMINO');
            pb.addEventListener('click', () => g.openPath(!!rpg.path));
        }
        const close = el('button', 'btn primary', row, 'Cerrar (T)');
        close.addEventListener('click', () => this.close());

        // --- árbol (derecha)
        const panel = el('div', 'd2tree-panel', wrap);
        const bg0 = el('img', 'd2tree-bg', panel);
        bg0.src = `${BASE}${tree.bgCls || cls}_tree0.webp`;
        const bg = el('img', 'd2tree-bg', panel);
        bg.src = tree.villain ? `${BASE}villain_tree1.webp` : `${BASE}${cls}_tree${this.page}.webp`;
        // pestañas (la 1 abajo, la 3 arriba, como en D2)
        const tabY = { 3: 108, 2: 216, 1: 324 };
        for (const pg of [1, 2, 3]) {
            if (!tree.tabs[pg - 1]) continue; // 0.96: los villanos tienen una sola pestaña
            const t = el('div', 'd2tree-tab' + (pg === this.page ? ' sel' : ''), panel);
            t.style.top = (tabY[pg] / 432) * 100 + '%';
            el('span', '', t, tree.tabs[pg - 1]);
            t.addEventListener('click', () => {
                this.page = pg;
                g.sfx?.play('button', 0.4);
                this.render();
            });
        }
        const pts = el('div', 'd2tree-ptsbox', panel);
        el('div', '', pts, 'Puntos');
        el('b', '', pts, String(rpg.skillPoints));

        for (const s of tree.skills.filter((x) => x.page === this.page)) {
            const L = rpg.skills[s.key] || 0;
            const can = canLearn(rpg, s.key).ok;
            const db = SKILL_DB[s.key];
            const b = el('div', 'd2tree-skill', panel);
            b.style.left = ((15 + (s.col - 1) * 69) / 320) * 100 + '%';
            b.style.top = ((15 + (s.row - 1) * 68) / 432) * 100 + '%';
            b.style.backgroundImage = `url(${BASE}${s.iconCls || cls}_icons.webp)`;
            const rows = tree.iconRows || 6;
            const ix = s.icon % 10;
            const iy = Math.floor(s.icon / 10);
            b.style.backgroundSize = `1000% ${rows * 100}%`;
            b.style.backgroundPosition = `${(ix / 9) * 100}% ${rows > 1 ? (iy / (rows - 1)) * 100 : 0}%`;
            if (!L && !can) b.classList.add('locked');
            if (can) b.classList.add('can');
            if (L && (isEquipped(rpg, s.key) || rpg.essence?.includes(s.key))) b.classList.add('equipped');
            if (!db || db.k === 'blocked') b.classList.add('noeffect');
            if (s.key === this.sel) b.classList.add('sel');
            if (rpg.aura === s.key) b.classList.add('aura');
            // como en D2: el nivel incluye los +habilidades de los objetos (en azul si los hay)
            const EL = L ? effLevel(rpg, s.key) : 0;
            if (L) el('div', 'd2tree-lvl' + (EL > L ? ' bonus' : ''), b, String(EL));
            b.title = s.name;
            b.addEventListener('click', () => {
                if (this.sel === s.key && canLearn(rpg, s.key).ok) {
                    this._learn(s.key);
                    return;
                }
                this.sel = s.key;
                g.sfx?.play('button', 0.35);
                this.render();
            });
        }
    }

    _learn(key) {
        const g = this.game;
        const res = learn(g.rpg, key);
        if (res.ok) {
            g.sfx?.play('learn', 0.6, 0.15);
            g.onSkillLearned?.(key, res.first);
        } else g.sfx?.play('auto_off', 0.4);
        this.render();
    }

    _detail(box, sk) {
        const g = this.game;
        const rpg = g.rpg;
        const db = SKILL_DB[sk.key];
        const L = rpg.skills[sk.key] || 0;
        el('h3', '', box, sk.name);
        const EL = L ? effLevel(rpg, sk.key) : 0;
        el('div', 'd2tree-lv', box, L ? `Nivel actual: ${EL}${EL > L ? ` (${L} + ${EL - L} de objetos)` : ''}` : 'Sin aprender');
        if (sk.long || sk.short) el('div', 'd2tree-desc', box, sk.long || sk.short);
        let kind;
        if (!db) kind = 'Solo prerrequisito por ahora (sin efecto en el survivor).';
        else if (db.k === 'blocked') kind = 'No disponible: teletransporte o salto (rompe el survivor). Cuenta como prerrequisito.';
        else kind = KIND[db.k] || '';
        el('div', 'd2tree-kind', box, kind);
        if (db) {
            const lines = [];
            const n = Math.max(1, L);
            if (db.dmg) lines.push(`Daño (${EL_NAME[db.el] || ''}): ${Math.round(lv(db.dmg, n))}${L ? `  →  ${Math.round(lv(db.dmg, n + 1))}` : ''}`);
            if (db.mult) lines.push(`Daño del golpe: ${Math.round(lv(db.mult, n) * 100)}%${L ? `  →  ${Math.round(lv(db.mult, n + 1) * 100)}%` : ''}`);
            const mc = isActive(sk.key) ? manaCost(sk.key, n) ?? 0 : 0;
            if (mc > 0) lines.push(`Coste de maná: ${+mc.toFixed(1)}`);
            if (db.k === 'summon') lines.push(`Máximo: ${Math.max(1, Math.floor(lv(db.max, n)))} · Vida ${Math.round(lv(db.hp, n))}`);
            // 0.8.2: lo que crece con el nivel, como en D2
            const cnt = (v, cap) => Math.min(cap || 99, Math.floor(lv(v, n)));
            const nxt = (v, cap) => (L ? `  →  ${Math.min(cap || 99, Math.floor(lv(v, n + 1)))}` : '');
            if (Array.isArray(db.count) && db.count[1] && !db.nova) lines.push(`Proyectiles: ${cnt(db.count, db.countCap)}${nxt(db.count, db.countCap)}`);
            if (Array.isArray(db.hits)) lines.push(`Golpes: ${cnt(db.hits, db.hitsCap)}${nxt(db.hits, db.hitsCap)}`);
            if (db.stream) lines.push('Chorro continuo');
            if (db.charge) lines.push('Golpe de carga: acumula hasta 3 cargas; un remate (Garra, Zarpa o Cola de dragón) las libera');
            if (db.finisher) lines.push('Remate: libera todas las cargas acumuladas');
            if (db.pctHp) lines.push(`Quita el ${Math.round(lv(db.pctHp, n) * 100)} % de la vida actual`);
            if (db.mods) {
                for (const [m, v] of Object.entries(db.mods)) lines.push(modText(m, lv(v, n)) + (L ? `  →  ${modText(m, lv(v, n + 1)).split(' ').pop()}` : ''));
            }
            for (const t of lines) el('div', 'd2tree-stat', box, t);
        }
        const reqs = [];
        if (sk.reqlevel > 1) reqs.push(`nivel ${sk.reqlevel}`);
        for (const r of sk.reqs) reqs.push(skillInfo(rpg.classId, r)?.name || r);
        if (reqs.length) el('div', 'd2tree-req', box, 'Requiere: ' + reqs.join(', '));
        const c = canLearn(rpg, sk.key);
        const btn = el('button', 'btn ' + (c.ok ? 'primary' : 'ghost'), box, c.ok ? (L ? 'Subir nivel (+1)' : 'Aprender') : c.reason);
        btn.disabled = !c.ok;
        btn.addEventListener('click', () => this._learn(sk.key));
        // equipar / quitar de las casillas
        if (L && !isAura(sk.key) && (isActive(sk.key) || isPassive(sk.key))) {
            if (isFree(rpg, sk.key)) el('div', 'd2tree-kind', box, 'Siempre activa: no ocupa casilla.');
            else if (rpg.essence?.includes(sk.key)) el('div', 'd2tree-kind', box, 'Ataque básico fijo de la clase.');
            else if (isEquipped(rpg, sk.key)) {
                const ub = el('button', 'btn ghost', box, 'Quitar de la casilla');
                ub.addEventListener('click', () => {
                    unequip(rpg, sk.key);
                    rpg.recompute();
                    g.syncSkillWeapons();
                    this.render();
                });
            } else {
                const eb = el('button', 'btn ghost', box, 'Equipar en una casilla');
                eb.addEventListener('click', () => {
                    if (!equip(rpg, sk.key)) g.hud?.showBanner('SIN CASILLA LIBRE', '#c08060', 1.2);
                    rpg.recompute();
                    g.syncSkillWeapons();
                    this.render();
                });
            }
        }
        if (isAura(sk.key) && L && rpg.aura !== sk.key) {
            const ab = el('button', 'btn ghost', box, 'Usar esta aura');
            ab.addEventListener('click', () => {
                rpg.aura = sk.key;
                rpg.recompute();
                g.sfx?.play('might', 0.6);
                this.render();
            });
        }
        void isActive;
        void isPassive;
    }
}

function modText(m, v) {
    const pct = (x) => `${Math.round(x * 100)}%`;
    const T = {
        dmgPct: `Daño +${pct(v)}`,
        physPct: `Daño físico +${pct(v)}`,
        firePct: `Daño de fuego +${pct(v)}`,
        coldPct: `Daño de frío +${pct(v)}`,
        ltngPct: `Daño de rayo +${pct(v)}`,
        critChance: `Crítico +${pct(v)}`,
        dodge: `Esquiva +${pct(v)}`,
        dmgReduction: `Daño recibido -${pct(v)}`,
        armor: `Armadura +${Math.round(v)}`,
        maxHpPct: `Vida +${pct(v)}`,
        maxManaPct: `Maná +${pct(v)}`,
        manaRegenPct: `Regeneración de maná +${pct(v)}`,
        speedPct: `Velocidad +${pct(v)}`,
        cooldownPct: `Velocidad de ataque +${pct(v)}`,
        pierceChance: `Perforar +${pct(v)}`,
        minionPct: `Invocaciones +${pct(v)}`,
        thorns: `Espinas x${v.toFixed(1)}`,
        regen: `Regenera ${v.toFixed(1)} vida/s`,
        potionDrop: `Pociones +${pct(v)}`,
        magicFind: `Hallazgo mágico +${pct(v)}`,
        poisonOnHit: `Veneno al golpear ${Math.round(v)}`,
        elemTakenAll: `Enemigos: daño elemental +${pct(v)}`
    };
    return T[m] || `${m} ${v}`;
}
