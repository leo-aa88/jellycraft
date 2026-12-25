/** Desenha um quadro inteiro, na ordem certa: sombras, céu, terreno, corpos, água e braço. */
import { viewPlanes } from '../core/mat4.js';
import { CHUNK_SIZE } from '../world/coords.js';
import { BlockOutline } from './block-outline.js';
import { JellyTexture } from './jelly-texture.js';
import { ModelPainter } from './model-painter.js';
import { drawArm } from './models/arm-model.js';
import { drawBodies } from './models/body-model.js';
import { drawPlayer } from './models/player-model.js';
import { createProgram } from './program.js';
import { setLightInputs, setTerrainInputs } from './shader-inputs.js';
import { DEPTH_ONLY_FRAGMENT } from './shaders/common.js';
import { TERRAIN_FRAGMENT, TERRAIN_VERTEX } from './shaders/terrain.js';
import { ShadowMap, shadowMatrix } from './shadow-map.js';
import { Sky } from './sky.js';
import { describeSky } from './sky-light.js';
import { isChunkVisible } from './visibility.js';

/** Telas muito nítidas são desenhadas com menos pontos, para o jogo não ficar lento. */
const MAX_PIXEL_RATIO = 1.5;
const UNDERWATER_VIEW = 20;
const UNDERWATER_COLOR = [0.05, 0.25, 0.6];
/** Mais perto que isto, a câmera entraria no corpo do jogador, então ele não é desenhado. */
const MIN_PLAYER_DISTANCE = 1.1;

/** Junta todas as partes do desenho. */
export class Renderer {
  /** A câmera está com a cabeça dentro da água. */
  isUnderwater = false;

  /** `chunkRenderer` já traz os pedaços do mundo prontos. */
  constructor(gl, game, chunkRenderer) {
    this.gl = gl;
    this.game = game;
    this.chunkRenderer = chunkRenderer;
    this.terrainProgram = createProgram(gl, TERRAIN_VERTEX, TERRAIN_FRAGMENT);
    this.terrainShadowProgram = createProgram(gl, TERRAIN_VERTEX, DEPTH_ONLY_FRAGMENT);
    this.painter = new ModelPainter(gl);
    this.jellyTexture = new JellyTexture(gl);
    this.shadowMap = new ShadowMap(gl);
    this.sky = new Sky(gl);
    this.outline = new BlockOutline(gl);
  }

