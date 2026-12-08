# Roadmap hasta la 1.0

Filosofía: poco y sólido antes que mucho a medias. Cada versión deja el juego jugable y en armonía
(mecánicas, progresión, narrativa, presentación). Prioridad: **Survivor sólido con la cara de D2** →
**Historia por actos** → **Cinemáticas** integradas en ambos.

## Reglas fijas de diseño

- **Sistemas de D2 tal cual**: Fuerza/Destreza/Vitalidad/Energía con sus fórmulas, vida y maná con
  regeneración, pociones (vida, maná, rejuvenecimiento) en el cinturón.
- **Cada clase arranca con su esencia** (ataque automático desde el minuto 0):

  | Clase | Ataque inicial | Por qué |
  | --- | --- | --- |
  | Bárbaro | Golpe físico con el arma | Físico puro, como en D2 |
  | Paladín | Golpe físico + aura pasiva (Poder) | Las auras son perfectas para un survivor |
  | Amazona | Flecha física (luego Flecha Mágica) | Arquera desde el inicio |
  | Asesina | Golpe con garras + Explosión de Fuego (trampa) | Mezcla física/trampas |
  | Hechicera | Proyectil de Fuego, coste de maná mínimo | Su hechizo base |
  | Nigromante | Dientes + **Resucitar Esqueleto con los cadáveres** | Su invocación compensa su debilidad física |
  | Druida | Golpe físico + Lobo Espiritual | Invocación (el gráfico del cuervo no está en los MPQ) |

- **Auto-asignar puntos (activable/desactivable)**: cada clase tiene un perfil inteligente de reparto.
  Primero cubre los requisitos de Fuerza/Destreza del equipo que lleva; el resto va por porcentajes:

  | Clase | Fuerza | Destreza | Vitalidad | Energía |
  | --- | --- | --- | --- | --- |
  | Amazona | requisitos | 45% | 40% | 15% |
  | Bárbaro | 35% | 15% (requisitos) | 45% | 5% |
  | Paladín | 25% | 20% | 45% | 10% |
  | Asesina | 20% | 35% | 35% | 10% |
  | Hechicera | requisitos | requisitos | 50% | 50% |
  | Nigromante | requisitos | requisitos | 55% | 45% |
  | Druida | 15% | 15% | 45% | 25% |

  Los puntos de habilidad tienen la misma opción (ver 0.3). Se puede cambiar a reparto manual en
  cualquier momento, y el perfil se puede ajustar en Opciones. El botón de auto-asignar tiene el
  mismo efecto llamativo al activarse y desactivarse.
- **Espacios de habilidades**:

  | Tipo | Cantidad | Desbloqueo | Notas |
  | --- | --- | --- | --- |
  | Activas | 6 | 1 al inicio (la de la clase, fija) · niveles 6, 12, 18, 24, 30 | Máximo legible en móvil; elegir 6 de ~30 obliga a builds con personalidad |
  | Pasivas | 4 | 2 al inicio · nivel 15 · nivel 30 | Las pasivas de D2 ya son fuertes; el equipo, talismanes y runas dan más sin ocupar espacio |
  | Golpe Devastador | fija | desde el inicio | No ocupa espacio |
  | Aura (solo Paladín) | 1 | desde el inicio | Espacio propio; una sola aura activa, como en D2 |

  Las invocaciones (esqueletos, lobos, cuervos…) ocupan una activa y tienen un límite de criaturas
  para no llenar la pantalla ni bajar los FPS.
- **Sin maná no hay tiempo muerto**: el lanzador ataca con el arma hasta recuperar maná (clic izquierdo de D2).
- **Pasiva común "Golpe Devastador"** (inspirada en Warcraft III): parte del daño de cada impacto,
  físico o mágico, salpica en área. Sube con el nivel y con puntos.
- **Prohibido para el jugador**: Teletransporte, Salto, Ataque con Salto, Carga, Vuelo del Dragón.
  Torbellino se adapta a giro **en el sitio**.
- Nada de anuncios, donaciones ni ventas.

## Estado

Leyenda: ✅ hecho · ❌ pendiente

### 0.1 ✅
- ✅ Pipeline propio MPQ → DCC → PNG y escalado x2 con IA
- ✅ Los 7 personajes en 16 direcciones con 6 animaciones
- ✅ Monstruos del Acto I y Andariel con muerte y cadáveres
- ✅ Interfaz en español, APK y EXE automáticos

### 0.2 · Núcleo D2 ✅
- ✅ HUD real de D2: panel con ángel y demonio, globos de vida y maná, cinturón con las pociones originales, barra de experiencia, fuente de D2
- ✅ Minipanel original (Personaje, Inventario, Habilidades, Menú) y botones de nuevo punto
- ✅ Vida y maná con las fórmulas de D2 por clase (nivel, Vitalidad, Energía); Fuerza y Destreza suben el daño físico
- ✅ Regeneración de maná y pociones de vida, maná y rejuvenecimiento (entran poco a poco, como en D2)
- ✅ Ataque inicial de cada clase: Bárbaro, Paladín (+ aura de Poder visible), Asesina (garras + Explosión de Fuego), Druida (+ Lobo Espiritual), Amazona (flechas), Hechicera (Proyectil de Fuego), Nigromante (Dientes + Resucitar Esqueleto con cadáveres)
- ✅ Sin maná, los lanzadores golpean con el arma
- ✅ Golpe Devastador (daño en área de cada impacto, crece con el nivel)
- ✅ Auto-reparto de atributos por clase con botón AUTO y efecto al activar/desactivar
- ✅ Sonidos originales (golpes, flechas, hechizos, pociones, subida de nivel, muertes de monstruos y del héroe)
- ❌ Auto-aprender habilidades → pasa a la 0.3 con el árbol original
- ❌ Iconos de habilidad en las casillas izquierda/derecha del panel → 0.3

