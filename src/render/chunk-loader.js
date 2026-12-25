/** Mantém prontos os pedaços do mundo em volta do jogador, do mais perto para o mais longe. */
import { CHUNK_SIZE } from '../world/coords.js';

/** Pedaços que ficam mais longe que a visão, por esta folga, são esquecidos. */
const KEEP_MARGIN = 3;

/** Todos os pedaços dentro de um círculo, como distância até o centro, começando pelo mais perto. */
export function circleAround(radius) {
  const places = [];
  for (let z = -radius; z <= radius; z++) {
    for (let x = -radius; x <= radius; x++) {
      if (x * x + z * z <= (radius + 0.5) * (radius + 0.5)) places.push([x, z]);
    }
  }
  return places.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
}

/** Decide, a cada quadro, que pedaços criar, refazer ou esquecer. */
export class ChunkLoader {
  #circle = [];
  #radius = 0;

  /** `chunkRenderer` é quem monta e apaga os desenhos. */
  constructor(world, options, chunkRenderer) {
    this.world = world;
    this.options = options;
    this.chunkRenderer = chunkRenderer;
  }

  /** Trabalha por no máximo `budget` milésimos de segundo; o resto fica para o próximo quadro. */
  update({ x, z }, budget) {
    const { world, chunkRenderer } = this;
    const centerX = Math.floor(Math.floor(x) / CHUNK_SIZE);
    const centerZ = Math.floor(Math.floor(z) / CHUNK_SIZE);
    const start = performance.now();
    // o que o jogador acabou de mudar aparece já, sem esperar a vez
    for (const chunk of world.chunks.values()) {
      if (chunk.meshNow && chunk.light) chunkRenderer.rebuild(chunk);
    }
    for (const [offsetX, offsetZ] of this.#placesInView()) {
      const known = world.findChunk(centerX + offsetX, centerZ + offsetZ);
      if (known && !known.needsMesh) continue;
      if (performance.now() - start >= budget) break;
      chunkRenderer.rebuild(world.chunkAt(centerX + offsetX, centerZ + offsetZ));
    }
    this.#forgetFarChunks(centerX, centerZ);
  }

  /** Lista de lugares a mostrar, refeita só quando a distância de visão muda. */
  #placesInView() {
    const { viewDistance } = this.options;
    if (this.#radius !== viewDistance) {
      this.#radius = viewDistance;
      this.#circle = circleAround(viewDistance);
    }
    return this.#circle;
  }

  /** Libera a memória dos pedaços que ficaram para trás. */
  #forgetFarChunks(centerX, centerZ) {
    const limit = this.options.viewDistance + KEEP_MARGIN;
    for (const chunk of this.world.chunks.values()) {
      const distance = Math.max(Math.abs(chunk.cx - centerX), Math.abs(chunk.cz - centerZ));
      if (distance <= limit) continue;
      this.chunkRenderer.discard(chunk);
      this.world.unloadChunk(chunk);
    }
  }
}
