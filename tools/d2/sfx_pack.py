"""Convierte los WAV de D2 elegidos a OGG (mono) y crea assets/d2/sfx/sfx.json.

Uso: python3 sfx_pack.py <carpeta_extraida (data/global/sfx)> <salida>
Los WAV se sacan antes con: smpq -x -L lista.txt d2sfx.mpq / d2exp.mpq
"""
import fnmatch
import json
import os
import subprocess
import sys

# evento -> patrones (rutas en minúsculas relativas a data/global/sfx)
EVENTS = {
    'levelup': ['cursor/levelup.wav'],
    'button': ['cursor/button.wav'],
    'window': ['cursor/windowopen.wav'],
    'point': ['cursor/select.wav'],
    'auto_on': ['cursor/levelup.wav'],
    'auto_off': ['cursor/hostile.wav'],
    'potion': ['item/potiondrink.wav'],
    'potion_ui': ['item/potionui.wav'],
    'gold': ['item/gold.wav'],
    'pickup': ['cursor/pickup.wav'],
    'swing': ['combat/weapon/one hand swing small0*.wav'],
    'swing_big': ['combat/weapon/two hand swing large0*.wav'],
    'bow': ['combat/weapon/bow*.wav'],
    'hit_sword': ['combat/impact/sword*.wav'],
    'hit_blunt': ['combat/impact/blunt*.wav', 'combat/impact/blow*.wav'],
    'hit_claw': ['combat/impact/claw*.wav'],
    'hit_arrow': ['combat/impact/arrow*.wav'],
    'firebolt': ['skill/sorceress/firebolt*.wav'],
    'fire_hit': ['combat/impact/singe*.wav'],
    'explode': ['combat/explosion/explosionsmall*.wav'],
    'teeth': ['skill/necromancer/teethlaunch*.wav'],
    'raise': ['skill/necromancer/skeletonraise*.wav'],
    'might': ['skill/paladin/might.wav'],
    'wolf_summon': ['skill/druid/summon.wav'],
    'wolf_attack': ['monster/druidwolf/attack*.wav'],
    'trap': ['skill/assassin/summon.wav'],
    'devastate': ['combat/impact/double*.wav'],
    'zap': ['skill/sorceress/lightning*.wav'],
    'zap_hit': ['combat/impact/zap*.wav', 'combat/impact/static*.wav'],
    'firecast': ['skill/sorceress/firecast.wav', 'skill/druid/firecasta.wav', 'skill/druid/firecastb.wav'],
    'fireball': ['skill/sorceress/fireball*.wav'],
    'icebolt': ['skill/sorceress/icebolt*.wav'],
    'cold_hit': ['combat/impact/coldimpact*.wav', 'combat/impact/cold*.wav'],
    'pois_hit': ['combat/impact/green*.wav', 'combat/impact/goohit*.wav'],
    'holybolt': ['skill/paladin/holybolt*.wav'],
    'hammer': ['skill/paladin/hammerlaunch*.wav'],
    'howl': ['skill/barbarian/howl*.wav'],
    'warcry': ['skill/barbarian/warcry*.wav', 'skill/barbarian/shout*.wav'],
    'windcast': ['skill/druid/windcast.wav', 'skill/druid/tornado.wav'],
    'cloak': ['skill/assassin/cloak.wav'],
    'curse': ['skill/necromancer/cursecast.wav'],
    'learn': ['cursor/levelup.wav'],
}
CLASS_DIRS = {'ba': 'barbarian', 'am': 'amazon', 'so': 'sorceress', 'ne': 'necromancer',
              'pa': 'paladin', 'ai': 'assassin', 'dz': 'druid'}
for tok, d in CLASS_DIRS.items():
    EVENTS['hurt_' + tok] = ['combat/player/%s/gethit*.wav' % d, 'combat/player/%s/soft*.wav' % d,
                             'combat/player/%s/hard*.wav' % d]
    EVENTS['death_' + tok] = ['combat/player/%s/death*.wav' % d]
