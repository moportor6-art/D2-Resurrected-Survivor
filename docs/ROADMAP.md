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
- ✅ Auto-aprender habilidades → hecho en la 0.3
- ✅ Iconos de habilidad en las casillas izquierda/derecha del panel → hecho en la 0.3

### 0.2.1 · Arreglos ✅
- ✅ Globos de vida y maná completos, sobre el cuenco, y se vacían de arriba abajo como en D2
- ✅ Actualizador propio: avisa, muestra cambios y tamaño, descarga solo los archivos que cambian (Windows y Android) y abre Releases si hace falta la app nueva
- ✅ Releases automáticas en GitHub con la APK y el EXE en cada versión
- ✅ La APK lleva número de versión (Android la reconoce como más nueva)

### 0.3 · Habilidades ✅
- ✅ Árbol de habilidades original de las 7 clases: fondos, 3 pestañas, iconos reales, requisitos de nivel y prerrequisitos (tecla T o botón Habilidades del minipanel; pausa el juego)
- ✅ Unas 150 habilidades con efecto: proyectiles, lluvias, cadenas de rayos, zonas, explosiones, golpes, invocaciones, centinelas, maldiciones, auras y pasivas
- ✅ Efectos de hechizo originales (missiles de D2) y sus sonidos
- ✅ Espacios: 6 activas (1 fija + 5 a niveles 6/12/18/24/30) y 4 pasivas (2 + nivel 15 + nivel 30); Golpe Devastador fijo; el aura del Paladín va aparte ("Usar esta aura")
- ✅ Sinergias (+4 % por nivel de habilidades del mismo elemento y pestaña)
- ✅ Estados: congelar, ralentizar, veneno, quemadura, aturdir, empujar, maldiciones (Amplificar Daño, Debilitar, Doncella de Hierro, Robar Vida…)
- ✅ Invocaciones: esqueletos, magos, gólems, valquiria, lobos, cuervos, osos, enredaderas, espíritus, hidras y centinelas de la Asesina
- ✅ Auto-aprender con build típica por clase y botón llamativo (brillo dorado + fuego + sonido al activar, humo y sonido grave al desactivar)
- ✅ Sin teletransportes ni saltos: Teletransporte, Salto, Ataque con Salto, Carga, Golpe del Dragón Volador, Ráfaga y similares quedan bloqueados en el árbol (sirven de prerrequisito, no hacen nada)
- ✅ El maná solo se gasta si la habilidad hace algo (las maldiciones no se repiten sobre el mismo enemigo, Explosión de Cadáver solo con enemigos cerca)
- Notas: el Nigromante, la Druida y la Asesina tienen habilidades "esencia" (invocaciones/centinelas) que no ocupan espacio; la Cambiaforma de la Druida es solo prerrequisito (sin transformación visual todavía); la Valquiria usa el sprite de la Amazona tintado; parte de las invocaciones se escalaron con Lanczos en lugar de IA
- ❌ Transformaciones de la Druida (Hombre lobo/Oso) con sprite propio → 0.5/0.7
- ❌ Descripciones largas de algunas habilidades aparecen recortadas → 0.6 (menús)

### 0.4 · Acto I en serio ✅
- ✅ Pantalla completa a cualquier resolución (20:9, 16:9, 4:3…): sin franjas, HUD entero y nítido (dibuja a la resolución real del móvil)
- ✅ Joystick táctil dinámico: nace donde tocas, sigue al dedo y no interfiere con el HUD ni los botones
- ✅ Actualizador rápido: Android con descarga nativa en paralelo (copia de la APK lo que no cambia y baja solo lo nuevo); Windows baja 8 archivos a la vez desde el proceso principal. Solo pide APK/EXE cuando cambia la parte nativa
- ✅ Suelo y árboles originales del Páramo de Sangre (losetas DT1 de D2, escaladas con IA y sin costuras)
- ✅ Zonas del Acto I por tiempo: Páramo de Sangre → Campo Frío → Cementerio → Campos de Piedra/Tristram → Monasterio → Catacumbas, cada una con sus monstruos y su tono
- ✅ Monstruos nuevos: cuervo inmundo, espectro, Clan Lunar, bestia gargantúa, arquera oscura, arquero esqueleto (sprites escalados con IA y sus sonidos)
- ✅ Comportamientos de D2: el Chamán resucita Caídos y lanza fuego, los Caídos huyen al morir uno de los suyos, arqueras y ratas espinosas disparan, cuervos atacan y se alejan, espectros queman maná
- ✅ Campeones (azules) y únicos (dorados, con nombre y súbditos) con afijos: Extra rápido, Extra fuerte, Encantado de fuego/frío/rayos, Piel de piedra, Maldito, Quemamaná
- ✅ Jefes: Cadáver Ensangrentado (2:00), Bishibosh (4:30), Cuervo de Sangre (7:00, flechas de fuego y levanta zombis), Griswold (9:30), El Herrero (12:00) y Andariel (15:00, rociada de veneno) → "Acto I completado"
- ✅ Barra superior del monstruo con nombre y afijos, nombres sobre élites, en la fuente de D2
- ❌ Los mapas no son las zonas reales de D2 (es un campo abierto que cambia de zona por tiempo) → mapas con planos DS1 en la Fase 2 (historia)
- ❌ Los jefes no tienen todavía sus voces ni su cinemática → Fase 2/3
- ❌ Andariel no tiene aún su aura de fuego ni los súbditos de las Catacumbas

### 0.4.1 · Rendimiento y opciones gráficas ✅
Problema de la 0.4: los mapas iban a 1–2 FPS (hojas de sprites gigantes copiadas por cada color, suelo con patrón
escalado en cada fotograma, lienzo a 2x).
- ✅ **Calidad Alta = sprites originales de D2** (4 veces menos memoria); **Ultra = sprites mejorados con IA**, ahora estables
- ✅ Hojas de sprites de máximo 2048 px y carga por animación (solo se carga lo que se usa)
- ✅ Tintes de campeones/únicos/estados por fotograma con caché limitada (ya no copian hojas enteras)
- ✅ Suelo pre-escalado a la resolución real con el tono de zona ya aplicado; luz, sombras y panel del HUD pre-dibujados
- ✅ **Menú de opciones gráficas** (pausa y menú principal): Calidad Baja/Media/Alta/Ultra/Personalizada, Sprites,
  Resolución 50/75/100 %/Nativa, Límite de FPS 30/60/90/120/sin límite, Mostrar FPS, Escalado suave/nítido, Sombras,
  Radio de luz, Árboles, Partículas, Cadáveres, Números de daño, Temblor y Ajuste automático
- ✅ Ajuste automático: si los FPS caen varios segundos, baja la calidad un escalón y lo avisa
- ✅ Maná real de D2 (skills.txt) en todas las habilidades; con el globo vacío solo queda el ataque básico; el árbol
  muestra el coste real
- ❌ Comprobar 60 FPS estables en el Poco F8 Ultra (pendiente de tu prueba)

### 0.5 · Caminos de clase ✅
- ✅ Niveles 1–11 universales: habilidades básicas de las 3 pestañas de cada clase
- ✅ **"Elige tu camino" al nivel 12**, con estilo D2 e iconos originales: 2 caminos por clase (del documento) + Libre.
  Si eliges "Más tarde" se recuerda en cada nivel y la casilla de la derecha brilla; al 15 con auto-aprender se elige solo
- ✅ Al elegir camino se devuelven todos los puntos (como Akara) y se reparten según el camino; **1 cambio de camino por partida**
  desde el árbol
- ✅ Casillas: ataque básico fijo + **5 activas** (niveles 2, 6, 12, 18, 24) y **6 pasivas** (2 + niveles 12, 18, 24, 30)
- ✅ Sinergias, gritos del Bárbaro y transformación sin casilla; **aura secundaria al 50 %** del Paladín; **casilla de espíritu**
  de la Druida
- ✅ Mientras las activas del camino no se pueden aprender (nivel 30), las casillas libres se llenan con otras y luego se cambian solas
- ✅ Árbol: indica el camino, marca lo equipado (borde dorado) y permite **Equipar / Quitar** de las casillas
- ✅ Auto-reparto de atributos según el camino (siempre 10–15 % o más a Energía)
- ✅ Habilidades nuevas: Golpe de poder, Golpe de rayo (cadena), Revivir (el monstruo vuelve como aliado 2 min), Hombre lobo
  (transformación con su sprite original), Furia, Rabia salvaje y Rabia contagiosa
- ✅ Carga → Celo (sin movimiento); Torbellino gira en el sitio
- ✅ HUD: lado de la vida = siempre activas (pasivas, auras, espíritu, gritos); lado del maná = activas con su recarga y aviso de
  maná insuficiente; la casilla derecha brilla con "Camino" cuando toca elegir
- ✅ Fuera lo viejo de la plantilla: iconos genéricos de arriba, banner de jefe; joystick invisible en reposo (solo aparece al tocar);
  botón de pausa con estilo D2
- ✅ Corregido: al cerrar el árbol o la pantalla de camino el juego podía quedarse congelado
- ❌ Torbellino, Furia, Fanatismo y otras de nivel 30 aún no se ven en una prueba larga (requieren nivel 30)
- ❌ El tipo de arma del camino (arco, jabalina, escudo…) se aplicará en la 0.6 con el equipo

### 0.5.1 · Combate como D2 y calidad de vida ✅
- ✅ Ultra más estable con hordas: tintes con presupuesto por fotograma y a media resolución, y no se dibuja lo que está
  fuera de la pantalla (de ~26 imágenes nuevas por segundo a ~4)
- ✅ Proyectiles con las fórmulas de D2: Saeta cargada (3 + 1/nivel), Disparo múltiple (3 + 1/nivel), Ráfaga (5 + 1/nivel,
  hasta 10), Dientes (3 + 1/nivel), Furia de rayos (3 + 1/nivel), Cuervos (hasta 5), Campo de choque
- ✅ Atributos como D2: Fuerza = daño cuerpo a cuerpo; Destreza = daño con arco/jabalina, índice de ataque, defensa y
  bloqueo; el maná se recarga más lento (70 s) para que la Energía importe
- ✅ Acierto y fallo con la fórmula de D2 ("Fallo" en gris): 2·AR/(AR+DEF)·nivel/(nivel+nivel), 5–95 %; los hechizos no
  fallan; Flecha guiada y Golpear con escudo siempre aciertan; los monstruos también pueden fallarte
- ✅ Bloqueo (Escudo sagrado, Bloqueo con arma) con la fórmula de D2
- ✅ Resistencias de fuego, frío, rayo y veneno (máx. 75 %): auras Resistir, Salvación, Resistencia natural, Desvanecer;
  Armadura ciclónica reduce el daño elemental; Escudo de energía pasa daño al maná
