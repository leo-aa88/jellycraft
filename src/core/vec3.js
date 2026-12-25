/** Contas com pontos e direções no espaço, guardados como listas `[x, y, z]`. */

/** Diz o quanto duas direções apontam para o mesmo lado. */
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Direção que faz ângulo reto com as outras duas. */
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Mantém a direção e deixa o tamanho igual a 1. */
export const normalize = (a) => {
  const length = Math.hypot(...a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** Caminho que vai de `b` até `a`. */
export const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Diz se um ponto está a menos de uma distância de alguém, que tem posição em `x`, `y` e `z`. */
export const isNear = (point, someone, distance) =>
  Math.hypot(point[0] - someone.x, point[1] - someone.y, point[2] - someone.z) < distance;
