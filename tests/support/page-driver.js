/**
 * Controla o jogo dentro da página para que toda execução seja igual.
 *
 * Troca tudo o que muda sozinho (sorteios, relógio, temporizadores, som e captura do mouse) por
 * versões previsíveis e anota o que o jogo faz. Roda dentro do navegador, antes do jogo carregar.
 */
export function installPageDriver({ seed = 12345 } = {}) {
  const FRAME_MS = 1000 / 60;
  const canvasOf = () => document.getElementById('gl');

  /** Cria um sorteador que sempre dá a mesma sequência para a mesma semente. */
  function createRandom(start) {
    let state = start;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- sorteios: contamos cada um, porque a ordem deles também não pode mudar
  let randomCalls = 0;
  const gameRandom = createRandom(seed);
  Math.random = () => {
    randomCalls++;
    return gameRandom();
  };

  // ---- relógio, quadros e temporizadores
  let now = 0;
  let nextFrame = null;
  let timerId = 0;
  const timers = new Map();
  const realNow = performance.now.bind(performance);
  performance.now = () => now;
  window.requestAnimationFrame = (callback) => {
    nextFrame = callback;
    return 1;
  };
  window.setTimeout = (callback, delay = 0) => {
    timers.set(++timerId, { at: now + delay, callback });
    return timerId;
  };
  window.clearTimeout = (id) => timers.delete(id);

  /** Dispara os temporizadores que já venceram, do mais antigo para o mais novo. */
  function runTimers() {
    const due = [...timers].filter(([, timer]) => timer.at <= now);
    due.sort((a, b) => a[1].at - b[1].at || a[0] - b[0]);
    for (const [id, timer] of due) {
      if (timers.delete(id)) timer.callback();
    }
  }

  // ---- captura do mouse: sempre aceita na hora, a não ser que o teste recuse
  let locked = null;
  let refuseLock = false;
  Object.defineProperty(document, 'pointerLockElement', { get: () => locked });
  Element.prototype.requestPointerLock = function () {
    if (refuseLock) {
      document.dispatchEvent(new Event('pointerlockerror'));
      return undefined;
    }
    locked = this;
    document.dispatchEvent(new Event('pointerlockchange'));
    return undefined;
  };
  document.exitPointerLock = () => {
    locked = null;
    document.dispatchEvent(new Event('pointerlockchange'));
  };

  // ---- resumo (hash) de dados, para comparar muita coisa com um número só
  /** Junta uma lista de números inteiros em um resumo de 32 bits. */
  function hashWords(words, start = 2166136261) {
    let hash = start;
    for (let i = 0; i < words.length; i++) hash = Math.imul(hash ^ words[i], 16777619);
    return hash >>> 0;
  }
  /** Resume uma lista de números com vírgula olhando os bits exatos deles. */
  const hashFloats = (list, start) =>
    hashWords(new Uint32Array(Float64Array.from(list, Number).buffer), start);
  /** Resume um texto. */
  const hashText = (text) => hashWords(Array.from(text, (letter) => letter.charCodeAt(0)));

  // ---- desenho: só os quadros fotografados pintam de verdade; os outros pulam essa parte lenta
  // (câmera, sorteios e envio de dados para a placa continuam acontecendo em todos)
  let painting = false;
  for (const method of ['drawElements', 'drawArrays', 'clear']) {
    const paint = WebGL2RenderingContext.prototype[method];
    WebGL2RenderingContext.prototype[method] = function (...values) {
      if (painting) paint.apply(this, values);
    };
  }

  // ---- som de mentira: anota cada chamada em vez de tocar
  let soundCalls = 0;
  let soundHash = 2166136261;
  const recordSound = (...parts) => {
    soundCalls++;
    soundHash = hashWords([soundHash, hashText(parts.join(' '))]);
  };
  /** Parâmetro de som (volume, frequência…) que só anota as mudanças. */
  function fakeParam(name) {
    const param = {};
    for (const method of ['setValueAtTime', 'exponentialRampToValueAtTime']) {
      param[method] = (...values) => recordSound(name, method, ...values);
    }
    let current = 0;
    Object.defineProperty(param, 'value', {
      get: () => current,
      set: (value) => {
        current = value;
        recordSound(name, 'value', value);
      },
    });
    return param;
  }
  /** Peça de som (oscilador, filtro…) que só anota o que pedem a ela. */
  function fakeNode(name) {
    const node = { name };
    for (const param of ['gain', 'frequency', 'Q']) node[param] = fakeParam(`${name}.${param}`);
    node.connect = (target) => {
      recordSound(name, 'connect', target.name);
      return target;
    };
    for (const method of ['start', 'stop']) {
      node[method] = (...values) => recordSound(name, node.type, method, ...values);
    }
    return node;
  }
  window.AudioContext = class {
    sampleRate = 4000;
    destination = fakeNode('destination');
    get currentTime() {
      return now / 1000;
    }
    resume() {
      recordSound('resume');
    }
    createBuffer(channels, length) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    }
    createGain() {
      return fakeNode('gain');
    }
    createOscillator() {
      return fakeNode('oscillator');
    }
    createBiquadFilter() {
      return fakeNode('filter');
    }
    createBufferSource() {
      return fakeNode('source');
    }
    createDynamicsCompressor() {
      return fakeNode('compressor');
    }
  };

  // ---- leitura do estado do jogo
  const PLAYER_FIELDS =
    'x y z vx vy vz yaw pitch ground rag cam3 ragCam3 phase auto swing wet slow hp air dead inv reg fly low night ragT flop tr'.split(
      ' ',
    );
  const BODY_FIELDS =
    'id size age ground head think fuse hp foe blink max fly tm cool ph dir fall held free'.split(
      ' ',
    );
  // "nunca foi mexido" e "desligado" valem o mesmo para o jogo
  const toNumber = (value) => Number(value ?? 0);
  /** Transforma uma espera (lista ou objeto) em números. */
  const waitToNumbers = (item) =>
    Array.isArray(item) ? item : [item.x, item.y, item.z, item.delay];

  /** Resume criaturas e blocos soltos: cada campo e cada canto do corpo. */
  function hashBodies(bodies) {
    const numbers = [bodies.length];
    for (const body of bodies) {
      for (const field of BODY_FIELDS) numbers.push(toNumber(body[field]));
      numbers.push(...body.X, ...body.V, ...body.c, ...body.vc, ...body.rot, ...body.off);
      numbers.push(...(body.col ?? [-1]), hashText(`${body.kind} ${body.ft} ${body.st}`));
    }
    return hashFloats(numbers);
  }

  /** Resume tudo o que o jogo guarda sobre a partida neste instante. */
  function readState() {
    const game = window.JellyCraft;
    const player = PLAYER_FIELDS.map((field) => toNumber(game.P[field]));
    return {
      random: randomCalls,
      player: hashFloats([...player, ...game.P.sink]),
      ragdoll: hashFloats(game.RX),
      field: hashWords(new Uint32Array(game.D.buffer), hashWords(new Uint32Array(game.V.buffer))),
      bodies: hashBodies(game.bodies),
      falls: hashFloats(game.falls.flatMap((f) => [f.x, f.z, f.y, f.v, Number(f.hit), ...f.ids])),
      waiting: hashFloats([...game.gq.values()].flatMap(waitToNumbers)),
      globs: hashFloats(game.globs.flatMap((glob) => [...glob.X, ...glob.V, glob.life])),
      inventory: hashFloats([...game.inv(), ...game.HOT, game.goal()]),
      tools: JSON.stringify(game.dur()),
      grid: JSON.stringify(Array.from(game.grid(), (cell) => cell || null)),
      sound: `${soundCalls}:${soundHash}`,
    };
  }

  /** Copia a página como o jogador a vê: textos, estilos e valores das opções. */
  function readInterface() {
    const copy = document.body.cloneNode(true);
    for (const script of copy.querySelectorAll('script')) script.remove();
    const inputs = Array.from(document.querySelectorAll('input,select'), (input) =>
      input.type === 'checkbox' ? input.checked : input.value,
    );
    return `${copy.innerHTML.trimEnd()}\n${JSON.stringify(inputs)}`;
  }

  const records = [];
  const images = {};
  let tickHashes = [];

  const driver = {
    records,
    images,
    realNow,
    /** Avança o jogo quadro a quadro, sem anotar nada; serve para medir o tempo dele. */
    run(count, frameMs = FRAME_MS) {
      for (let i = 0; i < count; i++) {
        now += frameMs;
        runTimers();
        const callback = nextFrame;
        callback(now);
      }
    },
    /** Avança o jogo quadro a quadro e anota o estado em cada um. */
    tick(count = 1, frameMs = FRAME_MS) {
      for (let i = 0; i < count; i++) {
        driver.run(1, frameMs);
        tickHashes.push(hashText(JSON.stringify(readState())));
      }
    },
    /** Guarda uma foto completa: estado, imagem, interface e dados salvos. */
    snap(label) {
      const image = canvasOf().toDataURL();
      images[label] = image;
      records.push({
        label,
        state: readState(),
        view: JSON.stringify(
          PLAYER_FIELDS.slice(0, 8).map((field) => toNumber(window.JellyCraft.P[field])),
        ),
        ticks: tickHashes,
        pixels: hashText(image),
        interface: readInterface(),
        saved: ['jellycraft.world', 'jellycraft.opt'].map((key) => localStorage.getItem(key)),
      });
      tickHashes = [];
    },
    /** Avança um quadro e fotografa; a imagem só existe logo depois do desenho. */
    look(label, frames = 1) {
      driver.tick(frames - 1);
      painting = true;
      driver.tick(1);
      painting = false;
      driver.snap(label);
    },
    keyDown(code, extra = {}) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true, ...extra }));
    },
    keyUp(code) {
      window.dispatchEvent(new KeyboardEvent('keyup', { code }));
    },
    press(code) {
      driver.keyDown(code);
      driver.keyUp(code);
    },
    /** Segura as teclas por alguns quadros e solta. */
    hold(codes, frames) {
      for (const code of codes) driver.keyDown(code);
      driver.tick(frames);
      for (const code of codes) driver.keyUp(code);
    },
    mouseDown(button = 0) {
      canvasOf().dispatchEvent(new MouseEvent('mousedown', { button, bubbles: true }));
    },
    mouseUp(button = 0) {
      window.dispatchEvent(new MouseEvent('mouseup', { button }));
    },
    /** Segura um botão do mouse por alguns quadros e solta. */
    holdMouse(button, frames) {
      driver.mouseDown(button);
      driver.tick(frames);
      driver.mouseUp(button);
    },
    moveMouse(movementX, movementY) {
      window.dispatchEvent(new MouseEvent('mousemove', { movementX, movementY }));
    },
    wheel(deltaY) {
      window.dispatchEvent(new WheelEvent('wheel', { deltaY }));
    },
    click(selector) {
      document.querySelector(selector).click();
    },
    /** Aperta e solta o mouse em cima de um item da mochila. */
    pointer(selector, button = 0) {
      const target = document.querySelector(selector);
      if (!target) throw new Error(`Não achei ${selector}`);
      target.dispatchEvent(
        new PointerEvent('pointerdown', { button, bubbles: true, cancelable: true }),
      );
      window.dispatchEvent(new PointerEvent('pointerup', { button, clientX: -1, clientY: -1 }));
    },
    /** Arrasta um item da mochila até outro lugar. */
    drag(from, to) {
      document
        .querySelector(from)
        .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      const target = document.querySelector(to);
      target.scrollIntoView();
      const box = target.getBoundingClientRect();
      const place = { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
      window.dispatchEvent(new PointerEvent('pointermove', place));
      window.dispatchEvent(new PointerEvent('pointerup', place));
    },
    /** Muda uma opção do menu como o jogador faria. */
    setOption(id, value) {
      const input = document.getElementById(id);
      if (input.type === 'checkbox') input.checked = value;
      else input.value = value;
      input.dispatchEvent(new Event(input.type === 'range' ? 'input' : 'change'));
    },
    refusePointerLock(value) {
      refuseLock = value;
    },
    createRandom,
    /** Coloca o jogador em um ponto, parado. */
    teleport(x, y, z, yaw = 0, pitch = 0) {
      const P = window.JellyCraft.P;
      Object.assign(P, { x, y, z, yaw, pitch, vx: 0, vy: 0, vz: 0 });
    },
    /** Vira o olhar do jogador para um ponto. */
    aimAt(x, y, z) {
      const P = window.JellyCraft.P;
      P.yaw = Math.atan2(P.x - x, P.z - z);
      P.pitch = Math.atan2(y - P.y - 1.58, Math.hypot(P.x - x, P.z - z));
    },
    /** Monta uma plataforma lisa bem alta, longe de árvores e morros. */
    buildArena(id = 3, y = 50, radius = 7) {
      const game = window.JellyCraft;
      for (let x = -radius; x <= radius; x++) {
        for (let z = -radius; z <= radius; z++) {
          for (let h = 0; h < 8; h++)
            if (y + h < 64 && game.getB(x, y + h, z)) game.setB(x, y + h, z, 0);
          game.setB(x, y - 1, z, id);
        }
      }
      game.falls.length = 0;
      game.gq.clear();
      driver.teleport(0.5, y + 0.01, 0.5);
    },
    /** Dá itens ao jogador e os põe na barra rápida, na ordem pedida. */
    equip(ids, count = 20) {
      const game = window.JellyCraft;
      ids.forEach((id, slot) => {
        game.give(id, count);
        game.HOT[slot] = id;
      });
    },
  };
  window.driver = driver;
}
