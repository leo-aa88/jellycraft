/** Passagem do dia: a hora, a luz e as noites que o jogador já enfrentou. */
import { smoothstep } from '../core/math.js';
import { normalize } from '../core/vec3.js';

const DAY_SECONDS = 480;
const FIRST_HOUR = 6;

/** Valores de `nights`, guardados no mundo salvo. */
const NO_NIGHT = 0;
const IN_FIRST_NIGHT = 1;
const SURVIVED = 2;

/** Conta as horas do jogo. */
export class DayCycle {
  /** Momento do dia, de 0 a 1; 0 é o nascer do sol. */
  time = 0.12;
  /** Quanto está claro: 0 é noite, 1 é dia. */
  daylight = 1;
  /** 0: nenhuma noite ainda; 1: na primeira noite; 2: já sobreviveu a uma. */
  nights = NO_NIGHT;

  /** Volta para a manhã do primeiro dia. */
  reset() {
    this.time = 0.12;
    this.nights = NO_NIGHT;
  }

  /** Faz o tempo passar. */
  advance(seconds) {
    this.time = (this.time + seconds / DAY_SECONDS) % 1;
  }

  /** Direção de onde vem o sol. */
  sunDirection() {
    const angle = this.time * Math.PI * 2;
    return normalize([Math.cos(angle), Math.sin(angle), 0.35]);
  }

  /** Recalcula a claridade pela altura do sol. */
  updateDaylight() {
    this.daylight = smoothstep(-0.12, 0.25, this.sunDirection()[1]);
  }

  /** Já sobreviveu a pelo menos uma noite. */
  get survivedNight() {
    return this.nights >= SURVIVED;
  }

  /** Acompanha a primeira noite; devolve `true` no momento em que ela termina. */
  updateNights() {
    if (this.daylight < 0.2 && !this.nights) this.nights = IN_FIRST_NIGHT;
    if (this.daylight <= 0.7 || this.nights !== IN_FIRST_NIGHT) return false;
    this.nights = SURVIVED;
    return true;
  }

  /** Hora para mostrar na tela, de 0 a 23. */
  get hour() {
    return Math.floor((this.time * 24 + FIRST_HOUR) % 24);
  }
}
