/** Escolhas do menu, lembradas de uma visita para outra. */
import { readStored, writeStored } from './storage.js';

const STORAGE_KEY = 'jellycraft.opt';
const DEFAULTS = { wob: 1, rd: 5, sens: 1, vol: 0.6, sh: true, inf: false, px: true, grav: 1 };

/** Como os blocos caem. */
export const GRAVITY_OFF = 0;
export const GRAVITY_SPANS = 2; // aguenta vão de até 3 blocos para o lado

/** Guarda as opções. Os nomes curtos em `values` são os do formato salvo e não podem mudar. */
export class Options {
  values = Object.assign({ ...DEFAULTS }, readStored(STORAGE_KEY));

  /** Moleza da gelatina: 1 é o normal. */
  get softness() {
    return this.values.wob;
  }
  /** Até quantos pedaços de mundo (de 16 blocos) o jogador enxerga. */
  get viewDistance() {
    return this.values.rd;
  }
  /** Rapidez com que o mouse gira o olhar. */
  get mouseSensitivity() {
    return this.values.sens;
  }
  /** Volume geral, de 0 a 1. */
  get volume() {
    return this.values.vol;
  }
  /** Sombras ligadas. */
  get shadows() {
    return this.values.sh;
  }
  /** Modo livre: tudo infinito e sem dano. */
  get freeMode() {
    return this.values.inf;
  }
  /** Visual pixelado. */
  get pixelated() {
    return this.values.px;
  }
  /** Jeito como os blocos caem. */
  get blockGravity() {
    return this.values.grav;
  }

  /** Muda uma opção, pelo nome curto, e já guarda. */
  change(name, value) {
    this.values[name] = value;
    writeStored(STORAGE_KEY, this.values);
  }
}
