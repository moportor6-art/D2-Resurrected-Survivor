/**
 * @module updater
 * @description Actualizador propio (como en los otros ports): compara el
 * manifiesto instalado con el de GitHub y descarga SOLO los archivos que
 * cambiaron. Pide permiso antes, muestra los cambios, el tamaño y el progreso.
 *
 *  - Windows (Electron): guarda los archivos nuevos en la carpeta de datos y
 *    el juego los usa en lugar de los originales.
 *  - Android (Capacitor): monta la versión nueva en el almacenamiento interno
 *    y la WebView pasa a servirla desde ahí.
 *  - Si una versión cambia la parte nativa (APK/EXE), avisa y abre Releases.
 */

const REPO = 'moportor6-art/D2-Resurrected-Survivor';
const RAW = `https://raw.githubusercontent.com/${REPO}`;
const RELEASES = `https://github.com/${REPO}/releases/latest`;
const ASKED_KEY = 'd2rs_update_skip';

function cmpVer(a, b) {
    const pa = String(a).split('.').map(Number);
    const pb = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const d = (pa[i] || 0) - (pb[i] || 0);
        if (d) return d;
    }
    return 0;
}

function platform() {
    if (typeof window === 'undefined') return 'none';
    if (window.d2native?.platform === 'electron') return 'electron';
    if (window.Capacitor?.isNativePlatform?.()) return 'android';
    return 'web';
}

/** Llama a un plugin nativo de Capacitor sin depender de un bundler. */
function cap(plugin, method, opts = {}) {
    const C = window.Capacitor;
    const p = C?.Plugins?.[plugin];
    if (p && typeof p[method] === 'function') return p[method](opts);
    if (C?.nativePromise) return C.nativePromise(plugin, method, opts);
    return Promise.reject(new Error('Plugin no disponible: ' + plugin));
}

function toBase64(buf) {
    return new Promise((ok, ko) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(',')[1] || '');
        r.onerror = ko;
        r.readAsDataURL(new Blob([buf]));
    });
}

async function fetchBuf(url) {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.arrayBuffer();
}

export class Updater {
    constructor() {
        this.local = null;
        this.remote = null;
        this.busy = false;
        this.el = null;
    }

    get platform() {
        return platform();
    }

    async check({ silent = true } = {}) {
        if (this.busy) return null;
        const plat = this.platform;
        try {
            this.local = await (await fetch('./update/manifest.json', { cache: 'no-store' })).json();
            this.remote = await (await fetch(`${RAW}/main/update/manifest.json?t=${Date.now()}`, { cache: 'no-store' })).json();
        } catch (e) {
            if (!silent) this._show({ title: 'Sin conexión', body: ['No se pudo consultar GitHub.'], buttons: [['Cerrar']] });
            return null;
        }
        const newer = cmpVer(this.remote.version, this.local.version) > 0;
        if (!newer) {
            if (!silent) this._show({ title: 'Todo al día', body: [`Tienes la versión ${this.local.version}.`], buttons: [['Cerrar']] });
            return null;
        }
        if (silent && localStorage.getItem(ASKED_KEY) === this.remote.version) return null;
        const changed = this._diff();
        const size = changed.reduce((a, p) => a + this.remote.files[p][1], 0);
        const needsNative = (this.remote.native || 1) > (this.local.native || 1) || plat === 'web';
        const body = [
            `Versión instalada: ${this.local.version}  →  nueva: ${this.remote.version}`,
            ...(this.remote.notes || []).slice(0, 12).map((n) => '• ' + n)
        ];
        if (plat === 'web') {
            body.push('En el navegador basta con recargar la página.');
            this._show({ title: 'Nueva versión', body, buttons: [['Recargar', () => location.reload(true)], ['Más tarde', () => this._skip()]] });
        } else if (needsNative) {
            body.push('Esta versión necesita descargar la app nueva (APK / EXE).');
            this._show({
                title: 'Actualización disponible',
                body,
                buttons: [['Descargar', () => this._openReleases()], ['Más tarde', () => this._skip()]]
            });
        } else {
            body.push(`Descarga: ${changed.length} archivos, ${(size / 1048576).toFixed(1)} MB`);
            this._show({
                title: 'Actualización disponible',
                body,
                buttons: [['Actualizar', () => this.apply(changed)], ['Más tarde', () => this._skip()]]
            });
        }
        return { version: this.remote.version, changed };
    }

    _skip() {
        try {
            localStorage.setItem(ASKED_KEY, this.remote.version);
        } catch {
            /* sin almacenamiento */
        }
        this._hide();
    }

    _diff() {
        const out = [];
        for (const [p, [h]] of Object.entries(this.remote.files)) {
            const l = this.local.files[p];
            if (!l || l[0] !== h) out.push(p);
        }
        return out;
    }

    async _openReleases() {
        if (this.platform === 'electron') window.d2native.openExternal(RELEASES);
        else if (this.platform === 'android') {
            try {
                await cap('Browser', 'open', { url: RELEASES });
            } catch {
                window.open(RELEASES, '_blank');
            }
        } else window.open(RELEASES, '_blank');
        this._hide();
    }

