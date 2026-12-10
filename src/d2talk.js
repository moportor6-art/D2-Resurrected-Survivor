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
import { MERC_NPC, QUESTS } from './d2story.js';

const DIALOG = (a) => `./assets/d2/dialog/act${a + 1}.json`;
const SPEECH = (a) => `./assets/d2/speech/act${a + 1}/`;
const NEAR = 150; // distancia para hablar (unidades de mundo)
const CLS = { sorceress: 'sor', amazon: 'ama', barbarian: 'bar', necromancer: 'nec', paladin: 'pal' };
/** Quién comercia (todos venden en la tienda del survivor por ahora). */
const TRADE = { akara: 'Comerciar', charsi: 'Comerciar o reparar', gheed: 'Comerciar o apostar', drognan: 'Comerciar', fara: 'Comerciar o reparar', elzix: 'Comerciar o apostar', lysander: 'Comerciar', ormus: 'Comerciar', hratli: 'Comerciar o reparar', alkor: 'Comerciar o apostar', asheara: 'Comerciar', halbu: 'Comerciar o reparar', jamella: 'Comerciar o apostar', larzuk: 'Comerciar o reparar', malah: 'Comerciar', anya: 'Comerciar o apostar' };

export class NpcTalk {
    constructor(game) {
        this.game = game;
        this.data = null;
        this.near = null;
        this.audio = null;
        this.act = -1; // diálogos del acto en que está el héroe (se cargan al cambiar)
        const host = document.getElementById('gameContainer') || document.body;
        this.prompt = document.createElement('button');
        this.prompt.type = 'button';
        this.prompt.className = 'd2talk-prompt';
        safeTap(this.prompt, () => this.near && this.openMenu(this.near));
        this.menu = document.createElement('div');
        this.menu.className = 'd2talk-menu';
        this.panel = document.createElement('div');
        this.panel.className = 'd2talk-panel';
        this.panel.innerHTML = '<div class="d2talk-who"></div><div class="d2talk-view"><div class="d2talk-text"></div></div><button type="button" class="d2talk-next">Continuar ▸</button>';
        // 1.0: un toque cierra seguro (antes se usaba «click», que el móvil a veces no manda tras el joystick: había
        // que tocar muchas veces). Basta soltar el dedo sobre el cuadro, pasado un instante desde que se abrió.
        let downAt = 0;
        this.panel.addEventListener('pointerdown', () => (downAt = performance.now()));
        this.panel.addEventListener('pointerup', (e) => {
            if (!downAt || performance.now() - this._sayAt < 350) return;
            downAt = 0;
            e.preventDefault();
            this.closeSpeech();
        });
        this.panel.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && this.closeSpeech());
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

    _load(a) {
        this.act = a;
        this.data = null;
        fetch(DIALOG(a))
            .then((r) => r.json())
            .then((d) => this.act === a && (this.data = d.npcs))
            .catch(() => {});
    }
    /** Clave de lo ya oído: los del Acto I sin prefijo (partidas de la 0.85). */
    _k(id) {
        return this.act ? this.act + ':' + id : id;
    }
    /** Misiones del acto actual. */
    _quests() {
        return Object.keys(QUESTS).filter((q) => QUESTS[q].act === this.act);
    }

