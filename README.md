# D2 Resurrected Survivor

Fangame **sin ánimo de lucro** que fusiona **Diablo II** con el estilo de **Vampire Survivors**.
Funciona en **Android** (APK) y **Windows** (EXE portátil), compilados automáticamente con GitHub Actions.

> Diablo II, sus personajes, monstruos y gráficos son propiedad de Blizzard Entertainment / Microsoft.
> Este proyecto los usa con autorización expresa, **sin fines comerciales**: no tiene anuncios, ni
> donaciones, ni ventas, ni enlaces de pago de ningún tipo, y nunca los tendrá.

## Qué hay en la versión actual

- Los **7 personajes** de LoD (Bárbaro, Amazona, Hechicera, Nigromante, Paladín, Asesina, Druida)
  con sus animaciones reales (quieto, correr, atacar, lanzar hechizo, recibir golpe, morir) en **16 direcciones**.
- **Monstruos del Acto I** (Caídos, Chamanes, Zombis, Esqueletos, Ratas Espinosas, Pícaras Corruptas,
  Bestias Gargantúa) y **Andariel**, en 8 direcciones, con animación de muerte y cadáver.
- Sprites **escalados x2 con IA** (Real-ESRGAN) a partir de los originales, conservando la textura de D2.
- Capa RPG estilo D2 de la plantilla: atributos, habilidades, objetos con rareza, runas y palabras rúnicas.
- Interfaz en español.
- Sin habilidades de teletransporte ni de salto (en un survivor rompían el juego).

## Controles

| Acción | Teclado | Táctil |
| --- | --- | --- |
| Moverse | WASD / flechas | Joystick virtual |
| Pausa | P / Esc | Botón ⏸ |
| Atributos / Habilidades / Inventario | C / T / I | Botones de la barra |
| Pociones | 1-4 | Cinturón |

## Descargas

Cada versión publicada (`v0.1`, `v0.2`, …) deja en **Releases** la APK y el EXE.
Cada push a `main` también deja los archivos en la pestaña **Actions** (artefactos).

## Estructura

```
index.html, styles.css, src/     El juego (HTML5 Canvas, JavaScript sin dependencias)
src/d2sprites.js                 Carga y animación de los sprites de D2
assets/d2/                       Atlas WebP + JSON generados desde los MPQ
tools/d2/                        Pipeline de extracción (Python)
electron/                        Envoltorio de Windows
capacitor.config.json            Envoltorio de Android
.github/workflows/build.yml      Compilación de APK y EXE
docs/ROADMAP.md                  Plan por versiones
```

## Regenerar los gráficos desde el juego

Necesitas tus MPQ de Diablo II: LoD (`d2char.mpq`, `d2data.mpq`, `d2exp.mpq`, `Patch_D2.mpq`).

```bash
python3 tools/d2/extract_all.py /ruta/a/los/mpq stage           # DCC/COF -> PNG (lector MPQ propio)
python3 tools/d2/upscale.py RealESRGAN_x2plus.pth stage stage2x  # escalado x2 con IA (CPU)
python3 tools/d2/pack.py stage2x assets/d2                       # atlas WebP + JSON
```

## Probar en el PC

```bash
npm start        # http://localhost:3000
npm run electron # versión de escritorio
```

## Créditos

- Plantilla de juego: [canvas-vampire-survivors](https://github.com/ricardo-foundry/canvas-vampire-survivors) (MIT).
- Formatos DCC/COF: documentación de la comunidad (Paul Siramy) y OpenDiablo2.
- Explode de PKWARE: port de `blast.c` de Mark Adler.
- Escalado: Real-ESRGAN (Xintao Wang et al.).
