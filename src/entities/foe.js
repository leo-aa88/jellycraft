/** Inimigo: uma criatura com uma espécie e um estado (o que está fazendo). */
import { Creature } from './entity.js';

/** Estados possíveis. Vazio é o normal. */
export const CALM = '';
export const WARNING = 'wind';
export const CHARGING = 'charge';
export const DIZZY = 'dizzy';
export const DIVING = 'dive';

/** Guarda o que vale para todos; cada espécie tem um arquivo na pasta `foes`. */
export class Foe extends Creature {
  isFoe = true;
  state = CALM;
  /** Segundos que faltam para o estado atual acabar. */
  stateTime = 0;
  /** Segundos até poder se interessar pelo jogador de novo. */
  cooldown = 0;

  /** Nasce em um lugar, com o corpo e a vida da espécie. */
  constructor(species, x, y, z) {
    super(x, y, z, species.size, species.taper);
    this.species = species;
    this.health = species.health;
    this.maxHealth = species.health;
    this.color = species.color;
    this.floats = Boolean(species.floats);
  }

  /** Muda o que está fazendo. */
  enter(state, seconds) {
    this.state = state;
    this.stateTime = seconds;
  }

  /** Volta ao normal e espera um pouco antes de decidir o próximo passo. */
  calmDown(thinkIn) {
    this.state = CALM;
    this.thinkIn = thinkIn;
  }
}
