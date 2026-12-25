/** Começo de um mundo: na primeira visita e no botão "Novo mundo". */
import { placeAtSpawn } from '../player/spawn.js';

/** Sorteia a semente de um mundo. */
export const pickSeed = () => (Math.random() * 1e9) | 0;

/** Dá os itens iniciais e leva o jogador para o lugar onde ele nasce. */
export function beginWorld({ inventory, player, limbs, world }) {
  inventory.reset();
  placeAtSpawn(player, limbs, world);
}

/** Troca o mundo atual por outro e volta tudo ao começo. */
export function replaceWorld(game, seed) {
  const { player, limbs, world, ragdoll } = game;
  game.inventory.reset();
  game.goals.completed = 0;
  game.craftingGrid.cells = [];
  game.survival.reset();
  world.startOver(seed);
  game.entities.clear();
  game.sapBalls.clear();
  game.particles.clear();
  game.waterFlow.clear();
  game.fallingBlocks.clear();
  player.isFlying = false;
  player.clingingFoe = null;
  player.sapTime = 0;
  if (ragdoll.isActive) ragdoll.stop();
  game.dayCycle.reset();
  placeAtSpawn(player, limbs, world);
  game.field.reset();
}
