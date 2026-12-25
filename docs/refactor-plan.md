# Jelly Craft refactor plan

Goal: turn the single 115 KB `index.html` into small ES modules with clear ownership.

> **Hard rule: the game must work exactly as before.** Same gameplay, visuals, sound, controls, text and saves, and `index.html` still opens with a double-click. Every phase must match the original in an exact comparison, with no tolerance. A phase that doesn't match isn't merged. Existing bugs are kept too (section 9).

> **Status:** phases 0 to 7 are done. Sections 1 and 4 describe the original code and the path taken; section 2 shows the structure as built. Still open: a manual play session with real audio and a real graphics card, turning on branch protection, and the frame time on a real graphics card.

## 1. Where the code was

Measured on commit `73c9876`:

| Finding                                                                       | Value                                                   |
| ----------------------------------------------------------------------------- | ------------------------------------------------------- |
| Top-level names sharing one scope                                             | 365                                                     |
| `let` globals reassigned from a different section than the one declaring them | 20                                                      |
| Pairs of sections that depend on each other in both directions                | 14                                                      |
| Lines longer than 200 characters (longest 539)                                | 116                                                     |
| Largest functions                                                             | `foeAI`, `render`, `drawFoe`, `stepPlayer`, `meshChunk` |

The sections are already marked by comments, but they can't simply be cut into files. An ES module can't assign to a variable it imported, so each of these 20 globals needs an owner first:

`save seed edits inv dur goal lastK saveDirty fieldAwake T impacts shake sel mining grab mouseL mouseR hitT cam day`

### Main problems, by principle

**Single responsibility**

- `setB` writes a block, records the edit, marks the save dirty, invalidates meshes, updates the jelly field, starts water flow and wakes gravity.
- `hurt` changes health, applies knockback, plays a sound, edits the DOM and shows a toast.
- `stepBodies` handles AI dispatch, despawning, fuses, item pickup, player bouncing, body collisions and particles.
- `P` mixes position, ragdoll, camera, survival and night-progress state.

**Open/closed**

- Adding one enemy means editing `FT`, `foeAI`, `drawFoe`, `mobDie`, `pickFoe` and the `ft==='golem'` special cases in the combat, grab and boss-bar code.
- Adding one block means editing `B`, `KIND`, `NEED`, `GROUND`, the `opaque`/`solid` loop, the light seeding in `meshChunk`, the shader, `ico` and three drawing functions.

**Dependency inversion**

- Physics and survival code call the DOM, audio and toasts directly, so no rule can be tested without a page.

**DRY**

| Duplicated knowledge                             | Where                                     | Single source                                        |
| ------------------------------------------------ | ----------------------------------------- | ---------------------------------------------------- |
| Block index `y*256+(z&15)*16+(x&15)`             | 5 exact copies, plus variants             | `world/coords.js`                                    |
| Neighbour offset lists                           | gravity, water flow, `sideOut`, `endRag`  | `world/coords.js`                                    |
| "For each of the 8 body corners" loops           | 18 loops over 8, 10 over 24               | `SoftBody` methods: `addVelocity`, `kick`, `kickTop` |
| Grass cap and barrel stripe on loose blocks      | held block, falling block, soft body      | `render/models/block-model.js`                       |
| Idle wobble formula                              | JS `ambient` and GLSL `disp`              | constants injected into the shader                   |
| Leaf and moss tint                               | JS `fallCol` and GLSL                     | constants injected into the shader                   |
| Shadow map size 1536                             | `SHN` and a literal in GLSL               | injected constant                                    |
| Block ids                                        | JS constants and bare `vB==11u` in GLSL   | generated `#define`s                                 |
| Tool type and tier from `(id-24)/3`, `(id-24)%3` | inventory, HUD, icons, actions            | `content/tools.js`                                   |
| `!opt.inf` inventory checks                      | throughout crafting, placing and throwing | `Inventory.consume()` / `has()`                      |
| "Create a drop, kick it, push it"                | breaking, deaths, explosions              | `entities.spawnDrop()`                               |

**Naming.** The block constants come from an older candy theme and no longer match the game: `MORANGO` (strawberry) is moss, `UVA` (grape) is basalt, `CALDA` (syrup) is water. They get renamed to what they are.

## 2. Target structure

