/** Desenha o céu atrás de tudo. */
import { createProgram } from './program.js';
import { SKY_FRAGMENT, SKY_VERTEX } from './shaders/sky.js';

/** Um triângulo que cobre a tela inteira; as cores são calculadas no shader. */
export class Sky {
  /** Prepara o shader. */
  constructor(gl) {
    this.gl = gl;
    this.program = createProgram(gl, SKY_VERTEX, SKY_FRAGMENT);
    // o triângulo não tem dados próprios, mas a placa de vídeo exige uma lista, mesmo vazia
    this.vertexArray = gl.createVertexArray();
  }

  /** Pinta o fundo; tudo o que vier depois fica na frente. */
  draw(sky, camera, aspect, { clock, dayCycle }) {
    const { gl } = this;
    const { program, uniforms } = this.program;
    const { halfHeight } = camera;
    gl.depthMask(false);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(program);
    gl.uniform3fv(
      uniforms.uR,
      camera.right.map((value) => value * halfHeight * aspect),
    );
    gl.uniform3fv(
      uniforms.uU,
      camera.up.map((value) => value * halfHeight),
    );
    gl.uniform3fv(uniforms.uF, camera.forward);
    gl.uniform3fv(uniforms.uTop, sky.topColor);
    gl.uniform3fv(uniforms.uHor, sky.horizonColor);
    gl.uniform3fv(uniforms.uSun, sky.sunDirection);
    gl.uniform1f(uniforms.uT, clock.time);
    gl.uniform1f(uniforms.uNight, 1 - dayCycle.daylight);
    gl.uniform2f(uniforms.uCamXZ, camera.position[0], camera.position[2]);
    gl.bindVertexArray(this.vertexArray);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
  }
}