- ✅ Estados en el héroe: enfriado (azul, más lento al moverse y atacar), envenenado (globo verde, puede matar),
  icono de maldición
- ✅ Pociones automáticas configurables (vida, maná, rejuvenecedora, antídoto, deshielo, umbrales y orden), cinturón
  primero y luego mochila
- ✅ Pociones apiladas hasta 999 por casilla; nuevas Poción Antídoto y Poción de Deshielo (curan y dan +50 % de resistencia 30 s)
- ✅ Hoja de personaje con índice de ataque, defensa, probabilidades de acertar y de que te acierten, bloqueo, maná/s y resistencias
- ✅ Hoja de personaje con el estilo D2 completo (0.78; inventario y Mercader en la 0.8)
- ✅ Pesadilla e Infierno con su penalización de resistencias (-40 % / -100 %) (0.83)

### 0.6 · Inventario de D2 y Equipar lo mejor ✅
- ✅ Inventario de D2 de 10×4 con el tamaño real de cada objeto (tamaños de armor/weapons/misc.txt) y los 659 iconos
  originales (invgfx), todo a la vista sin scroll; muñeco con las cajas de D2
- ✅ Tocar objeto → tocar casilla vacía para moverlo; doble toque equipa/usa; en rojo lo que no puedes usar
- ✅ Alijo de 10×10 con pestañas (se migran los alijos viejos); el Mercader vende cofres extra (hasta 4) y el
  **Cubo Horádrico** (3×4); se conservan entre partidas
- ✅ **Equipar lo mejor**, modo automático al recoger y prioridad Camino/Daño/Defensa; solo objetos de tu clase y camino
  (Arquera solo arcos y sin escudo, Jabalinas jabalina/lanza, Torbellino a dos manos, Martillos y Castigador una mano y
  escudo, objetos de clase solo para su dueño); nunca cambia un único o de conjunto
- ✅ **Botín solo de tu personaje (opción A)** en lo que cae y en la apuesta del Mercader; nuevas bases de D2 (jabalinas,
  lanzas, arcos, ballestas, cetros, mazas, mandobles, orbes, garras, cascos de Bárbaro, pieles de Druida, cabezas de
  Nigromante, escudos de Paladín)
- ✅ Mercader con **Vender todo** y **Vender todo excepto únicos, conjuntos, hechizos, joyas y runas** (doble toque)
- ✅ **Equipo permanente por clase**: lo de nivel alto se guarda en gris y se activa solo al llegar a su nivel
- ❌ Frenesí con dos armas (falta la segunda mano) → 0.65
- ❌ El equipo cambia el aspecto del héroe (capas de armadura del sprite) → 0.65
- ❌ Preguntar antes de cambiar un único por algo mejor (ahora simplemente no se toca) → 0.65

### 0.6.1 · Botín en el suelo como D2, mochila al triple, cinturón, elementos y arreglos ✅
**Menú del HUD**
- ✅ Los botones de Personaje, Inventario, Habilidades y Menú (minipanel de D2) se ven desde el inicio; el botón de la
  flecha del panel los oculta y los vuelve a mostrar (se recuerda)

**Botín en el suelo como el original**
- ✅ Los objetos caen con su animación original de "voltereta" (213 animaciones flp\*.dc6 de d2data, 658 objetos) y su
  sonido de caída (espada, hacha, arco, armadura ligera/de malla/de placas, casco, escudo, anillo, amuleto, poción,
  runa, talismán, joya, oro… 32 sonidos de d2sfx/d2exp)
- ✅ Etiqueta con el nombre sobre cada objeto con los colores de D2 (blanco normal, gris con ranuras, azul mágico,
  amarillo raro, dorado único, verde conjunto, naranja runas), apiladas para no taparse y encima de la oscuridad
- ✅ "Mostrar nombres en el suelo": siempre / solo importantes / nunca
- ✅ **Tocar la etiqueta recoge el objeto**; si no cabe, "No hay espacio" y se queda en el suelo
- ✅ Botón **Recoger todo** (aparece cuando hay objetos a la vista)
- ✅ Oro, pociones y runas se siguen recogiendo solos con el imán
- ✅ Duran más en el suelo: 2 min (únicos, conjuntos, palabras rúnicas y runas 5 min); lo que tiras tú se queda en el
  suelo hasta que lo toques

**Para que el inventario no se llene**
- ✅ **Mochila al triple: 10×12** (120 casillas). Solo la mochila se desplaza (se ven 4 filas, barra al lado); se llena
  por bloques de 4 filas, lo visible primero
- ✅ **Filtro de recogida** (menú de pausa y menú principal → "Botín y filtro de recogida") por rareza: únicos, conjunto,
  palabras rúnicas, raros, mágicos, normales con ranuras, normales, hechizos, runas y pociones
- ✅ **Auto-vender**: lo que el filtro no quiere se convierte en oro al pasar por encima
- ✅ **Solo mejoras**: normales/mágicos/raros solo si superan lo que llevas (misma puntuación que Equipar lo mejor)
- ✅ **Recoger equipo al pasar** (sí/no: con "no", todo el equipo se recoge tocándolo)
- ✅ Botón **Ordenar** en inventario, alijo (pestaña actual) y cubo: junta las pociones del mismo tipo en una pila
  (hasta 999) y coloca los objetos grandes primero para dejar el mayor hueco
- ✅ **Cinturón en el inventario**: sus 4 casillas aparecen debajo de la mochila; toca una poción de la mochila y luego
  una casilla del cinturón (o "Al cinturón"); desde el cinturón: Beber o "A la mochila"; doble toque bebe

**Arreglos**
- ✅ **Amazona Jabalinas lanzaba flechas**: su ataque básico ahora lanza **jabalinas** (sprite original) y las
  habilidades de arco quedan fuera del camino de Jabalinas (y las de lanza fuera del de Arquera): al elegir camino se
  devuelven y se reparten en las de lanza a los mismos niveles
- ✅ Revisados los 14 caminos: la **Druida Hombre lobo** ya no lanza hechizos elementales (Ráfaga ártica…) y la
  **Druida de viento** no usa ataques de bestia, como en D2
- ✅ **El Bárbaro lanzaba flechas** con Doble lanzamiento: ahora lanza **hachas arrojadizas** giratorias (sprite original)
- ✅ **Llamas "congeladas" al matar**: las flechas mágicas/de fuego/de frío dejaban su propio sprite como impacto y los
  efectos que aún cargaban se repetían en bucle; ahora usan su impacto real y terminan solos
  (arregla también cadáveres y efectos que se repetían)

**Elementos como en D2**
- ✅ Resistencias por elemento sacadas de monstats.txt (Normal): Zombis/Esqueletos 50 % veneno, Espectros 20 % físico y
  50 % veneno, Chamanes 25 % fuego, Cuervo de Sangre 50 % a todo, Andariel débil al fuego (−50 %) y 80 % veneno…
- ✅ Afijos de D2: Encantado de fuego/frío/rayos +75 % a su elemento, Resistente a la magia +40 % a fuego/frío/rayo; al
  llegar al 100 % es **inmune** (p. ej. Bishibosh: inmune al fuego). La barra del nombre muestra "Inmune al fuego", etc.
- ✅ Los golpes contra un inmune muestran "Inmune"; los números de daño ya muestran el daño real tras resistencias
- ✅ Inmunes al frío no se enfrían ni se congelan; inmunes al veneno no se envenenan (antes la inmunidad al veneno no
  funcionaba por un error de nombre)
- ✅ **Enfriado: el monstruo ataca y dispara a la mitad de velocidad**; congelado no ataca
- ✅ Dificultades Pesadilla/Infierno con sus resistencias más altas (0.83)

### 0.65 · Objetos originales de D2 + arreglos ✅
**Objetos de D2 (extraídos de los MPQ con sus nombres en español)**
- ✅ **498 bases** originales normales, excepcionales y de élite (armas, armaduras, cascos, escudos, guantes, botas,
  cinturones, anillos, amuletos y hechizos), con su daño, defensa, bloqueo, ranuras máximas y requisitos
- ✅ **587 prefijos y 574 sufijos mágicos** reales (por tipo de objeto y nivel), nombres en español con su género
  («Espada larga robusta de la ballena»); **raros** con 3–6 afijos
- ✅ **376 únicos** y **127 piezas de 33 conjuntos** con sus propiedades originales, bonificaciones de cada pieza,
  parciales del conjunto y de conjunto completo
- ✅ **33 runas** con sus propiedades de gems.txt (arma / casco y armadura / escudo) y **78 palabras rúnicas** (con su
  tipo de objeto y número de ranuras exactos: Acero, Perspicacia, Espíritu, Enigma, Infinito…)
- ✅ **~90 propiedades que funcionan**: daño %, daño mín./máx., daño contra muertos vivientes/demonios, golpe mortal,
  **golpe aplastante**, **heridas abiertas**, ignorar defensa, perforar, ralentizar/congelar al objetivo, **daño de
  fuego/frío/rayos/veneno/magia añadido**, +% daño de habilidades de un elemento, **−% resistencia enemiga**, defensa
  y defensa %, bloqueo, reducción de daño, recuperación de impacto, espinas, no se puede congelar, **resistencias**,
  absorción, atributos, vida y maná (fijos, % y por nivel), **regeneración de vida y de maná**, **robo de vida y de
  maná**, vida/maná al matar, daño recibido al maná, velocidad de ataque/lanzamiento/carrera, índice de ataque,
  hallazgo mágico y oro, experiencia, **+a todas las habilidades, +habilidades de clase, de pestaña y sueltas**
  (se ven en el árbol en azul), **auras de los objetos** y **probabilidad de lanzar habilidad** al golpear, al recibir
  un golpe, al matar o al subir de nivel
- ✅ Descripción al estilo de D2 (daño/defensa de la base, propiedades, ranuras, conjunto, Fuerza/Destreza/nivel
  requeridos en rojo si no llegas)
- ✅ Escala survivor: niveles, requisitos y Fuerza/Destreza de D2 a la mitad (una partida dura ~30 niveles)
- ✅ Botín solo de tu personaje (opción A) con las bases nuevas; armas de asta para Bárbaro y Paladín
- ✅ Los objetos de antes siguen funcionando
- ✅ Gemas y joyas (el cubo y las recetas) → hechas en la 0.7
- ✅ Usar las cargas de habilidad → hecho en la 0.7
- ✅ Frenesí con dos armas → 0.7 · ✅ que el equipo cambie el aspecto del héroe → 0.75
- ✅ Preguntar antes de cambiar un único → 0.7

**Arreglos**
- ✅ El cinturón del inventario usa las mismas casillas que la mochila
- ✅ La pestaña «Habilidades» del panel abre el árbol original de D2 (la de la plantilla con iconos genéricos ya no se
  usaba y gastaba los mismos puntos)

