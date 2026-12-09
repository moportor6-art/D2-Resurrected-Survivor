/**
 * 0.99.3: tiendas de la Historia como en D2: cada comerciante vende lo suyo (herreros armas y armaduras; magos bastones,
 * varitas, orbes, cetros y joyería mágica; sanadores pociones) en pestañas, al nivel del personaje (+5, como D2) y con
 * una parte mágica. La mercancía se renueva cada vez que vuelves al pueblo desde fuera. Precio de compra = 5 × el de venta.
 */
import { BASES } from './rpg-data.js';
import { d2BuyPrice, generateItem } from './rpg-items.js';
import { D2DB } from './d2itemdb-data.js';

/** Tipo de cada comerciante de D2 (los que también apuestan, en GAMBLE). */
export const VENDOR = {
    charsi: 'smith', fara: 'smith', hratli: 'smith', halbu: 'smith', larzuk: 'smith', asheara: 'smith',
    akara: 'healer', lysander: 'healer', malah: 'healer',
    drognan: 'mage', ormus: 'mage', jamella: 'mage', anya: 'mage',
    gheed: 'misc', elzix: 'misc', alkor: 'misc'
};
/** 0.99.6: Historia: tomo de portal (20 pergaminos) y llaves, como en D2. */
export const TOME_MAX = 20;
export const SUPPLY = { tp: { price: 100, max: TOME_MAX }, key: { price: 30, max: 36 } };
export const GAMBLE = new Set(['gheed', 'elzix', 'alkor', 'jamella', 'anya']);
const MAGE_W = ['staff', 'wand', 'orb', 'scepter'];
const ARMOR = ['armor', 'helm', 'shield', 'gloves', 'boots', 'belt'];

/** 0.99.11: los comerciantes de la Historia venden al precio de D2. */
export const buyPrice = (it) => Math.max(10, d2BuyPrice(it));

function stockOf(kind, slots, ilvl, n, magic, rng, filter) {
    const out = [];
    for (let i = 0; i < n * 4 && out.length < n; i++) {
        const slot = slots[Math.floor(rng() * slots.length)];
        const pool = BASES.filter((b) => !b.legacy && b.slot === slot && (D2DB.bases[b.code]?.q || 1) <= ilvl && (!filter || filter(b))); // nivel real de D2
        if (!pool.length) continue;
        const b = pool[Math.floor(rng() * pool.length)];
        out.push(generateItem({ ilvl, code: b.code, rarity: rng() < magic ? 'magic' : 'normal', rng }));
    }
    return out;
}

/** Mercancía de un comerciante: {weapons, armor, misc} (cada lista, objetos del juego). */
export function vendorStock(npc, clvl, rng = Math.random) {
    const kind = VENDOR[npc];
    const ilvl = Math.max(1, clvl + 5);
    if (kind === 'smith')
        return {
            weapons: stockOf(kind, ['weapon'], ilvl, 14, 0.2, rng),
            armor: stockOf(kind, ARMOR, ilvl, 14, 0.2, rng)
        };
    if (kind === 'mage')
        return {
            weapons: stockOf(kind, ['weapon'], ilvl, 10, 0.75, rng, (b) => MAGE_W.includes(b.wtype)),
            misc: stockOf(kind, ['ring', 'amulet', 'jewel'], ilvl, 4, 1, rng)
        };
    if (kind === 'misc') return { weapons: stockOf(kind, ['weapon'], ilvl, 8, 0.3, rng), armor: stockOf(kind, ARMOR, ilvl, 6, 0.3, rng) };
    return {};
}
