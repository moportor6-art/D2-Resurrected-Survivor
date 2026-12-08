/**
 * 0.76: menús seguros en el móvil.
 *
 *  - confirmD2(): ventana «¿Seguro?» con el estilo de las opciones de D2.
 *  - safeTap(): un botón solo responde a un toque que empezó en ese mismo
 *    botón, y nunca durante el instante que sigue a abrir o cerrar un panel
 *    (antes, al pulsar «Aceptar» en Opciones gráficas el dedo caía sobre
 *    «Salir» del menú de pausa y la partida se cerraba).
 */
let guardUntil = 0;

/** Bloquea los botones protegidos durante `ms` (al abrir o cerrar un panel). */
export function tapGuard(ms = 450) {
    guardUntil = Math.max(guardUntil, performance.now() + ms);
}
export function tapGuarded() {
    return performance.now() < guardUntil;
}

/** Engancha `fn` a un botón con protección contra toques fantasma. */
export function safeTap(btn, fn) {
    if (!btn) return;
    let armed = false;
    btn.addEventListener('pointerdown', () => {
        armed = !tapGuarded();
    });
    btn.addEventListener('pointercancel', () => (armed = false));
    btn.addEventListener('click', (ev) => {
        // ev.detail === 0: teclado o mando (Enter/Espacio), sin dedo de por medio
        const ok = ev.detail === 0 ? !tapGuarded() : armed && !tapGuarded();
        armed = false;
        if (!ok) {
            ev.preventDefault();
            ev.stopPropagation();
            return;
        }
        fn(ev);
    });
}

let box = null;
/**
 * Pregunta con Sí/No. `onYes` solo se llama si se confirma.
 * @param {{title:string,text?:string,yes?:string,no?:string,onYes:Function,onNo?:Function,sfx?:object}} o
 */
export function confirmD2(o) {
    if (!box) {
        box = document.createElement('div');
        box.className = 'd2opts d2confirm';
        box.innerHTML = `<div class="d2opts-card d2confirm-card">
            <div class="d2opts-title"></div>
            <div class="d2confirm-text"></div>
            <div class="d2opts-buttons d2confirm-buttons">
                <button class="btn ghost d2confirm-no"></button>
                <button class="btn primary d2confirm-yes"></button>
            </div>
        </div>`;
        box.addEventListener('pointerdown', (e) => e.stopPropagation());
        (document.getElementById('gameContainer') || document.body).appendChild(box);
        safeTap(box.querySelector('.d2confirm-yes'), () => box._close?.(true));
        safeTap(box.querySelector('.d2confirm-no'), () => box._close?.(false));
    }
    let cur = o;
    function close(yes) {
        box.style.display = 'none';
        tapGuard();
        const c = cur;
        cur = null;
        if (!c) return;
        if (yes) c.onYes?.();
        else c.onNo?.();
    }
    box._close = close;
    box.querySelector('.d2opts-title').textContent = o.title;
    box.querySelector('.d2confirm-text').textContent = o.text || '';
    box.querySelector('.d2confirm-yes').textContent = o.yes || 'Sí';
    box.querySelector('.d2confirm-no').textContent = o.no || 'No';
    box.style.display = 'flex';
    tapGuard();
    o.sfx?.play?.('window', 0.5);
}

export function confirmOpen() {
    return !!box && box.style.display === 'flex';
}
