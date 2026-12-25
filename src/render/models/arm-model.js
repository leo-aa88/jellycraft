/** Desenha o braço da primeira pessoa e o que ele segura. */
import { LANTERN } from '../../content/blocks.js';
import { ITEM_COLORS, ROD } from '../../content/items.js';
import { lerp } from '../../core/math.js';
import { material } from '../model-painter.js';
import { drawBlock, LANTERN_GLOW } from './block-model.js';
import { CLOTHES, SKIN } from './palette.js';
import { boxBetween, cornerSides, createBox } from './soft-box.js';
import { drawTool } from './tool-model.js';

const BUBBLES = 0.8;
const SLEEVE = { startWidth: 0.2, endWidth: 0.17, depth: 0.18, overhang: 0.06 };
const FIST = { startWidth: 0.19, endWidth: 0.19, depth: 0.19, overhang: 0.06 };

/** Bloco na mão: metade do tamanho dele e quanto está girado. */
const HALF_BLOCK = 0.115;
const BLOCK_TURN = 0.6;
const box = createBox();

/** Manga e mão. `hit` é a força do golpe e `sway` o balanço do braço. */
function drawSleeve(painter, camera, hit, sway, surface) {
  const shoulder = camera.pointAt(0.5, -0.62, -0.28);
  const wrist = camera.pointAt(
    0.34 - hit * 0.2 + sway[0],
    -0.4 + hit * 0.16 + sway[1],
    -0.72 - hit * 0.22,
  );
  painter.pill(boxBetween(shoulder, wrist, camera.right, SLEEVE), CLOTHES, surface);
  const knuckles = camera.pointAt(
    0.33 - hit * 0.2 + sway[0] * 1.2,
    -0.37 + hit * 0.16 + sway[1] * 1.2,
    -0.8 - hit * 0.22,
  );
  painter.ball(boxBetween(wrist, knuckles, camera.right, FIST), SKIN, surface);
}

/** Ferramenta ou vareta, girando junto com o golpe. */
function drawHeldTool(painter, tool, camera, hit, sway, surface) {
  const bottom = [0.35, -0.42, -0.72];
  const top = [0.19, 0.02 - hit * 0.1, -0.98];
  /** Ponto do cabo: `t` vai de 0 (mão) a 1 (ponta), e `x` e `y` afastam dele. */
  const pointOnHandle = (t, x, y) =>
    camera.pointAt(
      lerp(bottom[0], top[0], t) + x - hit * 0.24 + sway[0] * 1.2,
      lerp(bottom[1], top[1], t) + y - hit * 0.14 + sway[1] * 1.2,
      lerp(bottom[2], top[2], t) - hit * 0.24,
    );
  drawTool(painter, tool, pointOnHandle, camera.right, surface);
}

/** Bloco na mão; o topo atrasa um pouco mais que a base. */
function drawHeldBlock(painter, id, camera, hit, sway, light) {
  const center = [
    0.3 - hit * 0.2 + sway[0] * 1.15,
    -0.23 + hit * 0.18 + sway[1] * 1.15,
    -0.84 - hit * 0.24,
  ];
  const turnX = Math.cos(BLOCK_TURN);
  const turnZ = Math.sin(BLOCK_TURN);
  for (let corner = 0; corner < 8; corner++) {
    const [x, y, z] = cornerSides(corner).map((side) => (side * 2 - 1) * HALF_BLOCK);
    const lag = y > 0 ? 0.55 : 0;
    const point = camera.pointAt(
      center[0] + x * turnX + z * turnZ + sway[0] * lag,
      center[1] + y + sway[1] * lag * 0.6,
      center[2] - x * turnZ + z * turnX,
    );
    box.set(point, corner * 3);
  }
  const glow = id === LANTERN ? LANTERN_GLOW : 0;
  drawBlock(painter, box, light, { id, color: ITEM_COLORS[id], glow });
}

/** Desenha o braço e o item escolhido, se o jogador tiver algum. */
export function drawArm(painter, camera, { world, player, armSway, inventory }) {
  const light = world.lightAt(...camera.position);
  const surface = material(light, 0, BUBBLES);
  const hit = Math.sin(player.armSwing * Math.PI);
  const sway = armSway.offset;
  drawSleeve(painter, camera, hit, sway, surface);
  const id = inventory.selectedItem;
  if (!id) return;
  const { heldTool } = inventory;
  if (heldTool || id === ROD) drawHeldTool(painter, heldTool, camera, hit, sway, surface);
  else if (inventory.isAvailable(id)) drawHeldBlock(painter, id, camera, hit, sway, light);
}
