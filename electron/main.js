// Envoltorio de Windows (Electron). Sirve el juego por un protocolo propio
// "app://" (fetch y módulos ES sin servidor). Si el actualizador descargó
// archivos nuevos, se sirven desde la carpeta de datos (live/) antes que los
// originales del EXE.
const { app, BrowserWindow, protocol, net, Menu, ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([
    { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

const ROOT = path.join(__dirname, '..', 'www');
let LIVE = null;
let STAGING = null;

function readVersion(dir) {
    try {
        return JSON.parse(fs.readFileSync(path.join(dir, 'update', 'manifest.json'), 'utf8')).version;
    } catch {
        return null;
    }
}

function cmpVer(a, b) {
    const pa = String(a).split('.').map(Number);
    const pb = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const d = (pa[i] || 0) - (pb[i] || 0);
        if (d) return d;
    }
    return 0;
}

/** Ruta segura dentro de una carpeta (sin "..") */
function safeJoin(base, rel) {
    const full = path.normalize(path.join(base, rel));
    if (!full.startsWith(base)) throw new Error('ruta no válida');
    return full;
}

function setupLive() {
    LIVE = path.join(app.getPath('userData'), 'live');
    STAGING = path.join(app.getPath('userData'), 'live-staging');
    // Si el EXE es más nuevo que lo descargado, se descarta lo descargado.
    const lv = readVersion(LIVE);
    const bv = readVersion(ROOT);
    if (lv && bv && cmpVer(lv, bv) <= 0) fs.rmSync(LIVE, { recursive: true, force: true });
}

function createWindow() {
    const win = new BrowserWindow({
        width: 1280,
        height: 800,
        minWidth: 800,
        minHeight: 500,
        backgroundColor: '#000000',
        title: 'D2 Resurrected Survivor',
        icon: path.join(__dirname, '..', 'resources', 'icon.ico'),
        autoHideMenuBar: true,
        webPreferences: {
            contextIsolation: true,
            sandbox: true,
            preload: path.join(__dirname, 'preload.js')
        }
    });
    win.loadURL('app://game/index.html');
    // F11 = pantalla completa
    win.webContents.on('before-input-event', (e, input) => {
        if (input.type === 'keyDown' && input.key === 'F11') {
            win.setFullScreen(!win.isFullScreen());
            e.preventDefault();
        }
    });
}

app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    setupLive();
    protocol.handle('app', (req) => {
        const url = new URL(req.url);
        const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
        let file;
        try {
            const live = safeJoin(LIVE, rel);
            file = fs.existsSync(live) ? live : safeJoin(ROOT, rel);
        } catch {
            return new Response('forbidden', { status: 403 });
        }
        return net.fetch(pathToFileURL(file).toString());
    });

    // --- actualizador ---
    ipcMain.handle('live-write', (_e, rel, buf) => {
        const dst = safeJoin(STAGING, rel);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.writeFileSync(dst, Buffer.from(buf));
        return true;
    });
    ipcMain.handle('live-commit', (_e, version, manifestBuf) => {
        // mueve lo descargado a live/ y escribe el manifiesto al final
        const walk = (dir) => {
            if (!fs.existsSync(dir)) return;
            for (const f of fs.readdirSync(dir)) {
                const full = path.join(dir, f);
                if (fs.statSync(full).isDirectory()) walk(full);
                else {
                    const rel = path.relative(STAGING, full);
                    const dst = safeJoin(LIVE, rel);
                    fs.mkdirSync(path.dirname(dst), { recursive: true });
                    fs.copyFileSync(full, dst);
                }
            }
        };
        walk(STAGING);
        fs.rmSync(STAGING, { recursive: true, force: true });
        const mf = safeJoin(LIVE, 'update/manifest.json');
        fs.mkdirSync(path.dirname(mf), { recursive: true });
        fs.writeFileSync(mf, Buffer.from(manifestBuf));
        return version;
    });
    ipcMain.handle('open-external', (_e, url) => {
        if (/^https:\/\/github\.com\//.test(url)) shell.openExternal(url);
        return true;
    });

    createWindow();
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => app.quit());
