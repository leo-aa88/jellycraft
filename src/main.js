import { bindSounds } from './audio/sound-bindings.js';
import { exposeGame } from './debug/expose-game.js';
import { SAP_COLOR } from './entities/sap-balls.js';
import { createGame } from './game/create-game.js';
import { stepGame } from './game/simulation.js';
import { castRay } from './physics/raycast.js';
import { EYE_HEIGHT } from './player/player.js';
import { restDistance } from './player/limbs.js';
import { placeAtSpawn } from './player/spawn.js';
import { ChunkMesher, MAX_OPAQUE_FACES } from './render/chunk-mesher.js';
import { ingredientsOf } from './inventory/crafting-grid.js';
import { Options } from './save/options.js';
import { readStored, writeStored } from './save/storage.js';
import { WORLD_HEIGHT } from './world/coords.js';
import { Music } from './audio/music.js';
import { createSoundEffects } from './audio/sound-effects.js';
import { Synth } from './audio/synth.js';
import {
  isOre,
  MOSS,
  CLAY,
  BASALT,
  LEAF,
  BARREL,
  LANTERN,
  WATER,
  BEDROCK,
  CRYSTAL,
  FROST,
} from './content/blocks.js';
import { FRUIT, ITEM_COLORS, ITEMS, ROD } from './content/items.js';
import { RECIPES } from './content/recipes.js';
import { isTool, maxUses } from './content/tools.js';
import { hexToLinear, mixColor } from './core/color.js';
import { multiplyMatrices, perspectiveMatrix, viewMatrix, viewPlanes } from './core/mat4.js';
import { clamp, lerp, random, smoothstep } from './core/math.js';
import { cross, dot, isNear, normalize, subtract } from './core/vec3.js';
import { FIELD_SIZE } from './physics/constants.js';
import { tintedBlockColor } from './render/block-tints.js';
import { SHADOW_MAP_SIZE } from './render/settings.js';
import { DEPTH_ONLY_FRAGMENT } from './render/shaders/common.js';
import { ENTITY_FRAGMENT, ENTITY_VERTEX } from './render/shaders/entity.js';
import { LINE_FRAGMENT, LINE_VERTEX } from './render/shaders/line.js';
import { SKY_FRAGMENT, SKY_VERTEX } from './render/shaders/sky.js';
import { TERRAIN_FRAGMENT, TERRAIN_VERTEX } from './render/shaders/terrain.js';
import { itemIcon } from './ui/icons.js';

const synth = new Synth();
const sfx = createSoundEffects(synth);
const music = new Music(synth);

const WORLD_KEY = 'jellycraft.world';
let save = readStored(WORLD_KEY);
let saveDirty = false;
const options = new Options();
const game = createGame({ seed: save ? save.seed : (Math.random() * 1e9) | 0, options });
const { events, clock, world, field, inventory, craftingGrid, dayCycle, goals, input } = game;
const { player, limbs, ragdoll, survival, entities, fallingBlocks, armSway } = game;
game.camera = { thirdPerson: false, thirdPersonWhenLimp: true };
exposeGame(game, () => ({ fps, chunks: world.chunks.size }));
const P = window.JellyCraft.P;
const RX = limbs.positions;
const RV = limbs.velocities;
const bodies = entities.bodies;
const globs = game.sapBalls.balls;
const sw = armSway.offset;
let shake = 0;
const mesher = new ChunkMesher(world);
const respawn = () => placeAtSpawn(player, limbs, world);

bindSounds(events, sfx, { player, clock });
events.on('progress:changed', () => (saveDirty = true));
events.on('inventory:changed', drawHud);
events.on('tool:broken', ({ id }) => toast(ITEMS[id].name + ' quebrou!'));
events.on('item:crafted', () => goals.update());
events.on('night:survived', () => toast('Amanheceu! As criaturas da noite derretem no sol.'));
events.on('message', toast);
events.on('health:changed', stats);
events.on('workbench:opened', () => openBag(3));
events.on('screen:shaken', ({ strength, keepStronger }) => {
  shake = keepStronger ? Math.max(shake, strength) : strength;
});
events.on('player:hurt', () => {
  $('ow').style.opacity = 0.55;
  setTimeout(() => ($('ow').style.opacity = 0), 120);
});
events.on('player:died', () => $('rag').classList.add('hide'));
events.on('ragdoll:started', () => $('rag').classList.remove('hide'));
events.on('ragdoll:stopped', () => $('rag').classList.add('hide'));
events.on('sap:hit', () => ($('sap').style.opacity = 0.75));
events.on('sap:gone', () => ($('sap').style.opacity = 0));

const $ = (id) => document.getElementById(id);
function showBoss() {
  let boss = null;
  for (const body of bodies)
    if (body.species?.isBoss && isNear(body.center, player, 30)) boss = body;
  $('boss').classList.toggle('hide', !boss);
  if (boss) $('bossF').style.width = clamp(boss.health / boss.maxHealth, 0, 1) * 100 + '%';
}

/* ---------- WebGL ---------- */
const cv = $('gl'),
  gl = cv.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
if (!gl) {
  document.querySelector('.sub').textContent =
    'Seu navegador não tem WebGL2 ativo. Tente o Chrome, Edge ou Firefox atualizado.';
  $('play').disabled = true;
  throw new Error('sem webgl2');
}

function prog(vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const h = gl.createShader(t);
    gl.shaderSource(h, s);
    gl.compileShader(h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
    gl.attachShader(p, h);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
    const nm = gl.getActiveUniform(p, i).name;
    u[nm.replace('[0]', '')] = gl.getUniformLocation(p, nm);
  }
  return { p, u };
}
const pT = prog(TERRAIN_VERTEX, TERRAIN_FRAGMENT),
  pTS = prog(TERRAIN_VERTEX, DEPTH_ONLY_FRAGMENT),
  pE = prog(ENTITY_VERTEX, ENTITY_FRAGMENT),
  pES = prog(ENTITY_VERTEX, DEPTH_ONLY_FRAGMENT),
  pK = prog(SKY_VERTEX, SKY_FRAGMENT),
  pL = prog(LINE_VERTEX, LINE_FRAGMENT);
