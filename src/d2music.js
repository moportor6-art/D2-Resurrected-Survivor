/* global Audio */
/**
 * 0.82: música original de Diablo II (d2music / d2xmusic): tema del menú y una pista por zona del Acto I.
 * Dos <audio> que se cruzan con un fundido; el volumen sale de los ajustes (general × música, «Música activada»
 * y silencio). Si el navegador no deja sonar sin un toque, se reintenta en el primer toque o tecla.
 */
const DIR = './assets/d2/music/';
const FADE = 1.2; // segundos

export class D2Music {
    constructor(settings) {
        this.settings = settings;
        this.track = null;
        this.cur = null; // <audio> que suena
        this.paused = false;
        this.blocked = false;
        this._raf = 0;
        if (typeof window !== 'undefined') {
            const retry = () => this.blocked && this._resume();
            window.addEventListener('pointerdown', retry, true);
            window.addEventListener('keydown', retry, true);
        }
    }

    /** Volumen objetivo según los ajustes (0–1). */
    volume() {
        const s = this.settings || {};
        if (s.muted || s.musicEnabled === false) return 0;
        return Math.max(0, Math.min(1, (s.masterVolume ?? 0.6) * (s.musicVolume ?? 0.4) * 1.6));
    }

    /** Cambia de pista con fundido (no hace nada si ya suena esa). */
    play(track, { loop = true } = {}) {
        if (typeof Audio === 'undefined' || !track) return;
        if (track === this.track && this.cur && !this.paused) return;
        this.track = track;
        this.paused = false;
        const old = this.cur;
        const a = new Audio(DIR + track + '.ogg');
        a.loop = loop;
        a.volume = 0;
        a.preload = 'auto';
        this.cur = a;
        this._start(a);
        this._fade(a, old);
    }

    _start(a) {
        const p = a.play();
        if (p?.catch) {
            p.then(() => (this.blocked = false)).catch(() => (this.blocked = true));
        }
    }

    _resume() {
        if (this.cur && !this.paused) this._start(this.cur);
    }

    /** Fundido: sube la nueva y baja (y para) la vieja. */
    _fade(inA, outA) {
        cancelAnimationFrame(this._raf);
        const t0 = performance.now();
        const fromOut = outA ? outA.volume : 0;
        const step = (now) => {
            const k = Math.max(0, Math.min(1, (now - t0) / (FADE * 1000)));
            const v = this.volume();
            if (inA) inA.volume = v * k;
            if (outA) outA.volume = fromOut * (1 - k);
            if (k < 1) this._raf = requestAnimationFrame(step);
            else if (outA) {
                outA.pause();
                outA.src = '';
            }
        };
        this._raf = requestAnimationFrame(step);
    }

    /** Pausa (p. ej. durante una cinemática) y reanuda la misma pista. */
    pause() {
        this.paused = true;
        this.cur?.pause();
    }
    resume() {
        if (!this.cur) return;
        this.paused = false;
        this.cur.volume = this.volume();
        this._start(this.cur);
    }

    stop() {
        this.track = null;
        this._fade(null, this.cur);
        this.cur = null;
    }

    /** Ajustes cambiados (volumen, silencio, música sí/no). */
    refresh() {
        if (this.cur) this.cur.volume = this.volume();
    }
}

/** Pista por zona del Acto I (índice de ZONES en d2act1.js) y para los jefes. */
export const ZONE_MUSIC = ['wild', 'wild', 'crypt', 'tristram', 'monastery', 'caves'];
export const BOSS_MUSIC = { andariel: 'andarielaction' };
