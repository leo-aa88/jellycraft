/** Grudento: agarra o jogador, deixa lento e morde até ele se soltar. */
import { CLAY } from '../../content/blocks.js';
import { hexToLinear } from '../../core/color.js';
import { random } from '../../core/math.js';
import { GRAVITY } from '../../physics/constants.js';
import { CALM } from '../foe.js';

/** Joga para longe o Grudento que está no jogador. */
export function shakeOff({ player, particles, events }) {
  const foe = player.clingingFoe;
  if (!foe) return;
  player.clingingFoe = null;
  foe.state = CALM;
  foe.cooldown = 4;
  foe.thinkIn = 1.5;
  const angle = player.yaw + random(-0.6, 0.6);
  foe.kick(-Math.sin(angle) * 8, 6, -Math.cos(angle) * 8, 3);
  foe.health -= 1;
  events.emit('sticky:released');
  particles.burst(...foe.center, foe.color, 8);
}

/** Enquanto está agarrado: fica na frente do rosto e morde de tempos em tempos. */
export function cling(foe, view, dt, game) {
  const { player, survival, ragdoll, events } = game;
  if (!view.canAttack || ragdoll.isActive || foe.isHeld || view.distance > 4) {
    if (ragdoll.isActive && view.canAttack) shakeOff(game);
    else {
      player.clingingFoe = null;
      foe.cooldown = 3;
    }
    return;
  }
  const { forward } = player.sides;
  const { center, averageVelocity } = foe;
  const place = [player.x + forward[0] * 0.5, player.y + 0.95, player.z + forward[2] * 0.5];
  const playerVelocity = [player.vx, player.vy, player.vz];
  foe.heading = view.angle;
  const [x, y, z] = place.map(
    (value, axis) =>
      ((value - center[axis]) * 240 - (averageVelocity[axis] - playerVelocity[axis]) * 22) * dt +
      (axis === 1 ? GRAVITY * dt : 0),
  );
  foe.push(x, y, z);
  if (foe.stateTime > 0) return;
  foe.stateTime = 1.4;
  survival.safeFor = 0;
  survival.hurt(1);
  events.emit('sticky:bit');
}

export const stick = {
  key: 'stick',
  name: 'Grudento',
  health: 4,
  size: 0.72,
  taper: 0.35,
  contactDamage: 0,
  color: hexToLinear('#2a3350'),
  tip: 'Grudento: ele se agarra em você. Aperte R para se soltar!',
  rareLoot: CLAY,

  /** Agarra o jogador, se ainda não houver outro agarrado. */
  touchPlayer(foe, view, { player, ragdoll, events }) {
    if (player.clingingFoe || foe.cooldown > 0 || ragdoll.isActive) return;
    player.clingingFoe = foe;
    foe.stateTime = 1;
    events.emit('sticky:grabbed');
    events.emit('message', 'Um Grudento te agarrou! Aperte R para se soltar.');
  },

  /** Dá pulinhos rápidos na direção do jogador. */
  act(foe, view, dt, { events }) {
    if (!foe.isOnGround || foe.thinkIn > 0) return;
    foe.thinkIn = random(0.3, 0.75);
    const angle = view.isChasing && foe.cooldown <= 0 ? view.angle : foe.heading + random(-1, 1);
    foe.hop(angle, view.isChasing ? 5.2 : 2.6, 6.6);
    if (view.distance < 16) events.emit('sticky:hopped');
  },
};
