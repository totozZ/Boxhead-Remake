import { expect, it } from 'vitest';
import { Actor, Game, type Room } from '../src/remake/core';

const room: Room = {
  size: [40, 40], start: [20.5, 20.5], solids: [],
  spawn: [[0, 0]], devilSpawn: [[39, 39]],
};
const idle = { x: 0, y: 0, fire: false };

it.each([
  [0, 1, 1, 10, 0],
  [1, 10, 10, 55, 3],
  [2, 20, 30, 105, 5],
  [3, 35, 50, 180, 9],
])('initializes difficulty %i and its first spawn', (difficulty, wave, multiplier, zombies, devils) => {
  const g = new Game(room, 12, 0, { difficulty });
  expect(g.wave).toBe(wave);
  expect(g.best).toBe(multiplier);
  expect(g.multiplier).toBe(multiplier);
  expect(g.waveTotal).toBe(zombies + devils);
  expect(g.remaining).toBe(zombies);
  for (let i = 0; i < g.rules.spawnDelay; i++) g.step(idle);
  expect(g.enemies).toHaveLength(0);
  g.step(idle);
  expect(g.remaining).toBe(zombies - 1);
});

it('omits devils in every wave when disabled, including higher starts', () => {
  const g = new Game(room, 12, 0, { difficulty: 1, devils: false });
  expect(g.waveTotal).toBe(55);
  g.remaining = 0;
  g.step(idle);
  expect(g.wave).toBe(11);
  expect(g.waveTotal).toBe(60);
  for (let i = 0; i < 270; i++) g.step(idle);
  expect(g.enemies.every((z) => z.kind === 'zombie')).toBe(true);
});

it('spawns a devil on the configured higher wave', () => {
  const g = new Game(room, 12, 0, { difficulty: 1 });
  for (let i = 0; i < 241; i++) g.step(idle);
  expect(g.enemies.some((z) => z.kind === 'devil')).toBe(true);
});

for (const speed of [0.5, 1, 2] as const) {
  it('scales real-time healing and keeps per-step movement at speed ' + speed, () => {
    const g = new Game(room, 12, 0, { speed });
    expect(g.rate).toBe(25 * speed);
    g.player.hp = 100;
    for (let i = 0; i < g.rate * 2; i++) g.step({ ...idle, x: 1 });
    expect(g.player.hp).toBeCloseTo(100 + 400 / 30);
    expect(g.player.x).toBeCloseTo(20.5 + 0.16 * g.rate * 2);
  });
}

it('uses a valid standing clip when a newly spawned zombie cannot move', () => {
  const g = new Game({
    ...room,
    spawn: [[0, 0]],
    solids: [[1, 0, 2, 2], [0, 1, 1, 2]],
  }, 12, 0, { difficulty: 3 });
  g.step(idle);
  g.step(idle);
  expect(g.enemies[0].action).toBe('Zombie_Stand');
});

it('filters player shots and blasts but keeps hostile attacks and duel damage', () => {
  for (const damage of [true, false]) {
    const g = new Game({ ...room, partners: [[23.5, 20.5]] }, 12, 0, { coop: true, damage });
    const z = new Actor(26.5, 20.5);
    g.enemies.push(z);
    g.step({ ...idle, fire: true, spread: false });
    expect(g.partner.actor.hp < 200).toBe(damage);
    expect(z.hp).toBe(100);
    const b = new Game({ ...room, barrels: [[22.5, 20.5]] }, 12, 0, { damage });
    b.step({ ...idle, fire: true, spread: false });
    expect(b.player.hp < 200).toBe(damage);
    g['hurt'](g.player, 22, 20, 50, 'fireball');
    g['hurt'](g.player, 22, 20, 50, 'melee');
    expect(g.player.hp).toBe(100);
  }
  expect(new Game({ ...room, partners: [[23.5, 20.5]] }, 12, 0, { duel: 5, damage: false }).damage).toBe(true);
});

it('disables actor contact without disabling wall contact', () => {
  const g = new Game({ ...room, partners: [[23.5, 20.5]], solids: [[25, 20, 26, 21]] },
    12, 0, { coop: true, collisions: false });
  for (let i = 0; i < 40; i++) g.step({ ...idle, x: 1 });
  expect(g.player.x).toBeGreaterThan(24);
  expect(g.player.x).toBeLessThan(25);
});
