"""0.85: calabozos como D2: salas prefabricadas (LvlPrest.txt) encajadas en una rejilla según sus salidas N/S/E/O.

Árbol aleatorio de salas desde la entrada («Prev»); la sala más lejana es la especial (p. ej. la de Cadáver
Ensangrentado en la Guarida del Mal). Comprueba con la colisión que se puede ir andando de la entrada a la especial.
N = celdas con y menor, S = y mayor, E = x mayor, O = x menor (las salas miden 25 y comparten borde: paso 24).

Uso: python3 make_maze.py <dir_mpq> <salida> <nombre> <tipo: cave> <salas> [semilla]
"""
import json
import os
import random
import sys
from collections import deque

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
from d2text import read_txt  # noqa: E402
import render_ds1  # noqa: E402

DIRS = {'N': (0, -1), 'S': (0, 1), 'E': (1, 0), 'W': (-1, 0)}
OPP = {'N': 'S', 'S': 'N', 'E': 'W', 'W': 'E'}
ORDER = 'NSEW'
KINDS = {
    # tipo: prefijo en LvlPrest, sala de entrada, salas especiales (las hojas más lejanas), paso en celdas (x, y)
    'cave': dict(pre='Act 1 - Cave ', start='Prev ', ends=['Den Of Evil '], step=(24, 24)),
    'crypt': dict(pre='Act 1 - Crypt ', start='Prev ', ends=['Next '], step=(8, 8)),
    'barracks': dict(pre='Act 1 - Barracks ', start='Court Connect', ends=['Forge ', 'Next '], step=(10, 14), start_dirs='NEW'),
    'catacombs': dict(pre='Act 1 - Catacombs ', start='Prev ', ends=['Next '], step=(12, 12), start_multi=True),
    # 0.9: las Cloacas de Lut Gholein (las salas de entrada y especiales solo tienen salida E u O)
    'sewer': dict(pre='Act 2 - Sewer ', start='Prev ', ends=["Radament's Lair "], step=(12, 12), start_dirs='EW', end_dirs='EW', act=2),
    # Salas de la Muerte (cofre del Cubo Horádrico) y Tumbas de Tal Rasha: la entrada es una sala normal
    'tomb': dict(pre='Act 2 - Tomb ', start='Prev ', ends=['Cube '], step=(15, 15), act=2),
    'talrasha': dict(pre='Act 2 - Tomb ', start='Prev ', ends=['Talrasha '], step=(15, 15), act=2),
    'falsetomb': dict(pre='Act 2 - Tomb ', start='Prev ', ends=['Treasure '], step=(15, 15), act=2),
    # Cubil de Gusanos: Coldworm el Excavador guarda el cofre del bastón (sala «Tight Spot», solo con salida S)
    # Santuario Arcano: pasarelas sobre el vacío; el Invocador al final de un brazo
    'arcane': dict(pre='Act 2 - Arcane ', start='Prev ', ends=['Summoner '], step=(12, 12), act=2, close=3),  # escaleras en zigzag
    # Acto III: Mazmorra de los desolladores (cerebro de Khalim), Cloacas de Kurast (corazón) y la Durance del Odio
    'dungeon3': dict(pre='Act 3 - Dungeon ', start='Prev ', ends=['Next '], step=(14, 14), act=3),
    'sewer3': dict(pre='Act 3 - Sewer ', start='Prev ', ends=['Chest '], step=(12, 12), act=3),
    'durance': dict(pre='Act 3 - Mephisto ', start='Prev ', ends=['Next '], step=(12, 12), act=3),
    # 0.99.10: Prisión del Monasterio (Acto I) y Fortaleza de la Piedra del Mundo (Acto V)
    'jail': dict(pre='Act 1 - Jail ', start='Prev ', ends=['Next '], step=(12, 12)),
    'keep': dict(pre='Act 5 - Baal ', start='Prev ', ends=['Next '], step=(16, 16), act=5),
    'maggot': dict(pre='Act 2 - Lair ', start='Prev ', ends=['Tight Spot '], step=(10, 10), end_dirs='S', act=2, close=2),
}


def presets(s):
    P = {}
    for r in read_txt(s.read('data\\global\\excel\\LvlPrest.txt')):
        fs = [r.get('File%d' % i) for i in range(1, 7) if r.get('File%d' % i) not in (None, '', '0')]
        if fs:
            P[r['Name'].rstrip()] = fs  # «Act 2 - Sewer E » lleva un espacio al final
    return P


def layout(n, rng, span=2, start_dirs='NSEW', ends=1, end_dirs='NSEW'):
    """Árbol de n salas en una rejilla, creciendo desde (0,0). Devuelve {pos: set(salidas)} y las hojas más lejanas."""
    rooms = {(0, 0): set()}
    dist = {(0, 0): 0}
    while len(rooms) < n:
        # crece preferentemente desde salas con pocas salidas (pasillos largos, como D2)
        cand = []
        for p, ex in rooms.items():
            for d, (dx, dy) in DIRS.items():
                q = (p[0] + dx, p[1] + dy)
                if p == (0, 0) and d not in start_dirs:
                    continue
                if q not in rooms and not (p == (0, 0) and ex) and max(abs(q[0]), abs(q[1])) <= span:  # la entrada: una salida
                    cand.append((p, d, q))
        p, d, q = rng.choice(cand)
        rooms[p].add(d)
        rooms[q] = {OPP[d]}
        dist[q] = dist[p] + 1
    leaves = sorted((p for p, ex in rooms.items() if len(ex) == 1 and p != (0, 0) and ex <= set(end_dirs)), key=lambda p: -dist[p])
    return rooms, leaves[:ends]


