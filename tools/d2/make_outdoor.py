"""0.97.5 paso 2: campos abiertos como en D2 (generador de exteriores).

Rejilla de bloques de 8×8 celdas: en el perímetro los bordes de árboles de D2 («Wild Border»), con un hueco en los
bordes O y E para pasar al área anterior y a la siguiente; dentro, hierba y piezas de relleno al azar (piedras,
vallas, cabañas, campamentos de caídos, estanques, ruinas…). Los bloques de las marcas (cuevas, piedras, árboles de
misión) quedan con hierba. Comprueba andando que se llega de una salida a la otra y a cada marca.

Uso: python3 make_outdoor.py <dir_mpq> <salida> <nombre> <acto> <bloques_ancho> <bloques_alto> <semilla> [marcas fx,fy;fx,fy…]
"""
import json
import os
import random
import sys
from collections import deque

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mpq import MPQSet  # noqa: E402
import render_ds1  # noqa: E402
from make_maze import presets  # noqa: E402

STEP = 8
K = lambda pre: {side: pre + ' Border ' + side for side in ('N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW')}
D2 = lambda n: 'Act 2 - Desert Border %d' % n
ACTS = {
    1: dict(
        act=1,
        border={'N': 'Act 1 - Wild Border 3', 'S': 'Act 1 - Wild Border 1', 'W': 'Act 1 - Wild Border 2', 'E': 'Act 1 - Wild Border 4',
                'NW': 'Act 1 - Wild Border 6', 'NE': 'Act 1 - Wild Border 7', 'SW': 'Act 1 - Wild Border 5', 'SE': 'Act 1 - Wild Border 8'},
        # (preset, bloques de ancho, de alto, peso)
        fills=[('Act 1 - Stone Fill 1', 1, 1, 3), ('Act 1 - Stone Fill 2', 1, 1, 3), ('Act 1 - Corral Fill', 1, 1, 1),
               ('Act 1 - Fence Fill 4', 1, 1, 1), ('Act 1 - Swamp Fill 1', 1, 1, 1), ('Act 1 - Fallen Camp 1', 1, 1, 2),
               ('Act 1 - Fallen Camp 2', 1, 1, 1), ('Act 1 - Pond', 1, 1, 1), ('Act 1 - Cottages 1', 1, 1, 1),
               ('Act 1 - Camp', 1, 1, 1), ('Act 1 - Tree Fill', 2, 2, 4),
               # bosquecillos: las esquinas interiores de los bordes son grupos de árboles
               ('Act 1 - Wild Border 9', 1, 1, 2), ('Act 1 - Wild Border 10', 1, 1, 2), ('Act 1 - Wild Border 11', 1, 1, 2), ('Act 1 - Wild Border 12', 1, 1, 2),
               ('Act 1 - Ruin', 2, 2, 1), ('Act 1 - Fence Fill 1', 2, 2, 1),
               ('Act 1 - Bivouac', 2, 2, 1), ('Act 1 - Swamp Fill 2', 2, 2, 1)],
        grass=[(0, 0)] * 30 + [(0, 18), (0, 19), (0, 21), (0, 23)],
        prop1=194,
        density=0.6,
    ),
    # Acto II: desierto (bordes de rocas y matojos, dunas, huesos, carros, ruinas y oasis)
    'desert': dict(
        act=2,
        border={'N': D2(3), 'S': D2(1), 'W': D2(2), 'E': D2(4), 'NW': D2(6), 'NE': D2(7), 'SW': D2(5), 'SE': D2(8)},
        fills=[('Act 2 - Desert Fill Head 1', 1, 1, 1), ('Act 2 - Desert Fill Head 2', 1, 1, 1), ('Act 2 - Desert Fill Bone 1', 1, 1, 2),
               ('Act 2 - Desert Fill Bone 2', 1, 1, 2), ('Act 2 - Desert Fill Wagon 1', 1, 1, 1), ('Act 2 - Desert Fill Berms 1', 1, 1, 3),
               ('Act 2 - Desert Fill Berms 2', 1, 1, 3), ('Act 2 - Desert Fill Berms 3', 1, 1, 2), ('Act 2 - Desert Fill Berms 4', 1, 1, 2),
               ('Act 2 - Desert Fill Mesa 1', 1, 1, 1), ('Act 2 - Desert Ruins 08X08', 1, 1, 2), ('Act 2 - Desert Oasis 1', 1, 1, 1),
               (D2(9), 1, 1, 1), (D2(10), 1, 1, 1), (D2(11), 1, 1, 1), (D2(12), 1, 1, 1),
               ('Act 2 - Desert Ruins 16X16', 2, 2, 1), ('Act 2 - Desert Ruins 16X08', 2, 1, 1), ('Act 2 - Desert Ruins 08X16', 1, 2, 1),
               ('Act 2 - Desert Oasis 2', 2, 2, 1), ('Act 2 - Desert Oasis 3', 2, 2, 1)],
        grass=[(0, 1)] * 30 + [(0, 0)],
        prop1=194,
        density=0.55,
    ),
    # Acto III: Kurast (barrios bajos, bazar y Kurast superior): manzanas de casas, como en D2
    'slums': dict(act=3, border=K('Act 3 - Slums'), grass=[(1, 0)], prop1=194, density=0.85,
                  fills=[('Act 3 - Slums 08x08', 1, 1, 6), ('Act 3 - Slums 16x08', 2, 1, 2), ('Act 3 - Slums 08x16', 1, 2, 2), ('Act 3 - Slums 16x16', 2, 2, 2)]),
    'burbs': dict(act=3, border=K('Act 3 - Burbs'), grass=[(1, 0)], prop1=194, density=0.85,
                  fills=[('Act 3 - Burbs 08x08', 1, 1, 6), ('Act 3 - Burbs 16x08', 2, 1, 2), ('Act 3 - Burbs 08x16', 1, 2, 2), ('Act 3 - Burbs 16x16', 2, 2, 2)]),
    'metro': dict(act=3, border=K('Act 3 - Metro'), grass=[(1, 0)], prop1=194, density=0.85,
                  fills=[('Act 3 - Metro 08x08', 1, 1, 6), ('Act 3 - Metro 16x08', 2, 1, 2), ('Act 3 - Metro 08x16', 1, 2, 2), ('Act 3 - Metro 16x16', 2, 2, 2)]),
}
M4 = lambda n: 'Act 4 - Mesa Border %d' % n
MESA_B = {'N': M4(3), 'S': M4(1), 'W': M4(2), 'E': M4(4), 'NW': M4(6), 'NE': M4(7), 'SW': M4(5), 'SE': M4(8)}


