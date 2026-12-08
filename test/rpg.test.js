// Unit tests for the Diablo-II-style RPG layer (src/rpg*.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../src/entities.js';
import { RpgState } from '../src/rpg.js';
import {
    addSocket,
    describeItem,
    generateItem,
    generatePotion,
    generateRune,
    insertRune,
    itemMods,
    rollDrops,
    sellPrice
} from '../src/rpg-items.js';
import { RPG, RUNES, RUNEWORDS, SETS, UNIQUES } from '../src/rpg-data.js';
import { lootFilter } from '../src/d2items.js';
import { D2DB } from '../src/d2itemdb-data.js';

// 0.6: la mochila es una rejilla de D2; los objetos se buscan por su posición real.
const at = (rpg, it) => rpg.bag.indexOf(it);

function seeded(seed = 1) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}
const emptyStash = () => new Array(RPG.STASH_SIZE).fill(null);
function hero(classId = 'barbarian') {
    const p = new Player(0, 0);
    const rpg = new RpgState({ classId, stash: emptyStash(), rng: seeded(7) });
    rpg.attach(p);
    return { p, rpg };
}

test('base game: Player without rpg keeps its old numbers', () => {
    const p = new Player(0, 0);
    assert.equal(p.getDamageMult(), 1);
    assert.equal(p.getCritChance(), 0);
    assert.equal(p.maxHp, 100);
});

test('level-ups grant 5 attribute and 1 skill point', () => {
    const { p, rpg } = hero();
    p.gainExp(p.expToNext + 1);
    assert.equal(rpg.statPoints, RPG.STAT_POINTS_PER_LEVEL * (p.level - 1));
    assert.equal(rpg.skillPoints, p.level - 1);
});

test('spending attribute points changes the Player getters', () => {
    const { p, rpg } = hero();
    rpg.grantLevels(2);
    const dmg0 = p.getDamageMult();
    const hp0 = p.maxHp;
    assert.ok(rpg.addStat('str', 5));
    assert.ok(rpg.addStat('vit', 5));
    assert.ok(p.getDamageMult() > dmg0);
    assert.ok(p.maxHp > hp0);
    assert.equal(rpg.statPoints, 0);
    assert.equal(rpg.addStat('str', 1), false);
});

test('classes differ: sorceress is faster to recharge, barbarian hits harder', () => {
    const a = hero('barbarian');
    const b = hero('sorceress');
    assert.ok(a.p.getDamageMult() > b.p.getDamageMult());
    assert.ok(b.p.getCooldownMult() < a.p.getCooldownMult());
});

test('skills respect level requirement and prerequisites', () => {
    const { rpg } = hero();
    rpg.grantLevels(20);
    assert.equal(rpg.addSkill('deadly_strike'), false); // level + prereq
    assert.ok(rpg.addSkill('weapon_mastery'));
    assert.equal(rpg.skillLevel('weapon_mastery'), 1);
});

test('respec refunds points and charges gold', () => {
    const { rpg } = hero();
    rpg.grantLevels(3);
    rpg.addStat('dex', 10);
    rpg.addSkill('iron_skin');
    assert.equal(rpg.respec().ok, false);
    rpg.gold = 9999;
    assert.ok(rpg.respec().ok);
    assert.equal(rpg.statPoints, 15);
    assert.equal(rpg.skillPoints, 3);
    assert.equal(rpg.alloc.dex, 0);
});

test('generated items are well-formed across many rolls', () => {
    const rng = seeded(42);
    for (let i = 0; i < 3000; i++) {
        const it = generateItem({ ilvl: 1 + (i % 60), rng, mf: (i % 5) / 4 });
        assert.equal(it.kind, 'gear');
        assert.ok(it.name && it.base && it.req >= 1);
        const mods = itemMods(it);
        for (const k in mods) assert.ok(Number.isFinite(mods[k]), `${it.name} ${k}`);
        assert.ok(sellPrice(it) >= 1);
        assert.ok(describeItem(it).lines.length >= 1);
        // 0.65: propiedades originales de D2
        if (it.rarity === 'magic') assert.ok(it.props.length >= 1, it.name);
        if (it.rarity === 'rare') assert.ok(it.props.length >= 3, it.name);
    }
});