// textura do campo
const fTex = gl.createTexture();
gl.activeTexture(gl.TEXTURE0);
gl.bindTexture(gl.TEXTURE_3D, fTex);
gl.texImage3D(
  gl.TEXTURE_3D,
  0,
  gl.RGBA16F,
  FIELD_SIZE.x,
  FIELD_SIZE.z,
  FIELD_SIZE.y,
  0,
  gl.RGBA,
  gl.FLOAT,
  null,
);
for (const [k, v] of [
  [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
  [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
  [gl.TEXTURE_WRAP_S, gl.REPEAT],
  [gl.TEXTURE_WRAP_T, gl.REPEAT],
  [gl.TEXTURE_WRAP_R, gl.REPEAT],
])
  gl.texParameteri(gl.TEXTURE_3D, k, v);
// mapa de sombra
const sTex = gl.createTexture();
gl.activeTexture(gl.TEXTURE1);
gl.bindTexture(gl.TEXTURE_2D, sTex);
gl.texImage2D(
  gl.TEXTURE_2D,
  0,
  gl.DEPTH_COMPONENT24,
  SHADOW_MAP_SIZE,
  SHADOW_MAP_SIZE,
  0,
  gl.DEPTH_COMPONENT,
  gl.UNSIGNED_INT,
  null,
);
for (const [k, v] of [
  [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
  [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
  [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
  [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
  [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
])
  gl.texParameteri(gl.TEXTURE_2D, k, v);
const sFb = gl.createFramebuffer();
gl.bindFramebuffer(gl.FRAMEBUFFER, sFb);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sTex, 0);
gl.drawBuffers([gl.NONE]);
gl.readBuffer(gl.NONE);
gl.bindFramebuffer(gl.FRAMEBUFFER, null);
// índices compartilhados para quads
const qIdx = gl.createBuffer();
{
  const a = new Uint32Array(MAX_OPAQUE_FACES * 6);
  for (let i = 0; i < MAX_OPAQUE_FACES; i++)
    a.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, qIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a, gl.STATIC_DRAW);
}
// malhas arredondadas para corpos moles
function roundMesh(r, n) {
  const v = [],
    id = [];
  for (let f = 0; f < 6; f++) {
    const d = f >> 1,
      s = f & 1 ? -1 : 1,
      u = (d + 1) % 3,
      w = (d + 2) % 3,
      b = v.length / 6;
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const p = [0, 0, 0];
        p[d] = s;
        p[u] = (i / n) * 2 - 1;
        p[w] = (j / n) * 2 - 1;
        const t = (k) => {
          const a = Math.abs(p[k]);
          return a;
        };
        const c = p.map((x) => clamp(x, -(1 - r), 1 - r));
        let m = p.map((x, k) => x - c[k]);
        let l = Math.hypot(...m);
        if (l < 1e-6) {
          m = [0, 0, 0];
          m[d] = s;
          l = 1;
        }
        m = m.map((x) => x / l);
        v.push(...c.map((x, k) => (x + m[k] * r) * 0.5 + 0.5), ...m);
      }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = b + j * (n + 1) + i;
        id.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1);
      }
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(id), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: id.length };
}
const mBox = roundMesh(0.32, 8),
  mBall = roundMesh(0.98, 8),
  mPill = roundMesh(0.62, 8);
const lineVao = gl.createVertexArray(),
  lineBuf = gl.createBuffer();
gl.bindVertexArray(lineVao);
gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
gl.bufferData(gl.ARRAY_BUFFER, 24 * 12, gl.DYNAMIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
gl.bindVertexArray(null);

/* ---------- construção da malha dos chunks ---------- */

function upload(old, buf, n) {
  if (old) {
    gl.deleteBuffer(old.b);
    gl.deleteVertexArray(old.v);
  }
  if (!n) return null;
  const v = gl.createVertexArray(),
    b = gl.createBuffer();
  gl.bindVertexArray(v);
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, buf.subarray(0, n * 48), gl.STATIC_DRAW);
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribIPointer(i, 4, gl.UNSIGNED_BYTE, 12, i * 4);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, qIdx);
  gl.bindVertexArray(null);
  return { v, b, n };
}

function meshChunk(c) {
  const { opaque, clear } = mesher.build(c);
  c.opaqueMesh = upload(c.opaqueMesh, opaque.filled, opaque.count);
  c.clearMesh = upload(c.clearMesh, clear.filled, clear.count);
  c.needsMesh = c.meshNow = false;
}

let ring = [],
  ringRd = 0;
function updateChunks(px, pz, budget) {
  if (ringRd !== options.viewDistance) {
    ringRd = options.viewDistance;
    ring = [];
    const r = options.viewDistance;
    for (let z = -r; z <= r; z++)
      for (let x = -r; x <= r; x++) if (x * x + z * z <= (r + 0.5) * (r + 0.5)) ring.push([x, z]);
    ring.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
  }
  const cx = Math.floor(px) >> 4,
    cz = Math.floor(pz) >> 4,
    t0 = performance.now();
  let left = 0;
  for (const c of world.chunks.values()) if (c.meshNow && c.light) meshChunk(c);
  for (const [x, z] of ring) {
    const c = world.findChunk(cx + x, cz + z);
    if (c && !c.needsMesh) continue;
    if (performance.now() - t0 < budget) meshChunk(world.chunkAt(cx + x, cz + z));
    else left++;
  }
  for (const c of world.chunks.values())
    if (Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz)) > options.viewDistance + 3) {
      upload(c.opaqueMesh, null, 0);
      upload(c.clearMesh, null, 0);
      world.unloadChunk(c);
    }
  return left;
}

const SPIKE = hexToLinear('#d9cdb0');
/* ---------- matrizes e desenho ---------- */

const rp = (i) => [RX[i * 3], RX[i * 3 + 1], RX[i * 3 + 2]];

function visible(pl, x, z) {
  for (const p of pl) {
    const X = p[0] > 0 ? x + 17 : x - 1,
      Y = p[1] > 0 ? WORLD_HEIGHT : 0,
      Z = p[2] > 0 ? z + 17 : z - 1;
    if (p[0] * X + p[1] * Y + p[2] * Z + p[3] < 0) return false;
  }
  return true;
}
let cam = { p: [0, 0, 0], r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1] };
let camL = 9,
  fov = (75 * Math.PI) / 180,
  VP,
  curE = null,
  fpv = true;
function calcCam(dt) {
  const d = player.lookDirection,
    { right } = player.sides;
  let r = right,
    f = d,
    u = cross(r, f),
    p;
  fpv = P.rag ? !P.ragCam3 : !P.cam3;
  if (fpv && P.rag) {
    const up = normalize(subtract(rp(0), rp(1))),
      rt = normalize(subtract(rp(12), rp(11)));
    let ff = normalize(cross(up, rt));
    const rr = normalize(cross(ff, up)),
      cp = Math.cos(P.pitch),
      sp = Math.sin(P.pitch);
    f = normalize([ff[0] * cp + up[0] * sp, ff[1] * cp + up[1] * sp, ff[2] * cp + up[2] * sp]);
    const k = 1 - Math.exp(-9 * dt);
    f = normalize(cam.f.map((v, i) => lerp(v, f[i], k)));
    let r2 = normalize(cam.r.map((v, i) => lerp(v, rr[i], k)));
    u = normalize(cross(r2, f));
    r = cross(f, u);
    p = [RX[0] + up[0] * 0.05, RX[1] + up[1] * 0.05, RX[2] + up[2] * 0.05];
  } else if (fpv) {
    const hs = clamp(Math.hypot(P.vx, P.vz) / 5, 0, 1.4),
      bob = P.ground ? Math.abs(Math.sin(P.phase)) * 0.055 * hs : 0;
    p = [P.x + P.sink[0], P.y + EYE_HEIGHT - P.low * 0.22 + P.sink[1] + bob, P.z + P.sink[2]];
    const ro = Math.sin(P.phase) * 0.008 * hs;
    u = normalize(u.map((v, i) => v + r[i] * ro));
    r = cross(f, u);
  } else {
    const o = P.rag
        ? [RX[3], RX[4] + 0.5, RX[5]]
        : [P.x + P.sink[0], P.y + 1.5 + P.sink[1], P.z + P.sink[2]],
      bk = [-d[0], -d[1], -d[2]],
      h = castRay(world, o, bk, 4.6),
      l = h ? Math.max(0.3, h.distance - 0.25) : 4.4;
    camL = l;
    p = [o[0] + bk[0] * l, o[1] + bk[1] * l, o[2] + bk[2] * l];
  }
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 1.6);
    const s = shake * shake * 0.25;
    p = p.map((v) => v + random(-s, s));
  }
  cam = { p, r, u, f };
}
// caixas moles: 8 cantos
const CO = new Float32Array(24);
function boneBox(a, b, wa, wb, dep, rt, ext, out = CO) {
  const y = subtract(b, a),
    l = Math.hypot(...y) || 1e-4,
    yn = [y[0] / l, y[1] / l, y[2] / l];
  let x = subtract(
    rt,
    yn.map((v) => v * dot(rt, yn)),
  );
  x = normalize(Math.hypot(...x) < 0.05 ? cross(yn, [0, 1, 0.3]) : x);
  const z = cross(x, yn);
  for (let i = 0; i < 8; i++) {
    const t = (i >> 1) & 1,
      w = (t ? wb : wa) * ((i & 1) - 0.5),
      d = dep * ((i >> 2) - 0.5);
    for (let k = 0; k < 3; k++)
      out[i * 3 + k] = (t ? b[k] + yn[k] * ext : a[k] - yn[k] * ext) + x[k] * w + z[k] * d;
  }
  return out;
}
const AA = [0, 0, 0],
  BB = [1, 1, 1];
function draw(m, co, col, mat, a = AA, b = BB) {
  gl.uniform3fv(curE.u.uC, co);
  gl.uniform3fv(curE.u.uA, a);
  gl.uniform3fv(curE.u.uB, b);
  if (curE === pE) {
    gl.uniform3fv(curE.u.uCol, col);
    gl.uniform4fv(curE.u.uMat, mat);
  }
  gl.bindVertexArray(m.vao);
  gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
}
const LAR = hexToLinear('#8a4632'),
  LAR2 = hexToLinear('#58a89c'),
  FOLHA = hexToLinear('#c4762f'),
  CALC = hexToLinear('#3d4759'),
  WHITE = [0.95, 0.95, 0.95],
  DARK = [0.02, 0.01, 0.03],
  BLUSH = hexToLinear('#ff5a6e'),
  CALD = hexToLinear('#a8541f');
