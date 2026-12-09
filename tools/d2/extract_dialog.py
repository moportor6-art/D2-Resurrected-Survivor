"""0.85: diálogos del campamento del Acto I: textos en español (string.tbl) con su voz original (d2speech.mpq).

Salida: assets/d2/dialog/act1.json y assets/d2/speech/act1/<pnj>/<voz>.ogg (Opus mono).
  npcs.<id> = { name, greet: [voz], intro: {text, voice}, introCls: {sor: {...}}, gossip: [{text, voice}],
                q: { '1': { init|after|early|success|...: {text, voice} } } }
Las voces se sacan con smpq (StormLib): el lector propio no admite la compresión ADPCM de los WAV.

Uso: python3 extract_dialog.py <dir_mpq> <repo> [acto=1]
"""
import json
import os
import re
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from d2text import read_tbl, read_txt  # noqa: E402

NPCS = {'akara': 'Akara', 'kashya': 'Kashya', 'charsi': 'Charsi', 'gheed': 'Gheed', 'warriv': 'Warriv', 'cain': 'Cain'}
CLS = {'sor': 'Sor', 'ama': 'Ama', 'bar': 'Bar', 'nec': 'Nec', 'pal': 'Pal'}
# tipo de texto de misión → tipo de voz
STATE = {'Init': 'init', 'AfterInit': 'after', 'EarlyReturn': 'early', 'Successful': 'success', 'QuestSuccessful': 'success'}


def clean(t):
    """Quita el número de velocidad del principio y une las líneas partidas a mano (los párrafos se mantienen)."""
    t = re.sub(r'^\s*\d+\s*\n', '', t.replace('\r', ''))
    paras = [' '.join(x.strip() for x in p.split('\n') if x.strip()) for p in re.split(r'\n\s*\n', t)]
    return '\n'.join(p for p in paras if p)


def main():
    G, repo = os.path.abspath(sys.argv[1]).rstrip('/') + '/', sys.argv[2]
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
    T = {}
    for f in ['string', 'expansionstring', 'patchstring']:
        T.update(read_tbl(s.read('data\\local\\lng\\esp\\%s.tbl' % f)))
    snd = {r['Sound'].lower(): r['FileName'] for r in read_txt(s.read('data\\global\\excel\\sounds.txt')) if r.get('Sound')}
    act = int(sys.argv[3]) if len(sys.argv) > 3 else 1
    if act > 1:
        return act_generic(G, repo, act, s, T, snd)
    want = {}  # archivo dentro del MPQ → nombre de salida

    def voice(npc, name):
        f = snd.get('%s_%s' % (npc, name))
        if not f or f == 'none.wav':
            return None
        out = '%s/%s.ogg' % (npc, os.path.basename(f.replace('\\', '/'))[:-4].lower())
        want['data\\local\\sfx\\' + f] = out
        return out

    data = {}
    for npc, key in NPCS.items():
        d = {'name': T.get(key, key) if npc != 'cain' else 'Deckard Caín', 'greet': [], 'gossip': [], 'q': {}, 'introCls': {}}
        for g in ['greeting_1', 'greeting_2', 'greeting_3']:
            v = voice(npc, g)
            if v:
                d['greet'].append(v)
        for pre in (key, key + 'Act1'):  # Warriv: «WarrivAct1IntroGossip1»
            if pre + 'IntroGossip1' in T:
                d['intro'] = {'text': clean(T[pre + 'IntroGossip1']), 'voice': voice(npc, 'act1_intro')}
        for c, C in CLS.items():
            k = '%sIntro%sGossip1' % (key, C)
            if k not in T:
                k = '%sAct1Intro%sGossip1' % (key, C)
            if k in T:
                d['introCls'][c] = {'text': clean(T[k]), 'voice': voice(npc, 'act1_intro_' + c)}
        n = 1
        while '%sGossip%d' % (key, n) in T:
            d['gossip'].append({'text': clean(T['%sGossip%d' % (key, n)]), 'voice': voice(npc, 'act1_gossip_%d' % n)})
            n += 1
        for k, v in T.items():
            m = re.match(r'^A1Q([1-6])(QuestSuccessful|Successful|AfterInit|EarlyReturn|Init)(S?)(Scroll)?' + key + r'(Main|Alt)?$', k)
            if not m or m.group(5) == 'Alt':
                continue
            q, st = m.group(1), STATE[m.group(2)]
            # variantes de la misión 4 (con o sin el pergamino del árbol de Inifuss)
            tag = st + ('_scroll' if m.group(4) or m.group(3) else '')
            vname = 'act1_q%s_%s' % (q, tag)
            d['q'].setdefault(q, {})[tag] = {'text': clean(v), 'voice': voice(npc, vname) or voice(npc, 'act1_q%s_%s' % (q, st))}
        if npc == 'akara' and 'A1Q4InstructionsAkara' in T:
            d['q'].setdefault('4', {})['instructions'] = {'text': clean(T['A1Q4InstructionsAkara']), 'voice': voice(npc, 'act1_q4_instructions')}
        if npc == 'cain':
            for k, vn in [('A1Q4TragedyOfTristramCain', 'act1_q4_tragedy')]:
                if k in T:
                    d['q'].setdefault('4', {})['tragedy'] = {'text': clean(T[k]), 'voice': voice(npc, vn)}
        data[npc] = d
    save(G, repo, 1, data, want)


