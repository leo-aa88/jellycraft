/** Blocos sem apoio: decide quais caem, faz cair e pousar. */
import { BEDROCK, GROUND, LEAF, LOG, SOLID, WATER } from '../content/blocks.js';
import { GRAVITY } from '../physics/constants.js';
import { SIDES, WORLD_HEIGHT } from './coords.js';
import { CROWN_REACH, isInsideCrown } from './terrain.js';

/** Valores da opção "Queda dos blocos"; o normal (1) é cair sempre que falta o bloco de baixo. */
export const GRAVITY_OFF = 0;
export const GRAVITY_SPANS = 2; // aguenta vão de até 3 blocos para o lado

/** Espera entre um bloco mudar e os vizinhos conferirem o próprio apoio. */
const CHECK_DELAY = 0.09;
/** Quantos blocos de lado a gravidade "firme" aguenta sem apoio embaixo. */
const MAX_SPAN = 3;
/** Distância em que duas copas podem dividir folhas. */
const NEIGHBOR_TREES = 6;
const FALL_SPEED = 30;
const WATER_FALL_SPEED = 4;
const WATER_GRAVITY = 7;
const SETTLE_STEP = 0.03;
const MAX_SETTLE_STEPS = 4000;

/** Coluna de blocos caindo junta; `ids` vai de baixo para cima. */
export class FallingColumn {
  speed = 0;
  /** Já acertou alguém; cada coluna só machuca uma vez. */
  hasHit = false;

  /** Começa parada, no lugar onde os blocos estavam. */
  constructor(x, y, z, ids) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.ids = ids;
  }
}

/**
 * Cuida de todos os blocos que perderam o apoio.
 *
 * Avisa quem precisa saber:
 * - `column:moved` `{ column }`: a coluna desceu e pode ter acertado alguém;
 * - `column:landed` `{ column, bottom, top, settling }`: os blocos voltaram a fazer parte do mundo,
 *   entre estas alturas. Com `settling` ninguém deve ver nem ouvir nada.
 */
export class FallingBlocks {
  columns = [];
  /** Blocos esperando a vez de conferir o apoio, pelo nome do lugar. */
  waiting = new Map();
  /** Árvores que perderam um pedaço do tronco. */
  lostTrunks = [];
  #settling = false;

  /** Recebe o mundo, as opções (jeito da gravidade) e o quadro de avisos. */
  constructor(world, options, events) {
    this.world = world;
    this.options = options;
    this.events = events;
  }

  /** Não há nada caindo nem prestes a cair. */
  get isIdle() {
    return !this.waiting.size && !this.columns.length && !this.lostTrunks.length;
  }

  /** Esquece tudo, ao começar outro mundo. */
  clear() {
    this.columns.length = 0;
    this.lostTrunks.length = 0;
    this.waiting.clear();
  }

  /** Uma árvore pode ter ficado sem tronco; confere daqui a pouco. */
  trunkLost({ x, z, delay }) {
    this.lostTrunks.push({ x, z, delay });
  }

  /** Um bloco mudou: ele e os vizinhos precisam conferir o próprio apoio. */
  blockChanged({ x, y, z }) {
    if (this.options.blockGravity === GRAVITY_OFF) return;
    this.#checkLater(x, y, z);
    this.#checkLater(x, y + 1, z);
    for (const [dx, dz] of SIDES) {
      const id = this.world.getBlock(x + dx, y, z + dz);
      if (SOLID[id] && !GROUND[id]) this.#checkLater(x + dx, y, z + dz);
    }
  }

