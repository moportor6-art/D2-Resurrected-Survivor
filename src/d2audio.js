/**
 * @module d2audio
 * @description Efectos de sonido originales de D2 (assets/d2/sfx, OGG).
 * Carga perezosa tras el primer gesto del usuario, variantes al azar y
 * limitador por evento para que cien zombis muriendo no saturen el audio.
 */

const BASE = './assets/d2/sfx/';

export class D2Sfx {
    constructor(getVolume) {
        this.getVolume = getVolume || (() => 1);
        this.ctx = null;
        this.map = null;
        this.buffers = new Map();
        this.last = new Map();
        this.loading = null;
        this.voices = 0;
    }

    /** Llamar en el primer toque/clic (los navegadores lo exigen). */
    unlock() {
        if (!this.ctx) {
            const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
            if (!AC) return;
            this.ctx = new AC();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
        if (!this.loading) this.loading = this._load();
    }

    async _load() {
        try {
            const res = await fetch(BASE + 'sfx.json');
            this.map = await res.json();
        } catch {
            this.map = {};
        }
        // precarga en segundo plano
        for (const ev of Object.keys(this.map)) for (const f of this.map[ev]) this._buffer(f);
    }

    _buffer(file) {
        if (this.buffers.has(file)) return this.buffers.get(file);
        const p = fetch(BASE + file)
            .then((r) => r.arrayBuffer())
            .then((ab) => new Promise((ok, ko) => this.ctx.decodeAudioData(ab, ok, ko)))
            .then((buf) => {
                this.buffers.set(file, buf);
                return buf;
            })
            .catch(() => null);
        this.buffers.set(file, p);
        return p;
    }

    /**
     * Reproduce un evento ('levelup', 'potion', 'mdeath_fa'…).
     * gap: segundos mínimos entre repeticiones del mismo evento.
     */
    play(ev, vol = 1, gap = 0.06) {
        if (!this.ctx || !this.map || !ev) return;
        const files = this.map[ev];
        if (!files || !files.length) return;
        const now = this.ctx.currentTime;
        if (now - (this.last.get(ev) || -1) < gap) return;
        if (this.voices > 24) return;
        this.last.set(ev, now);
        const file = files[(Math.random() * files.length) | 0];
        const buf = this.buffers.get(file);
        if (!(buf instanceof AudioBuffer)) {
            if (!buf) this._buffer(file);
            return;
        }
        const v = vol * this.getVolume();
        if (v <= 0.001) return;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = 0.96 + Math.random() * 0.08;
        const g = this.ctx.createGain();
        g.gain.value = v;
        src.connect(g).connect(this.ctx.destination);
        this.voices++;
        src.onended = () => this.voices--;
        src.start();
    }
}
