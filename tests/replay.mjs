import assert from 'node:assert/strict';
import { Game } from '../src/remake/core.ts';
import room from '../.local/web/remake-assets/room.json' with { type: 'json' };

const still = new Game(room);
for (let i = 0; i < 785; i++) still.step({ x: 0, y: 0, fire: false });
assert.equal(still.result, 'GAME OVER');
assert.equal(still.ticks, 785);

// One-tick direction taps. Press fire every eighth tick.
const taps = new Map([
  [32, 6],
  [416, 2],
  [456, 6],
  [624, 2],
  [704, 1],
  [824, 2],
  [960, 0],
  [1080, 1],
  [1088, 0],
  [1096, 1],
  [1104, 0],
  [1136, 6],
  [1168, 0],
  [1184, 1],
  [1192, 0],
  [1224, 6],
]);
const game = new Game(room);
for (let i = 0; i <= 1248; i++) {
  const a = (taps.get(i) * Math.PI) / 4;
  game.step({
    x: taps.has(i) ? Math.round(Math.cos(a)) : 0,
    y: taps.has(i) ? Math.round(Math.sin(a)) : 0,
    fire: i % 8 === 0,
  });
}
assert.equal(game.result, 'ROOM CLEAR');
assert.equal(game.kills, 10);
assert.equal(game.ticks, 1249);
console.log(
  'Forest Box: defeat at tick 785, clear at tick 1249, score',
  game.score,
);
