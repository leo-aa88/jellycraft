/** Partes da tela que acompanham a partida a cada quadro. */
import { BEDROCK } from '../content/blocks.js';
import { clamp } from '../core/math.js';
import { isNear } from '../core/vec3.js';
import { byId, setShown } from './dom.js';

/** A barra do chefe só aparece a esta distância dele. */
const BOSS_DISTANCE = 30;
/** Comprimento da volta inteira do círculo em volta da mira. */
const RING_LENGTH = 94.3;

/** Barra com a vida do Colosso, quando ele está perto. */
export class BossBar {
  #bar = byId('boss');
  #fill = byId('bossF');

  /** Procura um chefe por perto e mostra a vida dele. */
  update({ entities, player }) {
    const nearby = entities.bodies.filter(
      (body) => body.species?.isBoss && isNear(body.center, player, BOSS_DISTANCE),
    );
    const boss = nearby[nearby.length - 1];
    setShown(this.#bar, boss);
    if (boss) this.#fill.style.width = `${clamp(boss.health / boss.maxHealth, 0, 1) * 100}%`;
  }
}

/** Círculo em volta da mira, que se completa enquanto um bloco é quebrado. */
export class MiningRing {
  #ring = byId('ring');

  /** Mostra quanto falta para o bloco quebrar. */
  update({ mining, aim }) {
    const isBreaking = mining.progress > 0 && aim.block && aim.block.id !== BEDROCK;
    this.#ring.setAttribute('opacity', isBreaking ? 1 : 0);
    const left = 1 - clamp(mining.progress, 0, 1);
    this.#ring.setAttribute('stroke-dashoffset', RING_LENGTH * left);
  }
}

/** Texto no canto: quadros por segundo, hora, lugar e próximo objetivo. */
export class InfoPanel {
  #element = byId('info');

  /** Reescreve o texto. */
  update({ dayCycle, player, goals, options }, fps) {
    const { x, y, z } = player;
    const time = `${dayCycle.daylight > 0.5 ? 'dia' : 'noite'}, ${dayCycle.hour}h`;
    const place = `x ${Math.floor(x)} y ${Math.floor(y)} z ${Math.floor(z)}`;
    const showGoal = goals.currentText && !options.freeMode;
    const goal = showGoal ? `\nPróximo: ${goals.currentText}` : '';
    this.#element.textContent = `${Math.round(fps)} fps · ${time} · ${place}${goal}`;
  }
}
