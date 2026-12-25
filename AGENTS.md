# Jelly Craft: guide for coding agents

A Minecraft-like browser game where everything wobbles like jelly. Plain JavaScript and WebGL2, no runtime dependencies. The interface is in Brazilian Portuguese.

## Hard rule

**The game must work exactly as before.** Refactoring must not change gameplay, visuals, sound, controls, text or saves. If you find a bug, report it; don't fix it as part of other work. Known bugs are listed in section 9 of `docs/refactor-plan.md`.

## Current state

- The whole game is in `index.html`: CSS, markup, then one script.
- There is no build step yet.
- `docs/refactor-plan.md` describes the planned split into modules. Read it before any structural change, follow its phases in order, and update this file when a phase changes the layout or commands.

## Run

Open `index.html` in a browser with WebGL2. No server or install is needed, and it must stay that way.

## Test

Run `npm ci` once, plus `npx playwright install --only-shell chromium`. Then:

| Command                | Runs                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| `npm run lint`         | Lint and formatting                                                                              |
| `npm run test:compare` | The game against the frozen original in `tests/baseline/`, with exact equality (about 2 minutes) |
| `npm run test:browser` | Menus, keys, options, saving                                                                     |
| `npm run check`        | Everything CI runs                                                                               |
| `npm run perf`         | Time per frame against the original                                                              |

`SHARD=1/4 npm run test:compare` runs a quarter of the comparison. If a comparison fails, `test-results/` has the original image, the new image and their difference. Never edit `tests/baseline/`.

`window.JellyCraft` exposes game state and helpers in the browser console, such as `P` (player), `sim(dt)`, `getB`, `setB`, `makeFoe` and `setDay`. Keep it working.

Section 5 of `docs/refactor-plan.md` defines the planned tests, commands and CI. Run `npm run check` before pushing. Code moved into a module gets its tests in the same change, and expected values come from the original game, not from the new code.

`tests/support/page-driver.js` makes runs repeatable: it controls random numbers, the clock and sound.

## Code map

The script in `index.html` is divided by `/* ---------- … ---------- */` comments, in this order:

| Section                                   | Contents                                      |
| ----------------------------------------- | --------------------------------------------- |
| `blocos`                                  | Blocks, tools, recipes                        |
| `opções e salvamento`                     | Options, inventory, saved state               |
| `ruído`, `mundo`                          | Terrain generation, chunks, `getB` and `setB` |
| `gravidade dos blocos`                    | Falling blocks, tree canopies, water flow     |
| `campo de gelatina`                       | The spring grid that makes terrain wobble     |
| `WebGL`, `construção da malha dos chunks` | Shaders, textures, chunk meshes and light     |
| `som`                                     | Sound effects and music                       |
| `física de pontos e corpos moles`         | Collision, soft bodies, critters, explosions  |
| `jogador + ragdoll`                       | Movement, pose, ragdoll                       |
| `sobrevivência`                           | Health, goals, enemies                        |
| `mirar, quebrar, colocar`                 | Aiming, mining, placing, throwing             |
| `matrizes e desenho`                      | Camera, models, sky, `render`                 |
| `interface`                               | HUD, bag, crafting, menu, input, saving       |
| `laço principal`                          | Save loading and the frame loop               |

Block constants use names from an older candy theme. `MORANGO` is moss, `UVA` is basalt and `CALDA` is water. The `B` table has the names players see.

## Do not change

- `localStorage` keys `jellycraft.opt` and `jellycraft.world`, the version 4 save format, and loading of older saves.
- Numeric block and item ids. Saves store them.
- Noise functions and the chunk index `y*256 + z*16 + x`. Changes corrupt existing worlds.
- The order of `Math.random()` calls, physics arithmetic and per-frame updates.

## Style

- Identifiers in English; comments and player-facing text in Portuguese.
- Every new or moved file, class and function gets a short comment saying what it does, in simple words and without jargon.
- One statement per line, descriptive names, small functions with one job.
- No runtime dependencies. In hot loops (`stepField`, `meshChunk`, `spread`, `getB`, `movePt`), avoid allocations and extra layers.
