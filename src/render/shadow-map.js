/** Mapa de sombras: uma foto da distância até cada coisa, tirada do ponto de vista do sol. */
import { cross, dot, normalize } from '../core/vec3.js';
import { SHADOW_MAP_SIZE } from './settings.js';
import { SHADOW_UNIT } from './shader-inputs.js';

/** Metade da largura da área com sombras em volta do jogador, em blocos. */
const RADIUS = 38;
/** Até que distância, para a frente e para trás, a foto alcança. */
const DEPTH = 75;

/**
 * Transformação que põe o mundo no ponto de vista da luz, com `center` no meio.
 * Só anda de ponto em ponto do mapa, para as bordas das sombras não tremerem.
 */
export function shadowMatrix(lightDirection, center) {
  const forward = lightDirection.map((value) => -value);
  const right = normalize(cross(forward, [0, 1, 0.01]));
  const up = cross(right, forward);
  const texel = (2 * RADIUS) / SHADOW_MAP_SIZE;
  const across = Math.round(dot(center, right) / texel) * texel;
  const along = Math.round(dot(center, up) / texel) * texel;
  const away = dot(center, forward);
  // prettier-ignore
  return new Float32Array([
    right[0] / RADIUS, up[0] / RADIUS, forward[0] / DEPTH, 0,
    right[1] / RADIUS, up[1] / RADIUS, forward[1] / DEPTH, 0,
    right[2] / RADIUS, up[2] / RADIUS, forward[2] / DEPTH, 0,
    -across / RADIUS, -along / RADIUS, -away / DEPTH, 1,
  ]);
}

/** Guarda a foto e sabe quando desenhar nela. */
export class ShadowMap {
  /** Reserva a textura e a prepara para receber só distâncias, sem cores. */
  constructor(gl) {
    this.gl = gl;
    this.texture = gl.createTexture();
    this.bind();
    const size = SHADOW_MAP_SIZE;
    const format = gl.DEPTH_COMPONENT;
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      size,
      size,
      0,
      format,
      gl.UNSIGNED_INT,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);

    this.framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.texture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Deixa a foto pronta para os shaders lerem. */
  bind() {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + SHADOW_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
  }

  /** Tira uma foto nova; `drawAll` desenha tudo o que faz sombra. */
  capture(drawAll) {
    const { gl } = this;
    // a textura não pode ser lida enquanto recebe o desenho
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.viewport(0, 0, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    // afasta um pouco as distâncias, para uma superfície não fazer sombra nela mesma
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    gl.disable(gl.CULL_FACE);
    drawAll();
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
  }
}
