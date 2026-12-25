/** Mariposa-Brasa: voa em círculos no alto e mergulha. */
import { LANTERN } from '../../content/blocks.js';
import { hexToLinear } from '../../core/color.js';
import { clamp, random } from '../../core/math.js';
import { DIVING } from '../foe.js';

const DIVE_SPEED = 9.5;
const CRUISE_SPEED = 5;

/** Velocidade do mergulho, direto no jogador. */
function dive(foe, view, { player }) {
  const toPlayer = [view.dx, player.y + 1 - foe.center[1], view.dz];
  const length = Math.hypot(...toPlayer) || 1;
  if (foe.stateTime <= 0 || view.isTouching) foe.calmDown(random(2, 3.6));
  return toPlayer.map((value) => (value / length) * DIVE_SPEED);
}

/** Velocidade do voo em círculo, em volta do jogador ou de onde está. */
function circle(foe, view, game) {
  const { player, world, clock, events } = game;
  const { center, flightPhase } = foe;
  const { isChasing } = view;
  const x = isChasing
    ? player.x + Math.cos(flightPhase) * 4.5
    : center[0] + Math.cos(flightPhase) * 3;
  const z = isChasing
    ? player.z + Math.sin(flightPhase) * 4.5
    : center[2] + Math.sin(flightPhase) * 3;
  const y =
    (isChasing ? player.y + 3.4 : center[1]) + Math.sin(clock.time * 2.3 + flightPhase) * 0.6;
  const velocity = [x - center[0], (y - center[1]) * 1.6, z - center[2]].map((value) =>
    clamp(value, -CRUISE_SPEED, CRUISE_SPEED),
  );
  const [blockX, below, blockZ] = [center[0], center[1] - 1.2, center[2]].map(Math.floor);
  if (world.isSolid(blockX, below, blockZ)) velocity[1] = 2.5;
  if (foe.thinkIn <= 0 && isChasing && view.distance < 11 && game.canSeePlayer(foe, 14)) {
    foe.enter(DIVING, 1.1);
    events.emit('moth:dived');
  }
  return velocity;
}

export const moth = {
  key: 'moth',
  name: 'Mariposa-Brasa',
  health: 3,
  size: 0.55,
  taper: 0.1,
  contactDamage: 2,
  color: hexToLinear('#d9693f'),
  tip: 'Mariposa-Brasa: voa e mergulha em você.',
  rareLoot: LANTERN,
  floats: true,

  /** Voa aos poucos para a velocidade que quer ter. */
  act(foe, view, dt, game) {
    foe.flightPhase = (foe.flightPhase || random(6)) + dt * 1.1;
    const velocity = foe.state === DIVING ? dive(foe, view, game) : circle(foe, view, game);
    foe.heading = Math.atan2(velocity[0], velocity[2]);
    const amount = 1 - Math.exp(-5 * dt);
    const change = velocity.map((value, axis) => (value - foe.averageVelocity[axis]) * amount);
    foe.push(...change);
  },
};
