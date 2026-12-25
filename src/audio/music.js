/** Música de fundo: notas soltas escolhidas ao acaso, mais graves à noite. */
import { random } from '../core/math.js';

/** Notas que combinam entre si em qualquer ordem. */
const NOTES = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3];

/** Toca a música de fundo, uma nota por vez. */
export class Music {
  #synth;
  #nextNoteAt = 0;

  /** Recebe o sintetizador que faz os sons. */
  constructor(synth) {
    this.#synth = synth;
  }

  /** Toca a próxima nota, se já for hora. `daylight` vai de 0 (noite) a 1 (dia). */
  update(daylight) {
    const synth = this.#synth;
    if (!synth.isOn || synth.time < this.#nextNoteAt) return;
    this.#nextNoteAt = synth.time + random(0.35, 1.9);
    const note = NOTES[Math.floor(random(7))] * (daylight < 0.3 ? 0.5 : 1);
    synth.tone({
      from: note,
      to: note * 0.997,
      seconds: 1.6,
      volume: 0.035,
      wave: 'triangle',
      wobble: 4.5,
    });
    if (random() < 0.3) {
      synth.tone({
        from: note * 1.5,
        to: note * 1.496,
        seconds: 1.8,
        volume: 0.022,
        wobble: 5,
        delay: 0.12,
      });
    }
  }
}
