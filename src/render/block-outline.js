/** Desenha o contorno branco do bloco que o jogador está mirando. */
import { createProgram } from './program.js';
import { LINE_FRAGMENT, LINE_VERTEX } from './shaders/line.js';

/** Distância entre o contorno e o bloco, para as linhas não ficarem dentro dele. */
const GAP = 0.012;
const COLOR = [1, 1, 1, 0.85];

/** Pares de cantos do bloco ligados por uma linha. */
const EDGES = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [0, 2],
  [1, 3],
  [4, 6],
  [5, 7],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];
const NUMBERS_PER_EDGE = 6;

/** Pontas das doze linhas, acompanhando o balanço do bloco. */
export function outlinePoints([blockX, blockY, blockZ], field) {
  const corners = [];
  for (let i = 0; i < 8; i++) {
    const sides = [i & 1, (i >> 1) & 1, i >> 2];
    const corner = [blockX + sides[0], blockY + sides[1], blockZ + sides[2]];
    const offset = [0, 0, 0];
    field.addNodeOffset(...corner, offset);
    corners.push(corner.map((value, k) => value + offset[k] + (sides[k] * 2 - 1) * GAP));
  }
  return new Float32Array(EDGES.flatMap(([from, to]) => [...corners[from], ...corners[to]]));
}

/** Linhas em volta de um bloco. */
export class BlockOutline {
  /** Prepara o shader e o espaço para as linhas. */
  constructor(gl) {
    this.gl = gl;
    this.program = createProgram(gl, LINE_VERTEX, LINE_FRAGMENT);
    this.vertexArray = gl.createVertexArray();
    this.buffer = gl.createBuffer();
    gl.bindVertexArray(this.vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const bytes = EDGES.length * NUMBERS_PER_EDGE * Float32Array.BYTES_PER_ELEMENT;
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  /** Desenha o contorno do bloco que está nesta posição. */
  draw(block, field, worldToScreen) {
    const { gl } = this;
    const { program, uniforms } = this.program;
    gl.useProgram(program);
    gl.uniformMatrix4fv(uniforms.uVP, false, worldToScreen);
    gl.uniform4f(uniforms.uCol, ...COLOR);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, outlinePoints(block, field));
    gl.drawArrays(gl.LINES, 0, EDGES.length * 2);
  }
}
