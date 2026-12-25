/**
 * Desenha as peças de que são feitos o jogador, as criaturas e os blocos soltos.
 *
 * Toda peça vive dentro de uma caixa mole, dada por 8 cantos (24 números). Quando a caixa estica, a
 * peça estica junto.
 */
import { createProgram } from './program.js';
import { createRoundShape } from './round-shape.js';
import { DEPTH_ONLY_FRAGMENT } from './shaders/common.js';
import { ENTITY_FRAGMENT, ENTITY_VERTEX } from './shaders/entity.js';

const DIVISIONS = 8;
/** Começo e tamanho de uma peça que ocupa a caixa inteira. */
const CORNER = [0, 0, 0];
const WHOLE = [1, 1, 1];

/** De que é feita a superfície: luz que recebe, brilho próprio e quanto aparecem as bolhas. */
export const material = (light, glow = 0, bubbles = 0) => [light[0], light[1], glow, bubbles];

/** Envia uma forma para a placa de vídeo. */
function sendShape(gl, { points, order }) {
  const vertexArray = gl.createVertexArray();
  gl.bindVertexArray(vertexArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  const stride = 6 * Float32Array.BYTES_PER_ELEMENT;
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, stride, (i * stride) / 2);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vertexArray, count: order.length };
}

/**
 * Pinta peças em três formas. Todas recebem os cantos da caixa, a cor e o material; `start` e `size`
 * dizem que parte da caixa a peça ocupa, de 0 a 1 em cada direção.
 */
export class ModelPainter {
  #current = null;

  /** Prepara os shaders e as formas. */
  constructor(gl) {
    this.gl = gl;
    this.colorProgram = createProgram(gl, ENTITY_VERTEX, ENTITY_FRAGMENT);
    this.shadowProgram = createProgram(gl, ENTITY_VERTEX, DEPTH_ONLY_FRAGMENT);
    this.shapes = {
      box: sendShape(gl, createRoundShape(0.32, DIVISIONS)),
      ball: sendShape(gl, createRoundShape(0.98, DIVISIONS)),
      pill: sendShape(gl, createRoundShape(0.62, DIVISIONS)),
    };
  }

  /** As próximas peças só fazem sombra. */
  startShadows(worldToLight) {
    this.#start(this.shadowProgram, worldToLight);
  }

  /** As próximas peças aparecem na tela. */
  startColors(worldToScreen) {
    this.#start(this.colorProgram, worldToScreen);
  }

  /** Troca de shader. */
  #start(program, matrix) {
    this.#current = program;
    this.gl.useProgram(program.program);
    this.gl.uniformMatrix4fv(program.uniforms.uVP, false, matrix);
  }

  /** Cubo de quinas redondas. */
  box(corners, color, surface, start, size) {
    this.#draw(this.shapes.box, corners, color, surface, start, size);
  }

  /** Bola. */
  ball(corners, color, surface, start, size) {
    this.#draw(this.shapes.ball, corners, color, surface, start, size);
  }

  /** Forma entre o cubo e a bola. */
  pill(corners, color, surface, start, size) {
    this.#draw(this.shapes.pill, corners, color, surface, start, size);
  }

  /** Desenha uma forma. */
  #draw(shape, corners, color, surface, start = CORNER, size = WHOLE) {
    const { gl } = this;
    const { uniforms } = this.#current;
    gl.uniform3fv(uniforms.uC, corners);
    gl.uniform3fv(uniforms.uA, start);
    gl.uniform3fv(uniforms.uB, size);
    if (this.#current === this.colorProgram) {
      gl.uniform3fv(uniforms.uCol, color);
      gl.uniform4fv(uniforms.uMat, surface);
    }
    gl.bindVertexArray(shape.vertexArray);
    gl.drawElements(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0);
  }
}
