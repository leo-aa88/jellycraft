/** Escolhe onde o jogador nasce. */
import { LEAF, LOG, MOSS } from '../content/blocks.js';
import { SEA_LEVEL } from '../world/coords.js';
import { TEMPERATE } from '../world/terrain.js';

const ATTEMPTS = 400;
/** Depois de tantas tentativas, aceita lugares menos bonitos. */
const PICKY_ATTEMPTS = 300;
const HIGHEST = 34;

/** Procura, em espiral a partir do centro, um chão de musgo perto da altura do mar. */
function findSpawnPoint(world) {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const angle = attempt * 0.7;
    const x = Math.round(Math.cos(angle) * attempt * 0.7);
    const z = Math.round(Math.sin(angle) * attempt * 0.7);
    const height = world.terrain.heightAt(x, z);
    if (height <= SEA_LEVEL + 1 || height >= HIGHEST) continue;
    if (attempt <= PICKY_ATTEMPTS && world.terrain.biomeAt(x, z) !== TEMPERATE) continue;
    const y = world.topBlockHeight(x, z);
    const ground = world.getBlock(x, y, z);
    if ((ground !== MOSS && attempt < PICKY_ATTEMPTS) || ground === LEAF || ground === LOG)
      continue;
    return [x + 0.5, y + 1.01, z + 0.5];
  }
  return null;
}

/** Leva o jogador para o lugar onde ele nasce, em pé. */
export function placeAtSpawn(player, limbs, world) {
  const place = findSpawnPoint(world);
  if (place) {
    [player.x, player.y, player.z] = place;
    player.vx = player.vy = player.vz = 0;
  } else {
    player.x = player.z = 0.5;
    player.y = world.topBlockHeight(0, 0) + 2;
  }
  limbs.snap();
}