    async _download(path) {
        const ref = this.remote.ref || 'main';
        const enc = path.split('/').map(encodeURIComponent).join('/');
        try {
            return await fetchBuf(`${RAW}/${ref}/${enc}`);
        } catch {
            return fetchBuf(`${RAW}/main/${enc}`); // la etiqueta aún no existe
        }
    }

    async apply(changed) {
        if (this.busy) return;
        this.busy = true;
        const plat = this.platform;
        const remote = this.remote;
        const manifestBuf = new TextEncoder().encode(JSON.stringify(remote)).buffer;
        try {
            if (plat === 'electron') {
                let done = 0;
                for (const p of changed) {
                    this._progress(`Descargando ${p}`, done / changed.length);
                    await window.d2native.write(p, await this._download(p));
                    done++;
                }
                await window.d2native.commit(remote.version, manifestBuf);
            } else if (plat === 'android') {
                const dir = `live/${remote.version}`;
                const all = Object.keys(remote.files);
                const set = new Set(changed);
                let done = 0;
                for (const p of all) {
                    this._progress(set.has(p) ? `Descargando ${p}` : `Preparando ${p}`, done / all.length);
                    const buf = set.has(p) ? await this._download(p) : await fetchBuf('./' + p);
                    await cap('Filesystem', 'writeFile', {
                        path: `${dir}/${p}`,
                        data: await toBase64(buf),
                        directory: 'DATA',
                        recursive: true
                    });
                    done++;
                }
                await cap('Filesystem', 'writeFile', {
                    path: `${dir}/update/manifest.json`,
                    data: await toBase64(manifestBuf),
                    directory: 'DATA',
                    recursive: true
                });
                const { uri } = await cap('Filesystem', 'getUri', { path: dir, directory: 'DATA' });
                const fsPath = decodeURIComponent(uri.replace(/^file:\/\//, ''));
                this._progress('Instalando…', 1);
                await cap('WebView', 'setServerBasePath', { path: fsPath });
                await cap('WebView', 'persistServerBasePath', {});
                // limpiar versiones viejas
                try {
                    const { files } = await cap('Filesystem', 'readdir', { path: 'live', directory: 'DATA' });
                    for (const f of files || []) {
                        const name = typeof f === 'string' ? f : f.name;
                        if (name !== remote.version) {
                            await cap('Filesystem', 'rmdir', { path: `live/${name}`, directory: 'DATA', recursive: true });
                        }
                    }
                } catch {
                    /* nada que limpiar */
                }
                return; // la WebView recarga sola con la versión nueva
            }
            this._show({
                title: '¡Actualizado!',
                body: [`Versión ${remote.version} instalada.`],
                buttons: [['Reiniciar', () => location.reload()]]
            });
        } catch (e) {
            console.warn('[updater]', e);
            this._show({
                title: 'Error al actualizar',
                body: ['No se pudo completar la descarga.', String(e.message || e), 'Puedes reintentar o descargar la app completa.'],
                buttons: [['Reintentar', () => ((this.busy = false), this.apply(changed))], ['Descargar app', () => this._openReleases()], ['Cerrar']]
            });
        } finally {
            this.busy = false;
        }
    }

    // ---------------------------------------------------------------- UI
    _ensureEl() {
        if (this.el) return this.el;
        const el = document.createElement('div');
        el.id = 'd2Updater';
        el.className = 'overlay d2-updater';
        el.style.display = 'none';
        (document.getElementById('gameContainer') || document.body).appendChild(el);
        this.el = el;
        return el;
    }

    _show({ title, body, buttons }) {
        const el = this._ensureEl();
        el.dataset.mode = '';
        el.innerHTML = '';
        const card = document.createElement('div');
        card.className = 'overlay-card d2-updater-card';
        const h = document.createElement('h2');
        h.textContent = title;
        card.appendChild(h);
        for (const line of body) {
            const p = document.createElement('div');
            p.className = 'd2-updater-line';
            p.textContent = line;
            card.appendChild(p);
        }
        const bar = document.createElement('div');
        bar.className = 'd2-updater-bar';
        bar.innerHTML = '<div class="d2-updater-fill"></div>';
        bar.style.display = 'none';
        card.appendChild(bar);
        const row = document.createElement('div');
        row.className = 'd2-updater-buttons';
        buttons.forEach(([label, fn], i) => {
            const b = document.createElement('button');
            b.className = 'btn ' + (i === 0 ? 'primary' : 'ghost');
            b.textContent = label;
            b.addEventListener('click', () => (fn ? fn() : this._hide()));
            row.appendChild(b);
        });
        card.appendChild(row);
        el.appendChild(card);
        el.style.display = 'flex';
    }

    _progress(label, pct) {
        const el = this._ensureEl();
        if (!el.querySelector('.d2-updater-bar') || el.dataset.mode !== 'progress') {
            this._show({ title: 'Actualizando…', body: [''], buttons: [] });
            el.dataset.mode = 'progress';
        }
        el.querySelector('.d2-updater-line').textContent = label;
        const bar = el.querySelector('.d2-updater-bar');
        bar.style.display = 'block';
        bar.firstChild.style.width = `${Math.round(pct * 100)}%`;
    }

    _hide() {
        if (this.el) {
            this.el.style.display = 'none';
            this.el.dataset.mode = '';
        }
    }
}