### 0.7 · Gemas, joyas, Cubo Horádrico, cargas y doble arma ✅
- ✅ **Gemas de D2**: amatista, topacio, zafiro, esmeralda, rubí, diamante y cráneo en sus 5 calidades (35), con sus
  propiedades originales en arma, casco/armadura y escudo; caen de los monstruos (más calidad cuanto más avanzas)
- ✅ **Joyas** mágicas, raras y únicas con sus afijos de D2; se engastan en cualquier ranura
- ✅ **Engastar** runas, gemas y joyas en cualquier objeto con ranuras (las palabras rúnicas solo con runas)
- ✅ **Cubo Horádrico: Transmutar** con las recetas de D2 y su lista dentro del cubo:
  3 gemas iguales → la siguiente calidad · subir runas (3 iguales hasta Lem, 2 desde Pul, con la gema que pide D2) ·
  3 pociones de vida + 3 de maná → rejuvenecedora · 3 rejuvenecedoras → completa · ranuras a un objeto normal
  (Ral+Amn+amatista perfecta, Tal+Thul+topacio perfecto, Ral+Thul+zafiro perfecto, Tal+Amn+rubí perfecto) ·
  único/conjunto a excepcional y a élite · rehacer mágico (3 gemas perfectas) y raro (6 cráneos perfectos) ·
  Hel vacía las ranuras
- ✅ **Cargas de habilidad**: se lanzan solas mientras queden; se llenan al empezar cada partida y el Mercader las recarga
  (las de Teletransporte no, sin teletransportes)
- ✅ **Doble arma**: el Bárbaro (y la Asesina con garras) puede llevar un arma de una mano en la mano izquierda (la
  izquierda aporta la mitad de su daño base y se ataca más rápido); Frenesí y Doble golpe ya van con dos armas
- ✅ **Equipar lo mejor pregunta** antes de cambiar un único o de conjunto (segundo toque = cambiarlo)
- ✅ Filtro de recogida con gemas y joyas
- ✅ Que se vea en el héroe el equipo (y las dos armas) → hecho en la 0.75

### 0.75 · El equipo se ve en el héroe + recetario del Cubo ✅
**El equipo se ve en el héroe**
- ✅ El héroe se compone **por capas en tiempo real como D2** (cabeza, torso, piernas, brazos, hombreras, mano derecha,
  mano izquierda y escudo) con el orden de dibujo original de cada fotograma (COF), sacado de d2char/d2exp: 7 clases,
  sus casco/armaduras (ligera, media y pesada)/armas/escudos originales
- ✅ Casco, armadura, arma, escudo y **segunda arma del Bárbaro** (y las dos garras de la Asesina) cambian el aspecto
  al equiparlos; los objetos excepcionales y de élite usan el gráfico que les da D2
- ✅ Animaciones según el tipo de arma: sin arma, una mano, estocada, dos manos, asta, bastón, arco, ballesta, garras,
  dos armas (quieto, correr, atacar, lanzar y golpe recibido)
- ✅ La Amazona empieza con arco (antes una daga que no se veía)
- ✅ Solo el héroe usa capas (los monstruos siguen pre-compuestos, sin perder FPS); la muerte usa el sprite de siempre
- ❌ En calidad Ultra el héroe usa los gráficos originales (las capas no están reescaladas con IA) → más adelante

**Recetario del Cubo Horádrico (todas las recetas)**
- ✅ **131 recetas originales** de cubemain.txt interpretadas tal cual: gemas (28), runas (32), pociones, ranuras,
  mejorar únicos y raros a excepcional/élite, **artesanía de Golpe, Sangre, Hechicero y Seguridad** (36), rehacer
  mágicos y raros, anillos/amuletos con prefijo (prismático, cobalto, coral, jade), 3 anillos → amuleto y al revés,
  hachas arrojadizas, escudo de puntas, espada de la sanguijuela, arma de asta cruel, objetos mágicos con ranuras,
  la Piedra de Jordan para raros, recargar cargas y vaciar ranuras con Hel
- ✅ **Recetario** (botón «Recetario del Cubo»): todas las recetas por categoría, cuáles puedes hacer y botón
  **Combinar** que toma solo los ingredientes de la mochila, el cubo y el alijo (las armas y armaduras solo de la
  mochila o el cubo; si tienes un objeto seleccionado, usa ese) y deja el resultado en la mochila
- ✅ «Transmutar» sigue funcionando con lo que pongas a mano en el cubo
- ✅ Objetos **artesanales** (color naranja como en D2) con sus propiedades fijas + 1-4 afijos
- ❌ Recetas de misiones, portales (vacas, Pandemonio), flechas/virotes y reparar: no existen en el survivor

### 0.76 · Arreglos urgentes ✅
**Menú de pausa seguro**
- ✅ «Salir de la partida» pide confirmación («¿Seguro que quieres salir?» Sí / No)
- ✅ Los botones del menú no se activan con el toque que cerró otro panel (al volver de Opciones gráficas el dedo caía
  sobre «Salir» y cerraba la partida): un toque solo cuenta si empieza y termina en el mismo botón, y los botones
  quedan inactivos un instante al abrir cada panel

**Cambio de camino (clase) bien hecho en los 7 personajes y sus 14 caminos**
- ✅ Al elegir camino se borran TODAS las habilidades anteriores, activas y **pasivas**, y se devuelven todos los
  puntos para repartirlos solo en las del camino elegido (comprobarlo uno a uno con pruebas automáticas)
- ✅ Si al camino aún le faltan habilidades o pasivas para llenar las casillas (por nivel), se completan con las más
  populares de ese camino/clase (p. ej. Hombre lobo a nivel 12), nunca con las de otra arma
- ✅ **El arma del camino se equipa y se ve**: Jabalinas/Lancera recibe una jabalina o lanza (y deja el arco),
  Arquera un arco, Torbellino un arma a dos manos, Martillos/Castigador arma de una mano y escudo, Nigromante
  invocador/veneno su varita y cabeza, Hechicera su bastón u orbe, Asesina sus garras…; el arma que no es del
  camino se desequipa a la mochila y no se dibuja
- ✅ Revisar que ninguna habilidad del camino use el arma equivocada (Lancera con lanza/jabalina en la mano)

- ✅ El botón Atrás de Android cierra la ventana abierta o pausa (ya no cierra el juego)
- ✅ Casillas de apoyo: auras al 50 % (Paladín), maldiciones (Nigromante), Garras de fuego y Hambre nuevas (Hombre lobo)
- ✅ La Asesina empieza con katar y el Druida con porra (antes llevaban armas que no podían usar)

**Héroe**
- ✅ El héroe se veía pixelado y naranja al recibir un estado (quemado/maldición): el tinte de estado se hacía a media
  resolución sobre las capas nuevas; hacerlo a resolución completa

### 0.77 · Hoja de personaje, equilibrio de maná y menú de Esc de D2 ✅
- ✅ Debajo de cada atributo: qué te da ahora, cuánto sube por punto y el tope (p. ej. Energía 45 → +2 de maná por
  punto, 83 de maná, regeneración 1,19/s; Vitalidad → vida por punto de tu clase)
- ✅ Estadísticas completas: vida y maná (actual / máximo), regeneración de vida y de maná, daño físico y mágico por
  tipo (fuego, frío, rayo, veneno), velocidad de ataque/lanzamiento/carrera, robo de vida/maná, golpe aplastante,
  resistencias con su máximo (75 %), hallazgo mágico y oro, +habilidades
- ✅ **Vida como D2**: hoy la vida es el doble de la de D2 (Nigromante nivel 10 con 40 de Vitalidad: D2 = 108, juego = 217)
  porque el survivor tiene hordas; el maná ya es exacto (83). Opción: vida exacta de D2 y ajustar el daño de los
  monstruos, o mantener ×2 y mostrarlo claro en la hoja → **decidido: se mantiene ×2** (equilibrada con el daño de
  las hordas) y la hoja lo explica
- ✅ **Regeneración de maná de los magos**: en D2 todas las clases rellenan la barra en 120 s y la diferencia sale
  del maná por punto (Hechicera/Nigromante/Druida 2, Asesina 1,75, Amazona/Paladín 1,5, Bárbaro 1). Como aquí se
  lanza mucho más, cada clase rellena en un tiempo distinto: Hechicera 45 s · Nigromante 50 s · Druida 55 s ·
  Asesina 60 s · Amazona y Paladín 65 s · Bárbaro 70 s
- ✅ Cada punto de Energía por encima del inicial da además **+1 % de regeneración de maná** (la Energía ayuda dos
  veces). Ejemplo nivel 10 con 30 puntos en Energía: Hechicera 1,6 → 3,3/s, Nigromante 1,4 → 2,5/s, Bárbaro 0,7 → 0,9/s
- ✅ **Fix: sin maná ya no se lanzan habilidades.** Antes cada habilidad sin maná disparaba un ataque normal extra
  (la Amazona parecía seguir lanzando Disparo múltiple, Flecha mágica…). Ahora solo queda el ataque normal, que en D2
  no gasta maná; la Hechicera y el Nigromante, que no tienen otro, golpean con el arma. Revisado en las 7 clases
- ✅ **Fix: cambiar sprites Clásicos/Escalados te sacaba de la partida**: al aceptar se recargaba el juego. Ahora se
  cambian en caliente, sin salir (el suelo cambia en la siguiente partida)
- ✅ **Menú de Esc como el de D2**: fuente original de los menús y pentagramas giratorios. Opciones · Salir de la
  partida · Volver a la partida; Opciones → Vídeo · Pociones automáticas · Botín y filtro · Menú anterior.
  «Menú anterior» queda abajo, donde está «Volver a la partida», nunca encima de «Salir»
- ✅ Ventanas de opciones y la confirmación de salir con la misma fuente de D2

### 0.78 · Hechizos, hoja de personaje de D2 y arreglos ✅
- ✅ Los 3 tamaños con sus afijos originales: Hechizo pequeño (1×1), grande (1×2) y gigante (1×3), con vida, maná,
  resistencias, daño, regeneración de maná, hallazgo mágico… y en el gigante **+1 a una rama de habilidades**
- ✅ Funcionan desde la mochila como en D2, sin el tope actual de 6
- ✅ **Hechizos únicos «chetados» con probabilidad muy baja**: Aniquilus (+1 a todas las habilidades, +atributos,
  +resistencias, +experiencia), Antorcha del Fuego Infernal (+3 a las habilidades de una clase, +atributos,
  +resistencias) y Fortuna de Gheed (+oro, +hallazgo mágico, precios más bajos). Solo uno de cada en el inventario,
  como en D2, y con su probabilidad propia muy pequeña (de jefes o élites) en lugar de las misiones de Diablo Clon y Uber
