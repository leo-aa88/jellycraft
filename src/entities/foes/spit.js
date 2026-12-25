/** Cuspe-Seiva: fica longe e atira seiva, que gruda e deixa lento. */
import { SPRING } from '../../content/blocks.js';
import { hexToLinear } from '../../core/color.js';
import { clamp, random } from '../../core/math.js';
import { SAP_GRAVITY } from '../sap-balls.js';

/** Atira para onde o jogador vai estar; quanto mais longe, mais alto o arco. */
function spitAt(foe, { player, sapBalls, events }) {
  const { center, heading, size } = foe;
  const mouth = [
    center[0] + Math.sin(heading) * 0.5,
    center[1] + size * 0.45,
    center[2] + Math.cos(heading) * 0.5,
  ];
  const dx = player.x + player.vx * 0.3 - mouth[0];
  const dz = player.z + player.vz * 0.3 - mouth[2];
  const dy = player.y + 1 - mouth[1];
  const time = clamp(Math.hypot(dx, dz) / 12, 0.35, 1.3);
  sapBalls.launch(mouth, [
    dx / time + random(-0.5, 0.5),
    dy / time + 0.5 * SAP_GRAVITY * time,
    dz / time + random(-0.5, 0.5),
  ]);
  foe.pushTop(-5);
  events.emit('spitter:spat');
}

export const spit = {
  key: 'spit',
  name: 'Cuspe-Seiva',
  health: 5,
  size: 1.1,
  taper: -0.22,
  contactDamage: 1,
  color: hexToLinear('#66713a'),
  tip: 'Cuspe-Seiva: atira seiva que gruda e deixa lento. Desvie!',
  rareLoot: SPRING,

  /** Encara o jogador, foge se ele chegar perto e atira se conseguir vê-lo. */
  act(foe, view, dt, game) {
    const { angle, distance, isChasing } = view;
    if (isChasing) {
      const turn = Math.atan2(Math.sin(angle - foe.heading), Math.cos(angle - foe.heading));
      foe.heading += turn * Math.min(1, 6 * dt);
    }
    if (!foe.isOnGround || foe.thinkIn > 0) return;
    if (isChasing && distance < 5) {
      foe.thinkIn = 0.9;
      foe.hop(angle + Math.PI + random(-0.5, 0.5), 4.6, 7);
    } else if (isChasing && distance < 15 && game.canSeePlayer(foe, 17)) {
      foe.thinkIn = 2.3;
      spitAt(foe, game);
    } else {
      foe.thinkIn = random(0.9, 1.5);
      foe.hop(isChasing ? angle : foe.heading + random(-1, 1), 3.4, 7);
    }
  },
};
