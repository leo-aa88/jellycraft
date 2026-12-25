/**
 * Formato do mundo salvo (versão 4).
 *
 * Os nomes curtos e a ordem dos campos não podem mudar: os mundos dos jogadores estão guardados
 * assim. Versões antigas ainda são lidas.
 */
import {
  BARREL,
  BASALT,
  BRICK,
  CLAY,
  GLASS,
  LANTERN,
  LOG,
  MOSS,
  PLANK,
  SPRING,
} from '../content/blocks.js';
import { PICKAXE } from '../content/tool-types.js';
import { toolId } from '../content/tools.js';
import { placeAtSpawn } from '../player/spawn.js';

const VERSION = 4;
/** Barra rápida dos mundos antigos, que não guardavam a do jogador. */
const OLD_HOTBAR = [MOSS, CLAY, BASALT, LOG, PLANK, BRICK, GLASS, SPRING, BARREL, LANTERN];

/** Quantidades de cada item; o que está na grade de montagem também é do jogador. */
function packItems({ inventory, craftingGrid, options }) {
  // no modo livre, o que está na grade não saiu do inventário
  if (options.freeMode) return inventory.counts.slice();
  return inventory.counts.map((_, id) => craftingGrid.countWithGrid(id));
}

/** Junta em um objeto só tudo o que precisa ser guardado. */
export function packWorld(game) {
  const { world, inventory, goals, survival, dayCycle, player } = game;
  return {
    seed: world.seed,
    e: world.exportEdits(),
    v: VERSION,
    inv: packItems(game),
    dur: inventory.usesLeft,
    goal: goals.completed,
    hot: inventory.hotbar.slice(),
    hp: survival.health,
    night: dayCycle.nights,
    day: dayCycle.time,
    p: [player.x, player.y, player.z, player.yaw, player.pitch],
  };
}

/** Itens de um mundo antigo: monta a barra rápida e devolve as picaretas já feitas. */
function unpackOldItems(saved, { inventory }) {
  OLD_HOTBAR.forEach((id, slot) => {
    inventory.hotbar[slot] = inventory.counts[id] > 0 ? id : 0;
  });
  for (let tier = 1; tier <= (saved.tool || 0); tier++) inventory.give(toolId(PICKAXE, tier));
}

/** Põe um mundo salvo dentro de uma partida recém-criada com a mesma semente. */
export function unpackWorld(saved, game) {
  const { world, inventory, goals, survival, dayCycle, player, limbs } = game;
  world.importEdits(saved.e);
  saved.inv?.forEach((count, id) => (inventory.counts[id] = count || 0));
  if (saved.v === VERSION) {
    goals.completed = saved.goal || 0;
    inventory.usesLeft = saved.dur || {};
    saved.hot.forEach((id, slot) => (inventory.hotbar[slot] = id));
  } else {
    unpackOldItems(saved, game);
  }
  survival.health = saved.hp || 20;
  dayCycle.nights = saved.night || 0;
  dayCycle.time = saved.day || 0.12;
  [player.x, player.y, player.z, player.yaw, player.pitch] = saved.p;
  if (![player.x, player.y, player.z].every(isFinite)) placeAtSpawn(player, limbs, world);
  limbs.snap();
}
