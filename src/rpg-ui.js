/**
 * @module rpg-ui
 * @description DOM layer for the RPG system: belt/gold HUD, class picker on
 * the start screen and the tabbed panel (Atributos / Habilidades /
 * Inventario / Mercader). Created once by `Game`; re-renders only when
 * `rpg.version` changes, never per frame. All dynamic text goes through
 * `esc()` because the stash is read back from localStorage.
 *
 * Dependencies: ./rpg-data.js, ./rpg-items.js, ./rpg.js
 */

import { baseLevel, hitChance, playerAR, playerBlock, playerDefense, playerRes } from './d2rules.js';
import { D2, D2CLASS, d2Pools, manaRegenRate } from './d2data.js';

const MAX_LVL = 99;

// 0.78: hoja de personaje original de D2 (320×432) y posición (y) de las filas de atributos
const CHAR_BG = typeof Image !== 'undefined' ? new Image() : {};
if (typeof Image !== 'undefined') CHAR_BG.src = './assets/d2/menu/charscreen.png';
const D2CHAR = {
    name: [10, 9, 182, 26],
    cls: [192, 9, 310, 26],
    attr: { str: [82], dex: [145], vit: [231], ene: [293] }
};
import {
    ATTRS,
    ATTR_KEYS,
    CLASSES,
    EQUIP_SLOTS,
    POTIONS,
    RPG,
    SKILLS,
    SKILL_BRANCHES,
    SLOT_INFO,
    TXT
} from './rpg-data.js';
import { canSocket, describeItem, gamblePrice, itemColor, sellPrice } from './rpg-items.js';
import { GAMBLE, SUPPLY, TOME_MAX, VENDOR, buyPrice } from './d2shop.js';
import { CUBE_QUESTS } from './d2story.js';
import { loadClassPref, loadEquipPrefs, saveClassPref, saveEquipPrefs } from './rpg.js';
import { canUseItem, hasAtlas, iconStyle, itemSize, loadItemAtlas } from './d2items.js';
import { RECIPES, recipeCategory, recipeText } from './d2cube.js';
import { currentPath } from './d2skills.js';

/** Tamaño de la caja de cada ranura del muñeco (en casillas, como en D2). */
const PAPER = {
    helm: [2, 2], amulet: [1, 1], weapon: [2, 4], armor: [2, 3], shield: [2, 4],
    gloves: [2, 2], belt: [2, 1], boots: [2, 2], ring1: [1, 1], ring2: [1, 1]
};
const PRIO_NAMES = { path: 'Camino', damage: 'Daño', defense: 'Defensa' };

const esc = (v) =>
    String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function cellIcon(it) {
    if (it.kind === 'potion') return POTIONS[it.pid].icon;
    if (it.kind === 'rune') return '🔶';
    if (it.kind === 'gem') return '💎';
    return SLOT_INFO[it.slot]?.icon || '❔';
}

export class RpgUI {
    constructor(game) {
        this.game = game;
        this.rpg = null;
        this.tab = 'inv';
        this.sel = null; // {loc,key}
        this.invView = 'bag'; // bag | stash | cube
        this.stashPage = 0;
        this.confirmAct = null;
        this.showRecipes = true;
        this.recipesOnlyCan = true;
        loadItemAtlas().then(() => this.root && this.tab === 'inv' && this.render());
        this.hover = null;
        this.socketFrom = null; // rune ref while choosing a target
        this.msg = '';
        this.open_ = false;
        this._hudVersion = -1;
        this._hudCooling = false;
        this._mount();
    }

    get isOpen() {
        return this.open_;
    }

    // --- mounting -----------------------------------------------------------
    _mount() {
        if (typeof document === 'undefined') return;
        const host = document.getElementById('gameContainer') || document.body;
        this.hud = document.createElement('div');
        this.hud.id = 'rpgHud';
        this.hud.className = 'rpg-hud';
        this.hud.style.display = 'none';
        host.appendChild(this.hud);

        this.root = document.createElement('div');
        this.root.id = 'rpgPanel';
        this.root.className = 'overlay rpg-overlay';
        this.root.style.display = 'none';
        this.root.setAttribute('role', 'dialog');
        this.root.setAttribute('aria-modal', 'true');
        this.root.setAttribute('aria-label', 'Personaje e inventario');
        host.appendChild(this.root);

        const onClick = (e) => this._onClick(e);
        this.hud.addEventListener('click', onClick);
        this.root.addEventListener('click', onClick);
        this.root.addEventListener('dblclick', (e) => this._onDbl(e));
        this.root.addEventListener('mouseover', (e) => {
            const c = e.target.closest?.('[data-act="cell"]');
            const next = c ? { loc: c.dataset.loc, key: this._key(c) } : null;
            this._setHover(next);
        });
        this.root.addEventListener('mouseleave', () => this._setHover(null));
    }

    /** Re-render the detail box only when the hovered cell really changed (keeps buttons clickable). */
    _setHover(next) {
        const cur = this.hover;
        if ((!cur && !next) || (cur && next && cur.loc === next.loc && cur.key === next.key)) return;
        this.hover = next;
        this._renderDetail();
    }

    mountClassPicker() {
        if (typeof document === 'undefined') return;
        const btn = document.getElementById('btnStart');
        if (!btn || document.getElementById('rpgClassRow')) return;
        const row = document.createElement('div');
        row.id = 'rpgClassRow';
        row.className = 'rpg-class-row';
        row.addEventListener('click', (e) => {
            const b = e.target.closest('[data-class]');
            if (!b) return;
            saveClassPref(b.dataset.class);
            this._renderClassRow();
        });
        const anchor = btn.parentElement || btn;
        anchor.parentElement.insertBefore(row, anchor);
        this._renderClassRow();
    }

    _renderClassRow() {
        const row = document.getElementById('rpgClassRow');
        if (!row) return;
        const cur = loadClassPref();
        row.innerHTML =
            `<div class="rpg-class-title">Clase (modo RPG)</div><div class="rpg-class-chips">` +
            Object.values(CLASSES)
                .map(
                    (c) =>
                        `<button type="button" class="rpg-class-chip${c.id === cur ? ' on' : ''}" data-class="${c.id}" title="${esc(c.desc)}"><span>${c.icon}</span>${esc(c.name)}</button>`
                )
                .join('') +
            `</div><div class="rpg-class-desc">${esc(CLASSES[cur].desc)}</div>`;
    }

    // --- lifecycle ---------------------------------------------------------------
    setRpg(rpg) {
        this.rpg = rpg;
        this.sel = null;
        this.hover = null;
        this.socketFrom = null;
        this.msg = '';
        this._hudVersion = -1;
        this.setHudVisible(!!rpg);
        this.refreshHud(true);
    }

    setHudVisible(on) {
        if (this.hud) this.hud.style.display = on ? 'flex' : 'none';
    }

    open(tab, vendor) {
        if (!this.rpg || !this.root) return;
        this.tab = tab || this.tab;
        // 0.99.3: tienda de un comerciante de la Historia (su mercancía); desde el menú del survivor, la general
        if (tab === 'shop') {
            this.vendor = vendor || null;
            this.vsel = null;
            this.vtab = null;
            this.vpot = null;
            this.moreServices = false;
        }
        this.open_ = true;
        this.root.style.display = 'flex';
        document.body.classList.add('rpg-open'); // 1.0: oculta el botón Portal (se encimaba al panel)
        this.render();
    }

    close() {
        this.open_ = false;
        this.socketFrom = null;
        if (this.root) this.root.style.display = 'none';
        document.body.classList.remove('rpg-open');
    }

    setTab(tab) {
        this.tab = tab;
        this.socketFrom = null;
        this.render();
    }

    // --- HUD ----------------------------------------------------------------------
    refreshHud(force = false) {
        const rpg = this.rpg;
        if (!rpg || !this.hud) return;
        const cooling = rpg.potionCooldown > 0;
        if (!force && rpg.version === this._hudVersion && cooling === this._hudCooling) {
            return;
        }
        this._hudVersion = rpg.version;
        this._hudCooling = cooling;
        const slots = rpg.belt
            .map((b, i) => {
                const def = b ? POTIONS[b.pid] : null;
                return `<button type="button" class="rpg-belt-slot${cooling ? ' cooling' : ''}${b ? '' : ' empty'}" data-act="use" data-i="${i}" aria-label="Poción ${i + 1}" title="${def ? esc(def.name) : 'Vacío'}">
                    <span class="rpg-key">${i + 1}</span>${def ? `<span class="rpg-pot" style="color:${def.color}">${def.icon}</span><span class="rpg-count">${b.count}</span>` : ''}</button>`;
            })
            .join('');
        const pts = rpg.statPoints + rpg.skillPoints;
        this.hud.innerHTML = `<div class="rpg-belt">${slots}</div>
            <span class="rpg-gold" title="${TXT.gold}">💰 ${rpg.gold}</span>
            <button type="button" class="rpg-hud-btn" data-act="open" data-tab="inv" title="Inventario (I)" aria-label="Inventario">🎒</button>
            <button type="button" class="rpg-hud-btn${pts > 0 ? ' pulse' : ''}" data-act="open" data-tab="stats" title="Personaje (C)" aria-label="Personaje">${pts > 0 ? `✚ ${pts}` : '👤'}</button>`;
    }

    // --- events ------------------------------------------------------------------------
    _key(el) {
        return el.dataset.loc === 'equip' ? el.dataset.key : Number(el.dataset.key);
    }

    _say(m) {
        this.msg = m || '';
        const el = this.root?.querySelector('.rpg-msg');
        if (el) el.textContent = this.msg;
    }

