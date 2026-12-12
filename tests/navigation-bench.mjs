import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { Game } from '../src/remake/core.ts';
import map from '../.local/web/remake-assets/room-18.json' with { type: 'json' };

// The player crosses the open centre lane in both directions.
// Time only simulation steps on which the player enters another cell.
function measure() {
  const times = [];
  const hash = createHash('sha256');
  const game = new Game(map);
  for (let tick = 0; tick < 1200; tick++) {
    const input = { x: tick % 200 < 100 ? 1 : -1, y: 0, fire: false };
    const before = Math.floor(game.player.x);
    const start = performance.now();
    game.step(input);
    const ms = performance.now() - start;
    if (before !== Math.floor(game.player.x)) times.push(ms);
    hash.update(
      JSON.stringify([
        game.player,
        game.enemies,
        game.score,
        game.wave,
        game.kills,
      ]),
    );
  }
  assert.equal(game.ticks, 1200);
  return { times, digest: hash.digest('hex') };
}

const warmup = measure();
// Recorded from the original Map-based BFS at 94a79b5.
assert.equal(
  warmup.digest,
  'a5c0ae3aa9740780bdeb331fc9f7049093cecb5bb1f3801fdaf34064b94ae132',
);
assert.equal(warmup.times.length, 192);
const samples = [];
for (let i = 0; i < 3; i++) {
  const run = measure();
  assert.equal(run.digest, warmup.digest);
  samples.push(...run.times);
}
samples.sort((a, b) => a - b);
console.log(
  'Big One:',
  samples.length,
  'crossings, median',
  samples[Math.floor(samples.length / 2)].toFixed(3),
  'ms, P95',
  samples[Math.floor(samples.length * 0.95)].toFixed(3),
  'ms',
);
console.log('State SHA-256:', warmup.digest);
