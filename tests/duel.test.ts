import { expect, it } from 'vitest';
import { Game, type Room } from '../src/remake/core';

const room: Room = {
  size: [60, 60], start: [25.5, 25.5], spawn: [[0, 0]], solids: [],
  partners: [[27.5, 25.5], [30.5, 25.5]],
};
const idle = { x: 0, y: 0, fire: false };

it('runs a five-point duel through respawns and freezes the winning score', () => {
  const g = new Game(room, 12, 0, { duel: 5 });
  expect(g.partner.actor.x).toBe(30.5);
  for (let i = 0; i < 1200 && !g.result; i++) {
    g.step({ ...idle, weapon: 3, held: true, spread: false });
    if (g.partner.shield) expect(g.partner.actor.hp).toBe(200);
  }
  expect(g.result).toBe('P1 WINS');
  expect(g.duelScore).toBe('5 : 0');
  expect(g.multiplier).toBe(200);
  expect(g.enemies).toHaveLength(0);
  const end = g.ticks;
  for (let i = 0; i < 200; i++) g.step(idle);
  expect(g.ticks).toBe(end);
  expect(g.partner.actor.hp).toBe(0);
  expect(g.player.action).toBe('Stand');
});

it('awards P2 a point once per death and drops a timed pickup', () => {
  const g = new Game(room, 12, 0, { duel: 10 });
  g.team[0].deaths = 9;
  g.step(idle, { ...idle, x: -1, weapon: 3, fire: true });
  expect(g.result).toBe('P2 WINS');
  expect(g.duelScore).toBe('0 : 10');
  expect(g.pickups).toHaveLength(1);
  expect(g.pickups[0].expires).toBe(g.ticks + 10 * g.rate);
});

it('allows separate cameras and restores players outside the shared view', () => {
  const g = new Game(room, 12, 0, { duel: 20 });
  for (let i = 0; i < 140; i++) g.step({ ...idle, x: -1 }, { ...idle, x: 1 });
  expect(g.partner.actor.x - g.player.x).toBeGreaterThan(40);
  g.player.hp = 0;
  for (let i = 0; i < 180 && !g.player.hp; i++) g.step(idle);
  expect(g.team[0].shield).toBe(25);
});