def act_generic(G, repo, act, s, T, snd):
    """Actos II y III: claves regulares. Texto «<Clave>Gossip<n>», «A<acto>Q<n><Estado><Clave>»; voz «<pnj>_act<acto>_...»."""
    want = {}

    def voice(npc, name):
        f = snd.get('%s_%s' % (npc, name))
        if not f or f == 'none.wav':
            return None
        out = '%s/%s.ogg' % (npc, os.path.basename(f.replace('\\', '/'))[:-4].lower())
        want['data\\local\\sfx\\' + f] = out
        return out

    A = 'act%d' % act
    data = {}
    for npc, (key, name, qkeys) in ACT_NPCS[act].items():
        d = {'name': name or T.get(key, key), 'greet': [], 'gossip': [], 'q': {}, 'introCls': {}}
        for g in ['greeting_1', 'greeting_2', 'greeting_3']:
            v = voice(npc, g)
            if v:
                d['greet'].append(v)
        cands = (key + 'IntroGossip1', key + 'ActIntroGossip1', '%sAct%dIntroGossip1' % (key, act), INTRO.get(npc + str(act), ''))
        ik = next((k for k in cands if k in T), None)  # Hratli: «ActIntro»; Acto V: «MalahAct5Intro»
        if ik:
            d['intro'] = {'text': clean(T[ik]), 'voice': voice(npc, A + '_intro')}
        for c, C in CLS.items():
            k = '%sIntro%sGossip1' % (key, C)
            if k not in T:
                k = '%sActIntro%sGossip1' % (key, C)
            if k not in T:
                k = '%sAct%dIntro%sGossip1' % (key, act, C)
            if k in T:
                d['introCls'][c] = {'text': clean(T[k]), 'voice': voice(npc, '%s_intro_%s' % (A, c))}
        n = 1
        while '%sGossip%d' % (key, n) in T:
            d['gossip'].append({'text': clean(T['%sGossip%d' % (key, n)]), 'voice': voice(npc, '%s_gossip_%d' % (A, n))})
            n += 1
        for k, v in T.items():
            m = re.match(r'^A%dQ([1-6])(QuestSuccessful|Successful|AfterInit|EarlyReturn|Init)(Cap|Cube|Scroll|Stave|Staff|Brain|Eye|Flail|Heart|\d|FoundAnya)?(%s)$' % (act, '|'.join(qkeys)), k)
            if not m:
                continue
            q, st, var = m.group(1), STATE[m.group(2)], (m.group(3) or '').lower()
            tag = st + ('_' + var if var and var != 'staff' else '')
            names = [tag, tag.replace('_', ''), st, st + 'ful', st + '_reward']  # cain_act3_q2_earlybrain, _successful…
            vo = next((v2 for v2 in (voice(npc, '%s_q%s_%s' % (A, q, n2)) for n2 in names) if v2), None)
            d['q'].setdefault(q, {})[tag] = {'text': clean(v), 'voice': vo}
        data[npc] = d
    save(G, repo, act, data, want)