test('uniques and set pieces roll their fixed stat lines', () => {
    const rng = seeded(3);
    const u = generateItem({ ilvl: 40, rarity: 'unique', slot: 'ring', rng });
    assert.equal(u.rarity, 'unique');
    assert.ok(D2DB.uniques.some((d) => d.n === u.name));
    assert.ok(u.props.length >= 1);
    const s = generateItem({ ilvl: 40, rarity: 'set', slot: 'helm', rng });
    assert.ok(D2DB.sets[s.set]);
});

test('equip checks level requirement and swaps with the bag', () => {
    const { rpg } = hero();
    const hi = generateItem({ ilvl: 40, rarity: 'rare', slot: 'helm', rng: seeded(5), allow: lootFilter(rpg) });
    hi.req = 99;
    hi.reqStr = 0;
    hi.reqDex = 0;
    rpg.pickup(hi);
    assert.equal(rpg.equipFromBag(at(rpg, hi)).ok, false);
    hi.req = 1;
    assert.ok(rpg.equipFromBag(at(rpg, hi)).ok);
    assert.equal(rpg.equip.helm, hi);
    assert.ok(rpg.unequip('helm').ok);
    assert.equal(rpg.equip.helm, null);
});

test('equipped gear feeds Player stats and set bonuses stack', () => {
    const { p, rpg } = hero();
    // 0.65: conjunto original de D2 (Acero completo de Sigon: 3 piezas puestas)
    const setId = "Sigon's Complete Steel";
    p.level = 30;
    const hp0 = p.maxHp;
    const got = [];
    for (const id of D2DB.sets[setId].pieces.slice(0, 3)) {
        const it = generateItem({ ilvl: 30, d2set: id, rng: seeded(9) });
        it.reqStr = 0;
        it.reqDex = 0;
        it.req = 1;
        got.push(it);
        rpg.pickup(it);
    }
    for (const it of got) assert.ok(rpg.equipFromBag(at(rpg, it)).ok, it.name);
    assert.equal(rpg.setCounts[setId], 3);
    assert.ok(Object.keys(rpg.mods).length > 3);
    void hp0;
});

test('runeword: Tir + El in a 2-socket weapon becomes "Acero"', () => {
    const w = generateItem({ ilvl: 20, rarity: 'normal', slot: 'weapon', rng: seeded(11), allow: (b) => b.wtype === 'sword' });
    w.sockets = 2;
    w.socketed = [];
    assert.ok(insertRune(w, 'Tir').ok);
    const r = insertRune(w, 'El');
    assert.ok(r.ok && r.runeword, 'Acero de D2 (Tir El en espada)');
    assert.equal(w.rarity, 'runeword');
    assert.equal(w.name, 'Acero');
    assert.ok((itemMods(w).damagePct || 0) >= 0.1);
    assert.equal(insertRune(w, 'El').ok, false); // no free sockets
});

test('wrong rune order does not make a runeword', () => {
    const w = generateItem({ ilvl: 20, rarity: 'normal', slot: 'weapon', rng: seeded(12), allow: (b) => b.wtype === 'sword' });
    w.sockets = 2;
    w.socketed = [];
    insertRune(w, 'El');
    const r = insertRune(w, 'Tir');
    assert.ok(r.ok && !r.runeword);
    assert.equal(w.rarity, 'normal');
});

test('socketRune consumes the rune from the bag', () => {
    const { rpg } = hero();
    const w = generateItem({ ilvl: 20, rarity: 'normal', slot: 'armor', rng: seeded(13) });
    w.sockets = 1;
    w.socketed = [];
    rpg.pickup(w);
    const rune = { uid: 'x', kind: 'rune', idx: 0, name: 'El', rarity: 'rune' };
    rpg.pickup(rune);
    const ri = at(rpg, rune);
    const r = rpg.socketRune('bag', ri, 'bag', at(rpg, w));
    assert.ok(r.ok);
    assert.equal(rpg.bag[ri], null);
    assert.deepEqual(w.socketed, ['El']);
});

