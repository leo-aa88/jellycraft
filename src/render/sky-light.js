/** Calcula as cores do céu e da luz em cada hora do dia. */
import { mixColor } from '../core/color.js';
import { smoothstep } from '../core/math.js';

/** Abaixo desta altura o sol não ilumina mais, e quem ilumina é a lua. */
const HORIZON = -0.03;

const NIGHT = { top: [0.012, 0.012, 0.055], horizon: [0.03, 0.03, 0.1], light: [0.13, 0.19, 0.3] };
const DAY = { top: [0.15, 0.4, 0.62], horizon: [0.78, 0.79, 0.72], light: [1.25, 1.1, 0.88] };
const SUNSET = { horizon: [1, 0.42, 0.3], light: [1.3, 0.6, 0.32] };
const AMBIENT = { night: [0.075, 0.085, 0.17], day: [0.5, 0.6, 0.68] };

/** Cor da luz que faz sombra: do sol, mais laranja quando ele está baixo, ou da lua. */
function directLight(height) {
  if (height <= HORIZON) {
    const strength = smoothstep(-HORIZON, 0.2, -height);
    return NIGHT.light.map((value) => value * strength);
  }
  const strength = smoothstep(HORIZON, 0.18, height);
  const color = mixColor(SUNSET.light, DAY.light, smoothstep(0.05, 0.4, height));
  return color.map((value) => value * strength);
}

/** Descreve o céu agora: onde está o sol, de onde vem a luz e todas as cores. */
export function describeSky(dayCycle) {
  const { daylight } = dayCycle;
  const sun = dayCycle.sunDirection();
  const height = sun[1];
  const sunset = Math.max(0, 1 - Math.abs(height) / 0.32) * 0.8;
  return {
    sunDirection: sun,
    lightDirection: height > HORIZON ? sun : sun.map((value) => -value),
    lightColor: directLight(height),
    topColor: mixColor(NIGHT.top, DAY.top, daylight),
    horizonColor: mixColor(
      mixColor(NIGHT.horizon, DAY.horizon, daylight),
      SUNSET.horizon,
      sunset * smoothstep(-0.25, 0.05, height),
    ),
    ambientColor: mixColor(AMBIENT.night, AMBIENT.day, daylight),
  };
}
