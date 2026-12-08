"""Monstruos nuevos del Acto I (0.4)."""
import sys
from concurrent.futures import ProcessPoolExecutor
from extract_all import job, LIT, MON_MODES

# token de salida -> (token D2, nombre, clase de arma, equipo)
ACT1 = {
    'bk': ('bk', 'Cuervo inmundo', 'hth', dict(LIT)),
    'wr': ('wr', 'Espectro', 'hth', dict(LIT)),
    'gm': ('gm', 'Clan Lunar', '2hs', dict(LIT, RH='pax')),
    'ye': ('ye', 'Bestia', 'hth', dict(LIT)),
    'gz': ('gz', 'Griswold', 'hth', dict(LIT)),
    '5p': ('5p', 'El Herrero', 'hth', dict(LIT)),
    'ca': ('cr', 'Arquera oscura', 'bow', dict(LIT, LH='lbw')),
    'sa': ('sk', 'Arquero esqueleto', 'bow', dict(LIT, LH='sbw')),
}

if __name__ == '__main__':
    mpqdir, out = sys.argv[1], sys.argv[2]
    jobs = [(mpqdir, out, 'monsters', v[0], v[1], v[2], v[3], MON_MODES + (['a2'] if k in ('gz', '5p', 'ye') else []))
            for k, v in ACT1.items()]
    with ProcessPoolExecutor(3) as ex:
        for t in ex.map(job, jobs):
            print('listo', t, flush=True)
