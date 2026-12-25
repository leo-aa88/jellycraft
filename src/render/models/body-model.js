/** Desenha tudo o que está solto pelo mundo: itens, blocos, criaturas, seiva e respingos. */
import { CRYSTAL, LANTERN } from '../../content/blocks.js';
import { ITEM_COLORS } from '../../content/items.js';
import { isNear } from '../../core/vec3.js';
import { drawBlock, LANTERN_GLOW } from './block-model.js';
import { drawCritter } from './critter-model.js';
import { drawDroplet, drawSapBall } from './droplet-models.js';
import { drawFallingColumn } from './falling-column-model.js';
import { FOE_MODELS } from './foes/index.js';
import { createBox } from './soft-box.js';

/** Mais longe que isto, a sombra de um corpo (ou uma pilha caindo) não vale a pena. */
const FAR = 60;
const LIT_FUSE_COLOR = [1, 0.9, 0.7];
const box = createBox();

/** Diz se o pavio está na parte clara da piscada; ele pisca cada vez mais devagar até explodir. */
const isFuseFlashing = ({ fuse }) => fuse > 0 && Math.sin(fuse * fuse * -14) > 0;

/** Brilho próprio de um bloco ou item solto. */
function glowOf(id) {
  if (id === LANTERN) return LANTERN_GLOW;
  return id === CRYSTAL ? 0.4 : 0;
}

/** Item no chão ou bloco solto. */
function drawLooseBlock(painter, body, light) {
  const { id } = body;
  const isFlashing = isFuseFlashing(body);
  const glow = isFlashing ? 0.8 : glowOf(id);
  const color = isFlashing ? LIT_FUSE_COLOR : ITEM_COLORS[id];
  drawBlock(painter, box, light, { id, color, glow, bandGlow: glow });
}

/** Escolhe o desenho certo para um corpo solto. */
function drawBody(painter, body, { world, clock }) {
  const { positions, wobbleOffset, center } = body;
  for (let i = 0; i < box.length; i++) box[i] = positions[i] + wobbleOffset[i % 3];
  const light = world.lightAt(center[0], center[1] + 0.3, center[2]);
  if (body.isFoe) FOE_MODELS[body.species.key](painter, box, body, light, clock.time);
  else if (body.isCreature) drawCritter(painter, box, body, light);
  else drawLooseBlock(painter, body, light);
}

/** Desenha todos os corpos. Na foto das sombras (`onlyNear`), pula os que estão longe. */
export function drawBodies(painter, game, { onlyNear }) {
  const { player } = game;
  for (const ball of game.sapBalls.balls) drawSapBall(painter, ball, game);
  for (const body of game.entities.bodies) {
    if (onlyNear && !isNear(body.center, player, FAR)) continue;
    drawBody(painter, body, game);
  }
  for (const column of game.fallingBlocks.columns) {
    if (Math.hypot(column.x - player.x, column.z - player.z) > FAR) continue;
    drawFallingColumn(painter, column, game);
  }
  for (const droplet of game.particles.droplets) drawDroplet(painter, droplet, game);
}
