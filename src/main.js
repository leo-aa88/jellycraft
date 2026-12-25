/* ============================ JELLY CRAFT ============================
   Tudo em um arquivo, sem bibliotecas. WebGL2 + física de corpo mole:
   - o terreno é uma malha de massas e molas (campo de deslocamento 3D)
   - criaturas e blocos soltos são corpos moles por "shape matching"
   - o jogador é um ragdoll de 15 pontos, preso à pose até apertar R
======================================================================= */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp = (a, b, t) => a + (b - a) * t,
  rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const smooth = (a, b, x) => {
  x = clamp((x - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};

/* ---------- blocos ---------- */
const MORANGO = 1,
  CHOCO = 2,
  UVA = 3,
  MARACUJA = 4,
  CARAMELO = 5,
  FOLHAM = 6,
  INCOLOR = 7,
  LIMAO = 8,
  BOMBA = 9,
  LUZ = 10,
  CALDA = 11,
  BALA = 12,
  ACUCAR = 13,
  ALCACUZ = 14,
  MEL = 15,
  CHANTI = 16,
  PLACA = 17,
  TIJOLO = 18,
  JUJUBA = 20;
const B = [
  null,
  { n: 'Musgo Ferrugem', c: '#c4762f', t: 0.4 },
  { n: 'Argila Azul', c: '#4d5a74', t: 0.4 },
  { n: 'Basalto Mole', c: '#6d8580', t: 0.75 },
  { n: 'Areia Clara', c: '#d3bd98', t: 0.36 },
  { n: 'Tronco Prateado', c: '#b3a596', t: 0.75 },
  { n: 'Folha Rubra', c: '#b5382a', t: 0.18 },
  { n: 'Vidro Mole', c: '#cfe6e2', t: 0.25 },
  { n: 'Mola de Seiva', c: '#8fae3c', t: 0.4 },
  { n: 'Barril de Pressão', c: '#8c3f22', t: 0.4 },
  { n: 'Lanterna de Vaga-lumes', c: '#ffd27a', t: 0.3 },
  { n: 'Água', c: '#1f7f92', t: 9 },
  { n: 'Rocha Funda', c: '#23292e', t: 1e9 },
  { n: 'Cristal Azul', c: '#7fd0e8', t: 0.95 },
  { n: 'Betume', c: '#15161a', t: 0.85 },
  { n: 'Âmbar', c: '#f0a020', t: 1 },
  { n: 'Geada', c: '#cbd8dc', t: 0.34 },
  { n: 'Tábua Prateada', c: '#a98b6c', t: 0.55 },
  { n: 'Tijolo de Argila', c: '#6f7fa0', t: 0.8 },
  { n: 'Bancada', c: '#7d5f48', t: 0.6 },
  { n: 'Fruta Rubra', c: '#d8402c', t: 1 },
  { n: 'Vareta', c: '#a98b6c', t: 1 },
  null,
  null,
];
const TNAME = ['Picareta', 'Machado', 'Pá', 'Espada'],
  TMAT = ['de Tábua', 'de Basalto', 'de Âmbar'],
  TCOL = ['#a98b6c', '#6d8580', '#f0a020'],
  TDUR = [60, 150, 520];
for (let i = 0; i < 12; i++)
  B[24 + i] = { n: TNAME[(i / 3) | 0] + ' ' + TMAT[i % 3], c: TCOL[i % 3], t: 1 };
const BANCADA = 19,
  VARETA = 21,
  isBlock = (id) => id > 0 && id < 20,
  isTool = (id) => id >= 24;
const KIND = {
  1: 2,
  2: 2,
  4: 2,
  16: 2,
  3: 0,
  13: 0,
  14: 0,
  15: 0,
  18: 0,
  5: 1,
  17: 1,
  19: 1,
  8: 1,
  9: 1,
}; // qual ferramenta serve para cada bloco
const NEED = { [3]: 1, [18]: 1, [14]: 1, [13]: 2, [15]: 2 }; // nível mínimo da picareta para o bloco cair
const HOT = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const LT = { T: 5, P: 17, V: 21, A: 4, G: 2, U: 3, B: 14, C: 13, F: 6, M: 15 };
const RECIPES = [
  [17, 4, 'T'],
  [21, 4, 'P ', ' P'],
  [19, 1, 'TT', 'PP'],
  [18, 4, 'GG', 'GG'],
  [10, 6, 'VBV'],
  [7, 8, 'AAA', 'ACA', 'AAA'],
  [8, 2, 'FFF', 'F F', 'PPP'],
  [9, 2, 'PBP', 'PCP', 'PBP'],
];
'PUM'.split('').forEach((m, i) =>
  [
    ['MM ', 'MV ', '  V'],
    ['MMM', ' VM', 'V  '],
    ['  M', ' V ', 'V  '],
    ['  M', ' M ', 'V  '],
  ].forEach((p, t) => RECIPES.push([24 + t * 3 + i, 1, ...p.map((l) => l.replace(/M/g, m))])),
);
const RC = RECIPES.map(([o, q, ...p]) => ({
  o,
  q,
  p,
  w: p[0].length,
  h: p.length,
  c: p
    .join('')
    .split('')
    .map((c) => LT[c] || 0),
}));
const opaque = new Uint8Array(32),
  solid = new Uint8Array(32);
for (let i = 1; i < 20; i++) {
  solid[i] = i !== CALDA ? 1 : 0;
  opaque[i] = i !== CALDA && i !== INCOLOR ? 1 : 0;
}
const lin = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const COL = B.map((b) => (b ? lin(b.c) : [0, 0, 0]));

/* ---------- opções e salvamento ---------- */
const store = {
  get(k) {
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch (e) {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  },
};
const opt = Object.assign(
  { wob: 1, rd: 5, sens: 1, vol: 0.6, sh: true, inf: false, px: true, grav: 1 },
  store.get('jellycraft.opt'),
);
let save = store.get('jellycraft.world');
let seed = save ? save.seed : (Math.random() * 1e9) | 0;
let edits = new Map(); // chave do chunk -> Map(indice -> bloco)
const newInv = () => {
  const v = new Array(48).fill(0);
  v[JUJUBA] = 2;
  return v;
};
function give(id, n = 1) {
  inv[id] += n;
  if (isTool(id) && !dur[id]) dur[id] = TDUR[(id - 24) % 3];
  if (!HOT.includes(id)) {
    const e = HOT.indexOf(0);
    if (e >= 0) HOT[e] = id;
  }
  saveDirty = true;
}
let inv = newInv(),
  dur = {},
  goal = 0;

/* ---------- ruído ---------- */
function h2(x, z, s = 0) {
  let h =
    Math.imul(x | 0, 374761393) ^
    Math.imul(z | 0, 668265263) ^
    Math.imul((seed + s) | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function h3(x, y, z, s = 0) {
  return h2(x + Math.imul(y, 7919), z - Math.imul(y, 104729), s);
}
function n2(x, z, s) {
  const X = Math.floor(x),
    Z = Math.floor(z);
  let u = x - X,
    v = z - Z;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  return lerp(
    lerp(h2(X, Z, s), h2(X + 1, Z, s), u),
    lerp(h2(X, Z + 1, s), h2(X + 1, Z + 1, s), u),
    v,
  );
}
function n3(x, y, z, s) {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z);
  let u = x - X,
    w = y - Y,
    v = z - Z;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  w = w * w * (3 - 2 * w);
  const f = (k) =>
    lerp(
      lerp(h3(X, Y + k, Z, s), h3(X + 1, Y + k, Z, s), u),
      lerp(h3(X, Y + k, Z + 1, s), h3(X + 1, Y + k, Z + 1, s), u),
      v,
    );
  return lerp(f(0), f(1), w);
}
function terrainH(x, z) {
  const c = n2(x / 90, z / 90, 1) * 0.65 + n2(x / 38, z / 38, 2) * 0.35,
    hill = n2(x / 17, z / 17, 3),
    m = smooth(0.56, 0.82, n2(x / 70 + 40, z / 70 - 9, 4));
  return clamp(Math.floor(4 + c * 27 + hill * 4 + m * (12 + n2(x / 12, z / 12, 5) * 14)), 3, 56);
}

const biome = (x, z) => {
  const t = n2(x / 95 + 9, z / 95, 21) * 0.8 + n2(x / 30, z / 30, 22) * 0.2;
  return t < 0.36 ? 1 : t > 0.66 ? 2 : 0;
}; // 1 gelado, 2 deserto
/* ---------- mundo ---------- */
const CH = 64,
  SEA = 18,
  chunks = new Map();
const ckey = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
let lastK = -1,
  lastC = null;
function chunkAt(cx, cz) {
  const k = ckey(cx, cz);
  if (k === lastK) return lastC;
  let c = chunks.get(k);
  if (!c) {
    c = genChunk(cx, cz);
    chunks.set(k, c);
  }
  lastK = k;
  lastC = c;
  return c;
}
// árvore que nasce nesta coluna (ou null): h chão, th altura do tronco, r raio e cy centro da copa
function treeAt(wx, wz) {
  if (h2(wx, wz, 11) > 0.004 + 0.014 * smooth(0.5, 0.75, n2(wx / 40, wz / 40, 12))) return null;
  const h = terrainH(wx, wz);
  if (h <= SEA + 1 || h > 38 || biome(wx, wz) === 2 || n3(wx / 11, h / 8, wz / 11, 6) > 0.7)
    return null;
  const th = 4 + Math.floor(h2(wx, wz, 13) * 4);
  return { h, th, r: 1.9 + h2(wx, wz, 14) * 0.9, cy: h + th + 1 };
}
function genChunk(cx, cz) {
  const b = new Uint8Array(16 * 16 * CH),
    ox = cx * 16,
    oz = cz * 16;
  for (let z = 0; z < 16; z++)
    for (let x = 0; x < 16; x++) {
      const wx = ox + x,
        wz = oz + z,
        h = terrainH(wx, wz),
        bio = biome(wx, wz),
        beach = h <= SEA + 1 || (bio === 2 && h < 36),
        peak = h > 40 && bio !== 1;
      for (let y = 0; y <= Math.max(h, SEA); y++) {
        let id;
        if (y === 0) id = BALA;
        else if (y > h) id = CALDA;
        else if (y === h)
          id = beach ? MARACUJA : peak ? UVA : bio === 1 || h > 36 ? CHANTI : MORANGO;
        else if (y > h - 3) id = beach ? MARACUJA : peak ? UVA : CHOCO;
        else {
          id = UVA;
          const o = h3(wx >> 1, y >> 1, wz >> 1, 9);
          if (o < 0.05 && h3(wx, y, wz, 10) > 0.4)
            id =
              o < 0.007 && y < 16 ? MEL : o < 0.022 && y < 28 ? ACUCAR : o > 0.022 ? ALCACUZ : UVA;
        }
        if (y > 1 && y <= h && (h > SEA + 2 || y < h - 5)) {
          const v = n3(wx / 11, y / 8, wz / 11, 6);
          if (v > 0.7 && (y < h - 1 || n2(wx / 24, wz / 24, 8) > 0.6)) id = 0;
        }
        b[y * 256 + z * 16 + x] = id;
      }
    }
  for (let z = -3; z < 19; z++)
    for (let x = -3; x < 19; x++) {
      // árvores redondinhas
      const wx = ox + x,
        wz = oz + z,
        tr = treeAt(wx, wz);
      if (!tr) continue;
      const { h, th, r, cy } = tr;
      for (let dy = -3; dy <= 3; dy++)
        for (let dz = -3; dz <= 3; dz++)
          for (let dx = -3; dx <= 3; dx++) {
            if (dx * dx + dy * dy * 1.15 + dz * dz > r * r) continue;
            const X = x + dx,
              Z = z + dz,
              Y = cy + dy;
            if (X < 0 || Z < 0 || X > 15 || Z > 15 || Y >= CH) continue;
            const i = Y * 256 + Z * 16 + X;
            if (!b[i]) b[i] = FOLHAM;
          }
      if (x >= 0 && z >= 0 && x < 16 && z < 16)
        for (let y = 1; y <= th; y++) b[(h + y) * 256 + z * 16 + x] = CARAMELO;
    }
  const e = edits.get(cx + ',' + cz);
  if (e) {
    for (const [i, v] of e) b[i] = v;
    for (let z = 0; z < 16; z++)
      for (let x = 0; x < 16; x++) {
        const t = treeAt(ox + x, oz + z);
        if (!t) continue;
        let on = false;
        for (let y = 1; y <= t.h + t.th && !on; y++) on = b[y * 256 + z * 16 + x] === CARAMELO;
        if (!on) treeQ.push([ox + x, oz + z, 1]);
      }
  }
  return { cx, cz, b, light: null, dirty: true, o: null, t: null };
}
function getB(x, y, z) {
  if (y < 0) return BALA;
  if (y >= CH) return 0;
  return chunkAt(x >> 4, z >> 4).b[y * 256 + (z & 15) * 16 + (x & 15)];
}
const isSolid = (x, y, z) => solid[getB(x, y, z)];
function setB(x, y, z, id) {
  if (y < 0 || y >= CH) return;
  const cx = x >> 4,
    cz = z >> 4,
    c = chunkAt(cx, cz),
    i = y * 256 + (z & 15) * 16 + (x & 15);
  if (c.b[i] === CARAMELO && id !== CARAMELO) treeQ.push([x, z, 0.35]);
  c.b[i] = id;
  const k = cx + ',' + cz;
  let e = edits.get(k);
  if (!e) edits.set(k, (e = new Map()));
  e.set(i, id);
  saveDirty = true;
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const n = chunks.get(ckey(cx + dx, cz + dz));
      if (!n) continue;
      n.dirty = true;
      const lx = x & 15,
        lz = z & 15;
      if ((!dx || (dx < 0 ? lx < 1 : lx > 14)) && (!dz || (dz < 0 ? lz < 1 : lz > 14)))
        n.urgent = true;
    }
  for (let a = 0; a < 8; a++) countNode(x + (a & 1), y + ((a >> 1) & 1), z + (a >> 2));
  if (id === 0)
    for (const [a, b, d] of [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
      [0, 1, 0],
    ])
      if (getB(x + a, y + b, z + d) === CALDA) {
        flow.push([x, y, z, 0.12]);
        break;
      }
  wake(x, y, z);
}
/* ---------- gravidade dos blocos ----------
   grav 1: sem bloco embaixo, cai.  2: aguenta até 3 blocos de vão para o lado.  0: desligada */
const falls = [],
  gq = new Map();
let quiet = false;
const GROUND = new Set([1, 2, 3, 4, 12, 13, 14, 15, 16]); // terreno natural só cede por baixo; o resto também quando perde vizinho
function qg(x, y, z) {
  if (y < 1 || y >= CH) return;
  const k = x + ',' + y + ',' + z;
  if (!gq.has(k)) gq.set(k, [x, y, z, 0.09]);
}
function wake(x, y, z) {
  if (!opt.grav) return;
  qg(x, y, z);
  qg(x, y + 1, z);
  for (const [a, c] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const n = getB(x + a, y, z + c);
    if (solid[n] && !GROUND.has(n)) qg(x + a, y, z + c);
  }
}
function held3(x, y, z) {
  let f = [[x, z]];
  const seen = new Set([x + ',' + z]);
  for (let d = 0; d <= 3; d++) {
    const n = [];
    for (const [a, c] of f) {
      if (isSolid(a, y - 1, c)) return true;
      for (const [i, j] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const X = a + i,
          Z = c + j,
          k = X + ',' + Z;
        if (!seen.has(k) && isSolid(X, y, Z)) {
          seen.add(k);
          n.push([X, Z]);
        }
      }
    }
    f = n;
  }
  return false;
}
// folha que nasceu com a árvore fica presa na copa; folha colocada pelo jogador segue a regra normal
const canopy = (x, y, z) => {
  const e = edits.get((x >> 4) + ',' + (z >> 4));
  return !e || !e.has(y * 256 + (z & 15) * 16 + (x & 15));
};
const loose = (x, y, z) => {
  const id = getB(x, y, z);
  return (
    solid[id] &&
    id !== BALA &&
    !(id === FOLHAM && canopy(x, y, z)) &&
    !isSolid(x, y - 1, z) &&
    (opt.grav !== 2 || !held3(x, y, z))
  );
};
/* quando o último pedaço do tronco some, a copa se solta */
const treeQ = [];
function trunkLeft(x, z, t) {
  for (let y = 1; y <= t.h + t.th; y++) if (getB(x, y, z) === CARAMELO) return true;
  return falls.some((f) => f.x === x && f.z === z && f.ids.includes(CARAMELO));
}
const inBall = (t, dx, dy, dz) =>
  Math.abs(dx) < 4 &&
  Math.abs(dy) < 4 &&
  Math.abs(dz) < 4 &&
  dx * dx + dy * dy * 1.15 + dz * dz <= t.r * t.r;
function dropCanopy(x, z) {
  const t = treeAt(x, z);
  if (!t || trunkLeft(x, z, t)) return;
  const alive = [];
  for (let a = -6; a <= 6; a++)
    for (let b = -6; b <= 6; b++) {
      if (!a && !b) continue;
      const o = treeAt(x + a, z + b);
      if (o && trunkLeft(x + a, z + b, o)) alive.push([a, b, o]);
    }
  for (let dy = -3; dy <= 3; dy++)
    for (let dz = -3; dz <= 3; dz++)
      for (let dx = -3; dx <= 3; dx++) {
        const X = x + dx,
          Y = t.cy + dy,
          Z = z + dz;
        if (
          Y >= CH ||
          !inBall(t, dx, dy, dz) ||
          getB(X, Y, Z) !== FOLHAM ||
          !canopy(X, Y, Z) ||
          alive.some(([a, b, o]) => inBall(o, dx - a, Y - o.cy, dz - b))
        )
          continue; // folha dividida com árvore viva fica
        const k = (X >> 4) + ',' + (Z >> 4);
        let e = edits.get(k);
        if (!e) edits.set(k, (e = new Map()));
        e.set(Y * 256 + (Z & 15) * 16 + (X & 15), FOLHAM);
        saveDirty = true; // vira folha solta
        gq.set(X + ',' + Y + ',' + Z, [X, Y, Z, quiet ? 0 : 0.05 + h2(X, Z, 77) * 0.9]);
      }
}
function stepGrav(dt) {
  for (let n = treeQ.length; n--;) {
    const q = treeQ.shift();
    if ((q[2] -= dt) > 0) treeQ.push(q);
    else if (opt.grav) dropCanopy(q[0], q[1]);
  }
  if (gq.size) {
    const due = [];
    for (const [k, q] of gq)
      if ((q[3] -= dt) <= 0) {
        due.push(q);
        gq.delete(k);
      }
    due.sort((a, b) => a[1] - b[1]);
    for (const [x, y, z] of due) {
      if (!opt.grav || !loose(x, y, z)) continue;
      const ids = [];
      let Y = y;
      do {
        ids.push(getB(x, Y, z));
        setB(x, Y, z, 0);
        Y++;
      } while (Y < CH && loose(x, Y, z));
      falls.push({ x, z, y, v: 0, ids, hit: false });
    }
  }
  for (let k = falls.length - 1; k >= 0; k--) {
    const f = falls[k],
      wet = getB(f.x, Math.floor(f.y), f.z) === CALDA;
    f.v = Math.min(f.v + (wet ? 7 : GR) * dt, wet ? 4 : 30);
    const ny = f.y - f.v * dt,
      c = Math.floor(ny);
    if (!isSolid(f.x, c, f.z)) {
      f.y = ny;
      crush(f);
      continue;
    }
    falls.splice(k, 1);
    let Y = c + 1;
    for (const id of f.ids) {
      while (Y < CH && isSolid(f.x, Y, f.z)) Y++;
      if (Y < CH) setB(f.x, Y++, f.z, id);
    }
    eject(f, c + 1, Y);
    if (quiet) continue;
    poke(
      f.x + 0.5,
      c + 1,
      f.z + 0.5,
      0,
      -Math.min(f.v * 0.5, 8),
      0,
      Math.min(f.v * 0.14, 2.5),
      2.6,
    );
    if (Math.hypot(f.x - P.x, f.z - P.z) < 26 && T - landT > 0.05) {
      landT = T;
      sfx.land(clamp(f.v / 16, 0.15, 0.9));
    }
    if (f.v > 5) splat(f.x + 0.5, c + 1.1, f.z + 0.5, COL[f.ids[0]], 3, 3);
  }
}
let landT = 0;
const under = (f, x, z, m) => x > f.x - m && x < f.x + 1 + m && z > f.z - m && z < f.z + 1 + m;
function crush(f) {
  if (f.hit || quiet || f.v < 3) return; // bloco caindo em cima de você
  if (under(f, P.x, P.z, PW) && f.y < P.y + PH && f.y > P.y + 0.7) {
    f.hit = true;
    const v = f.v,
      leaf = f.ids[0] === FOLHAM;
    hurt(leaf ? 0 : Math.min(12, v * 0.45 + Math.min(f.ids.length, 6) * 0.5));
    if (!leaf && !P.rag && !P.dead) startRag(1.6);
    sfx.hit();
  }
  for (const b of bodies)
    if (
      b.kind === 'mob' &&
      under(f, b.c[0], b.c[2], 0.2) &&
      Math.abs(f.y - b.c[1]) < b.size * 0.6
    ) {
      f.hit = true;
      b.hp -= f.ids[0] === FOLHAM ? 0 : 3;
      b.kick(rnd(-4, 4), -3, rnd(-4, 4), 2);
    }
}
function sideOut(f, x, y, z, m) {
  let best = null,
    bd = 9;
  for (const [a, c] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    if (isSolid(f.x + a, Math.floor(y), f.z + c)) continue;
    const X = a ? (a > 0 ? f.x + 1 + m : f.x - m) : x,
      Z = c ? (c > 0 ? f.z + 1 + m : f.z - m) : z,
      d = Math.abs(X - x) + Math.abs(Z - z);
    if (d < bd) {
      bd = d;
      best = [X, Z];
    }
  }
  return best;
}
function eject(f, y0, y1) {
  // ninguém fica preso dentro do bloco que pousou
  const pts = (X, n) => {
    for (let i = 0; i < n * 3; i += 3)
      if (under(f, X[i], X[i + 2], 0) && X[i + 1] >= y0 && X[i + 1] < y1) {
        if (y1 - X[i + 1] < 0.6) {
          X[i + 1] = y1 + 0.03;
          continue;
        }
        const o = sideOut(f, X[i], X[i + 1], X[i + 2], 0.06);
        if (o) {
          X[i] = o[0];
          X[i + 2] = o[1];
        }
      }
  };
  if (P.rag) pts(RX, RN);
  else if (under(f, P.x, P.z, PW) && P.y < y1 && P.y + PH > y0) {
    if (y1 - P.y < 0.9 && !collides(P.x, y1 + 0.001, P.z)) {
      P.y = y1 + 0.001;
      P.vy = Math.max(P.vy, 0);
    } else
      out: for (let q = 0.35; q < 2.2; q += 0.3)
        for (let a = 0; a < 8; a++)
          for (const h of [0, 0.5, 1.01]) {
            const X = P.x + Math.cos(a * 0.785) * q,
              Z = P.z + Math.sin(a * 0.785) * q;
            if (!collides(X, P.y + h, Z)) {
              P.x = X;
              P.y += h;
              P.z = Z;
              break out;
            }
          }
  }
  for (const b of bodies)
    if (Math.abs(b.c[0] - f.x - 0.5) < 2 && Math.abs(b.c[2] - f.z - 0.5) < 2) pts(b.X, 8);
}
function settle() {
  if (!gq.size && !falls.length && !treeQ.length) return;
  quiet = true;
  for (let n = 0; n < 4000 && (gq.size || falls.length || treeQ.length); n++) stepGrav(0.03);
  quiet = false;
}
let saveDirty = false;
const flow = [];
function stepFlow(dt) {
  for (let n = Math.min(flow.length, 6); n--;) {
    const f = flow.shift();
    f[3] -= dt;
    if (f[3] > 0) {
      flow.push(f);
      continue;
    }
    const [x, y, z] = f;
    if (y > SEA || getB(x, y, z) !== 0 || flow.length > 300) continue;
    setB(x, y, z, CALDA);
    for (const [a, b, d] of [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
      [0, -1, 0],
    ])
      if (getB(x + a, y + b, z + d) === 0) flow.push([x + a, y + b, z + d, 0.15]);
  }
}

/* ---------- campo de gelatina: massas e molas em cada canto de bloco ---------- */
const NX = 40,
  NY = 32,
  NZ = 40,
  NN = NX * NY * NZ;
const D = new Float32Array(NN * 4),
  V = new Float32Array(NN * 3),
  CNT = new Uint8Array(NN);
const base = [0, -1e6, 0];
let fieldAwake = 0;
const mod = (a, n) => ((a % n) + n) % n;
const nidx = (x, y, z) => (mod(y, NY) * NZ + mod(z, NZ)) * NX + mod(x, NX);
const inWin = (x, y, z) =>
  x >= base[0] &&
  y >= base[1] &&
  z >= base[2] &&
  x < base[0] + NX &&
  y < base[1] + NY &&
  z < base[2] + NZ;
function countNode(x, y, z) {
  if (!inWin(x, y, z)) return;
  let c = 0;
  for (let a = 0; a < 8; a++) if (getB(x - (a & 1), y - ((a >> 1) & 1), z - (a >> 2))) c++;
  const i = nidx(x, y, z);
  CNT[i] = c;
  if (!c) {
    D[i * 4] = D[i * 4 + 1] = D[i * 4 + 2] = 0;
    V[i * 3] = V[i * 3 + 1] = V[i * 3 + 2] = 0;
  }
}
function resetNode(x, y, z) {
  const i = nidx(x, y, z);
  D[i * 4] = D[i * 4 + 1] = D[i * 4 + 2] = V[i * 3] = V[i * 3 + 1] = V[i * 3 + 2] = 0;
  countNode(x, y, z);
}
function moveField(px, py, pz) {
  const w = [Math.floor(px) - NX / 2, Math.floor(py) - NY / 2, Math.floor(pz) - NZ / 2],
    S = [NX, NY, NZ];
  if (Math.abs(w[0] - base[0]) + Math.abs(w[1] - base[1]) + Math.abs(w[2] - base[2]) > 14) {
    base[0] = w[0];
    base[1] = w[1];
    base[2] = w[2];
    for (let y = 0; y < NY; y++)
      for (let z = 0; z < NZ; z++)
        for (let x = 0; x < NX; x++) resetNode(base[0] + x, base[1] + y, base[2] + z);
    return;
  }
  for (let a = 0; a < 3; a++) {
    let g = 3;
    while (Math.abs(w[a] - base[a]) > 2 && g--) {
      const s = Math.sign(w[a] - base[a]);
      base[a] += s;
      const e = s > 0 ? base[a] + S[a] - 1 : base[a],
        u = (a + 1) % 3,
        v = (a + 2) % 3,
        p = [0, 0, 0];
      p[a] = e;
      for (let i = 0; i < S[u]; i++)
        for (let j = 0; j < S[v]; j++) {
          p[u] = base[u] + i;
          p[v] = base[v] + j;
          resetNode(p[0], p[1], p[2]);
        }
    }
  }
}
const KN = 165;
function stepField(dt) {
  if (fieldAwake <= 0) return;
  fieldAwake -= dt;
  const damp = Math.exp(-2.3 * dt),
    x0 = base[0],
    bx = new Int32Array(NX);
  for (let i = 0; i < NX; i++) bx[i] = mod(x0 + i, NX);
  const kn = KN * dt;
  for (let y = 1; y < NY - 1; y++) {
    const Y = mod(base[1] + y, NY) * NZ * NX,
      Yp = mod(base[1] + y + 1, NY) * NZ * NX,
      Ym = mod(base[1] + y - 1, NY) * NZ * NX;
    for (let z = 1; z < NZ - 1; z++) {
      const Z = mod(base[2] + z, NZ) * NX,
        Zp = mod(base[2] + z + 1, NZ) * NX,
        Zm = mod(base[2] + z - 1, NZ) * NX;
      for (let x = 1; x < NX - 1; x++) {
        const X = bx[x],
          i = Y + Z + X,
          c = CNT[i];
        if (!c) continue;
        const p = i * 4,
          dx = D[p],
          dy = D[p + 1],
          dz = D[p + 2],
          k = (26 + c * 12) * dt;
        let ax = 0,
          ay = 0,
          az = 0,
          j;
        if (CNT[(j = Y + Z + bx[x + 1])]) {
          j *= 4;
          ax += D[j] - dx;
          ay += D[j + 1] - dy;
          az += D[j + 2] - dz;
        }
        if (CNT[(j = Y + Z + bx[x - 1])]) {
          j *= 4;
          ax += D[j] - dx;
          ay += D[j + 1] - dy;
          az += D[j + 2] - dz;
        }
        if (CNT[(j = Y + Zp + X)]) {
          j *= 4;
          ax += D[j] - dx;
          ay += D[j + 1] - dy;
          az += D[j + 2] - dz;
        }
        if (CNT[(j = Y + Zm + X)]) {
          j *= 4;
          ax += D[j] - dx;
          ay += D[j + 1] - dy;
          az += D[j + 2] - dz;
        }
        if (CNT[(j = Yp + Z + X)]) {
          j *= 4;
          ax += D[j] - dx;
          ay += D[j + 1] - dy;
          az += D[j + 2] - dz;
        }
        if (CNT[(j = Ym + Z + X)]) {
          j *= 4;
          ax += D[j] - dx;
          ay += D[j + 1] - dy;
          az += D[j + 2] - dz;
        }
        const q = i * 3;
        V[q] = (V[q] + ax * kn - dx * k) * damp;
        V[q + 1] = (V[q + 1] + ay * kn - dy * k) * damp;
        V[q + 2] = (V[q + 2] + az * kn - dz * k) * damp;
      }
    }
  }
  for (let i = 0, p = 0, q = 0; i < NN; i++, p += 4, q += 3) {
    if (!CNT[i]) continue;
    for (let a = 0; a < 3; a++) {
      let d = D[p + a] + V[q + a] * dt;
      if (d > 0.62) {
        d = 0.62;
        V[q + a] *= -0.3;
      } else if (d < -0.62) {
        d = -0.62;
        V[q + a] *= -0.3;
      }
      D[p + a] = d;
    }
  }
}
function poke(x, y, z, fx, fy, fz, radial, r) {
  // empurrão suave na gelatina
  fieldAwake = 6;
  const w = opt.wob,
    r2 = r * r;
  for (let Y = Math.ceil(y - r); Y <= y + r; Y++)
    for (let Z = Math.ceil(z - r); Z <= z + r; Z++)
      for (let X = Math.ceil(x - r); X <= x + r; X++) {
        if (!inWin(X, Y, Z)) continue;
        const dx = X - x,
          dy = Y - y,
          dz = Z - z,
          d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= r2) continue;
        const i = nidx(X, Y, Z);
        if (!CNT[i]) continue;
        let f = 1 - d2 / r2;
        f = f * f * w;
        const l = (radial * f) / (Math.sqrt(d2) + 0.3),
          q = i * 3;
        V[q] += fx * f + dx * l;
        V[q + 1] += fy * f + dy * l;
        V[q + 2] += fz * f + dz * l;
      }
}
let T = 0;
function ambient(x, y, z, o) {
  const a = 0.032 * opt.wob;
  o[0] += a * Math.sin(T * 1.7 + y * 0.9 + z * 0.5);
  o[1] += a * Math.sin(T * 1.3 + x * 0.7 + z * 0.6);
  o[2] += a * Math.sin(T * 1.5 + y * 0.8 + x * 0.5);
}
function nodeDisp(X, Y, Z, o) {
  if (inWin(X, Y, Z)) {
    const p = nidx(X, Y, Z) * 4;
    o[0] += D[p];
    o[1] += D[p + 1];
    o[2] += D[p + 2];
  }
  ambient(X, Y, Z, o);
}
function sampleDisp(x, y, z) {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z),
    u = x - X,
    v = y - Y,
    w = z - Z,
    o = [0, 0, 0],
    t = [0, 0, 0];
  for (let a = 0; a < 8; a++) {
    const f = (a & 1 ? u : 1 - u) * (a & 2 ? v : 1 - v) * (a & 4 ? w : 1 - w);
    if (f < 1e-4) continue;
    t[0] = t[1] = t[2] = 0;
    nodeDisp(X + (a & 1), Y + ((a >> 1) & 1), Z + (a >> 2), t);
    o[0] += t[0] * f;
    o[1] += t[1] * f;
    o[2] += t[2] * f;
  }
  return o;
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
const v3 = (a) => 'vec3(' + a.map((v) => v.toFixed(4)).join(',') + ')';
const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler3D;precision highp sampler2DShadow;
`;
const COMMON = `
uniform vec3 uCam,uL,uLc,uAmb,uFogC;uniform float uFog,uT,uShOn,uPx;uniform sampler2DShadow uSh;uniform mat4 uSM;
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float shadow(vec3 w,vec3 n){if(uShOn<.5)return 1.;vec3 c=(uSM*vec4(w+n*.09,1.)).xyz*.5+.5;
 vec2 e=abs(c.xy-.5);float f=smoothstep(.42,.5,max(e.x,e.y));if(f>=1.||c.z>1.)return 1.;float s=0.,o=.8/1536.;
 s+=texture(uSh,vec3(c.xy+vec2(-o,-o),c.z));s+=texture(uSh,vec3(c.xy+vec2(o,-o),c.z));
 s+=texture(uSh,vec3(c.xy+vec2(-o,o),c.z));s+=texture(uSh,vec3(c.xy+vec2(o,o),c.z));return mix(s*.25,1.,f);}
vec3 jelly(vec3 col,vec3 N,vec3 P,float ao,float sky,float blk,float emi){
 vec3 Vw=uCam-P;float dist=length(Vw);Vw/=dist;float nl=dot(N,uL),nv=max(dot(N,Vw),0.);
 float sun=shadow(P,N)*smoothstep(.45,1.,sky);
 float wrap=clamp((nl+.4)/1.4,0.,1.);
 vec3 lit=uLc*wrap*sun+uAmb*(.72+.28*N.y)*sky*ao+vec3(1.,.72,.4)*blk*1.25+vec3(.035,.03,.05)*ao;
 float back=pow(clamp(dot(-Vw,uL)*.5+.5,0.,1.),4.);
 vec3 c=col*lit+col*uLc*back*.55*mix(.35,1.,sun)*sky;
 vec3 H=normalize(uL+Vw);float nh=max(dot(N,H),0.);
 c+=uLc*sun*(pow(nh,110.)*1.1+pow(nh,16.)*.09)*(uPx>.5?.3:1.);
 float fr=pow(1.-nv,3.);c+=(uAmb*.5+col*.3)*fr*sky*.7;c+=col*emi;
 return mix(c,uFogC,smoothstep(uFog*.55,uFog,dist));}
vec3 outc(vec3 c){c=c/(1.+c*.22)*1.1;return pow(max(c,0.),vec3(1./2.2));}
`;
const DISP = `
uniform sampler3D uField;uniform ivec3 uBase;uniform float uT2,uWob;const ivec3 NF=ivec3(${NX},${NY},${NZ});
vec3 disp(ivec3 n){vec3 p=vec3(n),d=.032*uWob*vec3(sin(uT2*1.7+p.y*.9+p.z*.5),sin(uT2*1.3+p.x*.7+p.z*.6),sin(uT2*1.5+p.y*.8+p.x*.5));
 ivec3 r=n-uBase;if(all(greaterThanEqual(r,ivec3(0)))&&all(lessThan(r,NF)))d+=texelFetch(uField,(((n%NF)+NF)%NF).xzy,0).xyz;return d;}
`;
const TVS =
  HEAD +
  DISP +
  `
layout(location=0)in uvec4 a0;layout(location=1)in uvec4 a1;layout(location=2)in uvec4 a2;
uniform mat4 uVP;uniform ivec3 uOrg;
out vec3 vW,vR;out vec2 vUv;out vec3 vLt;flat out uint vF,vB,vE;
void main(){ivec3 n=uOrg+ivec3(a0.xyz);vec3 p=vec3(n);vR=p;vF=a0.w&7u;uint c=a0.w>>3;
 vUv=vec2((c==1u||c==2u)?1.:0.,c>=2u?1.:0.);p+=disp(n);
 if(a2.y>0u)p.y+=-.13+.045*sin(uT2*1.9+vR.x*1.1)+.045*sin(uT2*1.5+vR.z*1.3);
 vB=a1.x;vE=a2.x;vLt=vec3(float(a1.y)/3.,float(a1.z)/224.,float(a1.w)/224.);vW=p;gl_Position=uVP*vec4(p,1.);}`;
const TFS =
  HEAD +
  COMMON +
  `
in vec3 vW,vR;in vec2 vUv;in vec3 vLt;flat in uint vF,vB,vE;out vec4 o;
const vec3 C[${COL.length}]=vec3[${COL.length}](${COL.map(v3).join(',')});
void main(){
 int ax=int(vF>>1u);float sg=(vF&1u)==0u?1.:-1.;
 vec3 Tn=vec3(0),Bn=vec3(0);Tn[(ax+1)%3]=1.;Bn[(ax+2)%3]=1.;
 vec3 N=normalize(cross(dFdx(vW),dFdy(vW)));vec3 Vw=normalize(uCam-vW);if(dot(N,Vw)<0.)N=-N;
 float dist=length(uCam-vW),near=1.-smoothstep(28.,60.,dist);
 bool px=uPx>.5;const float G=12.;
 vec3 R=vR;R[ax]-=sg*.46;vec3 tx=floor(R*G);vec2 U=vUv;
 if(px){R=(tx+.5)/G;U=(floor(clamp(vUv,0.,.9999)*G)+.5)/G;}
 vec2 p=vUv*2.-1.,pp=U*2.-1.;
 vec2 e=vec2(p.x<0.?float(vE&1u):float((vE>>1u)&1u),p.y<0.?float((vE>>2u)&1u):float((vE>>3u)&1u));
 vec2 bv=smoothstep(.62,1.,abs(p))*sign(p)*mix(vec2(.2),vec2(1.),e)*near*(px?.4:1.);
 bool wat=vB==11u;if(wat)bv*=0.;
 N=normalize(N+Tn*bv.x+Bn*bv.y);
 vec3 cell=floor(vR-vec3(ax==0,ax==1,ax==2)*sg*.5);
 vec3 col=C[vB];float emi=0.,al=1.;
 float up=ax==0?U.x:U.y;float along=ax==0?R.z:R.x;
 if(vB==1u||vB==16u){vec3 g=C[2];if(ax==1){if(sg<0.)col=g;}else{float d=.62+.1*sin(along*6.283)+.09*sin(along*12.566+cell.x*2.+cell.z);col=mix(g,col,(px?step(d,up):smoothstep(d-.03,d+.03,up)));}
  float nn=sin(R.x*.21)*sin(R.z*.17+1.);if(vB==1u&&(ax==1||up>.5))col=mix(col,col*vec3(.62,1.05,.7),.4+.35*nn);}
 if(vB==6u)col=mix(col,vec3(.72,.3,.03),.35+.35*sin(R.x*.13+2.)*sin(R.z*.11));
 if(vB==5u){float s=ax==1?length(pp)*4.:along*4.+sin(R.y*2.)*.3;col*=.82+.3*smoothstep(.2,.8,.5+.5*sin(s*3.1416));}
 if(vB==9u){if(ax!=1)col=mix(col,vec3(.95),smoothstep(.02,.0,abs(up-.5-.05*sin(along*12.566))-.1));else col=mix(col,vec3(.9),smoothstep(.32,.28,length(pp)));}
 if(vB==8u){float s=length(pp);col=mix(col,vec3(.75,.7,.3),smoothstep(.08,.0,abs(s-.6)-.06)*.8);}
 if(vB==10u){emi=1.1+.35*sin(uT*3.+cell.x+cell.z*2.);}
 if(vB>=13u&&vB<=15u){float d=min(min(length(pp-vec2(-.38,.34))-.3,length(pp-vec2(.42,.1))-.24),length(pp-vec2(-.1,-.48))-.27)+.04*sin(pp.x*9.+pp.y*7.);float k=smoothstep(.05,-.03,d);emi=k*(vB==13u?.5:vB==15u?.3:0.);col=mix(C[3],col*(1.+.6*smoothstep(-.1,-.25,d)),k);}
 if(vB==17u){float s=fract(up*3.);col*=mix(.68,1.,px?step(.2,s):smoothstep(.0,.1,s)*smoothstep(1.,.9,s));col*=.94+.12*sin(along*5.+floor(up*3.)*2.);}
 if(vB==19u){float b=max(abs(pp.x),abs(pp.y));if(ax==1)col=mix(b>.8?C[14]*2.:C[17],C[3],step(abs(abs(pp.x)-abs(pp.y)),.12)*step(b,.7));else col=up>.74?C[17]:mix(col,C[14]*2.,step(.72,abs(pp.x)));}
 if(vB==18u){float w=floor(up*3.),s=fract(up*3.),q=fract(along*1.5+w*.5);col*=mix(.58,1.,px?step(.2,s)*step(.1,q):smoothstep(0.,.1,s)*smoothstep(1.,.9,s)*smoothstep(0.,.06,q)*smoothstep(1.,.94,q));}
 float m=max(abs(p.x),abs(p.y));
 if(px){float a=h13(tx+17.),b=h13(floor(tx/vec3(3.,2.,3.))+5.);float t=floor((a*.65+b*.35)*5.)/4.;
  col*=mix(1.,.8+.36*t,near*(vB==10u?.3:wat?.45:1.));
  if(vB==1u&&ax==1&&sg>0.&&a>.975)col=mix(col,h13(tx+2.)>.5?vec3(.85,.55,.12):vec3(.45,.05,.03),near);   // folhinhas caídas
  if(vB==2u&&a>.95)col*=mix(1.,1.7,near);
  if(vB==6u&&a<.16)col*=mix(1.,.6,near);
  if(vB==3u&&b>.72)col*=mix(1.,.82,near);}
 if(!wat&&!px){col*=mix(.88,1.22,m*m*m*near);
  vec3 q=(vR-Vw*.42)*2.3,ci=floor(q),f=fract(q)-.5;float r=.08+.22*h13(ci+7.);f+=(vec3(h13(ci),h13(ci+3.1),h13(ci+5.7))-.5)*.4;
  float l=length(f);float bub=h13(ci+11.)>.55?1.:0.;col*=1.+bub*near*(.42*smoothstep(r,r*.55,l)-.12*smoothstep(r*.6,r*.2,l));}
 float fr=pow(1.-max(dot(N,Vw),0.),3.);
 if(vB==7u){al=.3+.6*fr+.35*smoothstep(.8,1.,m);}
 if(wat){N=normalize(N+.12*vec3(sin(vR.x*2.3+uT*1.6)+sin(vR.z*3.1-uT),0.,cos(vR.z*2.1+uT*1.3)+sin(vR.x*2.9+uT*.7)));al=.7+.28*fr;}
 float ao=mix(.42,1.,vLt.x);
 o=vec4(outc(jelly(col,N,vW,ao,vLt.y,vLt.z,emi)),al);}`;
const EVS =
  HEAD +
  `
layout(location=0)in vec3 a0;layout(location=1)in vec3 a1;uniform mat4 uVP;uniform vec3 uC[8];uniform vec3 uA,uB;out vec3 vW,vN,vP;
void main(){vec3 p=uA+a0*uB;vP=p;vec3 u=p,w=1.-p;
 vec3 x00=mix(uC[0],uC[1],u.x),x10=mix(uC[2],uC[3],u.x),x01=mix(uC[4],uC[5],u.x),x11=mix(uC[6],uC[7],u.x);
 vec3 y0=mix(x00,x10,u.y),y1=mix(x01,x11,u.y);vW=mix(y0,y1,u.z);
 vec3 dz=y1-y0,dy=mix(x10-x00,x11-x01,u.z);
 vec3 dx=mix(mix(uC[1]-uC[0],uC[3]-uC[2],u.y),mix(uC[5]-uC[4],uC[7]-uC[6],u.y),u.z);
 vec3 n=a1/uB;vN=n.x*cross(dy,dz)+n.y*cross(dz,dx)+n.z*cross(dx,dy);gl_Position=uVP*vec4(vW,1.);}`;
const EFS =
  HEAD +
  COMMON +
  `
in vec3 vW,vN,vP;uniform vec3 uCol;uniform vec4 uMat;out vec4 o; // uMat: luz do céu, luz de bloco, brilho, bolhas
void main(){vec3 N=normalize(vN),Vw=normalize(uCam-vW);if(dot(N,Vw)<0.)N=-N;vec3 col=uCol;
 if(uMat.w>0.&&uPx>.5){col*=.84+.3*floor(h13(floor(vP*9.+.37)+3.)*4.)/3.;}
 else if(uMat.w>0.){vec3 q=vP*3.2-Vw*.3,ci=floor(q),f=fract(q)-.5;float r=.12+.2*h13(ci+4.),l=length(f);
  col*=1.+uMat.w*(h13(ci+9.)>.5?1.:0.)*.4*smoothstep(r,r*.5,l);col*=.85+.4*pow(1.-max(dot(N,Vw),0.),2.);}
 o=vec4(outc(jelly(col,N,vW,1.,uMat.x,uMat.y,uMat.z)),1.);}`;
const SFS = HEAD + `void main(){}`;
const KVS =
  HEAD +
  `out vec2 p;void main(){p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,1.,1.);}`;
const KFS =
  HEAD +
  `in vec2 p;out vec4 o;uniform vec3 uR,uU,uF,uTop,uHor,uSun;uniform float uT,uNight;uniform vec2 uCamXZ;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 d=normalize(uF+p.x*uR+p.y*uU);float y=d.y;vec3 c=mix(uHor,uTop,pow(clamp(y,0.,1.),.55));
 float s=dot(d,uSun);float w=.0016*sin(uT*3.+atan(d.y-uSun.y,d.x-uSun.x+d.z-uSun.z)*3.);
 c+=vec3(1.,.6,.25)*pow(max(s,0.),12.)*.28*(1.-uNight);c=mix(c,vec3(2.2,1.7,.8),smoothstep(.9945,.9957,s+w));
 float m=dot(d,-uSun);c=mix(c,vec3(.75,1.1,1.05),smoothstep(.9965,.9972,m+w));
 if(uNight>.01&&y>0.){vec2 q=d.xz/(y+.35)*70.;vec2 i=floor(q);float k=h(i);if(k>.965)c+=uNight*smoothstep(.35,.0,length(fract(q)-.5))*(.5+.5*sin(uT*2.+k*900.))*vec3(1.,.95,.8);}
 if(y>.03){vec2 q=(d.xz/y*3.+uCamXZ*.012)*.55+uT*.015;float f=n(q)*.62+n(q*2.1+4.)*.28+n(q*4.3)*.1;float a=smoothstep(.55,.62,f);
  vec3 cc=mix(uHor*1.05+.12*(1.-uNight),uTop,.12+.35*smoothstep(.6,.85,f));c=mix(c,cc,a*smoothstep(.03,.22,y)*.85);}
 c=c/(1.+c*.22)*1.1;o=vec4(pow(c,vec3(1./2.2)),1.);}`;
const LVS =
  HEAD + `layout(location=0)in vec3 a0;uniform mat4 uVP;void main(){gl_Position=uVP*vec4(a0,1.);}`;
const LFS = HEAD + `out vec4 o;uniform vec4 uCol;void main(){o=uCol;}`;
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
const pT = prog(TVS, TFS),
  pTS = prog(TVS, SFS),
  pE = prog(EVS, EFS),
  pES = prog(EVS, SFS),
  pK = prog(KVS, KFS),
  pL = prog(LVS, LFS);
// textura do campo
const fTex = gl.createTexture();
gl.activeTexture(gl.TEXTURE0);
gl.bindTexture(gl.TEXTURE_3D, fTex);
gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, NX, NZ, NY, 0, gl.RGBA, gl.FLOAT, null);
for (const [k, v] of [
  [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
  [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
  [gl.TEXTURE_WRAP_S, gl.REPEAT],
  [gl.TEXTURE_WRAP_T, gl.REPEAT],
  [gl.TEXTURE_WRAP_R, gl.REPEAT],
])
  gl.texParameteri(gl.TEXTURE_3D, k, v);
// mapa de sombra
const SHN = 1536,
  sTex = gl.createTexture();
gl.activeTexture(gl.TEXTURE1);
gl.bindTexture(gl.TEXTURE_2D, sTex);
gl.texImage2D(
  gl.TEXTURE_2D,
  0,
  gl.DEPTH_COMPONENT24,
  SHN,
  SHN,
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
const MAXQ = 52000,
  qIdx = gl.createBuffer();
{
  const a = new Uint32Array(MAXQ * 6);
  for (let i = 0; i < MAXQ; i++)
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
const S = 32,
  PA = new Uint8Array(S * S * CH),
  LS = new Uint8Array(S * S * CH),
  LB = new Uint8Array(S * S * CH),
  QU = new Int32Array(S * S * CH * 2),
  HM = new Int16Array(S * S);
const bufO = new Uint8Array(MAXQ * 48),
  bufT = new Uint8Array(12000 * 48);
const ADX = [1, S * S, S];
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
function spread(L, qn) {
  let qh = 0;
  while (qh < qn) {
    const i = QU[qh++],
      l = L[i] - 1;
    if (l <= 0) continue;
    const x = i % S,
      z = ((i / S) | 0) % S,
      y = (i / (S * S)) | 0;
    if (x > 0 && !opaque[PA[i - 1]] && L[i - 1] < l) {
      L[i - 1] = l;
      QU[qn++] = i - 1;
    }
    if (x < S - 1 && !opaque[PA[i + 1]] && L[i + 1] < l) {
      L[i + 1] = l;
      QU[qn++] = i + 1;
    }
    if (z > 0 && !opaque[PA[i - S]] && L[i - S] < l) {
      L[i - S] = l;
      QU[qn++] = i - S;
    }
    if (z < S - 1 && !opaque[PA[i + S]] && L[i + S] < l) {
      L[i + S] = l;
      QU[qn++] = i + S;
    }
    if (y > 0 && !opaque[PA[i - S * S]] && L[i - S * S] < l) {
      L[i - S * S] = l;
      QU[qn++] = i - S * S;
    }
    if (y < CH - 1 && !opaque[PA[i + S * S]] && L[i + S * S] < l) {
      L[i + S * S] = l;
      QU[qn++] = i + S * S;
    }
    if (qn > QU.length - 8) break;
  }
}
function meshChunk(c) {
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const s = chunkAt(c.cx + dx, c.cz + dz).b;
      const x0 = dx < 0 ? 8 : 0,
        x1 = dx > 0 ? 8 : 16,
        z0 = dz < 0 ? 8 : 0,
        z1 = dz > 0 ? 8 : 16;
      for (let y = 0; y < CH; y++)
        for (let z = z0; z < z1; z++) {
          let i = y * S * S + (z + dz * 16 + 8) * S + x0 + dx * 16 + 8,
            j = y * 256 + z * 16 + x0;
          for (let x = x0; x < x1; x++) PA[i++] = s[j++];
        }
    }
  LS.fill(0);
  LB.fill(0);
  let qn = 0;
  for (let i = 0; i < S * S; i++) {
    let y = CH - 1;
    while (y >= 0 && !opaque[PA[y * S * S + i]]) {
      LS[y * S * S + i] = 8;
      y--;
    }
    HM[i] = y + 1;
  }
  for (let z = 1; z < S - 1; z++)
    for (let x = 1; x < S - 1; x++) {
      const i = z * S + x,
        m = Math.max(HM[i - 1], HM[i + 1], HM[i - S], HM[i + S]);
      for (let y = HM[i]; y < m; y++) QU[qn++] = y * S * S + i;
    }
  spread(LS, qn);
  qn = 0;
  for (let i = 0; i < PA.length; i++)
    if (PA[i] === LUZ) {
      LB[i] = 9;
      QU[qn++] = i;
    } else if (PA[i] === ACUCAR) {
      LB[i] = 5;
      QU[qn++] = i;
    }
  if (qn) spread(LB, qn);
  const lt = c.light || (c.light = new Uint8Array(256 * CH));
  let no = 0,
    nt = 0;
  for (let y = 0; y < CH; y++)
    for (let z = 0; z < 16; z++)
      for (let x = 0; x < 16; x++) {
        const i = y * S * S + (z + 8) * S + x + 8,
          id = PA[i];
        lt[y * 256 + z * 16 + x] = LS[i] * 16 + LB[i];
        if (!id) continue;
        const tr = !opaque[id];
        for (let f = 0; f < 6; f++) {
          const d = f >> 1,
            sg = f & 1 ? -1 : 1;
          if (d === 1 && (sg < 0 ? y === 0 : y === CH - 1)) continue;
          const N = i + ADX[d] * sg,
            nb = PA[N];
          if (opaque[nb] || nb === id) continue;
          if (id === CALDA && nb !== 0) continue;
          const u = (d + 1) % 3,
            v = (d + 2) % 3,
            U = ADX[u],
            W = ADX[v];
          let em = 0;
          const ok = (j) => (j >= 0 && j < PA.length ? opaque[PA[j]] : 0);
          if (!ok(i - U)) em |= 1;
          if (!ok(i + U)) em |= 2;
          if (!ok(i - W)) em |= 4;
          if (!ok(i + W)) em |= 8;
          const buf = tr ? bufT : bufO,
            q = tr ? nt : no;
          if (q >= (tr ? 12000 : MAXQ)) continue;
          const aos = [0, 0, 0, 0],
            sk = [0, 0, 0, 0],
            bl = [0, 0, 0, 0];
          for (let k = 0; k < 4; k++) {
            const cu = k === 1 || k === 2 ? 1 : -1,
              cw = k >= 2 ? 1 : -1;
            const a = N + U * cu,
              b = N + W * cw,
              e = a + W * cw,
              oa = ok(a),
              ob = ok(b),
              oe = ok(e);
            aos[k] = oa && ob ? 0 : 3 - oa - ob - oe;
            let s = LS[N],
              g = LB[N],
              m = 1;
            if (!oa) {
              s += LS[a] || 0;
              g += LB[a] || 0;
              m++;
            }
            if (!ob) {
              s += LS[b] || 0;
              g += LB[b] || 0;
              m++;
            }
            if (!oe && !(oa && ob)) {
              s += LS[e] || 0;
              g += LB[e] || 0;
              m++;
            }
            sk[k] = (s / m) * 28;
            bl[k] = Math.min(224, (g / m) * 24);
          }
          const flip = aos[0] + aos[2] < aos[1] + aos[3] ? 1 : 0;
          for (let k = 0; k < 4; k++) {
            let c4 = (k + flip) & 3;
            if (sg < 0) c4 = (4 - c4 + (flip ? 2 : 0)) & 3;
            const p = [x, y, z];
            if (sg > 0) p[d]++;
            if (c4 === 1 || c4 === 2) p[u]++;
            if (c4 >= 2) p[v]++;
            const low = id === CALDA && PA[i + S * S] !== CALDA && p[1] === y + 1 ? 1 : 0;
            let o = (q * 4 + k) * 12;
            buf[o] = p[0];
            buf[o + 1] = p[1];
            buf[o + 2] = p[2];
            buf[o + 3] = f | (c4 << 3);
            buf[o + 4] = id;
            buf[o + 5] = aos[c4];
            buf[o + 6] = sk[c4];
            buf[o + 7] = bl[c4];
            buf[o + 8] = em;
            buf[o + 9] = low;
            buf[o + 10] = buf[o + 11] = 0;
          }
          if (tr) nt++;
          else no++;
        }
      }
  c.o = upload(c.o, bufO, no);
  c.t = upload(c.t, bufT, nt);
  c.dirty = c.urgent = false;
}
function lightAt(x, y, z) {
  const X = Math.floor(x),
    Y = clamp(Math.floor(y), 0, CH - 1),
    Z = Math.floor(z),
    c = chunks.get(ckey(X >> 4, Z >> 4));
  if (!c || !c.light) return [1, 0];
  if (y >= CH) return [1, 0];
  const l = c.light[Y * 256 + (Z & 15) * 16 + (X & 15)];
  return [(l >> 4) / 8, (l & 15) / 9];
}
let ring = [],
  ringRd = 0;
function updateChunks(px, pz, budget) {
  if (ringRd !== opt.rd) {
    ringRd = opt.rd;
    ring = [];
    const r = opt.rd;
    for (let z = -r; z <= r; z++)
      for (let x = -r; x <= r; x++) if (x * x + z * z <= (r + 0.5) * (r + 0.5)) ring.push([x, z]);
    ring.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
  }
  const cx = Math.floor(px) >> 4,
    cz = Math.floor(pz) >> 4,
    t0 = performance.now();
  let left = 0;
  for (const c of chunks.values()) if (c.urgent && c.light) meshChunk(c);
  for (const [x, z] of ring) {
    const c = chunks.get(ckey(cx + x, cz + z));
    if (c && !c.dirty) continue;
    if (performance.now() - t0 < budget) meshChunk(chunkAt(cx + x, cz + z));
    else left++;
  }
  for (const [k, c] of chunks)
    if (Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz)) > opt.rd + 3) {
      upload(c.o, null, 0);
      upload(c.t, null, 0);
      chunks.delete(k);
      lastK = -1;
    }
  return left;
}

/* ---------- som ---------- */
let AC = null,
  master,
  noiseBuf;
function initAudio() {
  if (AC) {
    AC.resume();
    return;
  }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain();
    master.gain.value = opt.vol;
    const cmp = AC.createDynamicsCompressor();
    master.connect(cmp).connect(AC.destination);
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) {
    AC = null;
  }
}
function tone(f0, f1, len, vol, type = 'sine', wob = 0, when = 0) {
  if (!AC) return;
  const t = AC.currentTime + when,
    o = AC.createOscillator(),
    g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + len);
  if (wob) {
    const l = AC.createOscillator(),
      lg = AC.createGain();
    l.frequency.value = wob;
    lg.gain.value = f0 * 0.18;
    l.connect(lg).connect(o.frequency);
    l.start(t);
    l.stop(t + len);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + len + 0.02);
}
function squish(vol = 0.3, f = 700, len = 0.14) {
  if (!AC) return;
  const t = AC.currentTime,
    s = AC.createBufferSource(),
    b = AC.createBiquadFilter(),
    g = AC.createGain();
  s.buffer = noiseBuf;
  b.type = 'bandpass';
  b.Q.value = 3;
  b.frequency.setValueAtTime(f * rnd(0.8, 1.25), t);
  b.frequency.exponentialRampToValueAtTime(f * 0.35, t + len);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(b).connect(g).connect(master);
  s.start(t, rnd(0.7));
  s.stop(t + len);
}
const sfx = {
  step() {
    squish(0.16, 520, 0.1);
  },
  jump() {
    tone(190, 420, 0.16, 0.12);
  },
  land(v) {
    squish(0.3 * v, 420, 0.2);
    tone(150, 70, 0.22, 0.22 * v, 'sine', 14);
  },
  pop() {
    squish(0.4, 1100, 0.12);
    tone(300, 760, 0.11, 0.2);
  },
  place() {
    squish(0.35, 600, 0.13);
    tone(420, 210, 0.14, 0.18);
  },
  boing() {
    tone(170, 520, 0.38, 0.26, 'triangle', 19);
  },
  hit() {
    squish(0.4, 850, 0.13);
    tone(520, 260, 0.2, 0.14, 'triangle', 24);
  },
  get() {
    tone(620, 1150, 0.09, 0.09);
  },
  craft() {
    [523, 659, 784].forEach((f, i) => tone(f, f * 1.01, 0.18, 0.12, 'triangle', 0, i * 0.07));
  },
  rag() {
    tone(480, 90, 0.55, 0.22, 'triangle', 11);
    squish(0.4, 500, 0.3);
  },
  ouch() {
    tone(330, 120, 0.25, 0.3, 'triangle', 28);
    squish(0.5, 700, 0.15);
  },
  up() {
    tone(120, 520, 0.3, 0.18, 'triangle', 16);
  },
  fuse() {
    squish(0.3, 3800, 0.5);
  },
  boom() {
    squish(1.3, 320, 0.9);
    tone(120, 32, 0.9, 0.8, 'sine', 7);
    tone(700, 120, 0.4, 0.2, 'triangle', 20);
  },
};
let nextNote = 0;
const SCALE = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3];
function music() {
  if (!AC || AC.currentTime < nextNote) return;
  nextNote = AC.currentTime + rnd(0.35, 1.9);
  const f = SCALE[rnd(7) | 0] * (dayF < 0.3 ? 0.5 : 1);
  tone(f, f * 0.997, 1.6, 0.035, 'triangle', 4.5);
  if (rnd() < 0.3) tone(f * 1.5, f * 1.496, 1.8, 0.022, 'sine', 5, 0.12);
}

/* ---------- física de pontos e corpos moles ---------- */
const GR = 23;
const inWater = (x, y, z) => getB(Math.floor(x), Math.floor(y), Math.floor(z)) === CALDA;
// move um ponto respeitando os blocos; devolve máscara dos eixos que bateram
function movePt(X, U, i, dt, r, rest, fric) {
  let hit = 0;
  if (isSolid(Math.floor(X[i]), Math.floor(X[i + 1]), Math.floor(X[i + 2]))) {
    X[i + 1] += Math.min(0.12, 8 * dt);
    U[i + 1] = Math.max(U[i + 1], 1);
    return 2;
  }
  for (let k = 0; k < 3; k++) {
    const a = k === 0 ? 1 : k === 1 ? 0 : 2;
    let d = clamp(U[i + a] * dt, -0.8, 0.8);
    if (!d) continue;
    const s = d > 0 ? 1 : -1,
      n = X[i + a] + d,
      e = Math.floor(n + s * r);
    const c = [Math.floor(X[i]), Math.floor(X[i + 1]), Math.floor(X[i + 2])];
    c[a] = e;
    if (isSolid(c[0], c[1], c[2])) {
      const lim = s > 0 ? e - r - 0.001 : e + 1 + r + 0.001;
      X[i + a] =
        s > 0
          ? Math.min(X[i + a], Math.max(lim, X[i + a] - 0.05))
          : Math.max(X[i + a], Math.min(lim, X[i + a] + 0.05));
      const sp = Math.abs(U[i + a]);
      U[i + a] = sp > 1.2 ? -U[i + a] * rest : 0;
      const f = Math.exp(-fric * dt);
      for (let b = 0; b < 3; b++) if (b !== a) U[i + b] *= f;
      hit |= 1 << a;
      if (sp > 4) impact(c, a, s, sp);
    } else X[i + a] = n;
  }
  return hit;
}
let impacts = 0;
function impact(c, a, s, sp) {
  if (impacts++ > 14) return;
  const f = [0, 0, 0];
  f[a] = s * Math.min(sp * 0.22, 3);
  poke(c[0] + 0.5, c[1] + 0.5, c[2] + 0.5, f[0], f[1], f[2], 0, 1.7);
}
const bodies = [];
class Body {
  constructor(kind, x, y, z, size, id, taper = 0) {
    this.kind = kind;
    this.id = id;
    this.size = size;
    this.X = new Float32Array(24);
    this.V = new Float32Array(24);
    this.Q = new Float32Array(24);
    this.rot = [0, 0, 0, 1];
    this.age = 0;
    this.c = [x, y, z];
    this.vc = [0, 0, 0];
    this.ground = 0;
    this.off = [0, 0, 0];
    this.head = rnd(6.28);
    this.think = rnd(2);
    this.fuse = 0;
    this.hp = 5;
    this.foe = false;
    this.blink = rnd(4);
    for (let i = 0; i < 8; i++) {
      const t = (i >> 1) & 1 ? 1 - taper : 1 + taper * 0.3;
      this.Q[i * 3] = ((i & 1) - 0.5) * size * t;
      this.Q[i * 3 + 1] = (((i >> 1) & 1) - 0.5) * size;
      this.Q[i * 3 + 2] = ((i >> 2) - 0.5) * size * t;
    }
    if (kind === 'mob') {
      const h = this.head / 2;
      this.rot = [0, Math.sin(h), 0, Math.cos(h)];
    }
    for (let i = 0; i < 8; i++) {
      const g = qrot(this.rot, this.Q[i * 3], this.Q[i * 3 + 1], this.Q[i * 3 + 2]);
      for (let a = 0; a < 3; a++) this.X[i * 3 + a] = this.c[a] + g[a];
    }
  }
  kick(vx, vy, vz, spin = 0) {
    for (let i = 0; i < 8; i++) {
      this.V[i * 3] += vx + rnd(-spin, spin);
      this.V[i * 3 + 1] += vy + rnd(-spin, spin);
      this.V[i * 3 + 2] += vz + rnd(-spin, spin);
    }
  }
  step(dt) {
    const X = this.X,
      U = this.V,
      Q = this.Q,
      c = this.c,
      vc = this.vc;
    this.age += dt;
    c[0] = c[1] = c[2] = vc[0] = vc[1] = vc[2] = 0;
    for (let i = 0; i < 24; i++) {
      c[i % 3] += X[i] / 8;
      vc[i % 3] += U[i] / 8;
    }
    // matriz A e extração robusta da rotação
    const A = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 24; i += 3)
      for (let j = 0; j < 3; j++)
        for (let a = 0; a < 3; a++) A[j * 3 + a] += (X[i + a] - c[a]) * Q[i + j];
    for (let it = 0; it < 4; it++) {
      const r0 = qrot(this.rot, 1, 0, 0),
        r1 = qrot(this.rot, 0, 1, 0),
        r2 = qrot(this.rot, 0, 0, 1);
      const w = [0, 0, 0];
      let dn = 1e-6;
      [r0, r1, r2].forEach((r, j) => {
        const p = j * 3;
        w[0] += r[1] * A[p + 2] - r[2] * A[p + 1];
        w[1] += r[2] * A[p] - r[0] * A[p + 2];
        w[2] += r[0] * A[p + 1] - r[1] * A[p];
        dn += r[0] * A[p] + r[1] * A[p + 1] + r[2] * A[p + 2];
      });
      dn = Math.abs(dn) + 1e-6;
      const l = Math.hypot(w[0], w[1], w[2]) / dn;
      if (l < 1e-4) break;
      const an = Math.min(l, 1.2),
        s = Math.sin(an / 2) / (l * dn);
      this.rot = qmul([w[0] * s, w[1] * s, w[2] * s, Math.cos(an / 2)], this.rot);
    }
    if (this.kind === 'mob' && (this.ground > 0 || this.fly) && !this.held && !this.free) {
      const h = this.head / 2,
        t = [0, Math.sin(h), 0, Math.cos(h)],
        d = t[1] * this.rot[1] + t[3] * this.rot[3],
        sg = d < 0 ? -1 : 1,
        k = 1 - Math.exp(-7 * dt);
      this.rot = qnorm(this.rot.map((v, i) => lerp(v, t[i] * sg, k)));
    }
    const st = (300 / Math.pow(opt.wob, 0.6)) * dt,
      dm = 1 - Math.exp(-3.2 * dt),
      wet = inWater(c[0], c[1], c[2]);
    let hit = 0;
    for (let i = 0; i < 24; i += 3) {
      const g = qrot(this.rot, Q[i], Q[i + 1], Q[i + 2]);
      for (let a = 0; a < 3; a++) {
        U[i + a] += (c[a] + g[a] - X[i + a]) * st;
        U[i + a] += (vc[a] - U[i + a]) * dm;
      }
      if (!this.fly) U[i + 1] -= (wet ? -7 : GR) * dt;
      if (wet) {
        const f = Math.exp(-2.5 * dt);
        U[i] *= f;
        U[i + 1] *= f;
        U[i + 2] *= f;
      }
      for (let a = 0; a < 3; a++) U[i + a] = clamp(U[i + a], -38, 38);
      hit |= movePt(X, U, i, dt, 0.02, this.kind === 'mob' ? 0.15 : 0.4, 5);
    }
    if (hit & 2) {
      if (this.ground <= 0 && vc[1] < -5 && near(c, 22)) squish(0.15, 500, 0.12);
      this.ground = 0.12;
    } else this.ground -= dt;
    const o = this.ground > 0 ? sampleDisp(c[0], c[1] - this.size * 0.5, c[2]) : [0, 0, 0];
    for (let a = 0; a < 3; a++) this.off[a] += (o[a] - this.off[a]) * Math.min(1, 18 * dt);
    if (this.ground > 0 && near(c, 18))
      poke(c[0], c[1] - this.size * 0.5, c[2], 0, -7 * this.size * dt, 0, 0, 1.3);
  }
}
const near = (c, d) => Math.hypot(c[0] - P.x, c[1] - P.y, c[2] - P.z) < d;
function qmul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}
function qnorm(q) {
  const l = Math.hypot(...q) || 1;
  return q.map((v) => v / l);
}
function qrot(q, x, y, z) {
  const tx = 2 * (q[1] * z - q[2] * y),
    ty = 2 * (q[2] * x - q[0] * z),
    tz = 2 * (q[0] * y - q[1] * x);
  return [
    x + q[3] * tx + q[1] * tz - q[2] * ty,
    y + q[3] * ty + q[2] * tx - q[0] * tz,
    z + q[3] * tz + q[0] * ty - q[1] * tx,
  ];
}
const drops = []; // respingos
function splat(x, y, z, col, n, sp = 4) {
  for (let i = 0; i < n; i++) {
    if (drops.length > 90) drops.shift();
    drops.push({
      X: [x + rnd(-0.3, 0.3), y + rnd(-0.3, 0.3), z + rnd(-0.3, 0.3)],
      V: [rnd(-sp, sp), rnd(0, sp * 1.3), rnd(-sp, sp)],
      s: rnd(0.05, 0.15),
      col,
      life: rnd(0.7, 1.6),
    });
  }
}
const MOBC = ['#8d9c6a', '#a88f6b', '#6f8f93', '#b9a27c', '#7c8a5a', '#97796a'].map(lin);
function mobAI(b, dt) {
  b.blink -= dt;
  if (b.blink < -0.12) b.blink = rnd(2, 5);
  b.think -= dt;
  if (b.held || b.think > 0 || b.ground <= 0) return;
  b.think = rnd(0.7, 2.6);
  if (rnd() < 0.55) b.head += rnd(-1.3, 1.3);
  const f = qrot([0, Math.sin(b.head / 2), 0, Math.cos(b.head / 2)], 0, 0, 1);
  const ax = Math.floor(b.c[0] + f[0] * 1.6),
    az = Math.floor(b.c[2] + f[2] * 1.6),
    ay = Math.floor(b.c[1]);
  if (getB(ax, ay - 1, az) === CALDA || getB(ax, ay - 2, az) === CALDA) {
    b.head += 2.4;
    return;
  }
  for (let i = 0; i < 8; i++) {
    const top = (i >> 1) & 1;
    b.V[i * 3] += f[0] * 3.2;
    b.V[i * 3 + 2] += f[2] * 3.2;
    b.V[i * 3 + 1] += top ? 8.6 : 7;
  }
  if (near(b.c, 14)) tone(rnd(330, 560), rnd(600, 800), 0.12, 0.05, 'triangle', 18);
}
function spawnMobs() {
  let n = 0;
  for (const b of bodies) if (b.kind === 'mob' && !b.foe) n++;
  if (n >= 9) return;
  const a = rnd(6.28),
    r = rnd(12, 34),
    x = Math.floor(P.x + Math.cos(a) * r),
    z = Math.floor(P.z + Math.sin(a) * r);
  let y = CH - 2;
  while (y > 1 && !getB(x, y, z)) y--;
  if (getB(x, y, z) !== MORANGO && getB(x, y, z) !== CHANTI) return;
  const s = rnd(0.75, 1.25),
    b = new Body('mob', x + 0.5, y + 1.05 + s / 2, z + 0.5, s, 0, 0.24);
  b.col = MOBC[rnd(6) | 0];
  bodies.push(b);
}
function stepBodies(dt) {
  for (let k = bodies.length - 1; k >= 0; k--) {
    const b = bodies[k];
    if (b.kind === 'mob') {
      if (b.hp <= 0) {
        bodies.splice(k, 1);
        mobDie(b);
        continue;
      }
      b.foe ? foeAI(b, dt) : mobAI(b, dt);
    }
    b.step(dt);
    const c = b.c,
      dx = c[0] - P.x,
      dz = c[2] - P.z,
      feet = P.y,
      dh = Math.hypot(dx, dz);
    if (c[1] < -8 || !isFinite(c[0]) || dh > 70 || (b.kind !== 'mob' && b.age > 90)) {
      bodies.splice(k, 1);
      continue;
    }
    if (b.fuse > 0) {
      b.fuse -= dt;
      if (((b.fuse * 6) | 0) !== (((b.fuse + dt) * 6) | 0))
        splat(c[0], c[1] + b.size / 2, c[2], [1, 0.8, 0.4], 1, 2);
      if (b.fuse <= 0) {
        bodies.splice(k, 1);
        explode(c[0], c[1], c[2]);
        continue;
      }
    }
    const small = b.kind === 'drop',
      ox = P.x - c[0],
      oy = P.y + 0.9 - c[1],
      oz = P.z - c[2],
      d = Math.hypot(ox, oy, oz);
    if (
      ((small && b.age > 0.45) || (b.kind === 'block' && b.age > 1.6 && !b.fuse && !b.held)) &&
      d < (small ? 2.8 : 1.45)
    ) {
      if (d < 1) {
        give(b.id);
        hud();
        sfx.get();
        bodies.splice(k, 1);
        continue;
      }
      const f = (26 * dt) / d;
      for (let i = 0; i < 24; i += 3) {
        b.V[i] += ox * f * 2;
        b.V[i + 1] += oy * f * 2;
        b.V[i + 2] += oz * f * 2;
      }
    } else if (!small && !b.held && P.stuck !== b) {
      const rr = b.size * 0.5 + 0.32;
      if (dh < rr && feet < c[1] + b.size * 0.62 && feet + 1.7 > c[1] - b.size * 0.5) {
        if (!P.rag && P.vy < -1.5 && feet > c[1]) {
          P.vy = clamp(-P.vy * 0.85, 8.5, 20);
          P.ground = false;
          for (let i = 0; i < 8; i++) if ((i >> 1) & 1) b.V[i * 3 + 1] -= 11;
          sfx.boing();
          if (b.foe) {
            b.hp -= b.st === 'dizzy' ? 6 : 3;
            P.inv = Math.max(P.inv, 0.4);
          }
        } else {
          const f = ((rr - dh) * (b.foe ? 30 : 70) * dt) / (dh + 0.01);
          for (let i = 0; i < 24; i += 3) {
            b.V[i] += dx * f;
            b.V[i + 2] += dz * f;
          }
          if (!P.rag) {
            P.vx -= dx * f * 0.4;
            P.vz -= dz * f * 0.4;
          }
        }
      }
    }
    for (let j = 0; j < k; j++) {
      const o = bodies[j];
      const ex = o.c[0] - c[0],
        ey = o.c[1] - c[1],
        ez = o.c[2] - c[2],
        m = (o.size + b.size) * 0.52,
        q = ex * ex + ey * ey + ez * ez;
      if (q >= m * m || q < 1e-6) continue;
      const l = Math.sqrt(q),
        f = ((m - l) * 60 * dt) / l;
      for (let i = 0; i < 24; i += 3) {
        b.V[i] -= ex * f;
        b.V[i + 1] -= ey * f;
        b.V[i + 2] -= ez * f;
        o.V[i] += ex * f;
        o.V[i + 1] += ey * f;
        o.V[i + 2] += ez * f;
      }
    }
  }
  for (let k = drops.length - 1; k >= 0; k--) {
    const p = drops[k];
    p.life -= dt;
    if (p.life <= 0) {
      drops.splice(k, 1);
      continue;
    }
    p.V[1] -= GR * dt;
    movePt(p.X, p.V, 0, dt, p.s * 0.4, 0.35, 8);
  }
}
function explode(x, y, z) {
  sfx.boom();
  shake = 1;
  splat(x, y, z, [1, 0.5, 0.25], 26, 11);
  const R = 3.5;
  let made = 0;
  for (let Y = Math.floor(y - R); Y <= y + R; Y++)
    for (let Z = Math.floor(z - R); Z <= z + R; Z++)
      for (let X = Math.floor(x - R); X <= x + R; X++) {
        const dx = X + 0.5 - x,
          dy = Y + 0.5 - y,
          dz = Z + 0.5 - z,
          d = Math.hypot(dx, dy, dz);
        if (d > R + rnd(-0.4, 0.3)) continue;
        const id = getB(X, Y, Z);
        if (!id || id === BALA || id === CALDA) continue;
        setB(X, Y, Z, 0);
        if (id === BOMBA) {
          const b = new Body('block', X + 0.5, Y + 0.5, Z + 0.5, 0.9, BOMBA);
          b.fuse = rnd(0.25, 0.7);
          b.kick(dx * 3, 6, dz * 3, 2);
          bodies.push(b);
          continue;
        }
        if (made < 22 && rnd() < 0.3 && bodies.length < 70) {
          made++;
          const small = rnd() < 0.6,
            b = new Body(
              small ? 'drop' : 'block',
              X + 0.5,
              Y + 0.5,
              Z + 0.5,
              small ? 0.38 : 0.85,
              id,
            ),
            k = (R - d + 1) * 4;
          bodies.push(b);
          b.kick((dx / (d + 0.2)) * k, (dy / (d + 0.2)) * k + 6, (dz / (d + 0.2)) * k, 2.5);
        }
      }
  poke(x, y, z, 0, 2, 0, 15, 9);
  for (const b of bodies) {
    const dx = b.c[0] - x,
      dy = b.c[1] - y,
      dz = b.c[2] - z,
      d = Math.hypot(dx, dy, dz);
    if (d < 9 && b.age > 0.05) {
      const k = ((9 - d) * 2.4) / (d + 0.3);
      b.kick(dx * k, dy * k + (9 - d) * 0.9, dz * k, 2);
      if (d < 5) b.hp -= (5.5 - d) * 3;
    }
  }
  const dx = P.x - x,
    dy = P.y + 0.9 - y,
    dz = P.z - z,
    d = Math.hypot(dx, dy, dz);
  if (d < 8) {
    hurt((6.5 - d) * 2.6);
    const k = ((8 - d) * 2.6) / (d + 0.4);
    P.vx += dx * k;
    P.vy += dy * k + (8 - d) * 1.1;
    P.vz += dz * k;
    if (d < 6.5) {
      if (!P.rag) startRag(2.6);
      else
        for (let i = 0; i < RN; i++) {
          RV[i * 3] += dx * k;
          RV[i * 3 + 1] += dy * k + (8 - d);
          RV[i * 3 + 2] += dz * k;
        }
    }
  }
}

/* ---------- jogador + ragdoll ---------- */
const P = {
  x: 0,
  y: 40,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  yaw: 0,
  pitch: 0,
  ground: false,
  rag: false,
  cam3: false,
  ragCam3: true,
  phase: 0,
  sink: [0, 0, 0],
  auto: 0,
  swing: 0,
  wet: false,
};
const PW = 0.3,
  PH = 1.75,
  EYE = 1.58;
let shake = 0;
const RN = 15,
  RX = new Float32Array(45),
  RV = new Float32Array(45); // 0 cabeça 1 peito 2 quadril 3/4 cotovelo,mão E 5/6 D 7/8 joelho,pé E 9/10 D 11/12 ombros 13/14 ilíacos
const POSE = [
  [0, 1.56, 0],
  [0, 1.2, 0],
  [0, 0.76, 0],
  [-0.33, 1, 0],
  [-0.36, 0.76, 0.05],
  [0.33, 1, 0],
  [0.36, 0.76, 0.05],
  [-0.12, 0.4, 0.03],
  [-0.12, 0.07, 0],
  [0.12, 0.4, 0.03],
  [0.12, 0.07, 0],
  [-0.24, 1.22, 0],
  [0.24, 1.22, 0],
  [-0.12, 0.74, 0],
  [0.12, 0.74, 0],
];
const pd = (a, b) =>
  Math.hypot(POSE[a][0] - POSE[b][0], POSE[a][1] - POSE[b][1], POSE[a][2] - POSE[b][2]);
const LINKS = [
  [0, 1, 0.8],
  [0, 11, 0.5],
  [0, 12, 0.5],
  [1, 2, 0.8],
  [1, 11, 0.9],
  [1, 12, 0.9],
  [11, 12, 0.9],
  [2, 13, 0.9],
  [2, 14, 0.9],
  [13, 14, 0.9],
  [11, 13, 0.7],
  [12, 14, 0.7],
  [11, 14, 0.6],
  [12, 13, 0.6],
  [11, 3, 0.55],
  [3, 4, 0.55],
  [12, 5, 0.55],
  [5, 6, 0.55],
  [13, 7, 0.6],
  [7, 8, 0.6],
  [14, 9, 0.6],
  [9, 10, 0.6],
]
  .map(([a, b, s]) => [a, b, pd(a, b), s, 0])
  .concat([
    [0, 2, 0.55, 0.5, 1],
    [8, 13, 0.28, 0.4, 1],
    [10, 14, 0.28, 0.4, 1],
    [7, 9, 0.14, 0.4, 1],
    [8, 10, 0.14, 0.4, 1],
    [4, 2, 0.2, 0.4, 1],
    [6, 2, 0.2, 0.4, 1],
  ]);
function collides(x, y, z) {
  for (let Y = Math.floor(y); Y <= Math.floor(y + PH); Y++)
    for (let Z = Math.floor(z - PW); Z <= Math.floor(z + PW); Z++)
      for (let X = Math.floor(x - PW); X <= Math.floor(x + PW); X++)
        if (isSolid(X, Y, Z)) return true;
  return false;
}
const keys = {};
function stepPlayer(dt) {
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0),
    s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0),
    l = Math.hypot(f, s) || 1;
  const sn = Math.sin(P.yaw),
    cs = Math.cos(P.yaw),
    mx = (-sn * f + cs * s) / l,
    mz = (-cs * f - sn * s) / l;
  if (P.rag) {
    stepRag(dt, mx, mz);
    return;
  }
  P.wet = inWater(P.x, P.y + 0.7, P.z);
  P.low += ((keys.KeyC && !P.fly ? 1 : 0) - P.low) * Math.min(1, 12 * dt);
  const crouch = !!keys.KeyC && !P.fly;
  if (!opt.inf) P.fly = false;
  const sp =
      (P.fly
        ? keys.ShiftLeft
          ? 17
          : 10
        : crouch
          ? 2
          : keys.ShiftLeft || keys.ShiftRight
            ? 7.4
            : 4.7) *
      (P.wet ? 0.6 : 1) *
      (P.slow > 0 || P.stuck ? 0.55 : 1),
    ac = 1 - Math.exp(-(P.ground || P.fly ? 11 : P.wet ? 5 : 3.2) * dt);
  P.vx += (mx * sp - P.vx) * ac * (P.ground || P.wet || f || s ? 1 : 0.25);
  P.vz += (mz * sp - P.vz) * ac * (P.ground || P.wet || f || s ? 1 : 0.25);
  if (P.fly)
    P.vy += (((keys.Space ? 1 : 0) - (keys.KeyC ? 1 : 0)) * 9 - P.vy) * Math.min(1, 9 * dt);
  else if (P.wet) {
    P.vy -= 6 * dt;
    P.vy *= Math.exp(-2.4 * dt);
    if (keys.Space) P.vy += (collides(P.x + mx * 0.35, P.y, P.z + mz * 0.35) ? 42 : 19) * dt;
  } else P.vy -= GR * dt;
  P.vy = clamp(P.vy, -42, 30);
  if (keys.Space && P.ground && !P.wet && !P.fly) {
    P.vy = 8.3;
    P.ground = false;
    poke(P.x, P.y, P.z, 0, -3.2, 0, 1, 2.2);
    sfx.jump();
  }
  const was = P.ground,
    vy = P.vy;
  P.ground = false;
  const mv = (a, d) => {
    const o = P[a];
    P[a] += d;
    if (!collides(P.x, P.y, P.z)) {
      if (a !== 'y' && crouch && was && !collides(P.x, P.y - 0.25, P.z)) {
        P[a] = o;
        P['v' + a] = 0;
      }
      return false;
    }
    if (a === 'y') {
      if (d < 0) P.y = Math.floor(P.y) + 1.0005;
      else P.y = Math.min(o + 0, Math.floor(P.y + PH) - PH - 0.001);
      if (collides(P.x, P.y, P.z)) P.y = o;
    } else P[a] = o;
    return true;
  };
  if (collides(P.x, P.y, P.z)) {
    P.y += 5 * dt;
    P.vy = 0;
  } else {
    if (mv('y', P.vy * dt)) {
      if (vy < 0) {
        P.ground = true;
        P.fly = false;
        const id = getB(Math.floor(P.x), Math.floor(P.y - 0.5), Math.floor(P.z));
        land(-vy, id, was);
      } else P.vy = 0;
      if (vy > 0) poke(P.x, P.y + PH, P.z, 0, vy * 0.3, 0, 0, 1.6);
    }
    const hs = Math.hypot(P.vx, P.vz);
    if (mv('x', P.vx * dt)) {
      if (Math.abs(P.vx) > 3)
        poke(P.x + Math.sign(P.vx) * 0.5, P.y + 0.9, P.z, P.vx * 0.12, 0, 0, 0, 1.6);
      P.vx *= -0.25;
    }
    if (mv('z', P.vz * dt)) {
      if (Math.abs(P.vz) > 3)
        poke(P.x, P.y + 0.9, P.z + Math.sign(P.vz) * 0.5, 0, 0, P.vz * 0.12, 0, 1.6);
      P.vz *= -0.25;
    }
    if (P.ground) {
      const op = P.phase;
      P.phase += hs * dt * 2.1;
      if (Math.floor(op / Math.PI) !== Math.floor(P.phase / Math.PI) && hs > 1) {
        sfx.step();
        poke(P.x, P.y, P.z, 0, -1.5, 0, 0.5, 1.7);
      }
    }
  }
  if (P.ground) {
    poke(P.x, P.y, P.z, 0, -20 * dt, 0, 0, 1.8);
    const X = Math.round(P.x),
      Y = Math.round(P.y),
      Z = Math.round(P.z);
    if (inWin(X, Y, Z)) {
      const u = V[nidx(X, Y, Z) * 3 + 1];
      if (u > 5.5) {
        P.vy = Math.min(u * 0.9, 12);
        P.ground = false;
      }
    }
  }
  const o = P.ground ? sampleDisp(P.x, P.y, P.z) : [0, 0, 0],
    k = 1 - Math.exp(-22 * dt);
  for (let a = 0; a < 3; a++) P.sink[a] += (o[a] - P.sink[a]) * k;
  if (P.y < -12) respawn();
}
function land(v, id, was) {
  if (id === LIMAO && v > 1.5) {
    P.vy = keys.Space ? clamp(v * 1.12, 15, 27) : Math.max(v * 0.85, 7);
    P.ground = false;
    sfx.boing();
    poke(P.x, P.y, P.z, 0, -6, 0, 2, 2.6);
    return;
  }
  if (v > 15.5) hurt((v - 14.5) * 0.9);
  if (P.rag) return;
  if (v > 24 && !keys.Space) {
    P.vy = v * 0.4;
    startRag(2.2);
    poke(P.x, P.y, P.z, 0, -9, 0, 5, 4.5);
    return;
  }
  if (!was && v > 2.5) {
    const q = clamp(v / 14, 0.2, 1);
    sfx.land(q);
    poke(P.x, P.y, P.z, 0, -v * 0.55, 0, v * 0.16, 2.2 + v * 0.08);
    if (v > 9) splat(P.x, P.y + 0.1, P.z, COL[id] || [1, 1, 1], 6, 3);
  }
  if (v > 7.5) {
    P.vy = v * (keys.Space ? 0.55 : 0.36);
    P.ground = false;
    if (keys.Space) P.vy = Math.max(P.vy, 8.6);
  } else P.vy = 0;
}
function basis(yaw) {
  return { r: [Math.cos(yaw), 0, -Math.sin(yaw)], f: [-Math.sin(yaw), 0, -Math.cos(yaw)] };
}
function poseTarget(i, o) {
  const b = basis(P.yaw),
    p = POSE[i],
    hs = clamp(Math.hypot(P.vx, P.vz) / 5, 0, 1.3),
    sw = Math.sin(P.phase),
    cw = Math.cos(P.phase);
  let x = p[0],
    y = p[1],
    f = p[2];
  const L = i === 7 || i === 8 || i === 5 || i === 6,
    m = L ? 1 : -1;
  if (i === 8 || i === 10) {
    f += m * sw * 0.36 * hs;
    y += Math.max(0, m * cw) * 0.2 * hs;
  }
  if (i === 7 || i === 9) {
    f += m * sw * 0.2 * hs + 0.06 * hs;
    y += Math.max(0, m * cw) * 0.1 * hs;
  }
  if (i === 4 || i === 6) {
    f += m * sw * 0.34 * hs + 0.05;
    y += Math.abs(sw) * 0.1 * hs;
  }
  if (i === 3 || i === 5) f += m * sw * 0.14 * hs;
  if (!P.ground && !P.wet && (i === 4 || i === 6)) y += clamp(-P.vy * 0.05, -0.1, 0.6);
  if ((i === 6 || i === 5) && P.swing > 0) {
    const s = Math.sin(P.swing * Math.PI);
    f += s * (i === 6 ? 0.55 : 0.25);
    y += s * (i === 6 ? 0.45 : 0.15);
  }
  if (i <= 1 || i === 11 || i === 12) y += Math.abs(cw) * 0.04 * hs;
  o[0] = P.x + P.sink[0] + b.r[0] * x + b.f[0] * f;
  o[1] = P.y + P.sink[1] + y;
  o[2] = P.z + P.sink[2] + b.r[2] * x + b.f[2] * f;
}
const tmp = [0, 0, 0];
function snapPose() {
  for (let i = 0; i < RN; i++) {
    poseTarget(i, tmp);
    for (let a = 0; a < 3; a++) {
      RX[i * 3 + a] = tmp[a];
      RV[i * 3 + a] = 0;
    }
  }
}
function stepPose(dt) {
  const pv = [P.vx, P.vy, P.vz];
  for (let i = 0; i < RN; i++) {
    poseTarget(i, tmp);
    const core = i <= 2 || i >= 11,
      K = core ? 900 : 420 / opt.wob,
      C = core ? 38 : 15;
    for (let a = 0; a < 3; a++) {
      const q = i * 3 + a;
      RV[q] += ((tmp[a] - RX[q]) * K - (RV[q] - pv[a]) * C) * dt;
      RX[q] += RV[q] * dt;
      if (Math.abs(tmp[a] - RX[q]) > 2.5) {
        RX[q] = tmp[a];
        RV[q] = pv[a];
      }
    }
  }
}
function startRag(auto = 0) {
  if (P.rag) return;
  P.rag = true;
  unstick();
  P.auto = auto;
  P.ragT = 0;
  const b = basis(P.yaw);
  grab = null;
  mining = 0;
  for (let i = 0; i < RN; i++) {
    const top = clamp((RX[i * 3 + 1] - P.y) / 1.6, 0, 1.1);
    RV[i * 3] = P.vx + b.f[0] * 2.6 * top + rnd(-1, 1);
    RV[i * 3 + 1] = P.vy + 1.2 + rnd(-1, 1);
    RV[i * 3 + 2] = P.vz + b.f[2] * 2.6 * top + rnd(-1, 1);
    const X = Math.floor(RX[i * 3]),
      Y = Math.floor(RX[i * 3 + 1]),
      Z = Math.floor(RX[i * 3 + 2]);
    if (isSolid(X, Y, Z)) {
      RX[i * 3] = P.x;
      RX[i * 3 + 2] = P.z;
      RX[i * 3 + 1] = Math.max(RX[i * 3 + 1], P.y + 0.1);
    }
  }
  sfx.rag();
  $('rag').classList.remove('hide');
}
function endRag() {
  P.rag = false;
  P.auto = 0;
  $('rag').classList.add('hide');
  P.x = RX[6];
  P.z = RX[8];
  let y = RX[7] - 0.4;
  P.vx = RV[6] * 0.5;
  P.vz = RV[8] * 0.5;
  P.vy = 3;
  let best = null;
  for (let r = 0; r < 3 && !best; r++)
    for (let t = 0; t < 14 && !best; t++)
      for (const [a, b] of [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        if (!collides(P.x + a * r * 0.5, y + t * 0.25, P.z + b * r * 0.5)) {
          best = [P.x + a * r * 0.5, y + t * 0.25, P.z + b * r * 0.5];
          break;
        }
  if (best) [P.x, P.y, P.z] = best;
  else P.y = y + 3;
  P.ground = false;
  sfx.up();
  poke(P.x, P.y, P.z, 0, -4, 0, 2, 2.5);
}
const RT = new Float32Array(45);
function stepRag(dt, mx, mz) {
  P.ragT += dt;
  let gnd = 0;
  const kx =
      mx *
      (keys.KeyW ||
      keys.KeyA ||
      keys.KeyS ||
      keys.KeyD ||
      keys.ArrowUp ||
      keys.ArrowDown ||
      keys.ArrowLeft ||
      keys.ArrowRight
        ? 1
        : 0),
    kz = kx || mz ? mz : 0;
  for (let i = 0; i < RN; i++) {
    const q = i * 3,
      w = inWater(RX[q], RX[q + 1], RX[q + 2]);
    RV[q + 1] -= (w ? -5 : GR) * dt;
    if (w) for (let a = 0; a < 3; a++) RV[q + a] *= Math.exp(-2.5 * dt);
    if (i < 3) {
      RV[q] += kx * 16 * dt;
      RV[q + 2] += kz * 16 * dt;
    }
    for (let a = 0; a < 3; a++) {
      RV[q + a] = clamp(RV[q + a], -38, 38);
      RT[q + a] = RX[q + a] + RV[q + a] * dt;
    }
  }
  const soft = clamp(1 / Math.sqrt(opt.wob), 0.6, 1.3);
  for (let it = 0; it < 7; it++)
    for (const [a, b, L, s, min] of LINKS) {
      const A = a * 3,
        C = b * 3,
        dx = RT[C] - RT[A],
        dy = RT[C + 1] - RT[A + 1],
        dz = RT[C + 2] - RT[A + 2],
        d = Math.hypot(dx, dy, dz) || 1e-4;
      if (min && d >= L) continue;
      const f = ((d - L) / d) * 0.5 * Math.min(1, s * soft) * 0.75;
      RT[A] += dx * f;
      RT[A + 1] += dy * f;
      RT[A + 2] += dz * f;
      RT[C] -= dx * f;
      RT[C + 1] -= dy * f;
      RT[C + 2] -= dz * f;
    }
  for (let i = 0; i < RN; i++) {
    const q = i * 3;
    for (let a = 0; a < 3; a++) RV[q + a] = clamp((RT[q + a] - RX[q + a]) / dt, -38, 38);
    const v = RV[q + 1];
    const h = movePt(RX, RV, q, dt, i === 0 ? 0.2 : 0.1, 0.42, 4.5);
    if (h & 2) {
      gnd++;
      if (v < -6 && i < 3) sfx.land(clamp(-v / 16, 0.2, 1));
    }
    if (i !== 1 && Math.hypot(RX[q] - RX[3], RX[q + 1] - RX[4], RX[q + 2] - RX[5]) > 2.6)
      for (let a = 0; a < 3; a++) {
        RX[q + a] = RX[3 + a];
        RV[q + a] = RV[3 + a];
      }
  }
  if (gnd) poke(RX[6], RX[7] - 0.2, RX[8], 0, -12 * dt, 0, 0, 1.8);
  if (keys.Space && P.ragT > (P.flop || 0)) {
    P.flop = P.ragT + 0.45;
    if (gnd) {
      for (let i = 0; i < RN; i++) {
        RV[i * 3] += kx * 4 + rnd(-3, 3);
        RV[i * 3 + 1] += rnd(4, 9);
        RV[i * 3 + 2] += kz * 4 + rnd(-3, 3);
      }
      sfx.hit();
    }
  }
  {
    const px = Math.floor(RX[6]),
      pz = Math.floor(RX[8]);
    if (
      gnd &&
      getB(px, Math.floor(RX[7] - 0.55), pz) === LIMAO &&
      RV[7] > -1 &&
      P.ragT > (P.tr || 0)
    ) {
      P.tr = P.ragT + 0.4;
      for (let i = 0; i < RN; i++) RV[i * 3 + 1] += 13;
      poke(RX[6], RX[7] - 0.3, RX[8], 0, -6, 0, 2, 2.6);
      sfx.boing();
    }
  }
  P.x = RX[6];
  P.y = RX[7] - 0.75;
  P.z = RX[8];
  P.vx = RV[6];
  P.vy = RV[7];
  P.vz = RV[8];
  P.sink[0] = P.sink[1] = P.sink[2] = 0;
  if (P.y < -12) {
    endRag();
    respawn();
  }
  if (P.auto > 0 && P.ragT > P.auto && Math.hypot(RV[6], RV[7], RV[8]) < 1.5) endRag();
}
function topY(x, z) {
  let y = CH - 1;
  while (y > 0 && !solid[getB(x, y, z)] && getB(x, y, z) !== CALDA) y--;
  return y;
}
function respawn() {
  for (let r = 0; r < 400; r++) {
    const a = r * 0.7,
      x = Math.round(Math.cos(a) * r * 0.7),
      z = Math.round(Math.sin(a) * r * 0.7),
      h = terrainH(x, z);
    if (h > SEA + 1 && h < 34 && (r > 300 || biome(x, z) === 0)) {
      const y = topY(x, z),
        t = getB(x, y, z);
      if ((t !== MORANGO && r < 300) || t === FOLHAM || t === CARAMELO) continue;
      P.x = x + 0.5;
      P.z = z + 0.5;
      P.y = y + 1.01;
      P.vx = P.vy = P.vz = 0;
      snapPose();
      return;
    }
  }
  P.x = P.z = 0.5;
  P.y = topY(0, 0) + 2;
  snapPose();
}

/* ---------- sobrevivência ---------- */
Object.assign(P, {
  stuck: null,
  slow: 0,
  hp: 20,
  air: 12,
  dead: 0,
  inv: 0,
  reg: 0,
  fly: false,
  low: 0,
  night: 0,
});
function hurt(n, kx = 0, kz = 0) {
  n = Math.round(n);
  if (opt.inf || P.dead || n <= 0 || P.inv > 0) return;
  P.hp = Math.max(0, P.hp - n);
  P.inv = 0.55;
  sfx.ouch();
  $('ow').style.opacity = 0.55;
  setTimeout(() => ($('ow').style.opacity = 0), 120);
  if (P.rag)
    for (let i = 0; i < RN; i++) {
      RV[i * 3] += kx;
      RV[i * 3 + 1] += 3;
      RV[i * 3 + 2] += kz;
    }
  else {
    P.vx += kx;
    P.vz += kz;
    if (kx || kz) {
      P.vy = 5;
      P.ground = false;
    }
  }
  if (P.hp <= 0) {
    P.dead = 3.4;
    startRag();
    P.auto = 0;
    $('rag').classList.add('hide');
    toast('Você derreteu! Já já você endurece de novo.');
  }
  stats();
}
function eat() {
  if (P.dead) return;
  if (opt.inf || P.hp >= 20) {
    toast('Sua vida já está cheia.');
    return;
  }
  if (inv[JUJUBA] <= 0) {
    toast('Sem frutas. Procure nas folhas rubras.');
    return;
  }
  inv[JUJUBA]--;
  P.hp = Math.min(20, P.hp + 5);
  stats();
  P.swing = 1;
  sfx.get();
  squish(0.4, 900, 0.2);
  saveDirty = true;
  hud();
}
function stepLife(dt) {
  P.inv -= dt;
  if (P.slow > 0 && (P.slow -= dt) <= 0) $('sap').style.opacity = 0;
  if (P.stuck && (bodies.indexOf(P.stuck) < 0 || P.dead || opt.inf)) P.stuck = null;
  {
    let G = null;
    for (const b of bodies) if (b.ft === 'golem' && near(b.c, 30)) G = b;
    $('boss').classList.toggle('hide', !G);
    if (G) $('bossF').style.width = clamp(G.hp / G.max, 0, 1) * 100 + '%';
  }
  if (P.dead) {
    P.dead -= dt;
    if (P.dead <= 0) {
      P.dead = 0;
      endRag();
      respawn();
      P.hp = 20;
      P.air = 12;
      stats();
    }
    return;
  }
  if (opt.inf) {
    P.hp = 20;
    return;
  }
  const h = P.rag ? rp(0) : [P.x, P.y + EYE, P.z];
  if (inWater(...h)) {
    P.air -= dt;
    if (P.air <= 0) {
      P.air = 1;
      hurt(2);
    }
  } else P.air = Math.min(12, P.air + dt * 5);
  P.reg += dt;
  if (P.reg > 5) {
    P.reg = 0;
    if (P.hp < 20) P.hp++;
  }
}
const has = (...a) => a.some((i) => inv[i] > 0),
  GOALS = [
    ['Quebre um tronco com as mãos', () => has(5, 17)],
    ['Abra a mochila (E) e transforme o tronco em tábuas', () => has(17, 21, 19)],
    ['Monte uma Bancada: 2 troncos sobre 2 tábuas', () => has(19)],
    ['Coloque a Bancada no chão e clique nela com o direito', () => GS === 3],
    ['Faça varetas e uma Picareta de Tábua', () => has(24, 25, 26)],
    ['Cave até achar basalto', () => has(3)],
    ['Faça uma Picareta de Basalto', () => has(25, 26)],
    ['Ache betume e faça lanternas', () => has(10)],
    ['Construa um abrigo e sobreviva a uma noite', () => P.night >= 2],
    ['Cave bem fundo atrás de âmbar', () => has(15)],
    ['Faça uma Picareta de Âmbar', () => has(26)],
  ];
function stepGoals() {
  if (dayF < 0.2 && !P.night) P.night = 1;
  if (dayF > 0.7 && P.night === 1) {
    P.night = 2;
    toast('Amanheceu! As criaturas da noite derretem no sol.');
  }
  let g = 0;
  while (goal < GOALS.length && GOALS[goal][1]() && g++ < 9) {
    goal++;
    sfx.craft();
    saveDirty = true;
  }
}
/* tipos de inimigo: vida, tamanho, afunilamento, dano de contato, cor, o que deixa cair */
const FT = {
  spike: {
    n: 'Espinhudo',
    hp: 6,
    s: 0.95,
    t: 0.5,
    d: 3,
    c: '#5d3f58',
    tip: 'Espinhudo: pula em cima de você.',
  },
  spit: {
    n: 'Cuspe-Seiva',
    hp: 5,
    s: 1.1,
    t: -0.22,
    d: 1,
    c: '#66713a',
    tip: 'Cuspe-Seiva: atira seiva que gruda e deixa lento. Desvie!',
  },
  roll: {
    n: 'Rolão',
    hp: 9,
    s: 1.05,
    t: 0,
    d: 1,
    c: '#59636b',
    tip: 'Rolão: quando ele tremer, saia da frente. Se bater na parede, fica tonto.',
  },
  moth: {
    n: 'Mariposa-Brasa',
    hp: 3,
    s: 0.55,
    t: 0.1,
    d: 2,
    c: '#d9693f',
    tip: 'Mariposa-Brasa: voa e mergulha em você.',
  },
  stick: {
    n: 'Grudento',
    hp: 4,
    s: 0.72,
    t: 0.35,
    d: 0,
    c: '#2a3350',
    tip: 'Grudento: ele se agarra em você. Aperte R para se soltar!',
  },
  golem: {
    n: 'Colosso de Argila',
    hp: 40,
    s: 2.2,
    t: 0.16,
    d: 4,
    c: '#4d5a74',
    tip: 'Colosso de Argila! Pule na hora em que ele pisar no chão.',
  },
};
for (const k in FT) FT[k].col = lin(FT[k].c);
const seen = {},
  globs = [],
  SEIVA = lin('#e0a52a');
function makeFoe(ft, x, y, z) {
  const f = FT[ft],
    b = new Body('mob', x, y, z, f.s, 0, f.t);
  b.foe = true;
  b.ft = ft;
  b.hp = b.max = f.hp;
  b.col = f.col;
  b.fly = ft === 'moth';
  b.st = '';
  b.tm = 0;
  b.cool = 0;
  return b;
}
function mobDie(b) {
  const c = b.c,
    out = [];
  splat(c[0], c[1], c[2], b.col, b.ft === 'golem' ? 40 : 18, b.ft === 'golem' ? 9 : 6);
  sfx.pop();
  if (!b.foe) out.push(JUJUBA, JUJUBA);
  else if (b.ft === 'golem') {
    out.push(MEL, MEL, ACUCAR, ACUCAR, ACUCAR, JUJUBA, JUJUBA);
    sfx.boom();
    shake = 0.6;
    toast('Você derrotou o Colosso de Argila!');
  } else
    out.push(
      rnd() < 0.4
        ? { spit: LIMAO, roll: ALCACUZ, moth: LUZ, stick: CHOCO }[b.ft] || ACUCAR
        : JUJUBA,
    );
  for (const id of out) {
    const d = new Body('drop', c[0] + rnd(-0.2, 0.2), c[1], c[2] + rnd(-0.2, 0.2), 0.34, id);
    d.kick(rnd(-2, 2), 4, rnd(-2, 2), 1.5);
    bodies.push(d);
  }
}
function hop(b, a, k, h) {
  b.head = a;
  const x = Math.sin(a) * k,
    z = Math.cos(a) * k;
  for (let i = 0; i < 8; i++) {
    b.V[i * 3] += x;
    b.V[i * 3 + 2] += z;
    b.V[i * 3 + 1] += (i >> 1) & 1 ? h * 1.15 : h;
  }
}
function sees(b, d3) {
  const c = b.c,
    o = [c[0], c[1] + b.size * 0.3, c[2]],
    t = [P.x - o[0], P.y + 1.1 - o[1], P.z - o[2]],
    l = Math.hypot(...t) || 1;
  return !ray(
    o,
    t.map((v) => v / l),
    Math.min(l, d3) - 0.3,
  );
}
function spitAt(b) {
  const c = b.c,
    o = [c[0] + Math.sin(b.head) * 0.5, c[1] + b.size * 0.45, c[2] + Math.cos(b.head) * 0.5],
    dx = P.x + P.vx * 0.3 - o[0],
    dz = P.z + P.vz * 0.3 - o[2],
    dy = P.y + 1 - o[1],
    d = Math.hypot(dx, dz),
    t = clamp(d / 12, 0.35, 1.3);
  globs.push({
    X: o,
    V: [dx / t + rnd(-0.5, 0.5), dy / t + 0.5 * GR * 0.55 * t, dz / t + rnd(-0.5, 0.5)],
    life: 4,
  });
  for (let i = 0; i < 8; i++) if ((i >> 1) & 1) b.V[i * 3 + 1] -= 5;
  squish(0.4, 480, 0.2);
  tone(260, 110, 0.2, 0.16, 'triangle', 20);
}
function stepGlobs(dt) {
  for (let k = globs.length; k--;) {
    const g = globs[k];
    g.life -= dt;
    g.V[1] -= GR * 0.55 * dt;
    const v = g.V.slice(),
      hit = movePt(g.X, g.V, 0, dt, 0.14, 0.1, 2),
      X = g.X;
    const me =
      !P.dead &&
      !opt.inf &&
      Math.hypot(X[0] - P.x, X[2] - P.z) < 0.55 &&
      X[1] > P.y - 0.1 &&
      X[1] < P.y + PH + 0.1;
    if (me) {
      hurt(2, v[0] * 0.25, v[2] * 0.25);
      P.slow = 2.6;
      $('sap').style.opacity = 0.75;
    }
    if (me || hit || g.life < 0) {
      splat(X[0], X[1], X[2], SEIVA, 8, 3);
      poke(X[0], X[1], X[2], v[0] * 0.15, v[1] * 0.2, v[2] * 0.15, 0.5, 1.8);
      squish(0.25, 600, 0.14);
      globs.splice(k, 1);
    }
  }
}
function unstick() {
  const b = P.stuck;
  if (!b) return;
  P.stuck = null;
  b.st = '';
  b.cool = 4;
  b.think = 1.5;
  const a = P.yaw + rnd(-0.6, 0.6);
  b.kick(-Math.sin(a) * 8, 6, -Math.cos(a) * 8, 3);
  b.hp -= 1;
  sfx.pop();
  splat(b.c[0], b.c[1], b.c[2], b.col, 8);
}
function stomp(b) {
  const c = b.c,
    y = c[1] - b.size * 0.5;
  poke(c[0], y, c[2], 0, -6, 0, 12, 7);
  sfx.land(1);
  tone(70, 34, 0.5, 0.5, 'sine', 9);
  splat(c[0], y + 0.2, c[2], COL[CHOCO], 10, 6);
  const d = Math.hypot(P.x - c[0], P.z - c[2]);
  if (d < 18) shake = Math.max(shake, 0.75 * (1 - d / 18));
  if (
    d < 6.5 &&
    !opt.inf &&
    !P.dead &&
    Math.abs(P.y - y) < 2 &&
    (P.ground || P.rag) &&
    P.inv <= 0
  ) {
    const k = 6 / (d + 0.5);
    hurt(4, (P.x - c[0]) * k, (P.z - c[2]) * k);
    P.vy = 9;
    P.ground = false;
    if (d < 3.5 && !P.rag && !P.dead) startRag(1.6);
  }
}
function foeAI(b, dt) {
  b.blink -= dt;
  if (b.blink < -0.12) b.blink = rnd(2, 5);
  const c = b.c,
    F = FT[b.ft],
    dx = P.x - c[0],
    dz = P.z - c[2],
    d = Math.hypot(dx, dz),
    ang = Math.atan2(dx, dz),
    live = !P.dead && !opt.inf,
    g = b.ground > 0;
  b.cool -= dt;
  b.tm -= dt;
  if (d < 15 && live && !seen[b.ft] && sees(b, 15)) {
    seen[b.ft] = 1;
    toast(F.tip);
  }
  if (dayF > 0.65 && lightAt(c[0], c[1] + 0.4, c[2])[0] > 0.9) {
    b.hp -= dt * (b.ft === 'golem' ? 2.5 : 1.2);
    if (rnd() < dt * 9) splat(c[0], c[1] + 0.3, c[2], b.col, 1, 2);
  }
  if (P.stuck === b) {
    // agarrado no jogador
    if (!live || P.rag || b.held || d > 4) {
      if (P.rag && live) unstick();
      else {
        P.stuck = null;
        b.cool = 3;
      }
      return;
    }
    const f = basis(P.yaw).f,
      t = [P.x + f[0] * 0.5, P.y + 0.95, P.z + f[2] * 0.5];
    b.head = ang;
    for (let i = 0; i < 24; i++)
      b.V[i] +=
        ((t[i % 3] - c[i % 3]) * 240 - (b.vc[i % 3] - [P.vx, P.vy, P.vz][i % 3]) * 22) * dt +
        (i % 3 === 1 ? GR * dt : 0);
    if (b.tm <= 0) {
      b.tm = 1.4;
      P.inv = 0;
      hurt(1);
      squish(0.35, 420, 0.2);
    }
    return;
  }
  const reach =
    d < b.size * 0.5 + 0.62 &&
    P.y < c[1] + b.size * 0.45 &&
    P.y + 1.6 > c[1] - b.size * 0.5 &&
    !b.held &&
    live;
  if (reach) {
    if (b.ft === 'stick') {
      if (!P.stuck && b.cool <= 0 && !P.rag) {
        P.stuck = b;
        b.tm = 1;
        sfx.hit();
        toast('Um Grudento te agarrou! Aperte R para se soltar.');
      }
    } else if (b.st === 'charge') {
      hurt(4, Math.sin(b.head) * 10, Math.cos(b.head) * 10);
      if (!P.rag && !P.dead) startRag(1.5);
      b.st = '';
      b.think = 1.6;
    } else hurt(F.d, (dx / (d + 0.1)) * 8, (dz / (d + 0.1)) * 8);
  }
  if (b.held) {
    b.st = '';
    return;
  }
  const chase = d < 26 && live;
  b.think -= dt;
  if (b.ft === 'moth') {
    // circula no alto e mergulha
    let v;
    b.ph = (b.ph || rnd(6)) + dt * 1.1;
    if (b.st === 'dive') {
      v = [dx, P.y + 1 - c[1], dz];
      const l = Math.hypot(...v) || 1;
      v = v.map((q) => (q / l) * 9.5);
      if (b.tm <= 0 || reach) {
        b.st = '';
        b.think = rnd(2, 3.6);
      }
    } else {
      const tx = chase ? P.x + Math.cos(b.ph) * 4.5 : c[0] + Math.cos(b.ph) * 3,
        tz = chase ? P.z + Math.sin(b.ph) * 4.5 : c[2] + Math.sin(b.ph) * 3,
        ty = (chase ? P.y + 3.4 : c[1]) + Math.sin(T * 2.3 + b.ph) * 0.6;
      v = [tx - c[0], (ty - c[1]) * 1.6, tz - c[2]].map((q) => clamp(q, -5, 5));
      if (isSolid(Math.floor(c[0]), Math.floor(c[1] - 1.2), Math.floor(c[2]))) v[1] = 2.5;
      if (b.think <= 0 && chase && d < 11 && sees(b, 14)) {
        b.st = 'dive';
        b.tm = 1.1;
        tone(700, 380, 0.35, 0.1, 'triangle', 30);
      }
    }
    b.head = Math.atan2(v[0], v[2]);
    const k = 1 - Math.exp(-5 * dt);
    for (let i = 0; i < 24; i++) b.V[i] += (v[i % 3] - b.vc[i % 3]) * k;
    return;
  }
  if (b.ft === 'roll') {
    if (b.st === 'wind') {
      b.head = ang;
      for (let i = 0; i < 24; i++) b.V[i] += rnd(-26, 26) * dt * 8 * (i % 3 === 1 ? 0.3 : 1);
      if (b.tm <= 0) {
        b.st = 'charge';
        b.tm = 1.7;
        b.dir = ang;
        b.free = true;
        tone(110, 240, 0.5, 0.2, 'sawtooth', 14);
      }
      return;
    }
    if (b.st === 'charge') {
      const f = [Math.sin(b.dir), 0, Math.cos(b.dir)],
        k = 1 - Math.exp(-6 * dt),
        sp = b.vc[0] * f[0] + b.vc[2] * f[2];
      b.head = b.dir;
      for (let i = 0; i < 8; i++) {
        const q = i * 3,
          rx = b.X[q] - c[0],
          ry = b.X[q + 1] - c[1],
          rz = b.X[q + 2] - c[2],
          w = 17;
        b.V[q] += (f[0] * 11.5 + f[0] * w * ry * 0.5 - b.V[q]) * k;
        b.V[q + 2] += (f[2] * 11.5 + f[2] * w * ry * 0.5 - b.V[q + 2]) * k;
        b.V[q + 1] -= (f[0] * rx + f[2] * rz) * w * 0.5 * k;
      }
      if (isSolid(Math.floor(c[0] + f[0] * 0.8), Math.floor(c[1]), Math.floor(c[2] + f[2] * 0.8))) {
        if (
          isSolid(
            Math.floor(c[0] + f[0] * 0.8),
            Math.floor(c[1] + 1),
            Math.floor(c[2] + f[2] * 0.8),
          ) ||
          b.tm < 0.2
        ) {
          poke(c[0] + f[0] * 0.7, c[1], c[2] + f[2] * 0.7, f[0] * 7, 0, f[2] * 7, 2, 2.6);
          b.st = 'dizzy';
          b.tm = 2.4;
          b.free = false;
          b.kick(-f[0] * 8, 5, -f[2] * 8, 1);
          sfx.land(1);
        } else for (let i = 0; i < 8; i++) b.V[i * 3 + 1] += 60 * dt;
      } else if (b.tm <= 0) {
        b.st = '';
        b.free = false;
        b.think = 1.5;
      }
      return;
    }
    b.free = false;
    if (b.st === 'dizzy') {
      b.head += dt * 5;
      if (b.tm <= 0) b.st = '';
      return;
    }
    if (g && b.think <= 0) {
      if (chase && d < 13 && d > 2.5 && Math.abs(P.y - c[1]) < 2.5 && sees(b, 14)) {
        b.st = 'wind';
        b.tm = 0.95;
        tone(90, 150, 0.8, 0.16, 'square', 22);
      } else {
        b.think = rnd(0.8, 1.4);
        hop(b, chase ? ang : b.head + rnd(-1, 1), 2.6, 5);
      }
    }
    return;
  }
  if (b.ft === 'golem') {
    if (g && b.fall < -3) stomp(b);
    b.fall = g ? 0 : Math.min(b.fall || 0, b.vc[1]);
    if (g && b.think <= 0) {
      b.think = rnd(1.7, 2.5);
      hop(b, chase ? ang : b.head + rnd(-0.8, 0.8), chase ? 3.6 : 1.6, 8.6);
      tone(80, 55, 0.3, 0.25, 'sawtooth', 12);
    }
    return;
  }
  if (b.ft === 'spit') {
    if (chase)
      b.head += Math.atan2(Math.sin(ang - b.head), Math.cos(ang - b.head)) * Math.min(1, 6 * dt);
    if (!g || b.think > 0) return;
    if (chase && d < 5) {
      b.think = 0.9;
      hop(b, ang + Math.PI + rnd(-0.5, 0.5), 4.6, 7);
    } else if (chase && d < 15 && sees(b, 17)) {
      b.think = 2.3;
      spitAt(b);
    } else {
      b.think = rnd(0.9, 1.5);
      hop(b, chase ? ang : b.head + rnd(-1, 1), 3.4, 7);
    }
    return;
  }
  if (!g || b.think > 0) return;
  const st = b.ft === 'stick';
  b.think = st ? rnd(0.3, 0.75) : rnd(0.45, 1);
  hop(
    b,
    chase && b.cool <= 0 ? ang : b.head + rnd(-1, 1),
    chase ? (st ? 5.2 : 4.6) : 2.6,
    st ? 6.6 : 7.5,
  );
  if (d < 16)
    tone(
      st ? rnd(300, 380) : rnd(150, 230),
      st ? rnd(180, 220) : rnd(90, 120),
      0.16,
      0.07,
      'sawtooth',
      26,
    );
}
function pickFoe(cave) {
  const n = P.night >= 2,
    w = cave
      ? { spike: 3, roll: 3, stick: 3, spit: n ? 2 : 0 }
      : { spike: 4, stick: 2, moth: 3, spit: n ? 3 : 0, roll: n ? 2 : 0 };
  let q = 0;
  for (const k in w) q += w[k];
  q *= Math.random();
  for (const k in w) if ((q -= w[k]) < 0) return k;
  return 'spike';
}
function spawnFoes() {
  if (opt.inf || P.dead) return;
  let n = 0,
    big = false;
  for (const b of bodies)
    if (b.foe) {
      n++;
      big = big || b.ft === 'golem';
    }
  if (n >= 7) return;
  const a = rnd(6.28),
    r = rnd(13, 28),
    x = Math.floor(P.x + Math.cos(a) * r),
    z = Math.floor(P.z + Math.sin(a) * r);
  for (let y = Math.min(CH - 6, Math.floor(P.y) + 9); y > Math.max(1, P.y - 9); y--) {
    if (!isSolid(x, y, z) || getB(x, y + 1, z) || getB(x, y + 2, z)) continue;
    const l = lightAt(x + 0.5, y + 1.2, z + 0.5);
    if (l[1] > 0.15 || l[0] * dayF > 0.22) continue;
    const cave = l[0] < 0.6;
    if (!cave && P.night >= 2 && !big && rnd() < 0.05) {
      let free = true;
      for (let i = -1; i < 2 && free; i++)
        for (let k = -1; k < 2 && free; k++)
          for (let h = 1; h < 5; h++)
            if (getB(x + i, y + h, z + k)) {
              free = false;
              break;
            }
      if (free) {
        bodies.push(makeFoe('golem', x + 0.5, y + 2.4, z + 0.5));
        return;
      }
    }
    const t = pickFoe(cave);
    bodies.push(makeFoe(t, x + 0.5, y + (t === 'moth' ? 2 : 1.65), z + 0.5));
    return;
  }
}
const SPIKE = lin('#d9cdb0');

/* ---------- mirar, quebrar, colocar ---------- */
let sel = 0,
  target = null,
  tBody = null,
  mining = 0,
  mineKey = '',
  grab = null,
  mouseL = false,
  mouseR = false,
  placeT = 0,
  hitT = 0,
  cam = { p: [0, 0, 0], r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1] };
function lookDir() {
  const c = Math.cos(P.pitch);
  return [-Math.sin(P.yaw) * c, Math.sin(P.pitch), -Math.cos(P.yaw) * c];
}
function ray(o, d, max, liq) {
  let p = o.map(Math.floor),
    t = 0,
    n = [0, 0, 0];
  const st = d.map((v) => (v > 0 ? 1 : -1)),
    td = d.map((v) => Math.abs(1 / (v || 1e-9))),
    tm = d.map((v, i) => (v > 0 ? p[i] + 1 - o[i] : o[i] - p[i]) * td[i]);
  while (t <= max) {
    const id = getB(p[0], p[1], p[2]);
    if (solid[id] || (liq && id)) return { p, n, t, id };
    const a = tm[0] < tm[1] ? (tm[0] < tm[2] ? 0 : 2) : tm[1] < tm[2] ? 1 : 2;
    t = tm[a];
    tm[a] += td[a];
    p = p.slice();
    p[a] += st[a];
    n = [0, 0, 0];
    n[a] = -st[a];
  }
  return null;
}
function aim() {
  if (P.rag) {
    target = tBody = null;
    return;
  }
  const o = [P.x, P.y + EYE, P.z],
    d = lookDir();
  target = ray(o, d, 5.2);
  let best = target ? target.t : 5.2;
  tBody = null;
  for (const b of bodies) {
    if (b.kind === 'drop') continue;
    const x = b.c[0] - o[0],
      y = b.c[1] - o[1],
      z = b.c[2] - o[2],
      t = x * d[0] + y * d[1] + z * d[2];
    if (t < 0 || t > best + 0.3) continue;
    const q = x * x + y * y + z * z - t * t;
    if (q < (b.size * 0.62) ** 2) {
      tBody = b;
      best = t;
    }
  }
  if (tBody) target = null;
}
function held() {
  const id = HOT[sel];
  return isTool(id) && (opt.inf || inv[id] > 0)
    ? { id, type: ((id - 24) / 3) | 0, tier: ((id - 24) % 3) + 1 }
    : null;
}
function wear(n = 1) {
  const h = held();
  if (!h || opt.inf) return;
  dur[h.id] -= n;
  if (dur[h.id] <= 0) {
    inv[h.id]--;
    dur[h.id] = inv[h.id] > 0 ? TDUR[h.tier - 1] : 0;
    toast(B[h.id].n + ' quebrou!');
    sfx.pop();
  }
  saveDirty = true;
  hud();
}
function mineSpeed(id) {
  if (opt.inf) return 3;
  const h = held(),
    ok = h && h.type === KIND[id];
  if (NEED[id] && !(ok && h.tier >= NEED[id])) return 0.3;
  return ok ? 1.1 + h.tier * 0.75 : 1;
}
function breakBlock(p, id) {
  const [x, y, z] = p;
  setB(x, y, z, 0);
  poke(x + 0.5, y + 0.5, z + 0.5, 0, 0, 0, -5, 2.4);
  sfx.pop();
  splat(x + 0.5, y + 0.5, z + 0.5, COL[id], 9);
  const hq = held(),
    need = NEED[id] || 0;
  wear();
  if (!opt.inf && need && !(hq && hq.type === 0 && hq.tier >= need)) {
    toast('Precisa de uma ' + TNAME[0] + ' ' + TMAT[need - 1] + ' (ou melhor) para coletar isso.');
    return;
  }
  if (id === FOLHAM && rnd() < 0.22) {
    const j = new Body('drop', x + 0.5, y + 0.5, z + 0.5, 0.3, JUJUBA);
    j.kick(rnd(-1.5, 1.5), 3, rnd(-1.5, 1.5), 1);
    bodies.push(j);
  }
  const b = new Body('drop', x + 0.5, y + 0.5, z + 0.5, 0.36, id);
  b.kick(rnd(-1.5, 1.5), 3.5, rnd(-1.5, 1.5), 1.5);
  bodies.push(b);
}
function use() {
  // clique direito
  if (tBody && tBody.ft === 'golem') {
    toast('Pesado demais para agarrar!');
    return;
  }
  if (tBody) {
    grab = tBody;
    grab.held = true;
    if (grab.kind === 'block' && grab.id === BOMBA && !grab.fuse) {
      grab.fuse = 2.4;
      sfx.fuse();
    }
    return;
  }
  if (!target) return;
  placeT = 0.24;
  if (target.id === BOMBA) {
    const [x, y, z] = target.p;
    setB(x, y, z, 0);
    const b = new Body('block', x + 0.5, y + 0.5, z + 0.5, 0.95, BOMBA);
    b.fuse = 2.2;
    b.kick(0, 3.5, 0, 0.6);
    bodies.push(b);
    sfx.fuse();
    toast('Corre! Vai estourar!');
    return;
  }
  if (target.id === BANCADA && !keys.KeyC) {
    openBag(3);
    return;
  }
  const id = HOT[sel];
  if (id === JUJUBA) {
    eat();
    return;
  }
  if (!isBlock(id)) return;
  const x = target.p[0] + target.n[0],
    y = target.p[1] + target.n[1],
    z = target.p[2] + target.n[2];
  if (y >= CH || solid[getB(x, y, z)]) return;
  if (!opt.inf && inv[id] <= 0) {
    toast('Acabou: ' + B[id].n);
    return;
  }
  if (
    x + 1 > P.x - PW &&
    x < P.x + PW &&
    z + 1 > P.z - PW &&
    z < P.z + PW &&
    y + 1 > P.y &&
    y < P.y + PH
  )
    return;
  setB(x, y, z, id);
  if (!opt.inf) inv[id]--;
  P.swing = 1;
  for (let a = 0; a < 8; a++) {
    const X = x + (a & 1),
      Y = y + ((a >> 1) & 1),
      Z = z + (a >> 2);
    if (!inWin(X, Y, Z)) continue;
    const i = nidx(X, Y, Z),
      s = [(a & 1) - 0.5, ((a >> 1) & 1) - 0.5, (a >> 2) - 0.5],
      w = (Math.min(opt.wob, 1.3) * (8 - CNT[i])) / 7;
    for (let k = 0; k < 3; k++) {
      D[i * 4 + k] -= s[k] * 0.5 * w;
      V[i * 3 + k] += s[k] * 5 * w;
    }
  }
  poke(x + 0.5, y + 0.5, z + 0.5, 0, 0, 0, 2.2, 2.6);
  sfx.place();
  hud();
}
function throwBlock() {
  if (P.rag) return;
  const id = HOT[sel];
  if (!isBlock(id)) return;
  if (!opt.inf && inv[id] <= 0) {
    toast('Acabou: ' + B[id].n);
    return;
  }
  if (!opt.inf) inv[id]--;
  hud();
  const d = lookDir(),
    o = [P.x, P.y + EYE - 0.15, P.z],
    h = ray(o, d, 1.1);
  const k = h ? Math.max(0, h.t - 0.5) : 0.9,
    b = new Body('block', o[0] + d[0] * k, o[1] + d[1] * k, o[2] + d[2] * k, 0.7, id);
  b.kick(P.vx + d[0] * 13, P.vy * 0.5 + d[1] * 13 + 2.5, P.vz + d[2] * 13, 1.6);
  if (id === BOMBA) {
    b.fuse = 2;
    sfx.fuse();
  }
  bodies.push(b);
  P.swing = 1;
  sfx.jump();
}
function stepActions(dt) {
  aim();
  P.swing = Math.max(0, P.swing - dt * 4.2);
  placeT -= dt;
  hitT -= dt;
  if (P.rag) {
    mining = 0;
    return;
  }
  const d = lookDir();
  if (mouseL && tBody && hitT <= 0) {
    hitT = 0.35;
    P.swing = 1;
    const b = tBody;
    for (let i = 0; i < 8; i++) {
      const w = (0.6 + 0.5 * rnd()) * (b.ft === 'golem' ? 0.12 : b.ft === 'roll' ? 0.55 : 1);
      b.V[i * 3] += d[0] * 10 * w;
      b.V[i * 3 + 1] += (d[1] * 8 + 4.5) * w;
      b.V[i * 3 + 2] += d[2] * 10 * w;
    }
    if (b.ft === 'golem') b.think = Math.max(b.think, 0.2);
    else b.think = b.foe ? 0.7 : 1.5;
    if (b.st === 'wind') b.st = '';
    {
      const h = held();
      b.hp -=
        (b.st === 'dizzy' ? 2 : 1) *
        (h ? (h.type === 3 ? 1.5 + h.tier * 1.5 : h.type === 1 ? 1 + h.tier * 0.8 : 1.5) : 1);
      wear(h && h.type === 3 ? 1 : 2);
    }
    splat(b.c[0], b.c[1], b.c[2], b.col || COL[b.id], 6);
    sfx.hit();
  }
  if (mouseL && target) {
    const k = target.p.join();
    if (k !== mineKey) {
      mineKey = k;
      mining = 0;
    }
    const def = B[target.id];
    mining += (dt / def.t) * mineSpeed(target.id);
    if (P.swing <= 0) {
      P.swing = 1;
      const p = target.p,
        n = target.n;
      poke(
        p[0] + 0.5 + n[0] * 0.5,
        p[1] + 0.5 + n[1] * 0.5,
        p[2] + 0.5 + n[2] * 0.5,
        -n[0] * 4,
        -n[1] * 4,
        -n[2] * 4,
        0,
        1.5,
      );
      squish(0.2, 650, 0.09);
    }
    poke(
      target.p[0] + 0.5,
      target.p[1] + 0.5,
      target.p[2] + 0.5,
      0,
      0,
      0,
      -26 * dt * Math.min(mining, 1),
      1.3,
    );
    if (mining >= 1) {
      mining = 0;
      breakBlock(target.p, target.id);
    }
  } else mining = 0;
  if (mouseR && placeT <= 0 && !grab && target && target.id !== BOMBA) use();
  if (grab) {
    const b = grab;
    if (!mouseR || bodies.indexOf(b) < 0 || !near(b.c, 9)) {
      b.held = false;
      grab = null;
    } else {
      const g = [P.x + d[0] * 2.7, P.y + EYE + d[1] * 2.7, P.z + d[2] * 2.7];
      for (let i = 0; i < 8; i++) {
        const w = (i >> 1) & 1 ? 1.5 : 0.5;
        for (let a = 0; a < 3; a++) b.V[i * 3 + a] += ((g[a] - b.c[a]) * 70 * w - b.vc[a] * 9) * dt;
        b.V[i * 3 + 1] += GR * dt;
      }
    }
  }
}

/* ---------- matrizes e desenho ---------- */
function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      o[c * 4 + r] =
        a[r] * b[c * 4] +
        a[4 + r] * b[c * 4 + 1] +
        a[8 + r] * b[c * 4 + 2] +
        a[12 + r] * b[c * 4 + 3];
  return o;
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  norm = (a) => {
    const l = Math.hypot(...a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  rp = (i) => [RX[i * 3], RX[i * 3 + 1], RX[i * 3 + 2]];
function viewM(p, r, u, f) {
  return new Float32Array([
    r[0],
    u[0],
    -f[0],
    0,
    r[1],
    u[1],
    -f[1],
    0,
    r[2],
    u[2],
    -f[2],
    0,
    -dot(r, p),
    -dot(u, p),
    dot(f, p),
    1,
  ]);
}
function persp(fy, as, n, f) {
  const t = 1 / Math.tan(fy / 2);
  return new Float32Array([
    t / as,
    0,
    0,
    0,
    0,
    t,
    0,
    0,
    0,
    0,
    (f + n) / (n - f),
    -1,
    0,
    0,
    (2 * f * n) / (n - f),
    0,
  ]);
}
function planes(m) {
  const p = [];
  for (let i = 0; i < 3; i++)
    for (const s of [1, -1])
      p.push([m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]]);
  return p;
}
function visible(pl, x, z) {
  for (const p of pl) {
    const X = p[0] > 0 ? x + 17 : x - 1,
      Y = p[1] > 0 ? CH : 0,
      Z = p[2] > 0 ? z + 17 : z - 1;
    if (p[0] * X + p[1] * Y + p[2] * Z + p[3] < 0) return false;
  }
  return true;
}
let camL = 9,
  fov = (75 * Math.PI) / 180,
  VP,
  curE = null,
  fpv = true;
function calcCam(dt) {
  const d = lookDir(),
    b = basis(P.yaw);
  let r = b.r,
    f = d,
    u = cross(r, f),
    p;
  fpv = P.rag ? !P.ragCam3 : !P.cam3;
  if (fpv && P.rag) {
    const up = norm(sub(rp(0), rp(1))),
      rt = norm(sub(rp(12), rp(11)));
    let ff = norm(cross(up, rt));
    const rr = norm(cross(ff, up)),
      cp = Math.cos(P.pitch),
      sp = Math.sin(P.pitch);
    f = norm([ff[0] * cp + up[0] * sp, ff[1] * cp + up[1] * sp, ff[2] * cp + up[2] * sp]);
    const k = 1 - Math.exp(-9 * dt);
    f = norm(cam.f.map((v, i) => lerp(v, f[i], k)));
    let r2 = norm(cam.r.map((v, i) => lerp(v, rr[i], k)));
    u = norm(cross(r2, f));
    r = cross(f, u);
    p = [RX[0] + up[0] * 0.05, RX[1] + up[1] * 0.05, RX[2] + up[2] * 0.05];
  } else if (fpv) {
    const hs = clamp(Math.hypot(P.vx, P.vz) / 5, 0, 1.4),
      bob = P.ground ? Math.abs(Math.sin(P.phase)) * 0.055 * hs : 0;
    p = [P.x + P.sink[0], P.y + EYE - P.low * 0.22 + P.sink[1] + bob, P.z + P.sink[2]];
    const ro = Math.sin(P.phase) * 0.008 * hs;
    u = norm(u.map((v, i) => v + r[i] * ro));
    r = cross(f, u);
  } else {
    const o = P.rag
        ? [RX[3], RX[4] + 0.5, RX[5]]
        : [P.x + P.sink[0], P.y + 1.5 + P.sink[1], P.z + P.sink[2]],
      bk = [-d[0], -d[1], -d[2]],
      h = ray(o, bk, 4.6),
      l = h ? Math.max(0.3, h.t - 0.25) : 4.4;
    camL = l;
    p = [o[0] + bk[0] * l, o[1] + bk[1] * l, o[2] + bk[2] * l];
  }
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 1.6);
    const s = shake * shake * 0.25;
    p = p.map((v) => v + rnd(-s, s));
  }
  cam = { p, r, u, f };
}
// caixas moles: 8 cantos
const CO = new Float32Array(24);
function boneBox(a, b, wa, wb, dep, rt, ext, out = CO) {
  const y = sub(b, a),
    l = Math.hypot(...y) || 1e-4,
    yn = [y[0] / l, y[1] / l, y[2] / l];
  let x = sub(
    rt,
    yn.map((v) => v * dot(rt, yn)),
  );
  x = norm(Math.hypot(...x) < 0.05 ? cross(yn, [0, 1, 0.3]) : x);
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
const LAR = lin('#8a4632'),
  LAR2 = lin('#58a89c'),
  FOLHA = lin('#c4762f'),
  CALC = lin('#3d4759'),
  WHITE = [0.95, 0.95, 0.95],
  DARK = [0.02, 0.01, 0.03],
  BLUSH = lin('#ff5a6e'),
  CALD = lin('#a8541f');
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
  const l = lightAt(P.x, P.y + 1, P.z),
    m = [l[0], l[1], 0, 0.8],
    rt = norm(sub(rp(11), rp(12)));
  const limb = (a, b, w0, w1, c) => {
    const A = rp(a),
      C = rp(b),
      q = clamp(Math.sqrt(pd(a, b) / (Math.hypot(...sub(A, C)) + 0.01)), 0.6, 1.35);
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
      up = norm(sub(H, C)),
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
    face(co, l, P.rag || T % 3.7 < 0.1, 0.55, 0.2, 0.9);
    if (P.rag) draw(mBall, co, DARK, m, [0.4, 0.2, 0.93], [0.2, 0.2, 0.08]);
    else draw(mPill, co, DARK, m, [0.4, 0.27, 0.95], [0.2, 0.06, 0.05]);
    draw(mBall, co, BLUSH, m, [0.08, 0.3, 0.9], [0.16, 0.12, 0.08]);
    draw(mBall, co, BLUSH, m, [0.76, 0.3, 0.9], [0.16, 0.12, 0.08]);
    draw(mPill, co, CALD, m, [0.46, 0.95, 0.46], [0.08, 0.25, 0.08]);
    draw(mBall, co, FOLHA, m, [0.48, 1.1, 0.36], [0.5, 0.12, 0.28]);
  }
}
const TC = new Float32Array(24);
// mesma variação de cor que o terreno usa, para o bloco não mudar de cor ao cair
function fallCol(id, x, z) {
  const c = COL[id];
  if (id === FOLHAM)
    return mix3(c, [0.72, 0.3, 0.03], 0.35 + 0.35 * Math.sin(x * 0.13 + 2) * Math.sin(z * 0.11));
  if (id === MORANGO)
    return mix3(
      c,
      [c[0] * 0.62, c[1] * 1.05, c[2] * 0.7],
      0.4 + 0.35 * Math.sin(x * 0.21) * Math.sin(z * 0.17 + 1),
    );
  return c;
}
const RING = lin('#a9793f'),
  TEAL = lin('#4fb3a5'),
  GLOW = [1.6, 0.75, 0.15],
  MOSS = lin('#c4762f');
function drawFoe(b, l) {
  const m = [l[0], l[1], 0.1, 1],
    ft = b.ft;
  if (ft === 'spit') {
    const w = b.think < 0.45 && b.ground > 0 ? 0.07 * Math.sin(T * 30) : 0;
    draw(mPill, TC, b.col, m, [-w, 0, -w], [1 + 2 * w, 1, 1 + 2 * w]);
    draw(mPill, TC, RING, m, [0.06, 0.86, 0.06], [0.88, 0.18, 0.88]);
    draw(mBall, TC, DARK, m, [0.17, 0.9, 0.17], [0.66, 0.17, 0.66]);
    draw(mBall, TC, SEIVA, [l[0], l[1], 0.35, 0], [0.27, 0.93, 0.27], [0.46, 0.13, 0.46]);
    for (const [x, z] of [
      [-0.14, 0.36],
      [0.86, 0.36],
      [0.36, -0.14],
      [0.36, 0.86],
    ])
      draw(mBall, TC, COL[FOLHAM], m, [x, 0.02, z], [0.28, 0.13, 0.28]);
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
        const a = T * 5 + i * 2.1;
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
      draw(mPill, boneBox(a, t, 0.22, 0.5, 0.04, fw, 0.04), COL[FOLHAM], e);
      draw(mPill, boneBox(a, u, 0.16, 0.34, 0.04, fw, 0.03), MOSS, e);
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
    draw(mBox, TC, MOSS, m, [-0.04, 0.86, -0.04], [1.08, 0.2, 1.08]);
    draw(mBox, TC, COL[UVA], m, [-0.03, 0.08, -0.03], [1.06, 0.2, 1.06]);
    draw(mPill, TC, DARK, m, [0.16, 0.5, 0.95], [0.68, 0.24, 0.08]);
    const e = [l[0], l[1], 1.2, 0];
    for (const x of [0.24, 0.6]) draw(mBox, TC, GLOW, e, [x, 0.55, 1], [0.16, 0.12, 0.05]);
    draw(mBox, TC, DARK, m, [0.3, 0.32, 0.97], [0.4, 0.08, 0.05]);
    const up = b.ground > 0 ? 0 : 0.28;
    for (const x of [-0.36, 1.02]) {
      draw(mBox, TC, COL[UVA], m, [x, 0.05 + up, 0.2], [0.34, 0.42, 0.6]);
      draw(mBox, TC, b.col, m, [x + 0.05, 0.4 + up, 0.28], [0.24, 0.3, 0.4]);
    }
    for (const x of [0.12, 0.56]) draw(mBox, TC, COL[UVA], m, [x, -0.05, 0.1], [0.32, 0.14, 0.85]);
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
          g.X[k] + (((i >> k) & 1) - 0.5) * 0.34 * (1 + 0.18 * Math.sin(T * 19 + k * 2));
    const l = lightAt(...g.X);
    draw(mBall, TC, SEIVA, [l[0], l[1], 0.35, 0]);
  }
  for (const b of bodies) {
    if (pl && !near(b.c, 60)) continue;
    for (let i = 0; i < 24; i++) TC[i] = b.X[i] + b.off[i % 3];
    const l = lightAt(b.c[0], b.c[1] + 0.3, b.c[2]);
    if (b.foe) drawFoe(b, l);
    else if (b.kind === 'mob') {
      const m = [l[0], l[1], 0.0, 1];
      draw(mBox, TC, b.col, m);
      draw(mPill, TC, CALD, m, [-0.05, 0.8, -0.05], [1.1, 0.27, 1.1]);
      draw(mPill, TC, CALD, m, [0.1, 0.62, 0.86], [0.16, 0.3, 0.16]);
      draw(mPill, TC, CALD, m, [0.72, 0.55, 0.86], [0.14, 0.35, 0.16]);
      draw(mPill, TC, b.col, m, [0.46, 1.02, 0.46], [0.07, 0.25, 0.07]);
      draw(mBall, TC, COL[FOLHAM], m, [0.42, 1.2, 0.34], [0.36, 0.1, 0.2]);
      face(TC, l, b.blink < 0, 0.45, 0.2, 0.93);
      draw(mPill, TC, DARK, m, [0.43, 0.22, 0.96], [0.14, 0.06, 0.05]);
      for (const x of [0.12, 0.6]) draw(mBall, TC, b.col, m, [x, -0.05, 0.7], [0.28, 0.16, 0.42]);
    } else {
      let c = COL[b.id],
        e = b.id === LUZ ? 1.1 : b.id === ACUCAR ? 0.4 : 0;
      if (b.fuse > 0 && Math.sin(b.fuse * b.fuse * -14) > 0) {
        c = [1, 0.9, 0.7];
        e = 0.8;
      }
      draw(mBox, TC, c, [l[0], l[1], e, 1]);
      if (b.id === MORANGO || b.id === CHANTI)
        draw(mBox, TC, COL[CHOCO], [l[0], l[1], 0, 1], [-0.015, -0.02, -0.015], [1.03, 0.6, 1.03]);
      if (b.id === BOMBA)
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
  for (const f of falls) {
    if (Math.hypot(f.x - P.x, f.z - P.z) > 60) continue;
    const st = Math.min(f.v * 0.006, 0.09),
      w = 0.5 - st * 0.6;
    f.ids.forEach((id, n) => {
      for (let i = 0; i < 8; i++) {
        const sw = st * 0.5 * Math.sin(T * 17 + (n + ((i >> 1) & 1)) * 1.3 + f.x);
        TC[i * 3] = f.x + 0.5 + ((i & 1) * 2 - 1) * w + sw;
        TC[i * 3 + 1] = f.y + n + ((i >> 1) & 1) * (1 + st) - st * 0.5;
        TC[i * 3 + 2] = f.z + 0.5 + ((i >> 2) * 2 - 1) * w + sw;
      }
      const l = lightAt(f.x + 0.5, f.y + n + 0.5, f.z + 0.5),
        e = id === LUZ ? 1.1 : 0,
        ore = id >= 13 && id <= 15;
      draw(mBox, TC, fallCol(ore ? UVA : id, f.x + 0.5, f.z + 0.5), [l[0], l[1], e, 1]);
      if (id === MORANGO || id === CHANTI)
        draw(mBox, TC, COL[CHOCO], [l[0], l[1], 0, 1], [-0.015, -0.02, -0.015], [1.03, 0.6, 1.03]);
      if (id === BOMBA)
        draw(
          mBox,
          TC,
          [0.9, 0.9, 0.9],
          [l[0], l[1], 0, 0],
          [-0.02, 0.38, -0.02],
          [1.04, 0.24, 1.04],
        );
      if (ore)
        draw(mBox, TC, COL[id], [l[0], l[1], 0.2, 0], [-0.02, 0.3, -0.02], [1.04, 0.3, 1.04]);
    });
  }
  for (const p of drops) {
    const s = p.s * Math.min(1, p.life * 3),
      v = Math.min(0.12, Math.hypot(...p.V) * 0.012);
    for (let i = 0; i < 8; i++) {
      const t = ((i >> 1) & 1) - 0.5;
      TC[i * 3] = p.X[0] + ((i & 1) - 0.5) * s + t * p.V[0] * v * 0.2;
      TC[i * 3 + 1] = p.X[1] + t * (s + Math.abs(p.V[1]) * v * 0.1);
      TC[i * 3 + 2] = p.X[2] + ((i >> 2) - 0.5) * s + t * p.V[2] * v * 0.2;
    }
    const l = lightAt(...p.X);
    draw(mBall, TC, p.col, [l[0], l[1], 0, 0]);
  }
}
// braço em primeira pessoa, com mola
const sw = [0, 0, 0],
  swV = [0, 0, 0];
let lastYaw = 0,
  lastPitch = 0;
function stepArm(dt) {
  const dy = P.yaw - lastYaw,
    dp = P.pitch - lastPitch;
  lastYaw = P.yaw;
  lastPitch = P.pitch;
  swV[0] += dy * 2.6;
  swV[1] -= dp * 2.6 + P.vy * dt * 0.35;
  const hs = clamp(Math.hypot(P.vx, P.vz) / 5, 0, 1.4);
  swV[1] += Math.sin(P.phase * 2) * hs * dt * 4;
  swV[0] += Math.cos(P.phase) * hs * dt * 3;
  for (let a = 0; a < 3; a++) {
    swV[a] += ((-sw[a] * 170) / opt.wob - swV[a] * 7) * dt;
    sw[a] = clamp(sw[a] + swV[a] * dt, -0.28, 0.28);
  }
}
function camPt(x, y, z) {
  const { p, r, u, f } = cam;
  return [0, 1, 2].map((k) => p[k] + r[k] * x + u[k] * y - f[k] * z);
}
function drawArm() {
  const l = lightAt(...cam.p),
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
  const id = HOT[sel];
  if (!id) return;
  const ht = held();
  if (ht || id === VARETA) {
    const q = (x, y, z) =>
        camPt(x - s * 0.24 + sw[0] * 1.2, y - s * 0.14 + sw[1] * 1.2, z - s * 0.24),
      tc = ht ? COL[id] : LAR,
      wd = COL[VARETA],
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
  if (!opt.inf && inv[id] <= 0) return;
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
  const e = id === LUZ ? 1.1 : 0;
  draw(mBox, co, COL[id], [l[0], l[1], e, 1]);
  if (id === MORANGO || id === CHANTI)
    draw(mBox, co, COL[CHOCO], [l[0], l[1], 0, 1], [-0.015, -0.02, -0.015], [1.03, 0.6, 1.03]);
  if (id === BOMBA)
    draw(mBox, co, [0.9, 0.9, 0.9], [l[0], l[1], 0, 0], [-0.02, 0.38, -0.02], [1.04, 0.24, 1.04]);
}
let day = 0.12,
  dayF = 1;
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
function env() {
  const a = day * Math.PI * 2,
    sun = norm([Math.cos(a), Math.sin(a), 0.35]),
    h = sun[1];
  dayF = smooth(-0.12, 0.25, h);
  const dusk = Math.max(0, 1 - Math.abs(h) / 0.32) * 0.8;
  const top = mix3([0.012, 0.012, 0.055], [0.15, 0.4, 0.62], dayF),
    hor = mix3(
      mix3([0.03, 0.03, 0.1], [0.78, 0.79, 0.72], dayF),
      [1, 0.42, 0.3],
      dusk * smooth(-0.25, 0.05, h),
    );
  const L = h > -0.03 ? sun : sun.map((v) => -v),
    k = h > -0.03 ? smooth(-0.03, 0.18, h) : smooth(0.03, 0.2, -h);
  return {
    sun,
    L,
    top,
    hor,
    lc:
      h > -0.03
        ? mix3([1.3, 0.6, 0.32], [1.25, 1.1, 0.88], smooth(0.05, 0.4, h)).map((v) => v * k)
        : [0.13 * k, 0.19 * k, 0.3 * k],
    amb: mix3([0.075, 0.085, 0.17], [0.5, 0.6, 0.68], dayF),
  };
}
function shadowM(L) {
  const f = L.map((v) => -v),
    r = norm(cross(f, [0, 1, 0.01])),
    u = cross(r, f),
    R = 38,
    tx = (2 * R) / SHN,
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
  gl.uniform3i(p.u.uBase, base[0], base[2] * 0 + base[1], base[2]);
  gl.uniform1f(p.u.uT2, T);
  gl.uniform1f(p.u.uWob, opt.wob);
}
function setC(p, E, sm, fogC, fog) {
  gl.uniform3fv(p.u.uCam, cam.p);
  gl.uniform3fv(p.u.uL, E.L);
  gl.uniform3fv(p.u.uLc, E.lc);
  gl.uniform3fv(p.u.uAmb, E.amb);
  gl.uniform3fv(p.u.uFogC, fogC);
  gl.uniform1f(p.u.uFog, fog);
  if (p.u.uT) gl.uniform1f(p.u.uT, T);
  gl.uniform1f(p.u.uShOn, opt.sh ? 1 : 0);
  gl.uniform1f(p.u.uPx, opt.px ? 1 : 0);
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
  if (fieldAwake > 0 || T < 1)
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, NX, NZ, NY, gl.RGBA, gl.FLOAT, D);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, sTex);
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  if (opt.sh) {
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sFb);
    gl.viewport(0, 0, SHN, SHN);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    gl.disable(gl.CULL_FACE);
    setT(pTS, sm);
    const pl = planes(sm);
    for (const c of chunks.values())
      if (c.o && visible(pl, c.cx * 16, c.cz * 16)) drawChunk(pTS, c, 'o');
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
  VP = mul(persp(fov, as, 0.05, 500), viewM(cam.p, cam.r, cam.u, cam.f));
  const wet = inWater(...cam.p);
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
  gl.uniform1f(pK.u.uT, T);
  gl.uniform1f(pK.u.uNight, 1 - dayF);
  gl.uniform2f(pK.u.uCamXZ, cam.p[0], cam.p[2]);
  gl.bindVertexArray(lineVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  const fog = wet ? 20 : opt.rd * 16 - 4,
    fc = wet ? [0.05, 0.25, 0.6].map((v) => v * (0.15 + 0.85 * dayF)) : E.hor,
    pl = planes(VP),
    vis = [];
  for (const c of chunks.values())
    if ((c.o || c.t) && visible(pl, c.cx * 16, c.cz * 16)) {
      c.d = (c.cx * 16 + 8 - cam.p[0]) ** 2 + (c.cz * 16 + 8 - cam.p[2]) ** 2;
      vis.push(c);
    }
  vis.sort((a, b) => a.d - b.d);
  setT(pT, VP);
  setC(pT, E, sm, fc, fog);
  gl.enable(gl.CULL_FACE);
  for (const c of vis) if (c.o) drawChunk(pT, c, 'o');
  gl.disable(gl.CULL_FACE);
  curE = pE;
  gl.useProgram(pE.p);
  gl.uniformMatrix4fv(pE.u.uVP, false, VP);
  setC(pE, E, sm, fc, fog);
  drawBodies(false);
  if (!fpv) {
    if (camL > 1.1) drawPlayer(true);
  } else if (P.rag) drawPlayer(false);
  if (target && running) {
    const v = [],
      q = [];
    for (let i = 0; i < 8; i++) {
      const X = target.p[0] + (i & 1),
        Y = target.p[1] + ((i >> 1) & 1),
        Z = target.p[2] + (i >> 2),
        o = [0, 0, 0];
      nodeDisp(X, Y, Z, o);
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
  for (let i = vis.length; i--;) if (vis[i].t) drawChunk(pT, vis[i], 't');
  gl.disable(gl.BLEND);
  if (fpv && !P.rag && running) {
    gl.useProgram(pE.p);
    gl.depthRange(0, 0.02);
    const v = mul(persp(1.2, as, 0.05, 10), viewM(cam.p, cam.r, cam.u, cam.f));
    gl.uniformMatrix4fv(pE.u.uVP, false, v);
    gl.uniform1f(pE.u.uShOn, 0);
    drawArm();
    gl.depthRange(0, 1);
  }
  gl.bindVertexArray(null);
}

/* ---------- interface ---------- */
const hudBar = $('bar');
HOT.forEach((id, i) => {
  const s = document.createElement('div');
  s.className = 'slot';
  s.innerHTML = `<i>${(i + 1) % 10}</i><div class="ico"></div><b></b><u></u>`;
  hudBar.append(s);
});
const durCss = (id) => {
  if (!isTool(id) || opt.inf || !dur[id]) return '';
  const f = dur[id] / TDUR[(id - 24) % 3];
  return f >= 1
    ? ''
    : `display:block;width:${f * 76}%;background:${f > 0.5 ? '#8fc14f' : f > 0.2 ? '#f0b030' : '#e04a2c'}`;
};
const icoC = {};
function ico(id) {
  if (!id) return 'none';
  if (icoC[id]) return icoC[id];
  const c = document.createElement('canvas');
  c.width = c.height = 12;
  const g = c.getContext('2d'),
    R = (x, y, w, h, k) => {
      g.fillStyle = k;
      g.fillRect(x, y, w, h);
    };
  let q = id * 977;
  const rn = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const fill = (k, y0 = 0, y1 = 12) => {
    for (let y = y0; y < y1; y++)
      for (let x = 0; x < 12; x++) {
        R(x, y, 1, 1, k);
        const v = rn();
        R(x, y, 1, 1, v < 0.5 ? `rgba(0,0,0,${0.22 * v})` : `rgba(255,255,255,${0.2 * (v - 0.5)})`);
      }
  };
  const W = B[VARETA].c,
    W2 = '#7d6249',
    M = B[id].c;
  if (isTool(id)) {
    const t = ((id - 24) / 3) | 0;
    for (let i = 0; i < (t === 3 ? 4 : 9); i++) {
      R(1 + i, 10 - i, 1, 1, W);
      R(2 + i, 10 - i, 1, 1, W2);
    }
    const px = (...a) =>
      a.forEach(([x, y, w, h]) => {
        R(x, y, w, h, M);
        R(x, y + h - 1, w, 1, '#0004');
      });
    if (t === 0) px([3, 1, 5, 2], [2, 2, 2, 2], [8, 2, 2, 2], [9, 4, 2, 4]);
    if (t === 1) px([4, 1, 5, 3], [4, 3, 3, 3], [8, 3, 3, 2]);
    if (t === 2) px([7, 1, 4, 4], [8, 0, 3, 1]);
    if (t === 3) {
      for (let i = 0; i < 7; i++) px([4 + i, 7 - i, 2, 1]);
      px([2, 6, 2, 1], [5, 9, 1, 2]);
    }
  } else if (id === VARETA)
    for (let i = 0; i < 9; i++) {
      R(1 + i, 10 - i, 1, 1, W);
      R(2 + i, 10 - i, 1, 1, W2);
    }
  else if (id === JUJUBA) {
    R(3, 4, 6, 6, M);
    R(2, 5, 8, 4, M);
    R(3, 5, 2, 2, '#fff7');
    R(6, 1, 1, 3, W2);
    R(7, 1, 3, 2, B[1].c);
  } else if (id === MORANGO || id === CHANTI) {
    fill(B[2].c);
    fill(M, 0, 5);
    for (let x = 0; x < 12; x++) R(x, 5, 1, (rn() * 3) | 0, M);
  } else if (id >= 13 && id <= 15) {
    fill(B[3].c);
    for (const [x, y] of [
      [2, 2],
      [7, 4],
      [3, 8],
    ]) {
      R(x, y, 3, 2, M);
      R(x + 1, y - 1, 2, 1, M);
    }
  } else {
    fill(M);
    if (id === PLACA) for (const y of [3, 7, 11]) R(0, y, 12, 1, '#0005');
    if (id === TIJOLO)
      for (const y of [3, 7, 11]) {
        R(0, y, 12, 1, '#0006');
        R(y === 7 ? 8 : 3, y - 3, 1, 3, '#0006');
      }
    if (id === CARAMELO) for (const x of [2, 5, 9]) R(x, 0, 1, 12, '#0003');
    if (id === BOMBA) R(0, 4, 12, 3, '#e8dcc4');
    if (id === LIMAO) {
      R(3, 3, 6, 1, '#e6dc90');
      R(3, 8, 6, 1, '#e6dc90');
      R(3, 3, 1, 6, '#e6dc90');
      R(8, 3, 1, 6, '#e6dc90');
    }
    if (id === BANCADA) {
      R(0, 0, 12, 4, B[17].c);
      R(0, 4, 2, 8, '#0007');
      R(10, 4, 2, 8, '#0007');
    }
    if (id === LUZ) R(4, 4, 4, 4, '#fff9');
  }
  return (icoC[id] = `url(${c.toDataURL()}) 0 0/100% 100% no-repeat`);
}
for (const k of ['hp']) $(k).innerHTML = '<i></i>'.repeat(10);
function stats() {
  for (const k of ['hp'])
    [...$(k).children].forEach((e, i) =>
      e.style.setProperty('--f', clamp(P[k] - i * 2, 0, 2) * 50 + '%'),
    );
  $('air').textContent = P.air < 11.5 ? 'Fôlego ' + Math.max(0, Math.ceil(P.air)) : '';
  $('stats').style.display = opt.inf ? 'none' : '';
}
function hud() {
  stats();
  HOT.forEach((id, i) => {
    if (id && !opt.inf && inv[id] <= 0) HOT[i] = 0;
  });
  [...hudBar.children].forEach((s, i) => {
    const n = inv[HOT[i]];
    s.querySelector('.ico').style.background = ico(HOT[i]);
    s.classList.toggle('on', i === sel);
    s.querySelector('b').textContent =
      !HOT[i] || (isTool(HOT[i]) && n < 2) ? '' : opt.inf ? '∞' : n;
    s.querySelector('u').style.cssText = durCss(HOT[i]);
  });
}
let nameT;
function select(i) {
  sel = (i + 10) % 10;
  hud();
  $('name').textContent = HOT[sel] ? B[HOT[sel]].n : '';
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
function shape() {
  let x0 = 9,
    y0 = 9,
    x1 = -1,
    y1 = -1;
  for (let i = 0; i < GS * GS; i++)
    if (grid[i]) {
      const x = i % GS,
        y = (i / GS) | 0;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1,
    h = y1 - y0 + 1,
    c = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const g = grid[(y + y0) * GS + x + x0];
      c.push(g ? g.id : 0);
    }
  return { w, h, c };
}
function match() {
  const g = shape();
  if (!g) return null;
  return (
    RC.find(
      (r) =>
        r.w === g.w &&
        r.h === g.h &&
        (r.c.every((v, i) => v === g.c[i]) ||
          r.c.every((v, i) => v === g.c[((i / g.w) | 0) * g.w + g.w - 1 - (i % g.w)])),
    ) || null
  );
}
function clearGrid() {
  for (const g of grid) if (g) give(g.id, g.n);
  grid = [];
}
function putCell(i) {
  const g = grid[i];
  if (pick && (opt.inf || inv[pick] > 0) && (!g || g.id === pick) && !isTool(pick)) {
    if (!opt.inf) inv[pick]--;
    if (g) g.n++;
    else grid[i] = { id: pick, n: 1 };
    squish(0.15, 700, 0.07);
  } else if (g) takeCell(i);
}
function takeCell(i) {
  const g = grid[i];
  if (!g) return;
  if (!opt.inf) give(g.id);
  if (--g.n <= 0) grid[i] = null;
}
function craft() {
  const r = match();
  if (!r) return;
  for (let i = 0; i < 9; i++) if (grid[i] && --grid[i].n <= 0) grid[i] = null;
  give(r.o, r.q);
  sfx.craft();
  stepGoals();
}
function autoFill(r) {
  clearGrid();
  r.c.forEach((id, i) => {
    if (id) {
      if (!opt.inf) inv[id]--;
      grid[((i / r.w) | 0) * GS + (i % r.w)] = { id, n: 1 };
    }
  });
}
const need = (r) => {
  const m = {};
  for (const id of r.c) if (id) m[id] = (m[id] || 0) + 1;
  return m;
};
function total(id) {
  let n = inv[id];
  for (const g of grid) if (g && g.id === id) n += g.n;
  return n;
}
function setSlot(i) {
  if (!pick) return;
  const o = HOT.indexOf(pick);
  if (o >= 0) HOT[o] = HOT[i];
  HOT[i] = pick;
  saveDirty = true;
  sfx.place();
}
function bagUI() {
  hud();
  const cell = (id, n, at) =>
    `<div class="cell" ${at}><div class="ico" style='background:${ico(id)}'></div>${n > 1 ? `<b>${n}</b>` : ''}<u style="${durCss(id)}"></u></div>`;
  $('bagT').textContent = GS === 3 ? 'Bancada' : 'Mochila';
  $('grid').style.gridTemplateColumns = `repeat(${GS},56px)`;
  let h = '';
  for (let i = 0; i < GS * GS; i++)
    h += cell(grid[i] ? grid[i].id : 0, grid[i] ? grid[i].n : 0, `data-cell="${i}"`);
  $('grid').innerHTML = h;
  const m = match();
  $('out').innerHTML = m ? cell(m.o, m.q, 'data-out="1"') : cell(0, 0, '');
  $('outN').textContent = m ? B[m.o].n : '';
  h = '';
  for (let id = 1; id < 36; id++) {
    if (!B[id] || id === CALDA || id === BALA || (!opt.inf && !inv[id])) continue;
    h += `<button class="it${pick === id ? ' sel' : ''}" data-id="${id}"><div class="ico" style='background:${ico(id)}'></div><span>${B[id].n} <b>${opt.inf ? '∞' : inv[id]}</b></span></button>`;
  }
  $('inv').innerHTML = h || 'Vazia. Quebre um tronco para começar!';
  $('hb').innerHTML = HOT.map((id, i) => cell(id, opt.inf ? 0 : inv[id], `data-slot="${i}"`)).join(
    '',
  );
  $('recs').innerHTML = '';
  for (const r of RC) {
    const big = r.w > GS || r.h > GS,
      nd = need(r),
      d = document.createElement('button');
    d.className = 'rec';
    d.disabled = big || (!opt.inf && !Object.entries(nd).every(([i, q]) => total(+i) >= q));
    d.innerHTML = `<div class="mini" style="grid-template-columns:repeat(${r.w},14px)">${r.c.map((id) => `<i style='background:${id ? ico(id) : '#ffffff12'}'></i>`).join('')}</div><div>${r.q > 1 ? r.q + 'x ' : ''}${B[r.o].n}<small>${
      big
        ? 'Precisa da Bancada'
        : Object.entries(nd)
            .map(([i, q]) => q + ' ' + B[i].n)
            .join(' + ')
    }</small></div><div class="ico" style='background:${ico(r.o)}'></div>`;
    d.onclick = () => {
      autoFill(r);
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
      ghost.style.background = ico(pick);
    }
    if (pick === JUJUBA && e.button === 2) eat();
  } else if (d.cell) e.button === 2 ? takeCell(+d.cell) : putCell(+d.cell);
  else if (d.out) craft();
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
  if (t.dataset.cell) putCell(+t.dataset.cell);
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
  $(id).value = opt[k];
  $(id).oninput = (e) => {
    opt[k] = +e.target.value;
    store.set('jellycraft.opt', opt);
    if (k === 'vol' && master) master.gain.value = opt.vol;
    fieldAwake = 2;
  };
}
for (const [id, k] of [
  ['oSh', 'sh'],
  ['oInf', 'inf'],
  ['oPx', 'px'],
]) {
  $(id).checked = opt[k];
  $(id).onchange = (e) => {
    opt[k] = e.target.checked;
    store.set('jellycraft.opt', opt);
    hud();
  };
}
$('oGrav').value = opt.grav;
$('oGrav').onchange = (e) => {
  opt.grav = +e.target.value;
  store.set('jellycraft.opt', opt);
};
let lockT = -1e4,
  GS = 2,
  grid = [],
  pick = 0,
  running = false,
  noLock = false,
  bagOpen = false,
  tips = 0,
  locking = false;
function clearInput() {
  for (const k in keys) keys[k] = false;
  mouseL = mouseR = false;
}
function play() {
  clearGrid();
  initAudio();
  running = true;
  bagOpen = false;
  $('menu').classList.add('hide');
  $('bag').classList.add('hide');
  $('hud').classList.remove('hide');
  clearInput();
  hud();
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
  clearGrid();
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
  GS = n === 3 ? 3 : 2;
  stepGoals();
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
  if (save || saveDirty || edits.size) {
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
  seed = (Math.random() * 1e9) | 0;
  edits = new Map();
  inv = newInv();
  goal = 0;
  dur = {};
  grid = [];
  HOT.fill(0);
  HOT[9] = JUJUBA;
  P.hp = 20;
  P.dead = P.night = 0;
  P.air = 12;
  P.fly = false;
  save = null;
  for (const c of chunks.values()) {
    upload(c.o, null, 0);
    upload(c.t, null, 0);
  }
  chunks.clear();
  lastK = -1;
  bodies.length = drops.length = flow.length = falls.length = treeQ.length = globs.length = 0;
  P.stuck = null;
  P.slow = 0;
  $('sap').style.opacity = 0;
  gq.clear();
  if (P.rag) endRag();
  day = 0.12;
  respawn();
  base[1] = -1e6;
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
  const k = 0.0023 * opt.sens;
  P.yaw -= clamp(e.movementX, -250, 250) * k;
  P.pitch = clamp(P.pitch - clamp(e.movementY, -250, 250) * k, -1.55, 1.55);
});
cv.addEventListener('mousedown', (e) => {
  if (!running) return;
  if (!document.pointerLockElement && noLock) lock();
  if (e.button === 0) {
    mouseL = true;
    hitT = 0;
  }
  if (e.button === 2 && !P.rag) {
    mouseR = true;
    aim();
    use();
  }
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseL = false;
  if (e.button === 2) mouseR = false;
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener(
  'wheel',
  (e) => {
    if (running) select(sel + (e.deltaY > 0 ? 1 : -1));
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
  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code.startsWith('Digit')) select((+e.code[5] + 9) % 10);
  if (e.code === 'KeyF') eat();
  if (e.code === 'Space') {
    if (opt.inf && !P.rag && T - (P.sp || -9) < 0.32) {
      P.fly = !P.fly;
      P.vy = 0;
      P.sp = -9;
    } else P.sp = T;
  }
  if (e.code === 'KeyR' && !P.dead) {
    if (P.rag) endRag();
    else startRag();
  }
  if (e.code === 'KeyV') {
    if (P.rag) P.ragCam3 = !P.ragCam3;
    else P.cam3 = !P.cam3;
  }
  if (e.code === 'KeyQ') throwBlock();
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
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
  settle();
  const e = {};
  for (const [k, m] of edits) e[k] = [...m].flat();
  save = {
    seed,
    e,
    v: 4,
    inv: inv.map((v, i) => grid.reduce((a, g) => a + (g && g.id === i && !opt.inf ? g.n : 0), v)),
    dur,
    goal,
    hot: HOT.slice(),
    hp: P.hp,
    night: P.night,
    day,
    p: [P.x, P.y, P.z, P.yaw, P.pitch],
  };
  store.set('jellycraft.world', save);
  saveDirty = false;
}

/* ---------- laço principal ---------- */
if (save) {
  for (const k in save.e) {
    const m = new Map(),
      a = save.e[k];
    for (let i = 0; i < a.length; i += 2) m.set(a[i], a[i + 1]);
    edits.set(k, m);
  }
  if (save.inv) {
    save.inv.forEach((v, i) => (inv[i] = v || 0));
  }
  if (save.v === 4) {
    goal = save.goal || 0;
    dur = save.dur || {};
    save.hot.forEach((v, i) => (HOT[i] = v));
  } else {
    [1, 2, 3, 5, 17, 18, 7, 8, 9, 10].forEach((v, i) => (HOT[i] = inv[v] > 0 ? v : 0));
    for (let t = 0; t < (save.tool || 0); t++) give(24 + t);
  }
  P.hp = save.hp || 20;
  P.night = save.night || 0;
  day = save.day || 0.12;
  const ed = edits;
  [P.x, P.y, P.z, P.yaw, P.pitch] = save.p;
  edits = ed;
  if (![P.x, P.y, P.z].every(isFinite)) respawn();
  snapPose();
} else {
  HOT[9] = JUJUBA;
  respawn();
}
let last = performance.now(),
  fps = 60,
  infoT = 0,
  saveT = 0,
  mobT = 0;
function sim(dt) {
  T += dt;
  impacts = 0;
  moveField(P.x, P.y + 1, P.z);
  stepPlayer(dt);
  if (!P.rag) stepPose(dt);
  stepArm(dt);
  stepBodies(dt);
  stepGlobs(dt);
  stepGrav(dt);
  stepField(dt);
}
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (dt <= 0) dt = 0.001;
  fps += (1 / dt - fps) * 0.05;
  updateChunks(P.x, P.z, running ? 6 : 12);
  if (running) {
    day = (day + dt / 480) % 1;
    const n = Math.ceil(dt / 0.0168);
    for (let i = 0; i < n; i++) sim(dt / n);
    stepLife(dt);
    stepActions(dt);
    stepFlow(dt);
    music();
    mobT -= dt;
    if (mobT < 0) {
      mobT = 0.6;
      spawnMobs();
      if (rnd() < 0.55) spawnFoes();
    }
    saveT += dt;
    if (saveT > 12 && !falls.length && !gq.size && !treeQ.length) {
      saveT = 0;
      if (saveDirty) doSave();
    }
    infoT -= dt;
    if (infoT < 0) {
      infoT = 0.3;
      const h = Math.floor((day * 24 + 6) % 24);
      $('info').textContent =
        `${Math.round(fps)} fps · ${dayF > 0.5 ? 'dia' : 'noite'}, ${h}h · x ${Math.floor(P.x)} y ${Math.floor(P.y)} z ${Math.floor(P.z)}` +
        (goal < GOALS.length && !opt.inf ? `\nPróximo: ${GOALS[goal][0]}` : '');
      stats();
      stepGoals();
    }
    const r = $('ring');
    r.setAttribute('opacity', mining > 0 && target && target.id !== BALA ? 1 : 0);
    r.setAttribute('stroke-dashoffset', 94.3 * (1 - clamp(mining, 0, 1)));
  } else {
    T += dt;
    moveField(P.x, P.y + 1, P.z);
    if (rnd() < dt * 1.2)
      poke(P.x + rnd(-8, 8), P.y + rnd(-2, 2), P.z + rnd(-8, 8), 0, -3, 0, 2, 3);
    stepField(Math.min(dt, 0.0168));
    if (!save && !tips) {
      P.yaw += dt * 0.05;
      P.pitch = -0.12;
    }
  }
  render(dt);
}
hud();
requestAnimationFrame(frame);
window.JellyCraft = {
  P,
  bodies,
  keys,
  opt,
  inv: () => inv,
  falls,
  gq,
  settle,
  treeAt,
  treeQ,
  makeFoe,
  globs,
  FT,
  spawnFoes,
  pickFoe,
  give,
  match,
  grid: () => grid,
  dur: () => dur,
  held,
  goal: () => goal,
  hurt,
  eat,
  HOT,
  biome,
  topY,
  getB,
  setB,
  poke,
  startRag,
  endRag,
  explode,
  RX,
  D,
  V,
  frameInfo: () => ({ fps, chunks: chunks.size }),
  setDay: (d) => (day = d),
  Body,
  sim,
};