function face(co, l, blink, y, s, zf) {
  const m = [l[0], l[1], 0, 0],
    h = blink ? 0.03 : s * 1.25;
  for (const x of [0.5 - 0.22, 0.5 + 0.22]) {
    draw(mBall, co, WHITE, m, [x - s * 0.5, y - h * 0.5, zf], [s, h, 0.12]);
    if (!blink)
      draw(mBall, co, DARK, m, [x - s * 0.27, y - h * 0.3, zf + 0.07], [s * 0.54, h * 0.6, 0.08]);
  }
}
function drawPlayer(head) {
  const l = world.lightAt(P.x, P.y + 1, P.z),
    m = [l[0], l[1], 0, 0.8],
    rt = normalize(subtract(rp(11), rp(12)));
  const limb = (a, b, w0, w1, c) => {
    const A = rp(a),
      C = rp(b),
      q = clamp(Math.sqrt(restDistance(a, b) / (Math.hypot(...subtract(A, C)) + 0.01)), 0.6, 1.35);
    draw(mPill, boneBox(A, C, w0 * q, w1 * q, (w0 + w1) * 0.5 * q, rt, 0.08), c, m);
  };
  limb(13, 7, 0.21, 0.18, CALC);
  limb(7, 8, 0.18, 0.17, LAR);
  limb(14, 9, 0.21, 0.18, CALC);
  limb(9, 10, 0.18, 0.17, LAR);
  limb(11, 3, 0.17, 0.15, LAR);
  limb(3, 4, 0.15, 0.17, LAR2);
  limb(12, 5, 0.17, 0.15, LAR);
  limb(5, 6, 0.15, 0.17, LAR2);
  draw(mPill, boneBox(rp(2), rp(1), 0.4, 0.5, 0.3, rt, 0.12), LAR, m);
  draw(
    mPill,
    boneBox(rp(2), rp(1), 0.43, 0.44, 0.33, rt, 0.1),
    CALC,
    m,
    [0, -0.02, 0],
    [1, 0.36, 1],
  );
  if (head) {
    const H = rp(0),
      C = rp(1),
      up = normalize(subtract(H, C)),
      lag = [0, 1, 2].map((k) => clamp((RV[k] - RV[3 + k]) * -0.025, -0.12, 0.12));
    const co = boneBox(
      [H[0] - up[0] * 0.2, H[1] - up[1] * 0.2, H[2] - up[2] * 0.2],
      [H[0] + up[0] * 0.24, H[1] + up[1] * 0.24, H[2] + up[2] * 0.24],
      0.46,
      0.42,
      0.42,
      rt,
      0,
    );
    for (let i = 0; i < 8; i++)
      if ((i >> 1) & 1) for (let k = 0; k < 3; k++) co[i * 3 + k] += lag[k];
    draw(mPill, co, LAR2, m);
    face(co, l, P.rag || clock.time % 3.7 < 0.1, 0.55, 0.2, 0.9);
    if (P.rag) draw(mBall, co, DARK, m, [0.4, 0.2, 0.93], [0.2, 0.2, 0.08]);
    else draw(mPill, co, DARK, m, [0.4, 0.27, 0.95], [0.2, 0.06, 0.05]);
    draw(mBall, co, BLUSH, m, [0.08, 0.3, 0.9], [0.16, 0.12, 0.08]);
    draw(mBall, co, BLUSH, m, [0.76, 0.3, 0.9], [0.16, 0.12, 0.08]);
    draw(mPill, co, CALD, m, [0.46, 0.95, 0.46], [0.08, 0.25, 0.08]);
    draw(mBall, co, FOLHA, m, [0.48, 1.1, 0.36], [0.5, 0.12, 0.28]);
  }
}
const TC = new Float32Array(24);

const RING = hexToLinear('#a9793f'),
  TEAL = hexToLinear('#4fb3a5'),
  GLOW = [1.6, 0.75, 0.15],
  MOSS_COLOR = hexToLinear('#c4762f');