    _onClick(e) {
        const el = e.target.closest('[data-act]');
        if (!el || !this.rpg) return;
        const rpg = this.rpg;
        const act = el.dataset.act;
        if (act !== 'sellall' && act !== 'sellkeep' && act !== 'best') this.confirmAct = null;
        const loc = el.dataset.loc;
        switch (act) {
            case 'use':
                rpg.usePotion(Number(el.dataset.i));
                return this.refreshHud(true);
            case 'open':
                return this.game.openRpg(el.dataset.tab);
            case 'close':
                return this.game.closeRpg();
            case 'tab':
                // «Habilidades» abre el árbol original de D2 (la pestaña vieja de la plantilla ya no se usa)
                if (el.dataset.tab === 'skills') {
                    this.game.closeRpg();
                    return this.game.openTree();
                }
                return this.setTab(el.dataset.tab);
            case 'stat':
                rpg.addStat(el.dataset.key, Number(el.dataset.n || 1));
                this.statSel = el.dataset.key;
                return this._afterChange();
            case 'statsel':
                this.statSel = el.dataset.key;
                return this.render();
            case 'skill':
                rpg.addSkill(el.dataset.id);
                return this._afterChange();
            case 'cell':
                return this._clickCell({ loc, key: this._key(el) });
            case 'slot': {
                // tocar un objeto y luego una casilla vacía = moverlo ahí
                const idx = Number(el.dataset.idx);
                if (!this.sel) return;
                let r;
                if (this.sel.loc === 'equip') r = loc === 'bag' ? rpg.unequip(this.sel.key) : { ok: false, reason: 'Primero a la mochila' };
                else r = rpg.moveTo(this.sel.loc, this.sel.key, loc, idx);
                if (r.ok) this.sel = null;
                return this._afterChange(r.ok ? '' : r.reason);
            }
            case 'view':
                this.invView = el.dataset.v;
                this.sel = null;
                return this._afterChange('');
            case 'page':
                this.stashPage = Number(el.dataset.p);
                return this._afterChange('');
            case 'best': {
                // 0.7: si hay algo mejor que un único o de conjunto, pregunta (segundo toque = cambiarlo)
                const force = this.confirmAct === 'best';
                this.confirmAct = null;
                const r = rpg.equipBest(undefined, { force });
                this.sel = null;
                let msg = r.changed ? `Equipado lo mejor (${r.changed} cambio${r.changed > 1 ? 's' : ''})` : 'Ya llevas lo mejor';
                if (!force && r.protectedUp?.length) {
                    this.confirmAct = 'best';
                    msg += `. Hay algo mejor que tu único/de conjunto en: ${r.protectedUp.join(', ')}. Toca «Equipar lo mejor» otra vez para cambiarlo.`;
                }
                return this._afterChange(msg);
            }
            case 'bestauto': {
                const p = loadEquipPrefs();
                p.auto = !p.auto;
                saveEquipPrefs(p);
                if (p.auto) rpg.equipBest();
                return this._afterChange(p.auto ? 'Equipar automático: activado' : 'Equipar automático: desactivado');
            }
            case 'prio': {
                const p = loadEquipPrefs();
                const order = ['path', 'damage', 'defense'];
                p.prio = order[(order.indexOf(p.prio) + 1) % order.length];
                saveEquipPrefs(p);
                return this._afterChange(`Prioridad: ${PRIO_NAMES[p.prio]}`);
            }
            case 'tocube': {
                const r = rpg.moveToCube(this.sel.key);
                if (r.ok) this.sel = null;
                return this._afterChange(r.ok ? '' : r.reason);
            }
            case 'transmute': {
                const r = rpg.transmute();
                this.sel = null;
                if (r.ok) this.game?.sfx?.play('levelup', 0.4);
                return this._afterChange(r.ok ? `Transmutado: ${r.msg}` : r.msg);
            }
            case 'craft': {
                const prefer = this.sel ? rpg.getAt(this.sel.loc, this.sel.key) : null;
                const r = rpg.craftRecipe(Number(el.dataset.i), prefer);
                if (r.ok) {
                    this.sel = null;
                    this.game?.sfx?.play('levelup', 0.4);
                }
                return this._afterChange(r.ok ? `Cubo: ${r.msg}` : r.msg);
            }
            case 'cookbook':
                if (!rpg.cubeOwned) return this._afterChange('Compra el Cubo Horádrico al Mercader para usar las recetas');
                this.invView = 'cube';
                this.showRecipes = true;
                this.sel = null;
                return this._afterChange('');
            case 'recipefilter':
                this.recipesOnlyCan = !this.recipesOnlyCan;
                return this._afterChange('');
            case 'recipes':
                this.showRecipes = !this.showRecipes;
                this.sel = null;
                return this._afterChange('');
            case 'recharge': {
                const r = rpg.recharge();
                return this._afterChange(r.ok ? 'Cargas recargadas' : r.reason);
            }
            case 'buycube': {
                const r = rpg.buyCube();
                return this._afterChange(r.ok ? '¡Cubo Horádrico comprado! (3×4 casillas extra)' : r.reason);
            }
            case 'buytab': {
                const r = rpg.buyStashTab();
                return this._afterChange(r.ok ? `Nuevo cofre de alijo (${rpg.stashTabs} pestañas)` : r.reason);
            }
            case 'sellall':
            case 'sellkeep': {
                // dos toques para confirmar (sin ventanas emergentes)
                if (this.confirmAct !== act) {
                    this.confirmAct = act;
                    return this._afterChange('Toca otra vez para confirmar la venta');
                }
                this.confirmAct = null;
                const r = rpg.sellAll(act === 'sellkeep');
                this.sel = null;
                return this._afterChange(r.n ? `Vendidos ${r.n} objetos: +${r.gold} oro` : 'Nada que vender');
            }
            case 'equip': {
                const r = rpg.equipFromBag(this.sel.key);
                if (r.ok) this.sel = null;
                return this._afterChange(r.ok ? '' : r.reason);
            }
            case 'unequip': {
                const r = rpg.unequip(this.sel.key);
                if (r.ok) this.sel = null;
                return this._afterChange(r.ok ? '' : r.reason);
            }
            case 'stash': {
                const r = rpg.moveToStash(this.sel.key, this.stashPage);
                if (r.ok) this.sel = null;
                return this._afterChange(r.ok ? '' : r.reason);
            }
            case 'unstash': {
                const r = rpg.moveFromStash(this.sel.key, this.sel.loc);
                if (r.ok) this.sel = null;
                return this._afterChange(r.ok ? '' : r.reason);
            }
            case 'drop': {
                const it = rpg.take(this.sel.loc, this.sel.key);
                if (it) this.game.dropLoot(it);
                this.sel = null;
                return this._afterChange('');
            }
            case 'lock': {
                const r = rpg.toggleLock(this.sel.loc, this.sel.key);
                return this._afterChange(r.ok ? (r.locked ? 'Con candado: «Vender todo» no lo venderá' : 'Candado quitado') : r.reason);
            }
            case 'sell': {
                const sold = rpg.getAt(this.sel.loc, this.sel.key);
                const r = rpg.sell(this.sel.loc, this.sel.key);
                if (r.ok && this.vendor && sold?.kind === 'gear') this.game.world?.shopSold?.(this.vendor, sold); // como D2: queda a la venta
                if (r.ok) this.sel = null;
                return this._afterChange(r.ok ? `+${r.gold} oro` : r.reason);
            }
            case 'tobelt': {
                const r = rpg.bagToBelt(this.sel.key);
                if (r.ok) this.sel = null;
                return this._afterChange(r.ok ? 'Poción al cinturón' : r.reason);
            }
            case 'beltout': {
                const r = rpg.beltToBag(this.sel.key);
                if (r.ok) this.sel = null;
                return this._afterChange(r.ok ? '' : r.reason);
            }
            case 'beltdrink':
                rpg.usePotion(this.sel.key);
                if (!rpg.belt[this.sel.key]) this.sel = null;
                return this._afterChange('');
            case 'sort': {
                const loc = this.invView === 'stash' ? 'stash' : this.invView === 'cube' ? 'cube' : 'bag';
                const r = rpg.sortContainer(loc, loc === 'stash' ? this.stashPage : null);
                this.sel = null;
                return this._afterChange(r.ok ? 'Ordenado' : r.reason);
            }
            case 'drink':
                rpg.useBagPotion(this.sel.key);
                this.sel = null;
                return this._afterChange('');
            case 'socket':
                this.socketFrom = { ...this.sel };
                return this._afterChange('Elige el objeto donde engastarla');
            case 'socket-cancel':
                this.socketFrom = null;
                return this._afterChange('');
            case 'repair': {
                const r = rpg.repairAll();
                return this._afterChange(r.ok ? 'Todo reparado' : r.reason);
            }
            case 'qcraft': {
                const r = this.game.world?.cubeQuest?.(el.dataset.k) || { ok: false, msg: '—' };
                return this._afterChange(r.msg);
            }
            case 'supply': {
                const r = this.game.world?.buySupply?.(el.dataset.k) || { ok: false, reason: '—' };
                return this._afterChange(r.ok ? 'Comprado' : r.reason);
            }
            case 'buy': {
                const r = rpg.buyPotion(el.dataset.pid);
                return this._afterChange(r.ok ? 'Comprado' : r.reason);
            }
            case 'smith': {
                const it = this.sel && this.sel.loc !== 'equip' ? rpg.getAt(this.sel.loc, this.sel.key) : null;
                const r = this.game.world?.smithService?.(el.dataset.k, it) || { ok: false, reason: '—' };
                if (r.ok && this.sel) rpg._persist?.(this.sel.loc);
                return this._afterChange(r.ok ? (el.dataset.k === 'imbue' ? `Imbuido: ${r.item.name}` : `Huecos: ${r.item.sockets}`) : r.reason);
            }
            case 'vtab':
                this.vtab = el.dataset.v;
                this.vsel = null;
                this.vpot = null;
                return this.render();
            case 'vpot':
                this.vpot = el.dataset.pid;
                this.vsel = null;
                this.sel = null;
                return this.render();
            case 'moresvc':
                this.moreServices = !this.moreServices;
                return this.render();
            case 'vsell': {
                const i = Number(el.dataset.i);
                if (this.vsell !== i) {
                    this.vsell = i;
                    return this.render();
                }
                this.vsell = null;
                const sold = rpg.bag[i];
                const r = rpg.sell('bag', i);
                if (r.ok && sold?.kind === 'gear') this.game.world?.shopSold?.(this.vendor, sold);
                return this._afterChange(r.ok ? `+${r.gold} oro` : r.reason);
            }
            case 'vbuy': {
                const list = this._vendorStock()?.[this.vtab] || [];
                const i = Number(el.dataset.i);
                const it = list[i];
                if (!it) return;
                if (this.vsel !== i) {
                    this.vsel = i; // primer toque: ver el objeto; segundo (o «Comprar»): comprarlo
                    this.vpot = null;
                    this.sel = null;
                    return this.render();
                }
                const price = rpg.priceOf(buyPrice(it));
                const r = rpg.buyItem(it, price);
                if (r.ok) {
                    list.splice(i, 1);
                    this.vsel = null;
                }
                return this._afterChange(r.ok ? `Comprado: ${it.name}` : r.reason);
            }
            case 'gamble': {
                const r = rpg.gamble(el.dataset.slot, this.game.rpgIlvl());
                return this._afterChange(r.ok ? `Obtuviste: ${r.item.name}` : r.reason);
            }
            case 'addsocket': {
                if (!this.sel || this.sel.loc === 'equip') return this._say('Selecciona un objeto de la mochila o alijo');
                const r = rpg.addSocketAt(this.sel.loc, this.sel.key);
                return this._afterChange(r.ok ? 'Ranura añadida' : r.reason);
            }
            case 'respec': {
                const r = rpg.respec();
                return this._afterChange(r.msg);
            }
            default:
        }
    }

