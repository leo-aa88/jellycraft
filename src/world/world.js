/** O mundo de blocos: o que há em cada lugar e o que o jogador mudou. */
import { AIR, BEDROCK, LOG, SOLID, WATER } from '../content/blocks.js';
import { clamp } from '../core/math.js';
import { blockIndex, CHUNK_SIZE, chunkKey, savedChunkName, WORLD_HEIGHT } from './coords.js';
import { Noise } from './noise.js';
import { Terrain } from './terrain.js';

/**
 * Guarda os pedaços do mundo já criados e as mudanças do jogador.
 *
 * Avisa quem precisa saber:
 * - `trunk:lost` `{ x, z, delay }`: uma árvore pode ter ficado sem tronco;
 * - `block:changed` `{ x, y, z, id }`: um bloco mudou;
 * - `progress:changed`: há algo novo para salvar.
 */
export class World {
  chunks = new Map();
  /** Mudanças do jogador: nome do pedaço → (posição do bloco → bloco). */
  edits = new Map();
  #lastKey = -1;
  #lastChunk = null;

  /** Cria um mundo a partir de uma semente. */
  constructor(seed, events) {
    this.noise = new Noise(seed);
    this.terrain = new Terrain(this.noise);
    this.events = events;
  }

  /** Semente: o número que define como o mundo nasce. */
  get seed() {
    return this.noise.seed;
  }

  /** Joga fora o mundo atual e começa outro. */
  startOver(seed) {
    this.noise.seed = seed;
    this.edits = new Map();
    this.chunks.clear();
    this.#lastKey = -1;
  }

  /** Pedaço do mundo já criado, ou `undefined`. */
  findChunk(cx, cz) {
    return this.chunks.get(chunkKey(cx, cz));
  }

  /** Pedaço do mundo; se ainda não existe, é criado agora. */
  chunkAt(cx, cz) {
    const key = chunkKey(cx, cz);
    // quase sempre perguntam pelo mesmo pedaço várias vezes seguidas
    if (key === this.#lastKey) return this.#lastChunk;
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = this.#createChunk(cx, cz);
      this.chunks.set(key, chunk);
    }
    this.#lastKey = key;
    this.#lastChunk = chunk;
    return chunk;
  }

  /** Esquece um pedaço distante; se o jogador voltar, ele é criado de novo, igual. */
  unloadChunk(chunk) {
    this.chunks.delete(chunkKey(chunk.cx, chunk.cz));
    this.#lastKey = -1;
  }

