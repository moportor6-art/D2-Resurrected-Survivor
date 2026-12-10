/**
 * 1.0: guardado estable. Cada escritura deja una copia de la última versión buena («<clave>.bak») y, si la
 * principal está dañada o no se puede leer, se recupera la copia. Si falta espacio, se libera la copia y se reintenta.
 */
const BAK = '.bak';

/** Lee JSON de `key` (o de su copia si la principal está dañada). `ok(v)` valida el contenido. */
export function readSafe(store, key, ok = () => true, reviver) {
    if (!store) return null;
    for (const k of [key, key + BAK]) {
        try {
            const raw = store.getItem(k);
            if (!raw) continue;
            const v = JSON.parse(raw, reviver);
            if (ok(v)) return v;
        } catch {
            /* dañada: se prueba la copia */
        }
    }
    return null;
}

/** Escribe JSON en `key` guardando antes la versión buena anterior como copia. Devuelve true si se guardó. */
export function writeSafe(store, key, value, replacer) {
    if (!store) return false;
    const s = JSON.stringify(value, replacer);
    try {
        const old = store.getItem(key);
        if (old && old !== s) {
            JSON.parse(old); // solo se guarda como copia si es válida
            store.setItem(key + BAK, old);
        }
    } catch {
        /* la principal estaba dañada o sin espacio para la copia: se conserva la copia que hubiera */
    }
    try {
        store.setItem(key, s);
        return true;
    } catch {
        // sin espacio: se sacrifica la copia y se reintenta
        try {
            store.removeItem(key + BAK);
            store.setItem(key, s);
            return true;
        } catch {
            return false;
        }
    }
}
