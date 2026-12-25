/**
 * Transforma os blocos de um pedaço do mundo em faces para desenhar, com luz e cantos escurecidos.
 *
 * Só faz contas: quem fala com a placa de vídeo é outro arquivo. Roda para dezenas de milhares de
 * blocos por pedaço, por isso reaproveita as mesmas listas em vez de criar outras.
 */
import { AIR, LIGHT, OPAQUE, WATER } from '../content/blocks.js';
import { blockIndex, CHUNK_SIZE, WORLD_HEIGHT } from '../world/coords.js';

/** Quantos blocos dos pedaços vizinhos entram na conta: é até onde a luz alcança. */
const MARGIN = 8;
const SIZE = CHUNK_SIZE + MARGIN * 2;
const LAYER = SIZE * SIZE;
const CELLS = LAYER * WORLD_HEIGHT;
/** Quanto andar nas listas para ir ao bloco vizinho em x, em y e em z. */
const STEP = [1, LAYER, SIZE];
const FULL_SKY = 8;

/** Cada face tem quatro cantos de doze números. */
export const BYTES_PER_CORNER = 12;
export const BYTES_PER_FACE = BYTES_PER_CORNER * 4;
export const MAX_OPAQUE_FACES = 52000;
const MAX_CLEAR_FACES = 12000;

/** Lista de faces prontas para a placa de vídeo. */
class FaceList {
  count = 0;

  /** Reserva espaço para o máximo de faces. */
  constructor(maxFaces) {
    this.maxFaces = maxFaces;
    this.bytes = new Uint8Array(maxFaces * BYTES_PER_FACE);
  }

  /** Só a parte que já foi preenchida. */
  get filled() {
    return this.bytes.subarray(0, this.count * BYTES_PER_FACE);
  }
}

/** Monta as faces de um pedaço de cada vez. */
export class ChunkMesher {
  #blocks = new Uint8Array(CELLS);
  #skyLight = new Uint8Array(CELLS);
  #blockLight = new Uint8Array(CELLS);
  /** Fila de lugares por onde a luz ainda vai se espalhar. */
  #queue = new Int32Array(CELLS * 2);
  /** Altura, em cada coluna, a partir da qual só há céu. */
  #skyHeight = new Int16Array(LAYER);
  #opaque = new FaceList(MAX_OPAQUE_FACES);
  #clear = new FaceList(MAX_CLEAR_FACES);
  // valores dos quatro cantos da face que está sendo montada
  #openness = [0, 0, 0, 0];
  #cornerSky = [0, 0, 0, 0];
  #cornerGlow = [0, 0, 0, 0];

  /** Recebe o mundo de onde vêm os blocos. */
  constructor(world) {
    this.world = world;
  }

