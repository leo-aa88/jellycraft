/** Lista de tudo o que está solto pelo mundo, e o que acontece com cada coisa a cada passo. */
import { FRUIT } from '../content/items.js';
import { clamp, random } from '../core/math.js';
import { CORNERS } from '../physics/soft-body.js';
import { BLOCK, DROP, Drop } from './entity.js';
import { DIZZY } from './foe.js';

const BOTTOM_OF_WORLD = -8;
/** Mais longe que isto do jogador, some. */
const MAX_DISTANCE = 70;
/** Itens e blocos soltos somem depois deste tempo. */
const MAX_AGE = 90;
/** Vezes por segundo que o pavio aceso solta uma faísca. */
const SPARKS_PER_SECOND = 6;
const SPARK_COLOR = [1, 0.8, 0.4];

/**
 * Guarda e conduz os corpos soltos.
 *
 * Avisa quem precisa saber: `item:collected`, `player:bounced`, `creature:died` `{ creature }`,
 * `fuse:ended` `{ x, y, z }`, `screen:shaken` e `message`.
 */
export class Entities {
  bodies = [];

  /** Junta as partes do jogo com que os corpos interagem. */
  constructor(parts) {
    this.player = parts.player;
    this.survival = parts.survival;
    this.ragdoll = parts.ragdoll;
    this.inventory = parts.inventory;
    this.world = parts.world;
    this.softBodies = parts.softBodies;
    this.particles = parts.particles;
    this.foeBehavior = parts.foeBehavior;
    this.events = parts.events;
  }

  /** Põe um corpo no mundo. */
  add(body) {
    this.bodies.push(body);
  }

  /** Diz se um corpo ainda existe. */
  has(body) {
    return this.bodies.includes(body);
  }

  /** Tira todos, ao começar outro mundo. */
  clear() {
    this.bodies.length = 0;
  }

  /** Avança todos os corpos. Vai de trás para a frente porque alguns saem da lista no caminho. */
  step(dt) {
    const { bodies } = this;
    for (let i = bodies.length - 1; i >= 0; i--) {
      const body = bodies[i];
      if (body.isCreature) {
        if (body.health <= 0) {
          bodies.splice(i, 1);
          this.#die(body);
          continue;
        }
        if (body.isFoe) this.foeBehavior.act(body, dt);
        else body.act(dt, this.world, this.events);
      }
      this.softBodies.step(body, dt, this.player);
      if (this.#isLost(body)) {
        bodies.splice(i, 1);
        continue;
      }
      if (body.fuse > 0 && this.#burnFuse(body, dt)) {
        bodies.splice(i, 1);
        const [x, y, z] = body.center;
        this.events.emit('fuse:ended', { x, y, z });
        continue;
      }
      if (this.#canBeCollected(body)) {
        if (this.#collect(body, dt)) {
          bodies.splice(i, 1);
          continue;
        }
      } else if (body.kind !== DROP && !body.isHeld && this.player.clingingFoe !== body) {
        this.#touchPlayer(body, dt);
      }
      for (let other = 0; other < i; other++) pushApart(body, bodies[other], dt);
    }
  }

