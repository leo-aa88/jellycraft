/** A câmera: de onde o jogador vê o mundo, na primeira ou na terceira pessoa. */
import { multiplyMatrices, perspectiveMatrix, viewMatrix } from '../core/mat4.js';
import { clamp, lerp, random } from '../core/math.js';
import { cross, normalize, subtract } from '../core/vec3.js';
import { castRay } from '../physics/raycast.js';
import { POINT } from '../player/limbs.js';
import { EYE_HEIGHT } from '../player/player.js';

/** Passa de graus para a medida que as contas de ângulo usam. */
const toRadians = (degrees) => (degrees * Math.PI) / 180;
/** Abertura normal do olhar, em graus. */
const VIEW_ANGLE = 75;
/** Abertura usada só para desenhar o braço, que não deve esticar ao correr (não é em graus). */
const ARM_VIEW_ANGLE = 1.2;
/** Distância da câmera na terceira pessoa quando não há nada atrás do jogador. */
const FREE_DISTANCE = 4.4;

/** Segue o jogador e treme quando algo explode. */
export class Camera {
  position = [0, 0, 0];
  right = [1, 0, 0];
  up = [0, 1, 0];
  forward = [0, 0, -1];
  /** Escolhas do jogador: ver por trás em pé, e ver por trás com o corpo mole. */
  thirdPerson = false;
  thirdPersonWhenLimp = true;
  /** Como a câmera está neste quadro. */
  isFirstPerson = true;
  /** Distância até o jogador na terceira pessoa. */
  distance = 9;
  #viewAngle = toRadians(VIEW_ANGLE);
  #shake = 0;

  /** Recebe quem ela segue e o mundo, para não atravessar paredes. */
  constructor({ player, limbs, ragdoll, world }) {
    this.player = player;
    this.limbs = limbs;
    this.ragdoll = ragdoll;
    this.world = world;
  }

  /** Troca entre primeira e terceira pessoa. */
  toggleView() {
    if (this.ragdoll.isActive) this.thirdPersonWhenLimp = !this.thirdPersonWhenLimp;
    else this.thirdPerson = !this.thirdPerson;
  }

  /** Começa a tremer. Com `keepStronger`, um tremor fraco não diminui um forte. */
  shake({ strength, keepStronger }) {
    this.#shake = keepStronger ? Math.max(this.#shake, strength) : strength;
  }

  /** Vai para o lugar certo neste quadro. */
  follow(dt) {
    const isLimp = this.ragdoll.isActive;
    this.isFirstPerson = !(isLimp ? this.thirdPersonWhenLimp : this.thirdPerson);
    if (!this.isFirstPerson) this.#followFromBehind(isLimp);
    else if (isLimp) this.#followLimpHead(dt);
    else this.#followEyes();
    this.#tremble(dt);
  }

  /** Corpo mole visto por dentro: a câmera gira junto com a cabeça, um pouco atrasada. */
  #followLimpHead(dt) {
    const { limbs, player } = this;
    const head = limbs.at(POINT.HEAD);
    const up = normalize(subtract(head, limbs.at(POINT.CHEST)));
    const side = normalize(subtract(limbs.at(POINT.RIGHT_SHOULDER), limbs.at(POINT.LEFT_SHOULDER)));
    const face = normalize(cross(up, side));
    const right = normalize(cross(face, up));
    const level = Math.cos(player.pitch);
    const tilt = Math.sin(player.pitch);
    const look = normalize(face.map((value, i) => value * level + up[i] * tilt));
    const amount = 1 - Math.exp(-9 * dt);
    this.forward = normalize(this.forward.map((value, i) => lerp(value, look[i], amount)));
    const smoothRight = normalize(this.right.map((value, i) => lerp(value, right[i], amount)));
    this.up = normalize(cross(smoothRight, this.forward));
    this.right = cross(this.forward, this.up);
    this.position = head.map((value, i) => value + up[i] * 0.05);
  }

  /** Em pé: fica nos olhos, sobe e desce com os passos e inclina de leve. */
  #followEyes() {
    const { player } = this;
    const { groundOffset } = player;
    const { right } = player.sides;
    const walk = clamp(player.walkSpeed / 5, 0, 1.4);
    const bob = player.isOnGround ? Math.abs(Math.sin(player.stride)) * 0.055 * walk : 0;
    this.position = [
      player.x + groundOffset[0],
      player.y + EYE_HEIGHT - player.crouch * 0.22 + groundOffset[1] + bob,
      player.z + groundOffset[2],
    ];
    const roll = Math.sin(player.stride) * 0.008 * walk;
    this.forward = player.lookDirection;
    this.up = normalize(cross(right, this.forward).map((value, i) => value + right[i] * roll));
    this.right = cross(this.forward, this.up);
  }

  /** Terceira pessoa: fica atrás do jogador, mais perto se houver uma parede no caminho. */
  #followFromBehind(isLimp) {
    const { player } = this;
    const { groundOffset } = player;
    this.right = player.sides.right;
    this.forward = player.lookDirection;
    this.up = cross(this.right, this.forward);
    const [chestX, chestY, chestZ] = this.limbs.at(POINT.CHEST);
    const target = isLimp
      ? [chestX, chestY + 0.5, chestZ]
      : [player.x + groundOffset[0], player.y + 1.5 + groundOffset[1], player.z + groundOffset[2]];
    const back = this.forward.map((value) => -value);
    const wall = castRay(this.world, target, back, 4.6);
    this.distance = wall ? Math.max(0.3, wall.distance - 0.25) : FREE_DISTANCE;
    this.position = target.map((value, i) => value + back[i] * this.distance);
  }

  /** Sai do lugar ao acaso, cada vez menos, até o tremor acabar. */
  #tremble(dt) {
    if (this.#shake <= 0) return;
    this.#shake = Math.max(0, this.#shake - dt * 1.6);
    const reach = this.#shake * this.#shake * 0.25;
    this.position = this.position.map((value) => value + random(-reach, reach));
  }

  /** Abre o olhar aos poucos quando o jogador corre. */
  widenWithSpeed(dt) {
    const angle = VIEW_ANGLE + clamp(this.player.walkSpeed - 5, 0, 8) * 1.6;
    this.#viewAngle += (toRadians(angle) - this.#viewAngle) * Math.min(1, dt * 6);
  }

  /** Metade da altura do que aparece a um bloco de distância; o céu usa para saber para onde olha. */
  get halfHeight() {
    return Math.tan(this.#viewAngle / 2);
  }

  /** Transformação que leva o mundo para a tela. `aspect` é a largura dividida pela altura. */
  worldToScreen(aspect) {
    return multiplyMatrices(perspectiveMatrix(this.#viewAngle, aspect, 0.05, 500), this.#view);
  }

  /** O mesmo, só para o braço da primeira pessoa. */
  armToScreen(aspect) {
    return multiplyMatrices(perspectiveMatrix(ARM_VIEW_ANGLE, aspect, 0.05, 10), this.#view);
  }

  /** Transformação que põe a câmera no centro do mundo. */
  get #view() {
    return viewMatrix(this.position, this.right, this.up, this.forward);
  }

  /** Ponto do mundo que fica a tantos blocos da câmera: para a direita, para cima e para trás. */
  pointAt(x, y, z) {
    const { position, right, up, forward } = this;
    return position.map((value, i) => value + right[i] * x + up[i] * y - forward[i] * z);
  }
}
