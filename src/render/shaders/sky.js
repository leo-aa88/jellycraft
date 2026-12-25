/** Shader do céu: um único triângulo que cobre a tela, com sol, lua, estrelas e nuvens. */
import { HEADER } from './common.js';

export const SKY_VERTEX = `${HEADER}
  out vec2 p;
  void main() {
    p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
    gl_Position = vec4(p, 1., 1.);
  }`;

export const SKY_FRAGMENT = `${HEADER}
  in vec2 p;
  out vec4 o;
  uniform vec3 uR, uU, uF;    // direita, cima e frente da câmera
  uniform vec3 uTop, uHor;    // cor do alto do céu e do horizonte
  uniform vec3 uSun;          // direção do sol
  uniform float uT, uNight;   // tempo de jogo e quanto é noite (0 a 1)
  uniform vec2 uCamXZ;        // posição da câmera, para as nuvens passarem

  // sorteio que depende só da posição
  float h(vec2 p) {
    vec3 q = fract(vec3(p.xyx)*.1031);
    q += dot(q, q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }

  // sorteio suavizado, que forma manchas em vez de pontos
  float n(vec2 x) {
    vec2 i = floor(x), f = fract(x);
    f = f*f*(3.-2.*f);
    return mix(mix(h(i), h(i+vec2(1, 0)), f.x), mix(h(i+vec2(0, 1)), h(i+vec2(1, 1)), f.x), f.y);
  }

  void main() {
    vec3 d = normalize(uF+p.x*uR+p.y*uU);
    float y = d.y;
    vec3 c = mix(uHor, uTop, pow(clamp(y, 0., 1.), .55));
    // sol com a borda tremendo
    float s = dot(d, uSun);
    float w = .0016*sin(uT*3.+atan(d.y-uSun.y, d.x-uSun.x+d.z-uSun.z)*3.);
    c += vec3(1., .6, .25)*pow(max(s, 0.), 12.)*.28*(1.-uNight);
    c = mix(c, vec3(2.2, 1.7, .8), smoothstep(.9945, .9957, s+w));
    // lua, do lado oposto do sol
    float m = dot(d, -uSun);
    c = mix(c, vec3(.75, 1.1, 1.05), smoothstep(.9965, .9972, m+w));
    // estrelas
    if (uNight>.01 && y>0.) {
      vec2 q = d.xz/(y+.35)*70.;
      vec2 i = floor(q);
      float k = h(i);
      if (k>.965) c += uNight*smoothstep(.35, .0, length(fract(q)-.5))*(.5+.5*sin(uT*2.+k*900.))*vec3(1., .95, .8);
    }
    // nuvens
    if (y>.03) {
      vec2 q = (d.xz/y*3.+uCamXZ*.012)*.55+uT*.015;
      float f = n(q)*.62+n(q*2.1+4.)*.28+n(q*4.3)*.1;
      float a = smoothstep(.55, .62, f);
      vec3 cc = mix(uHor*1.05+.12*(1.-uNight), uTop, .12+.35*smoothstep(.6, .85, f));
      c = mix(c, cc, a*smoothstep(.03, .22, y)*.85);
    }
    c = c/(1.+c*.22)*1.1;
    o = vec4(pow(c, vec3(1./2.2)), 1.);
  }`;
