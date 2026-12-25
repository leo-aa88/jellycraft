/** Shader das criaturas, do jogador e dos blocos soltos: peças esticadas dentro de caixas moles. */
import { HEADER, LIGHTING } from './common.js';

export const ENTITY_VERTEX = `${HEADER}
  layout(location = 0) in vec3 a0;
  layout(location = 1) in vec3 a1;
  uniform mat4 uVP;
  uniform vec3 uC[8];   // os 8 cantos da caixa mole
  uniform vec3 uA, uB;  // começo e tamanho da peça dentro da caixa
  out vec3 vW, vN, vP;
  void main() {
    vec3 p = uA+a0*uB;
    vP = p;
    vec3 u = p, w = 1.-p;
    // estica a peça entre os 8 cantos
    vec3 x00 = mix(uC[0], uC[1], u.x), x10 = mix(uC[2], uC[3], u.x), x01 = mix(uC[4], uC[5], u.x), x11 = mix(uC[6], uC[7], u.x);
    vec3 y0 = mix(x00, x10, u.y), y1 = mix(x01, x11, u.y);
    vW = mix(y0, y1, u.z);
    // descobre para onde a superfície aponta depois de esticada
    vec3 dz = y1-y0, dy = mix(x10-x00, x11-x01, u.z);
    vec3 dx = mix(mix(uC[1]-uC[0], uC[3]-uC[2], u.y), mix(uC[5]-uC[4], uC[7]-uC[6], u.y), u.z);
    vec3 n = a1/uB;
    vN = n.x*cross(dy, dz)+n.y*cross(dz, dx)+n.z*cross(dx, dy);
    gl_Position = uVP*vec4(vW, 1.);
  }`;

export const ENTITY_FRAGMENT = `${HEADER}${LIGHTING}
  in vec3 vW, vN, vP;
  uniform vec3 uCol;  // cor
  uniform vec4 uMat;  // luz do céu, luz de blocos, brilho próprio, bolhas
  out vec4 o;
  void main() {
    vec3 N = normalize(vN), Vw = normalize(uCam-vW);
    if (dot(N, Vw)<0.) N = -N;
    vec3 col = uCol;
    if (uMat.w>0. && uPx>.5) {
      col *= .84+.3*floor(h13(floor(vP*9.+.37)+3.)*4.)/3.;
    } else if (uMat.w>0.) {
      vec3 q = vP*3.2-Vw*.3, ci = floor(q), f = fract(q)-.5;
      float r = .12+.2*h13(ci+4.), l = length(f);
      col *= 1.+uMat.w*(h13(ci+9.)>.5 ? 1. : 0.)*.4*smoothstep(r, r*.5, l);
      col *= .85+.4*pow(1.-max(dot(N, Vw), 0.), 2.);
    }
    o = vec4(outc(jelly(col, N, vW, 1., uMat.x, uMat.y, uMat.z)), 1.);
  }`;
