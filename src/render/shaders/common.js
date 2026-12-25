/** Trechos de shader usados por mais de um programa: cabeçalho, luz, sombra e balanço. */
import { FIELD_SIZE, WOBBLE } from '../../physics/constants.js';
import { SHADOW_MAP_SIZE } from '../settings.js';
import { toGlsl } from './glsl.js';

/** Primeira parte de todo shader. */
export const HEADER = `#version 300 es
precision highp float;precision highp int;precision highp sampler3D;precision highp sampler2DShadow;
`;

/** Luz, sombra, neblina e ajuste final de cor. */
export const LIGHTING = `
  uniform vec3 uCam;    // posição da câmera
  uniform vec3 uL;      // direção de onde vem a luz do sol ou da lua
  uniform vec3 uLc;     // cor dessa luz
  uniform vec3 uAmb;    // cor da luz que vem do céu inteiro
  uniform vec3 uFogC;   // cor da neblina
  uniform float uFog;   // distância em que a neblina esconde tudo
  uniform float uT;     // tempo de jogo
  uniform float uShOn;  // 1 com sombras ligadas
  uniform float uPx;    // 1 com o visual pixelado
  uniform sampler2DShadow uSh;  // mapa de sombras
  uniform mat4 uSM;     // leva um ponto do mundo para o mapa de sombras

  // sorteio que depende só da posição: o mesmo lugar dá sempre o mesmo número
  float h13(vec3 p) {
    p = fract(p*.1031);
    p += dot(p, p.zyx+31.32);
    return fract((p.x+p.y)*p.z);
  }

  // quanto de sol chega neste ponto: 0 na sombra, 1 no sol (média de quatro leituras vizinhas)
  float shadow(vec3 w, vec3 n) {
    if (uShOn<.5) return 1.;
    vec3 c = (uSM*vec4(w+n*.09, 1.)).xyz*.5+.5;
    vec2 e = abs(c.xy-.5);
    float f = smoothstep(.42, .5, max(e.x, e.y));
    if (f >= 1. || c.z>1.) return 1.;
    float s = 0., o = .8/${toGlsl(SHADOW_MAP_SIZE)};
    s += texture(uSh, vec3(c.xy+vec2(-o, -o), c.z));
    s += texture(uSh, vec3(c.xy+vec2(o, -o), c.z));
    s += texture(uSh, vec3(c.xy+vec2(-o, o), c.z));
    s += texture(uSh, vec3(c.xy+vec2(o, o), c.z));
    return mix(s*.25, 1., f);
  }

  // pinta a superfície como gelatina: luz macia, brilho nas bordas e luz atravessando por trás
  // ao: cantos escuros; sky: luz do céu; blk: luz de blocos; emi: brilho próprio
  vec3 jelly(vec3 col, vec3 N, vec3 P, float ao, float sky, float blk, float emi) {
    vec3 Vw = uCam-P;
    float dist = length(Vw);
    Vw /= dist;
    float nl = dot(N, uL), nv = max(dot(N, Vw), 0.);
    float sun = shadow(P, N)*smoothstep(.45, 1., sky);
    float wrap = clamp((nl+.4)/1.4, 0., 1.);
    vec3 lit = uLc*wrap*sun+uAmb*(.72+.28*N.y)*sky*ao+vec3(1., .72, .4)*blk*1.25+vec3(.035, .03, .05)*ao;
    float back = pow(clamp(dot(-Vw, uL)*.5+.5, 0., 1.), 4.);
    vec3 c = col*lit+col*uLc*back*.55*mix(.35, 1., sun)*sky;
    vec3 H = normalize(uL+Vw);
    float nh = max(dot(N, H), 0.);
    c += uLc*sun*(pow(nh, 110.)*1.1+pow(nh, 16.)*.09)*(uPx>.5 ? .3 : 1.);
    float fr = pow(1.-nv, 3.);
    c += (uAmb*.5+col*.3)*fr*sky*.7;
    c += col*emi;
    return mix(c, uFogC, smoothstep(uFog*.55, uFog, dist));
  }

  // ajusta a cor final para a tela, sem estourar os claros
  vec3 outc(vec3 c) {
    c = c/(1.+c*.22)*1.1;
    return pow(max(c, 0.), vec3(1./2.2));
  }
`;

/** Uma onda do balanço de repouso, igual à conta feita em `idleWobble`. */
const wave = ({ speed, first, second }, [a, b]) =>
  `sin(uT2*${toGlsl(speed)}+p.${a}*${toGlsl(first)}+p.${b}*${toGlsl(second)})`;

/** Move cada canto do terreno de acordo com o campo de gelatina. */
export const JELLY_DISPLACEMENT = `
  uniform sampler3D uField;     // quanto cada canto saiu do lugar
  uniform ivec3 uBase;          // canto do mundo onde o campo começa
  uniform float uT2, uWob;      // tempo de jogo e moleza escolhida no menu
  const ivec3 NF = ivec3(${FIELD_SIZE.x}, ${FIELD_SIZE.y}, ${FIELD_SIZE.z});

  // deslocamento de um canto: balanço de repouso mais o que o campo de gelatina guardou
  vec3 disp(ivec3 n) {
    vec3 p = vec3(n);
    vec3 d = ${toGlsl(WOBBLE.strength)}*uWob*vec3(${wave(WOBBLE.x, 'yz')}, ${wave(WOBBLE.y, 'xz')}, ${wave(WOBBLE.z, 'yx')});
    ivec3 r = n-uBase;
    if (all(greaterThanEqual(r, ivec3(0))) && all(lessThan(r, NF))) d += texelFetch(uField, (((n%NF)+NF)%NF).xzy, 0).xyz;
    return d;
  }
`;

/** Usado quando só a profundidade interessa, no desenho das sombras. */
export const DEPTH_ONLY_FRAGMENT = `${HEADER}void main(){}`;
