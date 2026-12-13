import assert from 'node:assert/strict';
import { Game } from '../src/remake/core.ts';
import room from '../.local/web/remake-assets/room.json' with { type: 'json' };
import sample from '../.local/forest-reference.json' with { type: 'json' };

const game = new Game(room);
const directions = new Set();
let index = 0;
let maxError = 0;
function near(actual, expected, label) {
  const error = Math.abs(actual - Number(expected));
  assert.ok(error < 1e-8, 'Update ' + index + ' ' + label + ': ' + actual + ' vs ' + expected);
  maxError = Math.max(maxError, error);
}

for (const [duration, x, y] of sample.route) {
  for (let i = 0; i < duration; i++) {
    game.step({ x, y, fire: false });
    const p = game.player;
    const [tick, px, py, dir, action, frame, count, mx, my] = sample.rows[index];
    assert.equal(Number(tick), index++);
    near(p.x, px, 'x');
    near(p.y, py, 'y');
    assert.equal(p.dir, Number(dir), 'direction at ' + index);
    directions.add(p.dir);
    assert.equal('pistol' + p.action.toLowerCase(), action, 'clip at ' + index);
    near(p.frame, frame, 'frame');
    const offsets = room.origins['1/' + p.action][p.dir];
    assert.equal(offsets.length, Number(count));
    const [dx, dy] = offsets[Math.floor(p.frame)];
    near(p.x + dx, mx, 'marker x');
    near(p.y + dy, my, 'marker y');
  }
}
assert.equal(index, sample.rows.length);
assert.equal(directions.size, 8);
console.log('Forest Box reference:', index, 'updates, 8 directions, max absolute error', maxError);
