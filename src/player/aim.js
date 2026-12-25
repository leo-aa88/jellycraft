/** Descobre o que está na mira do jogador: um bloco ou um corpo solto. */
import { DROP } from '../entities/entity.js';
import { castRay } from '../physics/raycast.js';

const REACH = 5.2;

/** Guarda o que está na mira; nunca um bloco e um corpo ao mesmo tempo. */
export class Aim {
  /** Bloco na mira (veja `castRay`), ou `null`. */
  block = null;
  /** Corpo solto na mira, ou `null`. */
  body = null;

  /** Usa o olhar do jogador; amolecido, ele não mira nada. */
  constructor({ player, ragdoll, entities, world }) {
    this.player = player;
    this.ragdoll = ragdoll;
    this.entities = entities;
    this.world = world;
  }

  /** Procura de novo. */
  update() {
    this.block = this.body = null;
    if (this.ragdoll.isActive) return;
    const { eyes, lookDirection } = this.player;
    this.block = castRay(this.world, eyes, lookDirection, REACH);
    this.body = this.#findBody(eyes, lookDirection, this.block ? this.block.distance : REACH);
    if (this.body) this.block = null;
  }

  /** Corpo mais perto que cruza a linha do olhar antes de `maxDistance`. */
  #findBody(eyes, direction, maxDistance) {
    let nearest = maxDistance;
    let found = null;
    for (const body of this.entities.bodies) {
      if (body.kind === DROP) continue;
      const x = body.center[0] - eyes[0];
      const y = body.center[1] - eyes[1];
      const z = body.center[2] - eyes[2];
      const along = x * direction[0] + y * direction[1] + z * direction[2];
      if (along < 0 || along > nearest + 0.3) continue;
      const offLineSquared = x * x + y * y + z * z - along * along;
      if (offLineSquared >= (body.size * 0.62) ** 2) continue;
      found = body;
      nearest = along;
    }
    return found;
  }
}
