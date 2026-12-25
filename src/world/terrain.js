/** Decide como o mundo nasce: morros, praias, cavernas, minérios e árvores. */
import {
  AIR,
  AMBER,
  BASALT,
  BEDROCK,
  BITUMEN,
  CLAY,
  CRYSTAL,
  FROST,
  LEAF,
  LOG,
  MOSS,
  SAND,
  WATER,
} from '../content/blocks.js';
import { clamp, smoothstep } from '../core/math.js';
import { blockIndex, CHUNK_SIZE, SEA_LEVEL, WORLD_HEIGHT } from './coords.js';

/** Tipos de região. */
export const TEMPERATE = 0;
export const COLD = 1;
export const DESERT = 2;

/** Maior distância entre uma folha e o centro da copa. */
export const CROWN_REACH = 3;

/** Cria o terreno de um mundo a partir dos sorteios dele. */
export class Terrain {
  /** Recebe os sorteios do mundo. */
  constructor(noise) {
    this.noise = noise;
  }

  /** Altura do chão em uma coluna. */
  heightAt(x, z) {
    const { noise } = this;
    const continent =
      noise.smooth2(x / 90, z / 90, 1) * 0.65 + noise.smooth2(x / 38, z / 38, 2) * 0.35;
    const hill = noise.smooth2(x / 17, z / 17, 3);
    const mountain = smoothstep(0.56, 0.82, noise.smooth2(x / 70 + 40, z / 70 - 9, 4));
    return clamp(
      Math.floor(
        4 + continent * 27 + hill * 4 + mountain * (12 + noise.smooth2(x / 12, z / 12, 5) * 14),
      ),
      3,
      56,
    );
  }

  /** Tipo de região: comum, gelada ou deserto. */
  biomeAt(x, z) {
    const warmth =
      this.noise.smooth2(x / 95 + 9, z / 95, 21) * 0.8 +
      this.noise.smooth2(x / 30, z / 30, 22) * 0.2;
    return warmth < 0.36 ? COLD : warmth > 0.66 ? DESERT : TEMPERATE;
  }

  /** Quanto um lugar é oco; acima de 0,7 vira caverna. */
  #hollowness(x, y, z) {
    return this.noise.smooth3(x / 11, y / 8, z / 11, 6);
  }

  /**
   * Árvore que nasce em uma coluna, ou `null`.
   * `h` é a altura do chão, `th` a do tronco, `cy` a do centro da copa e `r` o raio dela.
   */
  treeAt(x, z) {
    const { noise } = this;
    const forest = smoothstep(0.5, 0.75, noise.smooth2(x / 40, z / 40, 12));
    if (noise.at2(x, z, 11) > 0.004 + 0.014 * forest) return null;
    const h = this.heightAt(x, z);
    if (h <= SEA_LEVEL + 1 || h > 38 || this.biomeAt(x, z) === DESERT) return null;
    if (this.#hollowness(x, h, z) > 0.7) return null;
    const th = 4 + Math.floor(noise.at2(x, z, 13) * 4);
    return { h, th, r: 1.9 + noise.at2(x, z, 14) * 0.9, cy: h + th + 1 };
  }

  /** Cria os blocos de um pedaço do mundo, como eram antes de o jogador mexer. */
  createBlocks(cx, cz) {
    const blocks = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT);
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let x = 0; x < CHUNK_SIZE; x++) {
        this.#fillColumn(blocks, cx * CHUNK_SIZE + x, cz * CHUNK_SIZE + z);
      }
    }
    // árvores de fora também contam: a copa delas pode entrar neste pedaço
    for (let z = -CROWN_REACH; z < CHUNK_SIZE + CROWN_REACH; z++) {
      for (let x = -CROWN_REACH; x < CHUNK_SIZE + CROWN_REACH; x++) {
        const tree = this.treeAt(cx * CHUNK_SIZE + x, cz * CHUNK_SIZE + z);
        if (tree) plantTree(blocks, tree, x, z);
      }
    }
    return blocks;
  }

  /** Preenche uma coluna, do fundo até a superfície do chão ou do mar. */
  #fillColumn(blocks, x, z) {
    const height = this.heightAt(x, z);
    const biome = this.biomeAt(x, z);
    const beach = height <= SEA_LEVEL + 1 || (biome === DESERT && height < 36);
    const peak = height > 40 && biome !== COLD;
    const surface = beach ? SAND : peak ? BASALT : biome === COLD || height > 36 ? FROST : MOSS;
    const subsoil = beach ? SAND : peak ? BASALT : CLAY;
    for (let y = 0; y <= Math.max(height, SEA_LEVEL); y++) {
      let id;
      if (y === 0) id = BEDROCK;
      else if (y > height) id = WATER;
      else if (y === height) id = surface;
      else if (y > height - 3) id = subsoil;
      else id = this.#rockAt(x, y, z);
      if (this.#isCave(x, y, z, height)) id = AIR;
      blocks[blockIndex(x, y, z)] = id;
    }
  }

  /** Basalto ou, com sorte, um minério; os melhores só aparecem mais fundo. */
  #rockAt(x, y, z) {
    const { noise } = this;
    const vein = noise.at3(x >> 1, y >> 1, z >> 1, 9);
    if (vein >= 0.05 || noise.at3(x, y, z, 10) <= 0.4) return BASALT;
    if (vein < 0.007 && y < 16) return AMBER;
    if (vein < 0.022 && y < 28) return CRYSTAL;
    return vein > 0.022 ? BITUMEN : BASALT;
  }

  /** Diz se um lugar é caverna. Perto da superfície só algumas regiões têm entradas. */
  #isCave(x, y, z, height) {
    if (y <= 1 || y > height) return false;
    if (height <= SEA_LEVEL + 2 && y >= height - 5) return false;
    if (this.#hollowness(x, y, z) <= 0.7) return false;
    return y < height - 1 || this.noise.smooth2(x / 24, z / 24, 8) > 0.6;
  }
}

/** Diz se um ponto está dentro da copa; `dx`, `dy` e `dz` são a distância até o centro. */
export const isInsideCrown = (tree, dx, dy, dz) =>
  dx * dx + dy * dy * 1.15 + dz * dz <= tree.r * tree.r;

/** Põe a copa e o tronco de uma árvore em um pedaço; `x` e `z` podem estar fora dele. */
function plantTree(blocks, tree, x, z) {
  const inside = (value) => value >= 0 && value < CHUNK_SIZE;
  for (let dy = -CROWN_REACH; dy <= CROWN_REACH; dy++) {
    for (let dz = -CROWN_REACH; dz <= CROWN_REACH; dz++) {
      for (let dx = -CROWN_REACH; dx <= CROWN_REACH; dx++) {
        const y = tree.cy + dy;
        if (!isInsideCrown(tree, dx, dy, dz)) continue;
        if (!inside(x + dx) || !inside(z + dz) || y >= WORLD_HEIGHT) continue;
        const index = blockIndex(x + dx, y, z + dz);
        if (!blocks[index]) blocks[index] = LEAF;
      }
    }
  }
  if (!inside(x) || !inside(z)) return;
  for (let y = 1; y <= tree.th; y++) blocks[blockIndex(x, tree.h + y, z)] = LOG;
}
