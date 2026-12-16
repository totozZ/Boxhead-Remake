// Run after build:remake. Keep the four stationary seats alive to exercise crowded routes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Game } from '../src/remake/core.ts';

const room = name => JSON.parse(readFileSync(new URL('../.local/web/remake-assets/' + name + '.json', import.meta.url)));
const base = room('room');
const idle = { x:0, y:0, fire:false };
let peak = 0;
for (let id = 1; id <= 18; id++) {
  const map = id === 12 ? base : {...room('room-' + id), devilHands:base.devilHands, origins:base.origins};
  const game = new Game(map,12,0,{difficulty:5,onlinePlayers:4});
  for (const seat of game.team) seat.shield = 1200;
  let supported = false;
  const seen = new Set();
  for (let tick=0; tick<1100; tick++) {
    game.step(idle,idle,idle,idle);
    peak = Math.max(peak,game.enemies.length);
    assert.equal(game.waveTotal,58);
    for (const z of game.enemies) {
      seen.add(z.kind);
      assert(Number.isFinite(z.x) && Number.isFinite(z.y));
      if (z.action === 'Rally') {
        assert.equal(z.kind,'zombie');
        supported = true;
      }
    }
  }
  for (const kind of ['zombie','runner','shell','herald','devil','siege'])
    assert(seen.has(kind), 'Missing ' + kind + ' in room ' + id);
  assert(supported,'No boosted movement in room ' + id);
}
console.log('18 maps, 4 shielded seats, 1100 ticks per map, all six enemy types and rally, peak',peak);
