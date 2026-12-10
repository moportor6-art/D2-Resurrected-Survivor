/**
 * 0.8: automapa como minimapa en una esquina (en un survivor de arena abierta no hay pasillos que descubrir).
 * Muestra toda la arena: el héroe, lo que ve la cámara, monstruos (todos o solo jefes y élites) y el botín bueno.
 * Opciones en Opciones → Automapa (se guardan en el dispositivo).
 */
import { CONFIG } from './config.js';

const KEY = 'd2rs_automap';
export const AUTOMAP_DEFAULTS = { on: true, size: 'm', corner: 'tl', alpha: 0.7, show: 'elite' };
const SIZES = { s: 110, m: 150, l: 200 }; // alto en px lógicos

let cache = null;
export function loadAutomap() {
    if (cache) return cache;
    try {
        cache = { ...AUTOMAP_DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) || 'null') || {}) };
    } catch {
        cache = { ...AUTOMAP_DEFAULTS };
    }
    return cache;
}
export function saveAutomap(p) {
    cache = { ...AUTOMAP_DEFAULTS, ...p };
    try {
        localStorage.setItem(KEY, JSON.stringify(cache));
    } catch {
        /* sin almacenamiento */
    }
}

const ELITE_COLOR = { boss: '#ff8a1c', unique: '#c7b377', champion: '#7a9cff' };
const LOOT_COLOR = { unique: '#c7b377', set: '#3fd23f', runeword: '#c7b377' };

