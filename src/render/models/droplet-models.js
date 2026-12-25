/** Desenha as gotas: respingos de gelatina e bolas de seiva. */
import { SAP_COLOR } from '../../entities/sap-balls.js';
import { material } from '../model-painter.js';
import { cornerSides, createBox } from './soft-box.js';

const SAP_BALL_SIZE = 0.34;
const box = createBox();

/** Bola de seiva, que treme enquanto voa. */
export function drawSapBall(painter, { position }, { world, clock }) {
  for (let corner = 0; corner < 8; corner++) {
    const sides = cornerSides(corner);
    for (let axis = 0; axis < 3; axis++) {
      const wobble = 1 + 0.18 * Math.sin(clock.time * 19 + axis * 2);
      box[corner * 3 + axis] = position[axis] + (sides[axis] - 0.5) * SAP_BALL_SIZE * wobble;
    }
  }
  painter.ball(box, SAP_COLOR, material(world.lightAt(...position), 0.35));
}

/** Respingo, que estica na direção em que voa e encolhe antes de sumir. */
export function drawDroplet(painter, droplet, { world }) {
  const { position, velocity } = droplet;
  const size = droplet.size * Math.min(1, droplet.life * 3);
  const stretch = Math.min(0.12, Math.hypot(...velocity) * 0.012);
  for (let corner = 0; corner < 8; corner++) {
    const [isRight, isTop, isFront] = cornerSides(corner);
    const end = isTop - 0.5;
    box[corner * 3] = position[0] + (isRight - 0.5) * size + end * velocity[0] * stretch * 0.2;
    box[corner * 3 + 1] = position[1] + end * (size + Math.abs(velocity[1]) * stretch * 0.1);
    box[corner * 3 + 2] = position[2] + (isFront - 0.5) * size + end * velocity[2] * stretch * 0.2;
  }
  painter.ball(box, droplet.color, material(world.lightAt(...position)));
}