  /** Põe um bloco na fila, se ele já não estiver nela. */
  #checkLater(x, y, z) {
    if (y < 1 || y >= WORLD_HEIGHT) return;
    const name = `${x},${y},${z}`;
    if (!this.waiting.has(name)) this.waiting.set(name, { x, y, z, delay: CHECK_DELAY });
  }

  /** Diz se há apoio até três blocos para o lado, seguindo os blocos da mesma altura. */
  #isHeldSideways(x, y, z) {
    let edge = [[x, z]];
    const seen = new Set([`${x},${z}`]);
    for (let distance = 0; distance <= MAX_SPAN; distance++) {
      const next = [];
      for (const [blockX, blockZ] of edge) {
        if (this.world.isSolid(blockX, y - 1, blockZ)) return true;
        for (const [dx, dz] of SIDES) {
          const side = [blockX + dx, blockZ + dz];
          const name = side.join();
          if (seen.has(name) || !this.world.isSolid(side[0], y, side[1])) continue;
          seen.add(name);
          next.push(side);
        }
      }
      edge = next;
    }
    return false;
  }

  /** Diz se um bloco está solto. Folha que nasceu com a árvore fica presa na copa. */
  #isLoose(x, y, z) {
    const { world } = this;
    const id = world.getBlock(x, y, z);
    if (!SOLID[id] || id === BEDROCK) return false;
    if (id === LEAF && world.isUntouched(x, y, z)) return false;
    if (world.isSolid(x, y - 1, z)) return false;
    return this.options.blockGravity !== GRAVITY_SPANS || !this.#isHeldSideways(x, y, z);
  }

  /** Avança o tempo: solta copas, solta blocos e move o que está caindo. */
  step(dt) {
    this.#checkTrunks(dt);
    this.#startFalls(dt);
    this.#moveColumns(dt);
  }

  /** Termina de uma vez tudo o que está caindo, sem barulho; é usado antes de salvar. */
  settle() {
    if (this.isIdle) return;
    this.#settling = true;
    for (let n = 0; n < MAX_SETTLE_STEPS && !this.isIdle; n++) this.step(SETTLE_STEP);
    this.#settling = false;
  }

  /** Confere as árvores que perderam tronco e solta as copas que ficaram sem nada. */
  #checkTrunks(dt) {
    for (let n = this.lostTrunks.length; n > 0; n--) {
      const trunk = this.lostTrunks.shift();
      trunk.delay -= dt;
      if (trunk.delay > 0) this.lostTrunks.push(trunk);
      else if (this.options.blockGravity !== GRAVITY_OFF) this.#dropCrown(trunk.x, trunk.z);
    }
  }

  /** Diz se sobrou algum pedaço do tronco, de pé ou caindo. */
  #hasTrunk(x, z, tree) {
    for (let y = 1; y <= tree.h + tree.th; y++) {
      if (this.world.getBlock(x, y, z) === LOG) return true;
    }
    return this.columns.some(
      (column) => column.x === x && column.z === z && column.ids.includes(LOG),
    );
  }

  /** Árvores vizinhas que ainda têm tronco: seguram as folhas que dividem com esta. */
  #standingNeighbors(x, z) {
    const neighbors = [];
    for (let dx = -NEIGHBOR_TREES; dx <= NEIGHBOR_TREES; dx++) {
      for (let dz = -NEIGHBOR_TREES; dz <= NEIGHBOR_TREES; dz++) {
        if (!dx && !dz) continue;
        const tree = this.world.terrain.treeAt(x + dx, z + dz);
        if (tree && this.#hasTrunk(x + dx, z + dz, tree)) neighbors.push({ dx, dz, tree });
      }
    }
    return neighbors;
  }

  /** Solta as folhas de uma árvore que ficou sem tronco. */
  #dropCrown(treeX, treeZ) {
    const { world } = this;
    const tree = world.terrain.treeAt(treeX, treeZ);
    if (!tree || this.#hasTrunk(treeX, treeZ, tree)) return;
    const neighbors = this.#standingNeighbors(treeX, treeZ);
    for (let dy = -CROWN_REACH; dy <= CROWN_REACH; dy++) {
      for (let dz = -CROWN_REACH; dz <= CROWN_REACH; dz++) {
        for (let dx = -CROWN_REACH; dx <= CROWN_REACH; dx++) {
          const [x, y, z] = [treeX + dx, tree.cy + dy, treeZ + dz];
          if (y >= WORLD_HEIGHT || !isInsideCrown(tree, dx, dy, dz)) continue;
          if (world.getBlock(x, y, z) !== LEAF || !world.isUntouched(x, y, z)) continue;
          const isShared = neighbors.some((other) =>
            isInsideCrown(other.tree, dx - other.dx, y - other.tree.cy, dz - other.dz),
          );
          if (!isShared) this.#loosenLeaf(x, y, z);
        }
      }
    }
  }

  /** Faz uma folha da copa valer como folha solta, que cai daqui a pouco. */
  #loosenLeaf(x, y, z) {
    this.world.rememberBlock(x, y, z, LEAF);
    const delay = this.#settling ? 0 : 0.05 + this.world.noise.at2(x, z, 77) * 0.9;
    this.waiting.set(`${x},${y},${z}`, { x, y, z, delay });
  }

  /** Confere os blocos cuja hora chegou e começa a queda dos que estão soltos. */
  #startFalls(dt) {
    if (!this.waiting.size) return;
    const due = [];
    for (const [name, block] of this.waiting) {
      block.delay -= dt;
      if (block.delay > 0) continue;
      due.push(block);
      this.waiting.delete(name);
    }
    due.sort((a, b) => a.y - b.y);
    for (const { x, y, z } of due) {
      if (this.options.blockGravity === GRAVITY_OFF || !this.#isLoose(x, y, z)) continue;
      const ids = [];
      let height = y;
      do {
        ids.push(this.world.getBlock(x, height, z));
        this.world.setBlock(x, height, z, 0);
        height++;
      } while (height < WORLD_HEIGHT && this.#isLoose(x, height, z));
      this.columns.push(new FallingColumn(x, y, z, ids));
    }
  }

  /** Move as colunas; as que encontram chão pousam. */
  #moveColumns(dt) {
    const { world, columns } = this;
    for (let i = columns.length - 1; i >= 0; i--) {
      const column = columns[i];
      const inWater = world.getBlock(column.x, Math.floor(column.y), column.z) === WATER;
      column.speed = Math.min(
        column.speed + (inWater ? WATER_GRAVITY : GRAVITY) * dt,
        inWater ? WATER_FALL_SPEED : FALL_SPEED,
      );
      const nextY = column.y - column.speed * dt;
      const block = Math.floor(nextY);
      if (world.isSolid(column.x, block, column.z)) {
        columns.splice(i, 1);
        this.#land(column, block + 1);
        continue;
      }
      column.y = nextY;
      if (!this.#settling) this.events.emit('column:moved', { column });
    }
  }

  /** Devolve os blocos ao mundo; os que não couberem na altura do mundo se perdem. */
  #land(column, bottom) {
    const { world } = this;
    let top = bottom;
    for (const id of column.ids) {
      while (top < WORLD_HEIGHT && world.isSolid(column.x, top, column.z)) top++;
      if (top < WORLD_HEIGHT) world.setBlock(column.x, top++, column.z, id);
    }
    this.events.emit('column:landed', { column, bottom, top, settling: this.#settling });
  }
}