function drawFoe(b, l) {
  const m = [l[0], l[1], 0.1, 1],
    ft = b.ft;
  if (ft === 'spit') {
    const w = b.think < 0.45 && b.ground > 0 ? 0.07 * Math.sin(clock.time * 30) : 0;
    draw(mPill, TC, b.col, m, [-w, 0, -w], [1 + 2 * w, 1, 1 + 2 * w]);
    draw(mPill, TC, RING, m, [0.06, 0.86, 0.06], [0.88, 0.18, 0.88]);
    draw(mBall, TC, DARK, m, [0.17, 0.9, 0.17], [0.66, 0.17, 0.66]);
    draw(mBall, TC, SAP_COLOR, [l[0], l[1], 0.35, 0], [0.27, 0.93, 0.27], [0.46, 0.13, 0.46]);
    for (const [x, z] of [
      [-0.14, 0.36],
      [0.86, 0.36],
      [0.36, -0.14],
      [0.36, 0.86],
    ])
      draw(mBall, TC, ITEM_COLORS[LEAF], m, [x, 0.02, z], [0.28, 0.13, 0.28]);
    face(TC, l, b.blink < 0, 0.5, 0.16, 0.9);
    draw(mPill, TC, DARK, m, [0.42, 0.3, 0.95], [0.16, 0.05, 0.05]);
    return;
  }
  if (ft === 'roll') {
    draw(mBall, TC, b.col, m);
    for (const x of [0.1, 0.42, 0.74]) draw(mBall, TC, RING, m, [x, 0.0, 0.0], [0.16, 1.03, 1.03]);
    if (b.st === 'charge') return;
    const hot = b.st === 'wind';
    draw(mBall, TC, b.col, m, [0.22, 0.2, 0.72], [0.56, 0.5, 0.36]);
    for (const x of [0.32, 0.56]) {
      draw(
        mBall,
        TC,
        hot ? GLOW : WHITE,
        [l[0], l[1], hot ? 1 : 0, 0],
        [x, 0.44, 1],
        [0.13, b.st === 'dizzy' ? 0.05 : 0.16, 0.08],
      );
      if (!hot) draw(mBall, TC, DARK, m, [x + 0.03, 0.47, 1.05], [0.07, 0.08, 0.05]);
    }
    if (b.st === 'dizzy')
      for (let i = 0; i < 3; i++) {
        const a = clock.time * 5 + i * 2.1;
        draw(
          mBall,
          TC,
          GLOW,
          [l[0], l[1], 1, 0],
          [0.44 + Math.cos(a) * 0.45, 1.15, 0.44 + Math.sin(a) * 0.45],
          [0.12, 0.12, 0.12],
        );
      }
    return;
  }
  if (ft === 'moth') {
    const c = [0, 1, 2].map((k) => b.c[k]),
      h = b.head,
      rt = [Math.cos(h), 0, -Math.sin(h)],
      fw = [Math.sin(h), 0, Math.cos(h)],
      fl = Math.sin(b.age * 24) * 0.42 + 0.12,
      e = [l[0], l[1], 0.55, 1];
    draw(mPill, TC, b.col, e, [0.22, 0.1, 0.05], [0.56, 0.7, 0.95]);
    draw(mBall, TC, GLOW, [1, 1, 1, 0], [0.28, 0.05, -0.35], [0.44, 0.44, 0.6]);
    for (const x of [0.24, 0.52]) {
      draw(mBall, TC, DARK, m, [x, 0.5, 0.86], [0.24, 0.28, 0.16]);
      draw(mPill, TC, DARK, m, [x + 0.08, 0.78, 0.86], [0.06, 0.5, 0.06]);
    }
    for (const q of [-1, 1]) {
      const a = c.map((v, k) => v + rt[k] * q * 0.1),
        t = c.map((v, k) => v + rt[k] * q * 0.72 + fw[k] * 0.12 + (k === 1 ? fl : 0)),
        u = c.map((v, k) => v + rt[k] * q * 0.5 - fw[k] * 0.25 + (k === 1 ? fl * 0.6 : 0));
      draw(mPill, boneBox(a, t, 0.22, 0.5, 0.04, fw, 0.04), ITEM_COLORS[LEAF], e);
      draw(mPill, boneBox(a, u, 0.16, 0.34, 0.04, fw, 0.03), MOSS_COLOR, e);
    }
    return;
  }
  if (ft === 'stick') {
    draw(mPill, TC, b.col, m, [-0.08, 0, -0.08], [1.16, 0.8, 1.16]);
    for (const [x, z] of [
      [-0.2, 0.1],
      [0.9, 0.1],
      [-0.2, 0.65],
      [0.9, 0.65],
      [0.35, -0.22],
      [0.35, 0.92],
    ])
      draw(mBall, TC, TEAL, m, [x, -0.04, z], [0.3, 0.22, 0.3]);
    draw(
      mBall,
      TC,
      WHITE,
      [l[0], l[1], 0.05, 0],
      [0.2, 0.3, 0.78],
      [0.6, b.blink < 0 ? 0.07 : 0.58, 0.3],
    );
    if (b.blink >= 0) {
      draw(mBall, TC, TEAL, m, [0.34, 0.42, 0.99], [0.32, 0.34, 0.14]);
      draw(mBall, TC, DARK, m, [0.43, 0.49, 1.07], [0.14, 0.2, 0.09]);
    }
    return;
  }
  if (ft === 'golem') {
    draw(mBox, TC, b.col, m);
    draw(mBox, TC, MOSS_COLOR, m, [-0.04, 0.86, -0.04], [1.08, 0.2, 1.08]);
    draw(mBox, TC, ITEM_COLORS[BASALT], m, [-0.03, 0.08, -0.03], [1.06, 0.2, 1.06]);
    draw(mPill, TC, DARK, m, [0.16, 0.5, 0.95], [0.68, 0.24, 0.08]);
    const e = [l[0], l[1], 1.2, 0];
    for (const x of [0.24, 0.6]) draw(mBox, TC, GLOW, e, [x, 0.55, 1], [0.16, 0.12, 0.05]);
    draw(mBox, TC, DARK, m, [0.3, 0.32, 0.97], [0.4, 0.08, 0.05]);
    const up = b.ground > 0 ? 0 : 0.28;
    for (const x of [-0.36, 1.02]) {
      draw(mBox, TC, ITEM_COLORS[BASALT], m, [x, 0.05 + up, 0.2], [0.34, 0.42, 0.6]);
      draw(mBox, TC, b.col, m, [x + 0.05, 0.4 + up, 0.28], [0.24, 0.3, 0.4]);
    }
    for (const x of [0.12, 0.56])
      draw(mBox, TC, ITEM_COLORS[BASALT], m, [x, -0.05, 0.1], [0.32, 0.14, 0.85]);
    return;
  }
  draw(mPill, TC, b.col, m);
  for (const [x, y, z] of [
    [0.4, 0.92, 0.4],
    [0.02, 0.6, 0.4],
    [0.78, 0.6, 0.4],
    [0.4, 0.62, 0.02],
    [0.12, 0.86, 0.2],
    [0.68, 0.86, 0.2],
  ])
    draw(mBall, TC, SPIKE, m, [x, y, z], [0.2, 0.3, 0.2]);
  face(TC, l, b.blink < 0, 0.45, 0.22, 0.84);
  for (const x of [0.14, 0.56]) draw(mPill, TC, DARK, m, [x, 0.6, 0.9], [0.3, 0.07, 0.1]);
  draw(mPill, TC, DARK, m, [0.32, 0.16, 0.93], [0.36, 0.1, 0.07]);
  for (const x of [0.38, 0.54]) draw(mBall, TC, WHITE, m, [x, 0.2, 0.97], [0.09, 0.08, 0.05]);
}
function drawBodies(pl) {
  for (const g of globs) {
    for (let i = 0; i < 8; i++)
      for (let k = 0; k < 3; k++)
        TC[i * 3 + k] =
          g.X[k] + (((i >> k) & 1) - 0.5) * 0.34 * (1 + 0.18 * Math.sin(clock.time * 19 + k * 2));
    const l = world.lightAt(...g.X);
    draw(mBall, TC, SAP_COLOR, [l[0], l[1], 0.35, 0]);
  }
  for (const b of bodies) {
    if (pl && !isNear(b.c, player, 60)) continue;
    for (let i = 0; i < 24; i++) TC[i] = b.X[i] + b.off[i % 3];
    const l = world.lightAt(b.c[0], b.c[1] + 0.3, b.c[2]);
    if (b.foe) drawFoe(b, l);
    else if (b.kind === 'mob') {
      const m = [l[0], l[1], 0.0, 1];
      draw(mBox, TC, b.col, m);
      draw(mPill, TC, CALD, m, [-0.05, 0.8, -0.05], [1.1, 0.27, 1.1]);
      draw(mPill, TC, CALD, m, [0.1, 0.62, 0.86], [0.16, 0.3, 0.16]);
      draw(mPill, TC, CALD, m, [0.72, 0.55, 0.86], [0.14, 0.35, 0.16]);
      draw(mPill, TC, b.col, m, [0.46, 1.02, 0.46], [0.07, 0.25, 0.07]);
      draw(mBall, TC, ITEM_COLORS[LEAF], m, [0.42, 1.2, 0.34], [0.36, 0.1, 0.2]);
      face(TC, l, b.blink < 0, 0.45, 0.2, 0.93);
      draw(mPill, TC, DARK, m, [0.43, 0.22, 0.96], [0.14, 0.06, 0.05]);
      for (const x of [0.12, 0.6]) draw(mBall, TC, b.col, m, [x, -0.05, 0.7], [0.28, 0.16, 0.42]);
    } else {
      let c = ITEM_COLORS[b.id],
        e = b.id === LANTERN ? 1.1 : b.id === CRYSTAL ? 0.4 : 0;
      if (b.fuse > 0 && Math.sin(b.fuse * b.fuse * -14) > 0) {
        c = [1, 0.9, 0.7];
        e = 0.8;
      }
      draw(mBox, TC, c, [l[0], l[1], e, 1]);
      if (b.id === MOSS || b.id === FROST)
        draw(
          mBox,
          TC,
          ITEM_COLORS[CLAY],
          [l[0], l[1], 0, 1],
          [-0.015, -0.02, -0.015],
          [1.03, 0.6, 1.03],
        );
      if (b.id === BARREL)
        draw(
          mBox,
          TC,
          [0.9, 0.9, 0.9],
          [l[0], l[1], e, 0],
          [-0.02, 0.38, -0.02],
          [1.04, 0.24, 1.04],
        );
    }
  }
  for (const f of fallingBlocks.columns) {
    if (Math.hypot(f.x - P.x, f.z - P.z) > 60) continue;
    const st = Math.min(f.v * 0.006, 0.09),
      w = 0.5 - st * 0.6;
    f.ids.forEach((id, n) => {
      for (let i = 0; i < 8; i++) {
        const sw = st * 0.5 * Math.sin(clock.time * 17 + (n + ((i >> 1) & 1)) * 1.3 + f.x);
        TC[i * 3] = f.x + 0.5 + ((i & 1) * 2 - 1) * w + sw;
        TC[i * 3 + 1] = f.y + n + ((i >> 1) & 1) * (1 + st) - st * 0.5;
        TC[i * 3 + 2] = f.z + 0.5 + ((i >> 2) * 2 - 1) * w + sw;
      }
      const l = world.lightAt(f.x + 0.5, f.y + n + 0.5, f.z + 0.5),
        e = id === LANTERN ? 1.1 : 0,
        ore = isOre(id);
      draw(mBox, TC, tintedBlockColor(ore ? BASALT : id, f.x + 0.5, f.z + 0.5), [l[0], l[1], e, 1]);
      if (id === MOSS || id === FROST)
        draw(
          mBox,
          TC,
          ITEM_COLORS[CLAY],
          [l[0], l[1], 0, 1],
          [-0.015, -0.02, -0.015],
          [1.03, 0.6, 1.03],
        );
      if (id === BARREL)
        draw(
          mBox,
          TC,
          [0.9, 0.9, 0.9],
          [l[0], l[1], 0, 0],
          [-0.02, 0.38, -0.02],
          [1.04, 0.24, 1.04],
        );
      if (ore)
        draw(
          mBox,
          TC,
          ITEM_COLORS[id],
          [l[0], l[1], 0.2, 0],
          [-0.02, 0.3, -0.02],
          [1.04, 0.3, 1.04],
        );
    });
  }
  for (const p of game.particles.droplets) {
    const s = p.size * Math.min(1, p.life * 3),
      v = Math.min(0.12, Math.hypot(...p.velocity) * 0.012);
    for (let i = 0; i < 8; i++) {
      const t = ((i >> 1) & 1) - 0.5;
      TC[i * 3] = p.position[0] + ((i & 1) - 0.5) * s + t * p.velocity[0] * v * 0.2;
      TC[i * 3 + 1] = p.position[1] + t * (s + Math.abs(p.velocity[1]) * v * 0.1);
      TC[i * 3 + 2] = p.position[2] + ((i >> 2) - 0.5) * s + t * p.velocity[2] * v * 0.2;
    }
    const l = world.lightAt(...p.position);
    draw(mBall, TC, p.color, [l[0], l[1], 0, 0]);
  }
}
function camPt(x, y, z) {
  const { p, r, u, f } = cam;
  return [0, 1, 2].map((k) => p[k] + r[k] * x + u[k] * y - f[k] * z);
}
function drawArm() {
  const l = world.lightAt(...cam.p),
    m = [l[0], l[1], 0, 0.8],
    s = Math.sin(P.swing * Math.PI),
    A = camPt(0.5, -0.62, -0.28),
    H = camPt(0.34 - s * 0.2 + sw[0], -0.4 + s * 0.16 + sw[1], -0.72 - s * 0.22);
  draw(mPill, boneBox(A, H, 0.2, 0.17, 0.18, cam.r, 0.06), LAR, m);
  draw(
    mBall,
    boneBox(
      H,
      camPt(0.33 - s * 0.2 + sw[0] * 1.2, -0.37 + s * 0.16 + sw[1] * 1.2, -0.8 - s * 0.22),
      0.19,
      0.19,
      0.19,
      cam.r,
      0.06,
    ),
    LAR2,
    m,
  );
  const id = inventory.hotbar[inventory.selected];
  if (!id) return;
  const ht = inventory.heldTool;
  if (ht || id === ROD) {
    const q = (x, y, z) =>
        camPt(x - s * 0.24 + sw[0] * 1.2, y - s * 0.14 + sw[1] * 1.2, z - s * 0.24),
      tc = ht ? ITEM_COLORS[id] : LAR,
      wd = ITEM_COLORS[ROD],
      O = [0.35, -0.42, -0.72],
      E = [0.19, 0.02 - s * 0.1, -0.98],
      at = (t, x = 0, y = 0) =>
        q(lerp(O[0], E[0], t) + x, lerp(O[1], E[1], t) + y, lerp(O[2], E[2], t)),
      bar = (a, b, w0, w1, d) => draw(mBox, boneBox(a, b, w0, w1, d, cam.r, 0), tc, m);
    draw(
      mBox,
      boneBox(at(0), at(ht && ht.type === 3 ? 0.45 : 1), 0.036, 0.036, 0.036, cam.r, 0.01),
      wd,
      m,
    );
    if (!ht) return;
    if (ht.type === 0) {
      bar(at(0.93), at(0.93, -0.15, 0.0), 0.07, 0.05, 0.05);
      bar(at(0.93, -0.14, 0.01), at(0.93, -0.2, -0.09), 0.05, 0.02, 0.04);
      bar(at(0.93), at(0.93, 0.1, 0.06), 0.07, 0.03, 0.05);
    } else if (ht.type === 1) {
      bar(at(0.9, 0.02, 0.0), at(0.9, -0.09, -0.03), 0.09, 0.17, 0.04);
      bar(at(0.9), at(0.9, 0.06, 0.02), 0.08, 0.06, 0.05);
    } else if (ht.type === 2) {
      bar(at(0.88), at(1.32), 0.11, 0.13, 0.03);
      bar(at(1.32), at(1.42), 0.13, 0.05, 0.03);
    } else {
      bar(at(0.42, -0.08, -0.03), at(0.42, 0.08, 0.03), 0.04, 0.04, 0.05);
      bar(at(0.44), at(1.35), 0.07, 0.06, 0.025);
      bar(at(1.35), at(1.5), 0.06, 0.01, 0.02);
    }
    return;
  }
  if (!options.freeMode && inventory.counts[id] <= 0) return;
  const c = [0.3 - s * 0.2 + sw[0] * 1.15, -0.23 + s * 0.18 + sw[1] * 1.15, -0.84 - s * 0.24],
    h = 0.115,
    co = TC;
  for (let i = 0; i < 8; i++) {
    const X = ((i & 1) * 2 - 1) * h,
      Y = (((i >> 1) & 1) * 2 - 1) * h,
      Z = ((i >> 2) * 2 - 1) * h,
      an = 0.6,
      t = Y > 0 ? 0.55 : 0,
      q = camPt(
        c[0] + X * Math.cos(an) + Z * Math.sin(an) + sw[0] * t,
        c[1] + Y + sw[1] * t * 0.6,
        c[2] - X * Math.sin(an) + Z * Math.cos(an),
      );
    co[i * 3] = q[0];
    co[i * 3 + 1] = q[1];
    co[i * 3 + 2] = q[2];
  }
  const e = id === LANTERN ? 1.1 : 0;
  draw(mBox, co, ITEM_COLORS[id], [l[0], l[1], e, 1]);
  if (id === MOSS || id === FROST)
    draw(
      mBox,
      co,
      ITEM_COLORS[CLAY],
      [l[0], l[1], 0, 1],
      [-0.015, -0.02, -0.015],
      [1.03, 0.6, 1.03],
    );
  if (id === BARREL)
    draw(mBox, co, [0.9, 0.9, 0.9], [l[0], l[1], 0, 0], [-0.02, 0.38, -0.02], [1.04, 0.24, 1.04]);
}

