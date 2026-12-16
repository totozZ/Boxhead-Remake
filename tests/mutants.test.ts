import { expect, it } from 'vitest';
import { Actor, Game, type Room } from '../src/remake/core';
import { applySnapshot, snapshot } from '../src/remake/snapshot';
import { inviteCode } from '../src/remake/invite';

const map: Room = {
  size: [40,40], start: [20.5,20.5], solids: [], partners:[[25.5,20.5]],
  spawn: [[1,1],[38,38],[1,38],[38,1],[20,1],[1,20]],
};
const idle = { x:0, y:0, fire:false };
function run(game: Game, ticks: number) {
  for (let i=0;i<ticks;i++) game.step(idle);
}

it('keeps classic waves and duel intact and replaces four first-wave slots only in mutation', () => {
  expect(inviteCode('?online=014123456')).toBe('014123456');
  for (const difficulty of [0,1,2,3,4]) {
    const game = new Game(map,12,0,{difficulty});
    run(game,320);
    const mutants = game.enemies.filter(a=>a.kind !== 'zombie').map(a=>a.kind);
    expect(mutants).toEqual(difficulty===4 ? ['runner','shell','runner','shell'] : []);
    if (difficulty===4) {
      expect(game.waveTotal).toBe(10);
      expect(game.remaining).toBe(0);
    }
  }
  const duel = new Game(map,12,0,{difficulty:4,duel:5});
  run(duel,200);
  expect(duel.enemies).toHaveLength(0);
});

it('shows the warning for 15 ticks then rushes for 18 and syncs both poses', () => {
  const host = new Game(map);
  const guest = new Game(map);
  const z = new Actor(13.5,20.5,'runner');
  host.enemies.push(z);
  z.attackDelay = 0;
  run(host,15);
  expect(z.x).toBe(13.5);
  expect(z.action).toBe('Windup');
  for (const pose of ['Windup','Rush']) {
    applySnapshot(guest,JSON.parse(JSON.stringify(snapshot(host))));
    expect(guest.enemies[0].action).toBe(pose);
    expect(guest.enemies[0].frame).toBe(z.frame);
    run(host,1);
  }
  run(host,16);
  expect(z.action).toBe('Rush');
  expect(z.x).toBeGreaterThan(17);
  run(host,1);
  expect(z.action).toBe('Zombie_Walk');
});

it('interrupts the warning on a hit and returns to a valid zombie pose', () => {
  const g = new Game(map);
  const z = new Actor(25.5,20.5,'runner');
  g.enemies.push(z);
  z.attackDelay = 0;
  run(g,1);
  expect(z.action).toBe('Windup');
  g.step({...idle,fire:true,spread:false});
  expect(z.hp).toBeLessThan(100);
  expect(z.action).not.toBe('Windup');
  run(g,20);
  expect(z.action).toMatch(/^Zombie_/);
});

it('keeps the rush inside walls and breaks shell armor at 100 hp on both peers', () => {
  const g = new Game({...map,solids:[[16,0,17,40]]});
  const z = new Actor(13.5,20.5,'runner');
  g.enemies.push(z);
  run(g,55);
  expect(z.x).toBeLessThan(16);
  const host = new Game(map);
  const guest = new Game(map);
  const shell = new Actor(12.5,20.5,'shell');
  host.enemies.push(shell);
  for (const hp of [250,101,100]) {
    shell.hp = hp;
    const x = shell.x;
    run(host,1);
    applySnapshot(guest,JSON.parse(JSON.stringify(snapshot(host))));
    expect(guest.enemies[0].armored).toBe(hp>100);
    expect(shell.x-x).toBeCloseTo(host.rules.speed*(hp>100 ? .8 : 1.9));
  }
});
