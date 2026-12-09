/**
 * 0.93: roster bloqueado. Al empezar solo se pueden crear Bárbaro y Hechicera; cada mapa (acto) del Survivor que completas
 * desbloquea una clase más. Los personajes ya creados de cualquier clase se siguen pudiendo jugar.
 */
import { saveSave } from './storage.js';

export const START_CLASSES = ['barbarian', 'sorceress'];
/** Clase que desbloquea cada acto del Survivor (índice = acto completado). */
export const UNLOCK_BY_ACT = ['amazon', 'necromancer', 'paladin', 'druid', 'assassin'];
export const ACT_NAMES = ['I', 'II', 'III', 'IV', 'V'];

export function isUnlocked(save, cls) {
    return START_CLASSES.includes(cls) || !!save?.unlockedClasses?.includes(cls);
}

/** Acto del Survivor que desbloquea la clase (para el aviso «Completa el Acto …»). */
export const unlockAct = (cls) => UNLOCK_BY_ACT.indexOf(cls);

/** Al completar el acto `act` del Survivor. Devuelve la clase desbloqueada (o null si ya lo estaba). */
export function unlockForAct(save, act) {
    const cls = UNLOCK_BY_ACT[act];
    if (!cls || !save || isUnlocked(save, cls)) return null;
    save.unlockedClasses = [...(save.unlockedClasses || []), cls];
    saveSave(save);
    return cls;
}
