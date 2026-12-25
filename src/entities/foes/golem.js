/** Colosso de Argila: o chefe. Anda aos pulos e faz o chão tremer quando cai. */
import { AMBER, CLAY, CRYSTAL } from '../../content/blocks.js';
import { FRUIT, ITEM_COLORS } from '../../content/items.js';
import { hexToLinear } from '../../core/color.js';
import { random } from '../../core/math.js';

const STOMP_REACH = 6.5;
const SHAKE_REACH = 18;

/** Pisa no chão: tudo em volta balança e quem estiver perto, no chão, se machuca. */
function stomp(foe, { player, survival, ragdoll, field, particles, events }) {
  const [x, centerY, z] = foe.center;
  const y = centerY - foe.size * 0.5;
  field.push([x, y, z], [0, -6, 0], 7, 12);
  events.emit('golem:stomped');
  particles.burst(x, y + 0.2, z, ITEM_COLORS[CLAY], 10, 6);
  const distance = Math.hypot(player.x - x, player.z - z);
  if (distance < SHAKE_REACH) {
    const strength = 0.75 * (1 - distance / SHAKE_REACH);
    events.emit('screen:shaken', { strength, keepStronger: true });
  }
  const isOnFloor = player.isOnGround || ragdoll.isActive;
  const isHit = distance < STOMP_REACH && Math.abs(player.y - y) < 2 && isOnFloor;
  if (!isHit || !survival.canBeAttacked || survival.safeFor > 0) return;
  const push = 6 / (distance + 0.5);
  survival.hurt(4, (player.x - x) * push, (player.z - z) * push);
  player.vy = 9;
  player.isOnGround = false;
  if (distance < 3.5 && !ragdoll.isActive && !survival.isDead) ragdoll.start(1.6);
}

export const golem = {
  key: 'golem',
  name: 'Colosso de Argila',
  health: 40,
  size: 2.2,
  taper: 0.16,
  contactDamage: 4,
  color: hexToLinear('#4d5a74'),
  tip: 'Colosso de Argila! Pule na hora em que ele pisar no chão.',
  /** Tudo isto cai sempre que ele é derrotado. */
  loot: [AMBER, AMBER, CRYSTAL, CRYSTAL, CRYSTAL, FRUIT, FRUIT],
  knockback: 0.12,
  /** É o chefe: tem barra de vida, não dá para agarrar e só aparece um. */
  isBoss: true,

  /** Pula na direção do jogador e pisa ao cair. */
  act(foe, view, dt, game) {
    const { isOnGround } = foe;
    if (isOnGround && foe.fallSpeed < -3) stomp(foe, game);
    foe.fallSpeed = isOnGround ? 0 : Math.min(foe.fallSpeed || 0, foe.averageVelocity[1]);
    if (!isOnGround || foe.thinkIn > 0) return;
    foe.thinkIn = random(1.7, 2.5);
    const angle = view.isChasing ? view.angle : foe.heading + random(-0.8, 0.8);
    foe.hop(angle, view.isChasing ? 3.6 : 1.6, 8.6);
    game.events.emit('golem:hopped');
  },
};
