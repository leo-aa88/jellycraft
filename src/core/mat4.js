/** Tabelas de 16 números que levam pontos do mundo para a tela. */
import { dot } from './vec3.js';

/** Junta duas transformações: primeiro `b`, depois `a`. */
export function multiplyMatrices(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[r] * b[c * 4] +
        a[4 + r] * b[c * 4 + 1] +
        a[8 + r] * b[c * 4 + 2] +
        a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

/** Enxerga o mundo a partir de uma posição, com as direções direita, cima e frente. */
export function viewMatrix(position, right, up, forward) {
  // prettier-ignore
  return new Float32Array([
    right[0], up[0], -forward[0], 0,
    right[1], up[1], -forward[1], 0,
    right[2], up[2], -forward[2], 0,
    -dot(right, position), -dot(up, position), dot(forward, position), 1,
  ]);
}

/** Faz o que está longe parecer menor. `fov` é a abertura do olhar. */
export function perspectiveMatrix(fov, aspect, near, far) {
  const t = 1 / Math.tan(fov / 2);
  // prettier-ignore
  return new Float32Array([
    t / aspect, 0, 0, 0,
    0, t, 0, 0,
    0, 0, (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ]);
}

/** Os seis lados que limitam o que aparece na tela. */
export function viewPlanes(m) {
  const planes = [];
  for (let i = 0; i < 3; i++) {
    for (const side of [1, -1]) {
      planes.push([
        m[3] + side * m[i],
        m[7] + side * m[4 + i],
        m[11] + side * m[8 + i],
        m[15] + side * m[12 + i],
      ]);
    }
  }
  return planes;
}