  /** Um corpo que caiu do mundo, ficou longe ou velho demais deve sumir. */
  #isLost(body) {
    const [x, y, z] = body.center;
    const distance = Math.hypot(x - this.player.x, z - this.player.z);
    return (
      y < BOTTOM_OF_WORLD ||
      !Number.isFinite(x) ||
      distance > MAX_DISTANCE ||
      (!body.isCreature && body.age > MAX_AGE)
    );
  }

  /** Queima o pavio, com faíscas; devolve `true` quando chega ao fim. */
  #burnFuse(body, dt) {
    body.fuse -= dt;
    const now = Math.trunc(body.fuse * SPARKS_PER_SECOND);
    const before = Math.trunc((body.fuse + dt) * SPARKS_PER_SECOND);
    if (now !== before) {
      const [x, y, z] = body.center;
      this.particles.burst(x, y + body.size / 2, z, SPARK_COLOR, 1, 2);
    }
    return body.fuse <= 0;
  }

  /** Distância entre um corpo e a barriga do jogador, com o caminho até ele. */
  #pathToPlayer({ center }) {
    const { player } = this;
    const path = [player.x - center[0], player.y + 0.9 - center[1], player.z - center[2]];
    return { path, distance: Math.hypot(...path) };
  }

  /** Diz se o jogador está perto o bastante para puxar este item ou bloco. */
  #canBeCollected(body) {
    const isDrop = body.kind === DROP;
    const isReadyDrop = isDrop && body.age > 0.45;
    const isReadyBlock = body.kind === BLOCK && body.age > 1.6 && !body.fuse && !body.isHeld;
    if (!isReadyDrop && !isReadyBlock) return false;
    return this.#pathToPlayer(body).distance < (isDrop ? 2.8 : 1.45);
  }

  /** Puxa o corpo para o jogador; devolve `true` quando ele é recolhido. */
  #collect(body, dt) {
    const { path, distance } = this.#pathToPlayer(body);
    if (distance < 1) {
      this.inventory.give(body.id);
      this.inventory.refresh();
      this.events.emit('item:collected');
      return true;
    }
    const pull = (26 * dt) / distance;
    body.push(path[0] * pull * 2, path[1] * pull * 2, path[2] * pull * 2);
    return false;
  }

  /** O jogador encostou: quica se veio de cima, ou os dois se empurram. */
  #touchPlayer(body, dt) {
    const { player } = this;
    const { center, size } = body;
    const dx = center[0] - player.x;
    const dz = center[2] - player.z;
    const distance = Math.hypot(dx, dz);
    const reach = size * 0.5 + 0.32;
    const isSameHeight =
      player.y < center[1] + size * 0.62 && player.y + 1.7 > center[1] - size * 0.5;
    if (distance >= reach || !isSameHeight) return;
    if (!this.ragdoll.isActive && player.vy < -1.5 && player.y > center[1]) {
      this.#bouncePlayer(body);
      return;
    }
    const push = ((reach - distance) * (body.isFoe ? 30 : 70) * dt) / (distance + 0.01);
    body.push(dx * push, 0, dz * push);
    if (this.ragdoll.isActive) return;
    player.vx -= dx * push * 0.4;
    player.vz -= dz * push * 0.4;
  }

  /** O jogador caiu em cima: sobe de novo, e inimigos se machucam. */
  #bouncePlayer(body) {
    const { player, survival } = this;
    player.vy = clamp(-player.vy * 0.85, 8.5, 20);
    player.isOnGround = false;
    body.pushTop(-11);
    this.events.emit('player:bounced');
    if (!body.isFoe) return;
    body.health -= body.state === DIZZY ? 6 : 3;
    survival.safeFor = Math.max(survival.safeFor, 0.4);
  }

  /** Uma criatura foi derrotada: vira respingos e deixa itens. */
  #die(creature) {
    const [x, y, z] = creature.center;
    const isBoss = Boolean(creature.species?.isBoss);
    this.particles.burst(x, y, z, creature.color, isBoss ? 40 : 18, isBoss ? 9 : 6);
    this.events.emit('creature:died', { creature });
    if (isBoss) {
      this.events.emit('screen:shaken', { strength: 0.6 });
      this.events.emit('message', `Você derrotou o ${creature.species.name}!`);
    }
    for (const id of chooseLoot(creature)) {
      const drop = new Drop(x + random(-0.2, 0.2), y, z + random(-0.2, 0.2), 0.34, id);
      drop.kick(random(-2, 2), 4, random(-2, 2), 1.5);
      this.add(drop);
    }
  }
}

/** Itens que uma criatura deixa. */
function chooseLoot({ isFoe, species }) {
  if (!isFoe) return [FRUIT, FRUIT];
  if (species.loot) return species.loot;
  return [random() < 0.4 ? species.rareLoot : FRUIT];
}

/** Dois corpos que se atravessam se empurram para lados opostos. */
function pushApart(body, other, dt) {
  const dx = other.center[0] - body.center[0];
  const dy = other.center[1] - body.center[1];
  const dz = other.center[2] - body.center[2];
  const reach = (other.size + body.size) * 0.52;
  const distanceSquared = dx * dx + dy * dy + dz * dz;
  if (distanceSquared >= reach * reach || distanceSquared < 1e-6) return;
  const distance = Math.sqrt(distanceSquared);
  const push = ((reach - distance) * 60 * dt) / distance;
  for (let i = 0; i < CORNERS * 3; i += 3) {
    body.velocities[i] -= dx * push;
    body.velocities[i + 1] -= dy * push;
    body.velocities[i + 2] -= dz * push;
    other.velocities[i] += dx * push;
    other.velocities[i + 1] += dy * push;
    other.velocities[i + 2] += dz * push;
  }
}
