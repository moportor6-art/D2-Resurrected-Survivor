// Envoltorio de Windows (Electron). Sirve la carpeta www/ por un protocolo
// propio "app://" para que fetch() y los módulos ES funcionen sin servidor.
const { app, BrowserWindow, protocol, net, Menu } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([
    { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

const ROOT = path.join(__dirname, '..', 'www');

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
        webPreferences: { contextIsolation: true, sandbox: true }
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
    protocol.handle('app', (req) => {
        const url = new URL(req.url);
        const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
        const file = path.normalize(path.join(ROOT, rel));
        if (!file.startsWith(ROOT)) return new Response('forbidden', { status: 403 });
        return net.fetch(pathToFileURL(file).toString());
    });
    createWindow();
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => app.quit());
