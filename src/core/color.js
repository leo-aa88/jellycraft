/** Contas com cores. Dentro do jogo, uma cor é uma lista de três números de luz. */
import { lerp } from './math.js';

/** Transforma uma cor como "#d3bd98" em quantidade de luz, que é o que as contas de luz usam. */
export const hexToLinear = (hex) =>
  [1, 3, 5].map((i) => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2));

/** Mistura duas cores: 0 dá a primeira, 1 dá a segunda. */
export const mixColor = (from, to, amount) => from.map((value, i) => lerp(value, to[i], amount));
