/** Menu: título colorido, opções e os botões de jogar e de criar um mundo novo. */
import { byId } from './dom.js';

const TITLE = 'Jelly Craft';
const TITLE_COLORS = ['#e2954a', '#d9c08c', '#c9503a', '#7fb0a8', '#8a9bbf'];
/** Tempo para confirmar que quer apagar o mundo. */
const CONFIRM_MS = 3500;

/** Opções da página e o nome curto com que cada uma é guardada. */
const SLIDERS = { oWob: 'wob', oRd: 'rd', oSens: 'sens', oVol: 'vol' };
const SWITCHES = { oSh: 'sh', oInf: 'inf', oPx: 'px' };

/** Avisa que o navegador não consegue rodar o jogo. */
export function showMissingWebGL() {
  document.querySelector('.sub').textContent =
    'Seu navegador não tem WebGL2 ativo. Tente o Chrome, Edge ou Firefox atualizado.';
  byId('play').disabled = true;
}

/** Escreve o título letra por letra; cada uma balança um pouco depois da anterior. */
function drawTitle() {
  [...TITLE].forEach((letter, i) => {
    const span = document.createElement('span');
    span.textContent = letter === ' ' ? '\u00a0' : letter;
    span.style.color = TITLE_COLORS[i % TITLE_COLORS.length];
    span.style.animationDelay = `${-i * 0.17}s`;
    byId('title').append(span);
  });
}

/** Mostra as opções guardadas e guarda cada mudança. */
function connectOptions({ options, inventory, field }, synth) {
  for (const [id, name] of Object.entries(SLIDERS)) {
    const slider = byId(id);
    slider.value = options.values[name];
    slider.oninput = () => {
      options.change(name, Number(slider.value));
      if (name === 'vol') synth.setVolume(options.volume);
      // mostra logo como a gelatina ficou
      field.wakeFor(2);
    };
  }
  for (const [id, name] of Object.entries(SWITCHES)) {
    const checkbox = byId(id);
    checkbox.checked = options.values[name];
    checkbox.onchange = () => {
      options.change(name, checkbox.checked);
      inventory.refresh();
    };
  }
  const gravity = byId('oGrav');
  gravity.value = options.blockGravity;
  gravity.onchange = () => options.change('grav', Number(gravity.value));
}

/** Botão "Novo mundo": se há algo a perder, o primeiro clique só pergunta. */
function connectNewWorldButton(hasSomethingToLose, onNewWorld) {
  const button = byId('fresh');
  /** Volta ao texto normal. */
  const forgetQuestion = () => {
    delete button.dataset.ok;
    button.textContent = 'Novo mundo';
  };
  button.onclick = () => {
    if (hasSomethingToLose() && !button.dataset.ok) {
      button.dataset.ok = 1;
      button.textContent = 'Apagar o mundo atual?';
      setTimeout(forgetQuestion, CONFIRM_MS);
      return;
    }
    forgetQuestion();
    onNewWorld();
  };
}

/** Prepara o menu inteiro. `actions` diz o que os botões fazem. */
export function connectMenu(game, synth, { onPlay, onNewWorld, hasSomethingToLose }) {
  drawTitle();
  connectOptions(game, synth);
  byId('play').onclick = onPlay;
  connectNewWorldButton(hasSomethingToLose, onNewWorld);
}