function env() {
  const sun = dayCycle.sunDirection(),
    h = sun[1];
  dayCycle.updateDaylight();
  const dusk = Math.max(0, 1 - Math.abs(h) / 0.32) * 0.8;
  const top = mixColor([0.012, 0.012, 0.055], [0.15, 0.4, 0.62], dayCycle.daylight),
    hor = mixColor(
      mixColor([0.03, 0.03, 0.1], [0.78, 0.79, 0.72], dayCycle.daylight),
      [1, 0.42, 0.3],
      dusk * smoothstep(-0.25, 0.05, h),
    );
  const L = h > -0.03 ? sun : sun.map((v) => -v),
    k = h > -0.03 ? smoothstep(-0.03, 0.18, h) : smoothstep(0.03, 0.2, -h);
  return {
    sun,
    L,
    top,
    hor,
    lc:
      h > -0.03
        ? mixColor([1.3, 0.6, 0.32], [1.25, 1.1, 0.88], smoothstep(0.05, 0.4, h)).map((v) => v * k)
        : [0.13 * k, 0.19 * k, 0.3 * k],
    amb: mixColor([0.075, 0.085, 0.17], [0.5, 0.6, 0.68], dayCycle.daylight),
  };
}
function shadowM(L) {
  const f = L.map((v) => -v),
    r = normalize(cross(f, [0, 1, 0.01])),
    u = cross(r, f),
    R = 38,
    tx = (2 * R) / SHADOW_MAP_SIZE,
    c = [P.x, P.y, P.z];
  const a = Math.round(dot(c, r) / tx) * tx,
    b = Math.round(dot(c, u) / tx) * tx,
    d = dot(c, f),
    N = 75;
  return new Float32Array([
    r[0] / R,
    u[0] / R,
    f[0] / N,
    0,
    r[1] / R,
    u[1] / R,
    f[1] / N,
    0,
    r[2] / R,
    u[2] / R,
    f[2] / N,
    0,
    -a / R,
    -b / R,
    -d / N,
    1,
  ]);
}
function setT(p, vp) {
  gl.useProgram(p.p);
  gl.uniformMatrix4fv(p.u.uVP, false, vp);
  gl.uniform1i(p.u.uField, 0);
  gl.uniform3i(p.u.uBase, field.origin[0], field.origin[1], field.origin[2]);
  gl.uniform1f(p.u.uT2, clock.time);
  gl.uniform1f(p.u.uWob, options.softness);
}
function setC(p, E, sm, fogC, fog) {
  gl.uniform3fv(p.u.uCam, cam.p);
  gl.uniform3fv(p.u.uL, E.L);
  gl.uniform3fv(p.u.uLc, E.lc);
  gl.uniform3fv(p.u.uAmb, E.amb);
  gl.uniform3fv(p.u.uFogC, fogC);
  gl.uniform1f(p.u.uFog, fog);
  if (p.u.uT) gl.uniform1f(p.u.uT, clock.time);
  gl.uniform1f(p.u.uShOn, options.shadows ? 1 : 0);
  gl.uniform1f(p.u.uPx, options.pixelated ? 1 : 0);
  gl.uniform1i(p.u.uSh, 1);
  gl.uniformMatrix4fv(p.u.uSM, false, sm);
}
function drawChunk(p, c, k) {
  const m = c[k];
  gl.uniform3i(p.u.uOrg, c.cx * 16, 0, c.cz * 16);
  gl.bindVertexArray(m.v);
  gl.drawElements(gl.TRIANGLES, m.n * 6, gl.UNSIGNED_INT, 0);
}
function render(dt) {
  const dpr = Math.min(devicePixelRatio || 1, 1.5),
    w = Math.round(innerWidth * dpr),
    h = Math.round(innerHeight * dpr);
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  if (!w || !h) return;
  calcCam(dt);
  const E = env(),
    sm = shadowM(E.L);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_3D, fTex);
  if (field.isAwake || clock.time < 1)
    gl.texSubImage3D(
      gl.TEXTURE_3D,
      0,
      0,
      0,
      0,
      FIELD_SIZE.x,
      FIELD_SIZE.z,
      FIELD_SIZE.y,
      gl.RGBA,
      gl.FLOAT,
      field.displacement,
    );
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, sTex);
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  if (options.shadows) {
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sFb);
    gl.viewport(0, 0, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    gl.disable(gl.CULL_FACE);
    setT(pTS, sm);
    const pl = viewPlanes(sm);
    for (const c of world.chunks.values())
      if (c.opaqueMesh && visible(pl, c.cx * 16, c.cz * 16)) drawChunk(pTS, c, 'opaqueMesh');
    curE = pES;
    gl.useProgram(pES.p);
    gl.uniformMatrix4fv(pES.u.uVP, false, sm);
    drawBodies(true);
    drawPlayer(true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, sTex);
  }
  gl.viewport(0, 0, w, h);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  const tf = 75 + clamp(Math.hypot(P.vx, P.vz) - 5, 0, 8) * 1.6;
  fov += ((tf * Math.PI) / 180 - fov) * Math.min(1, dt * 6);
  const as = w / h;
  VP = multiplyMatrices(
    perspectiveMatrix(fov, as, 0.05, 500),
    viewMatrix(cam.p, cam.r, cam.u, cam.f),
  );
  const wet = world.isWaterAt(...cam.p);
  $('water').style.opacity = wet ? 1 : 0;
  gl.depthMask(false);
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(pK.p);
  const tn = Math.tan(fov / 2);
  gl.uniform3fv(
    pK.u.uR,
    cam.r.map((v) => v * tn * as),
  );
  gl.uniform3fv(
    pK.u.uU,
    cam.u.map((v) => v * tn),
  );
  gl.uniform3fv(pK.u.uF, cam.f);
  gl.uniform3fv(pK.u.uTop, E.top);
  gl.uniform3fv(pK.u.uHor, E.hor);
  gl.uniform3fv(pK.u.uSun, E.sun);
  gl.uniform1f(pK.u.uT, clock.time);
  gl.uniform1f(pK.u.uNight, 1 - dayCycle.daylight);
  gl.uniform2f(pK.u.uCamXZ, cam.p[0], cam.p[2]);
  gl.bindVertexArray(lineVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  const fog = wet ? 20 : options.viewDistance * 16 - 4,
    fc = wet ? [0.05, 0.25, 0.6].map((v) => v * (0.15 + 0.85 * dayCycle.daylight)) : E.hor,
    pl = viewPlanes(VP),
    vis = [];
  for (const c of world.chunks.values())
    if ((c.opaqueMesh || c.clearMesh) && visible(pl, c.cx * 16, c.cz * 16)) {
      c.d = (c.cx * 16 + 8 - cam.p[0]) ** 2 + (c.cz * 16 + 8 - cam.p[2]) ** 2;
      vis.push(c);
    }
  vis.sort((a, b) => a.d - b.d);
  setT(pT, VP);
  setC(pT, E, sm, fc, fog);
  gl.enable(gl.CULL_FACE);
  for (const c of vis) if (c.opaqueMesh) drawChunk(pT, c, 'opaqueMesh');
  gl.disable(gl.CULL_FACE);
  curE = pE;
  gl.useProgram(pE.p);
  gl.uniformMatrix4fv(pE.u.uVP, false, VP);
  setC(pE, E, sm, fc, fog);
  drawBodies(false);
  if (!fpv) {
    if (camL > 1.1) drawPlayer(true);
  } else if (P.rag) drawPlayer(false);
  if (game.aim.block && running) {
    const v = [],
      q = [];
    for (let i = 0; i < 8; i++) {
      const X = game.aim.block.block[0] + (i & 1),
        Y = game.aim.block.block[1] + ((i >> 1) & 1),
        Z = game.aim.block.block[2] + (i >> 2),
        o = [0, 0, 0];
      field.addNodeOffset(X, Y, Z, o);
      const g = 0.012;
      q.push([
        X + o[0] + ((i & 1) * 2 - 1) * g,
        Y + o[1] + (((i >> 1) & 1) * 2 - 1) * g,
        Z + o[2] + ((i >> 2) * 2 - 1) * g,
      ]);
    }
    for (const [a, b] of [
      [0, 1],
      [2, 3],
      [4, 5],
      [6, 7],
      [0, 2],
      [1, 3],
      [4, 6],
      [5, 7],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ])
      v.push(...q[a], ...q[b]);
    gl.useProgram(pL.p);
    gl.uniformMatrix4fv(pL.u.uVP, false, VP);
    gl.uniform4f(pL.u.uCol, 1, 1, 1, 0.85);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(v));
    gl.drawArrays(gl.LINES, 0, 24);
  }
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  setT(pT, VP);
  setC(pT, E, sm, fc, fog);
  for (let i = vis.length; i--;) if (vis[i].clearMesh) drawChunk(pT, vis[i], 'clearMesh');
  gl.disable(gl.BLEND);
  if (fpv && !P.rag && running) {
    gl.useProgram(pE.p);
    gl.depthRange(0, 0.02);
    const v = multiplyMatrices(
      perspectiveMatrix(1.2, as, 0.05, 10),
      viewMatrix(cam.p, cam.r, cam.u, cam.f),
    );
    gl.uniformMatrix4fv(pE.u.uVP, false, v);
    gl.uniform1f(pE.u.uShOn, 0);
    drawArm();
    gl.depthRange(0, 1);
  }
  gl.bindVertexArray(null);
}

