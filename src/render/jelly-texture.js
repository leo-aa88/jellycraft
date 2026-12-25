/** Leva o campo de gelatina para a placa de vídeo, como uma textura de três dimensões. */
import { FIELD_SIZE } from '../physics/constants.js';
import { JELLY_UNIT } from './shader-inputs.js';

/** Textura que guarda quanto cada canto do terreno saiu do lugar. */
export class JellyTexture {
  /** Reserva o espaço da textura, ainda vazia. */
  constructor(gl) {
    this.gl = gl;
    this.texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + JELLY_UNIT);
    gl.bindTexture(gl.TEXTURE_3D, this.texture);
    const { x, y, z } = FIELD_SIZE;
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, x, z, y, 0, gl.RGBA, gl.FLOAT, null);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT);
  }

  /** Copia o campo para a textura, se ele estiver se mexendo (ou se o jogo acabou de abrir). */
  update(field, clock) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + JELLY_UNIT);
    gl.bindTexture(gl.TEXTURE_3D, this.texture);
    if (!field.isAwake && clock.time >= 1) return;
    const { x, y, z } = FIELD_SIZE;
    const { displacement } = field;
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, x, z, y, gl.RGBA, gl.FLOAT, displacement);
  }
}