    _clickCell(ref) {
        const rpg = this.rpg;
        // poción de la mochila seleccionada + tocar una casilla del cinturón = ponerla ahí
        if (ref.loc === 'belt' && this.sel?.loc === 'bag' && rpg.bag[this.sel.key]?.kind === 'potion') {
            const r = rpg.bagToBelt(this.sel.key, ref.key);
            this.sel = r.ok ? null : this.sel;
            return this._afterChange(r.ok ? 'Poción al cinturón' : r.reason);
        }
        if (this.socketFrom) {
            const target = rpg.getAt(ref.loc, ref.key);
            if (target && target.kind === 'gear') {
                const r = rpg.socketRune(this.socketFrom.loc, this.socketFrom.key, ref.loc, ref.key);
                this.socketFrom = null;
                this.sel = r.ok ? { ...ref } : null;
                const msg = r.ok
                    ? r.runeword
                        ? `¡Palabra rúnica «${r.runeword.name}» creada!`
                        : 'Runa engastada'
                    : r.reason;
                return this._afterChange(msg);
            }
            this.socketFrom = null;
        }
        this.sel = rpg.getAt(ref.loc, ref.key) ? ref : null;
        if (this.sel) this.vsel = this.vpot = null; // 1.0: comercio: lo tuyo (vender) reemplaza a lo de la tienda
        this._updateSelection();
    }

    /**
     * Selection changes patch classes + the detail box in place instead of
     * re-rendering the whole panel: replacing the clicked button between the
     * two clicks of a double-click would swallow the `dblclick` event.
     */
    _updateSelection() {
        this.msg = '';
        const m = this.root.querySelector('.rpg-msg');
        if (m) m.textContent = '';
        for (const c of this.root.querySelectorAll('.rpg-cell.sel')) c.classList.remove('sel');
        if (this.sel) {
            const c = this.root.querySelector(
                `[data-act="cell"][data-loc="${this.sel.loc}"][data-key="${this.sel.key}"]`
            );
            c?.classList.add('sel');
        }
        this._renderDetail();
    }

    _onDbl(e) {
        const el = e.target.closest('[data-act="cell"]');
        if (!el || !this.rpg || this.tab !== 'inv') return;
        const ref = { loc: el.dataset.loc, key: this._key(el) };
        const it = this.rpg.getAt(ref.loc, ref.key);
        if (!it) return;
        let r = { ok: true };
        if (ref.loc === 'equip') r = this.rpg.unequip(ref.key);
        else if (ref.loc === 'stash' || ref.loc === 'cube') r = this.rpg.moveFromStash(ref.key, ref.loc);
        else if (ref.loc === 'belt') this.rpg.usePotion(ref.key);
        else if (it.kind === 'potion') this.rpg.useBagPotion(ref.key);
        else if (it.kind === 'gear') r = this.rpg.equipFromBag(ref.key);
        this.sel = null;
        this._afterChange(r.ok ? '' : r.reason);
    }

    _afterChange(msg) {
        if (msg !== undefined) this.msg = msg || '';
        this.refreshHud(true);
        this.render();
    }

    // --- rendering ------------------------------------------------------------------------
    render() {
        if (!this.open_ || !this.rpg) return;
        const rpg = this.rpg;
        const tabs = Object.entries(TXT.tabs)
            .map(
                ([k, label]) =>
                    `<button type="button" class="rpg-tab${this.tab === k ? ' on' : ''}" role="tab" aria-selected="${this.tab === k}" data-act="tab" data-tab="${k}">${esc(label)}${
                        (k === 'stats' && rpg.statPoints > 0) || (k === 'skills' && rpg.skillPoints > 0) ? ' <b class="rpg-dot">●</b>' : ''
                    }</button>`
            )
            .join('');
        let body = '';
        if (this.tab === 'stats') body = this._statsHtml();
        else if (this.tab === 'skills') body = this._skillsHtml();
        else if (this.tab === 'shop') body = this.vendor && this.game.world && this._vendorStock() && !this.moreServices ? this._tradeHtml() : this._shopHtml();
        else body = this._invHtml();
        const cls = CLASSES[rpg.classId];
        this.root.innerHTML = `<div class="rpg-window">
            <div class="rpg-head"><div class="rpg-title">${cls.icon} ${esc(cls.name)} · ${TXT.level} ${rpg.level} · 💰 ${rpg.gold}</div>
            <div class="rpg-tabs" role="tablist">${tabs}</div>
            <button type="button" class="rpg-close" data-act="close" aria-label="${TXT.close}">✕</button></div>
            <div class="rpg-body">${body}</div>
            <div class="rpg-msg" aria-live="polite">${esc(this.msg)}</div></div>`;
        if (this.tab === 'stats') this._paintChar();
        this._renderDetail();
    }