```
index.html                 generated single-file game, committed; never edited by hand
src/
  index.html               markup only
  style.css
  main.js                  creates everything, wires it, starts the loop
  game-loop.js             frame timing and update order
  core/                    math, vec3, quat, mat4, color, events (synchronous), game-clock
  content/                 blocks, items, tools, recipes, goals: data only
  world/                   coords, noise, terrain, world, falling-blocks, water-flow
  physics/                 jelly-field, point-collision, raycast, soft-body, particles
  entities/                entity, critter, foe, foe-behavior, sap-balls, explosion, spawner
    foes/                  spike, spit, roll, moth, stick, golem: one file each
  player/                  player, movement, limbs, ragdoll, survival, aim, mining, hands
  inventory/               inventory, crafting-grid
  progress/                day-cycle, goals
  game/                    create-game (builds the page-free game), simulation (steps), new-world
  render/                  renderer, camera, sky, shadow-map, chunk-mesher, chunk-renderer, …
    shaders/               common, terrain, entity, sky, line
    models/                soft-box, block-model, player-model, arm-model, foes/*
  audio/                   synth, sound-effects, sound-bindings (event → sound), music
  input/                   input-state, controls, pointer-lock
  ui/                      hud, bag-screen, menu, screens, status, interface-bindings, icons
  save/                    storage, options, save-game, world-format (schema and migration)
  debug/                   expose-game (window.JellyCraft) and its old short names
package.json               commands and development-only tools
.github/workflows/         checks for every pull request, and a longer manual comparison
scripts/build.js           bundles src/ into the root index.html
tests/
  baseline/                frozen copy of the original game
  comparison/              old and new game run side by side
  unit/                    same folders as src/
  integration/             whole games without a page, against the original
  browser/                 menus, input, saving and the built file in a real browser
  performance/             time per frame against the original
  support/                 test helpers
  fixtures/                saved worlds, including pre-v4 ones
```

### Dependency rule

```
main, game-loop  →  ui, render, audio, input, save  →  simulation  →  content, core
```

"Simulation" is `world`, `physics`, `entities`, `player`, `inventory` and `progress`. It never imports from `ui`, `render`, `audio` or `input`. A lint rule enforces this and forbids import cycles.

### Key designs

**Events instead of direct calls.** The simulation emits `player:hurt`, `block:broken`, `foe:died`, `message` and similar. Audio, HUD and camera shake subscribe when `main.js` starts (`sound-bindings.js`, `interface-bindings.js`). Dispatch is synchronous, so execution order doesn't change.

**World with one job.** `World` owns the seed, chunks and edits, and announces `block:changed`. Meshing, the jelly field, gravity, water and saving each react to it. Subscription order is fixed in `game/create-game.js` to match the original order inside `setB`.

**One file per enemy.** Each exports the same shape, and shared behaviour (blinking, sunlight damage, contact) stays in `foe-behavior.js`:

```js
export const spit = {
  key: 'spit',
  name: 'Cuspe-Seiva',
  health: 5,
  size: 1.1,
  contactDamage: 1,
  rareLoot: SPRING,
  act(foe, view, dt, game) {
    /* … */
  },
};
```

Optional fields such as `isBoss` and `knockback` replace every `ft==='golem'` check. The matching model lives in `render/models/foes/`, so the simulation stays free of WebGL.

**One table per block.** Each entry holds name, colour, hardness, tool, required tier, solidity, opacity, light level and gravity class. The lookup arrays are derived from it.

**Visible dependencies.** `create-game.js` builds the parts in order, and each constructor names what it takes from the game. No module reaches for a global.

**Plain code in hot paths.** `stepField`, `meshChunk`, `spread`, `getB` and `movePt` keep typed arrays and direct calls: no events, allocations or per-block objects.

## 3. What must not change

- `localStorage` keys `jellycraft.opt` and `jellycraft.world`, save version 4, and loading of older saves.
- Numeric ids: blocks and items 1–21, tools 24–35. Only their names in code change.
- The noise functions and chunk index layout. Any change would corrupt existing worlds.
- The order of `Math.random()` calls, and the order of floating-point operations in physics. Even `(a+b)+c` rewritten as `a+(b+c)` can change a result.
- The order of updates within a frame, and of the side effects inside `setB`.
- Opening `index.html` directly from disk, with no server or install.
- The `window.JellyCraft` debug object, which the tests use.
- Portuguese text shown to the player.

## 4. Phases

Each phase leaves the game playable, passes the regression tests and lands as its own commit or PR. Code moved in a phase gets its comments in that same phase (section 7), and its tests too (section 5), so nothing is left for the end.

### Phase 0: Safety net