/* ---------- interface ---------- */
const hudBar = $('bar');
inventory.hotbar.forEach((id, i) => {
  const s = document.createElement('div');
  s.className = 'slot';
  s.innerHTML = `<i>${(i + 1) % 10}</i><div class="ico"></div><b></b><u></u>`;
  hudBar.append(s);
});
const durCss = (id) => {
  if (!isTool(id) || options.freeMode || !inventory.usesLeft[id]) return '';
  const f = inventory.usesLeft[id] / maxUses(id);
  return f >= 1
    ? ''
    : `display:block;width:${f * 76}%;background:${f > 0.5 ? '#8fc14f' : f > 0.2 ? '#f0b030' : '#e04a2c'}`;
};

for (const k of ['hp']) $(k).innerHTML = '<i></i>'.repeat(10);
function stats() {
  for (const k of ['hp'])
    [...$(k).children].forEach((e, i) =>
      e.style.setProperty('--f', clamp(P[k] - i * 2, 0, 2) * 50 + '%'),
    );
  $('air').textContent = P.air < 11.5 ? 'Fôlego ' + Math.max(0, Math.ceil(P.air)) : '';
  $('stats').style.display = options.freeMode ? 'none' : '';
}
function drawHud() {
  stats();
  [...hudBar.children].forEach((s, i) => {
    const n = inventory.counts[inventory.hotbar[i]];
    s.querySelector('.ico').style.background = itemIcon(inventory.hotbar[i]);
    s.classList.toggle('on', i === inventory.selected);
    s.querySelector('b').textContent =
      !inventory.hotbar[i] || (isTool(inventory.hotbar[i]) && n < 2)
        ? ''
        : options.freeMode
          ? '∞'
          : n;
    s.querySelector('u').style.cssText = durCss(inventory.hotbar[i]);
  });
}
let nameT;
function select(i) {
  inventory.select(i);
  inventory.refresh();
  $('name').textContent = inventory.hotbar[inventory.selected]
    ? ITEMS[inventory.hotbar[inventory.selected]].name
    : '';
  $('name').style.opacity = 1;
  clearTimeout(nameT);
  nameT = setTimeout(() => ($('name').style.opacity = 0), 1400);
}
let toastT;
function toast(t) {
  $('toast').textContent = t;
  $('toast').style.opacity = 1;
  clearTimeout(toastT);
  toastT = setTimeout(() => ($('toast').style.opacity = 0), 3200);
}
/* grade de montagem: o formato importa; aceita espelhado e em qualquer canto */