- ✅ Los hechizos no funcionan hasta su nivel (como en D2); la Antorcha da +3 a las habilidades de **tu** clase y su
  Tormenta de fuego funciona desde la mochila; la Fortuna de Gheed rebaja los precios del Mercader
- ✅ **Hoja de personaje original de D2** (la del juego, con sus casillas): nivel, experiencia, atributos con el botón +
  de D2, daño, índice de ataque, defensa, vida, maná, robo y resistencias. Al tocar un atributo se explica a la
  derecha qué da, por punto, ahora / con tus puntos / máximo
- ✅ **Fix: la Lancera lanzaba abanicos de 10+ jabalinas.** En D2 ninguna habilidad lanza varias jabalinas a la vez
  (Furia de rayos se divide en rayos al impactar). El ataque normal subía de proyectiles con el nivel; ahora lanza
  una jabalina o flecha, como el original (Dientes sigue lanzando varios, como en D2)
- ✅ **Fix: las «llamas» congeladas al matar.** Eran el espíritu que sale de las Pícaras corruptas al morir (y el cuerpo
  de los Espectros, la muerte de Andariel y del Lobo espiritual): en D2 esa capa se suma a la luz, pero se había
  extraído opaca y oscura, y el último fotograma se quedaba fijo en el cadáver. Re-extraídas (originales y con IA):
  ahora brillan, se van y el cadáver queda limpio; los Espectros se desvanecen sin cadáver
- ✅ Nubes de Jabalina venenosa/de plaga verdes que se disipan poco a poco
- ✅ **Rendimiento**: los textos del HUD se dibujaban letra a letra (unos 300 dibujos por fotograma); ahora cada texto
  se compone una vez. Junto con el abanico de jabalinas, era lo que más bajaba los FPS en las hordas grandes

### 0.79 · Arreglos ✅
- ✅ **Amazona a nivel 1 con lanza disparando flechas**: la memoria de equipo le ponía la jabalina de una partida
  anterior. Ahora siempre empieza con arco (la lanza/jabalina recordada va a la mochila y se equipa sola al elegir
  la Lancera; con la Arquera se queda el arco) y el ataque normal sigue al arma que lleva (lanza → jabalinas)
- ✅ **Tirones al subir de nivel y al golpear**: los efectos de las habilidades nuevas y las animaciones del héroe
  (recibir golpe…) se cargaban y decodificaban justo al usarse por primera vez. Ahora se precargan al empezar la
  partida y se decodifican fuera del dibujo
- ✅ El brillo del botón AUTO usaba un desenfoque en cada fotograma (muy caro en el móvil): ahora es una imagen fija
- ✅ El destello del héroe al recibir daño ya no crea copias teñidas (segunda pasada aditiva, como los enemigos)
- ✅ Menos memoria de vídeo para copias teñidas (700 en vez de 3000)
- ✅ **Red de conmoción (Asesina) como en D2**: usaba el Rayo cargado de la Hechicera. Ahora lanza sus púas (gráfico
  original «shock field in air») que caen en abanico alrededor del enemigo y forman la red de rayos en el suelo
  («shock field on ground»)

### 0.79.1 · Rendimiento ✅
Medido con Chrome y la CPU ralentizada ×4 (como un móvil): picos de hasta 450–530 ms en partida y 130–150 ms en
la primera subida de nivel. Ahora: máximo ~100–130 ms en partida y 65–85 ms al subir de nivel.
- ✅ **Tirones al atacar y al subir de nivel**: las hojas del héroe por capas, los monstruos, los efectos, el atlas de
  árboles y los iconos de habilidades se cargaban como `<img>`; aunque se decodificaban al precargar, el navegador
  podía tirar esa decodificación y repetirla en el hilo principal al dibujarlas (hasta ~0,5 s en el primer golpe).
  Ahora se cargan como `ImageBitmap` decodificado fuera del hilo principal y se quedan listos
- ✅ **Círculos oscuros en el suelo**: era la sombra de los árboles, dibujada en el ancla de D2 (~170 px por debajo
  del tronco). Ahora va al pie del tronco
- ✅ Solo se dibujan los árboles que se ven (antes, todos en cada fotograma)
- ✅ El HUD viejo de la plantilla (oculto) ya no rehace su DOM ni reescribe sus textos en cada fotograma
- ⚠️ Las imágenes ya no se pueden descartar de la memoria (~260 MB decodificados con sprites SD). Si algún móvil
  modesto se queda sin memoria, cargar los monstruos por zona en lugar de todos al empezar

### 0.8 · Menús originales de D2 ✅
Gráficos sacados de `d2data`, `d2exp` y `Patch_D2` (`tools/d2/extract_frontend.py` y `extract_panels.py`).
- ✅ **Menú principal original**: fondo de LoD, logo de Diablo II en llamas animado y botones de piedra. Sus submenús
  (Opciones, Modos de juego, Logros y ayuda) llevan a todo lo de antes: diario, racha, speedrun, clasificación,
  repetición, zona, tutorial, logros, actualizaciones…
- ✅ **Un jugador → selección de personaje como D2**: personajes con nombre (varios, también de la misma clase), en dos
  columnas con su clase en miniatura; crear, borrar (con confirmación) y aceptar. Sin personajes va directo a crear
- ✅ **Crear personaje junto a la hoguera**: las 7 clases con sus animaciones originales **reescaladas con IA** (×2,
  Real-ESRGAN): quietas, se iluminan al pasar el ratón, al elegirla se acerca al fuego y al cambiar vuelve a su sitio;
  nombre (2–15 letras, sin repetir) y Aceptar entra a jugar. Solo se carga lo que se ve y se libera al jugar
- ✅ **Guardar y salir** (menú de Esc): guarda la partida en curso del personaje (tiempo, nivel, experiencia, vida,
  maná, equipo, mochila, cinturón, oro, habilidades, camino, jefes ya vencidos) y al elegirlo se continúa. La arena
  vuelve limpia (sin monstruos ni botín del suelo). Al morir o «Salir sin guardar», la siguiente empieza de cero
- ✅ **Opciones del menú de Esc como D2**: Sonido, Vídeo, Automapa, Configurar controles, Pociones, Botín
- ✅ **Sonido**: volumen general, efectos, música, música sí/no y silenciar todo
- ✅ **Automapa**: minimapa en una esquina (tamaño, esquina, opacidad, todos los monstruos o solo jefes y élites);
  el héroe con la cruz del automapa de D2, jefes, únicos, campeones y botín único/de conjunto
- ✅ **Configurar controles**: tamaño de los botones táctiles, vibración y cambiar teclas
- ✅ **Inventario, alijo, cubo y Mercader con los gráficos de D2**: el equipo sobre el panel original de D2 con cada
  casilla en su sitio, celdas de la rejilla, pestañas y botones de piedra, textos dorados (sin aspecto de plantilla)

### 0.8.1 · Arreglos ✅
- ✅ **Menús a pantalla completa** (PC y móvil): la escena de 800×600 se escala a la altura y lo que sobra a los lados se
  rellena prolongando el fondo (en espejo, difuminado y oscurecido hacia el borde; en la selección, con la escena del
  menú para no copiar el marco). Salir y Aceptar van a los bordes de la pantalla, como en D2 Resurrected
- ✅ **Esc con una ventana de opciones abierta** (vídeo, sonido, automapa…): antes reanudaba la partida con la ventana
  delante y te atacaban. Ahora Esc cierra la ventana y el juego sigue en pausa; otro Esc vuelve al menú de pausa
  principal y el siguiente reanuda (lo mismo con P, el mando y el botón táctil)
- ✅ **Nigromante: Dientes en abanico** (cono fijo de 40°: con 3 se ven separados, con 12 un cono denso como en D2) y
  **camino de Huesos** (Dientes, Lanza de hueso, Espíritu de hueso, Explosión de cadáver, Amplificar daño y Decrepitud;
  Dientes sube de nivel). Dientes también entra en la build universal (antes del nivel 12). La ventana de caminos
  reparte el ancho entre todos los caminos de la clase
- ✅ **Candado en los objetos** (🔒 desde el detalle del objeto, en mochila o alijo): «Vender todo», vender uno a uno y la
  auto-venta al pasar por encima no lo tocan
- ✅ **Druida: Fisura** con sus gráficos de D2 (grietas de lava en el suelo que escupen fuego alrededor del objetivo);
  antes dejaba caer el Volcán desde el cielo

### 0.8.2 · Habilidades fieles a D2 ✅
- ✅ **Abanicos como D2**: Disparo múltiple (2 flechas al nivel 1, +1 por nivel, abanico de 60°) y Rayo cargado (90°);
  Dientes ya en la 0.8.1
- ✅ **Campo estático**: quita el 25 % de la vida actual en todos los niveles (crece el radio)
- ✅ **Celo**: 2 golpes al nivel 1 y +1 por nivel hasta 5
- ✅ **Chorros continuos**: Infierno, Ráfaga ártica y Furia de cuchillas lanzan un chorro durante un momento (mismo daño
  por segundo que antes)
- ✅ **Invocaciones**: Lobos espirituales +1 por nivel (hasta 5), Lobos feroces +1 por nivel (hasta 3), Revivir tantos
  como nivel (hasta 20) durante 180 s, **un solo gólem a la vez** (otro tipo retira al anterior)
- ✅ **Trampas de la Asesina**: hasta 5 a la vez de cualquier tipo; la sexta reemplaza a la más vieja
- ✅ **Cargas de las artes marciales**: Golpe del tigre, de cobra, Puños de fuego, Garras de trueno, Hojas de hielo y
  Golpe real acumulan hasta 3 cargas (orbes de colores sobre la Asesina); Garra, Zarpa y Cola de dragón las liberan
  (cada efecto × sus cargas). Sin remate equipado se liberan solas al llegar a 3
- ✅ **Druida: tercer camino «Hombre oso»** con el sprite de oso de D2 (reescalado con IA): más vida, defensa y daño, algo
  más lento; Destrozar (+20 % por golpe seguido, hasta 3), Onda de choque (aturde alrededor), Licantropía, Grizzly y
  Roble sabio. Las transformaciones que son prerrequisito de otro camino no ocupan casilla ni transforman
- ✅ El árbol de habilidades muestra proyectiles, golpes, chorro, cargas y remates por nivel
- ✅ *(decidido)* **Rayo sagrado y Santuario** siguen dañando a todo (excepción a la regla de D2: el Paladín no tiene
  más ataques a distancia)

### 0.82 · Cinemáticas y música ✅
- ✅ Intro de Diablo II y de Lord of Destruction al abrir el juego (se saltan con un toque o tecla; menú CINEMÁTICAS para volver a verlas)
- ✅ Música original por zona del Acto I, del menú y de Andariel, con fundido
- ✅ Letra de los menús de D2 más viva y tinte al pasar el ratón en PC