def close_gaps(meta, n):
    """Los túneles del Cubil de Gusanos quedan cortados por líneas de una subcelda en los giros: cierre morfológico
    (dilata y erosiona lo libre n veces) para unirlos sin abrir las paredes gruesas."""
    import numpy as np
    F = np.array([[c == '0' for c in r] for r in meta['coll']['rows']])
    D = F.copy()
    for _ in range(n):
        P = np.pad(D, 1)
        D = P[1:-1, 1:-1] | P[:-2, 1:-1] | P[2:, 1:-1] | P[1:-1, :-2] | P[1:-1, 2:] | P[:-2, :-2] | P[2:, 2:] | P[:-2, 2:] | P[2:, :-2]
    for _ in range(n):
        P = np.pad(D, 1, constant_values=True)
        D = P[1:-1, 1:-1] & P[:-2, 1:-1] & P[2:, 1:-1] & P[1:-1, :-2] & P[1:-1, 2:] & P[:-2, :-2] & P[2:, 2:] & P[:-2, 2:] & P[2:, :-2]
    F = F | D
    meta['coll']['rows'] = [''.join('0' if v else '1' for v in r) for r in F]


def main():
    G, out, name, kind, n = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5])
    seed = int(sys.argv[6]) if len(sys.argv) > 6 else 1
    G = G.rstrip('/') + '/'
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
    P = presets(s)
    K = KINDS[kind]
    pre, sx, sy = K['pre'], K['step'][0], K['step'][1]
    rng = random.Random(seed)
    for _ in range(200):  # hasta que salgan tantas hojas como salas especiales
        rooms, ends = layout(n, rng, start_dirs=K.get('start_dirs', 'NSEW'), ends=len(K['ends']), end_dirs=K.get('end_dirs', 'NSEW'))
        if len(ends) == len(K['ends']):
            break
    minx = min(p[0] for p in rooms)
    miny = min(p[1] for p in rooms)
    parts = []
    special = {}
    for p, ex in rooms.items():
        code = ''.join(d for d in ORDER if d in ex)
        if p == (0, 0):
            if K['start'] == 'Court Connect':  # el patio del Cuartel: un archivo por dirección de salida
                files = [f for f in P[pre + 'Court Connect'] if f.split('/')[-1].startswith('Court' + code)]
            else:
                files = P.get(pre + K['start'] + code) or P.get(pre + K['start'] + 'NSEW') or P[pre + code]
        elif p in ends:
            tag = K['ends'][ends.index(p)].strip()
            special[tag] = p
            files = P.get(pre + K['ends'][ends.index(p)] + code) or P[pre + K['ends'][ends.index(p)] + K['end_code']]
        else:
            key = pre + ('Theme ' if rng.random() < 0.2 and (pre + 'Theme ' + code) in P else '') + code
            files = P[key]
        f = 'data\\global\\tiles\\' + rng.choice(files).replace('/', '\\')
        parts.append((f, (p[0] - minx) * sx, (p[1] - miny) * sy))
        print(p, code, f.split('\\')[-1])
    cell = lambda p: [(p[0] - minx) * sx + sx // 2, (p[1] - miny) * sy + sy // 2]
    start = cell((0, 0))
    endc = cell(ends[0])
    render_ds1.render(s, parts, out, name, K.get('act', 1), extra={'start': start, 'end': endc, 'rooms': len(rooms),
                                                       'special': {k: cell(v) for k, v in special.items()}})
    # ¿se llega andando de la entrada a la sala especial?
    meta = json.load(open(os.path.join(out, name + '.json')))
    if K.get('close'):
        close_gaps(meta, K['close'])
        json.dump(meta, open(os.path.join(out, name + '.json'), 'w'), separators=(',', ':'))
    rows = meta['coll']['rows']
    free = lambda x, y: 0 <= y < len(rows) and 0 <= x < len(rows[0]) and rows[y][x] == '0'
    near = lambda c: next(((c[0] * 5 + dx, c[1] * 5 + dy) for r in range(40) for dx in range(-r, r + 1) for dy in range(-r, r + 1) if free(c[0] * 5 + dx, c[1] * 5 + dy)), None)
    a, b = near(start), near(endc)
    seen = {a}
    dq = deque([a])
    while dq:
        x, y = dq.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            q = (x + dx, y + dy)
            if q not in seen and free(*q):
                seen.add(q)
                dq.append(q)
    print('conectado' if b in seen else 'NO CONECTADO', 'libres alcanzables', len(seen))


if __name__ == '__main__':
    main()
