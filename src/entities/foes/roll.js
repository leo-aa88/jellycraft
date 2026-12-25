/** Rolão: treme, dispara rolando e fica tonto se bater na parede. */
import { BITUMEN } from '../../content/blocks.js';
import { hexToLinear } from '../../core/color.js';
import { random } from '../../core/math.js';
import { CORNERS } from '../../physics/soft-body.js';
import { CALM, CHARGING, DIZZY, WARNING } from '../foe.js';

const CHARGE_SPEED = 11.5;
const SPIN = 17;

/** Treme, avisando que vai disparar. */
function warn(foe, view, dt, { events }) {
  foe.heading = view.angle;
  for (let i = 0; i < CORNERS * 3; i++) {
    foe.velocities[i] += random(-26, 26) * dt * 8 * (i % 3 === 1 ? 0.3 : 1);
  }
  if (foe.stateTime > 0) return;
  foe.enter(CHARGING, 1.7);
  foe.chargeDirection = view.angle;
  foe.tumbles = true;
  events.emit('roller:charged');
}

/** Empurra os cantos para o corpo rolar para a frente. */
function rollForward(foe, forwardX, forwardZ, dt) {
  const { positions, velocities, center } = foe;
  const amount = 1 - Math.exp(-6 * dt);
  for (let i = 0; i < CORNERS * 3; i += 3) {
    const x = positions[i] - center[0];
    const y = positions[i + 1] - center[1];
    const z = positions[i + 2] - center[2];
    velocities[i] += (forwardX * CHARGE_SPEED + forwardX * SPIN * y * 0.5 - velocities[i]) * amount;
    velocities[i + 2] +=
      (forwardZ * CHARGE_SPEED + forwardZ * SPIN * y * 0.5 - velocities[i + 2]) * amount;
    velocities[i + 1] -= (forwardX * x + forwardZ * z) * SPIN * 0.5 * amount;
  }
}

/** Rola em linha reta; sobe degraus de um bloco e para em paredes. */
function charge(foe, dt, { world, field, events }) {
  const forwardX = Math.sin(foe.chargeDirection);
  const forwardZ = Math.cos(foe.chargeDirection);
  const { center } = foe;
  foe.heading = foe.chargeDirection;
  rollForward(foe, forwardX, forwardZ, dt);
  const aheadX = Math.floor(center[0] + forwardX * 0.8);
  const aheadZ = Math.floor(center[2] + forwardZ * 0.8);
  if (!world.isSolid(aheadX, Math.floor(center[1]), aheadZ)) {
    if (foe.stateTime > 0) return;
    foe.tumbles = false;
    foe.calmDown(1.5);
    return;
  }
  const isWall = world.isSolid(aheadX, Math.floor(center[1] + 1), aheadZ);
  if (!isWall && foe.stateTime >= 0.2) {
    foe.push(0, 60 * dt, 0);
    return;
  }
  const point = [center[0] + forwardX * 0.7, center[1], center[2] + forwardZ * 0.7];
  field.push(point, [forwardX * 7, 0, forwardZ * 7], 2.6, 2);
  foe.enter(DIZZY, 2.4);
  foe.tumbles = false;
  foe.kick(-forwardX * 8, 5, -forwardZ * 8, 1);
  events.emit('roller:hit-wall');
}

export const roll = {
  key: 'roll',
  name: 'Rolão',
  health: 9,
  size: 1.05,
  taper: 0,
  contactDamage: 1,
  color: hexToLinear('#59636b'),
  tip: 'Rolão: quando ele tremer, saia da frente. Se bater na parede, fica tonto.',
  rareLoot: BITUMEN,
  /** Quanto os golpes do jogador o empurram; o normal é 1. */
  knockback: 0.55,

  /** Rolando, atropela; parado, só encosta. */
  touchPlayer(foe, view, { survival, ragdoll, hurtByTouch }) {
    if (foe.state !== CHARGING) {
      hurtByTouch(foe, view);
      return;
    }
    survival.hurt(4, Math.sin(foe.heading) * 10, Math.cos(foe.heading) * 10);
    if (!ragdoll.isActive && !survival.isDead) ragdoll.start(1.5);
    foe.calmDown(1.6);
  },

  /** Faz o que o estado pede; calmo, procura uma chance de disparar. */
  act(foe, view, dt, game) {
    if (foe.state === WARNING) {
      warn(foe, view, dt, game);
      return;
    }
    if (foe.state === CHARGING) {
      charge(foe, dt, game);
      return;
    }
    foe.tumbles = false;
    if (foe.state === DIZZY) {
      foe.heading += dt * 5;
      if (foe.stateTime <= 0) foe.state = CALM;
      return;
    }
    if (!foe.isOnGround || foe.thinkIn > 0) return;
    const { angle, distance, isChasing } = view;
    const isSameHeight = Math.abs(game.player.y - foe.center[1]) < 2.5;
    const isInRange = isChasing && distance < 13 && distance > 2.5 && isSameHeight;
    if (isInRange && game.canSeePlayer(foe, 14)) {
      foe.enter(WARNING, 0.95);
      game.events.emit('roller:warned');
    } else {
      foe.thinkIn = random(0.8, 1.4);
      foe.hop(isChasing ? angle : foe.heading + random(-1, 1), 2.6, 5);
    }
  },
};
