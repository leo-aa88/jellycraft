/** Entrega aos shaders os valores que mais de um deles usa. */

/** Lugares da placa de vídeo onde ficam as duas texturas do jogo. */
export const JELLY_UNIT = 0;
export const SHADOW_UNIT = 1;

/** Começa a usar um programa do terreno e diz como a gelatina está agora. */
export function setTerrainInputs(gl, { program, uniforms }, matrix, { field, clock, options }) {
  gl.useProgram(program);
  gl.uniformMatrix4fv(uniforms.uVP, false, matrix);
  gl.uniform1i(uniforms.uField, JELLY_UNIT);
  gl.uniform3i(uniforms.uBase, field.origin[0], field.origin[1], field.origin[2]);
  gl.uniform1f(uniforms.uT2, clock.time);
  gl.uniform1f(uniforms.uWob, options.softness);
}

/** Diz ao programa em uso como é a luz, a neblina e a sombra deste quadro. */
export function setLightInputs(gl, { uniforms }, frame, { clock, options }) {
  const { sky, fog } = frame;
  gl.uniform3fv(uniforms.uCam, frame.eye);
  gl.uniform3fv(uniforms.uL, sky.lightDirection);
  gl.uniform3fv(uniforms.uLc, sky.lightColor);
  gl.uniform3fv(uniforms.uAmb, sky.ambientColor);
  gl.uniform3fv(uniforms.uFogC, fog.color);
  gl.uniform1f(uniforms.uFog, fog.distance);
  gl.uniform1f(uniforms.uT, clock.time);
  gl.uniform1f(uniforms.uShOn, options.shadows ? 1 : 0);
  gl.uniform1f(uniforms.uPx, options.pixelated ? 1 : 0);
  gl.uniform1i(uniforms.uSh, SHADOW_UNIT);
  gl.uniformMatrix4fv(uniforms.uSM, false, frame.shadowMatrix);
}
