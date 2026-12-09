/* global Audio */
/**
 * 0.85: hablar con los PNJ del campamento como en D2. Al acercarse sale «Hablar con …»; el menú del PNJ ofrece
 * Hablar (la presentación la primera vez, luego sus chismes), los temas de las misiones, Comerciar y Cancelar.
 * El texto (string.tbl en español) sube despacio mientras suena la voz original (d2speech).
 * Lo que ya has oído se guarda en el personaje (como el progreso de misiones de D2).
 */
import { d2Label } from './d2menu.js';
import { safeTap } from './d2confirm.js';
import { currentCharId, getChar, updateChar } from './d2chars.js';
import { QUESTS } from './d2story.js';

const DIALOG = './assets/d2/dialog/act1.json';
const SPEECH = './assets/d2/speech/act1/';
const NEAR = 150; // distancia para hablar (unidades de mundo)
const CLS = { sorceress: 'sor', amazon: 'ama', barbarian: 'bar', necromancer: 'nec', paladin: 'pal' };
/** Quién comercia (todos venden en la tienda del survivor por ahora). */
const TRADE = { akara: 'Comerciar', charsi: 'Comerciar o reparar', gheed: 'Comerciar o apostar' };

export class NpcTalk {
    constructor(game) {
        this.game = game;
        this.data = null;
        this.near = null;
        this.audio = null;
        fetch(DIALOG)
            .then((r) => r.json())
            .then((d) => (this.data = d.npcs))
            .catch(() => {});
        const host = document.getElementById('gameContainer') || document.body;
        this.prompt = document.createElement('button');
        this.prompt.type = 'button';
        this.prompt.className = 'd2talk-prompt';
        safeTap(this.prompt, () => this.near && this.openMenu(this.near));
        this.menu = document.createElement('div');
        this.menu.className = 'd2talk-menu';
        this.panel = document.createElement('div');
        this.panel.className = 'd2talk-panel';
        this.panel.innerHTML = '<div class="d2talk-who"></div><div class="d2talk-view"><div class="d2talk-text"></div></div>';
        safeTap(this.panel, () => this.closeSpeech());
        for (const el of [this.prompt, this.menu, this.panel]) {
            el.style.display = 'none';
            el.addEventListener('pointerdown', (e) => e.stopPropagation());
            host.appendChild(el);
        }
    }

    /** Estado guardado del personaje: quién se ha presentado y qué chisme toca. */
    get state() {
        const c = getChar(currentCharId());
        return c?.story || { met: {}, gossip: {} };
    }
    _save(st) {
        const id = currentCharId();
        if (id) updateChar(id, { story: st });
    }

    isOpen() {
        return this.menu.style.display !== 'none' || this.panel.style.display !== 'none';
    }

    /** Cada fotograma: ¿hay un PNJ con nombre cerca? */
    update() {
        const g = this.game;
        const st = g.story;
        if (!st?.ready || !g.player || !this.data) return this._prompt(null);
        let best = null;
        let bd = NEAR;
        for (const n of st.npcs) {
            if (!n.name || n.def.guard || !this.data[n.def.id]) continue;
            const d = Math.hypot(n.x - g.player.x, n.y - g.player.y);
            if (d < bd) [best, bd] = [n, d];
        }
        this._prompt(this.isOpen() ? null : best);
    }

    _prompt(n) {
        const shown = this.prompt.style.display !== 'none';
        if (n === this.near && shown === !!n) return;
        this.near = n;
        if (!n) {
            this.prompt.style.display = 'none';
            return;
        }
        this.prompt.textContent = '';
        this.prompt.appendChild(d2Label('Hablar con ' + n.name, 26));
        this.prompt.style.display = '';
    }

    openMenu(n) {
        const d = this.data?.[n.def.id];
        if (!d) return;
        this.game.talking = true;
        n.anim?.face(this.game.player.x - n.x, this.game.player.y - n.y);
        this._greet(d);
        const opts = [['Hablar', () => this.talk(n.def.id)]];
        // 0.85: temas de las misiones (el texto depende de cómo vaya cada una)
        for (const q of Object.keys(QUESTS)) {
            const e = this._questLine(n.def.id, q);
            if (e) opts.push([QUESTS[q].name, () => this._questTalk(n.def.id, q)]);
        }
        if (TRADE[n.def.id]) opts.push([TRADE[n.def.id], () => (this.close(), this.game.rpgUI?.open('shop'))]);
        opts.push(['Cancelar', () => this.close()]);
        this.menu.textContent = '';
        const t = document.createElement('div');
        t.className = 'd2talk-title';
        t.appendChild(d2Label(d.name, 30));
        this.menu.appendChild(t);
        for (const [label, fn] of opts) {
            const b = document.createElement('button');
            b.type = 'button';
            b.appendChild(d2Label(label, 26));
            safeTap(b, () => {
                this.game.sfx?.play?.('button', 0.4);
                fn();
            });
            this.menu.appendChild(b);
        }
        this.menu.style.display = '';
        this.prompt.style.display = 'none';
    }

    /** Saludo corto al abrir el menú («Saludos», «Hola»). */
    _greet(d) {
        const v = d.greet?.[Math.floor(Math.random() * d.greet.length)];
        if (v) this._play(v);
    }

