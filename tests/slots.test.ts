import { expect, it } from 'vitest';
import { Actor, Game, type Room } from '../src/remake/core';

const room: Room = {
  size: [50, 50], start: [20.5, 20.5], solids: [], spawn: [[0, 0]],
};
const idle = { x: 0, y: 0, fire: false };
const shoot = { ...idle, fire: true, weapon: 3 } as const;

it('cycles through unlocked and nonempty slots in either direction', () => {
  const g = new Game(room);
  expect(g.cycle(1)).toBe(1);
  g.best = 9;
  g.step({ ...idle, weapon: 3 });
  expect(g.weapon).toBe(1);
  expect(g.cycle(-1)).toBe(2);
  g.best = 10;
  expect(g.cycle(-1)).toBe(3);
  g.shells = 1;
  g.step(shoot);
  expect(g.shells).toBe(0);
  expect(g.cycle(-1)).toBe(2);
  g.step(idle);
  expect(g.weapon).toBe(1);
  expect(g.cycle(-1)).toBe(2);
});

it('resolves one volley before removing a target and awards a single kill', () => {
  const g = new Game(room, 12, 0, { difficulty: 1 });
  const front = new Actor(23.5, 20.5);
  const back = new Actor(25.5, 20.5);
  g.enemies.push(front, back);
  g.step(shoot);
  expect(g.shot?.ends).toHaveLength(3);
  expect(front.hp).toBe(0);
  expect(back.hp).toBe(100);
  expect(g.awards).toHaveLength(1);
  expect(g.sounds.filter((id) => id === 561)).toHaveLength(1);
  expect(g.shells).toBe(19);
  for (let i = 0; i < 13; i++) g.step({ ...idle, held: true });
  expect(g.shells).toBe(19);
});

it.each([
  [1, 20, 100, 3, 12],
  [2, 40, 200, 3, 12],
  [3, 80, 400, 5, 3],
])('uses initial upgrades for difficulty %i', (difficulty, shells, ammo, rays, delay) => {
  const g = new Game(room, 12, 0, { difficulty });
  expect(g.ammo).toBe(ammo);
  expect(g.shells).toBe(shells);
  g.step({ ...shoot, spread: false });
  expect(g.shot?.ends).toHaveLength(rays);
  expect(g.cooldown).toBe(delay);
  for (let i = 0; i < delay; i++) g.step({ ...idle, held: true });
  expect(g.shells).toBe(shells - (difficulty === 1 ? 1 : 2));
});

it('can replenish an empty third slot from a pickup', () => {
  const g = new Game({ ...room, pickups: [room.start] }, 12, 0, { difficulty: 2 });
  g.shells = 0;
  g.step(idle);
  expect(g.shells).toBe(40);
  expect(g.sounds).toContain(551);
});
