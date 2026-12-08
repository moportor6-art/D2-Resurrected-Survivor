/**
 * Pantalla "Elige tu camino" (0.5): aparece al nivel 12 con las builds de la
 * clase. Muestra sus activas y pasivas con los iconos originales.
 */
import { choosePath, skillInfo, treeFor, autoLearn, fillSlots } from './d2skills.js';
import { pathsFor, PATH_FORCE_LEVEL } from './d2paths.js';

const BASE = './assets/d2/skills/';

function el(tag, cls, parent, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    parent?.appendChild(e);
    return e;
}

/** Icono de habilidad (sprite del atlas de la clase). */
export function skillIconEl(cls, key, parent, size = 40) {
    const tree = treeFor(cls);
    const info = skillInfo(cls, key);
    const b = el('div', 'd2path-icon', parent);
    b.style.width = b.style.height = size + 'px';
    if (!tree || !info) return b;
    const rows = tree.iconRows || 6;
    const ix = info.icon % 10;
    const iy = Math.floor(info.icon / 10);
    b.style.backgroundImage = `url(${BASE}${cls}_icons.webp)`;
    b.style.backgroundSize = `1000% ${rows * 100}%`;
    b.style.backgroundPosition = `${(ix / 9) * 100}% ${rows > 1 ? (iy / (rows - 1)) * 100 : 0}%`;
    b.title = info.name || key;
    return b;
}

export class PathUI {
    constructor(game) {
        this.game = game;
        this.root = null;
        this.isOpen = false;
    }

    open(onClose, { change = false } = {}) {
        const rpg = this.game.rpg;
        if (!rpg) return false;
        this.onClose = onClose;
        this.change = change;
        if (!this.root) {
            this.root = el('div', 'overlay d2path', document.getElementById('gameContainer') || document.body);
            this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
        }
        this.root.style.display = 'flex';
        this.isOpen = true;
        this.render();
        this.game.sfx?.play('window', 0.6);
        return true;
    }

    close() {
        if (!this.root) return;
        this.root.style.display = 'none';
        this.isOpen = false;
        const cb = this.onClose;
        this.onClose = null;
        cb?.();
    }

    render() {
        const g = this.game;
        const rpg = g.rpg;
        const cls = rpg.classId;
        const r = this.root;
        r.innerHTML = '';
        const card = el('div', 'd2path-card', r);
        el('div', 'd2path-title', card, this.change ? 'CAMBIAR DE CAMINO' : 'ELIGE TU CAMINO');
        el(
            'div',
            'd2path-sub',
            card,
            this.change
                ? 'Se devuelven todos tus puntos de habilidad y se reparten en el camino nuevo. Solo una vez por partida.'
                : 'Tu personaje ya domina lo básico. Elige cómo seguirá creciendo: se devuelven tus puntos y se reparten en el camino.'
        );
        const list = el('div', 'd2path-list', card);
        // 0.8.1: una columna por camino (el Nigromante ya tiene 3) + la de «Libre», más estrecha
        list.style.setProperty('--paths', String(pathsFor(cls).length || 2));
        for (const p of pathsFor(cls)) {
            const c = el('div', 'd2path-opt' + (rpg.path === p.id ? ' current' : ''), list);
            el('div', 'd2path-name', c, p.name.toUpperCase());
            el('div', 'd2path-desc', c, p.desc);
            el('div', 'd2path-label', c, 'Activas');
            const ra = el('div', 'd2path-row', c);
            for (const k of p.actives) skillIconEl(cls, k, ra, 38);
            el('div', 'd2path-label', c, p.aura ? 'Pasivas y auras' : p.spirit ? 'Pasivas y espíritu' : 'Pasivas');
            const rp = el('div', 'd2path-row', c);
            for (const k of [p.aura, p.aura2, p.spirit, ...p.passives].filter(Boolean)) skillIconEl(cls, k, rp, 32);
            if (p.free?.length) {
                const names = p.free.map((k) => skillInfo(cls, k)?.name || k).join(', ');
                el('div', 'd2path-free', c, 'Siempre activas sin casilla: ' + names);
            }
            const b = el('button', 'btn primary d2path-pick', c, rpg.path === p.id ? 'Camino actual' : 'Elegir');
            b.disabled = rpg.path === p.id;
            b.addEventListener('click', () => this.pick(p.id));
        }
        const free = el('div', 'd2path-opt libre' + (rpg.path === 'libre' ? ' current' : ''), list);
        el('div', 'd2path-name', free, 'LIBRE');
        el('div', 'd2path-desc', free, 'Sin camino: tú decides qué aprender y qué equipar en el árbol. El auto-aprender sigue la build clásica de la clase.');
        const bl = el('button', 'btn ghost d2path-pick', free, rpg.path === 'libre' ? 'Camino actual' : 'Elegir libre');
        bl.disabled = rpg.path === 'libre';
        bl.addEventListener('click', () => this.pick('libre'));

        const row = el('div', 'd2path-buttons', card);
        if (!this.change && rpg.level < PATH_FORCE_LEVEL) {
            const later = el('button', 'btn ghost', row, 'Más tarde');
            later.addEventListener('click', () => this.close());
        } else if (this.change) {
            const cancel = el('button', 'btn ghost', row, 'Cancelar');
            cancel.addEventListener('click', () => this.close());
        }
    }

    pick(id) {
        const g = this.game;
        const rpg = g.rpg;
        const refund = choosePath(rpg, id);
        if (rpg.auto.skills) autoLearn(rpg);
        else fillSlots(rpg);
        if (rpg.auto.stats) rpg.autoAllocate?.();
        rpg.recompute();
        const gear = rpg.ensurePathGear?.() || { removed: [], given: [] }; // 0.76: el arma del camino
        g.syncSkillWeapons();
        g.onPathChosen?.(id, refund, gear);
        this.close();
    }
}