  /** Cria um pedaço: terreno original mais as mudanças do jogador. */
  #createChunk(cx, cz) {
    const blocks = this.terrain.createBlocks(cx, cz);
    const edits = this.edits.get(savedChunkName(cx, cz));
    if (edits) {
      for (const [index, id] of edits) blocks[index] = id;
      this.#reportMissingTrunks(blocks, cx, cz);
    }
    return {
      cx,
      cz,
      blocks,
      light: null,
      needsMesh: true,
      meshNow: false,
      opaqueMesh: null,
      clearMesh: null,
    };
  }

  /** Avisa das árvores deste pedaço cujo tronco o jogador já tirou. */
  #reportMissingTrunks(blocks, cx, cz) {
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let x = 0; x < CHUNK_SIZE; x++) {
        const tree = this.terrain.treeAt(cx * CHUNK_SIZE + x, cz * CHUNK_SIZE + z);
        if (!tree) continue;
        let standing = false;
        for (let y = 1; y <= tree.h + tree.th && !standing; y++) {
          standing = blocks[blockIndex(x, y, z)] === LOG;
        }
        if (standing) continue;
        const place = { x: cx * CHUNK_SIZE + x, z: cz * CHUNK_SIZE + z };
        this.events.emit('trunk:lost', { ...place, delay: 1 });
      }
    }
  }

  /** Bloco em uma posição inteira. */
  getBlock(x, y, z) {
    if (y < 0) return BEDROCK;
    if (y >= WORLD_HEIGHT) return AIR;
    return this.chunkAt(x >> 4, z >> 4).blocks[blockIndex(x, y, z)];
  }

  /** Diz se o bloco em uma posição inteira segura quem encosta nele. */
  isSolid(x, y, z) {
    return SOLID[this.getBlock(x, y, z)];
  }

  /** Diz se um ponto qualquer está dentro da água. */
  isWaterAt(x, y, z) {
    return this.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)) === WATER;
  }

  /** Troca um bloco e avisa quem depende dele. */
  setBlock(x, y, z, id) {
    if (y < 0 || y >= WORLD_HEIGHT) return;
    const { blocks } = this.chunkAt(x >> 4, z >> 4);
    const index = blockIndex(x, y, z);
    if (blocks[index] === LOG && id !== LOG) this.events.emit('trunk:lost', { x, z, delay: 0.35 });
    blocks[index] = id;
    this.rememberBlock(x, y, z, id);
    this.#markForMeshing(x, z);
    this.events.emit('block:changed', { x, y, z, id });
  }

  /** Pede para redesenhar este pedaço e os vizinhos; os que encostam no bloco, sem esperar. */
  #markForMeshing(x, z) {
    const localX = x & 15;
    const localZ = z & 15;
    const isClose = (side, local) => !side || (side < 0 ? local < 1 : local > CHUNK_SIZE - 2);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const chunk = this.findChunk((x >> 4) + dx, (z >> 4) + dz);
        if (!chunk) continue;
        chunk.needsMesh = true;
        if (isClose(dx, localX) && isClose(dz, localZ)) chunk.meshNow = true;
      }
    }
  }

  /** Anota um bloco entre as mudanças do jogador, sem mexer no mundo. */
  rememberBlock(x, y, z, id) {
    const name = savedChunkName(x >> 4, z >> 4);
    let edits = this.edits.get(name);
    if (!edits) this.edits.set(name, (edits = new Map()));
    edits.set(blockIndex(x, y, z), id);
    this.events.emit('progress:changed');
  }

  /** Diz se um bloco ainda é o que nasceu com o mundo. */
  isUntouched(x, y, z) {
    const edits = this.edits.get(savedChunkName(x >> 4, z >> 4));
    return !edits || !edits.has(blockIndex(x, y, z));
  }

  /** Altura do bloco mais alto de uma coluna, contando a água. */
  topBlockHeight(x, z) {
    let y = WORLD_HEIGHT - 1;
    while (y > 0 && !SOLID[this.getBlock(x, y, z)] && this.getBlock(x, y, z) !== WATER) y--;
    return y;
  }

  /** Luz em um ponto: `[do céu, dos blocos]`, cada uma de 0 a 1. */
  lightAt(x, y, z) {
    const blockX = Math.floor(x);
    const blockZ = Math.floor(z);
    const chunk = this.findChunk(blockX >> 4, blockZ >> 4);
    if (!chunk || !chunk.light || y >= WORLD_HEIGHT) return [1, 0];
    const height = clamp(Math.floor(y), 0, WORLD_HEIGHT - 1);
    const light = chunk.light[blockIndex(blockX, height, blockZ)];
    return [(light >> 4) / 8, (light & 15) / 9];
  }

  /** Transforma as mudanças do jogador no formato salvo: posição e bloco, um depois do outro. */
  exportEdits() {
    const saved = {};
    for (const [name, edits] of this.edits) saved[name] = [...edits].flat();
    return saved;
  }

  /** Recupera as mudanças do jogador de um mundo salvo. */
  importEdits(saved) {
    for (const name in saved) {
      const edits = new Map();
      const list = saved[name];
      for (let i = 0; i < list.length; i += 2) edits.set(list[i], list[i + 1]);
      this.edits.set(name, edits);
    }
  }
}