    _statsHtml() {
        const rpg = this.rpg;
        const p = rpg.player;
        const m = rpg.mods;
        const pct = (v) => `${Math.round((v || 0) * 100)}%`;
        const detail = this._attrDetail();
        const rows = ATTR_KEYS.map((k) => {
            const a = ATTRS[k];
            const base = CLASSES[rpg.classId].base[k];
            const d = detail[k];
            return `<div class="rpg-attr"><span class="rpg-attr-name">${a.icon} ${a.name}</span>
                <span class="rpg-attr-val">${rpg.attrs[k]}</span>
                <span class="rpg-attr-sub">base ${base}${rpg.alloc[k] ? ` +${rpg.alloc[k]}` : ''}</span>
                <button type="button" class="rpg-plus" data-act="stat" data-key="${k}" data-n="1" ${rpg.statPoints > 0 ? '' : 'disabled'} aria-label="+1 ${a.name}">+</button>
                <button type="button" class="rpg-plus" data-act="stat" data-key="${k}" data-n="5" ${rpg.statPoints > 0 ? '' : 'disabled'} aria-label="+5 ${a.name}">+5</button>
                <div class="rpg-attr-gives">${d.gives.map((g) => `<div>${esc(g)}</div>`).join('')}</div>
                <div class="rpg-attr-range"><span>Ahora <b>${esc(d.now)}</b></span>${
                    rpg.statPoints > 0 ? `<span>Con tus ${rpg.statPoints} puntos libres <b>${esc(d.free)}</b></span>` : ''
                }<span>Máximo (nivel ${MAX_LVL}, todo aquí) <b>${esc(d.max)}</b></span></div></div>`;
        }).join('');
        const lvl = p.level;
        const g = rpg.game;
        const t = g?.gameTime || 0;
        const ml = baseLevel(t);
        const ar = playerAR(rpg, lvl);
        const def = playerDefense(rpg, lvl);
        const hitPct = hitChance(ar, 6 + ml * 6, lvl, ml);
        const beHit = hitChance(15 + ml * 12, def, ml, lvl);
        const regen = manaRegenRate(rpg.classId, p.maxMana, rpg.attrs.ene, m.manaRegenPct || 0);
        const fill = D2.MANA_REGEN_SECONDS[rpg.classId] || D2.MANA_REGEN_FULL_SECONDS;
        const res = (el) => `${Math.round(playerRes(rpg, el) * 100)}%`;
        const lines = [
            ['Daño cuerpo a cuerpo (Fuerza)', `+${pct(m.physPct)}`],
            ['Daño con arco/jabalina (Destreza)', `+${pct(m.dexPct)}`],
            ['Índice de ataque', `${Math.round(ar)}`],
            ['Prob. de acertar (monstruos de ahora)', pct(hitPct)],
            ['Defensa', `${Math.round(def)}`],
            ['Prob. de que te acierten', pct(beHit)],
            ['Bloqueo', pct(playerBlock(rpg, lvl))],
            ['Vida', `${Math.round(p.hp)} / ${Math.round(p.maxHp)}` + ((rpg.lifeScale ?? D2.LIFE_SCALE) !== 1 ? ` (×${D2.LIFE_SCALE} de D2 por las hordas)` : ' (como en D2)')],
            ['Maná', `${Math.round(p.mana)} / ${Math.round(p.maxMana)}`],
            ['Regeneración de maná', `${regen.toFixed(2)}/s (barra llena en ${Math.round(p.maxMana / Math.max(0.01, regen))} s; tu clase: ${fill} s)`],
            ['Resistencias (máx. 75 %)', `Fuego ${res('fire')} · Frío ${res('cold')} · Rayo ${res('ltng')} · Veneno ${res('pois')}`],
            ['Daño elemental', `Fuego +${pct(m.firePct)} · Frío +${pct(m.coldPct)} · Rayo +${pct(m.ltngPct)} · Veneno +${pct(m.poisPct)} · Mágico +${pct(m.magPct)}`],
            ['+Habilidades (objetos)', `+${Math.round(m.allSkills || 0)} a todas`],
            ...(m.manaShield ? [['Escudo de energía', `${pct(m.manaShield)} del daño al maná`]] : []),
            ['Daño', `+${pct(m.damagePct)}`],
            ['Crítico', `${pct(p.getCritChance())} (x${(2 + (m.critDamage || 0)).toFixed(2)})`],
            ['Velocidad de ataque y lanzamiento', `+${pct(m.cooldownPct)} (menos espera entre ataques)`],
            ['Área', `+${pct(m.areaPct)}`],
            ['Velocidad de carrera', `+${pct(m.speedPct)}`],
            ['Vida máxima', `${Math.round(p.maxHp)}`],
            ['Regeneración de vida', `${((m.regen || 0)).toFixed(2)}/s`],
            ['Armadura', `${Math.round(m.armor || 0)} (${pct(rpg.armorReduction)} menos daño)`],
            ['Esquiva', pct(p.getDodgeChance())],
            ['Reducción total', pct(p.getDamageReduction())],
            ['Robo de vida', `${((m.lifesteal || 0) * 100).toFixed(1)}%`],
            ['Robo de maná', `${((m.manasteal || 0) * 100).toFixed(1)}%`],
            ['Golpe aplastante · Heridas abiertas', `${pct(m.crushChance)} · ${pct(m.openWounds)}`],
            ['Hallazgo mágico', pct(m.magicFind)],
            ['Oro extra', pct(m.goldFind)]
        ]
            .map(([a, b]) => `<div class="rpg-stat-line"><span>${a}</span><b>${esc(b)}</b></div>`)
            .join('');
        void rows;
        // 0.78: hoja de personaje de D2 (invchar6) con los valores dibujados en sus casillas; al tocar un atributo
        // se explica a la derecha qué da, cuánto por punto, ahora / con tus puntos / máximo
        const sel = this.statSel || 'str';
        const d = detail[sel];
        const a = ATTRS[sel];
        const plus = ATTR_KEYS.map((k) => {
            const [y] = D2CHAR.attr[k];
            const on = rpg.statPoints > 0;
            return `<button type="button" class="d2char-plus${on ? '' : ' off'}" data-act="stat" data-key="${k}" data-n="1" ${on ? '' : 'disabled'}
                style="left:${(124 / 320) * 100}%;top:${((y - 6) / 432) * 100}%" aria-label="+1 ${ATTRS[k].name}"></button>
                <button type="button" class="d2char-sel${k === sel ? ' on' : ''}" data-act="statsel" data-key="${k}"
                style="left:${(10 / 320) * 100}%;top:${(y / 432) * 100}%;width:${(106 / 320) * 100}%;height:${(19 / 432) * 100}%" aria-label="${ATTRS[k].name}"></button>`;
        }).join('');
        return `<div class="d2charwrap"><div class="d2char"><canvas class="d2char-cv" width="640" height="864"></canvas>${plus}</div>
            <section class="d2char-info"><h3>${a.icon} ${a.name} <b>${rpg.attrs[sel]}</b>
                <span class="d2char-btns"><button type="button" class="rpg-plus" data-act="stat" data-key="${sel}" data-n="1" ${rpg.statPoints > 0 ? '' : 'disabled'}>+1</button>
                <button type="button" class="rpg-plus" data-act="stat" data-key="${sel}" data-n="5" ${rpg.statPoints > 0 ? '' : 'disabled'}>+5</button></span></h3>
                <div class="rpg-attr-gives">${d.gives.map((g) => `<div>${esc(g)}</div>`).join('')}</div>
                <div class="rpg-attr-range"><span>Ahora <b>${esc(d.now)}</b></span>${
                    rpg.statPoints > 0 ? `<span>Con tus ${rpg.statPoints} puntos libres <b>${esc(d.free)}</b></span>` : ''
                }<span>Máximo (nivel ${MAX_LVL}, todo aquí) <b>${esc(d.max)}</b></span></div>
                <p class="rpg-hint">Toca Fuerza, Destreza, Vitalidad o Energía en la hoja para ver qué da cada una. Cada nivel: ${RPG.STAT_POINTS_PER_LEVEL} puntos de atributo y ${RPG.SKILL_POINTS_PER_LEVEL} de habilidad.</p>
                <h3>Estadísticas</h3>${lines}</section></div>`;
    }

    /** 0.78: pinta la hoja de personaje de D2 con los valores en sus casillas (fuente font16 del HUD). */
    _paintChar() {
        const cv = this.root.querySelector('.d2char-cv');
        const hud = this.game?.hud;
        if (!cv || !hud?.fonts?.font16) return;
        const ctx = cv.getContext('2d');
        const draw = () => {
            ctx.clearRect(0, 0, cv.width, cv.height);
            ctx.setTransform(2, 0, 0, 2, 0, 0);
            ctx.drawImage(CHAR_BG, 0, 0, 320, 432);
            const rpg = this.rpg;
            const p = rpg.player;
            const m = rpg.mods;
            const lvl = rpg.level;
            const GOLD = '#c7b377';
            const WHITE = '#e8e8e8';
            // texto centrado en una caja [x0, y0, x1, y1] (se encoge si no cabe)
            const box = (txt, b, color = WHITE, font = 'font16') => {
                const [x0, y0, x1, y1] = b;
                const w = x1 - x0 - 4;
                let sc = 0.78;
                const tw = hud.textWidth(String(txt), font, sc);
                if (tw > w) sc *= w / tw;
                const h = 16 * sc;
                hud.text(ctx, String(txt), (x0 + x1) / 2, y0 + (y1 - y0 - h) / 2 + 1, { font, color, scale: sc, align: 'center', shadow: false });
            };
            const C = D2CHAR;
            const cls = CLASSES[rpg.classId];
            box(cls.name, C.name, GOLD);
            box(`Camino: ${currentPath(rpg)?.name || (rpg.path === 'libre' ? 'Libre' : 'Ninguno')}`, C.cls, GOLD);
            box('Nivel', [10, 33, 54, 48], GOLD);
            box(lvl, [10, 49, 54, 65]);
            box('Experiencia', [64, 33, 182, 48], GOLD);
            box(Math.round(p.exp), [64, 49, 182, 65]);
            box('Siguiente nivel', [192, 33, 310, 48], GOLD);
            box(Math.round(p.expToNext), [192, 49, 310, 65]);
            const names = { str: 'Fuerza', dex: 'Destreza', vit: 'Vitalidad', ene: 'Energía' };
            for (const k of ATTR_KEYS) {
                const [y] = C.attr[k];
                const sel = (this.statSel || 'str') === k;
                box(names[k], [10, y, 75, y + 19], sel ? '#ffffff' : GOLD);
                box(rpg.attrs[k], [76, y, 116, y + 19], rpg.attrs[k] > CLASSES[rpg.classId].base[k] ? '#8080ff' : WHITE);
            }
            const ar = Math.round(playerAR(rpg, lvl));
            const def = Math.round(playerDefense(rpg, lvl));
            const ml = baseLevel(rpg.game?.gameTime || 0);
            const row = (y, label, val, split = null) => {
                box(label, [160, y, split ? 230 : 260, y + 19], GOLD);
                if (split) {
                    box(val, [230, y, 271, y + 19]);
                    box(split, [271, y, 311, y + 19]);
                } else box(val, [260, y, 311, y + 19]);
            };
            const pc = (v) => `${Math.round((v || 0) * 100)}%`;
            row(82, 'Daño cuerpo a cuerpo', `+${pc(m.physPct)}`);
            row(106, 'Daño a distancia', `+${pc(m.dexPct)}`);
            row(145, 'Índice de ataque', ar);
            row(169, 'Prob. de acertar', pc(hitChance(ar, 6 + ml * 6, lvl, ml)));
            row(193, 'Defensa', def);
            row(231, 'Vida', Math.round(p.hp), Math.round(p.maxHp));
            row(255, 'Robo vida / maná', `${Math.round((m.lifesteal || 0) * 100)}%`, `${Math.round((m.manasteal || 0) * 100)}%`);
            row(293, 'Maná', Math.round(p.mana), Math.round(p.maxMana));
            const res = (el) => Math.round(playerRes(rpg, el) * 100);
            const rc = (v) => (v >= 75 ? '#d4c060' : v < 0 ? '#ff5050' : WHITE);
            [['Res. al fuego', 'fire', 331], ['Res. al frío', 'cold', 355], ['Res. al rayo', 'ltng', 379], ['Res. al veneno', 'pois', 403]].forEach(([l, el, y]) => {
                box(l, [174, y, 271, y + 19], GOLD);
                box(`${res(el)}%`, [271, y, 311, y + 19], rc(res(el)));
            });
            box('Puntos', [12, 388, 125, 403], rpg.statPoints ? '#ffffff' : GOLD);
            box('restantes', [12, 403, 125, 418], rpg.statPoints ? '#ffffff' : GOLD);
            box(rpg.statPoints, [128, 388, 161, 421], rpg.statPoints ? '#ffff60' : WHITE);
        };
        if (CHAR_BG.complete && CHAR_BG.naturalWidth) draw();
        else CHAR_BG.onload = () => this.open_ && this.tab === 'stats' && draw();
    }