def mesa(n, pits=None):
    p = 'Act 4 - Mesa %d ' % n
    fills = [(p + '08X08', 1, 1, 6), (p + '16X08', 2, 1, 2), (p + '08X16', 1, 2, 2), (p + '16X16', 2, 2, 2), (p + '24X24', 3, 3, 1)]
    if pits:
        q = 'Act 4 - Pits %d ' % pits
        fills += [(q + '08X08', 1, 1, 2), (q + '16X08', 2, 1, 1), (q + '08X16', 1, 2, 1), (q + '16X16', 2, 2, 1)]
    return dict(act=4, border=MESA_B, fills=fills, grass=[(10, 0)] * 4 + [(16, 1)], prop1=194, density=0.9)


def barricade(snow):
    sfx = ' Snow' if snow else ''
    # Tierras altas del Acto V: manzanas de 16×16 (empalizadas, acantilados, granjas, lagos helados); sin borde aparte
    fills = [('Act 5 - Barricade %d%s' % (i, sfx), 1, 1, 2) for i in range(1, 17) if i not in (7,)]
    C = lambda n: 'Act 5 - Barricade Cliff Border %d%s' % (n, sfx)
    border = {'N': C(3), 'S': C(1), 'W': C(2), 'E': C(4), 'NW': C(6), 'NE': C(7), 'SW': C(5), 'SE': C(8)}
    return dict(act=5, step=16, border=border, fills=fills, grass=[(6, 0)] if snow else [(0, 0)], prop1=194, density=1.0, fillall=True)


ACTS.update({
    'mesa1': mesa(1, 1),  # Estepas exteriores
    'mesa2': mesa(2, 2),  # Llanuras de la Desesperación
    'mesa3': mesa(3),  # Ciudad de los Condenados
    'barr': barricade(False),
    'barrsnow': barricade(True),
    'jungle': dict(act=3, maze='Act 3 - Jungle ', step=32, clearings=['Webby', 'Boggy', 'Pygmy']),
    'lava': dict(act=4, maze='Act 4 - Lava ', step=24),  # Río de Llamas
    'siege': dict(act=5, strip='Act 5 - Siege Strip %d', strips=13, step=16, height=48),  # Colinas Sangrientas
})


