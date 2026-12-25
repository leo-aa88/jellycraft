/**
 * Cria todas as partes do jogo que não dependem da página e liga umas às outras.
 *
 * Também roda fora do navegador, e é assim que os testes jogam partidas inteiras.
 */
import { Events } from '../core/events.js';
import { GameClock } from '../core/game-clock.js';
import { Entities } from '../entities/entities.js';
import { Explosions } from '../entities/explosion.js';
import { FallingHits } from '../entities/falling-hits.js';
import { FoeBehavior } from '../entities/foe-behavior.js';
import { SapBalls } from '../entities/sap-balls.js';
import { Spawner } from '../entities/spawner.js';
import { InputState } from '../input/input-state.js';
import { CraftingGrid } from '../inventory/crafting-grid.js';
import { Inventory } from '../inventory/inventory.js';
import { JellyField } from '../physics/jelly-field.js';
import { Particles } from '../physics/particles.js';
import { PointCollision } from '../physics/point-collision.js';
import { SoftBodyPhysics } from '../physics/soft-body-physics.js';
import { Aim } from '../player/aim.js';
import { ArmSway } from '../player/arm-sway.js';
import { Hands } from '../player/hands.js';
import { Limbs } from '../player/limbs.js';
import { Mining } from '../player/mining.js';
import { Movement } from '../player/movement.js';
import { Player } from '../player/player.js';
import { Ragdoll } from '../player/ragdoll.js';
import { Survival } from '../player/survival.js';
import { DayCycle } from '../progress/day-cycle.js';
import { GoalTracker } from '../progress/goals.js';
import { FallingBlocks } from '../world/falling-blocks.js';
import { WaterFlow } from '../world/water-flow.js';
import { World } from '../world/world.js';

/** Cria um jogo novo. `seed` define o mundo, e `options` são as escolhas do menu. */
export function createGame({ seed, options }) {
  const game = { options, events: new Events(), clock: new GameClock(), input: new InputState() };
  const { events, clock } = game;
  // cada parte recebe `game` e tira dele só o que usa; por isso a ordem importa

  game.world = new World(seed, events);
  game.field = new JellyField(game.world, options, clock);
  game.collision = new PointCollision(game.world, game.field);
  game.particles = new Particles(game.collision);
  game.softBodies = new SoftBodyPhysics(game);
  game.fallingBlocks = new FallingBlocks(game.world, options, events);
  game.waterFlow = new WaterFlow(game.world);

  game.inventory = new Inventory(options, events);
  game.craftingGrid = new CraftingGrid(game.inventory, options, events);
  game.dayCycle = new DayCycle();
  game.goals = new GoalTracker(game.inventory, game.craftingGrid, game.dayCycle, events);

  game.player = new Player(game.world);
  game.limbs = new Limbs(game.player, options);
  game.armSway = new ArmSway(game.player, options);
  game.ragdoll = new Ragdoll(game);
  game.survival = new Survival(game);
  game.movement = new Movement(game);

  game.sapBalls = new SapBalls(game);
  game.foeBehavior = new FoeBehavior(game);
  game.entities = new Entities(game);
  game.explosions = new Explosions(game);
  game.fallingHits = new FallingHits(game);
  game.spawner = new Spawner(game);

  game.aim = new Aim(game);
  game.mining = new Mining(game);
  game.hands = new Hands(game);

  connect(game);
  return game;
}

/** Diz quem reage a cada aviso. A ordem das reações faz parte do jogo: não mude. */
function connect(game) {
  const { events, field, fallingBlocks, fallingHits, foeBehavior, hands, waterFlow } = game;
  events.on('trunk:lost', (trunk) => fallingBlocks.trunkLost(trunk));
  events.on('block:changed', ({ x, y, z }) => field.refreshBlock(x, y, z));
  events.on('block:changed', (change) => waterFlow.blockChanged(change));
  events.on('block:changed', (change) => fallingBlocks.blockChanged(change));
  events.on('column:moved', ({ column }) => fallingHits.strike(column));
  events.on('column:landed', (landing) => fallingHits.land(landing));
  events.on('fuse:ended', ({ x, y, z }) => game.explosions.explode(x, y, z));
  events.on('ragdoll:starting', () => {
    foeBehavior.shakeOff();
    hands.letGo();
  });
}