### 0.83 · Survivor completo ✅
- ✅ Parte 1: Actos II–V encadenados tras cada jefe final (Duriel, Mefisto, Diablo, Baal), seis zonas por acto con su suelo, vegetación, monstruos de levels.txt, únicos (Coldworm, Radament, El Invocador, Sszark, Endugu, Consejo, Izual, Hefasto, Shenk, Nihlathak, Ancestros) y música original; niveles de monstruo por acto; guardar y continuar en cualquier acto
- ✅ Parte 2: dificultades Normal / Pesadilla / Infierno como D2 (resistencias −40 % / −100 %, monstruos de nivel 36–72 y 67–95, más resistencias e inmunidades en Infierno, mejor botín). Tras vencer a Baal la partida sigue en la siguiente dificultad, y al entrar con el personaje se elige cualquiera ya desbloqueada
- ✅ Balance inicial de los Actos II–V (daño recortado en los actos altos; afinar con lo que se vea jugando) y rendimiento: sombras y barras de vida en una sola pasada, sin relleno de fondo de más
- Pulido (después): sprites HD con IA de los monstruos de los Actos II–V (ahora usan los originales también en HD)

### 0.85 · Historia del Acto I ✅
- ✅ Parte 1: modo Historia (se elige al entrar con el personaje: Historia o Survivor). Campamento de las Pícaras con el mapa real de D2 (DS1 + DT1: empalizada, tiendas, carros, río y puente), colisión con muros y tiendas, minimapa con el dibujo del mapa, música del campamento. Akara, Kashya, Charsi, Gheed y Warriv en sus puestos: menú del PNJ (Hablar, Comerciar, Cancelar), presentación (la propia de tu clase si la tiene) y chismes con su voz original en español y el texto subiendo al ritmo de la voz; lo ya oído se guarda en el personaje
- ✅ Parte 2: Guarida del mal completa: Akara la encarga tras presentarse; salida del campamento por el puente al Páramo de Sangre (campo con sus hordas y la boca de la cueva); la Guarida es un laberinto real de D2 (salas de cueva originales encajadas según sus salidas, dos variantes) con grupos que despiertan al acercarte, Cadáver Ensangrentado en su sala y «Monstruos restantes»; al limpiarla, Akara da un punto de habilidad. Todos los PNJ comentan la misión según cómo vaya. Al morir en la Historia se reaparece en el campamento. Monstruos sin atravesar paredes
- ✅ 0.85 (arreglo): doble arma fiel a D2 (Asesina con dos garras, Bárbaro con dos armas a una mano, arrojadizas y mandobles a una mano; Torbellino con cualquier arma cuerpo a cuerpo; se cambia la peor mano)
- ✅ Parte 3: las seis misiones del Acto I. Campos encadenados (Páramo de Sangre, Campo Frío, Campo Pedregoso, Bosque Oscuro, Pantano Negro, Tierras Altas de Tamoe) con sus hordas, y mapas reales de D2: Cementerio (Cuervo Sangriento), Barracones (laberinto de salas reales con el Herrero y el Malaise), Torre (sótano con la Condesa, que suelta runas), Tristán (mapa original), Catacumbas y Cubil de Andariel. Objetos originales: Piedras de Cairn (se tocan y abren el portal rojo), Árbol de Inifuss, tomo mohoso, jaula de Caín y Malaise. Diálogos de cada paso con voz; recompensas de D2 (punto de habilidad, pícara de Kashya como mercenaria, objeto de Charsi, anillo de Akara). Deckard Caín llega al campamento tras rescatarlo. Portal al campamento (botón o tecla B). Cinemática del final del Acto I al hablar con Warriv
- ✅ 0.8.51: en la Historia los proyectiles chocan con las paredes (en el Survivor las siguen atravesando a propósito)

### 0.9 · Historia de los Actos II y III ✅
- ✅ Parte 1: Lut Gholein con el mapa real de D2 (palacio, muelle, murallas y desierto) y sus PNJ en sus puestos: Atma, Drognan, Fara, Greiz, Elzix, Lysander, Meshif, Geglash, Jerhyn (a la puerta del palacio), Warriv, Deckard Caín, guardias y vecinos. Diálogos del Acto II con su voz original (presentación, la de tu clase, chismes y cada misión). Tras Andariel, Warriv te lleva al este («Ir al este» / «Ir al oeste»). Salida al desierto por la puerta oeste: Arenas Rocosas, Colinas Áridas, Oasis Lejano y Ciudad Perdida con sus hordas. Trampillas a las Cloacas (laberinto real de salas de D2, dos variantes) con Radament en su cubil: misión Cubil de Radament completa (Atma la encarga, Radament suelta el Libro de Habilidad: +1 punto). Música de Lut Gholein. Arreglo: la Condesa ya se ve
- ✅ Parte 2: El bastón horádrico y Sol mancillado. Radament suelta el pergamino; Caín te guía según las piezas que llevas (con su voz). Salas de la Muerte (laberinto real de tumbas, Bloodwitch la Salvaje y el cofre del Cubo), Cubil de Gusanos (túneles reales, Coldworm el Excavador y el cofre del Bastón de los Reyes) y Templo de la Garra Viperina (sala real del altar, Fangskin): al coger el Amuleto de la Víbora se destruye el altar y vuelve el sol; con las tres piezas el Cubo une el bastón. Al entrar en la Ciudad Perdida el sol se oscurece. Nuevo campo: Valle de las Serpientes. Las piezas se ven en el seguimiento de misiones
- ✅ Parte 3: Santuario arcano, El invocador y Las siete tumbas. Drognan te manda al palacio (los guardias ya dejan pasar): Harén y Sótano del palacio con sus mapas reales, portal al Santuario Arcano (pasarelas reales sobre el vacío). El Invocador guarda el diario de Horazón: al leerlo se abre el portal rojo al Cañón de los Magos, con siete tumbas y el símbolo ✶ en la verdadera. Tumbas reales de Tal Rasha; en la verdadera pones el bastón horádrico en el orificio y se abre el portal al Cubil de Duriel (mapa original). Jerhyn da y recibe las misiones; al terminar, la cinemática original del final del Acto II. Acto II completo
- ✅ Parte 4: Acto III completo. Meshif navega de Lut Gholein a los Muelles de Kurast (mapa real, PNJ con sus voces: Ormus, Alkor, Asheara, Hratli, Natalya, Meshif y Caín). Campos: Bosque de Arañas, Gran Pantano, Selva Desolladora, Kurast Inferior, Bazar, Kurast Superior y la Calzada. Mapas reales: Caverna de Arañas (ojo), Mazmorra de los Desolladores (cerebro), Cloacas de Kurast (corazón), Templo en ruinas (tomo de Lam Esen), Travincal (Gran Consejo, Rompecabezas y orbe impositora), Prisión del Odio y la sala de Mefisto. Las seis misiones con sus recompensas de D2 (+5 atributos, anillo de Ormus, Poción de vida +20) y la cinemática del final del Acto III

### Pendiente
- ✅ 0.6 Inventario de D2 + Equipar lo mejor + Vender todo · ✅ 0.6.1 Botín en el suelo como D2 + mochila 10×12 + cinturón + elementos · ✅ 0.65 Objetos originales de D2 · ✅ 0.7 Gemas, joyas, Cubo, cargas y doble arma · ✅ 0.75 El equipo se ve en el héroe + recetario del Cubo 
- ✅ 0.76 Arreglos urgentes · ✅ 0.77 Hoja de personaje, maná y menú de Esc · ✅ 0.78 Hechizos, hoja de personaje de D2 y arreglos · ✅ 0.79 Arreglos · ✅ 0.79.1 Rendimiento · ✅ 0.8 Menús originales de D2 · ✅ 0.8.1 Arreglos · ✅ 0.8.2 Habilidades fieles a D2 · ✅ 0.82 Cinemáticas y música · ✅ 0.83 Survivor completo
- ✅ 0.85 Historia del Acto I · ✅ 0.9 Historia de los Actos II y III · ✅ 0.92 Guía de misión · ✅ 0.93 Historia con dificultad original · ✅ 0.97 Historia de los Actos IV y V · ✅ 0.95 Survivor: actos de 30 min · ✅ 0.96 Roster de villanos · ✅ 0.965 Legibilidad y móvil · ✅ 0.975 Modos de cámara · ✅ 0.97.5 Transiciones sin pantalla negra · ✅ 0.98 Botín fiel a D2 · ❌ 0.99 Historia fiel al original · ❌ 1.0

## Fase 1 — Modo Survivor sólido (0.2 → 0.8)

