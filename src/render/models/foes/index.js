/** Liga cada espécie de inimigo ao desenho dela. */
import { drawGolem } from './golem.js';
import { drawMoth } from './moth.js';
import { drawRoll } from './roll.js';
import { drawSpike } from './spike.js';
import { drawSpit } from './spit.js';
import { drawStick } from './stick.js';

export const FOE_MODELS = {
  spike: drawSpike,
  spit: drawSpit,
  roll: drawRoll,
  moth: drawMoth,
  stick: drawStick,
  golem: drawGolem,
};
