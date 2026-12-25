/** Liga cada acontecimento do jogo ao som dele. */
import { clamp } from '../core/math.js';
import { isNear } from '../core/vec3.js';

/** Acontecimentos que têm sempre o mesmo som. */
const SOUND_OF = {
  'player:stepped': 'step',
  'player:jumped': 'jump',
  'player:bounced': 'bounce',
  'player:hurt': 'hurt',
  'player:ate': 'eat',
  'player:crushed': 'hit',
  'ragdoll:started': 'goLimp',
  'ragdoll:stopped': 'standUp',
  'ragdoll:flopped': 'hit',
  'item:collected': 'collect',
  'block:scraped': 'scrape',
  'block:broken': 'pop',
  'block:placed': 'place',
  'block:thrown': 'jump',
  'body:hit': 'hit',
  'tool:broken': 'pop',
  'slot:assigned': 'place',
  'grid:item-added': 'putInGrid',
  'item:crafted': 'craft',
  'goal:reached': 'craft',
  'fuse:lit': 'fuse',
  explosion: 'explode',
  'sap:burst': 'globSplat',
  'spike:hopped': 'spikeHop',
  'spitter:spat': 'spit',
  'moth:dived': 'mothDive',
  'roller:warned': 'rollerWarning',
  'roller:charged': 'rollerCharge',
  'golem:hopped': 'golemHop',
  'sticky:hopped': 'stickyHop',
  'sticky:grabbed': 'hit',
  'sticky:released': 'pop',
  'sticky:bit': 'stickyBite',
};

const LANDING_DISTANCE = 26;
/** Muitos blocos pousando juntos fazem um som só. */
const SECONDS_BETWEEN_LANDINGS = 0.05;

/** Toca os sons. `player` e `clock` dizem se um som está perto e se já tocou agora há pouco. */
export function bindSounds(events, sounds, { player, clock }) {
  for (const [event, name] of Object.entries(SOUND_OF)) events.on(event, () => sounds[name]());

  events.on('player:landed', ({ strength }) => sounds.land(strength));
  events.on('ragdoll:hit-ground', ({ strength }) => sounds.land(strength));
  events.on('roller:hit-wall', () => sounds.land(1));
  events.on('golem:stomped', () => {
    sounds.land(1);
    sounds.golemStomp();
  });
  events.on('body:landed', ({ body }) => {
    if (isNear(body.center, player, 22)) sounds.softLand();
  });
  events.on('critter:hopped', ({ critter }) => {
    if (isNear(critter.center, player, 14)) sounds.critterHop();
  });
  events.on('creature:died', ({ creature }) => {
    sounds.pop();
    if (creature.species?.isBoss) sounds.explode();
  });

  let lastLanding = 0;
  events.on('blocks:landed', ({ column }) => {
    const distance = Math.hypot(column.x - player.x, column.z - player.z);
    if (distance >= LANDING_DISTANCE) return;
    if (clock.time - lastLanding <= SECONDS_BETWEEN_LANDINGS) return;
    lastLanding = clock.time;
    sounds.land(clamp(column.speed / 16, 0.15, 0.9));
  });
}
