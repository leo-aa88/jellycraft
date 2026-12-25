/**
 * Partidas ensaiadas que passam por cada parte do jogo.
 *
 * Cada passo roda dentro da página, então só pode usar `driver` e `JellyCraft`. Quando um cenário
 * tem mais de um passo, a página é recarregada entre eles.
 */
import { readFile } from 'node:fs/promises';

/** Opções leves, para os testes serem rápidos. */
const FAST = { rd: 3, sh: true };
const FREE = { ...FAST, inf: true };
const oldSave = await readFile(new URL('../fixtures/world-v3.json', import.meta.url), 'utf8');
const options = (values) => ({ 'jellycraft.opt': JSON.stringify(values) });

/** Luta contra um tipo de inimigo: ele ataca, o jogador apanha, bate e foge. */
const fight = (kind) => ({
  name: `inimigo ${kind}`,
  steps: [
    [
      kind,
      (type) => {
        driver.click('#play');
        driver.buildArena();
        JellyCraft.setDay(0.75);
        driver.equip([33, 26, 5]);
        driver.look('noite', 20);
        const foe = JellyCraft.makeFoe(type, 4.5, 52.5, -2.5);
        JellyCraft.bodies.push(foe);
        driver.look('chegando', 40);
        driver.tick(120);
        driver.snap('perto');
        driver.look('atacando', 170);
        driver.hold(['KeyW', 'Space'], 40);
        driver.press('KeyV');
        driver.look('de fora', 30);
        driver.press('KeyV');
        for (let i = 0; i < 6; i++) {
          const { P } = JellyCraft;
          const [x, y, z] = foe.c;
          P.yaw = Math.atan2(P.x - x, P.z - z);
          P.pitch = Math.atan2(y - P.y - 1.58, Math.hypot(P.x - x, P.z - z));
          driver.holdMouse(0, 12);
        }
        driver.look('apanhando');
        driver.press('KeyR');
        driver.look('mole', 50);
        driver.press('KeyR');
        foe.hp = Math.min(foe.hp, 0);
        driver.look('derrotado', 10);
        driver.look('fim', 90);
      },
    ],
  ],
});

/** Joga ao acaso por bastante tempo, sempre com a mesma sequência de comandos. */
const randomPlay = (seed, free = false) => ({
  name: `ao acaso ${seed}${free ? ' livre' : ''}`,
  seed,
  storage: options(free ? FREE : FAST),
  steps: [
    [
      seed,
      (start) => {
        const random = driver.createRandom(start * 31 + 7);
        const pick = (list) => list[Math.floor(random() * list.length)];
        const moves = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'KeyC'];
        driver.click('#play');
        JellyCraft.setDay(random());
        driver.equip([24 + (start % 12), 9, 8, 10, 5, 17, 6, 1]);
        for (let turn = 0; turn < 45; turn++) {
          const action = random();
          driver.moveMouse(random() * 400 - 200, random() * 160 - 80);
          if (action < 0.4) driver.hold([pick(moves), pick(moves)], 12);
          else if (action < 0.6) driver.holdMouse(0, 25);
          else if (action < 0.72) driver.holdMouse(2, 8);
          else if (action < 0.8) driver.press('KeyQ');
          else if (action < 0.88) driver.press(`Digit${Math.floor(random() * 10)}`);
          else if (action < 0.92) driver.press('KeyR');
          else if (action < 0.96) driver.press('KeyV');
          else driver.press('KeyF');
          driver.tick(6);
          if (document.getElementById('bag').classList.contains('hide') === false) {
            driver.press('KeyE');
          }
          if (turn % 9 === 8) driver.look(`turno ${turn}`);
        }
      },
    ],
  ],
});