- Keep a frozen copy of the original in `tests/baseline/index.html`.
- Run the baseline and the new version in the same headless Chromium with a seeded `Math.random`, a fake clock and a fake audio device that records calls. Require exact equality of simulation state, canvas pixels, visible interface, sound calls and saved data.
- Prove the comparison works: change one value on purpose, such as gravity, and confirm it fails.
- Scenarios: walk, jump, swim, ragdoll, mine, place, throw, craft, all six enemies, explosion, tree felling, the three gravity modes, night, save and reload, loading a pre-v4 save.
- Write the browser tests against the original game, so they describe today's behaviour.
- Add `package.json` with development-only dependencies, ESLint and Prettier.
- Set up CI (section 5) with the lint, comparison and browser jobs, and confirm it fails on a deliberately broken pull request.
- Record the baseline's frame time.

_Feasibility checked:_ two runs of the current game gave identical state hashes for walking, ragdoll, enemies and an explosion, and identical pixels after 60 gameplay frames. Comparing sound calls, interface and saved data still has to be built.

_Limit:_ the tests prove equality only for the scenarios they cover. Each phase also gets a short manual play session, including pointer lock and real audio, which headless tests can't judge.

**Done when** the baseline matches itself in every scenario, passes the browser tests, and a deliberate change is caught.

### Phase 1: Separate files, no logic changes

- Move the markup, CSS and script to `src/index.html`, `src/style.css` and `src/main.js`.
- Add `npm run build`, which bundles them back into a single root `index.html`, and a check that the committed file is up to date. Add that check to CI.
- Format with Prettier and confirm the syntax tree is unchanged.
- Delete the unused `boomQ` and `FOEC`.

**Done when** `src/index.html` holds only markup and the built `index.html` matches the baseline.

### Phase 2: Leaves

- Extract `core/`, `content/`, the shaders, `ui/icons.js` and `audio/`. Audio receives volume and daylight as inputs.
- Rename the block constants. Build the block and tool tables.
- Inject shared constants into the shaders.
- Add unit tests for `core/`, `content/` and shared shader constants, and the unit test step to CI.

**Done when** these modules import nothing but each other.

### Phase 3: Give state an owner

Still mostly inside `main.js`, replace the 20 shared globals. Each owner gets unit tests as it is created:

| Owner               | Takes over                 |
| ------------------- | -------------------------- |
| `World`             | `seed`, `edits`, `lastK`   |
| `Inventory`         | `inv`, `dur`, `HOT`, `sel` |
| `Input`             | `keys`, `mouseL`, `mouseR` |
| `Interaction`       | `mining`, `grab`, `hitT`   |
| `Camera`            | `cam`, `shake`             |
| `DayCycle`, `Goals` | `day`, `goal`              |
| `JellyField`        | `fieldAwake`               |
| `PointCollision`    | `impacts`                  |
| `GameClock`         | `T`                        |
| `SaveGame`          | `save`, `saveDirty`        |

**Done when** no section assigns another section's variable. This is the step that makes the rest possible.

### Phase 4: World and physics

- Extract `world/` and `physics/`. Split `setB` with the `block:changed` event.
- Separate the CPU part of `meshChunk` from the GPU upload.
- Add unit tests for both folders, and the first integration tests: gravity, water, explosions and jelly together.

**Done when** both folders run in Node without a DOM.

### Phase 5: Player and creatures

- Split `foeAI` into six enemy files plus the shared update.
- Split `stepBodies` into despawn, fuse, pickup, player contact and body collision steps, in the current order.
- Split `P` by responsibility, and move DOM and audio calls behind events.
- Add unit tests for survival, movement and each enemy, and integration tests for fights, ragdoll and crafting progress.

**Done when** the simulation has no reference to `document`, WebGL or audio.

### Phase 6: Rendering and interface

- Split `render` into shadow, sky, terrain, entity, outline, water and first-person passes.
- Move enemy drawing to one model per enemy, and share the block model.
- Split the HUD, bag and menu, and cache DOM lookups once.
- Add unit tests for camera maths, mesh building and icons.

**Done when** each pass and screen has its own file.

### Phase 7: Finish

- Reduce `main.js` to wiring, and move the frame logic to `game-loop.js`.
- Share the new-world setup between first start and "Novo mundo", keeping today's differences between them.
- Extend the lint rules (dependency rule, no cycles, comments) from the extracted folders to all of `src/`.
- Read through every comment once: is it present, correct and easy to understand?
- Compare frame time with the baseline, and update `AGENTS.md` with the final structure.

**Done when** every CI job passes, and frame time is no worse than the baseline.

## 5. Tests