MONSTER_DIRS = {'fa': 'fallen', 'fs': 'fallenshaman', 'zm': 'zombie', 'sk': 'skeleton',
                'si': 'spikefiend', 'cr': 'corrupt', 'bh': 'yeti', 'an': 'andariel',
                # Acto I (0.4)
                'bk': 'hawk', 'wr': 'wraith', 'gm': 'goatman', 'ye': 'yeti', 'gz': 'zombie',
                '5p': 'smith', 'ca': 'corrupt', 'sa': 'skeleton'}
EVENTS['portal'] = ['object/portalopen.wav']
EVENTS['raiseundead'] = ['monster/bloodraven/raiseundead.wav']
EVENTS['champion'] = ['monster/fallen/neutral*.wav', 'monster/fallen/attack*.wav']
for tok, d in MONSTER_DIRS.items():
    EVENTS['mdeath_' + tok] = ['monster/%s/death*.wav' % d, 'monster/%s/die*.wav' % d]
    EVENTS['mhit_' + tok] = ['monster/%s/gethit*.wav' % d]
    EVENTS['mattack_' + tok] = ['monster/%s/attack*.wav' % d, 'monster/%s/roar*.wav' % d]

# 0.6.1: sonidos de caída de objetos (como en D2)
for ev, f in {'flippy': 'flippy', 'drop_sword': 'sword', 'drop_bigmetal': 'largemetalweapon', 'drop_smallmetal': 'smallmetalweapon',
              'drop_bow': 'bow', 'drop_xbow': 'xbow', 'drop_staff': 'staff', 'drop_wand': 'wand', 'drop_javelin': 'javelins',
              'drop_lightarmor': 'lightarmor', 'drop_chainarmor': 'chainarmor', 'drop_platearmor': 'platearmor',
              'drop_helm': 'helm', 'drop_cap': 'cap', 'drop_woodshield': 'woodshield', 'drop_metalshield': 'metalshield',
              'drop_gloves': 'gloves', 'drop_glovesmetal': 'glovesmetal', 'drop_boots': 'boots', 'drop_bootsmetal': 'bootsmetal',
              'drop_belt': 'belt', 'drop_ring': 'ring', 'drop_amulet': 'amulet', 'drop_potion': 'potionui', 'drop_gem': 'gem',
              'drop_skull': 'skull', 'drop_rare': 'rare', 'drop_gold': 'gold', 'drop_rune': 'rune', 'drop_charm': 'charm',
              'drop_jewel': 'jewel', 'drop_head': 'head'}.items():
    EVENTS[ev] = ['item/%s.wav' % f]
MAX_VARIANTS = 4


def main():
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    allf = {}
    for root, _, files in os.walk(src):
        for f in files:
            if f.lower().endswith('.wav'):
                full = os.path.join(root, f)
                allf[os.path.relpath(full, src).replace('\\', '/').lower()] = full
    manifest = {}
    for ev, pats in EVENTS.items():
        hits = []
        for p in pats:
            hits += sorted(k for k in allf if fnmatch.fnmatch(k, p))
        hits = list(dict.fromkeys(hits))[:MAX_VARIANTS]
        names = []
        for i, k in enumerate(hits):
            name = '%s_%d.ogg' % (ev, i)
            dst = os.path.join(out, name)
            if not os.path.exists(dst):
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', allf[k], '-ac', '1', '-ar', '22050',
                                '-c:a', 'libvorbis', '-q:a', '3', dst], check=True)
            names.append(name)
        if names:
            manifest[ev] = names
        else:
            print('sin sonido:', ev)
    with open(os.path.join(out, 'sfx.json'), 'w') as f:
        json.dump(manifest, f, indent=0)
    print(len(manifest), 'eventos')


if __name__ == '__main__':
    main()
