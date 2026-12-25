/** Espinhudo: o inimigo comum. Pula em cima do jogador. */
import { CRYSTAL } from '../../content/blocks.js';
import { hexToLinear } from '../../core/color.js';
import { random } from '../../core/math.js';

export const spike = {
  key: 'spike',
  name: 'Espinhudo',
  health: 6,
  size: 0.95,
  taper: 0.5,
  contactDamage: 3,
  color: hexToLinear('#5d3f58'),
  tip: 'Espinhudo: pula em cima de você.',
  rareLoot: CRYSTAL,

  /** Pula na direção do jogador, ou sem rumo se ele estiver longe. */
  act(foe, view, dt, { events }) {
    if (!foe.isOnGround || foe.thinkIn > 0) return;
    foe.thinkIn = random(0.45, 1);
    const angle = view.isChasing && foe.cooldown <= 0 ? view.angle : foe.heading + random(-1, 1);
    foe.hop(angle, view.isChasing ? 4.6 : 2.6, 7.5);
    if (view.distance < 16) events.emit('spike:hopped');
  },
};
