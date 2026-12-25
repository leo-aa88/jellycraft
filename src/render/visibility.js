/** Descobre que pedaços do mundo aparecem na tela, para não desenhar os outros. */
import { CHUNK_SIZE, WORLD_HEIGHT } from '../world/coords.js';

/** Folga em volta do pedaço, porque a gelatina balança para fora dele. */
const MARGIN = 1;

/** Diz se um pedaço do mundo está, mesmo que em parte, dentro dos seis lados da visão. */
export function isChunkVisible(planes, chunk) {
  const startX = chunk.cx * CHUNK_SIZE;
  const startZ = chunk.cz * CHUNK_SIZE;
  for (const plane of planes) {
    // basta testar o canto mais para dentro de cada lado
    const x = plane[0] > 0 ? startX + CHUNK_SIZE + MARGIN : startX - MARGIN;
    const y = plane[1] > 0 ? WORLD_HEIGHT : 0;
    const z = plane[2] > 0 ? startZ + CHUNK_SIZE + MARGIN : startZ - MARGIN;
    if (plane[0] * x + plane[1] * y + plane[2] * z + plane[3] < 0) return false;
  }
  return true;
}