/** Dibuja el minimapa en coordenadas de pantalla (lógicas). */
export function drawAutomap(ctx, game, viewW, viewH) {
    const o = loadAutomap();
    const big = !!game.mapBig; // 0.975: automapa grande superpuesto (Tab o tocar el minimapa)
    game._mapRect = null;
    if ((!o.on && !big) || !game.player) return;
    const AW = CONFIG.ARENA_WIDTH;
    const AH = CONFIG.ARENA_HEIGHT;
    let h = SIZES[o.size] || SIZES.m;
    let w = Math.round((h * AW) / AH);
    const pad = 14;
    // arriba a la derecha queda debajo del botón de pausa
    let x0 = o.corner === 'tr' ? viewW - w - pad : pad;
    let y0 = o.corner === 'tr' ? pad + 70 : pad;
    game._mapRect = [x0, y0, w, h];
    if (big) {
        // la casilla de la esquina queda como botón para cerrarlo
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x0, y0, w, h);
        ctx.strokeStyle = '#c7b377';
        ctx.lineWidth = 2;
        ctx.strokeRect(x0 - 1, y0 - 1, w + 2, h + 2);
        ctx.beginPath();
        ctx.moveTo(x0 + w / 2 - 10, y0 + h / 2 - 10);
        ctx.lineTo(x0 + w / 2 + 10, y0 + h / 2 + 10);
        ctx.moveTo(x0 + w / 2 + 10, y0 + h / 2 - 10);
        ctx.lineTo(x0 + w / 2 - 10, y0 + h / 2 + 10);
        ctx.stroke();
        ctx.restore();
        h = Math.round(viewH * 0.7);
        w = Math.round((h * AW) / AH);
        if (w > viewW * 0.8) {
            w = Math.round(viewW * 0.8);
            h = Math.round((w * AH) / AW);
        }
        x0 = Math.round((viewW - w) / 2);
        y0 = Math.round((viewH - h) / 2) - 40;
    }
    const k = w / AW;
    ctx.save();
    ctx.globalAlpha = big ? Math.min(o.alpha, 0.6) : o.alpha;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = '#7a6a48';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0 - 1, y0 - 1, w + 2, h + 2);
    // 0.85: modo Historia: el mapa real (edificios, empalizada, caminos) alrededor del héroe, con los PNJ
    const st = game.story;
    if (st?.mini) {
        const mk = 1 / (st.k * 8); // píxeles del minimapa por unidad de mundo
        const view = big ? 8000 : 3200; // ancho de mundo que se ve en la esquina (más en el grande)
        const sw = view * mk;
        const sh = (view * h) / w * mk;
        const cx = game.player.x * mk;
        const cy = game.player.y * mk;
        ctx.drawImage(st.mini, cx - sw / 2, cy - sh / 2, sw, sh, x0, y0, w, h);
        const s = w / view;
        for (const n of st.npcs) {
            if (!n.name || n.def.guard) continue;
            const nx = x0 + w / 2 + (n.x - game.player.x) * s;
            const ny = y0 + h / 2 + (n.y - game.player.y) * s;
            if (nx < x0 || ny < y0 || nx > x0 + w || ny > y0 + h) continue;
            ctx.fillStyle = '#e0c060';
            ctx.fillRect(nx - 2, ny - 2, 4, 4);
        }
        // 1.0: monstruos en el minimapa de la Historia (rojo; campeones, únicos y jefes con su color)
        let n = 0;
        for (const e of game.enemies) {
            if (e.hp <= 0) continue;
            const ex = x0 + w / 2 + (e.x - game.player.x) * s;
            const ey = y0 + h / 2 + (e.y - game.player.y) * s;
            if (ex < x0 || ey < y0 || ex > x0 + w || ey > y0 + h) continue;
            if (++n > 400) break;
            const el = e._elite && e._elite !== 'minion' ? e._elite : e.isBoss ? 'boss' : null;
            const r = el === 'boss' ? 3.5 : el ? 2.5 : 1.6;
            ctx.fillStyle = el ? ELITE_COLOR[el] || '#c7b377' : '#e02020';
            ctx.fillRect(ex - r, ey - r, r * 2, r * 2);
        }
        for (const ob of game.world?.objs || []) {
            const ox = x0 + w / 2 + (ob.x - game.player.x) * s;
            const oy = y0 + h / 2 + (ob.y - game.player.y) * s;
            if (ox < x0 || oy < y0 || ox > x0 + w || oy > y0 + h) continue;
            ctx.fillStyle = ob.act === 'waypoint' ? '#6fb0ff' : ob.to ? '#ff7040' : '#e0c060';
            ctx.fillRect(ox - 2.5, oy - 2.5, 5, 5);
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0 + w / 2 - 4, y0 + h / 2);
        ctx.lineTo(x0 + w / 2 + 4, y0 + h / 2);
        ctx.moveTo(x0 + w / 2, y0 + h / 2 - 4);
        ctx.lineTo(x0 + w / 2, y0 + h / 2 + 4);
        ctx.stroke();
        ctx.restore();
        return;
    }
    // 0.92: campos de la Historia: terreno, entradas, objetos de misión y salidas (antes salía todo negro)
    const wd = game.world;
    if (wd?.def?.kind === 'field') {
        ctx.fillStyle = 'rgba(70,58,34,0.55)';
        ctx.fillRect(x0, y0, w, h);
        for (const mk of wd.marks) {
            if (mk.edge) {
                ctx.fillStyle = '#c7b377';
                const ex = mk.edge === 'left' ? x0 + 4 : x0 + w - 4;
                const ey = y0 + 800 * k;
                ctx.beginPath();
                ctx.moveTo(ex + (mk.edge === 'left' ? -2 : 2), ey);
                ctx.lineTo(ex + (mk.edge === 'left' ? 6 : -6), ey - 6);
                ctx.lineTo(ex + (mk.edge === 'left' ? 6 : -6), ey + 6);
                ctx.fill();
                continue;
            }
            if (!mk.to) continue;
            const mx = x0 + (mk.tx ?? mk.x) * k;
            const my = y0 + (mk.ty ?? mk.y) * k;
            ctx.fillStyle = '#000';
            ctx.beginPath();
            ctx.arc(mx, my, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#e0c060';
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }
        for (const ob of wd.objs) {
            ctx.fillStyle = ob.to ? '#ff7040' : '#e0c060';
            ctx.fillRect(x0 + ob.x * k - 2.5, y0 + ob.y * k - 2.5, 5, 5);
        }
    }
    // lo que ve la cámara
    const cam = game.camera;
    if (cam) {
        ctx.strokeStyle = 'rgba(200,180,120,0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x0 + (cam.worldX - cam.x) * k, y0 + (cam.worldY - cam.y) * k, CONFIG.VIEW_W * k, CONFIG.VIEW_H * k);
    }
    // monstruos
    let n = 0;
    for (const e of game.enemies) {
        const el = e._elite && e._elite !== 'minion' ? e._elite : e.isBoss ? 'boss' : null;
        if (!el && o.show !== 'all') continue;
        if (++n > 500) break;
        const r = el === 'boss' ? 3.5 : el ? 2.5 : 1.3;
        ctx.fillStyle = el ? ELITE_COLOR[el] || '#c7b377' : '#b02020';
        ctx.fillRect(x0 + e.x * k - r, y0 + e.y * k - r, r * 2, r * 2);
    }
    // botín bueno (únicos, de conjunto, palabras rúnicas)
    for (const d of game.lootDrops || []) {
        const c = LOOT_COLOR[d.payload?.rarity];
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(x0 + d.x * k, y0 + d.y * k, 2.5, 0, Math.PI * 2);
        ctx.fill();
    }
    // el héroe: cruz como en el automapa de D2
    const px = x0 + game.player.x * k;
    const py = y0 + game.player.y * k;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - 4, py);
    ctx.lineTo(px + 4, py);
    ctx.moveTo(px, py - 4);
    ctx.lineTo(px, py + 4);
    ctx.stroke();
    ctx.restore();
}