# pnj: (clave de texto, nombre, claves en las misiones)
ACT_NPCS = {
    2: {'atma': ('Atma', None, ['Atma']), 'greiz': ('Griez', 'Greiz', ['Greiz', 'Griez']), 'elzix': ('Elzix', None, ['Elzix']),
        'drognan': ('Drognan', None, ['Drognan']), 'lysander': ('Lysander', None, ['Lysander']), 'fara': ('Fara', None, ['Fara']),
        'meshif': ('Meshif', None, ['Meshif']), 'geglash': ('Geglash', None, ['Geglash']), 'jerhyn': ('Jerhyn', None, ['Jerhyn']),
        'warriv': ('WarrivAct2', 'Warriv', ['WarrivAct2']), 'cain': ('CainAct2', 'Deckard Caín', ['Cain'])},
    3: {'ormus': ('Ormus', None, ['Ormus']), 'alkor': ('Alkor', None, ['Alkor']), 'asheara': ('Asheara', None, ['Asheara']),
        'hratli': ('Hratli', None, ['Hratli']), 'natalya': ('Natalya', None, ['Natalya']), 'meshif': ('MeshifAct3', 'Meshif', ['MeshifAct3']),
        'cain': ('CainAct3', 'Deckard Caín', ['CainAct3', 'Cain'])},
    4: {'tyrael': ('TyraelAct4', 'Tyrael', ['Tyrael']), 'cain': ('CainAct4', 'Deckard Caín', ['Cain']),
        'halbu': ('Halbu', None, ['Halbu']), 'jamella': ('Jamella', None, ['Jamella'])},
    5: {'larzuk': ('Larzuk', None, ['Larzuk']), 'malah': ('Malah', None, ['Malah']), 'anya': ('Anya', None, ['Anya']),
        'nihlathak': ('Nihlathak', None, ['Nihlathak']), 'qualkehk': ('QualKehk', 'Qual-Kehk', ['QualKehk']),
        'cain': ('CainAct5', 'Deckard Caín', ['Cain']), 'tyrael': ('TyraelAct5', 'Tyrael', ['Tyrael'])},
}
# claves de presentación que no siguen el patrón
INTRO = {'tyrael4': 'TyraelActIntroGossip1'}


def save(G, repo, act, data, want):
    # voces: smpq las saca y ffmpeg las pasa a Opus mono
    out_dir = os.path.join(repo, 'assets', 'd2', 'speech', 'act%d' % act)
    with tempfile.TemporaryDirectory() as tmp:
        for name in want:  # de uno en uno: un nombre que falte hace fallar al lote entero
            # el Acto V está en el MPQ de voces de la expansión
            for mpq in ('d2speech.mpq', 'd2xtalk.mpq'):
                subprocess.run(['smpq', '-x', G + mpq, name], cwd=tmp, capture_output=True)
        ok = 0
        for src, dst in want.items():
            p = os.path.join(tmp, src.replace('\\', '/'))
            if not os.path.exists(p):  # mayúsculas distintas en el MPQ
                low = src.replace('\\', '/').lower()
                for root, _, files in os.walk(tmp):
                    for f in files:
                        if os.path.join(root, f)[len(tmp) + 1:].lower() == low:
                            p = os.path.join(root, f)
            if not os.path.exists(p):
                print('  sin voz', src)
                continue
            o = os.path.join(out_dir, dst)
            os.makedirs(os.path.dirname(o), exist_ok=True)
            subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', p, '-ac', '1', '-c:a', 'libopus', '-b:a', '28k', o], check=True)
            ok += 1
    # quita referencias a voces que no se pudieron sacar
    def fix(e):
        if e and e.get('voice') and not os.path.exists(os.path.join(out_dir, e['voice'])):
            e['voice'] = None
    for d in data.values():
        d['greet'] = [g for g in d['greet'] if os.path.exists(os.path.join(out_dir, g))]
        fix(d.get('intro'))
        for e in list(d['introCls'].values()) + d['gossip'] + [e for q in d['q'].values() for e in q.values()]:
            fix(e)
    od = os.path.join(repo, 'assets', 'd2', 'dialog')
    os.makedirs(od, exist_ok=True)
    with open(os.path.join(od, 'act%d.json' % act), 'w') as f:
        json.dump({'npcs': data}, f, ensure_ascii=False, indent=1)
    print('voces', ok, '/', len(want), {k: (len(v['gossip']), sorted(v['q'])) for k, v in data.items()})


if __name__ == '__main__':
    main()