def plan_strip(A, P, bw, rng):
    """Colinas Sangrientas: tiras de 16×48 una tras otra de O a E, como el asedio de D2."""
    out = []
    i0 = rng.randint(1, A['strips'] - bw + 1)
    for x in range(bw):
        name = A['strip'] % (i0 + x)  # las tiras encajan en orden (el borde del barranco sigue de una a otra)
        out.append(('data\\global\\tiles\\' + rng.choice(P[name]).replace('/', '\\'), x * A['step'], 0))
    return out


def plan_jungle(P, bw, bh, marks, rng, A=None):
    """Selva del Acto III: bloques de 32×32 con río y senderos (salidas N/S/E/O), como un laberinto abierto.
    Fila central de O a E y ramales arriba y abajo hasta las marcas; los claros (arañas, ciénaga, pigmeos) al azar."""
    mid = bh // 2
    ex = {}
    add = lambda a, b, d, o: (ex.setdefault(a, set()).add(d), ex.setdefault(b, set()).add(o))
    for x in range(bw - 1):
        add((x, mid), (x + 1, mid), 'E', 'W')
    ex[(0, mid)].add('W')
    ex[(bw - 1, mid)].add('E')
    for b in marks:
        x, y = b
        step = 1 if y > mid else -1
        for yy in range(mid, y, step):
            add((x, yy), (x, yy + step), 'S' if step > 0 else 'N', 'N' if step > 0 else 'S')
    # algún ramal más, para que no sea un pasillo
    for _ in range(bw // 2):
        x = rng.randrange(bw)
        y = rng.choice([mid - 1, mid + 1])
        if 0 <= y < bh and (x, y) not in ex:
            add((x, mid), (x, y), 'S' if y > mid else 'N', 'N' if y > mid else 'S')
    parts = []
    for (x, y), e in ex.items():
        code = ''.join(d for d in 'NSEW' if d in e)
        A = A or ACTS['jungle']
        name = None
        if A.get('clearings') and len(e) <= 2 and rng.random() < 0.3:
            name = 'Act 3 - Clearing %s %s' % (rng.choice(A['clearings']), code)
        if name not in P:
            name = A['maze'] + code
        parts.append(('data\\global\\tiles\\' + rng.choice(P[name]).replace('/', '\\'), x * A['step'], y * A['step']))
    return parts


def plan(A, P, bw, bh, marks, rng):
    STEP = A.get('step', 8)
    """Devuelve las piezas [(ruta, cx, cy)] y los bloques que quedan con hierba."""
    mid = bh // 2
    parts, plain, used = [], set(), set()
    reserved = {(0, mid), (bw - 1, mid)} | set(marks)
    # pasillo entre las dos salidas libre de piezas grandes (se puede rodear lo demás)
    lane = {(x, mid) for x in range(bw)}

    def put(name, bx, by):
        f = 'data\\global\\tiles\\' + rng.choice(P[name]).replace('/', '\\')
        parts.append((f, bx * STEP, by * STEP))

    for by in range(bh):
        for bx in range(bw):
            if (bx, by) in reserved:
                plain.add((bx, by))
                used.add((bx, by))
                continue
            side = ('N' if by == 0 else 'S' if by == bh - 1 else '') + ('W' if bx == 0 else 'E' if bx == bw - 1 else '')
            if side and A['border']:
                put(A['border'][side], bx, by)
                used.add((bx, by))
    fills = A['fills']
    e = 1 if A['border'] else 0  # sin borde aparte, el relleno llega al perímetro
    for by in range(e, bh - e):
        for bx in range(e, bw - e):
            if (bx, by) in used:
                continue
            if rng.random() > A['density']:
                continue
            opts = [f for f in fills if all((bx + i, by + j) not in used and e <= bx + i < bw - e and e <= by + j < bh - e and ((bx + i, by + j) not in lane or f[1] == 1)
                                            for i in range(f[1]) for j in range(f[2]))]
            if not opts:
                continue
            name, w, h, _ = rng.choices(opts, [f[3] for f in opts])[0]
            put(name, bx, by)
            for i in range(w):
                for j in range(h):
                    used.add((bx + i, by + j))
    for by in range(bh):
        for bx in range(bw):
            if (bx, by) not in used:
                plain.add((bx, by))
    return parts, plain


def main():
    G, out, name, style, bw, bh, seed = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]), int(sys.argv[6]), int(sys.argv[7])
    style = int(style) if style.isdigit() else style
    fr = [tuple(map(float, q.split(','))) for q in sys.argv[8].split(';')] if len(sys.argv) > 8 and sys.argv[8] else []
    G = G.rstrip('/') + '/'
    s = MPQSet([G + 'Patch_D2.mpq', G + 'd2exp.mpq', G + 'd2data.mpq'])
    P = presets(s)
    A = ACTS[style]
    act = A['act']
    maze, strip = 'maze' in A, 'strip' in A
    step = A.get('step', STEP)
    lo = 0 if maze or strip or not A.get('border') else 1
    if strip:
        bh = 1
    marks = [(min(bw - 1 - lo, max(lo, int(fx * bw))), min(bh - 1 - lo, max(lo, int(fy * bh)))) for fx, fy in fr]
    mid = bh // 2
    H = A.get('height', step)
    cell = lambda b: [b[0] * step + step // 2, b[1] * H + H // 2]
    if strip:  # en las tiras, la altura de la marca dentro de la tira
        mcells = [[int(fx * bw) * step + step // 2, int(fy * H)] for fx, fy in fr]
    for attempt in range(30):
        rng = random.Random(seed * 1000 + attempt)
        if maze:
            parts, plain = plan_jungle(P, bw, bh, marks, rng, A), set()
        elif strip:
            parts, plain = plan_strip(A, P, bw, rng), set()
        else:
            parts, plain = plan(A, P, bw, bh, marks, rng)

        def fill(m):
            L = m['floors'][0]
            if A.get('fillall'):  # Acto V: las manzanas no cubren todo su cuadro; el suelo base tapa los huecos
                for cy in range(m['h']):
                    for cx in range(m['w']):
                        if L[cy][cx]['empty']:
                            mn, sb = rng.choice(A['grass'])
                            L[cy][cx] = {'empty': False, 'hidden': False, 'main': mn, 'sub': sb, 'prop1': A['prop1'], 'orient': 0}
                return
            # hierba en los bloques sin pieza (y en la última fila/columna compartida)
            for by in range(bh):
                for bx in range(bw):
                    if (bx, by) not in plain:
                        continue
                    for cy in range(by * step, min(m['h'], by * step + step + 1)):
                        for cx in range(bx * step, min(m['w'], bx * step + step + 1)):
                            if L[cy][cx]['empty']:
                                mn, sb = rng.choice(A['grass'])
                                L[cy][cx] = {'empty': False, 'hidden': False, 'main': mn, 'sub': sb, 'prop1': A['prop1'], 'orient': 0}

        extra = {'outdoor': True, 'blocks': [bw, bh], 'start': cell((0, mid)), 'end': cell((bw - 1, mid)),
                 'special': {'m%d' % i: (mcells[i] if strip else cell(b)) for i, b in enumerate(marks)}}
        render_ds1.render(s, parts, out, name, act, extra=extra, fill=None if maze or (strip and not A.get('fillall')) else fill)
        meta = json.load(open(os.path.join(out, name + '.json')))
        rows = meta['coll']['rows']
        free = lambda x, y: 0 <= y < len(rows) and 0 <= x < len(rows[0]) and rows[y][x] == '0'
        near = lambda c: next(((c[0] * 5 + dx, c[1] * 5 + dy) for r in range(40) for dx in range(-r, r + 1) for dy in range(-r, r + 1) if free(c[0] * 5 + dx, c[1] * 5 + dy)), None)
        a = near([1, mid * H + H // 2])
        seen = {a}
        dq = deque([a])
        while dq:
            x, y = dq.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy)
                if q not in seen and free(*q):
                    seen.add(q)
                    dq.append(q)
        goals = [near([bw * step - 1, mid * H + H // 2])] + [near(c) for c in extra['special'].values()]
        if all(g in seen for g in goals):
            print('conectado (intento %d)' % attempt, 'libres alcanzables', len(seen))
            return
        print('intento', attempt, 'sin conexión; otra vez')
    print('NO CONECTADO')
    sys.exit(1)


if __name__ == '__main__':
    main()