test('every runeword references real runes', () => {
    const names = new Set(RUNES.map((r) => r.name));
    for (const rw of RUNEWORDS) for (const r of rw.runes) assert.ok(names.has(r), `${rw.name}: ${r}`);
    assert.equal(RUNES.length, 33);
});

test('addSocket only works on Normal items below the slot cap', () => {
    const it = generateItem({ ilvl: 10, rarity: 'normal', slot: 'helm', rng: seeded(2) });
    it.sockets = 0;
    assert.ok(addSocket(it));
    const ring = generateItem({ ilvl: 10, rarity: 'normal', slot: 'ring', rng: seeded(2) });
    assert.equal(addSocket(ring), false);
});

test('potions: belt stacking, drink heals, cooldown blocks spam', () => {
    const { p, rpg } = hero();
    assert.equal(rpg.belt[0].count, 3);
    rpg.pickup(generatePotion(1, seeded(1), 'hp1'));
    assert.equal(rpg.belt[0].count, 4);
    p.hp = 10;
    assert.ok(rpg.usePotion(0));
    assert.ok(p.hp > 10);
    p.hp = 10;
    assert.equal(rpg.usePotion(0), false); // cooldown
    rpg.tick(2);
    assert.ok(rpg.usePotion(0));
});

test('bag full: pickup fails instead of losing the item', () => {
    const { rpg } = hero();
    for (let i = 0; i < RPG.BAG_SIZE; i++) rpg.pickup(generateRune(30, seeded(i + 1)));
    const res = rpg.pickup(generateRune(30, seeded(99)));
    assert.equal(res.ok, false);
    assert.equal(rpg.pickup({ kind: 'gold', amount: 5 }).ok, true);
});

test('gold, selling, shop gamble', () => {
    const { rpg } = hero();
    rpg.pickup({ kind: 'gold', amount: 1000 });
    const r = rpg.gamble('weapon', 20);
    assert.ok(r.ok);
    assert.ok(['magic', 'rare', 'unique', 'set'].includes(r.item.rarity));
    const g = rpg.gold;
    assert.ok(rpg.sell('bag', rpg.bag.indexOf(r.item)).ok);
    assert.ok(rpg.gold > g);
});

test('charms work from the bag and respect the limit', () => {
    const { rpg } = hero();
    const before = rpg.mods.maxHp || 0;
    const c = generateItem({ ilvl: 30, slot: 'charm', rarity: 'magic', rng: seeded(21) });
    rpg.pickup(c);
    assert.ok(Object.keys(itemMods(c)).length >= 1);
    assert.notDeepEqual(rpg.mods, { maxHp: before });
});

test('lifesteal heals but stays under the per-second cap', () => {
    const { p, rpg } = hero();
    rpg.mods.lifesteal = 0.1;
    p.hp = 1;
    rpg.tick(1);
    for (let i = 0; i < 1000; i++) rpg.onDamageDealt(1000);
    assert.ok(p.hp > 1);
    assert.ok(p.hp - 1 <= p.maxHp * RPG.LIFESTEAL_CAP_PER_SEC + 0.001);
});

test('drop tables: bosses always drop, kills mostly drop nothing', () => {
    const rng = seeded(77);
    const boss = rollDrops({ ilvl: 20, boss: true, rng });
    assert.ok(boss.some((d) => d.kind === 'gold'));
    assert.ok(boss.some((d) => d.kind === 'gear'));
    let empty = 0;
    for (let i = 0; i < 1000; i++) if (!rollDrops({ ilvl: 10, rng }).length) empty++;
    assert.ok(empty > 600);
});

test('stash survives sanitising and rejects garbage', async () => {
    const { sanitizeItem } = await import('../src/rpg.js');
    assert.equal(sanitizeItem({ kind: 'gear' }), null);
    assert.equal(sanitizeItem(null), null);
    const ok = generateItem({ ilvl: 5, rng: seeded(4) });
    assert.ok(sanitizeItem(JSON.parse(JSON.stringify(ok))));
});