### 0.2.1 · Arreglos ✅
- ✅ Globos de vida y maná completos, sobre el cuenco, y se vacían de arriba abajo como en D2
- ✅ Actualizador propio: avisa, muestra cambios y tamaño, descarga solo los archivos que cambian (Windows y Android) y abre Releases si hace falta la app nueva
- ✅ Releases automáticas en GitHub con la APK y el EXE en cada versión
- ✅ La APK lleva número de versión (Android la reconoce como más nueva)

### Pendiente
- ❌ 0.3 Habilidades · ❌ 0.4 Acto I · ❌ 0.5 Botín · ❌ 0.6 Menús · ❌ 0.7 Survivor completo
- ❌ 0.8–0.95 Historia · ❌ Cinemáticas · ❌ 1.0

## Fase 1 — Modo Survivor sólido (0.2 → 0.7)

| Ver. | Qué se hace | MPQ |
| --- | --- | --- |
| **0.2 · Núcleo D2** | HUD real de D2 (panel inferior, globos de vida/maná, cinturón, fuente D2). Stats, maná, regeneración y pociones como en D2. Ataque inicial por clase (tabla), Golpe Devastador y auto-asignación de puntos por clase. Sonidos básicos (golpes, pociones, muerte). | d2data, d2sfx |
| **0.3 · Habilidades** | Árbol de habilidades **idéntico al original** (panel, 3 pestañas por clase, iconos, requisitos de nivel y prerrequisitos, sinergias). Entran las habilidades clave de cada pestaña como armas automáticas, con los espacios 6 activas + 4 pasivas (+ aura del Paladín); las de teletransporte o salto se quedan en el árbol bloqueadas o sustituidas. **Auto-aprender** con build típica por clase, con un botón llamativo: al activarlo, brillo dorado, partículas de fuego, sonido de subida de nivel y aviso en pantalla; al desactivarlo, se apaga con humo y sonido grave. Efectos de hechizo originales (missiles) y sus sonidos. | d2data, d2sfx |
| **0.4 · Acto I en serio** | Suelo y decorado reales del Páramo de Sangre. Oleadas con comportamiento de D2 (el Chamán revive Caídos, Pícaras arqueras…). Campeones y únicos con afijos (Extra Rápido, Encantado de Fuego…). Jefes: Cadáver Ensangrentado, Bishibosh, Cuervo de Sangre, Griswold y Andariel como final de 15 min. | d2data |
| **0.5 · Botín e inventario** | Inventario de D2 con rejilla e iconos reales, colores de rareza, oro, runas y palabras rúnicas, alijo entre partidas. El equipo cambia el aspecto del héroe (armadura ligera/media/pesada, cascos, armas). | d2data, d2char |
| **0.6 · Menús y opciones** | Menú principal de D2 (logo en llamas), selección de personaje con las 7 clases animadas, hoja de personaje, minimapa. **Menú gráfico**: FPS (30/60/120/sin límite), escala de resolución, calidad de sprites (IA/original), efectos, sombras, radio de luz, temblor, números de daño, idioma, audio y controles. Música original. | d2data, d2music |
| **0.7 · Survivor completo** | Actos II–V como zonas survivor con sus monstruos y jefes (Duriel, Mefisto, Diablo, Baal). Dificultades Normal/Pesadilla/Infierno. Pasada de balance y rendimiento en móvil. | d2exp, d2data |

**Hito 0.7**: Survivor completo y disfrutable, con toda la interfaz de D2.

## Fase 2 — Modo Historia (0.8 → 0.95)

Estructura: zonas como mapas con objetivo (no mundo abierto con rutas complejas), con el ritmo de combate
del survivor y la narrativa de D2. Así los dos modos comparten sistemas y no se pisan.

| Ver. | Qué se hace | MPQ |
| --- | --- | --- |
| **0.8 · Acto I historia** | Campamento de las Pícaras como base (Akara, Charsi, Kashya, Gheed, Warriv, Deckard Cain con sus paneles). Misiones: Guarida del Mal, Cementerio, Piedras de Cairn/Tristram, Torre Olvidada, Herrero, Andariel. Diálogos con voces originales. Mercenaria pícara opcional. | d2data, d2speech |
| **0.9 · Actos II y III** | Lut Gholein y Kurast con sus misiones, NPC y jefes. | d2speech |
| **0.95 · Actos IV y V** | Fortaleza del Pandemonio y Harrogath, Diablo y Baal. | d2exp, d2xtalk |

## Fase 3 — Cinemáticas (paralela a la Fase 2)

Las cinemáticas originales están en `d2video.mpq` y `d2xvideo.mpq` (formato Bink); ffmpeg las convierte a WebM.

- **Historia**: intro y las cinemáticas entre actos, cada una en su sitio.
- **Survivor**: la cinemática de cada acto se ve al desbloquear su zona, y la final al vencer a Baal.
- Siempre se pueden saltar y volver a ver desde el menú.

## 1.0 — Pulido final

Balance de las 7 clases en ambos modos, logros, guardado estable, rendimiento en Android y Windows y
revisión de que todo se sienta como D2.

## Qué se deja fuera y por qué

- **Multijugador**: rompe el enfoque y multiplica el trabajo.
- **Aguante (stamina)**: en un survivor siempre se corre; solo estorbaría.
- **Mundo abierto con rutas y laberintos generados**: mapas con objetivo dan el mismo sabor con mucho menos riesgo.
- **Teletransporte y saltos**: ya se bugearon antes en un survivor.