| Ver. | Qué se hace | MPQ |
| --- | --- | --- |
| **0.2 · Núcleo D2** | HUD real de D2 (panel inferior, globos de vida/maná, cinturón, fuente D2). Stats, maná, regeneración y pociones como en D2. Ataque inicial por clase (tabla), Golpe Devastador y auto-asignación de puntos por clase. Sonidos básicos (golpes, pociones, muerte). | d2data, d2sfx |
| **0.3 · Habilidades** | Árbol de habilidades **idéntico al original** (panel, 3 pestañas por clase, iconos, requisitos de nivel y prerrequisitos, sinergias). Entran las habilidades clave de cada pestaña como armas automáticas, con los espacios 6 activas + 4 pasivas (+ aura del Paladín); las de teletransporte o salto se quedan en el árbol bloqueadas o sustituidas. **Auto-aprender** con build típica por clase, con un botón llamativo: al activarlo, brillo dorado, partículas de fuego, sonido de subida de nivel y aviso en pantalla; al desactivarlo, se apaga con humo y sonido grave. Efectos de hechizo originales (missiles) y sus sonidos. | d2data, d2sfx |
| **0.4 · Acto I en serio** | Pantalla completa a cualquier resolución (sin franjas ni HUD recortado), joystick táctil dinámico y actualizador rápido (descarga nativa en paralelo, solo lo cambiado). Suelo y decorado reales del Páramo de Sangre. Oleadas con comportamiento de D2 (el Chamán revive Caídos, Pícaras arqueras…). Campeones y únicos con afijos (Extra Rápido, Encantado de Fuego…). Jefes: Cadáver Ensangrentado, Bishibosh, Cuervo de Sangre, Griswold y Andariel como final de 15 min. | d2data |
| **0.4.1 · Rendimiento y opciones gráficas** | 60 FPS estables en móvil: hojas de sprites más pequeñas, tintes sin copiar hojas, suelo pre-escalado. Menú gráfico adelantado de la 0.6 (FPS 30/60/90/120/sin límite, resolución de render, calidad, contador de FPS, ajuste automático). Maná real en todas las habilidades. | — |
| **0.5 · Caminos de clase** | Del nivel 1 al 9 universal (ataque básico, Golpe Devastador y habilidades básicas de las 3 pestañas). Al **nivel 12** aparece "Elige tu camino" con las builds del documento (2 por clase, 5 activas + 5 pasivas): Amazona Jabalinas/Arquera, Bárbaro Torbellino/Frenesí, Nigromante Invocador/Nova de veneno, Paladín Martillos/Castigador, Hechicera Ventisca/Rayos, Asesina Trampas de rayos/Artes marciales, Druida Viento/Hombre lobo; y "Libre". Si no eliges se recuerda cada nivel; al 15 con auto-aprender se elige la típica. El camino guía el auto-aprender, el auto-reparto de stats (p. ej. Arquera a Destreza, siempre 10–15 % Energía) y las armas permitidas. Un cambio de camino por partida. Casillas: ataque básico fijo + **5 activas** del camino; **6 pasivas** (5 del camino + 1 libre; se abren 2 al empezar y en los niveles 12, 18, 24 y 30); Golpe Devastador fijo aparte. Las **sinergias** (Telequinesis, Muro de Hueso, Daga de Veneno…) funcionan siempre sin ocupar casilla. **Paladín**: aura principal + 1 aura secundaria al 50 %. **Druida**: +1 casilla de espíritu. **Bárbaro**: gritos como buffs automáticos sin casilla. Ajustes sin movimiento: Carga → Celo, Torbellino gira en el sitio. Transformación de Hombre lobo con su sprite. | d2data, d2char |
| **0.6 · Inventario de D2 y Equipar lo mejor** | **Inventario como el original**: rejilla de D2 (10×4) donde cada objeto ocupa su tamaño real (armaduras 2×3, anillos 1×1…), todo a la vista **sin scroll**, pensado para móvil; alijo con pestañas. El **Mercader vende el Cubo Horádrico** (3×4 de espacio extra, como en D2) y cofres de alijo adicionales. Botón **Equipar lo mejor** (y opción automática) que **solo toca objetos que tu personaje puede usar**: respeta clase y camino (Arquera solo arcos y sin escudo; Jabalinas con jabalina+escudo o lanza a dos manos; Torbellino a dos manos; Frenesí dos armas; Castigador siempre escudo; objetos de clase solo para su dueño) y nunca cambia un único o de conjunto por algo peor sin preguntar. Mercader con **Vender todo** y **Vender todo excepto únicos, de conjunto, joyas, talismanes y runas**. **Solo cae botín que tu clase puede usar** (opción A: nada de basura de otras clases). **Memoria permanente del equipo**: cada clase guarda lo que lleva puesto entre partidas (el alijo es común); como cada partida empieza en nivel 1, un objeto con requisito de nivel queda guardado en gris y **se activa solo al alcanzar su nivel** en la partida. El equipo cambia el aspecto del héroe. | d2data, d2char |
| **0.6.1 · Botín en el suelo y menú fijo** | Botones de Personaje/Inventario/Habilidades/Menú visibles desde el inicio (se ocultan con su botón). Los objetos caen al suelo con la voltereta y el sonido originales y una **etiqueta con su nombre y color de D2**; el equipo se recoge tocándolo (oro, pociones y runas siguen yendo solos). **Mochila al triple (10×12) con scroll solo en la mochila**, **filtro de recogida** por rareza, **auto-vender basura** (se convierte en oro), **solo mejoras**, **Recoger todo** y **Ordenar** inventario/alijo, para que la mochila no se llene. | d2data, d2sfx |
| **0.65 · Objetos originales de D2** | **Todos los objetos de D2** extraídos de los MPQ con sus nombres en español e iconos originales: bases normales/excepcionales/élite, prefijos y sufijos reales, **raros**, **únicos** (~380), **de conjunto** (~125), **talismanes** pequeños, grandes y grandes talismanes, **joyas**, **gemas**, **runas y palabras rúnicas**. **Propiedades clave que funcionan** (~40–50): vida, maná, regeneración de vida y maná, robo de vida y maná, resistencias, +habilidades (de clase, de pestaña y sueltas), velocidad de ataque y de carrera, daño y daño %, crítico/golpe mortal, golpe aplastante, herida abierta, reducción de daño, índice de ataque, defensa, bloqueo, hallazgo mágico y oro, probabilidad de lanzar habilidades al golpear o al ser golpeado, auras de palabras rúnicas. Las propiedades sin sentido en un survivor (durabilidad, aguante, patada, cantidad de arrojadizas, reparación) se muestran pero no hacen nada, y las cargas de Teletransporte se cambian por otra propiedad (sin teletransportes). **Botín solo de tu clase (opción A)**: todo lo que cae lo puede usar tu personaje (objetos de clase solo los suyos, armas y armaduras que puede llevar). | d2data, d2exp |
| **0.7 · Gemas, joyas, Cubo y doble arma** | Gemas de D2 (7 tipos × 5 calidades) y joyas para engastar; **Cubo Horádrico con las recetas originales** (gemas, runas, pociones, ranuras, mejorar únicos, rehacer mágicos/raros, vaciar ranuras); cargas de habilidad; Bárbaro con dos armas; Equipar lo mejor pregunta antes de cambiar un único. | d2data |
| **0.75 · El equipo se ve en el héroe** | Héroe compuesto por capas en tiempo real como D2 (casco, armadura ligera/media/pesada, arma, escudo, segunda arma) con las animaciones de cada tipo de arma. | d2char, d2exp |
| **0.76 · Arreglos urgentes** ✅ | Confirmar al salir y menú sin toques fantasma; cambio de camino que borra todas las habilidades (también pasivas) y rellena con las populares; el arma del camino se equipa y se ve; tinte de estado del héroe a resolución completa. | — |
| **0.77 · Hoja de personaje y equilibrio** ✅ | Cada atributo explica qué da, por punto y su tope; estadísticas completas; vida ×2 explicada; los magos regeneran más maná (por clase y +1 % por punto de Energía). | — |
| **0.78 · Hechizos (talismanes)** ✅ | Hechizo pequeño, grande y gigante con sus afijos (+1 a rama en el gigante); únicos chetados (Aniquilus, Antorcha, Gheed) con probabilidad muy baja. | — |
| **0.8 · Menús originales de D2** | Menú principal con el logo en llamas, selector oficial de personajes con animaciones reescaladas con IA, menú de pausa como D2 (Opciones, Guardar y salir), paneles con gráficos de D2. | d2data, d2exp |
| **0.82 · Cinemáticas y música** | Intros de D2 y LoD, música original. | d2video, d2xvideo, d2music, d2xmusic |
| **0.83 · Survivor completo** | Actos II–V como zonas survivor con sus monstruos y jefes (Duriel, Mefisto, Diablo, Baal). Dificultades Normal/Pesadilla/Infierno. Pasada de balance y rendimiento en móvil. | d2exp, d2data |

**Hito 0.83**: Survivor completo y disfrutable, con toda la interfaz de D2.

## Fase 2 — Modo Historia (0.85 → 0.97)

Estructura: zonas como mapas con objetivo (no mundo abierto con rutas complejas), con el ritmo de combate
del survivor y la narrativa de D2. Así los dos modos comparten sistemas y no se pisan.

**Muchos mundos, solo los esenciales**: cada zona clave de la historia es su propio mapa, con su suelo,
decorado y monstruos reales sacados de los MPQ (losetas DT1 y planos DS1 originales). No se hace todo el
mapa de D2 pieza a pieza: entran las zonas donde pasa la historia y sus misiones. Cada misión se cierra
con su **cinemática o escena oficial** de D2 y los diálogos con voz original.

Zonas previstas por acto (cada una con su misión y su jefe o evento):
- **Acto I**: Campamento de las Pícaras · Páramo de Sangre + Guarida del Mal · Campo Frío + Cementerio
  (Cuervo de Sangre) · Campos de Piedra + Tristram (rescate de Deckard Cain) · Torre Olvidada (Condesa) ·
  Cuartel/Herrero (Malus) · Catacumbas (Andariel) → cinemática del final del Acto I.
- **Acto II**: Lut Gholein · Alcantarillas (Radament) · Palacio y Santuario Arcano · Tumbas de Tal Rasha
  (Duriel) → cinemática del Acto II.
- **Acto III**: Kurast · Selva (Khalim y sus partes) · Templos · Travincal (Consejo) · Durance del Odio
  (Mefisto) → cinemática del Acto III.
- **Acto IV**: Fortaleza del Pandemonio · Llanuras de la Desesperación (Izual) · Río de Llamas (Forja
  Infernal) · Santuario del Caos (Diablo) → cinemática del Acto IV.
- **Acto V**: Harrogath · Asedio y Barricada (Shenk) · Monte Arreat (Anya, Nihlathak) · Cumbre (Ancianos) ·
  Fortaleza de la Piedra del Mundo (Baal) → cinemática final.

| Ver. | Qué se hace | MPQ |
| --- | --- | --- |
| **0.85 · Acto I historia** | Campamento de las Pícaras como base (Akara, Charsi, Kashya, Gheed, Warriv, Deckard Cain con sus paneles). Misiones en orden: 1) Guarida del Mal (exploración: limpiar la cueva), 2) Cementerio de las Hermanas (Cuervo de Sangre; criptas y mausoleos como zonas intermedias), 3) Piedras de Cairn/Tristram (Deckard Cain), 4) Torre Olvidada (Condesa), 5) Herramientas del Oficio (martillo de Charsi), 6) Catacumbas (pisos intermedios hasta Andariel). Mapas reales de D2 (planos DS1 y losetas DT1). **Automapa con edificios, paredes, entradas de cuevas, PNJ y tu posición** (como el de D2; en el modo survivor sigue el minimapa de arena). Diálogos completos de cada PNJ (presentación, chismes y cada paso de misión) con voces originales y subtítulos en español; registro de misiones. Mercenaria pícara opcional. | d2data, d2speech |
| **0.9 · Actos II y III** | **Lut Gholein** (Atma, Drognan, Elzix, Fara, Greiz, Jerhyn, Lysander, Meshif, Warriv, Deckard Cain). Misiones en orden: 1) La guarida de Radament, 2) El báculo de Horadric, 3) El sol corrupto, 4) El santuario arcano, 5) El Invocador, 6) Las siete tumbas (Duriel). **Docktown de Kurast** (Alkor, Asheara, Hratli, Ormus, Natalya, Meshif, Cain). Misiones: 1) El libro de Lam Esen, 2) La voluntad de Khalim, 3) La espada de la antigua religión, 4) El pájaro dorado, 5) El templo ennegrecido (Alto Consejo), 6) El guardián (Mefisto). Diálogos completos de cada PNJ (presentación, chismes y cada paso de misión) con voces originales y subtítulos en español; registro de misiones; automapa con edificios. | d2data, d2speech |
| **0.97 · Actos IV y V** ✅ | **Fortaleza del Pandemonio** (Tyrael, Halbu, Jamella, Cain). Misiones: 1) El ángel caído (Izual), 2) La forja infernal (Hefasto), 3) El fin del terror (Diablo). **Harrogath** (Larzuk, Malah, Qual-Kehk, Anya, Nihlathak, Cain). Misiones: 1) Asedio de Harrogath (Shenk), 2) Rescate en el monte Arreat, 3) Prisión de hielo (Anya), 4) Traición en Harrogath (Nihlathak), 5) Rito de iniciación (Ancestros), 6) Víspera de la destrucción (Baal). Diálogos completos con voces originales y subtítulos, registro de misiones y automapa. | d2exp, d2speech, d2xtalk |

