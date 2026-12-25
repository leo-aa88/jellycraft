/** Faz o tempo do jogo passar, na ordem certa. */
import { random } from '../core/math.js';

/** No máximo tantos segundos em cada passo da física; mais que isso, ela treme. */
const MAX_STEP = 0.0168;

/** Um passo da física: tudo o que se move anda um pouquinho. */
export function stepPhysics(game, dt) {
  const { player, field } = game;
  game.clock.advance(dt);
  game.collision.startStep();
  field.follow(player.x, player.y + 1, player.z);
  game.movement.step(dt);
  if (!game.ragdoll.isActive) game.limbs.step(dt);
  game.armSway.step(dt);
  game.entities.step(dt);
  game.particles.step(dt);
  game.sapBalls.step(dt);
  game.fallingBlocks.step(dt);
  field.step(dt);
}

/** Avança a partida inteira: a física em passos curtos e o resto uma vez só. */
export function stepGame(game, dt) {
  game.dayCycle.advance(dt);
  const steps = Math.ceil(dt / MAX_STEP);
  for (let i = 0; i < steps; i++) stepPhysics(game, dt / steps);
  game.foeBehavior.forgetLostFoe(game.entities.bodies);
  game.survival.step(dt);
  game.hands.step(dt);
  game.waterFlow.step(dt);
}

/** Com o jogo parado, só a gelatina em volta do jogador continua balançando. */
export function stepIdle(game, dt) {
  const { player, field } = game;
  game.clock.advance(dt);
  field.follow(player.x, player.y + 1, player.z);
  if (random() < dt * 1.2) {
    const place = [player.x + random(-8, 8), player.y + random(-2, 2), player.z + random(-8, 8)];
    field.push(place, [0, -3, 0], 3, 2);
  }
  field.step(Math.min(dt, MAX_STEP));
}

/** Na abertura, o olhar gira devagar para mostrar o mundo. */
export function lookAround({ player }, dt) {
  player.yaw += dt * 0.05;
  player.pitch = -0.12;
}
