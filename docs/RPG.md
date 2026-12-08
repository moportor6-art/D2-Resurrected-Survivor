# Capa RPG estilo Diablo II

Se activa en las partidas normales. En **Speedrun**, **Daily** y **replays** queda apagada para no romper la
determinista de esos modos. El panel y los atajos sólo existen cuando `game.rpg` no es `null`.

## Controles
| Tecla | Acción |
| --- | --- |
| `C` | Atributos |
| `T` | Habilidades |
| `I` | Inventario (doble clic: equipar / usar / quitar) |
| `1`-`4` | Pociones del cinturón |
| `Esc` / `P` | Cierra el panel |

El juego se pausa mientras el panel está abierto.

## Sistemas
- **Clases** (selector en el menú): Bárbaro, Amazona, Hechicera, Nigromante, Paladín, Asesina, Druida. Atributos
  iniciales como D2 y arma inicial distinta.
- **Atributos**: 5 puntos por nivel en Fuerza / Destreza / Vitalidad / Energía.
- **Habilidades**: 1 punto por nivel, 3 ramas × 3 pasivas, con nivel mínimo y prerrequisito.
- **Objetos**: Normal, Mágico, Raro, Único, Set (Ropajes de Tal Rasha) y Palabra rúnica. 10 ranuras de equipo,
  mochila de 30, talismanes que funcionan desde la mochila, requisito de nivel.
- **Runas**: las 33 runas, engaste permanente, 9 palabras rúnicas (Acero, Sigilo, Saber, Promesa Ancestral,
  Espíritu, Perspicacia, Fortaleza, Infinito, Enigma). Orden exacto de runas + nº exacto de ranuras en un objeto Normal.
- **Botín**: caído en el suelo con etiquetas por rareza, rayo de luz para Únicos/Sets. Hallazgo mágico y oro extra.
- **Pociones**: cinturón de 4 casillas, apilables, teclas 1-4.
- **Mercader**: comprar pociones, apostar (Gheed), añadir ranura, reiniciar puntos (Akara).
- **Alijo**: 24 casillas guardadas en `localStorage` (`vs_rpg_stash_v1`), compartidas entre partidas.

## Dónde tocar el balance
Todo son datos en `src/rpg-data.js` (bases, afijos, únicos, runas, palabras rúnicas, efectos por punto de atributo,
tablas de drop en `rollDrops` de `src/rpg-items.js`). Los textos visibles están ahí también (español).

## Cómo se engancha al juego base
- `Player` lee `this.rpg?.mods` en sus getters (daño, crítico, enfriamiento, área, velocidad, vida, regen, esquiva,
  reducción, imán, experiencia). Sin `rpg` todo da el mismo resultado que antes.
- `Player.gainExp` llama a `rpg.grantLevels`.
- `Enemy.onDamaged` (hook estático) alimenta el robo de vida.
- `Weapon._rollCrit` suma `getCritDamageBonus()`.
- `main.js`: `_rpgOnKill`, `_updateRpg`, `openRpg/closeRpg`, `dropLoot`, `rpgIlvl`, hotkeys.
