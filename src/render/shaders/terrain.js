/** Shader do terreno: move os blocos como gelatina e desenha a aparência de cada tipo de bloco. */
import { BLOCK_ID } from '../../content/blocks.js';
import { ITEM_COLORS } from '../../content/items.js';
import { LEAF_TINT, MOSS_TINT } from '../block-tints.js';
import { HEADER, JELLY_DISPLACEMENT, LIGHTING } from './common.js';
import { toGlsl, toGlslVec3 } from './glsl.js';

/** Nomes dos blocos dentro do shader, com os mesmos números usados no jogo. */
const BLOCK_IDS = Object.entries(BLOCK_ID)
  .map(([name, id]) => `const uint ${name}=${id}u;`)
  .join('');

export const TERRAIN_VERTEX = `${HEADER}${JELLY_DISPLACEMENT}
  layout(location = 0) in uvec4 a0;  // x, y, z e face (3 bits) com o canto (o resto)
  layout(location = 1) in uvec4 a1;  // bloco, canto escuro, luz do céu, luz de blocos
  layout(location = 2) in uvec4 a2;  // bordas livres e se é a superfície da água
  uniform mat4 uVP;
  uniform ivec3 uOrg;
  out vec3 vW, vR;
  out vec2 vUv;
  out vec3 vLt;
  flat out uint vF, vB, vE;
  void main() {
    ivec3 n = uOrg+ivec3(a0.xyz);
    vec3 p = vec3(n);
    vR = p;
    vF = a0.w&7u;
    uint c = a0.w>>3;
    vUv = vec2((c == 1u || c == 2u) ? 1. : 0., c >= 2u ? 1. : 0.);
    p += disp(n);
    // a superfície da água fica um pouco mais baixa e faz ondas
    if (a2.y>0u) p.y += -.13+.045*sin(uT2*1.9+vR.x*1.1)+.045*sin(uT2*1.5+vR.z*1.3);
    vB = a1.x;
    vE = a2.x;
    vLt = vec3(float(a1.y)/3., float(a1.z)/224., float(a1.w)/224.);
    vW = p;
    gl_Position = uVP*vec4(p, 1.);
  }`;

