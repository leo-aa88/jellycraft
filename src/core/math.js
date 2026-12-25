/** Contas pequenas usadas no jogo inteiro. */

/** Mantém um valor entre um mínimo e um máximo. */
export const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);

/** Ponto entre dois valores: 0 dá o primeiro, 1 dá o segundo. */
export const lerp = (from, to, amount) => from + (to - from) * amount;

/** Número ao acaso: de 0 até `a`, ou de `a` até `b`. */
export const random = (a = 1, b) =>
  b === undefined ? Math.random() * a : a + Math.random() * (b - a);

/** Vai de 0 a 1 enquanto `value` anda de `start` a `end`, começando e terminando devagar. */
export const smoothstep = (start, end, value) => {
  const x = clamp((value - start) / (end - start), 0, 1);
  return x * x * (3 - 2 * x);
};

/** Resto da divisão que nunca é negativo. */
export const positiveModulo = (value, size) => ((value % size) + size) % size;