  /**
   * Calcula a luz do pedaço, que fica guardada nele, e monta as faces.
   * Devolve as faces fechadas e as que deixam ver através (folhas, água). As listas são reaproveitadas
   * na próxima chamada.
   */
  build(chunk) {
    this.#copyBlocks(chunk);
    this.#spreadSkyLight();
    this.#spreadBlockLight();
    this.#storeLight(chunk);
    this.#opaque.count = 0;
    this.#clear.count = 0;
    for (let y = 0; y < WORLD_HEIGHT; y++) {
      for (let z = 0; z < CHUNK_SIZE; z++) {
        for (let x = 0; x < CHUNK_SIZE; x++) this.#addBlock(x, y, z);
      }
    }
    return { opaque: this.#opaque, clear: this.#clear };
  }

  /** Junta os blocos do pedaço e a beirada dos oito vizinhos. */
  #copyBlocks(chunk) {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const { blocks } = this.world.chunkAt(chunk.cx + dx, chunk.cz + dz);
        const fromX = dx < 0 ? CHUNK_SIZE - MARGIN : 0;
        const toX = dx > 0 ? MARGIN : CHUNK_SIZE;
        const fromZ = dz < 0 ? CHUNK_SIZE - MARGIN : 0;
        const toZ = dz > 0 ? MARGIN : CHUNK_SIZE;
        for (let y = 0; y < WORLD_HEIGHT; y++) {
          for (let z = fromZ; z < toZ; z++) {
            const row = z + dz * CHUNK_SIZE + MARGIN;
            let cell = y * LAYER + row * SIZE + fromX + dx * CHUNK_SIZE + MARGIN;
            let index = blockIndex(fromX, y, z);
            for (let x = fromX; x < toX; x++) this.#blocks[cell++] = blocks[index++];
          }
        }
      }
    }
  }

  /** Luz do céu: desce reta até o primeiro bloco fechado e depois se espalha para os lados. */
  #spreadSkyLight() {
    const light = this.#skyLight;
    const top = this.#skyHeight;
    light.fill(0);
    for (let column = 0; column < LAYER; column++) {
      let y = WORLD_HEIGHT - 1;
      while (y >= 0 && !OPAQUE[this.#blocks[y * LAYER + column]]) {
        light[y * LAYER + column] = FULL_SKY;
        y--;
      }
      top[column] = y + 1;
    }
    // só precisa espalhar a partir de onde há uma coluna vizinha mais alta
    let queued = 0;
    for (let z = 1; z < SIZE - 1; z++) {
      for (let x = 1; x < SIZE - 1; x++) {
        const column = z * SIZE + x;
        const highest = Math.max(
          top[column - 1],
          top[column + 1],
          top[column - SIZE],
          top[column + SIZE],
        );
        for (let y = top[column]; y < highest; y++) this.#queue[queued++] = y * LAYER + column;
      }
    }
    this.#spread(light, queued);
  }

  /** Luz dos blocos que brilham, como a lanterna. */
  #spreadBlockLight() {
    const light = this.#blockLight;
    light.fill(0);
    let queued = 0;
    for (let cell = 0; cell < CELLS; cell++) {
      const strength = LIGHT[this.#blocks[cell]];
      if (!strength) continue;
      light[cell] = strength;
      this.#queue[queued++] = cell;
    }
    if (queued) this.#spread(light, queued);
  }

  /** Espalha a luz a partir da fila, perdendo um de força a cada bloco. */
  #spread(light, queued) {
    const queue = this.#queue;
    const blocks = this.#blocks;
    let next = 0;
    while (next < queued) {
      const cell = queue[next++];
      const strength = light[cell] - 1;
      if (strength <= 0) continue;
      const x = cell % SIZE;
      const z = ((cell / SIZE) | 0) % SIZE;
      const y = (cell / LAYER) | 0;
      if (x > 0 && !OPAQUE[blocks[cell - 1]] && light[cell - 1] < strength) {
        light[cell - 1] = strength;
        queue[queued++] = cell - 1;
      }
      if (x < SIZE - 1 && !OPAQUE[blocks[cell + 1]] && light[cell + 1] < strength) {
        light[cell + 1] = strength;
        queue[queued++] = cell + 1;
      }
      if (z > 0 && !OPAQUE[blocks[cell - SIZE]] && light[cell - SIZE] < strength) {
        light[cell - SIZE] = strength;
        queue[queued++] = cell - SIZE;
      }
      if (z < SIZE - 1 && !OPAQUE[blocks[cell + SIZE]] && light[cell + SIZE] < strength) {
        light[cell + SIZE] = strength;
        queue[queued++] = cell + SIZE;
      }
      if (y > 0 && !OPAQUE[blocks[cell - LAYER]] && light[cell - LAYER] < strength) {
        light[cell - LAYER] = strength;
        queue[queued++] = cell - LAYER;
      }
      if (y < WORLD_HEIGHT - 1 && !OPAQUE[blocks[cell + LAYER]] && light[cell + LAYER] < strength) {
        light[cell + LAYER] = strength;
        queue[queued++] = cell + LAYER;
      }
      if (queued > queue.length - 8) break;
    }
  }

  /** Guarda a luz no pedaço: criaturas e objetos também usam. */
  #storeLight(chunk) {
    if (!chunk.light) chunk.light = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT);
    for (let y = 0; y < WORLD_HEIGHT; y++) {
      for (let z = 0; z < CHUNK_SIZE; z++) {
        let cell = y * LAYER + (z + MARGIN) * SIZE + MARGIN;
        let index = blockIndex(0, y, z);
        for (let x = 0; x < CHUNK_SIZE; x++, cell++, index++) {
          chunk.light[index] = this.#skyLight[cell] * 16 + this.#blockLight[cell];
        }
      }
    }
  }

  /** Monta as faces de um bloco que podem ser vistas. */
  #addBlock(x, y, z) {
    const cell = y * LAYER + (z + MARGIN) * SIZE + x + MARGIN;
    const id = this.#blocks[cell];
    if (id === AIR) return;
    const list = OPAQUE[id] ? this.#opaque : this.#clear;
    for (let face = 0; face < 6; face++) {
      const axis = face >> 1;
      const side = face & 1 ? -1 : 1;
      if (axis === 1 && (side < 0 ? y === 0 : y === WORLD_HEIGHT - 1)) continue;
      const neighbor = this.#blocks[cell + STEP[axis] * side];
      if (OPAQUE[neighbor] || neighbor === id) continue;
      if (id === WATER && neighbor !== AIR) continue;
      if (list.count >= list.maxFaces) continue;
      this.#addFace(list, x, y, z, cell, face);
    }
  }

  /** 1 se há um bloco fechado em um lugar, 0 se não há. */
  #blocksLight(cell) {
    return cell >= 0 && cell < CELLS ? OPAQUE[this.#blocks[cell]] : 0;
  }

  /** Escreve uma face na lista. O formato dos números é o que o shader do terreno espera. */
  #addFace(list, x, y, z, cell, face) {
    const axis = face >> 1;
    const side = face & 1 ? -1 : 1;
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    const id = this.#blocks[cell];
    const isWaterSurface = id === WATER && this.#blocks[cell + LAYER] !== WATER;
    const edges = this.#openEdges(cell, STEP[u], STEP[v]);
    this.#shadeCorners(cell + STEP[axis] * side, STEP[u], STEP[v]);
    const openness = this.#openness;
    const flip = openness[0] + openness[2] < openness[1] + openness[3] ? 1 : 0;
    const { bytes } = list;
    for (let k = 0; k < 4; k++) {
      let corner = (k + flip) & 3;
      if (side < 0) corner = (4 - corner + (flip ? 2 : 0)) & 3;
      const du = corner === 1 || corner === 2 ? 1 : 0;
      const dv = corner >= 2 ? 1 : 0;
      const front = side > 0 ? 1 : 0;
      const cornerX = x + (axis === 0 ? front : u === 0 ? du : dv);
      const cornerY = y + (axis === 1 ? front : u === 1 ? du : dv);
      const cornerZ = z + (axis === 2 ? front : u === 2 ? du : dv);
      const at = (list.count * 4 + k) * BYTES_PER_CORNER;
      bytes[at] = cornerX;
      bytes[at + 1] = cornerY;
      bytes[at + 2] = cornerZ;
      bytes[at + 3] = face | (corner << 3);
      bytes[at + 4] = id;
      bytes[at + 5] = openness[corner];
      bytes[at + 6] = this.#cornerSky[corner];
      bytes[at + 7] = this.#cornerGlow[corner];
      bytes[at + 8] = edges;
      bytes[at + 9] = isWaterSurface && cornerY === y + 1 ? 1 : 0;
      bytes[at + 10] = 0;
      bytes[at + 11] = 0;
    }
    list.count++;
  }

  /** Lados da face sem bloco vizinho, somados: é onde o shader arredonda a quina. */
  #openEdges(cell, stepU, stepV) {
    return (
      (this.#blocksLight(cell - stepU) ? 0 : 1) |
      (this.#blocksLight(cell + stepU) ? 0 : 2) |
      (this.#blocksLight(cell - stepV) ? 0 : 4) |
      (this.#blocksLight(cell + stepV) ? 0 : 8)
    );
  }

  /**
   * Calcula, para cada canto da face, quanto ele é aberto e quanta luz recebe.
   * A luz é a média dos lugares em volta do canto que não estão tapados.
   */
  #shadeCorners(cell, stepU, stepV) {
    const sky = this.#skyLight;
    const glow = this.#blockLight;
    for (let corner = 0; corner < 4; corner++) {
      const sideU = cell + stepU * (corner === 1 || corner === 2 ? 1 : -1);
      const towardV = stepV * (corner >= 2 ? 1 : -1);
      const sideV = cell + towardV;
      const diagonal = sideU + towardV;
      const blockedU = this.#blocksLight(sideU);
      const blockedV = this.#blocksLight(sideV);
      const blockedDiagonal = this.#blocksLight(diagonal);
      let skySum = sky[cell];
      let glowSum = glow[cell];
      let count = 1;
      if (!blockedU) {
        skySum += sky[sideU] || 0;
        glowSum += glow[sideU] || 0;
        count++;
      }
      if (!blockedV) {
        skySum += sky[sideV] || 0;
        glowSum += glow[sideV] || 0;
        count++;
      }
      if (!blockedDiagonal && !(blockedU && blockedV)) {
        skySum += sky[diagonal] || 0;
        glowSum += glow[diagonal] || 0;
        count++;
      }
      this.#openness[corner] = blockedU && blockedV ? 0 : 3 - blockedU - blockedV - blockedDiagonal;
      this.#cornerSky[corner] = (skySum / count) * 28;
      this.#cornerGlow[corner] = Math.min(224, (glowSum / count) * 24);
    }
  }
}
