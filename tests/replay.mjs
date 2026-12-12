import { forestInput } from './forest-input.ts';
import assert from 'node:assert/strict';
import { Game } from '../src/remake/core.ts';
import room from '../.local/web/remake-assets/room.json' with { type: 'json' };

const still = new Game(room);
for (let i = 0; i < 785; i++) still.step({ x: 0, y: 0, fire: false });
assert.equal(still.result, 'GAME OVER');
assert.equal(still.ticks, 785);

const game = new Game(room);
for (let i = 0; i <= 1248; i++) game.step(forestInput(i));
assert.equal(game.result, '');
assert.equal(game.waveKills, game.rules.total);
assert.equal(game.score, 3300);
assert.equal(game.kills, 10);
assert.equal(game.ticks, 1249);
const idle = { x: 0, y: 0, fire: false };
for (let i = 0; i < 66; i++) game.step(idle);
assert.equal(game.wave, 2);
assert.equal(game.enemies.length, 0);
assert.equal(game.remaining, 15);
assert.equal(game.best, 5);
for (let i = 0; i < 25; i++) game.step(idle);
assert.equal(game.enemies.length, 1);
assert.equal(game.remaining, 14);
assert.equal(game.score, 3300);
console.log('Wave 2 first spawn at tick', game.ticks);
console.log(
  'Forest Box: defeat at tick 785, clear at tick 1249, score',
  game.score,
);