    /**
     * 0.77: qué da cada atributo, cuánto por punto, el valor de ahora, con los puntos libres
     * y el máximo (nivel 99 con todos los puntos en ese atributo, sin objetos nuevos).
     */
    _attrDetail() {
        const rpg = this.rpg;
        const p = rpg.player;
        const m = rpg.mods;
        const c = D2CLASS[rpg.classId];
        const lvl = rpg.level;
        const free = rpg.statPoints;
        const maxPts = RPG.STAT_POINTS_PER_LEVEL * (MAX_LVL - 1);
        const spent = (k) => rpg.alloc[k] || 0;
        const at = (k, add) => ({ ...rpg.attrs, [k]: rpg.attrs[k] + add });
        const pools = (attrs, level = lvl) => d2Pools(rpg.classId, level, attrs, rpg.lifeScale ?? D2.LIFE_SCALE);
        const cur = pools(rpg.attrs);
        const extraLife = p.maxHp - cur.life; // objetos y pasivas
        const extraMana = p.maxMana - cur.mana;
        const lifeAt = (attrs, level) => Math.round(pools(attrs, level).life + extraLife);
        const manaAt = (attrs, level) => Math.round(pools(attrs, level).mana + extraMana);
        const regenAt = (attrs, level) => manaRegenRate(rpg.classId, manaAt(attrs, level), attrs.ene, m.manaRegenPct || 0).toFixed(2);
        const maxAdd = (k) => maxPts - spent(k);
        const pc = (v) => `${Math.round(v * 100)} %`;
        const strPct = (add) => pc((m.physPct || 0) + add * 0.01);
        const dexPct = (add) => pc((m.dexPct || 0) + add * 0.01);
        const ar = (add, level = lvl) => Math.round(playerAR({ ...rpg, attrs: at('dex', add) }, level));
        const def = (add, level = lvl) => Math.round(playerDefense({ ...rpg, attrs: at('dex', add) }, level));
        const lifePer = c.lifeVit * (rpg.lifeScale ?? D2.LIFE_SCALE);
        return {
            str: {
                gives: ['+1 % de daño cuerpo a cuerpo por punto', 'Necesaria para llevar armas y armaduras pesadas'],
                now: `+${strPct(0)} daño cuerpo a cuerpo`,
                free: `+${strPct(free)}`,
                max: `+${strPct(maxAdd('str'))}`
            },
            dex: {
                gives: ['+1 % de daño con arcos y jabalinas, +5 de índice de ataque y +¼ de defensa por punto', 'Sube el bloqueo con escudo'],
                now: `+${dexPct(0)} daño a distancia · ataque ${ar(0)} · defensa ${def(0)}`,
                free: `+${dexPct(free)} · ataque ${ar(free)} · defensa ${def(free)}`,
                max: `+${dexPct(maxAdd('dex'))} · ataque ${ar(maxAdd('dex'), MAX_LVL)} · defensa ${def(maxAdd('dex'), MAX_LVL)}`
            },
            vit: {
                gives: [`+${lifePer} de vida por punto (${c.lifeVit} de D2 ×${D2.LIFE_SCALE} por las hordas)`, `+${c.lifeLvl * D2.LIFE_SCALE} de vida por nivel`],
                now: `${Math.round(p.maxHp)} de vida`,
                free: `${lifeAt(at('vit', free), lvl)} de vida`,
                max: `${lifeAt(at('vit', maxAdd('vit')), MAX_LVL)} de vida`
            },
            ene: {
                gives: [
                    `+${c.manaEne} de maná por punto y +1 % de regeneración de maná por punto`,
                    `Tu clase llena la barra de maná en ${D2.MANA_REGEN_SECONDS[rpg.classId]} s (más maná = más maná por segundo)`
                ],
                now: `${Math.round(p.maxMana)} de maná · ${regenAt(rpg.attrs, lvl)}/s`,
                free: `${manaAt(at('ene', free), lvl)} de maná · ${regenAt(at('ene', free), lvl)}/s`,
                max: `${manaAt(at('ene', maxAdd('ene')), MAX_LVL)} de maná · ${regenAt(at('ene', maxAdd('ene')), MAX_LVL)}/s`
            }
        };
    }

    _skillsHtml() {
        const rpg = this.rpg;
        const cols = Object.entries(SKILL_BRANCHES)
            .map(([bid, b]) => {
                const cards = Object.entries(SKILLS)
                    .filter(([, s]) => s.branch === bid)
                    .map(([id, s]) => {
                        const lv = rpg.skillLevel(id);
                        const can = rpg.canAddSkill(id);
                        let why = '';
                        if (rpg.level < s.req) why = `Nivel ${s.req}`;
                        else if (s.needs && rpg.skillLevel(s.needs) < 1) why = `Requiere ${SKILLS[s.needs].name}`;
                        return `<div class="rpg-skill${lv ? ' has' : ''}"><div class="rpg-skill-ico">${s.icon}</div>
                            <div class="rpg-skill-main"><b>${esc(s.name)}</b> <span class="rpg-skill-lv">${lv}/${s.max}</span>
                            <div class="rpg-attr-desc">${esc(s.desc)}</div>${why && lv === 0 ? `<div class="rpg-bad">${esc(why)}</div>` : ''}</div>
                            <button type="button" class="rpg-plus" data-act="skill" data-id="${id}" ${can ? '' : 'disabled'} aria-label="Subir ${esc(s.name)}">+</button></div>`;
                    })
                    .join('');
                return `<section><h3>${b.icon} ${b.name}</h3>${cards}</section>`;
            })
            .join('');
        return `<h3 class="rpg-skill-head">${TXT.skillPoints}: <b class="${rpg.skillPoints ? 'rpg-hot' : ''}">${rpg.skillPoints}</b></h3><div class="rpg-cols three">${cols}</div>`;
    }

    _icon(it) {
        const st = hasAtlas() ? iconStyle(it) : '';
        const badge =
            (it.kind === 'gear' && it.sockets ? `<i class="rpg-sock">${it.socketed.length}/${it.sockets}</i>` : '') +
            (it.kind === 'potion' && (it.count || 1) > 1 ? `<i class="rpg-sock">${it.count}</i>` : '');
        return (st ? `<span class="d2ico" style="${st}"></span>` : `<span>${cellIcon(it)}</span>`) + badge;
    }

    _cell(loc, key, it, extra = '', style = '') {
        const sel = this.sel && this.sel.loc === loc && this.sel.key === key ? ' sel' : '';
        const tgt = this.socketFrom && it && it.kind === 'gear' && canSocket(it) ? ' target' : '';
        const bad = it && it.kind === 'gear' && (!canUseItem(this.rpg, it) || this.rpg.level < it.req) ? ' bad' : '';
        const rc = it ? itemColor(it) : '#3a3f58';
        const ph = loc === 'equip' ? `<span class="rpg-ph">${SLOT_INFO[key].icon}</span>` : '';
        if (loc === 'belt') extra += ' d2beltcell';
        return `<button type="button" class="rpg-cell${it ? ' full' : ''}${sel}${tgt}${bad}${extra}" style="--rc:${rc};${style}" data-act="cell" data-loc="${loc}" data-key="${key}" aria-label="${it ? esc(it.name) : TXT.empty}">${
            it ? this._icon(it) + (it.locked ? '<span class="rpg-lock" aria-label="con candado">🔒</span>' : '') : ph
        }</button>`;
    }