function setSlot(i) {
  if (!pick) return;
  inventory.assignSlot(i, pick);
  events.emit('slot:assigned');
}
function bagUI() {
  inventory.refresh();
  const cell = (id, n, at) =>
    `<div class="cell" ${at}><div class="ico" style='background:${itemIcon(id)}'></div>${n > 1 ? `<b>${n}</b>` : ''}<u style="${durCss(id)}"></u></div>`;
  $('bagT').textContent = craftingGrid.isWorkbench ? 'Bancada' : 'Mochila';
  $('grid').style.gridTemplateColumns = `repeat(${craftingGrid.size},56px)`;
  let h = '';
  for (let i = 0; i < craftingGrid.size * craftingGrid.size; i++)
    h += cell(
      craftingGrid.cells[i] ? craftingGrid.cells[i].id : 0,
      craftingGrid.cells[i] ? craftingGrid.cells[i].count : 0,
      `data-cell="${i}"`,
    );
  $('grid').innerHTML = h;
  const m = craftingGrid.findRecipe();
  $('out').innerHTML = m ? cell(m.output, m.quantity, 'data-out="1"') : cell(0, 0, '');
  $('outN').textContent = m ? ITEMS[m.output].name : '';
  h = '';
  for (let id = 1; id < 36; id++) {
    if (
      !ITEMS[id] ||
      id === WATER ||
      id === BEDROCK ||
      (!options.freeMode && !inventory.counts[id])
    )
      continue;
    h += `<button class="it${pick === id ? ' sel' : ''}" data-id="${id}"><div class="ico" style='background:${itemIcon(id)}'></div><span>${ITEMS[id].name} <b>${options.freeMode ? '∞' : inventory.counts[id]}</b></span></button>`;
  }
  $('inv').innerHTML = h || 'Vazia. Quebre um tronco para começar!';
  $('hb').innerHTML = inventory.hotbar
    .map((id, i) => cell(id, options.freeMode ? 0 : inventory.counts[id], `data-slot="${i}"`))
    .join('');
  $('recs').innerHTML = '';
  for (const r of RECIPES) {
    const big = !craftingGrid.fits(r),
      nd = ingredientsOf(r),
      d = document.createElement('button');
    d.className = 'rec';
    d.disabled = !craftingGrid.canMake(r);
    d.innerHTML = `<div class="mini" style="grid-template-columns:repeat(${r.width},14px)">${r.cells.map((id) => `<i style='background:${id ? itemIcon(id) : '#ffffff12'}'></i>`).join('')}</div><div>${r.quantity > 1 ? r.quantity + 'x ' : ''}${ITEMS[r.output].name}<small>${
      big
        ? 'Precisa da Bancada'
        : Object.entries(nd)
            .map(([i, q]) => q + ' ' + ITEMS[i].name)
            .join(' + ')
    }</small></div><div class="ico" style='background:${itemIcon(r.output)}'></div>`;
    d.onclick = () => {
      craftingGrid.fill(r);
      bagUI();
    };
    $('recs').append(d);
  }
}
let drag = 0;
const ghost = $('ghost');
$('bag').addEventListener('pointerdown', (e) => {
  const t = e.target.closest('[data-id],[data-cell],[data-out],[data-slot]');
  if (!t) return;
  const d = t.dataset;
  if (d.id) {
    pick = +d.id;
    if (e.button === 0) {
      drag = pick;
      ghost.style.background = itemIcon(pick);
    }
    if (pick === FRUIT && e.button === 2) survival.eat();
  } else if (d.cell) e.button === 2 ? craftingGrid.take(+d.cell) : craftingGrid.put(+d.cell, pick);
  else if (d.out) craftingGrid.craft();
  else setSlot(+d.slot);
  e.preventDefault();
  bagUI();
});
addEventListener('pointermove', (e) => {
  if (!drag) return;
  ghost.style.display = 'block';
  ghost.style.left = e.clientX - 18 + 'px';
  ghost.style.top = e.clientY - 18 + 'px';
});
addEventListener('pointerup', (e) => {
  if (!drag) return;
  drag = 0;
  ghost.style.display = 'none';
  const el = document.elementFromPoint(e.clientX, e.clientY),
    t = el && el.closest('[data-cell],[data-slot]');
  if (!t || !bagOpen) return;
  if (t.dataset.cell) craftingGrid.put(+t.dataset.cell, pick);
  else setSlot(+t.dataset.slot);
  bagUI();
});
[...'Jelly Craft'].forEach((c, i) => {
  const s = document.createElement('span');
  s.textContent = c === ' ' ? '\u00a0' : c;
  s.style.color = ['#e2954a', '#d9c08c', '#c9503a', '#7fb0a8', '#8a9bbf'][i % 5];
  s.style.animationDelay = -i * 0.17 + 's';
  $('title').append(s);
});
for (const [id, k] of [
  ['oWob', 'wob'],
  ['oRd', 'rd'],
  ['oSens', 'sens'],
  ['oVol', 'vol'],
]) {
  $(id).value = options.values[k];
  $(id).oninput = (e) => {
    options.change(k, +e.target.value);
    if (k === 'vol') synth.setVolume(options.volume);
    field.wakeFor(2);
  };
}
for (const [id, k] of [
  ['oSh', 'sh'],
  ['oInf', 'inf'],
  ['oPx', 'px'],
]) {
  $(id).checked = options.values[k];
  $(id).onchange = (e) => {
    options.change(k, e.target.checked);
    inventory.refresh();
  };
}
$('oGrav').value = options.blockGravity;
$('oGrav').onchange = (e) => {
  options.change('grav', +e.target.value);
};
let lockT = -1e4,
  pick = 0,
  running = false,
  noLock = false,
  bagOpen = false,
  tips = 0,
  locking = false;
function clearInput() {
  input.clear();
}
function play() {
  craftingGrid.returnItems();
  synth.start(options.volume);
  running = true;
  bagOpen = false;
  $('menu').classList.add('hide');
  $('bag').classList.add('hide');
  $('hud').classList.remove('hide');
  clearInput();
  inventory.refresh();
  lock();
  if (document.activeElement) document.activeElement.blur();
  if (!tips) {
    tips = 1;
    [
      ['Tudo aqui é mole. Aperte R para virar ragdoll!', 600],
      ['Bloco sem nada embaixo cai. Cuidado com o que está em cima de você!', 5200],
      ['À noite aparecem criaturas perigosas. Junte material e faça um abrigo.', 10000],
    ].forEach(([t, d]) => setTimeout(() => running && toast(t), d));
  }
}
function lock() {
  noLock = false;
  locking = true;
  const fail = () => {
    locking = false;
    noLock = true;
  };
  try {
    const r = cv.requestPointerLock();
    if (r && r.then) r.then(() => (locking = false), fail);
  } catch (e) {
    fail();
  }
}
function pause() {
  craftingGrid.returnItems();
  running = false;
  clearInput();
  $('hud').classList.add('hide');
  $('bag').classList.add('hide');
  $('menu').classList.remove('hide');
  $('play').textContent = 'Continuar';
  doSave();
  if (document.pointerLockElement) document.exitPointerLock();
}
function openBag(n = 2) {
  craftingGrid.size = n === 3 ? 3 : 2;
  goals.update();
  pick = 0;
  running = false;
  bagOpen = true;
  clearInput();
  bagUI();
  $('bag').classList.remove('hide');
  if (document.pointerLockElement) document.exitPointerLock();
}
$('play').onclick = play;
$('closeBag').onclick = play;
$('fresh').onclick = () => {
  const b = $('fresh');
  if (save || saveDirty || world.edits.size) {
    if (!b.dataset.ok) {
      b.dataset.ok = 1;
      b.textContent = 'Apagar o mundo atual?';
      setTimeout(() => {
        delete b.dataset.ok;
        b.textContent = 'Novo mundo';
      }, 3500);
      return;
    }
  }
  delete b.dataset.ok;
  b.textContent = 'Novo mundo';
  const seed = (Math.random() * 1e9) | 0;
  inventory.reset();
  goals.completed = 0;
  craftingGrid.cells = [];
  P.hp = 20;
  P.dead = 0;
  P.air = 12;
  P.fly = false;
  save = null;
  for (const c of world.chunks.values()) {
    upload(c.opaqueMesh, null, 0);
    upload(c.clearMesh, null, 0);
  }
  world.startOver(seed);
  entities.clear();
  game.sapBalls.clear();
  game.particles.clear();
  game.waterFlow.clear();
  fallingBlocks.clear();
  P.stuck = null;
  P.slow = 0;
  $('sap').style.opacity = 0;
  if (P.rag) ragdoll.stop();
  dayCycle.reset();
  respawn();
  field.reset();
  saveDirty = true;
  play();
};
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) {
    lockT = performance.now();
    locking = false;
    noLock = false;
    if (!running) document.exitPointerLock();
  } else if (running && !noLock && !locking) pause();
});
document.addEventListener('pointerlockerror', () => {
  locking = false;
  noLock = true;
});
addEventListener('mousemove', (e) => {
  if (!running || locking) return;
  if (!document.pointerLockElement && !noLock) return;
  if (performance.now() - lockT < 90 || Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400)
    return;
  const k = 0.0023 * options.mouseSensitivity;
  P.yaw -= clamp(e.movementX, -250, 250) * k;
  P.pitch = clamp(P.pitch - clamp(e.movementY, -250, 250) * k, -1.55, 1.55);
});
cv.addEventListener('mousedown', (e) => {
  if (!running) return;
  if (!document.pointerLockElement && noLock) lock();
  if (e.button === 0) {
    input.leftButton = true;
    game.hands.readyToHit();
  }
  if (e.button === 2 && !P.rag) {
    input.rightButton = true;
    game.aim.update();
    game.hands.use();
  }
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) input.leftButton = false;
  if (e.button === 2) input.rightButton = false;
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener(
  'wheel',
  (e) => {
    if (running) select(inventory.selected + (e.deltaY > 0 ? 1 : -1));
  },
  { passive: true },
);
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyE' && !e.repeat) {
    if (running) openBag();
    else if (bagOpen) play();
    return;
  }
  if (e.code === 'Escape') {
    if (running) pause();
    else if (bagOpen) {
      bagOpen = false;
      pause();
    }
    return;
  }
  if (!running) return;
  if (/^(Space|Arrow|Digit|Key|Tab|Shift|Slash|Quote)/.test(e.code)) e.preventDefault();
  input.keys[e.code] = true;
  if (e.repeat) return;
  if (e.code.startsWith('Digit')) select((+e.code[5] + 9) % 10);
  if (e.code === 'KeyF') survival.eat();
  if (e.code === 'Space') {
    if (options.freeMode && !P.rag && clock.time - (P.sp || -9) < 0.32) {
      P.fly = !P.fly;
      P.vy = 0;
      P.sp = -9;
    } else P.sp = clock.time;
  }
  if (e.code === 'KeyR' && !P.dead) {
    if (P.rag) ragdoll.stop();
    else ragdoll.start();
  }
  if (e.code === 'KeyV') {
    if (P.rag) P.ragCam3 = !P.ragCam3;
    else P.cam3 = !P.cam3;
  }
  if (e.code === 'KeyQ') game.hands.throwBlock();
});
addEventListener('keyup', (e) => {
  input.keys[e.code] = false;
});
addEventListener('blur', () => {
  clearInput();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    doSave();
    if (running) pause();
  }
});
addEventListener('pagehide', doSave);
function doSave() {
  if (!saveDirty && !save && !tips) return;
  fallingBlocks.settle();
  save = {
    seed: world.seed,
    e: world.exportEdits(),
    v: 4,
    inv: inventory.counts.map((v, i) =>
      craftingGrid.cells.reduce(
        (a, g) => a + (g && g.id === i && !options.freeMode ? g.count : 0),
        v,
      ),
    ),
    dur: inventory.usesLeft,
    goal: goals.completed,
    hot: inventory.hotbar.slice(),
    hp: P.hp,
    night: dayCycle.nights,
    day: dayCycle.time,
    p: [P.x, P.y, P.z, P.yaw, P.pitch],
  };
  writeStored(WORLD_KEY, save);
  saveDirty = false;
}

/* ---------- laço principal ---------- */
if (save) {
  world.importEdits(save.e);
  if (save.inv) {
    save.inv.forEach((v, i) => (inventory.counts[i] = v || 0));
  }
  if (save.v === 4) {
    goals.completed = save.goal || 0;
    inventory.usesLeft = save.dur || {};
    save.hot.forEach((v, i) => (inventory.hotbar[i] = v));
  } else {
    [1, 2, 3, 5, 17, 18, 7, 8, 9, 10].forEach(
      (v, i) => (inventory.hotbar[i] = inventory.counts[v] > 0 ? v : 0),
    );
    for (let t = 0; t < (save.tool || 0); t++) inventory.give(24 + t);
  }
  P.hp = save.hp || 20;
  dayCycle.nights = save.night || 0;
  dayCycle.time = save.day || 0.12;
  [P.x, P.y, P.z, P.yaw, P.pitch] = save.p;
  if (![P.x, P.y, P.z].every(isFinite)) respawn();
  limbs.snap();
} else {
  inventory.hotbar[9] = FRUIT;
  respawn();
}
let last = performance.now(),
  fps = 60,
  infoT = 0,
  saveT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (dt <= 0) dt = 0.001;
  fps += (1 / dt - fps) * 0.05;
  updateChunks(P.x, P.z, running ? 6 : 12);
  if (running) {
    stepGame(game, dt);
    showBoss();
    music.update(dayCycle.daylight);
    game.spawner.step(dt);
    saveT += dt;
    if (saveT > 12 && fallingBlocks.isIdle) {
      saveT = 0;
      if (saveDirty) doSave();
    }
    infoT -= dt;
    if (infoT < 0) {
      infoT = 0.3;
      $('info').textContent =
        `${Math.round(fps)} fps · ${dayCycle.daylight > 0.5 ? 'dia' : 'noite'}, ${dayCycle.hour}h · x ${Math.floor(P.x)} y ${Math.floor(P.y)} z ${Math.floor(P.z)}` +
        (goals.currentText && !options.freeMode ? `\nPróximo: ${goals.currentText}` : '');
      stats();
      goals.update();
    }
    const r = $('ring');
    r.setAttribute(
      'opacity',
      game.mining.progress > 0 && game.aim.block && game.aim.block.id !== BEDROCK ? 1 : 0,
    );
    r.setAttribute('stroke-dashoffset', 94.3 * (1 - clamp(game.mining.progress, 0, 1)));
  } else {
    clock.advance(dt);
    field.follow(P.x, P.y + 1, P.z);
    if (random() < dt * 1.2)
      field.push([P.x + random(-8, 8), P.y + random(-2, 2), P.z + random(-8, 8)], [0, -3, 0], 3, 2);
    field.step(Math.min(dt, 0.0168));
    if (!save && !tips) {
      P.yaw += dt * 0.05;
      P.pitch = -0.12;
    }
  }
  render(dt);
}
inventory.refresh();
requestAnimationFrame(frame);
