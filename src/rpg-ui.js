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

import { hitChance, playerAR, playerBlock, playerDefense, playerRes } from './d2rules.js';
import { D2 } from './d2data.js';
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
import { loadClassPref, saveClassPref } from './rpg.js';

const esc = (v) =>
    String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function cellIcon(it) {
    if (it.kind === 'potion') return POTIONS[it.pid].icon;
    if (it.kind === 'rune') return '🔶';
    return SLOT_INFO[it.slot]?.icon || '❔';
}

export class RpgUI {
    constructor(game) {
        this.game = game;
        this.rpg = null;
        this.tab = 'inv';
        this.sel = null; // {loc,key}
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

    open(tab) {
        if (!this.rpg || !this.root) return;
        this.tab = tab || this.tab;
        this.open_ = true;
        this.root.style.display = 'flex';
        this.render();
    }

    close() {
        this.open_ = false;
        this.socketFrom = null;
        if (this.root) this.root.style.display = 'none';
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
                return this.setTab(el.dataset.tab);
            case 'stat':
                rpg.addStat(el.dataset.key, Number(el.dataset.n || 1));
                return this._afterChange();
            case 'skill':
                rpg.addSkill(el.dataset.id);
                return this._afterChange();
            case 'cell':
                return this._clickCell({ loc, key: this._key(el) });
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
                const r = rpg.moveToStash(this.sel.key);
                if (r.ok) this.sel = null;
                return this._afterChange(r.ok ? '' : r.reason);
            }
            case 'unstash': {
                const r = rpg.moveFromStash(this.sel.key);
                if (r.ok) this.sel = null;
                return this._afterChange(r.ok ? '' : r.reason);
            }
            case 'drop': {
                const it = rpg.take(this.sel.loc, this.sel.key);
                if (it) this.game.dropLoot(it);
                this.sel = null;
                return this._afterChange('');
            }
            case 'sell': {
                const r = rpg.sell(this.sel.loc, this.sel.key);
                if (r.ok) this.sel = null;
                return this._afterChange(r.ok ? `+${r.gold} oro` : r.reason);
            }
            case 'drink':
                rpg.useBagPotion(this.sel.key);
                this.sel = null;
                return this._afterChange('');
            case 'socket':
                this.socketFrom = { ...this.sel };
                return this._afterChange('Elige el objeto donde engastar la runa');
            case 'socket-cancel':
                this.socketFrom = null;
                return this._afterChange('');
            case 'buy': {
                const r = rpg.buyPotion(el.dataset.pid);
                return this._afterChange(r.ok ? 'Comprado' : r.reason);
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
        else if (ref.loc === 'stash') r = this.rpg.moveFromStash(ref.key);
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
        else if (this.tab === 'shop') body = this._shopHtml();
        else body = this._invHtml();
        const cls = CLASSES[rpg.classId];
        this.root.innerHTML = `<div class="rpg-window">
            <div class="rpg-head"><div class="rpg-title">${cls.icon} ${esc(cls.name)} · ${TXT.level} ${rpg.level} · 💰 ${rpg.gold}</div>
            <div class="rpg-tabs" role="tablist">${tabs}</div>
            <button type="button" class="rpg-close" data-act="close" aria-label="${TXT.close}">✕</button></div>
            <div class="rpg-body">${body}</div>
            <div class="rpg-msg" aria-live="polite">${esc(this.msg)}</div></div>`;
        this._renderDetail();
    }

    _statsHtml() {
        const rpg = this.rpg;
        const p = rpg.player;
        const m = rpg.mods;
        const pct = (v) => `${Math.round((v || 0) * 100)}%`;
        const rows = ATTR_KEYS.map((k) => {
            const a = ATTRS[k];
            const base = CLASSES[rpg.classId].base[k];
            return `<div class="rpg-attr"><span class="rpg-attr-name">${a.icon} ${a.name}</span>
                <span class="rpg-attr-val">${rpg.attrs[k]}</span>
                <span class="rpg-attr-sub">base ${base}${rpg.alloc[k] ? ` +${rpg.alloc[k]}` : ''}</span>
                <button type="button" class="rpg-plus" data-act="stat" data-key="${k}" data-n="1" ${rpg.statPoints > 0 ? '' : 'disabled'} aria-label="+1 ${a.name}">+</button>
                <button type="button" class="rpg-plus" data-act="stat" data-key="${k}" data-n="5" ${rpg.statPoints > 0 ? '' : 'disabled'} aria-label="+5 ${a.name}">+5</button>
                <div class="rpg-attr-desc">${esc(a.desc)}</div></div>`;
        }).join('');
        const lvl = p.level;
        const g = rpg.game;
        const t = g?.gameTime || 0;
        const ml = Math.min(14, 1 + Math.floor(t / 65));
        const ar = playerAR(rpg, lvl);
        const def = playerDefense(rpg, lvl);
        const hitPct = hitChance(ar, 6 + ml * 6, lvl, ml);
        const beHit = hitChance(15 + ml * 12, def, ml, lvl);
        const regen = (p.maxMana / D2.MANA_REGEN_FULL_SECONDS) * (1 + (m.manaRegenPct || 0));
        const res = (el) => `${Math.round(playerRes(rpg, el) * 100)}%`;
        const lines = [
            ['Daño cuerpo a cuerpo (Fuerza)', `+${pct(m.physPct)}`],
            ['Daño con arco/jabalina (Destreza)', `+${pct(m.dexPct)}`],
            ['Índice de ataque', `${Math.round(ar)}`],
            ['Prob. de acertar (monstruos de ahora)', pct(hitPct)],
            ['Defensa', `${Math.round(def)}`],
            ['Prob. de que te acierten', pct(beHit)],
            ['Bloqueo', pct(playerBlock(rpg, lvl))],
            ['Maná', `${Math.round(p.maxMana)} · ${regen.toFixed(2)}/s`],
            ['Resistencias', `Fuego ${res('fire')} · Frío ${res('cold')} · Rayo ${res('ltng')} · Veneno ${res('pois')}`],
            ...(m.manaShield ? [['Escudo de energía', `${pct(m.manaShield)} del daño al maná`]] : []),
            ['Daño', `+${pct(m.damagePct)}`],
            ['Crítico', `${pct(p.getCritChance())} (x${(2 + (m.critDamage || 0)).toFixed(2)})`],
            ['Enfriamiento', `-${pct(m.cooldownPct)}`],
            ['Área', `+${pct(m.areaPct)}`],
            ['Velocidad', `+${pct(m.speedPct)}`],
            ['Vida máxima', `${Math.round(p.maxHp)}`],
            ['Regeneración', `${((m.regen || 0)).toFixed(2)}/s`],
            ['Armadura', `${Math.round(m.armor || 0)} (${pct(rpg.armorReduction)} menos daño)`],
            ['Esquiva', pct(p.getDodgeChance())],
            ['Reducción total', pct(p.getDamageReduction())],
            ['Robo de vida', `${((m.lifesteal || 0) * 100).toFixed(1)}%`],
            ['Hallazgo mágico', pct(m.magicFind)],
            ['Oro extra', pct(m.goldFind)]
        ]
            .map(([a, b]) => `<div class="rpg-stat-line"><span>${a}</span><b>${esc(b)}</b></div>`)
            .join('');
        return `<div class="rpg-cols two"><section><h3>${TXT.statPoints}: <b class="${rpg.statPoints ? 'rpg-hot' : ''}">${rpg.statPoints}</b></h3>${rows}
            <p class="rpg-hint">Cada nivel: ${RPG.STAT_POINTS_PER_LEVEL} puntos de atributo y ${RPG.SKILL_POINTS_PER_LEVEL} de habilidad.</p></section>
            <section><h3>Estadísticas</h3>${lines}</section></div>`;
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

    _cell(loc, key, it, extra = '') {
        const sel = this.sel && this.sel.loc === loc && this.sel.key === key ? ' sel' : '';
        const tgt = this.socketFrom && it && it.kind === 'gear' && canSocket(it) ? ' target' : '';
        const rc = it ? itemColor(it) : '#3a3f58';
        const ph = loc === 'equip' ? `<span class="rpg-ph">${SLOT_INFO[key].icon}</span>` : '';
        return `<button type="button" class="rpg-cell${it ? ' full' : ''}${sel}${tgt}${extra}" style="--rc:${rc}" data-act="cell" data-loc="${loc}" data-key="${key}" aria-label="${it ? esc(it.name) : TXT.empty}">${
            it ? `<span>${cellIcon(it)}</span>${it.kind === 'gear' && it.sockets ? `<i class="rpg-sock">${it.socketed.length}/${it.sockets}</i>` : ''}${it.kind === 'potion' && (it.count || 1) > 1 ? `<i class="rpg-sock">${it.count}</i>` : ''}` : ph
        }</button>`;
    }

    _invHtml() {
        const rpg = this.rpg;
        const paper = EQUIP_SLOTS.map(
            (s) => `<div class="rpg-eq rpg-eq-${s}">${this._cell('equip', s, rpg.equip[s])}</div>`
        ).join('');
        const bag = rpg.bag.map((it, i) => this._cell('bag', i, it)).join('');
        const stash = rpg.stash.map((it, i) => this._cell('stash', i, it)).join('');
        const sets = Object.entries(rpg.setCounts)
            .map(([id, n]) => `<div class="rpg-hint">Set ${esc(id.replace('_', ' '))}: ${n} piezas</div>`)
            .join('');
        return `<div class="rpg-inv"><section><h3>Equipo</h3><div class="rpg-paper">${paper}</div>${sets}</section>
            <section><h3>Mochila <small>(${RPG.BAG_SIZE - rpg.bagFreeSlots()}/${RPG.BAG_SIZE})</small></h3><div class="rpg-grid bag">${bag}</div>
            <h3>Alijo <small>(se conserva entre partidas)</small></h3><div class="rpg-grid stash">${stash}</div></section>
            <section id="rpgDetail" class="rpg-detail"></section></div>`;
    }

    _shopHtml() {
        const rpg = this.rpg;
        const ilvl = this.game.rpgIlvl();
        const potions = Object.values(POTIONS)
            .map(
                (d) =>
                    `<button type="button" class="rpg-shop-btn" data-act="buy" data-pid="${d.id}" ${rpg.gold >= d.price ? '' : 'disabled'}>${d.icon} ${esc(d.name)} <b>${d.price}💰</b></button>`
            )
            .join('');
        const slots = ['weapon', 'armor', 'helm', 'shield', 'gloves', 'boots', 'belt', 'amulet', 'ring']
            .map((s) => {
                const price = gamblePrice(s, ilvl);
                return `<button type="button" class="rpg-shop-btn" data-act="gamble" data-slot="${s}" ${rpg.gold >= price ? '' : 'disabled'}>${SLOT_INFO[s].icon} ${SLOT_INFO[s].name} <b>${price}💰</b></button>`;
            })
            .join('');
        const sel = this.sel && this.sel.loc !== 'equip' ? rpg.getAt(this.sel.loc, this.sel.key) : null;
        return `<div class="rpg-cols three"><section><h3>Pociones</h3>${potions}</section>
            <section><h3>Apuesta (mágico o mejor)</h3>${slots}<p class="rpg-hint">Nivel de objeto: ${ilvl}</p></section>
            <section><h3>Herrero</h3>
            <button type="button" class="rpg-shop-btn" data-act="addsocket" ${rpg.gold >= RPG.ADD_SOCKET_COST ? '' : 'disabled'}>🔩 Añadir ranura al objeto seleccionado <b>${RPG.ADD_SOCKET_COST}💰</b></button>
            <p class="rpg-hint">${sel ? `Seleccionado: ${esc(sel.name)}` : 'Selecciona un objeto Normal en el Inventario.'}</p>
            <h3>Maestro de almas</h3>
            <button type="button" class="rpg-shop-btn" data-act="respec" ${rpg.gold >= rpg.respecCost() ? '' : 'disabled'}>🔄 Reiniciar atributos y habilidades <b>${rpg.respecCost()}💰</b></button></section></div>`;
    }

    _renderDetail() {
        const box = this.root?.querySelector('#rpgDetail');
        if (!box || !this.rpg) return;
        const rpg = this.rpg;
        const ref = this.hover || this.sel;
        const it = ref ? rpg.getAt(ref.loc, ref.key) : null;
        if (!it) {
            box.innerHTML = `<h3>Detalle</h3><p class="rpg-hint">Pasa el cursor o toca un objeto.<br/>Doble clic: equipar / usar.<br/>Las runas se engastan en objetos Normales con ranuras: ¡prueba combinaciones de runas para crear palabras rúnicas!</p>`;
            return;
        }
        const d = describeItem(it, {
            level: rpg.level,
            setCount: it.set ? rpg.setCounts[it.set] || 0 : 0
        });
        const lines = d.lines.map((l) => `<div class="rpg-l ${l.c}">${esc(l.t)}</div>`).join('');
        let buttons = '';
        const s = this.sel;
        if (s && (!this.hover || (this.hover.loc === s.loc && this.hover.key === s.key))) {
            const b = (act, label, cls = '') => `<button type="button" class="rpg-act ${cls}" data-act="${act}">${label}</button>`;
            if (this.socketFrom) buttons += b('socket-cancel', TXT.cancel);
            else if (s.loc === 'equip') buttons += b('unequip', TXT.unequip);
            else {
                if (s.loc === 'bag') {
                    if (it.kind === 'gear' && rpg.canEquip(it).ok) buttons += b('equip', TXT.equip, 'primary');
                    if (it.kind === 'potion') buttons += b('drink', 'Beber', 'primary');
                    if (it.kind === 'rune') buttons += b('socket', TXT.socketRune, 'primary');
                    buttons += b('stash', TXT.toStash);
                } else buttons += b('unstash', TXT.toBag, 'primary');
                buttons += b('sell', `${TXT.sell} (+${sellPrice(it)}💰)`);
                if (s.loc === 'bag') buttons += b('drop', TXT.drop);
            }
        }
        box.innerHTML = `<h3 style="color:${d.color}">${esc(d.title)}</h3><div class="rpg-sub">${esc(d.sub)}</div>${lines}<div class="rpg-actions">${buttons}</div>`;
    }
}
