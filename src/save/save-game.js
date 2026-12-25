/** Cuida do mundo guardado no navegador: quando ler, quando gravar e quando esquecer. */
import { readStored, writeStored } from './storage.js';
import { packWorld, unpackWorld } from './world-format.js';

const STORAGE_KEY = 'jellycraft.world';

/** Guarda um mundo só. */
export class SaveGame {
  /** Mundo guardado, ou `null` se ainda não há nenhum. */
  saved = readStored(STORAGE_KEY);
  /** Algo mudou desde a última vez que gravou. */
  isDirty = false;
  /** O jogador já entrou no jogo desde que abriu a página. */
  hasPlayed = false;

  /** Semente do mundo guardado; `undefined` se não houver. */
  get seed() {
    return this.saved?.seed;
  }

  /** Nada guardado e nada jogado: é a primeira visita. */
  get isFirstVisit() {
    return !this.saved && !this.hasPlayed;
  }

  /** Criar um mundo novo apagaria alguma coisa. */
  hasSomethingToLose({ world }) {
    return Boolean(this.saved || this.isDirty || world.edits.size);
  }

  /** Continua o mundo guardado; devolve `false` se não havia nenhum. */
  restore(game) {
    if (!this.saved) return false;
    unpackWorld(this.saved, game);
    return true;
  }

  /** Grava o mundo, com os blocos que estavam caindo já no lugar. */
  store(game) {
    if (!this.isDirty && this.isFirstVisit) return;
    game.fallingBlocks.settle();
    this.saved = packWorld(game);
    writeStored(STORAGE_KEY, this.saved);
    this.isDirty = false;
  }

  /** O mundo guardado não vale mais; o próximo a ser gravado é outro. */
  forget() {
    this.saved = null;
    this.isDirty = true;
  }
}
