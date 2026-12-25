/** Sorteios que se repetem, para os testes nunca passarem ou falharem por acaso. */

/** Cria um sorteador que sempre dá a mesma sequência para a mesma semente. */
export function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Faz o `Math.random` do teste seguir uma semente; devolve como desfazer. */
export function useSeed(seed) {
  const before = Math.random;
  Math.random = createRandom(seed);
  return () => {
    Math.random = before;
  };
}
