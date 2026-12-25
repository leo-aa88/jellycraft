/** Desenha o corpo do jogador, ligando os pontos dele com peças moles. */
import { ITEM_COLORS } from '../../content/items.js';
import { MOSS } from '../../content/blocks.js';
import { hexToLinear } from '../../core/color.js';
import { clamp } from '../../core/math.js';
import { normalize, subtract } from '../../core/vec3.js';
import { POINT, restDistance } from '../../player/limbs.js';
import { material } from '../model-painter.js';
import { drawEyes } from './eyes.js';
import { CLOTHES, DARK, SKIN, STEM, TROUSERS } from './palette.js';
import { boxBetween, cornerSides } from './soft-box.js';

const BUBBLES = 0.8;
const CHEEK = hexToLinear('#ff5a6e');

/** Braços e pernas: de um ponto a outro, com a largura em cada ponta. */
const LIMBS = [
  [POINT.LEFT_HIP, POINT.LEFT_KNEE, 0.21, 0.18, TROUSERS],
  [POINT.LEFT_KNEE, POINT.LEFT_FOOT, 0.18, 0.17, CLOTHES],
  [POINT.RIGHT_HIP, POINT.RIGHT_KNEE, 0.21, 0.18, TROUSERS],
  [POINT.RIGHT_KNEE, POINT.RIGHT_FOOT, 0.18, 0.17, CLOTHES],
  [POINT.LEFT_SHOULDER, POINT.LEFT_ELBOW, 0.17, 0.15, CLOTHES],
  [POINT.LEFT_ELBOW, POINT.LEFT_HAND, 0.15, 0.17, SKIN],
  [POINT.RIGHT_SHOULDER, POINT.RIGHT_ELBOW, 0.17, 0.15, CLOTHES],
  [POINT.RIGHT_ELBOW, POINT.RIGHT_HAND, 0.15, 0.17, SKIN],
];

/** Um braço ou perna; afina quando estica e engorda quando encolhe. */
function drawLimb(painter, limbs, [from, to, startWidth, endWidth, color], right, surface) {
  const start = limbs.at(from);
  const end = limbs.at(to);
  const length = Math.hypot(...subtract(start, end));
  const thickness = clamp(Math.sqrt(restDistance(from, to) / (length + 0.01)), 0.6, 1.35);
  const box = boxBetween(start, end, right, {
    startWidth: startWidth * thickness,
    endWidth: endWidth * thickness,
    depth: (startWidth + endWidth) * 0.5 * thickness,
    overhang: 0.08,
  });
  painter.pill(box, color, surface);
}

/** Tronco, com a calça por cima da parte de baixo. */
function drawTrunk(painter, limbs, right, surface) {
  const hips = limbs.at(POINT.HIPS);
  const chest = limbs.at(POINT.CHEST);
  const body = { startWidth: 0.4, endWidth: 0.5, depth: 0.3, overhang: 0.12 };
  painter.pill(boxBetween(hips, chest, right, body), CLOTHES, surface);
  const waist = { startWidth: 0.43, endWidth: 0.44, depth: 0.33, overhang: 0.1 };
  painter.pill(
    boxBetween(hips, chest, right, waist),
    TROUSERS,
    surface,
    [0, -0.02, 0],
    [1, 0.36, 1],
  );
}

/** Caixa da cabeça; o topo atrasa quando ela se mexe depressa. */
function headBox(limbs, right) {
  const { velocities } = limbs;
  const head = limbs.at(POINT.HEAD);
  const up = normalize(subtract(head, limbs.at(POINT.CHEST)));
  const chest = POINT.CHEST * 3;
  const lag = [0, 1, 2].map((axis) =>
    clamp((velocities[axis] - velocities[chest + axis]) * -0.025, -0.12, 0.12),
  );
  const box = boxBetween(
    head.map((value, axis) => value - up[axis] * 0.2),
    head.map((value, axis) => value + up[axis] * 0.24),
    right,
    { startWidth: 0.46, endWidth: 0.42, depth: 0.42 },
  );
  for (let corner = 0; corner < 8; corner++) {
    if (!cornerSides(corner)[1]) continue;
    for (let axis = 0; axis < 3; axis++) box[corner * 3 + axis] += lag[axis];
  }
  return box;
}

/** Cabeça com rosto, bochechas e folhinha no topo. */
function drawHead(painter, box, light, surface, { isLimp, isClosed }) {
  painter.pill(box, SKIN, surface);
  drawEyes(painter, box, light, { isClosed, y: 0.55, size: 0.2, front: 0.9 });
  // boca aberta com o corpo mole, fechada em pé
  if (isLimp) painter.ball(box, DARK, surface, [0.4, 0.2, 0.93], [0.2, 0.2, 0.08]);
  else painter.pill(box, DARK, surface, [0.4, 0.27, 0.95], [0.2, 0.06, 0.05]);
  painter.ball(box, CHEEK, surface, [0.08, 0.3, 0.9], [0.16, 0.12, 0.08]);
  painter.ball(box, CHEEK, surface, [0.76, 0.3, 0.9], [0.16, 0.12, 0.08]);
  painter.pill(box, STEM, surface, [0.46, 0.95, 0.46], [0.08, 0.25, 0.08]);
  painter.ball(box, ITEM_COLORS[MOSS], surface, [0.48, 1.1, 0.36], [0.5, 0.12, 0.28]);
}

/** Desenha o jogador. Visto de dentro, a cabeça fica de fora para não tapar a câmera. */
export function drawPlayer(painter, { player, limbs, ragdoll, world, clock }, { showHead }) {
  const light = world.lightAt(player.x, player.y + 1, player.z);
  const surface = material(light, 0, BUBBLES);
  const right = normalize(subtract(limbs.at(POINT.LEFT_SHOULDER), limbs.at(POINT.RIGHT_SHOULDER)));
  for (const limb of LIMBS) drawLimb(painter, limbs, limb, right, surface);
  drawTrunk(painter, limbs, right, surface);
  if (!showHead) return;
  const isLimp = ragdoll.isActive;
  const isClosed = isLimp || clock.time % 3.7 < 0.1;
  drawHead(painter, headBox(limbs, right), light, surface, { isLimp, isClosed });
}
