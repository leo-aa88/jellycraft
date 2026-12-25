/** Guarda os pedaços do mundo na placa de vídeo e os desenha. */
import { CHUNK_SIZE } from '../world/coords.js';
import { BYTES_PER_CORNER, MAX_OPAQUE_FACES } from './chunk-mesher.js';

/** Cada face é um quadrado feito de dois triângulos: seis cantos para seguir. */
const CORNERS_PER_FACE = 6;

/** Ordem dos cantos de todas as faces; serve para qualquer pedaço do mundo. */
function faceOrder() {
  const order = new Uint32Array(MAX_OPAQUE_FACES * CORNERS_PER_FACE);
  for (let face = 0; face < MAX_OPAQUE_FACES; face++) {
    const first = face * 4;
    order.set([first, first + 1, first + 2, first, first + 2, first + 3], face * CORNERS_PER_FACE);
  }
  return order;
}

/** Envia e desenha as faces que o `ChunkMesher` monta. */
export class ChunkRenderer {
  /** `mesher` é quem monta as faces de cada pedaço. */
  constructor(gl, mesher) {
    this.gl = gl;
    this.mesher = mesher;
    this.orderBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.orderBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faceOrder(), gl.STATIC_DRAW);
  }

  /** Monta de novo um pedaço que mudou e troca o desenho antigo pelo novo. */
  rebuild(chunk) {
    const { opaque, clear } = this.mesher.build(chunk);
    this.discard(chunk);
    chunk.opaqueMesh = this.#send(opaque);
    chunk.clearMesh = this.#send(clear);
    chunk.needsMesh = false;
    chunk.meshNow = false;
  }

  /** Apaga da placa de vídeo o desenho de um pedaço. */
  discard(chunk) {
    for (const mesh of [chunk.opaqueMesh, chunk.clearMesh]) {
      if (!mesh) continue;
      this.gl.deleteBuffer(mesh.buffer);
      this.gl.deleteVertexArray(mesh.vertexArray);
    }
    chunk.opaqueMesh = null;
    chunk.clearMesh = null;
  }

  /** Copia uma lista de faces para a placa de vídeo; devolve `null` se ela estiver vazia. */
  #send(faces) {
    if (!faces.count) return null;
    const { gl } = this;
    const vertexArray = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vertexArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, faces.filled, gl.STATIC_DRAW);
    // cada canto tem três grupos de quatro números, na ordem que o shader espera
    for (let group = 0; group < 3; group++) {
      gl.enableVertexAttribArray(group);
      gl.vertexAttribIPointer(group, 4, gl.UNSIGNED_BYTE, BYTES_PER_CORNER, group * 4);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.orderBuffer);
    gl.bindVertexArray(null);
    return { vertexArray, buffer, count: faces.count };
  }

  /** Desenha as faces fechadas de um pedaço, se houver. */
  drawOpaque(program, chunk) {
    this.#draw(program, chunk, chunk.opaqueMesh);
  }

  /** Desenha a água e o vidro de um pedaço, se houver. */
  drawClear(program, chunk) {
    this.#draw(program, chunk, chunk.clearMesh);
  }

  /** Desenha uma das partes de um pedaço no lugar dele. */
  #draw({ uniforms }, chunk, mesh) {
    if (!mesh) return;
    const { gl } = this;
    gl.uniform3i(uniforms.uOrg, chunk.cx * CHUNK_SIZE, 0, chunk.cz * CHUNK_SIZE);
    gl.bindVertexArray(mesh.vertexArray);
    gl.drawElements(gl.TRIANGLES, mesh.count * CORNERS_PER_FACE, gl.UNSIGNED_INT, 0);
  }
}
