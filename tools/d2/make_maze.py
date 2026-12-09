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
    # tipo: (prefijo en LvlPrest, sala de entrada, sala especial, paso)
    'cave': ('Act 1 - Cave ', 'Prev ', 'Den Of Evil ', 24),
}


def presets(s):
    P = {}
    for r in read_txt(s.read('data\\global\\excel\\LvlPrest.txt')):
        fs = [r.get('File%d' % i) for i in range(1, 7) if r.get('File%d' % i) not in (None, '', '0')]
        if fs:
            P[r['Name']] = fs
    return P


def layout(n, rng, span=2):
    """Árbol de n salas en una rejilla, creciendo desde (0,0). Devuelve {pos: set(salidas)} y la sala más lejana."""
    rooms = {(0, 0): set()}
    dist = {(0, 0): 0}
    while len(rooms) < n:
        # crece preferentemente desde salas con pocas salidas (pasillos largos, como D2)
        cand = []
        for p, ex in rooms.items():
            for d, (dx, dy) in DIRS.items():
                q = (p[0] + dx, p[1] + dy)
                if q not in rooms and not (p == (0, 0) and ex) and max(abs(q[0]), abs(q[1])) <= span:  # la entrada: una salida
                    cand.append((p, d, q))
        p, d, q = rng.choice(cand)
        rooms[p].add(d)
        rooms[q] = {OPP[d]}
        dist[q] = dist[p] + 1
    leaves = [p for p, ex in rooms.items() if len(ex) == 1 and p != (0, 0)]
    end = max(leaves, key=lambda p: dist[p])
    return rooms, end


def main():
    G, out, name, kind, n = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5])
    seed = int(sys.argv[6]) if len(sys.argv) > 6 else 1
    G = G.rstrip('/') + '/'
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
    P = presets(s)
    pre, start_n, spec_n, step = KINDS[kind]
    rng = random.Random(seed)
    rooms, end = layout(n, rng)
    minx = min(p[0] for p in rooms)
    miny = min(p[1] for p in rooms)
    parts = []
    for p, ex in rooms.items():
        code = ''.join(d for d in ORDER if d in ex)
        if p == (0, 0):
            key = pre + start_n + code
        elif p == end:
            key = pre + spec_n + code
        else:
            key = pre + ('Theme ' if rng.random() < 0.2 and (pre + 'Theme ' + code) in P else '') + code
        files = P[key]
        f = 'data\\global\\tiles\\' + rng.choice(files).replace('/', '\\')
        parts.append((f, (p[0] - minx) * step, (p[1] - miny) * step))
        print(p, key, f.split('\\')[-1])
    start = ((0 - minx) * step + 12, (0 - miny) * step + 12)
    endc = ((end[0] - minx) * step + 12, (end[1] - miny) * step + 12)
    render_ds1.render(s, parts, out, name, 1, extra={'start': list(start), 'end': list(endc), 'rooms': len(rooms)})
    # ¿se llega andando de la entrada a la sala especial?
    meta = json.load(open(os.path.join(out, name + '.json')))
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
