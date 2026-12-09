/**
 * 0.975: modos de cámara (como en los ARPG isométricos).
 * - zoom: cerca / normal / lejos, y pellizco en móvil (valor libre entre ZMIN y ZMAX);
 * - adelantada: se desplaza un poco hacia donde caminas, o centrada fija;
 * - seguimiento suave o rígido.
 * Se guarda en el dispositivo, por modo (Historia y Survivor).
 */
const KEY = 'd2rs_camera';
export const CAM_DEFAULTS = { zoom: 1, look: true, follow: 'smooth' };
export const ZOOMS = [
    [1.25, 'Cerca'],
    [1, 'Normal'],
    [0.8, 'Lejos']
];
export const ZMIN = 0.75;
export const ZMAX = 1.35;
const LOOK = 110; // cuánto se adelanta (unidades de mundo)

let cache = null;
function all() {
    if (cache) return cache;
    try {
        cache = JSON.parse(localStorage.getItem(KEY) || 'null') || {};
    } catch {
        cache = {};
    }
    return cache;
}
const modeOf = (game) => (game?.storyMode || game?.world ? 'story' : 'survivor');
export function loadCam(game) {
    return { ...CAM_DEFAULTS, ...(all()[modeOf(game)] || {}) };
}
export function saveCam(game, p) {
    const a = all();
    a[modeOf(game)] = { ...loadCam(game), ...p };
    try {
        localStorage.setItem(KEY, JSON.stringify(a));
    } catch {
        /* sin almacenamiento */
    }
}
export const clampZoom = (z) => Math.max(ZMIN, Math.min(ZMAX, z));

/**
 * Centro de la cámara para este fotograma. dt sin definir = colocar de golpe (inicio, cambio de área).
 * st: estado que guarda la cámara entre fotogramas ({ cx, cy, lx, ly }).
 */
export function camCenter(st, player, prefs, dt) {
    let lx = 0;
    let ly = 0;
    if (prefs.look) {
        const sp = Math.hypot(player.mvx || 0, player.mvy || 0);
        if (sp > 0.1) {
            lx = (player.mvx / Math.max(1, sp)) * LOOK;
            ly = (player.mvy / Math.max(1, sp)) * LOOK * 0.7;
        }
    }
    const snap = !dt || st.cx === undefined || Math.hypot(player.x - st.cx, player.y - st.cy) > 700;
    if (snap) {
        st.lx = lx;
        st.ly = ly;
    } else {
        const a = Math.min(1, dt * 2.2); // el adelanto entra despacio para no marear
        st.lx += (lx - st.lx) * a;
        st.ly += (ly - st.ly) * a;
    }
    const tx = player.x + st.lx;
    const ty = player.y + st.ly;
    if (snap || prefs.follow !== 'smooth') {
        st.cx = tx;
        st.cy = ty;
    } else {
        const a = Math.min(1, dt * 7);
        st.cx += (tx - st.cx) * a;
        st.cy += (ty - st.cy) * a;
    }
    return [st.cx, st.cy];
}
