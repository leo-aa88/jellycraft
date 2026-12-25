/**
 * Medidas do mundo e contas para achar um bloco.
 *
 * O mundo é dividido em pedaços ("chunks") de 16 por 16 blocos e 64 de altura. A posição de um bloco
 * dentro do pedaço faz parte dos mundos salvos, então `blockIndex` não pode mudar.
 */

export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 64;
export const SEA_LEVEL = 18;

/** Os quatro vizinhos ao lado de um bloco, como `[x, z]`. */
export const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Posição de um bloco dentro do seu pedaço. */
export const blockIndex = (x, y, z) => y * 256 + (z & 15) * 16 + (x & 15);

/** Número que identifica um pedaço do mundo. */
export const chunkKey = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);

/** Nome de um pedaço no mundo salvo. */
export const savedChunkName = (cx, cz) => `${cx},${cz}`;
