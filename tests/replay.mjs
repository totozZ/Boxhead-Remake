import { readFileSync } from 'node:fs';
import { flashPosition } from '../src/remake/render.ts';
import xsi from '../.local/web/remake-assets/xsi.json' with { type: 'json' };
import { forestInput, oldInput } from './forest-input.ts';
import assert from 'node:assert/strict';
import { Game, upgrades } from '../src/remake/core.ts';
import room from '../.local/web/remake-assets/room.json' with { type: 'json' };

const idle = { x: 0, y: 0, fire: false };
assert.ok(room.origins);
// Cover both weapon and placed-object upgrades in the supplied AS table.
const source = readFileSync(new URL('../decompiled_clean/scripts/__Packages/World/CUpgrades.as', import.meta.url),'utf8');
const thresholds = [...source.matchAll(/this[.]AddToMultipliers[(](\d+),/g)].map(m => Number(m[1]));
assert.equal(thresholds.length, 58);
assert.deepEqual(upgrades.map(([level]) => level), thresholds);
for (const [input, death, kills] of [
  [() => idle, 859, 0],
  [(i) => oldInput(i, true), 1143, 5],
  [(i) => oldInput(i), 1137, 4],
]) {
  const run = new Game(room);
  for (let i = 0; i < death; i++) run.step(input(i));
  assert.equal(run.result, 'GAME OVER');
  assert.equal(run.ticks, death);
  assert.equal(run.kills, kills);
}
const scattered = new Game(room, 12, 0);
for (let i = 0; i < 2337; i++)
  scattered.step({ ...forestInput(i), spread: true });
assert.equal(scattered.kills, 10);
assert.equal(scattered.score, 2400);
assert.equal(scattered.player.hp, 200);
console.log('Forest Box with spread: clear 2337, score 2400');
const game = new Game(room);
for (let i = 0; i < 2345; i++) game.step(forestInput(i));
assert.equal(game.result, '');
assert.equal(game.kills, 10);
assert.equal(game.waveKills, game.rules.total);
assert.equal(game.score, 2100);
for (let i = 0; i < 66; i++) game.step(idle);
assert.equal(game.wave, 2);
assert.equal(game.enemies.length, 0);
assert.equal(game.remaining, 15);
assert.equal(game.best, 3);
for (let i = 0; i < 25; i++) game.step(idle);
assert.equal(game.enemies.length, 1);
assert.equal(game.remaining, 14);
assert.equal(game.score, 2100);
assert.equal(game.ticks, 2436);
console.log(
  'Forest Box: defeat 859, previous routes 1143/1137, clear 2345, wave 2 spawn 2436',
);

assert.equal(game.waveTotal, 16);
function playTo(tick) {
  while (game.ticks < tick && !game.result) game.step(forestInput(game.ticks));
  assert.equal(game.ticks, tick);
}
playTo(2659);
assert.ok(!game.enemies.some((z) => z.kind === 'devil'));
playTo(2660);
const devil = game.enemies.find((z) => z.kind === 'devil');
assert.equal(devil.hp, 1000);
playTo(2702);
assert.equal(game.fireballs.length, 0);
playTo(2703);
assert.equal(game.fireballs.length, 1);
assert.equal(game.fireballs[0].x, devil.x + room.devilHands[devil.dir][0]);
playTo(2716);
assert.equal(game.fireballs.length, 2);
assert.equal(game.player.hp, 200);
playTo(2721);
assert.equal(game.player.hp, 150);
console.log('Devil: spawn 2660, fire 2703/2716, player hit by 2721');

// Isolate pickup timing from the combat route and unlock threshold.
const supply = new Game(room);
assert.equal(supply.pickups.length, 5);
supply.best = 5;
supply.player.x = 19.7;
supply.player.y = 16.66;
for (let i = 0; i < 25; i++) {
  supply.step({
    weapon: 2,
    fire: i === 0,
    x: i >= 8 ? -1 : 0,
    y: i < 8 ? -1 : 0,
  });
  assert.equal(supply.ammo, i === 24 ? 100 : 99);
}
assert.ok(supply.sounds.includes(551));
assert.equal(
  supply.pickups.filter((p) => p.available > supply.ticks).length,
  1,
);

// Compare projected positions with independent polygon markers in the SWF.
let largestError = 0,
  checked = 0;
for (const weapon of [1, 2, 3, 8, 10]) {
  for (const action of ['Stand', 'Walk']) {
    const clip =
      xsi.clips[{1:'Player_Handgun_',2:'Player_UZI_',3:'Player_Shotgun_',8:'Player_Rocket_',10:'Player_Railgun_'}[weapon] + action];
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
assert.equal(checked, 400);
assert.ok(largestError < 0.5);
console.log(
  'XSI flash positions:',
  checked,
  'max error in pixels:',
  largestError,
);

// Check reachability independently of the game's flattened collision keys.
for (const [id, count, death, barrels = 0, walls = 0] of [
  [1, 12, 626, 12],
  [2, 16, 419, 12],
  [3, 67, 910, 6, 12],
  [4, 4, 715, 20, 6],
  [5, 13, 590, 2, 6],
  [6, 34, 618, 6],
  [7, 44, 407, 12, 12],
  [8, 49, 810, 8, 12],
  [14, 86, 707, 10, 87],
  [16, 165, 985, 32, 24],
  [9, 20, 921, 24],
  [10, 30, 678, 6],
  [11, 11, 919, 6],
  [12, 48, 859],
  [13, 199, 1309],
  [15, 44, 678],
  [17, 85, 753],
  [18, 37, 2162],
]) {
  const map =
    id === 12
      ? room
      : JSON.parse(
          readFileSync(
            new URL(
              '../.local/web/remake-assets/room-' + id + '.json',
              import.meta.url,
            ),
            'utf8',
          ),
        );
  assert.equal(map.number, id);
  assert.equal(map.blocks.length, count);
  assert.equal(map.solids.length, count);
  const [width, height] = map.size;
  const occupied = new Set(map.barrels.map((pt) => pt.map(Math.floor).join(',')));
  assert.equal(occupied.size, barrels);
  assert.equal(map.walls.length, walls);
  assert.equal(new Set(map.walls.map(String)).size, walls);
  // Destructible walls can open. Check connectivity after removing them.
  const queue = [map.start.map(Math.floor)];
  const seen = new Set();
  for (const [x, y] of queue) {
    if (x < 0 || y < 0 || x >= width || y >= height || seen.has(x + ',' + y))
      continue;
    if (map.solids.some(([l, t, r, b]) => x >= l && x < r && y >= t && y < b))
      continue;
    if (occupied.has(x + ',' + y)) continue;
    seen.add(x + ',' + y);
    queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  for (const pt of [...map.starts, ...map.walls, ...map.spawn, ...map.devilSpawn, ...map.pickups])
    assert.ok(
      seen.has(pt.map(Math.floor).join(',')),
      'room ' + id + ' unreachable ' + pt,
    );
  const run = new Game({
    ...map,
    origins: room.origins,
    devilHands: room.devilHands,
  });
  assert.equal(run.walls.size, walls);
  if (id === 18) {
    assert.deepEqual(map.size, [87, 87]);
    assert.equal(map.spawn.length, 164);
    assert.equal(map.devilSpawn.length, 8);
    assert.equal(map.pickups.length, 4);
    assert.equal(seen.size, 6885);
    const west = new Game(run.room);
    for (let i = 0; i < 250; i++) west.step({ ...idle, x: -1 });
    assert.ok(west.player.x >= 4 && west.player.x < 4.6);
    assert.equal(west.player.y, 43.5);
  }
  for (let i = 0; i < death; i++) run.step(idle);
  assert.equal(run.result, 'GAME OVER');
  assert.equal(run.ticks, death);
  assert.equal(run.enemies.length, 10);
  console.log('Room', id, 'reachable cells', seen.size, 'defeat', death);
}

// Shared-screen co-op uses the same rooms but an independent second spawn.
let revivals = 0;
for (let id = 1; id <= 18; id++) {
  const map = id === 12 ? room : JSON.parse(readFileSync(
    new URL('../.local/web/remake-assets/room-' + id + '.json', import.meta.url), 'utf8',
  ));
  const game = new Game({ ...map, devilHands: room.devilHands, origins: room.origins },
    12, 0, { coop: true });
  const squad = new Game({ ...map, devilHands: room.devilHands, origins: room.origins },
    12, 0, { onlinePlayers: 4 });
  assert.equal(squad.team.length, 4);
  for (const {actor:a} of squad.team) {
    for (const {actor:b} of squad.team)
      if (a !== b) assert.ok(Math.hypot(a.x-b.x,a.y-b.y) >= 1);
  }
  for (let frame = 0; frame < 250; frame++) squad.step(idle, idle, idle, idle);
  const other = game.partner.actor;
  const dx = Math.abs(other.x - game.player.x), dy = Math.abs(other.y - game.player.y);
  assert.ok(dx <= 19 && dy <= 13 && dx * dx + dy * dy >= 4);
  while (!game.result && game.ticks < 4000) {
    const fallen = game.team.map(({ actor }) => !actor.hp);
    game.step(idle, idle);
    for (const [i, { actor }] of game.team.entries()) {
      if (fallen[i] && actor.hp) revivals++;
      assert.ok(Number.isFinite(actor.x + actor.y + actor.hp));
    }
  }
  assert.equal(game.kills, 0);
  if (game.result) assert.ok(game.team.every(({ actor }) => !actor.hp));
  if (id === 1) assert.equal(game.ticks, 633);
}
assert.ok(revivals > 0);
console.log('18 co-op rooms: valid spawns, revivals', revivals);
