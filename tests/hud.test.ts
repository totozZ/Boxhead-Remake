import { expect, it } from 'vitest';
import { Actor, Game, type Room } from '../src/remake/core';
import { ScoreEffects } from '../src/remake/render';

const room: Room = { size: [30, 30], start: [10.5, 10.5], spawn: [[0, 10]], solids: [] };
const idle = { x: 0, y: 0, fire: false };
const camera = { x: 96, y: 96 };

it('tracks simultaneous awards and clears the events on the next step', () => {
  const game = new Game({ ...room, barrels: [[14.5, 10.5]] });
  const hud = new ScoreEffects();
  for (const y of [9.5, 11.5]) game.enemies.push(new Actor(14.5, y));
  expect(game.comboRatio).toBe(0);
  game.step({ ...idle, fire: true, spread: false });
  expect(game.awards.map((event) => event.points)).toEqual([200, 300]);
  expect(game.score).toBe(500);
  expect(game.comboRatio).toBe(1);
  hud.step(game, camera);
  expect(hud.flights).toHaveLength(2);
  const f = hud.flights[0];
  expect(Math.hypot(f.x - 368, f.y - 208)).toBeCloseTo(5);
  expect(Math.hypot(f.dx, f.dy)).toBeCloseTo(5.25);
  game.step(idle);
  expect(game.awards).toHaveLength(0);
  expect(game.comboRatio).toBeLessThan(1);
  for (let i = 0; i < 180; i++) {
    game.step(idle);
    hud.step(game, camera);
  }
  expect(hud.flights).toHaveLength(0);
  expect(game.comboRatio).toBe(0);
});

it('queues each crossed upgrade once and expires messages on game updates', () => {
  const game = new Game(room);
  const hud = new ScoreEffects();
  game.best = 8;
  hud.step(game, camera);
  expect(hud.messages).toHaveLength(3);
  expect(hud.messages[0].y).toBeLessThan(hud.messages[1].y);
  for (let i = 0; i < 73; i++) hud.step(game, camera);
  expect(hud.messages).toHaveLength(3);
  hud.step(game, camera);
  expect(hud.messages).toHaveLength(0);
});
