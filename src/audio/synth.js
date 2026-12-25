/** Cria os sons do jogo do zero, sem arquivos de áudio. */
import { random } from '../core/math.js';

/** Volume quase zero: o som some aos poucos até aqui, porque não pode chegar a zero de verdade. */
const SILENCE = 0.0001;

/** Faz os dois tipos de som do jogo: notas (`tone`) e chiados molhados (`squish`). */
export class Synth {
  #context = null;
  #output = null;
  #noise = null;

  /**
   * Liga o som. O navegador só permite isso depois de um clique do jogador.
   * Se o navegador não tiver som, o jogo segue mudo.
   */
  start(volume) {
    if (this.#context) {
      this.#context.resume();
      return;
    }
    try {
      this.#context = new (window.AudioContext || window.webkitAudioContext)();
      this.#output = this.#context.createGain();
      this.#output.gain.value = volume;
      const limiter = this.#context.createDynamicsCompressor();
      this.#output.connect(limiter).connect(this.#context.destination);
      this.#noise = this.#createNoise();
    } catch {
      this.#context = null;
    }
  }

  /** Diz se o som está ligado. */
  get isOn() {
    return this.#context !== null;
  }

  /** Relógio do som, em segundos. */
  get time() {
    return this.#context.currentTime;
  }

  /** Muda o volume geral, de 0 a 1. */
  setVolume(volume) {
    if (this.#output) this.#output.gain.value = volume;
  }

  /** Um segundo de chiado, usado como matéria-prima dos sons molhados. */
  #createNoise() {
    const buffer = this.#context.createBuffer(
      1,
      this.#context.sampleRate,
      this.#context.sampleRate,
    );
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /**
   * Toca uma nota que escorrega de um tom a outro.
   * `wobble` é quantas vezes por segundo ela treme; `delay` atrasa o começo.
   */
  tone({ from, to, seconds, volume, wave = 'sine', wobble = 0, delay = 0 }) {
    if (!this.#context) return;
    const start = this.#context.currentTime + delay;
    const end = start + seconds;
    const oscillator = this.#context.createOscillator();
    const gain = this.#context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, end);
    if (wobble) this.#addWobble(oscillator, from, wobble, start, end);
    gain.gain.setValueAtTime(SILENCE, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(SILENCE, end);
    oscillator.connect(gain).connect(this.#output);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
  }

  /** Faz o tom de uma nota tremer. */
  #addWobble(oscillator, frequency, wobble, start, end) {
    const shaker = this.#context.createOscillator();
    const amount = this.#context.createGain();
    shaker.frequency.value = wobble;
    amount.gain.value = frequency * 0.18;
    shaker.connect(amount).connect(oscillator.frequency);
    shaker.start(start);
    shaker.stop(end);
  }

  /** Toca um chiado curto de gelatina; `frequency` maior soa mais fino. */
  squish({ volume = 0.3, frequency = 700, seconds = 0.14 } = {}) {
    if (!this.#context) return;
    const start = this.#context.currentTime;
    const source = this.#context.createBufferSource();
    const filter = this.#context.createBiquadFilter();
    const gain = this.#context.createGain();
    source.buffer = this.#noise;
    filter.type = 'bandpass';
    filter.Q.value = 3;
    filter.frequency.setValueAtTime(frequency * random(0.8, 1.25), start);
    filter.frequency.exponentialRampToValueAtTime(frequency * 0.35, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(SILENCE, start + seconds);
    source.connect(filter).connect(gain).connect(this.#output);
    source.start(start, random(0.7));
    source.stop(start + seconds);
  }
}
