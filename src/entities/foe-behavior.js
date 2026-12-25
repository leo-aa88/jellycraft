/** O que todos os inimigos fazem: perceber o jogador, encostar nele e derreter no sol. */
import { random } from '../core/math.js';
import { castRay } from '../physics/raycast.js';
import { CALM } from './foe.js';
import { cling, shakeOff } from './foes/stick.js';

const NOTICE_DISTANCE = 15;
const CHASE_DISTANCE = 26;

/**
 * Conduz os inimigos. O jeito próprio de cada espécie está na pasta `foes`; as espécies recebem este
 * objeto inteiro e usam dele o que precisam.
 */
export class FoeBehavior {
  /** Espécies cuja dica já apareceu. */
  #seen = new Set();

  /** Junta as partes do jogo em que os inimigos mexem. */
  constructor(parts) {
    this.player = parts.player;
    this.survival = parts.survival;
    this.ragdoll = parts.ragdoll;
    this.world = parts.world;
    this.field = parts.field;
    this.particles = parts.particles;
    this.sapBalls = parts.sapBalls;
    this.dayCycle = parts.dayCycle;
    this.clock = parts.clock;
    this.events = parts.events;
  }

  /** Como um inimigo vê o jogador agora. */
  #look(foe) {
    const { player, survival } = this;
    const dx = player.x - foe.center[0];
    const dz = player.z - foe.center[2];
    const distance = Math.hypot(dx, dz);
    const canAttack = survival.canBeAttacked;
    return {
      ...{ dx, dz, distance, canAttack },
      angle: Math.atan2(dx, dz),
      isChasing: distance < CHASE_DISTANCE && canAttack,
      isTouching: false,
    };
  }

  /** Diz se não há blocos entre um inimigo e o jogador. */
  canSeePlayer(foe, maxDistance) {
    const { player } = this;
    const eye = [foe.center[0], foe.center[1] + foe.size * 0.3, foe.center[2]];
    const toPlayer = [player.x - eye[0], player.y + 1.1 - eye[1], player.z - eye[2]];
    const distance = Math.hypot(...toPlayer) || 1;
    const direction = toPlayer.map((value) => value / distance);
    return !castRay(this.world, eye, direction, Math.min(distance, maxDistance) - 0.3);
  }

  /** Avança um inimigo. */
  act(foe, dt) {
    foe.countToBlink(dt);
    const view = this.#look(foe);
    foe.cooldown -= dt;
    foe.stateTime -= dt;
    this.#showTip(foe, view);
    this.#meltInDaylight(foe, dt);
    if (this.player.clingingFoe === foe) {
      cling(foe, view, dt, this);
      return;
    }
    view.isTouching = view.canAttack && !foe.isHeld && this.#isTouching(foe, view.distance);
    if (view.isTouching) {
      if (foe.species.touchPlayer) foe.species.touchPlayer(foe, view, this);
      else this.hurtByTouch(foe, view);
    }
    if (foe.isHeld) {
      foe.state = CALM;
      return;
    }
    foe.thinkIn -= dt;
    foe.species.act(foe, view, dt, this);
  }

  /** Na primeira vez que uma espécie aparece perto, explica como ela é. */
  #showTip(foe, { distance, canAttack }) {
    const { key, tip } = foe.species;
    if (distance >= NOTICE_DISTANCE || !canAttack || this.#seen.has(key)) return;
    if (!this.canSeePlayer(foe, NOTICE_DISTANCE)) return;
    this.#seen.add(key);
    this.events.emit('message', tip);
  }

  /** De dia e a céu aberto, perde vida aos poucos. */
  #meltInDaylight(foe, dt) {
    if (this.dayCycle.daylight <= 0.65) return;
    const [x, y, z] = foe.center;
    if (this.world.lightAt(x, y + 0.4, z)[0] <= 0.9) return;
    foe.health -= dt * (foe.species.isBoss ? 2.5 : 1.2);
    if (random() < dt * 9) this.particles.burst(x, y + 0.3, z, foe.color, 1, 2);
  }

  /** Diz se o corpo encosta no jogador. */
  #isTouching(foe, distance) {
    const { player } = this;
    return (
      distance < foe.size * 0.5 + 0.62 &&
      player.y < foe.center[1] + foe.size * 0.45 &&
      player.y + 1.6 > foe.center[1] - foe.size * 0.5
    );
  }

  /** Machuca e empurra o jogador que encostou. */
  hurtByTouch = (foe, { dx, dz, distance }) => {
    const push = distance + 0.1;
    this.survival.hurt(foe.species.contactDamage, (dx / push) * 8, (dz / push) * 8);
  };

  /** Solta o Grudento que estiver no jogador. */
  shakeOff() {
    shakeOff(this);
  }

  /** Esquece o Grudento agarrado se ele sumiu, ou se já não pode atacar. */
  forgetLostFoe(bodies) {
    const { player, survival } = this;
    if (!player.clingingFoe) return;
    if (!bodies.includes(player.clingingFoe) || !survival.canBeAttacked) player.clingingFoe = null;
  }
}