  /** Desenha o jogo como está agora. No menu (`isPlaying` falso) não há mão nem contorno. */
  render(dt, isPlaying) {
    const { gl, game } = this;
    if (!this.#fitCanvas()) return;
    const { camera, dayCycle, field, clock, player, options } = game;
    camera.follow(dt);
    dayCycle.updateDaylight();
    const sky = describeSky(dayCycle);
    const worldToLight = shadowMatrix(sky.lightDirection, [player.x, player.y, player.z]);
    this.jellyTexture.update(field, clock);
    this.shadowMap.bind();
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    if (options.shadows) this.shadowMap.capture(() => this.#drawShadows(worldToLight));

    const frame = this.#startFrame(dt, sky, worldToLight);
    this.sky.draw(sky, camera, frame.aspect, game);
    const chunks = this.#findVisibleChunks(frame.worldToScreen);
    this.#drawTerrain(frame, chunks);
    this.#drawModels(frame);
    if (isPlaying && game.aim.block) {
      this.outline.draw(game.aim.block.block, field, frame.worldToScreen);
    }
    this.#drawClearBlocks(frame, chunks);
    if (isPlaying && camera.isFirstPerson && !game.ragdoll.isActive) this.#drawArm(frame);
    gl.bindVertexArray(null);
  }

  /** Acompanha o tamanho da janela; devolve `false` se não há onde desenhar. */
  #fitCanvas() {
    const { canvas } = this.gl;
    const ratio = Math.min(devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const width = Math.round(innerWidth * ratio);
    const height = Math.round(innerHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return width > 0 && height > 0;
  }

  /** Desenha, do ponto de vista da luz, tudo o que faz sombra. */
  #drawShadows(worldToLight) {
    const { gl, game, terrainShadowProgram } = this;
    setTerrainInputs(gl, terrainShadowProgram, worldToLight, game);
    const planes = viewPlanes(worldToLight);
    for (const chunk of game.world.chunks.values()) {
      if (chunk.opaqueMesh && isChunkVisible(planes, chunk)) {
        this.chunkRenderer.drawOpaque(terrainShadowProgram, chunk);
      }
    }
    this.painter.startShadows(worldToLight);
    drawBodies(this.painter, game, { onlyNear: true });
    drawPlayer(this.painter, game, { showHead: true });
  }

  /** Limpa a tela e junta o que todas as partes do quadro precisam saber. */
  #startFrame(dt, sky, worldToLight) {
    const { gl, game } = this;
    const { camera, world } = game;
    const { width, height } = gl.canvas;
    gl.viewport(0, 0, width, height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    camera.widenWithSpeed(dt);
    this.isUnderwater = world.isWaterAt(...camera.position);
    const aspect = width / height;
    return {
      sky,
      aspect,
      eye: camera.position,
      fog: this.#describeFog(sky),
      shadowMatrix: worldToLight,
      worldToScreen: camera.worldToScreen(aspect),
    };
  }

  /** Neblina que esconde o fim do mundo; dentro da água é azul e bem mais perto. */
  #describeFog(sky) {
    const { options, dayCycle } = this.game;
    if (!this.isUnderwater) {
      return { distance: options.viewDistance * CHUNK_SIZE - 4, color: sky.horizonColor };
    }
    const brightness = 0.15 + 0.85 * dayCycle.daylight;
    return { distance: UNDERWATER_VIEW, color: UNDERWATER_COLOR.map((v) => v * brightness) };
  }

  /** Pedaços do mundo que aparecem na tela, do mais perto para o mais longe. */
  #findVisibleChunks(worldToScreen) {
    const { world, camera } = this.game;
    const [eyeX, , eyeZ] = camera.position;
    const planes = viewPlanes(worldToScreen);
    const found = [];
    for (const chunk of world.chunks.values()) {
      if (!chunk.opaqueMesh && !chunk.clearMesh) continue;
      if (!isChunkVisible(planes, chunk)) continue;
      const x = chunk.cx * CHUNK_SIZE + CHUNK_SIZE / 2 - eyeX;
      const z = chunk.cz * CHUNK_SIZE + CHUNK_SIZE / 2 - eyeZ;
      found.push({ chunk, distance: x ** 2 + z ** 2 });
    }
    return found.sort((a, b) => a.distance - b.distance).map(({ chunk }) => chunk);
  }

  /** Blocos fechados. */
  #drawTerrain(frame, chunks) {
    const { gl } = this;
    this.#startTerrain(frame);
    gl.enable(gl.CULL_FACE);
    for (const chunk of chunks) this.chunkRenderer.drawOpaque(this.terrainProgram, chunk);
    gl.disable(gl.CULL_FACE);
  }

  /** Prepara o shader do terreno para a tela. */
  #startTerrain(frame) {
    const { gl, game, terrainProgram } = this;
    setTerrainInputs(gl, terrainProgram, frame.worldToScreen, game);
    setLightInputs(gl, terrainProgram, frame, game);
  }

  /** Corpos soltos e, se a câmera estiver fora dele, o jogador. */
  #drawModels(frame) {
    const { gl, game, painter } = this;
    const { camera, ragdoll } = game;
    painter.startColors(frame.worldToScreen);
    setLightInputs(gl, painter.colorProgram, frame, game);
    drawBodies(painter, game, { onlyNear: false });
    if (!camera.isFirstPerson) {
      if (camera.distance > MIN_PLAYER_DISTANCE) drawPlayer(painter, game, { showHead: true });
    } else if (ragdoll.isActive) {
      drawPlayer(painter, game, { showHead: false });
    }
  }

  /** Água e vidro: do mais longe para o mais perto, para um aparecer através do outro. */
  #drawClearBlocks(frame, chunks) {
    const { gl } = this;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.#startTerrain(frame);
    for (let i = chunks.length - 1; i >= 0; i--) {
      this.chunkRenderer.drawClear(this.terrainProgram, chunks[i]);
    }
    gl.disable(gl.BLEND);
  }

  /** Braço da primeira pessoa, sempre na frente do resto e sem receber sombra. */
  #drawArm({ aspect }) {
    const { gl, game, painter } = this;
    painter.startColors(game.camera.armToScreen(aspect));
    gl.uniform1f(painter.colorProgram.uniforms.uShOn, 0);
    // usa só o começo da profundidade, para nenhum bloco ficar na frente da mão
    gl.depthRange(0, 0.02);
    drawArm(painter, game.camera, game);
    gl.depthRange(0, 1);
  }
}
