/**
 * 0.76: menús seguros en el móvil.
 *
 *  - confirmD2(): ventana «¿Seguro?» con el estilo de las opciones de D2.
 *  - safeTap(): un botón solo responde a un toque que empezó en ese mismo
 *    botón, y nunca durante el instante que sigue a abrir o cerrar un panel
 *    (antes, al pulsar «Aceptar» en Opciones gráficas el dedo caía sobre
 *    «Salir» del menú de pausa y la partida se cerraba).
 */
import { d2Label } from './d2menu.js';

let guardUntil = 0;

/** Bloquea los botones protegidos durante `ms` (al abrir o cerrar un panel). */
export function tapGuard(ms = 450) {
    guardUntil = Math.max(guardUntil, performance.now() + ms);
}
export function tapGuarded() {
    return performance.now() < guardUntil;
}

/** Engancha `fn` a un botón con protección contra toques fantasma. */
let lastFire = 0;
// el click «fantasma» que sigue a una acción hecha al soltar el dedo no debe caer en lo que aparezca debajo
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function')
    document.addEventListener(
        'click',
        (e) => {
            if (e.detail > 0 && performance.now() - lastFire < 350) {
                e.preventDefault();
                e.stopPropagation();
            }
        },
        true
    );

export function safeTap(btn, fn) {
    if (!btn) return;
    let armed = false;
    let firedAt = 0;
    btn.addEventListener('pointerdown', () => {
        armed = !tapGuarded();
    });
    btn.addEventListener('pointercancel', () => (armed = false));
    // 1.0: se actúa al soltar el dedo: en algunos móviles el «click» no llegaba (había que tocar varias veces)
    btn.addEventListener('pointerup', (ev) => {
        if (!armed || tapGuarded()) return;
        armed = false;
        firedAt = lastFire = performance.now();
        fn(ev);
    });
    btn.addEventListener('click', (ev) => {
        // el click que sigue al pointerup ya atendido no repite la acción
        if (performance.now() - firedAt < 700) {
            ev.preventDefault();
            ev.stopPropagation();
            return;
        }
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
            <button class="d2confirm-x" type="button" aria-label="Cerrar">✕</button>
            <div class="d2opts-title"></div>
            <div class="d2confirm-text"></div>
            <div class="d2confirm-choices"></div>
            <div class="d2opts-buttons d2confirm-buttons">
                <button class="d2confirm-no" type="button"></button>
                <button class="d2confirm-yes" type="button"></button>
            </div>
        </div>`;
        box.addEventListener('pointerdown', (e) => e.stopPropagation());
        (document.getElementById('gameContainer') || document.body).appendChild(box);
        safeTap(box.querySelector('.d2confirm-yes'), () => box._close?.(true));
        safeTap(box.querySelector('.d2confirm-no'), () => box._close?.(false));
        // 1.0: siempre hay salida: la ✕ arriba y tocar fuera del cuadro (como «No»/«Cerrar»)
        safeTap(box.querySelector('.d2confirm-x'), () => box._close?.(false));
        box.addEventListener('pointerup', (e) => e.target === box && box._canNo && !tapGuarded() && box._close?.(false));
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
    // 0.77: con la fuente de los menús de D2
    const put = (sel, txt, h) => {
        const n = box.querySelector(sel);
        n.textContent = '';
        n.appendChild(d2Label(txt, h));
    };
    put('.d2opts-title', o.title, 30);
    box.querySelector('.d2confirm-text').textContent = o.text || '';
    put('.d2confirm-yes', o.yes || 'Sí', 28);
    put('.d2confirm-no', o.no || 'No', 28);
    box.querySelector('.d2confirm-no').style.display = o.no === false ? 'none' : ''; // 0.8: aviso de un solo botón
    box._canNo = o.no !== false;
    box.querySelector('.d2confirm-x').style.display = box._canNo ? '' : 'none';
    // 0.83: lista de opciones (p. ej. elegir dificultad); las bloqueadas se ven apagadas
    const ch = box.querySelector('.d2confirm-choices');
    ch.textContent = '';
    box.querySelector('.d2confirm-yes').style.display = o.choices ? 'none' : '';
    for (const c of o.choices || []) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'd2confirm-choice';
        b.disabled = c.enabled === false;
        b.appendChild(d2Label(c.label, 30));
        if (c.note) {
            const n = document.createElement('small');
            n.textContent = c.note;
            b.appendChild(n);
        }
        safeTap(b, () => {
            if (b.disabled) return;
            cur = { onYes: c.fn };
            close(true);
        });
        ch.appendChild(b);
    }
    box.style.display = 'flex';
    tapGuard();
    o.sfx?.play?.('window', 0.5);
}

export function confirmOpen() {
    return !!box && box.style.display === 'flex';
}