    /** Cada fotograma: ¿hay un PNJ con nombre cerca? */
    update() {
        const g = this.game;
        // 1.0: red de seguridad: si el menú y el texto están cerrados, el héroe nunca se queda sin poder moverse
        if (g.talking && this.menu.style.display === 'none' && this.panel.style.display === 'none') g.talking = false;
        const a = g.world?.act || 0;
        if (a !== this.act) this._load(a);
        const st = g.story;
        if (!st?.ready || !g.player || !this.data) return this._prompt(null);
        let best = null;
        let bd = NEAR;
        for (const n of st.npcs) {
            if (!n.name || n.def.guard || !this.data[n.def.id]) continue;
            const d = Math.hypot(n.x - g.player.x, n.y - g.player.y);
            if (d < bd) [best, bd] = [n, d];
        }
        this._prompt(this.isOpen() || g._rpgOpen ? null : best);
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
        for (const q of this._quests()) {
            const e = this._questLine(n.def.id, q);
            if (e) opts.push([QUESTS[q].name, () => this._questTalk(n.def.id, q)]);
        }
        // Warriv lleva la caravana entre el campamento y Lut Gholein
        const w = this.game.world;
        if (n.def.id === 'warriv' && w) {
            if (this.act === 0 && this.state.q?.[6] === 'done') opts.push(['Ir al este', () => (this.close(), w.toAct(1))]);
            else if (this.act === 1) opts.push(['Ir al oeste', () => (this.close(), w.toAct(0))]);
        }
        // Tyrael abre el portal a Harrogath tras vencer a Diablo
        if (n.def.id === 'tyrael' && w && this.act === 3 && this.state.q?.[21] === 'done') opts.push(['Ir a Harrogath', () => (this.close(), w.toAct(4))]);
        // Meshif navega entre Lut Gholein y Kurast
        if (n.def.id === 'meshif' && w) {
            if (this.act === 1 && this.state.q?.[12] === 'done') opts.push(['Navegar al este', () => (this.close(), w.toAct(2))]);
            else if (this.act === 2) opts.push(['Navegar al oeste', () => (this.close(), w.toAct(1))]);
            // tras Mefisto, Meshif no navega más: el portal al Pandemónium
            if (this.act === 2 && this.state.q?.[18] === 'done') opts.push(['Ir al Pandemónium', () => (this.close(), w.toAct(3))]);
        }
        // 0.99.5: contratar o resucitar mercenarios (Kashya, Greiz, Asheara, Qual-Kehk)
        if (MERC_NPC[n.def.id] && (n.def.id !== 'kashya' || this.state.q?.[2] === 'done')) opts.push(['Contratar mercenario', () => (this.close(), w?.mercMenu(n.def.id))]);
        // 1.0: la tienda se abre como pausa (antes la X no la cerraba y te quedabas atrapado con el PNJ)
        if (TRADE[n.def.id]) opts.push([TRADE[n.def.id], () => (this.close(), this.game.openRpg('shop', n.def.id))]);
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
        const Q = QUESTS[q];
        const lines = this.data[id]?.q?.[Q.local];
        if (!st || !lines) return null;
        const giver = Q.giver === id;
        const rewarder = (Q.rewarder || Q.giver) === id;
        if (q === '8') {
            // El bastón horádrico: Caín sigue cuánto llevas (pergamino, cubo, vara, puño)
            if (id !== 'cain') return null;
            if (st === 'active') return lines.early_scroll || null;
            if (st === 'parts') {
                const p = this.game.world?.parts || {};
                return (!p.cube && lines.early_cube) || (!p.shaft && lines.early_stave) || lines.early_cap || null;
            }
            return lines.success || null;
        }
        if (q === '14') {
            // Voluntad de Khalim: Caín pide la reliquia que falta
            if (id !== 'cain') return st === 'done' ? lines.success || null : lines.after || null;
            if (st === 'active' || st === 'parts') {
                const p = this.game.world?.parts || {};
                return (!p.eye && lines.early_eye) || (!p.brain && lines.early_brain) || (!p.heart && lines.early_heart) || (!p.flail && lines.early_flail) || lines.early || null;
            }
            return lines.success || null;
        }
        if (q === '27') {
            // Prisión de hielo: Malah da la poción para descongelar a Anya
            if (id === 'malah' && st === 'malah') return lines.early || lines.init || null;
            if (id === 'malah' && st === 'cleared') return lines.success || null;
            if (st === 'done') return lines.success || lines.after || null;
            return id === 'malah' && st === 'active' ? lines.after || null : null;
        }
        if (q === '16') {
            // El pájaro dorado: Caín → Meshif → Caín → Alkor
            const step = { active: ['cain', 'init_1'], meshif: ['meshif', 'init_2'], bird: ['cain', 'init_3'], alkor: ['alkor', 'success'] }[st];
            if (step && step[0] === id) return lines[step[1]] || lines.success || null;
            return st === 'done' ? lines.success || lines.after || null : lines.after || null;
        }
        if (st === 'done') return rewarder ? lines.after || null : lines.success || lines.success_scroll || null;
        if (st === 'cleared') return rewarder ? lines.success || null : lines.after || lines.after_scroll || null;
        // en curso
        if (q === '4' && giver && st === 'scroll') return lines.instructions || null; // Akara descifra el pergamino
        if (giver) return (st !== 'active' && lines.early_scroll) || lines.early || null;
        return (st !== 'active' && lines.after_scroll) || lines.after || null;
    }

    _questTalk(id, q) {
        const e = this._questLine(id, q);
        if (!e) return this.close();
        const w = this.game.world;
        const st = this.state.q?.[q];
        const Q = QUESTS[q];
        if ((Q.rewarder || Q.giver) === id && st === 'cleared') {
            w?.quest(q, 'done', false);
            w?.reward(Number(q));
        } else if (q === '4' && Q.giver === id && st === 'scroll') w?.quest(4, 'stones');
        else if (q === '8' && st === 'active') w?.quest(8, 'parts');
        else if (q === '14' && id === 'cain' && st === 'active') w?.quest(14, 'parts');
        else if (q === '27' && id === 'malah' && st === 'malah') {
            w?.quest(27, 'potion');
            this.game.hud?.showBanner('MALAH TE DA UNA POCIÓN DE DESHIELO', '#c8e0ff', 2.5);
        }
        else if (q === '16') {
            const next = { active: ['cain', 'meshif'], meshif: ['meshif', 'bird'], bird: ['cain', 'alkor'], alkor: ['alkor', 'done'] }[st];
            if (next && next[0] === id) {
                w?.quest(16, next[1]);
                if (next[1] === 'done') w?.reward(16);
            }
        }
        this.say(this.data[id].name, e);
    }

    /** Hablar: la primera vez su presentación (la propia de tu clase si la tiene); después encarga su misión o cuenta chismes. */
    talk(id) {
        const d = this.data?.[id];
        if (!d) return; // diálogos del acto aún cargando
        const st = this.state;
        st.met = st.met || {};
        st.gossip = st.gossip || {};
        const qs = st.q || {};
        let e;
        let newQuest = null;
        const k = this._k(id);
        if (!st.met[k] && (d.intro || Object.keys(d.introCls || {}).length)) {
            e = d.introCls?.[CLS[this.game.rpg?.classId]] || d.intro;
            st.met[k] = true;
        } else {
            for (const q of this._quests()) {
                const Q = QUESTS[q];
                if (Q.giver !== id || qs[q] || !d.q?.[Q.local]?.init) continue;
                if (Q.after && qs[Q.after] !== 'done') continue;
                e = d.q[Q.local].init;
                newQuest = q;
                break;
            }
            if (!e && d.gossip.length) {
                const i = (st.gossip[k] || 0) % d.gossip.length;
                e = d.gossip[i];
                st.gossip[k] = i + 1;
            }
        }
        this._save(st);
        if (newQuest) {
            this.game.world?.quest(newQuest, 'active', false);
            setTimeout(() => this.game.hud?.showBanner('NUEVA MISIÓN: ' + QUESTS[newQuest].name.toUpperCase(), '#ffd060', 3), 600);
        }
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
        this._sayAt = performance.now();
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
        const a = new Audio(SPEECH(this.act) + file);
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