    /** Qué dice un PNJ de la misión q en el punto en que va (null si nada). */
    _questLine(id, q) {
        const st = this.state.q?.[q];
        const lines = this.data[id]?.q?.[q];
        if (!st || !lines) return null;
        const giver = QUESTS[q].giver === id;
        if (st === 'active' || st === 'den') return giver ? lines.early : lines.after || null;
        if (st === 'cleared') return giver ? lines.success : lines.after || null;
        if (st === 'done') return giver ? lines.after || null : lines.success || null;
        return null;
    }

    _questTalk(id, q) {
        const e = this._questLine(id, q);
        if (!e) return this.close();
        const st = this.state;
        // la recompensa la da quien encargó la misión (Akara: un punto de habilidad, como en D2)
        if (QUESTS[q].giver === id && st.q[q] === 'cleared') {
            st.q[q] = 'done';
            this._save(st);
            const rpg = this.game.rpg;
            if (rpg) {
                rpg.skillPoints = (rpg.skillPoints || 0) + 1;
                rpg.version++;
                this.game.rpgUI?.refreshHud?.(true);
            }
            setTimeout(() => this.game.hud?.showBanner('+1 PUNTO DE HABILIDAD', '#ffd060', 3), 400);
        }
        this.say(this.data[id].name, e);
    }

    /** Hablar: la primera vez su presentación (la propia de tu clase si la tiene); después sus chismes en orden. */
    talk(id) {
        const d = this.data[id];
        const st = this.state;
        st.met = st.met || {};
        st.gossip = st.gossip || {};
        let e;
        if (!st.met[id] && (d.intro || d.introCls)) {
            e = d.introCls?.[CLS[this.game.rpg?.classId]] || d.intro;
            st.met[id] = true;
        } else if (QUESTS[1].giver === id && !st.q?.[1] && d.q?.['1']?.init) {
            // tras presentarse, Akara encarga la Guarida del mal
            e = d.q['1'].init;
            st.q = st.q || {};
            st.q[1] = 'active';
            setTimeout(() => this.game.hud?.showBanner('NUEVA MISIÓN: GUARIDA DEL MAL', '#ffd060', 3), 600);
        } else if (d.gossip.length) {
            const i = (st.gossip[id] || 0) % d.gossip.length;
            e = d.gossip[i];
            st.gossip[id] = i + 1;
        }
        this._save(st);
        if (e) this.say(d.name, e);
        else this.close();
    }

    /** Muestra el texto subiendo despacio al ritmo de la voz; un toque lo cierra. */
    say(name, e) {
        this.menu.style.display = 'none';
        this.panel.querySelector('.d2talk-who').textContent = name;
        const txt = this.panel.querySelector('.d2talk-text');
        txt.textContent = '';
        for (const p of e.text.split('\n')) {
            const el = document.createElement('p');
            el.textContent = p;
            txt.appendChild(el);
        }
        txt.style.transition = 'none';
        txt.style.transform = 'translateY(0)';
        this.panel.style.display = '';
        const a = e.voice ? this._play(e.voice, true) : null;
        const run = (secs) => {
            const view = this.panel.querySelector('.d2talk-view');
            const dist = Math.max(0, txt.scrollHeight - view.clientHeight);
            if (!dist) return;
            // como D2: empieza quieto y sube hasta el final justo cuando acaba la voz
            requestAnimationFrame(() => {
                txt.style.transition = `transform ${Math.max(2, secs - 1.5)}s linear 1.5s`;
                txt.style.transform = `translateY(-${dist}px)`;
            });
        };
        // Chrome da duración «Infinity» a algunos Opus hasta leerlos enteros: entonces se estima por el texto
        const est = e.text.length * 0.065;
        if (a) {
            let done = false;
            const go = () => {
                if (done || !Number.isFinite(a.duration) || !a.duration) return;
                done = true;
                run(a.duration);
            };
            a.addEventListener('loadedmetadata', go);
            a.addEventListener('durationchange', go);
            setTimeout(() => !done && ((done = true), run(est)), 1200);
        } else run(est);
    }

    _play(file, speech = false) {
        this.audio?.pause();
        const s = this.game.save?.settings || {};
        if (s.muted) return null;
        const a = new Audio(SPEECH + file);
        a.volume = Math.max(0, Math.min(1, (s.masterVolume ?? 0.6) * (s.sfxVolume ?? 0.8) * 1.4));
        a.play().catch(() => {});
        this.audio = a;
        // la música baja mientras habla, como en D2
        const m = this.game.music;
        if (speech && m?.cur) {
            m.cur.volume = m.volume() * 0.3;
            a.addEventListener('ended', () => m.refresh(), { once: true });
        }
        return a;
    }

    closeSpeech() {
        this.audio?.pause();
        this.game.music?.refresh();
        this.panel.style.display = 'none';
        this.close();
    }

    close() {
        this.menu.style.display = 'none';
        if (this.panel.style.display === 'none') this.game.talking = false;
        else return; // el texto sigue en pantalla hasta que lo cierres
        this.near = null; // que vuelva a salir el aviso
    }

    /** Al salir de la partida o del modo Historia. */
    dispose() {
        this.audio?.pause();
        for (const el of [this.prompt, this.menu, this.panel]) el.remove();
        this.game.talking = false;
    }
}
