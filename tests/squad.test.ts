import { expect, it } from 'vitest';
import { Game, type Room } from '../src/remake/core';
import { applySnapshot, snapshot } from '../src/remake/snapshot';

const map: Room = { start: [20.5,20.5], size: [80,60], solids: [], spawn: [[0,10]] };
const idle = { x:0, y:0, fire:false };

it('separates all four inputs and carries four inventories through a JSON checkpoint', () => {
  const g = new Game(map,12,0,{onlinePlayers:4, difficulty:3});
  g.step(idle, {...idle,weapon:2}, {...idle,weapon:3}, {...idle,weapon:4});
  const view = new Game(map);
  applySnapshot(view, JSON.parse(JSON.stringify(snapshot(g))));
  expect(view.team.map(s => s.weapon)).toEqual([1,2,3,4]);
  const fourth = g.team[3].actor;
  fourth.x = 55;
  g.step(idle, idle, idle, {...idle,x:1});
  expect(fourth.x).toBeGreaterThan(55);
  expect(g.player.x).toBe(20.5);
});

it('revives three players by the sole survivor P4 and freezes a full wipe', () => {
  const g = new Game(map,12,0,{onlinePlayers:4});
  g.team[3].actor.x = 60;
  for (const s of g.team.slice(0,3)) {
    s.actor.hp = 0;
    s.actor.action = 'Dead';
    s.respawn = 1;
  }
  g.step(idle);
  expect(g.team.every(s => s.actor.hp === 200 && s.actor.x > 50)).toBe(true);
  expect(new Set(g.team.map(s => [s.actor.x,s.actor.y].join(','))).size).toBe(4);
  for (const s of g.team) s.actor.hp = 0;
  g.step(idle);
  expect(g.result).toBe('GAME OVER');
  expect(g.ticks).toBe(1);
});

it('keeps a retired seat out of revival and the final survival count', () => {
  const g = new Game(map,12,0,{onlinePlayers:4});
  g.retireGuest(1);
  g.retireGuest(0);
  for (let i = 0; i < 180; i++) g.step(idle, {...idle,x:1}, idle, idle);
  expect(g.team[1].actor.hp).toBe(0);
  expect(g.team[1].respawn).toBe(0);
  expect(g.team[0].actor.hp).toBeGreaterThan(0);
  expect(g.team[3].actor.hp).toBeGreaterThan(0);
  const view = new Game(map);
  applySnapshot(view, JSON.parse(JSON.stringify(snapshot(g))));
  expect(view.team[1].departed).toBe(true);
  for (const i of [0,2,3]) g.team[i].actor.hp = 0;
  expect(g.result).toBe('GAME OVER');
});
