/** Shader do contorno do bloco mirado: linhas de uma cor só. */
import { HEADER } from './common.js';

export const LINE_VERTEX = `${HEADER}
  layout(location = 0) in vec3 a0;
  uniform mat4 uVP;
  void main() {
    gl_Position = uVP*vec4(a0, 1.);
  }`;

export const LINE_FRAGMENT = `${HEADER}
  out vec4 o;
  uniform vec4 uCol;
  void main() {
    o = uCol;
  }`;
