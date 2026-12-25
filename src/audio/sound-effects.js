/** Lista dos efeitos sonoros do jogo, cada um feito de notas e chiados. */
import { random } from '../core/math.js';

/** Cria os efeitos sonoros usando um sintetizador. */
export function createSoundEffects(synth) {
  /** Toca um chiado de gelatina. */
  const squish = (volume, frequency, seconds) => synth.squish({ volume, frequency, seconds });
  /** Toca uma nota que vai de um tom a outro. */
  const tone = (from, to, seconds, volume, wave, wobble, delay) =>
    synth.tone({ from, to, seconds, volume, wave, wobble, delay });

  return {
    // jogador
    step: () => squish(0.16, 520, 0.1),
    jump: () => tone(190, 420, 0.16, 0.12),
    /** Queda no chão; `force` vai de 0 a 1. */
    land(force) {
      squish(0.3 * force, 420, 0.2);
      tone(150, 70, 0.22, 0.22 * force, 'sine', 14);
    },
    bounce: () => tone(170, 520, 0.38, 0.26, 'triangle', 19),
    goLimp() {
      tone(480, 90, 0.55, 0.22, 'triangle', 11);
      squish(0.4, 500, 0.3);
    },
    standUp: () => tone(120, 520, 0.3, 0.18, 'triangle', 16),
    hurt() {
      tone(330, 120, 0.25, 0.3, 'triangle', 28);
      squish(0.5, 700, 0.15);
    },
    collect: () => tone(620, 1150, 0.09, 0.09),
    eat() {
      tone(620, 1150, 0.09, 0.09);
      squish(0.4, 900, 0.2);
    },

    // blocos e itens
    scrape: () => squish(0.2, 650, 0.09),
    pop() {
      squish(0.4, 1100, 0.12);
      tone(300, 760, 0.11, 0.2);
    },
    place() {
      squish(0.35, 600, 0.13);
      tone(420, 210, 0.14, 0.18);
    },
    hit() {
      squish(0.4, 850, 0.13);
      tone(520, 260, 0.2, 0.14, 'triangle', 24);
    },
    putInGrid: () => squish(0.15, 700, 0.07),
    craft() {
      [523, 659, 784].forEach((note, i) =>
        tone(note, note * 1.01, 0.18, 0.12, 'triangle', 0, i * 0.07),
      );
    },
    fuse: () => squish(0.3, 3800, 0.5),
    explode() {
      squish(1.3, 320, 0.9);
      tone(120, 32, 0.9, 0.8, 'sine', 7);
      tone(700, 120, 0.4, 0.2, 'triangle', 20);
    },
    softLand: () => squish(0.15, 500, 0.12),

    // bichos e inimigos
    critterHop: () => tone(random(330, 560), random(600, 800), 0.12, 0.05, 'triangle', 18),
    spikeHop: () => tone(random(150, 230), random(90, 120), 0.16, 0.07, 'sawtooth', 26),
    stickyHop: () => tone(random(300, 380), random(180, 220), 0.16, 0.07, 'sawtooth', 26),
    stickyBite: () => squish(0.35, 420, 0.2),
    spit() {
      squish(0.4, 480, 0.2);
      tone(260, 110, 0.2, 0.16, 'triangle', 20);
    },
    globSplat: () => squish(0.25, 600, 0.14),
    mothDive: () => tone(700, 380, 0.35, 0.1, 'triangle', 30),
    rollerWarning: () => tone(90, 150, 0.8, 0.16, 'square', 22),
    rollerCharge: () => tone(110, 240, 0.5, 0.2, 'sawtooth', 14),
    golemHop: () => tone(80, 55, 0.3, 0.25, 'sawtooth', 12),
    golemStomp: () => tone(70, 34, 0.5, 0.5, 'sine', 9),
  };
}