    /** Rejilla de D2: cada objeto ocupa su tamaño real; las casillas libres reciben objetos. */
    _gridHtml(loc, cols, rows, row0 = 0) {
        const rpg = this.rpg;
        const arr = rpg._arr(loc);
        const occ = rpg.occupancy(loc);
        let html = '';
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                const idx = (row0 + y) * cols + x;
                if (occ[idx] >= 0) continue;
                html += `<button type="button" class="d2slot" style="grid-column:${x + 1};grid-row:${y + 1}" data-act="slot" data-loc="${loc}" data-idx="${idx}" aria-label="${TXT.empty}"></button>`;
            }
        }
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                const idx = (row0 + y) * cols + x;
                const it = arr[idx];
                if (!it) continue;
                const { w, h } = itemSize(it);
                html += this._cell(loc, idx, it, ' d2item', `grid-column:${x + 1}/span ${w};grid-row:${y + 1}/span ${h}`);
            }
        }
        return `<div class="d2grid" style="grid-template-columns:repeat(${cols},var(--cell));grid-template-rows:repeat(${rows},var(--cell))">${html}</div>`;
    }

    _invHtml() {
        const rpg = this.rpg;
        if (this.invView === 'cube' && !rpg.cubeOwned) this.invView = 'bag';
        this.stashPage = Math.min(this.stashPage, rpg.stashTabs - 1);
        const view = this.invView;
        // tamaño de casilla para que todo quepa sin desplazarse
        const W = window.innerWidth;
        const H = window.innerHeight;
        const rowsNeeded = view === 'stash' ? 10.6 : 9.6;
        const colsNeeded = view === 'bag' ? 6.6 + 10.4 + 8 : view === 'stash' ? 10.4 + 10.4 + 7 : 3.4 + 10.4 + 8;
        const cell = Math.max(18, Math.min(42, Math.floor(Math.min((H - 150) / rowsNeeded, (W - 70) / colsNeeded))));
        const eq = loadEquipPrefs();
        const used = RPG.BAG_SIZE - rpg.bagFreeSlots();
        const views = [['bag', 'Equipo'], ['stash', `Alijo (${rpg.stashTabs})`]];
        if (rpg.cubeOwned) views.push(['cube', 'Cubo Horádrico']);
        const bar = `<div class="d2invbar">${views
            .map(([v, l]) => `<button type="button" class="rpg-tab${view === v ? ' on' : ''}" data-act="view" data-v="${v}">${l}</button>`)
            .join('')}
            <span class="d2sep"></span>
            <button type="button" class="rpg-act" data-act="cookbook">Recetario del Cubo</button>
            <button type="button" class="rpg-act" data-act="sort" title="Junta las pociones y ordena los objetos">Ordenar</button>
            <button type="button" class="rpg-act primary" data-act="best" title="Solo objetos que tu personaje puede usar">Equipar lo mejor</button>
            <button type="button" class="rpg-act${eq.auto ? ' primary' : ''}" data-act="bestauto">Auto: ${eq.auto ? 'Sí' : 'No'}</button>
            <button type="button" class="rpg-act" data-act="prio">Prioridad: ${PRIO_NAMES[eq.prio] || 'Camino'}</button></div>`;
        // cinturón con las mismas casillas que la mochila (como en D2)
        const belt = rpg.belt
            .map((b, i) => this._cell('belt', i, rpg.getAt('belt', i), ' d2item', `grid-column:${i + 1};grid-row:1`).replace('<button ', `<button data-n="${i + 1}" `))
            .join('');
        const bag = `<div class="d2box"><h3>Inventario <small>(${used}/${RPG.BAG_SIZE} · desliza para ver más)</small></h3>
            <div class="d2scroll" style="max-height:calc(${RPG.BAG_VISIBLE_ROWS} * var(--cell) + 4px)">${this._gridHtml('bag', RPG.BAG_COLS, RPG.BAG_ROWS)}</div>
            <h3 class="d2belth">Cinturón <small>(toca una poción y luego una casilla)</small></h3><div class="d2grid d2belt" style="grid-template-columns:repeat(4,var(--cell));grid-template-rows:var(--cell)">${belt}</div></div>`;
        let left = '';
        if (view === 'bag') {
            const paper = EQUIP_SLOTS.map((s) => {
                const [w, h] = PAPER[s] || [1, 1];
                return `<div class="rpg-eq rpg-eq-${s}" style="width:calc(${w} * var(--cell));height:calc(${h} * var(--cell))">${this._cell('equip', s, rpg.equip[s], ' d2item')}</div>`;
            }).join('');
            const sets = Object.entries(rpg.setCounts)
                .map(([id, n]) => `<div class="rpg-hint">Conjunto ${esc(id.replace('_', ' '))}: ${n} piezas</div>`)
                .join('');
            left = `<div class="d2box"><div class="d2paper">${paper}</div>${sets}</div>`;
        } else if (view === 'stash') {
            const pages = Array.from({ length: rpg.stashTabs }, (_, p) =>
                `<button type="button" class="rpg-tab${p === this.stashPage ? ' on' : ''}" data-act="page" data-p="${p}">${p + 1}</button>`).join('');
            left = `<div class="d2box"><h3>Alijo <small>(se conserva entre partidas)</small> ${rpg.stashTabs > 1 ? pages : ''}</h3><div class="d2stashframe">${this._gridHtml('stash', RPG.STASH_COLS, RPG.STASH_ROWS, this.stashPage * RPG.STASH_ROWS)}</div></div>`;
        } else {
            // 0.99.12: el panel original del Cubo, con la rejilla y su botón de transmutar en su sitio
            left = `<div class="d2box"><h3>Cubo Horádrico</h3><div class="d2cubepanel">${this._gridHtml('cube', RPG.CUBE_COLS, RPG.CUBE_ROWS)}<button type="button" class="d2cube-go" data-act="transmute" title="Transmutar" aria-label="Transmutar"></button></div>
                <button type="button" class="rpg-act primary d2transmute" data-act="transmute">Transmutar</button>
                <button type="button" class="rpg-act" data-act="recipes">Recetas</button></div>`;
        }
        return `${bar}<div class="rpg-inv d2inv" style="--cell:${cell}px">${left}${bag}
            <section id="rpgDetail" class="rpg-detail"></section></div>`;
    }

    _vendorStock() {
        return this.vendor && this.game.world ? this.game.world.shopStock?.(this.vendor) : null;
    }

    /** 0.99.3: la mercancía del comerciante en pestañas (como D2): primer toque, ver; segundo, comprar. */
    _vendorHtml() {
        const stock = this._vendorStock();
        if (!stock) return '';
        const tabs = Object.keys(stock).filter((k) => stock[k]);
        if (!tabs.length) return '';
        if (!tabs.includes(this.vtab)) this.vtab = tabs[0];
        const NAME = { weapons: 'Armas', armor: 'Armaduras', misc: 'Varios' };
        const rpg = this.rpg;
        const list = stock[this.vtab] || [];
        const head = tabs.map((k) => `<button type="button" class="rpg-tab${k === this.vtab ? ' on' : ''}" data-act="vtab" data-v="${k}">${NAME[k]}</button>`).join('');
        const items = list
            .map((it, i) => {
                const price = rpg.priceOf(buyPrice(it));
                return `<button type="button" class="rpg-shop-btn${i === this.vsel ? ' warn' : ''}" data-act="vbuy" data-i="${i}" ${rpg.gold >= price ? '' : 'disabled'} style="color:${itemColor(it)}">${esc(it.name)} <b>${price}💰</b></button>`;
            })
            .join('');
        let det = '';
        const sel = list[this.vsel];
        if (sel) {
            const d = describeItem(sel, { level: rpg.level, setCount: 0, attrs: rpg.attrs });
            det = `<div class="rpg-vdet"><div class="rpg-l" style="color:${itemColor(sel)}"><b>${esc(sel.name)}</b></div>${d.lines.map((l) => `<div class="rpg-l ${l.c}">${esc(l.t)}</div>`).join('')}<p class="rpg-hint">Toca otra vez para comprarlo.</p></div>`;
        }
        // 0.99.4: favores de misión de los herreros (sobre la pieza seleccionada en la mochila)
        const st = this.game.world?.story || {};
        let favor = '';
        if (this.vendor === 'charsi' && st.imbueOwed) favor = `<button type="button" class="rpg-shop-btn warn" data-act="smith" data-k="imbue">⚒ Imbuir la pieza normal seleccionada (gratis, una vez)</button>`;
        if (this.vendor === 'larzuk' && st.larzukOwed) favor = `<button type="button" class="rpg-shop-btn warn" data-act="smith" data-k="socket">🔩 Abrir huecos en la pieza seleccionada (gratis, una vez)</button>`;
        // 0.99.11: ventana de venta como D2: tu mochila junto a la tienda (toca para ver el precio; otra vez para vender)
        const mine = rpg.bag
            .map((it, i) => [it, i])
            .filter(([it]) => it && it.kind !== 'potion' && it.kind !== 'cube' && !it.locked)
            .map(([it, i]) => `<button type="button" class="rpg-shop-btn${i === this.vsell ? ' warn' : ''}" data-act="vsell" data-i="${i}" style="color:${itemColor(it)}">${esc(it.name)} <b>+${rpg.sellValue(it)}💰</b></button>`)
            .join('');
        const sellBox = `<h3>Vender</h3><div class="rpg-vlist">${mine || '<p class="rpg-hint">No llevas nada que vender.</p>'}</div><p class="rpg-hint">Toca un objeto y otra vez para venderlo; queda en la tienda hasta que vuelvas al pueblo.</p>`;
        return `<section class="rpg-vendor">${favor}<div class="rpg-tabs">${head}</div><div class="rpg-vlist">${items || '<p class="rpg-hint">No queda nada; vuelve más tarde.</p>'}</div>${det}<p class="rpg-hint">La mercancía se renueva cada vez que vuelves al pueblo.</p>${sellBox}</section>`;
    }

    /** 1.0: ventana de comercio clásica de D2: la mercancía en su rejilla (pestañas Armas/Armaduras/Varios) junto a tu
     *  inventario. Toca un objeto de la tienda para ver su precio y Comprar; toca uno tuyo para Vender. Los demás servicios
     *  (apuesta, ranuras, vender todo, cubo, alijo, reinicio) siguen en «Más servicios». */
    _tradeHtml() {
        const rpg = this.rpg;
        const w = this.game.world;
        const stock = this._vendorStock();
        const NAME = { weapons: 'Armas', armor: 'Armaduras', misc: 'Varios' };
        const tabs = Object.keys(NAME).filter((k) => stock[k] || (k === 'misc' && VENDOR[this.vendor] !== 'smith'));
        if (!tabs.includes(this.vtab)) this.vtab = tabs[0] || 'misc';
        const W = window.innerWidth;
        const H = window.innerHeight;
        const cell = Math.max(18, Math.min(40, Math.floor(Math.min((H - 170) / 10.6, (W - 80) / 27))));
        const head = tabs.map((k) => `<button type="button" class="rpg-tab${k === this.vtab ? ' on' : ''}" data-act="vtab" data-v="${k}">${NAME[k]}</button>`).join('');
        // la mercancía colocada por tamaño en una rejilla de 10 columnas, como el baúl del comerciante
        const COLS = 10;
        const occ = [];
        const free = (x, y, ww, hh) => {
            if (x + ww > COLS) return false;
            for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) if (occ[(y + j) * COLS + x + i]) return false;
            return true;
        };
        let cells = '';
        let rows = 10;
        const place = (ww, hh) => {
            for (let y = 0; y < 60; y++)
                for (let x = 0; x < COLS; x++)
                    if (free(x, y, ww, hh)) {
                        for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) occ[(y + j) * COLS + x + i] = 1;
                        rows = Math.max(rows, y + hh);
                        return [x, y];
                    }
            return [0, 0];
        };
        const btn = (act, data, it, ww, hh, price, on) => {
            const [x, y] = place(ww, hh);
            const ok = rpg.gold >= price;
            return `<button type="button" class="rpg-cell full d2item${on ? ' sel' : ''}${ok ? '' : ' bad'}" style="--rc:${itemColor(it)};grid-column:${x + 1}/span ${ww};grid-row:${y + 1}/span ${hh}" data-act="${act}" ${data} aria-label="${esc(it.name)} ${price}">${this._icon(it)}</button>`;
        };
        // Varios: pociones, pergaminos de portal y llaves (como la pestaña de Akara, Lysander, Ormus…)
        if (this.vtab === 'misc' && VENDOR[this.vendor] !== 'smith') {
            for (const d of Object.values(POTIONS)) cells += btn('vpot', `data-pid="${d.id}"`, { kind: 'potion', pid: d.id, name: d.name }, 1, 1, rpg.priceOf(d.price), this.vpot === d.id);
        }
        const list = stock[this.vtab] || [];
        list.forEach((it, i) => {
            const { w: ww, h: hh } = itemSize(it);
            cells += btn('vbuy', `data-i="${i}"`, it, ww, hh, rpg.priceOf(buyPrice(it)), i === this.vsel);
        });
        const grid = `<div class="d2grid d2vendor" style="grid-template-columns:repeat(${COLS},var(--cell));grid-template-rows:repeat(${rows},var(--cell))">${cells}</div>`;
        const sup =
            VENDOR[this.vendor] !== 'smith' && w?.buySupply
                ? [['tp', '📜 Pergamino de portal', `${w.supply('tp')}/${TOME_MAX}`], ['key', '🗝 Llave', `${w.supply('key')}`]]
                      .map(([k, n, c]) => `<button type="button" class="rpg-shop-btn" data-act="supply" data-k="${k}" ${rpg.gold >= rpg.priceOf(SUPPLY[k].price) ? '' : 'disabled'}>${n} (${c}) <b>${rpg.priceOf(SUPPLY[k].price)}💰</b></button>`)
                      .join('')
                : '';
        const repair = VENDOR[this.vendor] === 'smith' ? `<button type="button" class="rpg-shop-btn" data-act="repair" ${rpg.repairCost() && rpg.gold >= rpg.repairCost() ? '' : 'disabled'}>🔨 Reparar todo <b>${rpg.repairCost()}💰</b></button>` : '';
        const st = w?.story || {};
        let favor = '';
        if (this.vendor === 'charsi' && st.imbueOwed) favor = `<button type="button" class="rpg-shop-btn warn" data-act="smith" data-k="imbue">⚒ Imbuir la pieza normal seleccionada (gratis, una vez)</button>`;
        if (this.vendor === 'larzuk' && st.larzukOwed) favor = `<button type="button" class="rpg-shop-btn warn" data-act="smith" data-k="socket">🔩 Abrir huecos en la pieza seleccionada (gratis, una vez)</button>`;
        const used = RPG.BAG_SIZE - rpg.bagFreeSlots();
        return `<div class="d2invbar"><div class="rpg-tabs">${head}</div><span class="d2sep"></span>
            <button type="button" class="rpg-act" data-act="moresvc">Más servicios</button></div>
            <div class="rpg-inv d2inv d2trade" style="--cell:${cell}px">
            <div class="d2box"><h3>${esc(this.game.talk?.data?.[this.vendor]?.name || 'Comerciante')}</h3><div class="d2scroll" style="max-height:calc(8 * var(--cell) + 4px)">${grid}</div><div class="d2tradesvc">${repair}${sup}${favor}</div></div>
            <div class="d2box"><h3>Inventario <small>(${used}/${RPG.BAG_SIZE})</small></h3><div class="d2scroll" style="max-height:calc(${RPG.BAG_VISIBLE_ROWS} * var(--cell) + 4px)">${this._gridHtml('bag', RPG.BAG_COLS, RPG.BAG_ROWS)}</div></div>
            <section id="rpgDetail" class="rpg-detail"></section></div>`;
    }

    /** 1.0: detalle de lo elegido en la tienda (precio y Comprar), en el recuadro de Detalle. */
    _vendorDetHtml() {
        const rpg = this.rpg;
        const list = this._vendorStock()?.[this.vtab] || [];
        let det = '<p class="rpg-hint">Toca un objeto del comerciante para ver su precio. Toca uno tuyo para venderlo.</p>';
        const sel = list[this.vsel];
        const pot = this.vpot && POTIONS[this.vpot];
        if (sel) {
            const d = describeItem(sel, { level: rpg.level, setCount: 0, attrs: rpg.attrs });
            const price = rpg.priceOf(buyPrice(sel));
            det = `<div class="rpg-l" style="color:${itemColor(sel)}"><b>${esc(sel.name)}</b></div>${d.lines.map((l) => `<div class="rpg-l ${l.c}">${esc(l.t)}</div>`).join('')}
                <button type="button" class="rpg-act primary" data-act="vbuy" data-i="${this.vsel}" ${rpg.gold >= price ? '' : 'disabled'}>Comprar: ${price}💰</button>`;
        } else if (pot) {
            det = `<div class="rpg-l"><b>${esc(pot.name)}</b></div><button type="button" class="rpg-act primary" data-act="buy" data-pid="${pot.id}" ${rpg.gold >= rpg.priceOf(pot.price) ? '' : 'disabled'}>Comprar: ${rpg.priceOf(pot.price)}💰</button>`;
        }
        return `<h3>Detalle</h3>${det}`;
    }

    _shopHtml() {
        const rpg = this.rpg;
        const ilvl = this.game.rpgIlvl();
        const vend = this.moreServices ? '' : this._vendorHtml();
        const gamble = !this.game.world || !this.vendor || GAMBLE.has(this.vendor); // como D2: en la Historia apuestan solo los suyos
        const potions = Object.values(POTIONS)
            .map(
                (d) =>
                    `<button type="button" class="rpg-shop-btn" data-act="buy" data-pid="${d.id}" ${rpg.gold >= rpg.priceOf(d.price) ? '' : 'disabled'}>${d.icon} ${esc(d.name)} <b>${rpg.priceOf(d.price)}💰</b></button>`
            )
            .join('');
        const slots = ['weapon', 'armor', 'helm', 'shield', 'gloves', 'boots', 'belt', 'amulet', 'ring']
            .map((s) => {
                const price = rpg.priceOf(gamblePrice(s, ilvl));
                return `<button type="button" class="rpg-shop-btn" data-act="gamble" data-slot="${s}" ${rpg.gold >= price ? '' : 'disabled'}>${SLOT_INFO[s].icon} ${SLOT_INFO[s].name} <b>${price}💰</b></button>`;
            })
            .join('');
        const sel = this.sel && this.sel.loc !== 'equip' ? rpg.getAt(this.sel.loc, this.sel.key) : null;
        // 0.99.6: Historia: pergaminos de portal (al tomo) y llaves, como en D2
        const w = this.game.world;
        const sup = w?.buySupply
            ? [['tp', '📜 Pergamino de portal', `${w.supply('tp')}/${TOME_MAX}`], ['key', '🗝 Llave', `${w.supply('key')}`]]
                  .map(([k, n, c]) => `<button type="button" class="rpg-shop-btn" data-act="supply" data-k="${k}" ${rpg.gold >= rpg.priceOf(SUPPLY[k].price) ? '' : 'disabled'}>${n} (${c}) <b>${rpg.priceOf(SUPPLY[k].price)}💰</b></button>`)
                  .join('')
            : '';
        const back = this.moreServices ? `<button type="button" class="rpg-act primary" data-act="moresvc">« Volver al comercio</button>` : '';
        return `${back}${vend}<div class="rpg-cols three"><section><h3>Pociones</h3>${potions}${sup}</section>
            ${gamble ? `<section><h3>Apuesta (mágico o mejor)</h3>${slots}<p class="rpg-hint">Nivel de objeto: ${ilvl}</p></section>` : ''}
            <section><h3>Herrero</h3>
            ${this.game.world && VENDOR[this.vendor] === 'smith' ? `<button type="button" class="rpg-shop-btn" data-act="repair" ${rpg.repairCost() && rpg.gold >= rpg.repairCost() ? '' : 'disabled'}>🔨 Reparar todo <b>${rpg.repairCost()}💰</b></button>` : ''}
            <button type="button" class="rpg-shop-btn" data-act="addsocket" ${rpg.gold >= RPG.ADD_SOCKET_COST ? '' : 'disabled'}>🔩 Añadir ranura al objeto seleccionado <b>${RPG.ADD_SOCKET_COST}💰</b></button>
            <p class="rpg-hint">${sel ? `Seleccionado: ${esc(sel.name)}` : 'Selecciona un objeto Normal en el Inventario.'}</p>
            <h3>Vender</h3>
            <button type="button" class="rpg-shop-btn${this.confirmAct === 'sellall' ? ' warn' : ''}" data-act="sellall">💰 ${this.confirmAct === 'sellall' ? '¿Seguro? Toca otra vez' : 'Vender todo lo del inventario'}</button>
            <button type="button" class="rpg-shop-btn${this.confirmAct === 'sellkeep' ? ' warn' : ''}" data-act="sellkeep">💎 ${this.confirmAct === 'sellkeep' ? '¿Seguro? Toca otra vez' : 'Vender todo excepto únicos, conjuntos, hechizos, joyas y runas'}</button>
            <p class="rpg-hint">Las pociones y lo que tiene 🔒 candado nunca se venden (pon el candado desde el detalle del objeto).</p>
            <h3>Cargas</h3>
            <button type="button" class="rpg-shop-btn" data-act="recharge" ${rpg.rechargePrice() && rpg.gold >= rpg.rechargePrice() ? '' : 'disabled'}>🔋 Recargar las cargas de habilidad del equipo <b>${rpg.rechargePrice()}💰</b></button>
            <h3>Espacio</h3>
            <button type="button" class="rpg-shop-btn" data-act="buycube" ${!rpg.cubeOwned && rpg.gold >= RPG.CUBE_PRICE ? '' : 'disabled'}>🧊 ${rpg.cubeOwned ? 'Cubo Horádrico (ya lo tienes)' : 'Cubo Horádrico (3×4 casillas)'} <b>${RPG.CUBE_PRICE}💰</b></button>
            <button type="button" class="rpg-shop-btn" data-act="buytab" ${rpg.stashTabs < RPG.STASH_TABS_MAX && rpg.gold >= RPG.STASH_TAB_PRICE ? '' : 'disabled'}>📦 Cofre de alijo extra (${rpg.stashTabs}/${RPG.STASH_TABS_MAX}) <b>${RPG.STASH_TAB_PRICE}💰</b></button>
            <h3>Maestro de almas</h3>
            <button type="button" class="rpg-shop-btn" data-act="respec" ${rpg.gold >= rpg.respecCost() ? '' : 'disabled'}>🔄 Reiniciar atributos y habilidades <b>${rpg.respecCost()}💰</b></button></section></div>`;
    }

    /** Recetario del Cubo: todas las recetas de D2, cuáles puedes hacer y botón Combinar. */
    _recipesHtml() {
        const rpg = this.rpg;
        const prefer = this.sel ? rpg.getAt(this.sel.loc, this.sel.key) : null;
        const groups = new Map();
        const w = this.game.world;
        let can = 0;
        RECIPES.forEach((rec) => {
            const pick = rpg.recipeIngredients(rec.i, prefer);
            if (pick) can++;
            if (this.recipesOnlyCan && !pick) return;
            const cat = recipeCategory(rec);
            if (!groups.has(cat)) groups.set(cat, []);
            const main = pick?.find((p) => p.it.kind === 'gear');
            const scroll = w?.supply && rec.out.includes('uns') ? ' (+ pergamino de portal)' : '';
            groups.get(cat).push(
                `<div class="d2rec${pick ? ' ok' : ''}"><span>${esc(recipeText(rec) + scroll)}${main ? `<br/><small>Usará: ${esc(main.it.name)}</small>` : ''}</span>${
                    pick ? `<button type="button" class="rpg-act primary" data-act="craft" data-i="${rec.i}">Combinar</button>` : '<i>Faltan ingredientes</i>'
                }</div>`
            );
        });
        // 0.99.7: Historia: recetas de misión de D2 (bastón horádrico y Voluntad de Khalim), en cuanto tienes las piezas
        let quest = '';
        if (w?.cubeQuest)
            for (const r of CUBE_QUESTS) {
                const s = w.cubeQuestState(r);
                if (!s) continue;
                const ok = s.ok;
                if (this.recipesOnlyCan && !ok) continue;
                if (ok) can++;
                quest += `<div class="d2rec${ok ? ' ok' : ''}"><span>${esc(r.ins)} → ${esc(r.name)}</span>${
                    ok ? `<button type="button" class="rpg-act primary" data-act="qcraft" data-k="${r.id}">Combinar</button>` : `<i>${esc(s.msg)}</i>`
                }</div>`;
            }
        if (quest) groups.set('Misiones', [quest]);
        const list = [...groups].sort(([a], [b]) => (b === 'Misiones') - (a === 'Misiones')).map(([cat, rows]) => `<div class="rpg-l set">${esc(cat)}</div>${rows.join('')}`).join('');
        return `<h3>Recetario del Cubo Horádrico</h3>
            <p class="rpg-hint">Puedes hacer ${can} de ${RECIPES.length} recetas. «Combinar» toma los ingredientes de la mochila, el cubo y el alijo (las armas y armaduras solo de la mochila o el cubo; si tienes un objeto seleccionado, usa ese).</p>
            <button type="button" class="rpg-act" data-act="recipefilter">${this.recipesOnlyCan ? 'Ver todas' : 'Ver solo las que puedo hacer'}</button>
            ${list || '<p class="rpg-hint">Ninguna por ahora.</p>'}`;
    }

    _renderDetail() {
        const box = this.root?.querySelector('#rpgDetail');
        if (!box || !this.rpg) return;
        this._renderItemDetail(box);
        // en el cubo: el recetario va debajo (con el objeto seleccionado arriba, si hay)
        if (this.showRecipes && this.invView === 'cube' && this.rpg.cubeOwned) {
            box.innerHTML = (this.sel ? box.innerHTML + '<hr/>' : '') + this._recipesHtml();
        }
    }

    _renderItemDetail(box) {
        const rpg = this.rpg;
        const ref = this.hover || this.sel;
        const it = ref ? rpg.getAt(ref.loc, ref.key) : null;
        if (!it && this.tab === 'shop' && this.vendor && !this.moreServices) {
            box.innerHTML = this._vendorDetHtml();
            return;
        }
        if (!it) {
            box.innerHTML = `<h3>Detalle</h3><p class="rpg-hint">Pasa el cursor o toca un objeto.<br/>Doble clic: equipar / usar.<br/>Las runas se engastan en objetos Normales con ranuras: ¡prueba combinaciones de runas para crear palabras rúnicas!</p>`;
            return;
        }
        const d = describeItem(it, {
            level: rpg.level,
            setCount: it.set ? rpg.setCounts[it.set] || 0 : 0,
            attrs: rpg.attrs
        });
        let lines = d.lines.map((l) => `<div class="rpg-l ${l.c}">${esc(l.t)}</div>`).join('');
        let buttons = '';
        const s = this.sel;
        if (s && (!this.hover || (this.hover.loc === s.loc && this.hover.key === s.key))) {
            const b = (act, label, cls = '') => `<button type="button" class="rpg-act ${cls}" data-act="${act}">${label}</button>`;
            if (this.socketFrom) buttons += b('socket-cancel', TXT.cancel);
            else if (s.loc === 'equip') buttons += b('unequip', TXT.unequip);
            else if (s.loc === 'belt') buttons += b('beltdrink', 'Beber', 'primary') + b('beltout', 'A la mochila');
            else {
                if (s.loc === 'bag') {
                    if (it.kind === 'gear' && rpg.canEquip(it).ok) buttons += b('equip', TXT.equip, 'primary');
                    if (it.kind === 'potion') buttons += b('drink', 'Beber', 'primary') + b('tobelt', 'Al cinturón');
                    if (it.kind === 'rune' || it.kind === 'gem' || it.slot === 'jewel') buttons += b('socket', 'Engastar', 'primary');
                    buttons += b('stash', TXT.toStash);
                    if (rpg.cubeOwned) buttons += b('tocube', 'Al cubo');
                } else buttons += b('unstash', TXT.toBag, 'primary');
                if (it.kind !== 'potion') buttons += b('lock', it.locked ? '🔓 Quitar candado' : '🔒 Candado');
                if (s.loc !== 'belt' && !it.locked) buttons += b('sell', `${TXT.sell} (+${rpg.sellValue(it)}💰)`);
                if (s.loc === 'bag') buttons += b('drop', TXT.drop);
            }
        }
        if (ref.loc === 'equip' && it.kind === 'gear' && rpg.level < it.req) lines += `<div class="rpg-l bad">Guardado: se activa al nivel ${it.req}</div>`;
        if (it.kind === 'gear' && !canUseItem(rpg, it)) lines += `<div class="rpg-l bad">No es para tu personaje / camino</div>`;
        if (it.kind === 'potion' && s?.loc === 'bag') lines += `<div class="rpg-l hint">Toca una casilla del cinturón para ponerla ahí.</div>`;
        if (s && s.loc !== 'equip' && s.loc !== 'belt' && !this.socketFrom) lines += `<div class="rpg-l hint">Toca una casilla vacía para moverlo ahí.</div>`;
        box.innerHTML = `<h3 style="color:${d.color}">${esc(d.title)}</h3><div class="rpg-sub">${esc(d.sub)}</div>${lines}<div class="rpg-actions">${buttons}</div>`;
    }
}