export const TERRAIN_FRAGMENT = `${HEADER}${LIGHTING}
  in vec3 vW, vR;
  in vec2 vUv;
  in vec3 vLt;
  flat in uint vF, vB, vE;
  out vec4 o;
  ${BLOCK_IDS}
  const vec3 C[${ITEM_COLORS.length}] = vec3[](${ITEM_COLORS.map(toGlslVec3).join(', ')});  // cor de cada bloco

  void main() {
    // de que lado do bloco estamos: ax é o eixo da face e sg o sentido
    int ax = int(vF>>1u);
    float sg = (vF&1u) == 0u ? 1. : -1.;
    vec3 Tn = vec3(0), Bn = vec3(0);
    Tn[(ax+1)%3] = 1.;
    Bn[(ax+2)%3] = 1.;
    vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
    vec3 Vw = normalize(uCam-vW);
    if (dot(N, Vw)<0.) N = -N;
    // de longe os detalhes somem aos poucos, para a imagem não cintilar
    float dist = length(uCam-vW), near = 1.-smoothstep(28., 60., dist);
    bool px = uPx>.5;
    const float G = 12.;
    // no visual pixelado, tudo é arredondado para uma grade de 12 pontos por bloco
    vec3 R = vR;
    R[ax] -= sg*.46;
    vec3 tx = floor(R*G);
    vec2 U = vUv;
    if (px) {
      R = (tx+.5)/G;
      U = (floor(clamp(vUv, 0., .9999)*G)+.5)/G;
    }
    vec2 p = vUv*2.-1., pp = U*2.-1.;
    // arredonda só as bordas que não têm bloco vizinho
    vec2 e = vec2(p.x<0. ? float(vE&1u) : float((vE>>1u)&1u), p.y<0. ? float((vE>>2u)&1u) : float((vE>>3u)&1u));
    vec2 bv = smoothstep(.62, 1., abs(p))*sign(p)*mix(vec2(.2), vec2(1.), e)*near*(px ? .4 : 1.);
    bool wat = vB == WATER;
    if (wat) bv *= 0.;
    N = normalize(N+Tn*bv.x+Bn*bv.y);
    vec3 cell = floor(vR-vec3(ax == 0, ax == 1, ax == 2)*sg*.5);
    vec3 col = C[vB];
    float emi = 0., al = 1.;
    // up sobe pela face; along anda de lado
    float up = ax == 0 ? U.x : U.y;
    float along = ax == 0 ? R.z : R.x;
    // musgo e geada: cobertura em cima, argila escorrendo dos lados
    if (vB == MOSS || vB == FROST) {
      vec3 g = C[CLAY];
      if (ax == 1) {
        if (sg<0.) col = g;
      } else {
        float d = .62+.1*sin(along*6.283)+.09*sin(along*12.566+cell.x*2.+cell.z);
        col = mix(g, col, (px ? step(d, up) : smoothstep(d-.03, d+.03, up)));
      }
      float nn = sin(R.x*${toGlsl(MOSS_TINT.scaleX)})*sin(R.z*${toGlsl(MOSS_TINT.scaleZ)}+${toGlsl(MOSS_TINT.shift)});
      if (vB == MOSS && (ax == 1 || up>.5)) col = mix(col, col*${toGlslVec3(MOSS_TINT.color)}, ${toGlsl(MOSS_TINT.base)}+${toGlsl(MOSS_TINT.range)}*nn);
    }
    if (vB == LEAF) col = mix(col, ${toGlslVec3(LEAF_TINT.color)}, ${toGlsl(LEAF_TINT.base)}+${toGlsl(LEAF_TINT.range)}*sin(R.x*${toGlsl(LEAF_TINT.scaleX)}+${toGlsl(LEAF_TINT.shift)})*sin(R.z*${toGlsl(LEAF_TINT.scaleZ)}));
    // tronco: anéis em cima e veios dos lados
    if (vB == LOG) {
      float s = ax == 1 ? length(pp)*4. : along*4.+sin(R.y*2.)*.3;
      col *= .82+.3*smoothstep(.2, .8, .5+.5*sin(s*3.1416));
    }
    // barril: faixa clara em volta e círculo na tampa
    if (vB == BARREL) {
      if (ax != 1) col = mix(col, vec3(.95), smoothstep(.02, .0, abs(up-.5-.05*sin(along*12.566))-.1));
      else col = mix(col, vec3(.9), smoothstep(.32, .28, length(pp)));
    }
    // mola: um anel claro
    if (vB == SPRING) {
      float s = length(pp);
      col = mix(col, vec3(.75, .7, .3), smoothstep(.08, .0, abs(s-.6)-.06)*.8);
    }
    // lanterna: brilho que pulsa
    if (vB == LANTERN) {
      emi = 1.1+.35*sin(uT*3.+cell.x+cell.z*2.);
    }
    // minérios: três manchas coloridas no basalto
    if (vB >= CRYSTAL && vB <= AMBER) {
      float d = min(min(length(pp-vec2(-.38, .34))-.3, length(pp-vec2(.42, .1))-.24), length(pp-vec2(-.1, -.48))-.27)+.04*sin(pp.x*9.+pp.y*7.);
      float k = smoothstep(.05, -.03, d);
      emi = k*(vB == CRYSTAL ? .5 : vB == AMBER ? .3 : 0.);
      col = mix(C[BASALT], col*(1.+.6*smoothstep(-.1, -.25, d)), k);
    }
    // tábuas e bancada
    if (vB == PLANK) {
      float s = fract(up*3.);
      col *= mix(.68, 1., px ? step(.2, s) : smoothstep(.0, .1, s)*smoothstep(1., .9, s));
      col *= .94+.12*sin(along*5.+floor(up*3.)*2.);
    }
    if (vB == WORKBENCH) {
      float b = max(abs(pp.x), abs(pp.y));
      if (ax == 1) col = mix(b>.8 ? C[BITUMEN]*2. : C[PLANK], C[BASALT], step(abs(abs(pp.x)-abs(pp.y)), .12)*step(b, .7));
      else col = up>.74 ? C[PLANK] : mix(col, C[BITUMEN]*2., step(.72, abs(pp.x)));
    }
    // tijolos com as fileiras desencontradas
    if (vB == BRICK) {
      float w = floor(up*3.), s = fract(up*3.), q = fract(along*1.5+w*.5);
      col *= mix(.58, 1., px ? step(.2, s)*step(.1, q) : smoothstep(0., .1, s)*smoothstep(1., .9, s)*smoothstep(0., .06, q)*smoothstep(1., .94, q));
    }
    // manchinhas do visual pixelado
    float m = max(abs(p.x), abs(p.y));
    if (px) {
      float a = h13(tx+17.), b = h13(floor(tx/vec3(3., 2., 3.))+5.);
      float t = floor((a*.65+b*.35)*5.)/4.;
      col *= mix(1., .8+.36*t, near*(vB == LANTERN ? .3 : wat ? .45 : 1.));
      if (vB == MOSS && ax == 1 && sg>0. && a>.975) col = mix(col, h13(tx+2.)>.5 ? vec3(.85, .55, .12) : vec3(.45, .05, .03), near);  // folhinhas caídas
      if (vB == CLAY && a>.95) col *= mix(1., 1.7, near);
      if (vB == LEAF && a<.16) col *= mix(1., .6, near);
      if (vB == BASALT && b>.72) col *= mix(1., .82, near);
    }
    // visual liso: bordas claras e bolhas dentro da gelatina
    if (!wat && !px) {
      col *= mix(.88, 1.22, m*m*m*near);
      vec3 q = (vR-Vw*.42)*2.3, ci = floor(q), f = fract(q)-.5;
      float r = .08+.22*h13(ci+7.);
      f += (vec3(h13(ci), h13(ci+3.1), h13(ci+5.7))-.5)*.4;
      float l = length(f);
      float bub = h13(ci+11.)>.55 ? 1. : 0.;
      col *= 1.+bub*near*(.42*smoothstep(r, r*.55, l)-.12*smoothstep(r*.6, r*.2, l));
    }
    // vidro e água deixam ver através; mais opacos quando vistos de lado
    float fr = pow(1.-max(dot(N, Vw), 0.), 3.);
    if (vB == GLASS) {
      al = .3+.6*fr+.35*smoothstep(.8, 1., m);
    }
    if (wat) {
      N = normalize(N+.12*vec3(sin(vR.x*2.3+uT*1.6)+sin(vR.z*3.1-uT), 0., cos(vR.z*2.1+uT*1.3)+sin(vR.x*2.9+uT*.7)));
      al = .7+.28*fr;
    }
    float ao = mix(.42, 1., vLt.x);
    o = vec4(outc(jelly(col, N, vW, ao, vLt.y, vLt.z, emi)), al);
  }`;
