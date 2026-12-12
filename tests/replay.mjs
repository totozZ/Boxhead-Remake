import { flashPosition } from '../src/remake/render.ts';
import xsi from '../.local/web/remake-assets/xsi.json' with { type: 'json' };
import { forestInput } from './forest-input.ts';
import assert from 'node:assert/strict';
import { Game } from '../src/remake/core.ts';
import room from '../.local/web/remake-assets/room.json' with { type: 'json' };

const still = new Game(room);
for (let i = 0; i < 785; i++) still.step({ x: 0, y: 0, fire: false });
assert.equal(still.result, 'GAME OVER');
assert.equal(still.ticks, 785);

assert.ok(room.origins);
const previous = new Game(room);
for (let i = 0; i <= 1248; i++) previous.step(forestInput(i, true));
assert.equal(previous.kills, 8);
assert.equal(previous.score, 2600);
const game = new Game(room);
for (let i = 0; i <= 1192; i++) game.step(forestInput(i));
assert.equal(game.result, '');
assert.equal(game.waveKills, game.rules.total);
assert.equal(game.score, 3300);
assert.equal(game.kills, 10);
assert.equal(game.ticks, 1193);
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
assert.equal(game.ticks, 1284);
console.log('Wave 2 first spawn at tick', game.ticks);
console.log(
  'Forest Box: defeat at tick 785, clear at tick 1193, score',
  game.score,
);

assert.equal(game.pickups.length, 5);
for (let i = 1284; i < 1308; i++) game.step(forestInput(i));
assert.equal(game.ammo, 99);
game.step(forestInput(1308));
assert.equal(game.ammo, 100);
assert.ok(game.sounds.includes(551));
assert.equal(game.pickups.filter((p) => p.available > game.ticks).length, 1);
console.log('Supply collected at tick', game.ticks);

// Compare projected positions with independent polygon markers in the SWF.
let largestError = 0,
  checked = 0;
for (const weapon of [1, 2]) {
  for (const action of ['Stand', 'Walk']) {
    const clip =
      xsi.clips[(weapon === 1 ? 'Player_Handgun_' : 'Player_UZI_') + action];
    for (const [index, frames] of clip.frames.entries()) {
      for (const [frame, raw] of clip.sequence.entries()) {
        const [x, y] = flashPosition(xsi.clips, {
          weapon,
          action,
          frame,
          dir: (index * 8) / clip.frames.length,
          x: 0,
          y: 0,
        });
        const points = frames[raw].Models.GunPosition_Right.Shape_vList.flat();
        function center(axis) {
          const coords = points.filter((_, i) => i % 2 === axis);
          return (coords.reduce((a, b) => a + b, 0) * 0.35) / coords.length;
        }
        largestError = Math.max(
          largestError,
          Math.hypot(x - center(0), y - center(1)),
        );
        checked++;
      }
    }
  }
}
assert.equal(checked, 160);
assert.ok(largestError < 0.5);
console.log(
  'XSI flash positions:',
  checked,
  'max error in pixels:',
  largestError,
);
