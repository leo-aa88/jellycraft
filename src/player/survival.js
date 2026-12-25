/** Vida, fôlego, fome de fruta e morte. */
import { FRUIT } from '../content/items.js';
import { POINT } from './limbs.js';
import { placeAtSpawn } from './spawn.js';

export const FULL_HEALTH = 20;
export const FULL_AIR = 12;
const FRUIT_HEALING = 5;
/** Segundos entre um ponto de vida e outro que voltam sozinhos. */
const HEAL_SECONDS = 5;
const DEATH_SECONDS = 3.4;
/** Depois de um dano, tempo sem poder levar outro. */
const SAFE_SECONDS = 0.55;

/**
 * Cuida da vida do jogador. No modo livre ele não se machuca.
 *
 * Avisa quem precisa saber: `player:hurt`, `player:died`, `player:ate`, `health:changed`,
 * `sap:gone`, `progress:changed` e `message` com textos para mostrar na tela.
 */
export class Survival {
  health = FULL_HEALTH;
  air = FULL_AIR;
  /** Segundos até voltar à vida; 0 quando está vivo. */
  deadFor = 0;
  /** Segundos sem poder se machucar. */
  safeFor = 0;
  /** Conta o tempo até recuperar um ponto de vida. */
  healTimer = 0;

  /** Usa o corpo mole, porque quem morre amolece, e o inventário, para comer. */
  constructor({ player, limbs, ragdoll, inventory, world, options, events }) {
    this.player = player;
    this.limbs = limbs;
    this.ragdoll = ragdoll;
    this.inventory = inventory;
    this.world = world;
    this.options = options;
    this.events = events;
  }

  /** O jogador derreteu e ainda não voltou. */
  get isDead() {
    return this.deadFor > 0;
  }

  /** Os inimigos podem atacar: o jogador está vivo e não está no modo livre. */
  get canBeAttacked() {
    return !this.isDead && !this.options.freeMode;
  }

  /** Volta à vida cheia, ao começar outro mundo. */
  reset() {
    this.health = FULL_HEALTH;
    this.air = FULL_AIR;
    this.deadFor = 0;
  }

  /** Tira vida e empurra o jogador; `pushX` e `pushZ` são para onde. */
  hurt(amount, pushX = 0, pushZ = 0) {
    const damage = Math.round(amount);
    if (!this.canBeAttacked || damage <= 0 || this.safeFor > 0) return;
    this.health = Math.max(0, this.health - damage);
    this.safeFor = SAFE_SECONDS;
    this.events.emit('player:hurt');
    this.#pushPlayer(pushX, pushZ);
    if (this.health <= 0) {
      this.deadFor = DEATH_SECONDS;
      this.ragdoll.start();
      this.ragdoll.getUpAfter = 0;
      this.events.emit('player:died');
      this.events.emit('message', 'Você derreteu! Já já você endurece de novo.');
    }
    this.events.emit('health:changed');
  }

  /** Empurrão que vem junto com o dano. */
  #pushPlayer(pushX, pushZ) {
    const { player } = this;
    if (this.ragdoll.isActive) {
      this.limbs.push(pushX, 3, pushZ);
      return;
    }
    player.vx += pushX;
    player.vz += pushZ;
    if (pushX || pushZ) {
      player.vy = 5;
      player.isOnGround = false;
    }
  }

  /** Come uma fruta, se precisar e tiver. */
  eat() {
    if (this.isDead) return;
    if (this.options.freeMode || this.health >= FULL_HEALTH) {
      this.events.emit('message', 'Sua vida já está cheia.');
      return;
    }
    if (this.inventory.counts[FRUIT] <= 0) {
      this.events.emit('message', 'Sem frutas. Procure nas folhas rubras.');
      return;
    }
    this.inventory.counts[FRUIT]--;
    this.health = Math.min(FULL_HEALTH, this.health + FRUIT_HEALING);
    this.events.emit('health:changed');
    this.player.armSwing = 1;
    this.events.emit('player:ate');
    this.events.emit('progress:changed');
    this.inventory.refresh();
  }

  /** Faz o tempo passar para a vida, o fôlego e a seiva. */
  step(dt) {
    this.safeFor -= dt;
    this.#wearOffSap(dt);
    if (this.isDead) {
      this.#waitToRevive(dt);
      return;
    }
    if (this.options.freeMode) {
      this.health = FULL_HEALTH;
      return;
    }
    this.#breathe(dt);
    this.healTimer += dt;
    if (this.healTimer > HEAL_SECONDS) {
      this.healTimer = 0;
      if (this.health < FULL_HEALTH) this.health++;
    }
  }

  /** A seiva grudada perde o efeito aos poucos. */
  #wearOffSap(dt) {
    const { player } = this;
    if (player.sapTime <= 0) return;
    player.sapTime -= dt;
    if (player.sapTime <= 0) this.events.emit('sap:gone');
  }

  /** Conta o tempo e traz o jogador de volta, com tudo cheio. */
  #waitToRevive(dt) {
    this.deadFor -= dt;
    if (this.deadFor > 0) return;
    this.reset();
    this.ragdoll.stop();
    placeAtSpawn(this.player, this.limbs, this.world);
    this.events.emit('health:changed');
  }

  /** Com a cabeça na água o fôlego acaba; sem fôlego, perde vida. */
  #breathe(dt) {
    const head = this.ragdoll.isActive ? this.limbs.at(POINT.HEAD) : this.player.eyes;
    if (!this.world.isWaterAt(...head)) {
      this.air = Math.min(FULL_AIR, this.air + dt * 5);
      return;
    }
    this.air -= dt;
    if (this.air > 0) return;
    this.air = 1;
    this.hurt(2);
  }
}
