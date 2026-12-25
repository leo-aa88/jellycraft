/** Tudo o que anda, voa ou rola solto pelo mundo: itens, blocos, criaturas e inimigos. */
import { random } from '../core/math.js';
import { CORNERS, isTopCorner, SoftBody } from '../physics/soft-body.js';

/** Tipos de corpo solto. */
export const DROP = 'drop';
export const BLOCK = 'block';
export const CREATURE = 'mob';

/** Corpo mole com vida própria. */
export class Entity extends SoftBody {
  /** Segundos até explodir; 0 é apagado. */
  fuse = 0;
  health = 5;
  isFoe = false;

  /** Nasce em um lugar. `id` é o item ou bloco que ele representa, e 0 nas criaturas. */
  constructor(kind, x, y, z, size, { id = 0, taper = 0 } = {}) {
    // itens e blocos não usam estes números, mas sorteá-los faz parte da ordem de sorteios do jogo
    const heading = random(6.28);
    const thinkIn = random(2);
    const blinkIn = random(4);
    super(x, y, z, size, { taper, heading: kind === CREATURE ? heading : null });
    this.kind = kind;
    this.id = id;
    this.heading = heading;
    /** Segundos até decidir o que fazer. */
    this.thinkIn = thinkIn;
    /** Segundos até piscar; enquanto é negativo, está de olhos fechados. */
    this.blinkIn = blinkIn;
  }

  /** É um bicho, amigo ou inimigo. */
  get isCreature() {
    return this.kind === CREATURE;
  }
}

/** Item no chão, esperando ser recolhido. */
export class Drop extends Entity {
  /** Nasce com o item que vai entregar. */
  constructor(x, y, z, size, id) {
    super(DROP, x, y, z, size, { id });
  }
}

/** Bloco solto, que dá para agarrar e jogar. */
export class LooseBlock extends Entity {
  /** Nasce com o tipo do bloco. */
  constructor(x, y, z, size, id) {
    super(BLOCK, x, y, z, size, { id });
  }
}

/** Bicho que fica em pé, pisca e pula. */
export class Creature extends Entity {
  staysUpright = true;
  bounce = 0.15;

  /** Nasce virado para um lado qualquer. */
  constructor(x, y, z, size, taper) {
    super(CREATURE, x, y, z, size, { taper });
  }

  /** Está de olhos fechados. */
  get isBlinking() {
    return this.blinkIn < 0;
  }

  /** Conta o tempo até a próxima piscada. */
  countToBlink(dt) {
    this.blinkIn -= dt;
    if (this.blinkIn < -0.12) this.blinkIn = random(2, 5);
  }

  /** Dá um impulso; a parte de cima pode subir mais que a de baixo, e o corpo estica. */
  leap(x, z, bottomUp, topUp) {
    for (let i = 0; i < CORNERS; i++) {
      this.velocities[i * 3] += x;
      this.velocities[i * 3 + 1] += isTopCorner(i) ? topUp : bottomUp;
      this.velocities[i * 3 + 2] += z;
    }
  }

  /** Vira para um lado e pula. */
  hop(angle, speed, up) {
    this.heading = angle;
    this.leap(Math.sin(angle) * speed, Math.cos(angle) * speed, up, up * 1.15);
  }
}
