/** Monta o jogo: cria cada parte, liga umas às outras e começa o laço principal. */
import { Music } from './audio/music.js';
import { bindSounds } from './audio/sound-bindings.js';
import { createSoundEffects } from './audio/sound-effects.js';
import { Synth } from './audio/synth.js';
import { exposeGame } from './debug/expose-game.js';
import { GameLoop } from './game-loop.js';
import { createGame } from './game/create-game.js';
import { beginWorld, pickSeed, replaceWorld } from './game/new-world.js';
import { Controls } from './input/controls.js';
import { PointerLock } from './input/pointer-lock.js';
import { Camera } from './render/camera.js';
import { ChunkLoader } from './render/chunk-loader.js';
import { ChunkMesher } from './render/chunk-mesher.js';
import { ChunkRenderer } from './render/chunk-renderer.js';
import { Renderer } from './render/renderer.js';
import { Options } from './save/options.js';
import { SaveGame } from './save/save-game.js';
import { BagScreen } from './ui/bag-screen.js';
import { byId } from './ui/dom.js';
import { Hud } from './ui/hud.js';
import { bindInterface } from './ui/interface-bindings.js';
import { connectMenu, showMissingWebGL } from './ui/menu.js';
import { ScreenEffects } from './ui/screen-effects.js';
import { Screens } from './ui/screens.js';
import { BossBar, InfoPanel, MiningRing } from './ui/status.js';
import { Toast } from './ui/toast.js';

const canvas = byId('gl');
const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
if (!gl) {
  showMissingWebGL();
  throw new Error('sem webgl2');
}

// ---- a partida
const saveGame = new SaveGame();
const seed = saveGame.saved ? saveGame.seed : pickSeed();
const game = createGame({ seed, options: new Options() });
const { events, world } = game;
game.camera = new Camera(game);

// ---- som e desenho
const synth = new Synth();
const chunkRenderer = new ChunkRenderer(gl, new ChunkMesher(world));
const chunkLoader = new ChunkLoader(world, game.options, chunkRenderer);
const renderer = new Renderer(gl, game, chunkRenderer);

// ---- telas e controles
const hud = new Hud(game);
const bag = new BagScreen(game);
const toast = new Toast();
const effects = new ScreenEffects();
const pointerLock = new PointerLock(canvas);
const screens = new Screens({ game, bag, toast, synth, pointerLock, saveGame });
new Controls({ canvas, game, screens, bag, hud, pointerLock });

/** Joga fora o mundo atual e começa outro. */
function startNewWorld() {
  const newSeed = pickSeed();
  for (const chunk of world.chunks.values()) chunkRenderer.discard(chunk);
  replaceWorld(game, newSeed);
  effects.showSap(false);
  saveGame.forget();
  screens.play();
}

connectMenu(game, synth, {
  onPlay: () => screens.play(),
  onNewWorld: startNewWorld,
  hasSomethingToLose: () => saveGame.hasSomethingToLose(game),
});
pointerLock.listen({ isWanted: () => screens.isPlaying, onLost: () => screens.pause() });
screens.watchPage();

// ---- quem reage a cada aviso; os sons vêm primeiro porque também fazem sorteios
bindSounds(events, createSoundEffects(synth), game);
events.on('progress:changed', () => (saveGame.isDirty = true));
events.on('item:crafted', () => game.goals.update());
events.on('screen:shaken', (shaking) => game.camera.shake(shaking));
bindInterface(events, { hud, toast, effects, screens });

// ---- começo
if (!saveGame.restore(game)) beginWorld(game);
const loop = new GameLoop({
  game,
  screens,
  saveGame,
  chunkLoader,
  renderer,
  music: new Music(synth),
  ui: {
    hud,
    effects,
    bossBar: new BossBar(),
    miningRing: new MiningRing(),
    infoPanel: new InfoPanel(),
  },
});
exposeGame(game, () => ({ fps: loop.fps, chunks: world.chunks.size }));
game.inventory.refresh();
loop.start();
