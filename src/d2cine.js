/**
 * 0.82: cinemáticas originales (intros de Diablo II y de Lord of Destruction, en español).
 * Pantalla completa sobre todo; se saltan con un toque, clic o cualquier tecla. Si el navegador no deja reproducir
 * con sonido sin un toque, se pide «Toca para ver la cinemática».
 */
const DIR = './assets/d2/video/';
export const CINEMATICS = [
    { id: 'd2intro', title: 'Intro de Diablo II' },
    { id: 'd2xintro', title: 'Intro de Lord of Destruction' },
    { id: 'act1end', title: 'Final del Acto I' },
    { id: 'act2end', title: 'Final del Acto II' },
    { id: 'act3end', title: 'Final del Acto III' },
    { id: 'act4end', title: 'Final del Acto IV' },
    { id: 'd2xout', title: 'Final de Lord of Destruction' }
];

/** Reproduce las cinemáticas en orden. Devuelve una promesa que se cumple al terminar o saltar la última. */
export function playCinematics(ids, { onStart } = {}) {
    if (typeof document === 'undefined') return Promise.resolve();
    return ids.reduce((p, id) => p.then(() => playOne(id, onStart)), Promise.resolve());
}

function playOne(id, onStart) {
    return new Promise((done) => {
        const box = document.createElement('div');
        box.className = 'd2cine';
        const v = document.createElement('video');
        v.src = DIR + id + '.webm';
        v.playsInline = true;
        v.preload = 'auto';
        const hint = document.createElement('div');
        hint.className = 'd2cine-hint';
        box.append(v, hint);
        (document.getElementById('gameContainer') || document.body).appendChild(box);
        let finished = false;
        const end = () => {
            if (finished) return;
            finished = true;
            window.removeEventListener('keydown', onKey, true);
            v.pause();
            v.removeAttribute('src');
            v.load();
            box.remove();
            done();
        };
        const onKey = (e) => {
            e.preventDefault();
            e.stopPropagation();
            skip();
        };
        let started = false;
        const start = () => {
            const pr = v.play();
            const ok = () => {
                started = true;
                hint.textContent = 'Toca o pulsa una tecla para saltar';
                hint.classList.add('fade');
                onStart?.(id);
            };
            if (pr?.then) pr.then(ok).catch(() => (hint.textContent = 'Toca para ver la cinemática'));
            else ok();
        };
        // el primer toque sin permiso de sonido la arranca; con ella en marcha, la salta
        const skip = () => (started ? end() : start());
        box.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            skip();
        });
        window.addEventListener('keydown', onKey, true);
        v.addEventListener('ended', end);
        v.addEventListener('error', end); // si falta el vídeo, no se queda bloqueado
        start();
    });
}
