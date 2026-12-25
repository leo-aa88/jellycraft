/** O jogador: onde está, para onde olha e como se mexe agora. */

/** Medidas do corpo, em blocos. */
export const HALF_WIDTH = 0.3;
export const HEIGHT = 1.75;
export const EYE_HEIGHT = 1.58;

/** Guarda o estado do jogador. Quem muda esse estado são os outros arquivos desta pasta. */
export class Player {
  x = 0;
  y = 40;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  /** Para onde olha: `yaw` gira para os lados, `pitch` para cima e para baixo. */
  yaw = 0;
  pitch = 0;
  isOnGround = false;
  isInWater = false;
  isFlying = false;
  /** Quanto está agachado, de 0 a 1. */
  crouch = 0;
  /** Ponto do passo em que está; a cada volta de π ele pisa. */
  stride = 0;
  /** Quanto falta para o braço terminar o golpe, de 1 a 0. */
  armSwing = 0;
  /** Quanto o desenho acompanha o balanço do chão. */
  groundOffset = [0, 0, 0];
  /** Grudento agarrado no jogador, ou `null`. */
  clingingFoe = null;
  /** Segundos que a seiva ainda vai deixar o jogador lento. */
  sapTime = 0;

  /** Recebe o mundo, para saber em que lugares o corpo cabe. */
  constructor(world) {
    this.world = world;
  }

  /** Posição dos olhos. */
  get eyes() {
    return [this.x, this.y + EYE_HEIGHT, this.z];
  }

  /** Direção exata do olhar. */
  get lookDirection() {
    const level = Math.cos(this.pitch);
    return [-Math.sin(this.yaw) * level, Math.sin(this.pitch), -Math.cos(this.yaw) * level];
  }

  /** Direita e frente do corpo, sem contar se olha para cima ou para baixo. */
  get sides() {
    const { yaw } = this;
    return {
      right: [Math.cos(yaw), 0, -Math.sin(yaw)],
      forward: [-Math.sin(yaw), 0, -Math.cos(yaw)],
    };
  }

  /** Rapidez andando, sem contar subida e descida. */
  get walkSpeed() {
    return Math.hypot(this.vx, this.vz);
  }

  /** Algo o deixa lento: seiva ou um Grudento. */
  get isSlowed() {
    return this.sapTime > 0 || this.clingingFoe !== null;
  }

  /** Diz se o corpo, com os pés neste ponto, encostaria em algum bloco. */
  collidesAt(x, y, z) {
    for (let blockY = Math.floor(y); blockY <= Math.floor(y + HEIGHT); blockY++) {
      for (
        let blockZ = Math.floor(z - HALF_WIDTH);
        blockZ <= Math.floor(z + HALF_WIDTH);
        blockZ++
      ) {
        for (
          let blockX = Math.floor(x - HALF_WIDTH);
          blockX <= Math.floor(x + HALF_WIDTH);
          blockX++
        ) {
          if (this.world.isSolid(blockX, blockY, blockZ)) return true;
        }
      }
    }
    return false;
  }
}
