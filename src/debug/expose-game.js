/**
 * Põe em `window.JellyCraft` ferramentas para mexer no jogo pelo console do navegador.
 *
 * Os nomes curtos são os que o jogo usava antes: os testes que comparam as duas versões precisam
 * que eles funcionem nas duas.
 */
import { BLOCK, Drop, DROP, Entity, LooseBlock } from '../entities/entity.js';
import { Critter } from '../entities/critter.js';
import { Foe } from '../entities/foe.js';
import { SPECIES } from '../entities/foes/index.js';
import { SapBall } from '../entities/sap-balls.js';
import { stepPhysics } from '../game/simulation.js';
import { SoftBody } from '../physics/soft-body.js';
import { FallingColumn } from '../world/falling-blocks.js';
import { addAliases } from './aliases.js';

const SAME_NAME = Object.fromEntries(
  ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch'].map((name) => [name, name]),
);

/** Junta em um objeto só tudo o que antes ficava em `P`. */
function createPlayerView({ player, ragdoll, survival, dayCycle, camera }) {
  const view = {};
  addAliases(
    view,
    {
      ...SAME_NAME,
      ground: 'isOnGround',
      phase: 'stride',
      sink: 'groundOffset',
      swing: 'armSwing',
      wet: 'isInWater',
      stuck: 'clingingFoe',
      slow: 'sapTime',
      fly: 'isFlying',
      low: 'crouch',
    },
    () => player,
  );
  addAliases(
    view,
    { rag: 'isActive', auto: 'getUpAfter', ragT: 'time', flop: 'nextFlop', tr: 'nextBounce' },
    () => ragdoll,
  );
  addAliases(
    view,
    { hp: 'health', air: 'air', dead: 'deadFor', inv: 'safeFor', reg: 'healTimer' },
    () => survival,
  );
  addAliases(view, { night: 'nights' }, () => dayCycle);
  addAliases(view, { cam3: 'thirdPerson', ragCam3: 'thirdPersonWhenLimp' }, () => camera);
  return view;
}

/** Faz corpos, blocos caindo e bolas de seiva atenderem pelos nomes antigos. */
function aliasBodies() {
  addAliases(SoftBody.prototype, {
    X: 'positions',
    V: 'velocities',
    rot: 'rotation',
    c: 'center',
    vc: 'averageVelocity',
    off: 'wobbleOffset',
    ground: 'groundTime',
    head: 'heading',
    held: 'isHeld',
    free: 'tumbles',
    fly: 'floats',
  });
  addAliases(Entity.prototype, { think: 'thinkIn', blink: 'blinkIn', hp: 'health', foe: 'isFoe' });
  addAliases(Critter.prototype, { col: 'color' });
  addAliases(Foe.prototype, {
    col: 'color',
    max: 'maxHealth',
    st: 'state',
    tm: 'stateTime',
    cool: 'cooldown',
    ph: 'flightPhase',
    dir: 'chargeDirection',
    fall: 'fallSpeed',
  });
  addAliases(Foe.prototype, { ft: 'key' }, (foe) => foe.species);
  addAliases(FallingColumn.prototype, { v: 'speed', hit: 'hasHit' });
  addAliases(SapBall.prototype, { X: 'position', V: 'velocity' });
}

/** Cria um corpo solto pelo nome do tipo: `drop`, `block` ou `mob`. */
function Body(kind, x, y, z, size, id) {
  if (kind === DROP) return new Drop(x, y, z, size, id);
  if (kind === BLOCK) return new LooseBlock(x, y, z, size, id);
  return new Critter(x, y, z, size);
}

/** Expõe o jogo no console. `frameInfo` diz como vai o desenho. */
export function exposeGame(game, frameInfo) {
  aliasBodies();
  const { world, field, inventory, craftingGrid, fallingBlocks, entities } = game;
  const { terrain } = world;
  window.JellyCraft = {
    P: createPlayerView(game),
    bodies: entities.bodies,
    keys: game.input.keys,
    opt: game.options.values,
    inv: () => inventory.counts,
    falls: fallingBlocks.columns,
    gq: fallingBlocks.waiting,
    settle: () => fallingBlocks.settle(),
    treeAt: (x, z) => terrain.treeAt(x, z),
    treeQ: fallingBlocks.lostTrunks,
    makeFoe: (key, x, y, z) => new Foe(SPECIES[key], x, y, z),
    globs: game.sapBalls.balls,
    FT: SPECIES,
    spawnFoes: () => game.spawner.spawnFoe(),
    pickFoe: (isCave) => game.spawner.chooseSpecies(isCave).key,
    give: (id, quantity) => inventory.give(id, quantity),
    match: () => craftingGrid.findRecipe(),
    grid: () => craftingGrid.cells.map((cell) => cell && { id: cell.id, n: cell.count }),
    dur: () => inventory.usesLeft,
    held: () => inventory.heldTool,
    goal: () => game.goals.completed,
    hurt: (amount, pushX, pushZ) => game.survival.hurt(amount, pushX, pushZ),
    eat: () => game.survival.eat(),
    HOT: inventory.hotbar,
    biome: (x, z) => terrain.biomeAt(x, z),
    topY: (x, z) => world.topBlockHeight(x, z),
    getB: (x, y, z) => world.getBlock(x, y, z),
    setB: (x, y, z, id) => world.setBlock(x, y, z, id),
    poke: (x, y, z, forceX, forceY, forceZ, burst, radius) =>
      field.push([x, y, z], [forceX, forceY, forceZ], radius, burst),
    startRag: (getUpAfter) => game.ragdoll.start(getUpAfter),
    endRag: () => game.ragdoll.stop(),
    explode: (x, y, z) => game.explosions.explode(x, y, z),
    RX: game.limbs.positions,
    D: field.displacement,
    V: field.velocity,
    frameInfo,
    setDay: (time) => (game.dayCycle.time = time),
    Body,
    sim: (dt) => stepPhysics(game, dt),
  };
}