## Fase 3 — Cinemáticas (paralela a la Fase 2)

Las cinemáticas originales están en `d2video.mpq` y `d2xvideo.mpq` (formato Bink); ffmpeg las convierte a WebM.
Ya están todos los MPQ (también `d2speech.mpq`, `d2xtalk.mpq` para voces y `d2music.mpq`, `d2xmusic.mpq` para música).
No se suben al repositorio: solo lo que se extrae de ellos.

Cada versión de la historia entra con sus mapas, misiones y cinemática a la vez:
- **0.82**: intro de D2 al abrir el juego (y la del Lord of Destruction), que se puede saltar y volver a ver.
- **0.85**: mapas y misiones del Acto I + cinemática del final del Acto I (tras Andariel).
- **0.9**: Actos II y III + cinemáticas de Duriel y Mefisto.
- **0.97**: Actos IV y V + cinemáticas de Diablo y la final de Baal.
- En el modo Survivor, cada cinemática se ve al vencer al jefe final de su acto.

- **Historia**: intro y las cinemáticas oficiales entre actos, cada una al cerrar la misión que la dispara
  (Andariel → fin del Acto I, Duriel → Acto II, Mefisto → Acto III, Diablo → Acto IV, Baal → final).
- **Survivor**: la cinemática de cada acto se ve al desbloquear su zona, y la final al vencer a Baal.
- Siempre se pueden saltar y volver a ver desde el menú.

### 0.97 · Historia de los Actos IV y V ✅
- Tras Mefisto, su portal lleva a la **Fortaleza del Pandemónium** (mapa real; Tyrael, Caín, Halbu y Jamella con sus voces). Campos: Estepas Exteriores, Llanuras de la Desesperación, Ciudad de los Condenados y Río de Llamas. **El ángel caído** (Izual, +2 puntos de habilidad), **Forja del Infierno** (Hefasto guarda la forja; la piedra de Mefisto suelta runas) y **Final del terror**: el **Santuario del Caos** real con sus cinco sellos; cada grupo despierta a su guardián (Lord De Seis, Gran Visir, Infector de Almas) y, rotos todos, aparece Diablo en el pentagrama. Cinemática del final del Acto IV.
- Tyrael abre el camino a **Harrogath** (mapa real; Larzuk, Malah, Qual-Kehk, Nihlathak, Caín y Anya, con las voces de la expansión). Campos: Colinas Sangrientas, Tierras Altas Glaciales, Meseta de Arreat, Tundra Helada y Camino de los Antiguos. **Asedio a Harrogath** (Shenk; Larzuk abre huecos), **Rescate en el monte Arreat** (15 soldados; tres runas), **Prisión de hielo** (Río Helado real con Frozenstein; la poción de Malah descongela a Anya; +10 a todas las resistencias), **Traición de Harrogath** (portal de Anya a los Salones de Vaught; Nihlathak), **Rito del paso** (Cima del Arreat real; el Altar de los Cielos despierta a los tres Antiguos) y **Víspera de destrucción** (Trono de la Destrucción real con los esbirros de Baal; su portal a la Cámara de la Piedra del Mundo). Cinemática final de Lord of Destruction.

## 0.92 — Guía de misión (Historia) ✅

Un halo sobre la cabeza del héroe, con una flecha que apunta hacia el siguiente objetivo de la misión activa (como un
«ángel de la guarda»), para no perderse en los momentos complicados.

- Apunta a la salida, la entrada del calabozo, el objeto de misión, el jefe o el PNJ a quien volver, según el paso.
- Dentro de los laberintos, sigue el camino real (no en línea recta a través de las paredes).
- Se desvanece cerca del objetivo y se puede apagar en Opciones (activada por defecto en la Historia; en el Survivor no sale).
- Si hay varias misiones activas, guía a la última que avanzaste; tocando su nombre en el seguimiento se cambia.

## 0.93 — Historia con la dificultad del D2 original ✅

Que el modo Historia tenga el reto del D2 original, manteniendo las automatizaciones (auto ataque, pociones automáticas,
botín y equipo automáticos, guía de misión):

- Monstruos con los valores de D2: vida, daño, índice de ataque, defensa, resistencias y experiencia de monstats.txt según el
  nivel del área (Levels.txt) y la dificultad (Normal, Pesadilla, Infierno), sin el escalado por tiempo del survivor.
- Grupos del tamaño de D2 (normales, campeones y únicos con sus afijos), y los jefes con sus valores reales.
- Héroe con la vida, el maná y el aguante de D2 por clase, nivel y atributos; pociones con la curación original.
- Penalización de resistencias y de experiencia por dificultad, y al morir se pierde parte del oro como en D2.
- Campos con la densidad de monstruos de D2 (menos hordas que el survivor, pero más fuertes).
- El Survivor no cambia.

## 0.95 — Survivor: actos de 30 minutos ✅

Como en Vampire Survivors: cada mapa (acto) del Survivor dura 30 minutos en vez de 15; al minuto 30 llega el jefe final de ese
lugar (Andariel, Duriel, Mefisto, Diablo, Baal) y hay que vencerlo para pasar al siguiente mapa:

- Las seis zonas de cada acto pasan de 2,5 a 5 minutos, con más oleadas, campeones y únicos.
- Los jefes intermedios se reparten en esos 30 minutos y el jefe final del acto llega al minuto 30.
- La dificultad (vida, daño y densidad de las hordas) sube poco a poco durante todo ese tiempo, sin picos bruscos.
- El nivel de los monstruos sigue los rangos de D2 de cada acto, estirados a los 30 minutos.
- Solo cambia el Survivor; la Historia no tiene límite de tiempo.

## 0.96 — Roster de villanos (Survivor) ✅

- En crear personaje, la flecha **VILLANOS >** pasa al roster de villanos (y **< HÉROES** vuelve): una fila por acto y otra
  de mercenarios, cada uno con su sprite y animación originales; en sombra hasta desbloquearlo.
- 30 villanos: Cadáver Ensangrentado, Bishibosh, Cuervo de Sangre, Griswold, el Herrero, la Condesa, Andariel, Radament,
  Bloodwitch, Fangskin, el Invocador, Duriel, Sszark, Brujo Endugu, Sarina, Ismail, Mefisto, Izual, Hefasto, el Gran Visir,
  Lord De Seis, el Infector, Diablo, Shenk, Frozenstein, Nihlathak, los tres Ancianos y Baal.
- 4 mercenarios (héroes que no se podían jugar): Pícara, Guardia del desierto, Lobo de Hierro y Bárbaro de Harrogath.
- Cada uno: cuerpo del monstruo con su tamaño y color, ataques y hechizos con sus animaciones reales (se extrajeron las
  que faltaban: a2, sc), sus habilidades de D2 o las más parecidas en un árbol propio, y sus resistencias y debilidades.
  Estadísticas y equipo de una clase de D2 parecida. Sin caminos (juegan «libre»).
- Se desbloquean al vencer a ese jefe en el Survivor; los mercenarios, al jefe final de su acto. Solo juegan el Survivor.
- La Condesa, Bloodwitch, Fangskin, Sarina, los tres guardianes de los sellos y Frozenstein también salen ahora en el Survivor.
- Pendiente para más adelante: pasivas únicas por villano (más runas de la Condesa, etc.) y modos que no existen en los
  archivos (Tyrael quedó fuera).

## 0.97.5 — Transiciones sin pantalla negra (Historia) ✅

Hoy, al salir del campamento o de Lut Gholein, la pantalla se queda en negro mientras carga el área siguiente. Objetivo: que
se pase de un área a otra como en D2, andando y sin corte.

- ✅ Paso 1 (0.97.5.1): el área a la que vas se precarga al acercarte a su salida (cueva, puerta, borde del pueblo o del
  campo) y se entra sin fundido a negro; si aún no estaba lista, se sigue viendo la actual hasta que lo está.
- ✅ Paso 2a (0.97.5.2): los seis campos del Acto I (Páramo de Sangre, Campo Frío, Campo Pedregoso, Bosque Oscuro,
  Pantano Negro, Tierras Altas de Tamoe) son mapas de exterior como los de D2: generador con los bordes de árboles, la
  hierba y las piezas de relleno originales (piedras, vallas, corrales, campamentos de caídos, cabañas, ruinas, estanques,
  bosquecillos), salida O al área anterior y E a la siguiente, cuevas y objetos de misión en su sitio, con las hordas.
- ✅ Paso 2b (0.97.5.3): los campos de los Actos II y III también: desierto (bordes de rocas, dunas, huesos, carros, ruinas,
  oasis; las siete tumbas del Cañón de los Magos), selva (bloques de 32×32 con río, senderos y claros de arañas, ciénaga
  y pigmeos, como el laberinto abierto de D2) y Kurast (barrios bajos, bazar y Kurast superior con sus manzanas de casas).
  Los mapas grandes cargan sus piezas al verse.
- ✅ Paso 2c (0.97.5.4): los campos de los Actos IV y V: mesetas del Infierno (Estepas, Llanuras con Izual, Ciudad de los
  Condenados), Río de Llamas (laberinto de lava con la Forja, Hefasto y el Santuario), Colinas Sangrientas (las tiras del
  asedio con sus trincheras y el barranco), Tierras Altas, Meseta de Arreat, Tundra Helada y Camino de los Antiguos (con
  acantilados, empalizadas, granjas, pinos y nieve). Todos los campos de la Historia son ya mapas de D2.
- ✅ Paso 2d (0.97.5.5): cosidos. Cada campo se dibuja junto a sus vecinos (el pueblo y los campos de al lado), unidos por
  sus pasos: al otro lado del borde ya se ve el área siguiente y se cruza andando sin corte ni pantalla negra. Los Actos
  II y V avanzan hacia el oeste (Lut Gholein y Harrogath salen por el O). Los Muelles de Kurast salen por el N y la
  Fortaleza no tiene salida a pie: ahí el paso al primer campo es por precarga, también sin negro.
- Paso 2 (como D2, elegido): los campos abiertos como mapas reales de exterior (losetas y planos DS1 del Páramo de Sangre, Campo Frío…,
  como el pueblo), cosidos por sus bordes al pueblo y entre sí, que se van cargando por trozos alrededor del héroe.
  Así el mundo de cada acto se recorre de seguido, con las hordas del survivor.