| Kind                | Question it answers                                             | Runs in                |
| ------------------- | --------------------------------------------------------------- | ---------------------- |
| Comparison          | Is the game identical to the original?                          | Headless Chromium      |
| Unit                | Does each piece follow its rule?                                | Node                   |
| Integration         | Do the simulation pieces work together?                         | Node                   |
| Browser             | Do menus, input and saving work for a player?                   | Headless Chromium      |
| Structure and build | Is the code still well organised, and does the final file work? | Node and Chromium      |
| Performance         | Is it still as fast?                                            | Chromium on a real GPU |

The comparison tests enforce the hard rule. The others point to _where_ something broke, and protect the game after the refactor ends.

**Tools:** Node's built-in test runner, so unit tests need no extra package, and Playwright for the browser.

### Unit tests

| Area                      | What to check                                                                                                                     |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `core/`                   | Vector, rotation and matrix maths; event listeners called in order                                                                |
| `content/`                | Unique ids, every recipe uses known items, tool type and tier                                                                     |
| `world/`                  | Same seed gives the same terrain and trees; negative coordinates and chunk borders; an edit survives a chunk being unloaded       |
| `world/falling-blocks`    | The three gravity modes, stacks falling together, leaves dropping only when no trunk is left                                      |
| `world/water-flow`        | Fills gaps below sea level and never above it                                                                                     |
| `physics/`                | Moving points stop at solid blocks; jelly settles back to rest; soft bodies regain their shape; ray hits the right block and face |
| `inventory/`              | Adding, consuming, tool wear and breaking, hotbar slots                                                                           |
| `inventory/crafting-grid` | Every recipe, mirrored and in any position; wrong shapes rejected; items returned on close                                        |
| `player/`                 | Damage, the brief protection after a hit, drowning, healing, fall damage, death and respawn                                       |
| `entities/foes/`          | One file per enemy: when it attacks, its states, its loot, damage from sunlight                                                   |
| `progress/`               | Goals complete in order; surviving a night is counted once                                                                        |
| `render/`                 | Mesh faces hidden between solid blocks, light spreading, chunks outside the view skipped                                          |
| `save/`                   | Save then load gives the same world; pre-v4 saves convert as they do today; a save that isn't valid JSON starts a new world       |

### Integration tests

Run the simulation without a page for a few seconds of game time:

- Cut a tree: trunk breaks, leaves fall, items drop and are collected.
- Light a barrel next to others: chain explosion, blocks fall, player is thrown.
- Mine, craft a workbench, make a pickaxe and collect basalt.
- Fight each enemy, including escaping a Grudento with ragdoll.
- Long random runs with several seeds: no invalid numbers, nobody stuck inside a block.

### Browser tests

- Start, pause, resume and "Novo mundo", including its confirmation.
- Every key in the controls list, the mouse wheel and both mouse buttons.
- Bag: drag, right-click, recipe book, hotbar slots.
- Every option applies and is remembered after a reload.
- The world is restored after a reload.
- Pointer lock refused, `localStorage` blocked, or WebGL2 missing: same behaviour as today.
- The built `index.html` opens through `file://` with no console errors.

### Structure, build and performance

- Lint: dependency rule, no import cycles, comments present.
- The committed `index.html` matches a fresh build.
- Frame time and memory against the baseline in a fixed scene, on the same machine. This is run by hand at phases 4, 6 and 7, because timings on shared CI machines are unreliable.

### Continuous integration

GitHub Actions runs on every pull request and on every push to `main`. The jobs run in parallel:

| Job            | Steps                                                                              | Added in                                  |
| -------------- | ---------------------------------------------------------------------------------- | ----------------------------------------- |
| **Quality**    | Lint, formatting, then unit and integration tests                                  | Phase 0 (lint), 2 (unit), 4 (integration) |
| **Build**      | Build from `src/`, then fail if the result differs from the committed `index.html` | Phase 1                                   |
| **Comparison** | Original and new game side by side in headless Chromium, on the same runner        | Phase 0                                   |
| **Browser**    | Menus, input, saving, and opening the file through `file://`                       | Phase 0                                   |

- **Merging:** all jobs must pass. The repository owner has to turn this on once, in GitHub's branch protection settings for `main`.
- **Frozen original:** CI checks the fingerprint of `tests/baseline/index.html`, so the original can't be edited unnoticed to make a failing comparison pass.
- **No retries:** a comparison that fails and then passes means something is still random. Fix the cause.
- **When a test fails:** CI keeps the original image, the new image, their difference and the Playwright trace for download.
- **Same versions everywhere:** Node's version is pinned, packages come from the lockfile with `npm ci`, and the Playwright version fixes the Chromium version.
- **Safe by default:** read-only permissions, no secrets, a time limit per job, and older runs cancelled when a new commit arrives.
- **Longer runs on demand:** a manual workflow repeats the random simulation runs with many more seeds.
- **Not in CI:** performance and the manual play session. Each pull request description records their results when its phase requires them.

