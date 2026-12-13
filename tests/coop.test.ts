import { expect, it } from 'vitest';
import { Actor, Game, type Room } from '../src/remake/core';

const room: Room = {
  size: [60, 60], start: [25.5, 25.5], spawn: [[0, 0]], solids: [],
  partners: [[26.5, 25.5], [27.5, 25.5], [28.5, 25.5]],
};
const idle = { x: 0, y: 0, fire: false };
const coop = () => new Game(room, 12, 0, { coop: true });

it('uses the closest legal spawn and keeps both live players in view', () => {
  const g = coop();
  const b = g.partner.actor;
  expect(b.x).toBe(27.5);
  for (let i = 0; i < 65; i++)
    g.step({ ...idle, x: -1, y: 1 }, { ...idle, x: 1, y: -1 });
  expect(b.x - g.player.x).toBeGreaterThan(18.6);
  expect(b.x - g.player.x).toBeLessThanOrEqual(19);
  expect(g.player.y - b.y).toBeGreaterThan(12.6);
  expect(g.player.y - b.y).toBeLessThanOrEqual(13);
});

it('keeps inventories and cooldowns independent and awards a shared kill once', () => {
  const g = new Game(room, 12, 0, { coop: true, difficulty: 1 });
  // Use parallel lanes so neither teammate intercepts the other shot.
  g.partner.actor.y = 27.5;
  const z = new Actor(30.5, 27.5);
  g.enemies.push(z);
  g.step({ ...idle, fire: true, weapon: 2 }, { ...idle, fire: true, weapon: 3 });
  expect(g.ammo).toBe(99);
  expect(g.partner.ammo).toBe(100);
  expect(g.shells).toBe(20);
  expect(g.partner.shells).toBe(19);
  expect(g.partner.cooldown).toBe(12);
  expect(g.cooldown).toBe(4);
  expect(g.shot?.x).toBe(25.5);
  expect(g.partner.shot?.x).toBe(27.5);
  expect(g.score).toBe(1100);
  expect(g.kills).toBe(1);
  expect(g.partner.actor.hp).toBe(200);
});

it('assigns a pickup to the teammate who collected it', () => {
  const g = new Game({ ...room, pickups: [[27.5, 25.5]] }, 12, 0, { coop: true });
  g.best = 5;
  g.ammo = 3;
  g.partner.ammo = 2;
  g.step(idle);
  expect(g.ammo).toBe(3);
  expect(g.partner.ammo).toBe(100);
});

it('attacks the nearer player, reroutes on death and restores the teammate', () => {
  const g = coop();
  const b = g.partner.actor;
  const z = new Actor(28.5, 25.5);
  g.enemies.push(z);
  b.hp = 10;
  for (let i = 0; i < 19; i++) g.step(idle);
  expect(b.hp).toBe(0);
  expect(g.result).toBe('');
  expect(g.kills).toBe(0);
  expect(g.player.hp).toBe(200);
  expect(g['distance'][25 * 60 + 27]).toBe(2);
  g.enemies.length = 0;
  for (let i = 0; i < 141; i++) g.step(idle);
  expect(b.hp).toBe(200);
  expect(g.partner.shield).toBeGreaterThan(100);
  expect(g.partner.weapon).toBe(1);
  g.player.hp = b.hp = 0;
  expect(g.result).toBe('GAME OVER');
  g.step(idle);
  expect(g.kills).toBe(0);
});
