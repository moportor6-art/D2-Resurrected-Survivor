"""0.93: valores de D2 para la dificultad original del modo Historia.

Salida: assets/d2/data/story_stats.json
  lvl   = MonLvl.txt (columnas L-*, las de Lord of Destruction): {hp, dm, ac, th, xp}: [normal, pesadilla, infierno][nivel]
  mon   = por monstruo del juego: valores en % de monstats.txt (vida mín/máx, daño, defensa, acierto, experiencia) por dificultad
          y, para los jefes con fila propia (Andariel, Duriel…), su nivel por dificultad
  areas = nivel de los monstruos de cada área de la Historia (Levels.txt, MonLvl1Ex/2Ex/3Ex)
  exp   = experiencia acumulada de D2 por nivel (experience.txt, columna de la Amazona: es igual para todas)

Uso: python3 extract_story_stats.py <dir_mpq> <repo>
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from d2text import read_txt  # noqa: E402

# monstruo del juego → fila de monstats.txt (la primera variante de su familia)
MON = {
    'fallen': 'fallen1', 'shaman': 'fallenshaman1', 'zombie': 'zombie1', 'quill': 'quillrat1', 'crow': 'foulcrow1',
    'hunter': 'corruptrogue1', 'archer': 'cr_archer1', 'skeleton': 'skeleton1', 'skarcher': 'skmage_fire1',
    'ghost': 'wraith1', 'goat': 'goatman1', 'brute': 'brute1',
    'leaper': 'sandleaper1', 'huntress': 'cr_lancer1', 'vulture': 'vulture1', 'scarab': 'scarab1', 'maggot': 'sandmaggot1',
    'swarm': 'swarm1', 'raider': 'sandraider1', 'mummy': 'mummy1', 'unraveler': 'unraveler1', 'viper': 'clawviper1',
    'bat': 'batdemon1', 'vampire': 'vampire1', 'blunder': 'blunderbore1',
    'jhunter': 'bighead1', 'mosquito': 'mosquito1', 'thorn': 'thornhulk1', 'fetish': 'fetish1', 'blow': 'fetishblow1',
    'fshaman': 'fetishshaman1', 'frog': 'frogdemon1', 'wisp': 'willowisp1', 'zealot': 'zealot1', 'cantor': 'cantor1',
    'spider': 'arach1', 'bonefetish': 'fetish4',
    'vile': 'vilemother1', 'finger': 'fingermage1', 'regurg': 'regurgitator1', 'doom': 'doomknight1', 'venom': 'megademon1',
    'minion': 'minion1', 'mauler': 'deathmauler1', 'overseer': 'overseer1', 'imp': 'imp1', 'siege': 'siegebeast1',
    'horror': 'frozenhorror1', 'succubus': 'succubus1', 'bloodlord': 'bloodlord1', 'yeti': 'snowyeti1', 'horde': 'reanimatedhorde1',
    'defiler': 'putriddefiler1', 'witch': 'succubuswitch1',
    # jefes con fila propia
    'b_andariel': 'andariel', 'b_duriel': 'duriel', 'b_mephisto': 'mephisto', 'b_radament': 'radament', 'b_summoner': 'summoner',
    'b_bloodraven': 'bloodraven', 'b_smith': 'smith', 'b_griswold': 'griswold', 'b_coldworm': 'maggotqueen1',
    'b_council': 'councilmember1', 'b_diablo': 'diablo', 'b_izual': 'izual', 'b_baal': 'baalcrab', 'b_hephasto': 'hephasto',
    'b_shenk': 'overseer1', 'b_nihlathak': 'nihlathakboss', 'b_talic': 'ancientbarb1', 'b_madawc': 'ancientbarb2', 'b_korlic': 'ancientbarb3',
}
# área de la Historia → nombre en Levels.txt (columna Name o LevelName)
AREAS = {
    'den': 'Act 1 - Cave 1', 'bloodmoor': 'Act 1 - Wilderness 1', 'coldplains': 'Act 1 - Wilderness 2', 'stony': 'Act 1 - Wilderness 3',
    'darkwood': 'Act 1 - Wilderness 4', 'marsh': 'Act 1 - Wilderness 5', 'tamoe': 'Act 1 - Wilderness 6', 'burial': 'Act 1 - Graveyard',
    'tower': 'Tower Cellar Level 5', 'barracks': 'Act 1 - Barracks', 'catacombs': 'Act 1 - Catacombs 2', 'lair': 'Act 1 - Catacombs 4',
    'tristram': 'Act 1 - Tristram',
    'rockywaste': 'Act 2 - Desert 1', 'dryhills': 'Act 2 - Desert 2', 'faroasis': 'Act 2 - Desert 3', 'lostcity': 'Act 2 - Desert 4',
    'valley': 'Valley of Snakes', 'canyon': 'Canyon of the Magi', 'sewers': 'Act 2 - Sewer 1 C',
    'harem': 'Harem Level 2', 'cellar': 'Act 2 - Basement 3', 'halls': 'Halls of the Dead Level 3', 'maggot': 'Maggot Lair Level 3',
    'viper': 'Claw Viper Temple Level 2', 'truetomb': 'Act 2 - Tomb Tal 1', 'duriel': "Duriel's Lair", 'sanctuary': 'Act 2 - Arcane',
    'spiderforest': 'Act 3 - Jungle 1', 'greatmarsh': 'Act 3 - Jungle 2', 'flayerjungle': 'Act 3 - Jungle 3', 'lowerkurast': 'Act 3 - Kurast 1',
    'bazaar': 'Act 3 - Kurast 2', 'upperkurast': 'Act 3 - Kurast 3', 'causeway': 'Kurast Causeway', 'travincal': 'Act 3 - Travincal',
    'spidercav': 'Act 3 - Spider 2', 'flayerdun': 'Flayer Dungeon Level 3', 'ksewer': 'Act 3 - Sewer 2', 'temple': 'Act 3 - Temple 1',
    'durance': 'Act 3 - Mephisto 2', 'mephisto': 'Act 3 - Mephisto 3',
    'steppes': 'Outer Steppes', 'plains': 'Plains of Despair', 'damned': 'City of the Damned', 'river': 'River of Flame',
    'chaos': 'Chaos Sanctuary', 'foothills': 'Bloody Foothills', 'highlands': 'Act 5 - Barricade 1', 'plateau': 'Arreat Plateau',
    'tundra': 'Act 5 - Barricade Snow', 'ancients': 'Act 5 - Ice Cave 3', 'anya': 'Act 5 - Ice Cave 1A', 'nihl': 'Halls of Vaught',
    'summit': 'Act 5 - Mountain Top', 'throne': 'Throne of Destruction', 'wstone': 'The Worldstone Chamber',
    # 0.99.10: calabozos y niveles intermedios
    'jail': 'Act 1 - Jail 1', 'cathedral': 'Act 1 - Cathedral', 'catacombs2': 'Act 1 - Catacombs 3', 'halls2': 'Halls of the Dead Level 3',
    'maggot2': 'Maggot Lair Level 3', 'flayerdun2': 'Flayer Dungeon Level 3', 'ksewer2': 'Act 3 - Sewer 2', 'durance2': 'Act 3 - Mephisto 2',
    'ntemple': 'Act 5 - Temple Entrance', 'anguish': 'Halls of Anguish', 'pain': 'Act 5 - Temple 2', 'keep1': 'The Worldstone Keep Level 1',
    'keep2': 'The Worldstone Keep Level 2', 'keep3': 'The Worldstone Keep Level 3', 'cow': 'Moo Moo Farm',
}


def num(r, k):
    try:
        return int(r.get(k) or 0)
    except ValueError:
        return 0


def main():
    G, repo = os.path.abspath(sys.argv[1]).rstrip('/') + '/', sys.argv[2]
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
    X = lambda n: read_txt(s.read('data\\global\\excel\\%s.txt' % n))
    lvl = {k: [[0] * 111 for _ in range(3)] for k in ('hp', 'dm', 'ac', 'th', 'xp')}
    for r in X('MonLvl'):
        L = num(r, 'Level')
        if not 0 < L <= 110:
            continue
        for k, col in (('hp', 'HP'), ('dm', 'DM'), ('ac', 'AC'), ('th', 'TH'), ('xp', 'XP')):
            for d, suf in enumerate(['', '(N)', '(H)']):
                lvl[k][d][L] = num(r, 'L-' + col + suf)
    ms = {r['Id']: r for r in X('monstats')}
    mon = {}
    for key, mid in MON.items():
        r = ms.get(mid)
        if not r:
            print('  sin fila', key, mid)
            continue
        D = ['', '(N)', '(H)']
        mon[key] = {
            'hp': [[num(r, 'minHP' if not d else 'MinHP' + d), num(r, 'maxHP' if not d else 'MaxHP' + d)] for d in D],
            'dm': [[num(r, 'A1MinD' + d), num(r, 'A1MaxD' + d)] for d in D],
            'ac': [num(r, 'AC' + d) for d in D],
            'th': [num(r, 'A1TH' + d) for d in D],
            'xp': [num(r, 'Exp' + d) for d in D],
            'lvl': [num(r, 'Level' + d) for d in D],
        }
    areas = {}
    lv = {}
    for r in X('Levels'):  # por Name o por LevelName (el nombre en inglés)
        lv.setdefault(r['Name'], r)
        lv.setdefault(r.get('LevelName') or '', r)
    for a, name in AREAS.items():
        r = lv.get(name)
        if not r:
            print('  sin nivel', a, name)
            continue
        areas[a] = [num(r, 'MonLvl1Ex'), num(r, 'MonLvl2Ex'), num(r, 'MonLvl3Ex')]
    exp = [num(r, 'Amazon') for r in X('experience') if r.get('Level', '').isdigit()]
    out = os.path.join(repo, 'assets', 'd2', 'data')
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, 'story_stats.json'), 'w') as f:
        json.dump({'lvl': lvl, 'mon': mon, 'areas': areas, 'exp': exp}, f, separators=(',', ':'))
    print('monstruos', len(mon), 'áreas', len(areas), 'niveles de exp', len(exp))


if __name__ == '__main__':
    main()