export const scenarios = [
  {
    name: 'menu',
    steps: [
      () => {
        driver.look('abertura');
        driver.look('girando', 60);
      },
    ],
  },
  {
    name: 'andar, correr, pular e agachar',
    steps: [
      () => {
        driver.click('#play');
        driver.look('inicio');
        driver.hold(['KeyW'], 50);
        driver.look('andou');
        driver.hold(['KeyW', 'ShiftLeft', 'KeyD'], 50);
        driver.hold(['Space', 'ArrowUp'], 60);
        driver.look('pulou');
        driver.hold(['KeyC', 'KeyS'], 40);
        driver.moveMouse(120, -60);
        driver.press('KeyV');
        driver.look('de fora', 20);
        driver.hold(['ArrowLeft', 'Space'], 90);
        driver.look('quicou');
        driver.tick(420);
        driver.look('dicas passaram');
      },
    ],
  },
  {
    name: 'nadar e afogar',
    steps: [
      () => {
        driver.click('#play');
        const { getB, P } = JellyCraft;
        let sea = null;
        for (let r = 0; r < 300 && !sea; r += 4) {
          for (let a = 0; a < 8 && !sea; a++) {
            const x = Math.round(Math.cos(a * 0.785) * r);
            const z = Math.round(Math.sin(a * 0.785) * r);
            if (getB(x, 18, z) === 11 && getB(x, 13, z) === 11) sea = [x, z];
          }
        }
        driver.teleport(sea[0] + 0.5, 17, sea[1] + 0.5);
        driver.look('boiando', 40);
        driver.hold(['Space', 'KeyW'], 50);
        driver.look('nadando');
        P.y = 13;
        P.air = 1.5;
        driver.look('sem ar', 90);
        driver.press('KeyR');
        driver.look('mole na agua', 60);
      },
    ],
  },
  {
    name: 'gelatina mole',
    steps: [
      () => {
        driver.click('#play');
        driver.hold(['KeyW', 'ShiftLeft'], 30);
        driver.press('KeyR');
        driver.look('caiu', 25);
        driver.hold(['Space', 'KeyD'], 80);
        driver.look('se debateu');
        driver.press('KeyV');
        driver.look('de dentro', 40);
        driver.press('KeyR');
        driver.look('levantou', 40);
        driver.teleport(JellyCraft.P.x, JellyCraft.P.y + 26, JellyCraft.P.z);
        driver.look('queda alta', 100);
        driver.look('machucado', 150);
      },
    ],
  },
  {
    name: 'morrer e voltar',
    steps: [
      () => {
        driver.click('#play');
        driver.tick(30);
        JellyCraft.hurt(12, 4, 2);
        driver.look('dano', 20);
        driver.press('KeyF');
        driver.tick(20);
        JellyCraft.hurt(40);
        driver.look('derreteu', 60);
        driver.press('KeyR');
        driver.look('voltou', 200);
        JellyCraft.P.y = -13;
        driver.look('caiu do mundo', 5);
      },
    ],
  },
  {
    name: 'quebrar e colocar',
    steps: [
      () => {
        driver.click('#play');
        driver.buildArena(2);
        driver.equip([30, 24, 17, 7, 3, 9, 20]);
        driver.tick(10);
        JellyCraft.P.pitch = -0.9;
        driver.tick(2);
        driver.mouseDown(0);
        driver.look('quebrando', 12);
        driver.tick(60);
        driver.mouseUp(0);
        driver.look('coletou', 60);
        for (const slot of ['Digit3', 'Digit4', 'Digit5']) {
          driver.press(slot);
          driver.moveMouse(90, 10);
          driver.holdMouse(2, 3);
          driver.look(`colocou ${slot}`, 20);
        }
        driver.wheel(1);
        driver.wheel(-1);
        driver.press('Digit2');
        driver.holdMouse(0, 70);
        driver.look('picareta');
        JellyCraft.dur()[24] = 1;
        driver.holdMouse(0, 120);
        driver.look('ferramenta quebrou', 10);
        JellyCraft.setB(0, 50, -2, 15);
        driver.teleport(0.5, 50.01, 0.5, 0, -0.55);
        driver.press('Digit1');
        driver.holdMouse(0, 260);
        driver.look('precisa de picareta melhor', 5);
        driver.press('Digit7');
        JellyCraft.P.hp = 8;
        driver.holdMouse(2, 2);
        driver.look('comeu');
      },
    ],
  },
  {
    name: 'arremessar, agarrar e explodir',
    steps: [
      () => {
        driver.click('#play');
        driver.buildArena(17);
        driver.equip([9, 1, 10, 13, 16, 6, 5]);
        driver.tick(5);
        for (let slot = 1; slot <= 7; slot++) {
          driver.press(`Digit${slot}`);
          driver.moveMouse(60, 0);
          driver.press('KeyQ');
          driver.look(`arremesso ${slot}`, 14);
        }
        driver.tick(160);
        driver.look('explodiu');
        driver.buildArena(17);
        for (let x = -2; x < 2; x++) JellyCraft.setB(x, 50, -3, 9);
        JellyCraft.setB(0, 51, -3, 3);
        driver.teleport(0.5, 50.01, 0.5, 0, -0.35);
        driver.tick(3);
        driver.holdMouse(2, 2);
        driver.look('acendeu', 60);
        driver.look('corrente', 90);
        driver.look('assentou', 160);
        const block = new JellyCraft.Body('block', 0.5, 52, -2, 0.7, 3);
        driver.buildArena(17);
        JellyCraft.bodies.push(block);
        driver.tick(40);
        const { P } = JellyCraft;
        P.yaw = Math.atan2(P.x - block.c[0], P.z - block.c[2]);
        P.pitch = Math.atan2(
          block.c[1] - P.y - 1.58,
          Math.hypot(P.x - block.c[0], P.z - block.c[2]),
        );
        driver.tick(1);
        driver.mouseDown(2);
        driver.moveMouse(0, -150);
        driver.look('agarrou', 40);
        driver.mouseUp(2);
        driver.look('soltou', 40);
      },
    ],
  },
  {
    name: 'mochila e bancada',
    steps: [
      () => {
        driver.click('#play');
        driver.buildArena();
        driver.equip([5, 17, 19], 8);
        driver.tick(5);
        driver.press('KeyE');
        driver.look('mochila');
        driver.pointer('[data-id="5"]');
        driver.pointer('[data-cell="0"]');
        driver.pointer('[data-cell="0"]');
        driver.snap('tronco na grade');
        driver.pointer('[data-out]');
        driver.snap('criou');
        driver.drag('[data-id="5"]', '[data-cell="3"]');
        driver.snap('arrastou');
        driver.pointer('[data-cell="3"]', 2);
        driver.drag('[data-id="17"]', '[data-slot="6"]');
        driver.pointer('[data-id="20"]', 2);
        driver.snap('barra');
        driver.press('KeyE');
        driver.look('fechou', 5);
        driver.press('Digit3');
        JellyCraft.P.pitch = -0.7;
        driver.tick(2);
        driver.holdMouse(2, 2);
        driver.look('bancada no chao', 40);
        driver.holdMouse(2, 2);
        driver.look('bancada aberta');
        JellyCraft.give(21, 20);
        JellyCraft.give(3, 20);
        JellyCraft.give(15, 9);
        const recipes = document.querySelectorAll('#recs .rec').length;
        for (let i = 0; i < recipes; i++) {
          driver.press('KeyE');
          driver.tick(1);
          driver.holdMouse(2, 2);
          const recipe = document.querySelectorAll('#recs .rec')[i];
          if (!recipe || recipe.disabled) continue;
          recipe.click();
          driver.snap(`receita ${i}`);
          driver.pointer('[data-out]');
        }
        driver.snap('tudo criado');
        JellyCraft.give(17, 5);
        JellyCraft.give(21, 5);
        driver.press('KeyE');
        driver.tick(1);
        driver.holdMouse(2, 2);
        // machado espelhado: o formato vale virado
        for (const [id, cell] of [
          [17, 0],
          [17, 1],
          [17, 4],
          [21, 3],
          [21, 6],
        ]) {
          driver.pointer(`[data-id="${id}"]`);
          driver.pointer(`[data-cell="${cell}"]`);
        }
        driver.snap('espelhado');
        driver.click('#closeBag');
        driver.look('objetivos', 40);
      },
    ],
  },
  ...['spike', 'spit', 'roll', 'moth', 'stick', 'golem'].map(fight),
  {
    name: 'bichos mansos e noite natural',
    steps: [
      () => {
        driver.click('#play');
        JellyCraft.setDay(0.8);
        driver.look('noite', 60);
        for (let i = 0; i < 60; i++) JellyCraft.spawnFoes();
        driver.tick(300);
        driver.look('criaturas');
        driver.press('KeyV');
        driver.look('mais tarde', 300);
        JellyCraft.setDay(0.2);
        driver.look('amanheceu', 90);
        driver.look('sol', 200);
      },
    ],
  },
  {
    name: 'hora do dia',
    steps: [
      () => {
        driver.click('#play');
        for (const day of [0, 0.02, 0.1, 0.25, 0.45, 0.5, 0.52, 0.6, 0.75, 0.97]) {
          JellyCraft.setDay(day);
          driver.look(`dia ${day}`, 12);
        }
      },
    ],
  },
  {
    name: 'derrubar arvore',
    steps: [
      () => {
        driver.click('#play');
        const { treeAt, setB, getB } = JellyCraft;
        const trees = [];
        for (let r = 0; r < 90 && trees.length < 2; r++) {
          for (let x = -r; x <= r && trees.length < 2; x++) {
            for (const z of [-r, r]) {
              const tree = treeAt(x, z);
              if (tree && getB(x, tree.h + 1, z) === 5) trees.push([x, z, tree]);
            }
          }
        }
        for (const [index, [x, z, tree]] of trees.entries()) {
          driver.teleport(x + 0.5, tree.h + 1.01, z + 4.5, 0, 0.35);
          driver.look(`arvore ${index}`, 30);
          if (index === 0) setB(x, tree.h + 1, z, 0);
          else for (let y = 1; y <= tree.th; y++) setB(x, tree.h + y, z, 0);
          driver.look(`caindo ${index}`, 70);
          driver.look(`caida ${index}`, 120);
        }
      },
    ],
  },
  ...[0, 1, 2].map((mode) => ({
    name: `queda dos blocos ${mode}`,
    storage: options({ ...FAST, grav: mode }),
    steps: [
      () => {
        driver.click('#play');
        driver.buildArena();
        const { setB } = JellyCraft;
        for (let y = 50; y < 54; y++) setB(-3, y, -4, 18);
        for (let x = -2; x < 4; x++) setB(x, 53, -4, x % 2 ? 17 : 10);
        for (const [i, id] of [1, 2, 9, 13, 14, 16].entries()) setB(i - 3, 55, -6, id);
        driver.look('montado', 90);
        setB(-3, 50, -4, 0);
        driver.look('perdeu apoio', 60);
        for (let y = 54; y < 58; y++) setB(0, y, 0, 3);
        driver.look('na cabeca', 40);
        driver.look('escapou', 160);
        setB(0, 55, 0, 6);
        driver.tick(10);
        driver.press('KeyR');
        setB(0, 56, 0, 3);
        driver.look('mole embaixo', 120);
      },
    ],
  })),
  {
    name: 'agua escorrendo',
    steps: [
      () => {
        driver.click('#play');
        const { getB, setB } = JellyCraft;
        let shore = null;
        for (let r = 0; r < 200 && !shore; r++) {
          for (let x = -r; x <= r && !shore; x++) {
            for (const z of [-r, r]) {
              if (getB(x, 18, z) === 11 && getB(x + 1, 18, z) === 4) shore = [x, z];
            }
          }
        }
        const [x, z] = shore;
        driver.teleport(x + 3.5, 23, z + 3.5, 0.8, -0.8);
        for (let i = 1; i < 5; i++) for (let y = 15; y < 22; y++) setB(x + i, y, z, 0);
        driver.look('cavou', 20);
        driver.look('encheu', 150);
      },
    ],
  },
  {
    name: 'mola de seiva',
    steps: [
      () => {
        driver.click('#play');
        driver.buildArena(8);
        JellyCraft.P.y = 54;
        driver.look('quicando', 60);
        driver.hold(['Space'], 120);
        driver.look('mais alto');
        driver.press('KeyR');
        driver.look('mole quicando', 120);
      },
    ],
  },
  {
    name: 'modo livre',
    storage: options(FREE),
    steps: [
      () => {
        driver.click('#play');
        driver.look('inicio', 5);
        driver.press('Space');
        driver.tick(4);
        driver.press('Space');
        driver.hold(['Space', 'KeyW', 'ShiftLeft'], 60);
        driver.look('voando');
        driver.press('KeyE');
        driver.snap('tudo infinito');
        driver.pointer('[data-id="15"]');
        driver.pointer('[data-cell="0"]');
        driver.pointer('[data-cell="0"]');
        driver.pointer('[data-slot="0"]');
        driver.press('KeyE');
        driver.look('erro conhecido: itens duplicados', 3);
        driver.press('KeyE');
        for (let id = 1, slot = 0; id < 36; id++) {
          const item = document.querySelector(`[data-id="${id}"]`);
          if (!item) continue;
          driver.pointer(`[data-id="${id}"]`);
          driver.pointer(`[data-slot="${slot++ % 10}"]`);
          if (slot % 10 === 0 || id === 35) {
            driver.press('KeyE');
            for (let key = 0; key < 10; key++) {
              driver.press(`Digit${key}`);
              driver.look(`na mao ${id} ${key}`, 2);
            }
            driver.press('KeyE');
          }
        }
        driver.press('KeyE');
        driver.hold(['KeyC'], 60);
        driver.setOption('oInf', false);
        driver.look('modo normal', 40);
      },
    ],
  },
  {
    name: 'todos os blocos',
    storage: options(FREE),
    steps: [
      () => {
        driver.click('#play');
        driver.buildArena(17);
        for (let id = 1; id < 20; id++) {
          if (id === 12) continue;
          JellyCraft.setB(((id - 1) % 7) - 3, 50 + 2 * Math.floor((id - 1) / 7), -4, id);
        }
        JellyCraft.falls.length = 0;
        JellyCraft.gq.clear();
        driver.look('parede', 3);
        driver.tick(60);
        driver.look('caindo', 1);
        driver.setOption('oPx', false);
        driver.look('liso', 3);
        for (let id = 1; id < 20; id++) {
          JellyCraft.bodies.push(
            new JellyCraft.Body(id % 2 ? 'block' : 'drop', (id % 7) - 3, 53, -3, 0.5, id),
          );
        }
        driver.look('soltos', 30);
        driver.look('coletados', 150);
      },
    ],
  },
  {
    name: 'opcoes do menu',
    steps: [
      () => {
        driver.click('#play');
        driver.look('antes', 20);
        driver.press('Escape');
        driver.setOption('oWob', 2);
        driver.setOption('oRd', 5);
        driver.setOption('oSens', 2);
        driver.setOption('oVol', 0.2);
        driver.setOption('oSh', false);
        driver.setOption('oPx', false);
        driver.setOption('oGrav', 2);
        driver.look('mudou', 30);
        driver.click('#play');
        driver.moveMouse(50, 20);
        driver.look('jogando', 40);
      },
      () => driver.look('lembrou', 10),
    ],
  },
  {
    name: 'salvar e recarregar',
    steps: [
      () => {
        driver.click('#play');
        driver.buildArena(17, 50, 4);
        driver.equip([24, 5, 9], 3);
        JellyCraft.setB(1, 50, 1, 19);
        driver.hold(['KeyW'], 20);
        driver.press('Digit2');
        driver.tick(800);
        driver.look('salvou sozinho');
        JellyCraft.setB(0, 58, 0, 3);
        driver.press('Escape');
        driver.look('pausou');
      },
      () => {
        driver.look('recarregou', 5);
        driver.click('#play');
        driver.look('continuou', 60);
        driver.press('KeyE');
        driver.press('Escape');
        driver.look('pausou pela mochila', 3);
        driver.click('#fresh');
        driver.look('pergunta', 2);
        driver.tick(230);
        driver.look('desistiu');
        driver.click('#fresh');
        driver.click('#fresh');
        driver.look('mundo novo', 60);
        driver.press('Escape');
      },
      () => driver.look('mundo novo salvo', 10),
    ],
  },
  {
    name: 'mundo salvo por versao antiga',
    storage: { 'jellycraft.world': oldSave, ...options(FAST) },
    steps: [
      () => {
        driver.look('carregou', 3);
        driver.click('#play');
        driver.look('jogou', 40);
        driver.press('Escape');
        driver.snap('salvou de novo');
      },
    ],
  },
  {
    name: 'dados salvos ilegiveis',
    storage: { 'jellycraft.world': '{quebrado', 'jellycraft.opt': 'xx' },
    steps: [() => driver.look('mundo novo', 2)],
  },
  {
    name: 'janela, foco e mouse',
    steps: [
      () => {
        driver.click('#play');
        driver.keyDown('KeyW');
        driver.tick(10);
        window.dispatchEvent(new Event('blur'));
        driver.look('parou', 20);
        driver.tick(3, 200);
        driver.tick(3, 4);
        document.exitPointerLock();
        driver.look('pausou ao soltar o mouse');
        driver.refusePointerLock(true);
        driver.click('#play');
        driver.moveMouse(100, 30);
        driver.look('sem captura', 10);
        driver.refusePointerLock(false);
        driver.mouseDown(0);
        driver.mouseUp(0);
        driver.look('capturou de novo', 3);
        driver.moveMouse(30, 30);
        driver.tick(10);
        driver.moveMouse(500, 0);
        driver.moveMouse(30, 30);
        driver.keyDown('KeyR', { ctrlKey: true });
        driver.keyDown('KeyV', { repeat: true });
        driver.look('ignorou atalhos', 5);
        window.dispatchEvent(new Event('pagehide'));
        driver.snap('fechou a janela');
      },
    ],
  },
  {
    name: 'segurar com o botao direito',
    steps: [
      () => {
        driver.click('#play');
        const { bodies, Body, makeFoe } = JellyCraft;
        for (const id of [3, 9]) {
          driver.buildArena(17);
          const block = new Body('block', 0.5, 50.6, -1.8, 0.8, id);
          bodies.push(block);
          driver.tick(4);
          driver.aimAt(...block.c);
          driver.tick(1);
          driver.mouseDown(2);
          driver.look(`pegou ${id}`, 20);
          driver.moveMouse(80, -90);
          driver.look(`esticou ${id}`, 40);
          driver.mouseUp(2);
          driver.look(`largou ${id}`, 130);
        }
        const foe = makeFoe('spike', 0.5, 51, -1.8);
        bodies.push(foe);
        driver.tick(3);
        driver.aimAt(...foe.c);
        driver.tick(1);
        driver.mouseDown(2);
        driver.look('segurou inimigo', 60);
        driver.mouseUp(2);
        driver.look('fugiu', 60);
      },
    ],
  },
  {
    name: 'colosso e rolao de perto',
    steps: [
      () => {
        driver.click('#play');
        driver.buildArena(17);
        const { bodies, makeFoe, P, setB } = JellyCraft;
        JellyCraft.setDay(0.75);
        driver.equip([33, 27, 24, 30]);
        const golem = makeFoe('golem', 0.5, 51.5, -2.8);
        bodies.push(golem);
        driver.tick(5);
        for (const slot of ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5']) {
          driver.press(slot);
          driver.aimAt(...golem.c);
          driver.tick(1);
          driver.holdMouse(0, 25);
        }
        driver.aimAt(...golem.c);
        driver.tick(1);
        driver.mouseDown(2);
        driver.mouseUp(2);
        driver.look('pesado demais', 5);
        P.hp = 20;
        driver.look('pisoes', 260);
        JellyCraft.setDay(0.25);
        P.hp = 20;
        driver.look('derretendo no sol', 200);
        golem.hp = 0;
        driver.look('derrotado', 5);
        driver.buildArena(17);
        bodies.length = 0;
        JellyCraft.setDay(0.75);
        for (let x = -7; x < 8; x++) for (let y = 50; y < 53; y++) setB(x, y, -6, 18);
        driver.teleport(0.5, 50.01, 5.5);
        P.hp = 20;
        const roller = makeFoe('roll', 3.5, 50.8, 0);
        bodies.push(roller);
        driver.tick(20);
        Object.assign(roller, { st: 'charge', tm: 1.7, dir: Math.PI, free: true });
        driver.look('rolando', 30);
        driver.look('tonto', 25);
        driver.look('recuperou', 200);
        Object.assign(roller, { st: 'wind', tm: 0.95 });
        driver.aimAt(...roller.c);
        driver.look('tremendo', 30);
      },
    ],
  },
  {
    name: 'noite de lua cheia com colosso',
    steps: [
      () => {
        driver.click('#play');
        driver.buildArena(17, 50, 7);
        for (let x = -30; x <= 30; x++)
          for (let z = -30; z <= 30; z++) JellyCraft.setB(x, 49, z, 17);
        JellyCraft.setDay(0.75);
        JellyCraft.P.night = 2;
        driver.look('claro', 3);
        for (let i = 0; i < 400; i++) {
          JellyCraft.spawnFoes();
          if (i % 7 === 0) JellyCraft.bodies.length = 0;
        }
        driver.look('sorteados', 60);
        driver.look('cacada', 240);
      },
    ],
  },
  {
    name: 'empurrado por blocos',
    steps: [
      () => {
        driver.click('#play');
        driver.buildArena();
        const { setB, P, bodies, Body } = JellyCraft;
        driver.tick(10);
        setB(0, 55, 0, 6);
        driver.look('folha na cabeca', 70);
        driver.buildArena();
        for (let y = 53; y < 58; y++) setB(0, y, 0, 6);
        driver.look('pilha de folhas', 90);
        driver.buildArena();
        driver.press('KeyR');
        driver.tick(30);
        setB(Math.floor(P.x), 55, Math.floor(P.z), 3);
        driver.look('mole soterrado', 90);
        driver.press('KeyR');
        driver.buildArena();
        bodies.length = 0;
        const pet = new Body('mob', 3.5, 50.7, 0.5, 1, 0, 0.24);
        pet.col = [0.2, 0.3, 0.1];
        bodies.push(pet);
        driver.tick(10);
        for (let y = 54; y < 57; y++) setB(Math.floor(pet.c[0]), y, Math.floor(pet.c[2]), 3);
        driver.look('bicho atingido', 60);
        driver.aimAt(...pet.c);
        driver.holdMouse(0, 60);
        pet.hp = 0;
        driver.look('bicho derrotado', 80);
        driver.buildArena();
        for (let x = -1; x < 2; x++) setB(x, 52, 0, 7);
        driver.hold(['Space'], 30);
        driver.look('bateu a cabeca');
        for (let z = -7; z < -1; z++) for (let x = -7; x < 8; x++) setB(x, 49, z, 0);
        driver.teleport(0.5, 50.01, 1.5);
        driver.hold(['KeyC', 'KeyW'], 150);
        driver.look('na beirada');
        for (let y = 50; y < 52; y++) setB(0, y, 0, 3);
        driver.look('preso no bloco', 60);
        P.y = -14;
        driver.press('KeyR');
        driver.look('mole no abismo', 10);
      },
    ],
  },
  {
    name: 'ferramentas e limites',
    steps: [
      () => {
        driver.click('#play');
        const { setB, P, inv, dur, HOT } = JellyCraft;
        driver.press('KeyE');
        inv()[20] = 0;
        driver.press('KeyE');
        driver.press('KeyE');
        driver.look('mochila vazia');
        driver.press('KeyE');
        driver.buildArena();
        driver.press('KeyF');
        P.hp = 9;
        driver.press('KeyF');
        driver.look('sem frutas', 3);
        driver.equip([24, 17, 20], 1);
        const wall = (id) => {
          setB(0, 51, -1, id);
          driver.teleport(0.5, 50.01, 1.5);
          driver.aimAt(0.5, 51.5, -0.5);
          driver.tick(2);
        };
        dur()[24] = 1;
        wall(17);
        driver.holdMouse(0, 60);
        driver.look('picareta quebrou', 40);
        wall(15);
        driver.holdMouse(0, 230);
        driver.look('sem picareta', 10);
        for (let i = 0; i < 14; i++) {
          wall(6);
          driver.holdMouse(0, 14);
        }
        driver.look('folhas', 60);
        driver.press('Digit3');
        wall(3);
        P.hp = 9;
        driver.holdMouse(2, 2);
        driver.look('comeu com o botao', 3);
        driver.press('Digit2');
        driver.aimAt(0.5, 49, 1.2);
        driver.tick(1);
        driver.holdMouse(2, 2);
        driver.look('nao cabe aqui');
        inv()[17] = 1;
        driver.press('KeyQ');
        HOT[1] = 17;
        driver.press('KeyQ');
        HOT[1] = 17;
        wall(3);
        driver.holdMouse(2, 2);
        driver.look('acabou', 3);
        window.dispatchEvent(new MouseEvent('contextmenu', { cancelable: true }));
        driver.press('Digit9');
        driver.holdMouse(2, 2);
        driver.press('KeyQ');
        driver.look('mao vazia', 3);
      },
    ],
  },
  {
    name: 'arvore cortada volta cortada',
    storage: options({ ...FAST, grav: 0 }),
    steps: [
      () => {
        driver.click('#play');
        const { treeAt, setB, getB, P } = JellyCraft;
        for (let r = 0, done = false; r < 90 && !done; r++) {
          for (let x = -r; x <= r && !done; x++) {
            const tree = treeAt(x, r);
            if (!tree || getB(x, tree.h + 1, r) !== 5) continue;
            for (let y = 1; y <= tree.th; y++) setB(x, tree.h + y, r, 0);
            driver.teleport(x + 0.5, tree.h + 1.01, r + 4.5, 0, 0.35);
            done = true;
          }
        }
        driver.look('copa no ar', 80);
        driver.setOption('oGrav', '1');
        P.hp = 20;
        driver.press('KeyE');
        driver.press('Escape');
        driver.look('pausou');
      },
      () => {
        driver.click('#play');
        driver.look('copa caindo', 80);
        driver.look('copa caida', 120);
      },
    ],
  },
  ...[1, 2, 3, 4].map((seed) => randomPlay(seed)),
  // EXTRA_SEEDS=50 acrescenta 50 partidas ao acaso, para uma verificação mais demorada
  ...Array.from({ length: Number(process.env.EXTRA_SEEDS ?? 0) }, (_, i) =>
    randomPlay(100 + i, i % 3 === 0),
  ),
  ...[5, 6].map((seed) => randomPlay(seed, true)),
].map((scenario) => ({ storage: options(FAST), ...scenario }));