The same commands work locally, so a failure can be reproduced without CI:

| Command                | Runs                            |
| ---------------------- | ------------------------------- |
| `npm run lint`         | Lint and formatting             |
| `npm test`             | Unit and integration tests      |
| `npm run test:compare` | Comparison with the original    |
| `npm run test:browser` | Browser tests                   |
| `npm run build`        | Generates the root `index.html` |
| `npm run check`        | Everything CI runs              |

### Rules

- Expected values come from the original game, never from the refactored code.
- Try every check on the original first. If the original fails it, record a known bug and test today's behaviour; don't fix it.
- Known bugs (section 9) are tested as they behave today and labelled as known bugs. Fixing one later means changing its test on purpose.
- Tests use seeded randomness and a fake clock, so they never pass or fail by chance.
- Test what the player or another module can notice, not internal details.
- No coverage percentage target. Every rule in the tables above needs a test before its phase is done.

## 6. Risks

| Risk                                                 | Mitigation                                                                       |
| ---------------------------------------------------- | -------------------------------------------------------------------------------- |
| Reordered `Math.random()` calls break the comparison | Move code before reshaping it; use synchronous events                            |
| Slower frames from extra abstraction                 | Hot paths stay plain; measure in phases 4, 6 and 7                               |
| A scenario the tests don't cover changes unnoticed   | Add the scenario before touching that code; manual play session per phase        |
| Comparison passes locally but fails in CI            | Both versions always run on the same machine; no stored images                   |
| Old saves stop loading                               | Save fixtures in phase 0                                                         |
| Circular imports                                     | Phase 3 before splitting; lint rule                                              |
| Over-engineering                                     | No framework, no dependency-injection library, no class where a function will do |

## 7. Conventions

- Identifiers in English; player-facing text and comments in Portuguese.
- One statement per line and descriptive names. Short names are fine in maths code.
- Aim for files under about 250 lines and functions under about 40. Mesher and field loops may exceed this.
- No runtime dependencies. Plain JavaScript with JSDoc types where they help.

### Comments

Every file, class and function gets a short comment in simple Portuguese that someone new to the project can understand.

- **Files:** one or two sentences on what the file takes care of.
- **Classes:** what it represents and what it looks after.
- **Functions:** what it does, in one sentence. Add what it receives and returns only when the names don't make it clear.
- **Unusual numbers and tricks:** why they are there, for example why a delay is 0.35 seconds.
- **No jargon.** If a technical term is unavoidable, explain it in a few words.
- Say what the code is for; don't repeat the code line by line. Tiny inline callbacks don't need a comment.

```js
/**
 * Solta as folhas de uma árvore quando o tronco dela acaba.
 * Folhas que também pertencem a uma árvore vizinha ainda de pé ficam no lugar.
 */
function dropCanopy(x, z) {
  /* … */
}

/** Empurra a gelatina em volta de um ponto; quanto mais longe, mais fraco. */
function poke(position, force, radius) {
  /* … */
}
```

ESLint requires a comment on every named function and class. Whether it is clear is checked in review.

## 8. How the game is served

Browsers block ES modules on `file://`, so the modules in `src/` can't be opened directly from disk. To keep the double-click working, the root `index.html` becomes a generated file: `npm run build` bundles `src/` into it with esbuild, and it is committed.

- **Players** see no difference: one file, no install, no server.
- **Developers** edit `src/`, use a static server while working, and build before committing.
- **Cost:** a generated file in the repository, so its diffs are noise. The up-to-date check keeps it in step with `src/`.

## 9. Existing bugs, not part of this refactor

These were found while reading the code. The refactor reproduces them as they are. Fixing any of them changes behaviour, so each needs the owner's approval and its own change.

1. **Free mode duplicates items.** Items placed in the crafting grid cost nothing but are added to the inventory when the bag closes. Confirmed: 0 amber became 4.
2. **Failed saves are silent.** `store.set` swallows errors, so a full or blocked `localStorage` loses progress without warning.
3. **Enemy tips don't reset.** `seen` survives "Novo mundo", so a new world doesn't show first-encounter tips until the page reloads.
