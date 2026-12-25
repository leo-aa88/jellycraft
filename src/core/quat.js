/** Contas de rotação. Uma rotação é guardada em quatro números (um "quatérnio"). */

/** Junta duas rotações em uma só. */
export function multiplyRotations(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

/** Corrige os pequenos erros que se acumulam em uma rotação. */
export function normalizeRotation(q) {
  const length = Math.hypot(...q) || 1;
  return q.map((value) => value / length);
}

/** Gira um ponto. */
export function rotate(q, x, y, z) {
  const tx = 2 * (q[1] * z - q[2] * y);
  const ty = 2 * (q[2] * x - q[0] * z);
  const tz = 2 * (q[0] * y - q[1] * x);
  return [
    x + q[3] * tx + q[1] * tz - q[2] * ty,
    y + q[3] * ty + q[2] * tx - q[0] * tz,
    z + q[3] * tz + q[0] * ty - q[1] * tx,
  ];
}

/** Rotação de quem está em pé e virado para `heading`. */
export const uprightRotation = (heading) => {
  const half = heading / 2;
  return [0, Math.sin(half), 0, Math.cos(half)];
};
