import { bindSounds } from './audio/sound-bindings.js';
import { exposeGame } from './debug/expose-game.js';
import { createGame } from './game/create-game.js';
import { stepGame } from './game/simulation.js';
import { placeAtSpawn } from './player/spawn.js';
import { Camera } from './render/camera.js';
import { ChunkLoader } from './render/chunk-loader.js';
import { ChunkMesher } from './render/chunk-mesher.js';
import { ChunkRenderer } from './render/chunk-renderer.js';
import { Renderer } from './render/renderer.js';
import { ingredientsOf } from './inventory/crafting-grid.js';
import { Options } from './save/options.js';
import { readStored, writeStored } from './save/storage.js';
import { Music } from './audio/music.js';
import { createSoundEffects } from './audio/sound-effects.js';
import { Synth } from './audio/synth.js';
import { WATER, BEDROCK } from './content/blocks.js';
import { FRUIT, ITEMS } from './content/items.js';
import { RECIPES } from './content/recipes.js';
import { isTool, maxUses } from './content/tools.js';
import { clamp, random } from './core/math.js';
import { isNear } from './core/vec3.js';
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
const { player, limbs, ragdoll, survival, entities, fallingBlocks } = game;
game.camera = new Camera(game);
exposeGame(game, () => ({ fps, chunks: world.chunks.size }));
const P = window.JellyCraft.P;
const bodies = entities.bodies;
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

const chunkRenderer = new ChunkRenderer(gl, new ChunkMesher(world));
const chunkLoader = new ChunkLoader(world, options, chunkRenderer);
const renderer = new Renderer(gl, game, chunkRenderer);
events.on('screen:shaken', (shaking) => game.camera.shake(shaking));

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
    chunkRenderer.discard(c);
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
    game.camera.toggleView();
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
  chunkLoader.update(player, running ? 6 : 12);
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
  renderer.render(dt, running);
  $('water').style.opacity = renderer.isUnderwater ? 1 : 0;
}
inventory.refresh();
requestAnimationFrame(frame);