- Los calabozos (cuevas, criptas, tumbas) siguen con su entrada, como en el D2 original.

## 0.98 — Botín fiel a D2 (para el grindeo) ✅

- Tablas originales de D2 sacadas de los MPQ: TreasureClassEx, ItemRatio, monstats y SuperUniques (tools/d2/extract_drops.py).
- Cada monstruo tira su clase de tesoro: normal, campeón, único o jefe (Cuervo de Sangre, la Condesa, Andariel, Mefisto,
  Diablo, Baal… con la suya), subida según el nivel del monstruo como en D2 1.10+. Clases anidadas, «nada», picks negativos
  (los campeones y únicos siempre dejan pociones), clases automáticas por tipo y nivel, hasta 6 objetos por muerte.
- Calidad con la fórmula de ItemRatio (base normal, excepcional o élite, de clase) y el Hallazgo mágico con rendimientos
  decrecientes; los únicos y conjuntos son los de esa base y su nivel (un único fallido sale raro, como en D2).
- Historia: tal cual D2; la primera muerte de cada jefe de misión suelta su botín de misión.
- Survivor (puntos dulces para el grindeo): la misma esencia escalada a las hordas: un monstruo normal tira su tesoro el
  15 % de las veces, los campeones el 60 %, únicos y jefes siempre; solo cae equipo que tu personaje puede usar y se
  conservan los hechizos únicos (Antorcha, Annihilus, Fortuna de Gheed). Se ajustará probando.

## 0.99 — Historia fiel al D2 original ✅

Todo lo que le falta a la Historia frente al D2 original, manteniendo las automatizaciones. Lo único que se quita a propósito
son los pergaminos de identificación (los objetos ya salen identificados); en su lugar cae el tótem de inmortalidad.

- ✅ (0.99.12) **Interfaz como la original:** el Cubo Horádrico sobre su panel original de D2 (rejilla 3×4 y botón de
  transmutar en su sitio), el alijo con el marco tallado del alijo de D2 y el panel del árbol de habilidades con el fondo y
  los botones de piedra de D2. El equipo, la hoja de personaje, el cinturón, las pestañas y los botones ya eran de D2 (0.8).
- ✅ (0.99.3, parte) cada comerciante con su mercancía en pestañas (herreros: armas y armaduras; magos: bastones, varitas,
  orbes, cetros y joyería mágica; sanadores: pociones), al nivel del personaje +5, renovada al volver al pueblo; en la
  Historia solo apuestan Gheed, Elzix, Alkor, Jamella y Anya. Precios de D2 y reparar: 0.99.11 y 0.99.8.
- ✅ (0.99.11) **Tiendas como las originales:** precios de D2 en la Historia (coste de cada base de D2 y el «cost mult/add»
  de únicos y conjuntos; mágicos y raros con un multiplicador medio), se vende a 1/4 (máx. 35 000) y la durabilidad gastada
  lo rebaja; ventana de venta con tu mochila junto a la tienda, y lo que vendes queda a la venta hasta volver al pueblo.
- ✅ (0.99.4) Charsi imbuye la pieza normal que elijas (recompensa del Malaise) y Larzuk abre huecos en la pieza que elijas
  (recompensa del Asedio: normal, los de su base; mágica 1–2; rara, única o de conjunto 1), desde su tienda.
- ✅ (0.99.8) **Durabilidad y reparar** (Historia): la de D2 ×5 y se gasta mucho menos (arma al golpear, armadura al recibir
  golpes); aviso al 10 %; roto no da nada; «Reparar todo» en los herreros y las recetas de reparar del Cubo.
- **Herrero como el original, con mejoras:** reparar (una pieza o todo), y las del juego (mejoras, huecos, recetas);
  Charsi imbuye (recompensa del Malaise) y Larzuk abre huecos al elegir la pieza.
- ✅ (0.99.5) **Mercenarios por acto:** Kashya (pícara: flecha de fuego o de frío, tras su misión), Greiz (guardia del
  desierto: Oración, Desafío, Puntería bendita, Espinas, Helada sagrada o Poder), Asheara (lobo de hierro: fuego, frío o
  rayo) y Qual-Kehk (bárbaro). Uno a la vez; si muere, se resucita pagando en cualquiera de ellos; sus auras te afectan.
- ✅ (0.99.5) **Tótem de inmortalidad** en lugar del pergamino de identificación: cae en la Historia; al morir gasta uno y
  vuelves al pueblo con todo puesto, sin cadáver ni pérdida de oro. Sin tótem, la guía (halo) apunta primero a tu cadáver.
- ✅ **Puntos de viaje (waypoints)** en cada acto, como en D2, con su menú (0.99.1): los de D2 que existen en el juego
  (38 en los cinco actos), con su sprite de cada acto; se activan al tocarlos, el del pueblo se conoce al llegar, y el menú
  tiene pestañas por acto.
- ✅ (0.99.6) **Tomo de portal** (20 pergaminos; cada portal gasta uno; se rellena en las tiendas), **llaves** y cofres
  (uno de cada cuatro cerrado; botín de las clases de tesoro «Chest» de D2), **santuarios** (recarga, armadura, combate,
  resistencia, habilidad, experiencia, maná, con su duración de D2) y **pozos** (3 usos) en cada campo y calabozo, con
  los sprites originales de cada acto.
- ✅ **Al morir:** el cadáver con tu equipo se queda donde caíste y lo recuperas, como en D2 (0.99.2): vuelves al pueblo
  sin el equipo puesto (la mochila y el cinturón, contigo); tu cadáver tendido con su equipo espera en el área donde caíste
  y al tocarlo lo recuperas todo. Se guardan los 3 últimos.
- ✅ (0.99.10) **Calabozos y niveles que faltan:** Prisión y Catedral entre los Barracones y las Catacumbas; Catacumbas de
  dos niveles; Salas de la Muerte, Cubil de Gusanos, Mazmorra de los desolladores, Cloacas de Kurast y Prisión del Odio
  con dos niveles (el jefe o el cofre en el segundo); Templo de Nihlathak (Pindleskin), Salones de la Angustia y del Dolor
  antes de los Salones de Vaught; los tres niveles de la Fortaleza de la Piedra del Mundo. Los campos de los Actos IV y V
  ya eran mapas reales (0.97.5).
- ✅ (0.99.9) **Detalles de misión:** Tyrael en la cámara de Tal Rasha (con su voz y su portal a Lut Gholein), los tres
  del Gran Consejo (Ismail, Geleb y Toorc), las cinco oleadas de Baal (Colenzo, Achmel, Bartuc, Ventar y Lister), el nivel
  secreto de la vaca (cadáver de Wirt en Tristán, pierna + tomo de portal en el cubo tras vencer a Baal; Bovinos del
  Infierno y el Rey de las vacas) y Pindleskin a la entrada del templo de Nihlathak.
- ✅ (0.99.7) **Cubo Horádrico con las recetas originales** de la Historia, con el recetario del Survivor (130 recetas de
  cubemain.txt y botón Combinar): el cubo de las Salas de la Muerte es tu cubo; el bastón horádrico y la Voluntad de
  Khalim se combinan en el cubo (paso «Misiones» del recetario), y vaciar ranuras con Hel gasta un pergamino de portal.

## 0.965 — Legibilidad y pantallas de móvil ✅

- Barra de vida de los enemigos y jefes con el nombre y los afijos centrados y legibles.
- Avisos grandes (pasos de misión, «Necesitas…») con letra más nítida, contorno oscuro y una franja de fondo, para que se
  lean sobre cualquier mapa.
- Diálogos de los PNJ rediseñados para móvil: panel más grande, letra más grande y con contraste, retrato o nombre del PNJ,
  texto que se puede pasar tocando y botones grandes.
- Revisión de todos los textos pequeños en móvil (menús, tiendas, inventario, tooltips).

## 0.975 — Modos de cámara ✅

- **Zoom** cerca / normal / lejos (Opciones → Cámara o tecla Z) y **pellizco** con dos dedos en móvil (el héroe se queda
  quieto mientras pellizcas). El HUD no cambia de tamaño. Con la cámara lejos, los monstruos siguen apareciendo fuera de
  la pantalla.
- **Vista adelantada** (se desplaza hacia donde caminas) o **centrada**; **seguimiento suave o rígido**.
- **Temblor** normal, reducido o sin temblor.
- **Automapa grande** superpuesto y semitransparente, como el Tab de D2: tecla Tab o tocar el minimapa (la X de la
  esquina lo cierra). En el campamento se ve el pueblo entero.
- Se guarda por modo (Historia y Survivor).

## 1.0 — Pulido final

Balance de las 7 clases en ambos modos, logros, guardado estable, rendimiento en Android y Windows y
revisión de que todo se sienta como D2.

- ✅ (parte 1) **Guardado estable:** personajes, alijo, cubo y ajustes guardan una copia de la última versión buena; si
  el guardado se daña (cierre a medias, sin batería) se recupera la copia en vez de perder los personajes. Sin espacio,
  se libera la copia y se guarda lo nuevo.
- ✅ (parte 1) **Logros de la Historia:** los cinco actos, el Gran Consejo, el Rey de las vacas, Pindleskin, mercenario,
  tótem, todos los puntos de viaje, todas las misiones, niveles 30/60/90, palabra rúnica, único y conjunto completo.
- ✅ (parte 2) **Balance del Survivor:** los monstruos del principio ya no caen de un golpe (×2,2 de vida al empezar,
  bajando a ×1,5 al minuto 15) y el daño de área da todo al primero que alcanza y el 60 % a los demás.
- ✅ (parte 2) **Rendimiento de la Historia:** el estado del personaje se leía y parseaba de localStorage ~1400 veces por
  segundo; ahora se guarda en memoria hasta el siguiente guardado. Avisos grandes con la letra de D2 de 30 (se veían
  «corruptos» en el móvil).
- ✅ (parte 3) **Tirones al subir de nivel (Survivor):** las auras, estelas, invocaciones, la flecha básica, el oro del
  suelo y los iconos de habilidades se cargaban la primera vez que se usaban (al subir de nivel); ahora se cargan al empezar
  y cada hoja se sube a la GPU en un momento libre antes del combate.
- Balance de las 7 clases (resto, con lo que se vea jugando).
- Rendimiento en Android y Windows.
- Revisión final.

## Qué se deja fuera y por qué

- **Multijugador**: rompe el enfoque y multiplica el trabajo.
- **Aguante (stamina)**: en un survivor siempre se corre; solo estorbaría.
- **Mundo abierto con rutas y laberintos generados**: mapas con objetivo dan el mismo sabor con mucho menos riesgo.
- **Teletransporte y saltos**: ya se bugearon antes en un survivor.
