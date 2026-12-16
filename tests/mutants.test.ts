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

it('adds support from wave two and preserves the advanced wave budget', () => {
  const g = new Game(map,12,0,{difficulty:4});
  g.remaining = 0;
  run(g,1);
  expect(g.wave).toBe(2);
  run(g,145);
  expect(g.enemies[4].kind).toBe('herald');
  expect(inviteCode('?online=015123456')).toBe('015123456');
  const advanced = new Game(map,12,0,{difficulty:5});
  expect(advanced.wave).toBe(10);
  expect(advanced.best).toBe(10);
  expect(advanced.waveTotal).toBe(55);
  run(advanced,100);
  expect(advanced.enemies[4].kind).toBe('herald');
});

it('applies a non-stacking four-cell rally only to walkers and ends it on death', () => {
  const g = new Game(map,12,0,{difficulty:5});
  const a = new Actor(9.5,16.5,'herald');
  const b = new Actor(9.5,23.5,'herald');
  const z = new Actor(9.5,20.5);
  const far = new Actor(14.5,20.5);
  const shell = new Actor(11.5,16.5,'shell');
  g.enemies.push(z,a,b,far,shell);
  run(g,1);
  expect(z.x-9.5).toBeCloseTo(g.rules.speed*1.6);
  expect(far.x-14.5).toBeCloseTo(g.rules.speed);
  expect(Math.hypot(shell.x-11.5,shell.y-16.5)).toBeCloseTo(g.rules.speed*.8);
  expect(z.action).toBe('Rally');
  const viewer = new Game(map);
  applySnapshot(viewer,JSON.parse(JSON.stringify(snapshot(g))));
  expect(viewer.enemies[0].action).toBe('Rally');
  expect(viewer.enemies[1].kind).toBe('herald');
  a.hp = b.hp = 0;
  const x = z.x;
  run(g,1);
  expect(z.x-x).toBeCloseTo(g.rules.speed);
  expect(z.action).toBe('Zombie_Walk');
});

it('introduces a single siege in wave five and preserves the budget',()=>{
  const g=new Game(map,12,0,{difficulty:4});
  for(let wave=1;wave<5;wave++){
    g.remaining=0;
    run(g,1);
  }
  run(g,100);
  expect(g.waveTotal).toBe(30);
  expect(g.enemies[3].kind).toBe('siege');
  expect(g.enemies[3].hp).toBe(700);
});

it('locks leap, permits exactly 75% travel and hits once just inside',()=>{
  for(const speed of [.75,.749,0]){
    const g=new Game(map);
    const z=new Actor(12,20,'siege');
    g.enemies.push(z);
    run(g,38);
    expect(g.siege?.points).toEqual([[20.5,20.5]]);
    for(let i=0;i<39;i++) g.step({...idle,x:speed});
    expect(z.action).toBe('Air');
    expect(g.player.hp).toBe(200);
    const client=new Game(map);
    applySnapshot(client,JSON.parse(JSON.stringify(snapshot(g))));
    expect(client.siege).toEqual(g.siege);
    g.step({...idle,x:speed});
    expect(z.x).toBe(20.5);
    expect(g.player.hp).toBe(speed===.75?200:125);
    run(g,10);
    expect(g.player.hp).toBeGreaterThanOrEqual(125);
  }
});

it('targets the denser group and skips sealed centres',async()=>{
  const {leapPoint}=await import('../src/remake/siege');
  const team=[new Actor(1,1),new Actor(21,21),new Actor(25,21)];
  expect(leapPoint(team,()=>true)).toEqual([23,21]);
  expect(leapPoint(team,()=>false)).toBeUndefined();
  expect(leapPoint(team.slice(1),(x,y)=>x>20 && Math.abs(y-21)<.5)).toBeDefined();
});

it('cancels warning on lethal damage and clears the corpse',()=>{
  const g=new Game(map);
  const z=new Actor(26,20.5,'siege');
  z.hp=1;
  z.attackDelay=0;
  g.enemies.push(z);
  run(g,1);
  expect(g.siege).toBeTruthy();
  g.step({...idle,fire:true,spread:false});
  expect(g.siege).toBeNull();
  expect(z.action).toBe('Dying');
  run(g,70);
  expect(g.enemies).not.toContain(z);
});
