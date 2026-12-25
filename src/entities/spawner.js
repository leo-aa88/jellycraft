/** Faz aparecer criaturas em volta do jogador: mansas na grama, perigosas no escuro. */
import { AIR, FROST, MOSS } from '../content/blocks.js';
import { random } from '../core/math.js';
import { WORLD_HEIGHT } from '../world/coords.js';
import { Critter, CRITTER_COLORS } from './critter.js';
import { Foe } from './foe.js';
import { SPECIES } from './foes/index.js';

const SECONDS_BETWEEN_TRIES = 0.6;
const FOE_CHANCE = 0.55;
const MAX_CRITTERS = 9;
const MAX_FOES = 7;
const BOSS_CHANCE = 0.05;

/** Quanto cada espécie é comum em cavernas e do lado de fora; `later` só vale depois da 1ª noite. */
const CAVE_ODDS = { spike: 3, roll: 3, stick: 3, spit: 0, later: { spit: 2 } };
const OUTSIDE_ODDS = { spike: 4, stick: 2, moth: 3, spit: 0, roll: 0, later: { spit: 3, roll: 2 } };

/** Sorteia uma coluna em volta do jogador. */
function chooseColumn(player, nearest, farthest) {
  const angle = random(6.28);
  const distance = random(nearest, farthest);
  return [
    Math.floor(player.x + Math.cos(angle) * distance),
    Math.floor(player.z + Math.sin(angle) * distance),
  ];
}

/** Decide quando, onde e o que aparece. */
export class Spawner {
  #waitFor = 0;

  /** Usa o dia e a luz para saber onde é escuro. */
  constructor({ player, survival, entities, world, dayCycle }) {
    this.player = player;
    this.survival = survival;
    this.entities = entities;
    this.world = world;
    this.dayCycle = dayCycle;
  }

  /** De tempos em tempos tenta criar uma criatura mansa e, às vezes, um inimigo. */
  step(dt) {
    this.#waitFor -= dt;
    if (this.#waitFor >= 0) return;
    this.#waitFor = SECONDS_BETWEEN_TRIES;
    this.spawnCritter();
    if (random() < FOE_CHANCE) this.spawnFoe();
  }

  /** Tenta criar uma criatura mansa sobre musgo ou geada. */
  spawnCritter() {
    const critters = this.entities.bodies.filter((body) => body.isCreature && !body.isFoe);
    if (critters.length >= MAX_CRITTERS) return;
    const { world } = this;
    const [x, z] = chooseColumn(this.player, 12, 34);
    let y = WORLD_HEIGHT - 2;
    while (y > 1 && world.getBlock(x, y, z) === AIR) y--;
    const ground = world.getBlock(x, y, z);
    if (ground !== MOSS && ground !== FROST) return;
    const size = random(0.75, 1.25);
    const critter = new Critter(x + 0.5, y + 1.05 + size / 2, z + 0.5, size);
    critter.color = CRITTER_COLORS[Math.floor(random(CRITTER_COLORS.length))];
    this.entities.add(critter);
  }

  /** Sorteia uma espécie de inimigo; `isCave` diz se o lugar é uma caverna. */
  chooseSpecies(isCave) {
    const { later, ...odds } = isCave ? CAVE_ODDS : OUTSIDE_ODDS;
    if (this.dayCycle.survivedNight) Object.assign(odds, later);
    let total = 0;
    for (const key in odds) total += odds[key];
    let pick = random(total);
    for (const key in odds) {
      pick -= odds[key];
      if (pick < 0) return SPECIES[key];
    }
    return SPECIES.spike;
  }

  /** Tenta criar um inimigo em um lugar escuro perto da altura do jogador. */
  spawnFoe() {
    if (!this.survival.canBeAttacked) return;
    const foes = this.entities.bodies.filter((body) => body.isFoe);
    if (foes.length >= MAX_FOES) return;
    const { player, world } = this;
    const [x, z] = chooseColumn(player, 13, 28);
    const highest = Math.min(WORLD_HEIGHT - 6, Math.floor(player.y) + 9);
    for (let y = highest; y > Math.max(1, player.y - 9); y--) {
      if (!world.isSolid(x, y, z)) continue;
      if (world.getBlock(x, y + 1, z) !== AIR || world.getBlock(x, y + 2, z) !== AIR) continue;
      const [sky, glow] = world.lightAt(x + 0.5, y + 1.2, z + 0.5);
      if (glow > 0.15 || sky * this.dayCycle.daylight > 0.22) continue;
      const isCave = sky < 0.6;
      const canBeBoss =
        !isCave && this.dayCycle.survivedNight && !foes.some((foe) => foe.species.isBoss);
      if (canBeBoss && random() < BOSS_CHANCE && this.#hasRoomForBoss(x, y, z)) {
        this.entities.add(new Foe(SPECIES.golem, x + 0.5, y + 2.4, z + 0.5));
        return;
      }
      const species = this.chooseSpecies(isCave);
      this.entities.add(new Foe(species, x + 0.5, y + (species.floats ? 2 : 1.65), z + 0.5));
      return;
    }
  }

  /** Diz se há três por três blocos livres, com quatro de altura. */
  #hasRoomForBoss(x, y, z) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (let up = 1; up <= 4; up++) {
          if (this.world.getBlock(x + dx, y + up, z + dz) !== AIR) return false;
        }
      }
    }
    return true;
  }
}
