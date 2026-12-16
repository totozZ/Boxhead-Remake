import { expect, it } from 'vitest';
import { Actor, Game, capacity, slots, type Room } from '../src/remake/core';
import { applyMilestones } from '../src/remake/progression';
import { applySnapshot, snapshot } from '../src/remake/snapshot';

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

const arena = { ...room, partners: [[26.5,20.5] as [number, number]] };
const duel = () => new Game(arena, 12, 0, { duel: 5 });
const press = { ...idle, fire: true };

it('locks each slot until its exact threshold and skips depleted stock in either direction', () => {
  const g = new Game(room);
  const levels = [1,5,10,15,20,30,40,50,55,70];
  for (const slot of slots.slice(1)) {
    g.best = levels[slot-1]-1;
    expect(g.available(slot)).toBe(false);
    g.best++;
    expect(g.available(slot)).toBe(true);
    expect(g.cycle(-1)).toBe(slot);
  }
  g.team[0].stock[10] = 0;
  expect(g.cycle(-1)).toBe(9);
  g.weapon = 9;
  expect(g.cycle(1)).toBe(1);
});

it('applies all capacity thresholds and initializes both inventories separately', () => {
  const g = duel();
  const doubles = [17,21,26,42,37,54,66,68,80];
  const quads = [39,41,36,52,53,64,85,76,110];
  expect(g.team[0].stock.slice(2)).toEqual([400,80,40,80,20,40,80,40,60]);
  expect(g.team[1].stock).not.toBe(g.team[0].stock);
  for (const slot of slots.slice(1)) {
    for (const level of [doubles[slot-2],quads[slot-2]])
      expect(capacity(slot,level)).toBe(2*capacity(slot,level-1));
  }
});

it.each([4,6] as const)('permits one exit from slot %i and prevents stacking and re-entry', slot => {
  const g = duel();
  const old = g.team[0].stock[slot];
  g.step({...press,weapon:slot});
  g.step(press);
  expect(g.team[0].stock[slot]).toBe(old-1);
  expect(g.barrels.size+g.walls.size).toBe(1);
  for (let i=0;i<14;i++) g.step({...idle,x:-1});
  expect(g.player.x).toBeLessThan(19);
  for (let i=0;i<20;i++) g.step({...idle,x:1});
  expect(g.player.x).toBeLessThan(20);
  g.step({...press,weapon:1,spread:false});
  if (slot === 4) {
    expect(g.barrels.size).toBe(0);
    expect(g.blasts).toHaveLength(1);
    for (let i=0;i<6;i++) g.step(idle);
    expect(g.blasts).toHaveLength(4);
  } else expect([...g.walls.values()][0].hp).toBe(948);
});

it('cancels a hold, launches only on release and cleans up children without recursion', () => {
  const g = duel();
  g.step({...press,weapon:5,held:true});
  g.step({...idle,cancel:true});
  expect(g.flights).toHaveLength(0);
  g.step({...press,held:true});
  for(let i=0;i<22;i++) g.step({...idle,held:true});
  expect(g.team[0].stock[5]).toBe(80);
  g.step(idle);
  expect(g.flights[0]).toMatchObject({dx:.75,life:59});
  expect(g.team[0].stock[5]).toBe(79);
  for(let i=0;i<59;i++) g.step(idle);
  expect(g.flights.map(f=>f.kind)).toEqual(Array(4).fill('cluster'));
  expect(g.blasts).toHaveLength(1);
  for(let i=0;i<35;i++) g.step(idle);
  expect(g.flights).toHaveLength(0);
  expect(g.blasts).toHaveLength(0);
});

it('waits for the duel cell to be vacant before starting the countdown on re-entry', () => {
  const g = duel();
  g.step({...press,weapon:7});
  expect(g.devices[0].armed).toBe(false);
  for(let i=0;i<6;i++) g.step({...idle,x:-1});
  expect(g.devices[0].armed).toBe(true);
  for(let i=0;i<3;i++) g.step({...idle,x:1});
  expect(g.sounds).toContain(550);
  for(let i=0;i<49;i++) g.step(idle);
  expect(g.devices).toHaveLength(1);
  g.step(idle);
  expect(g.devices).toHaveLength(0);
  expect(g.flights).toHaveLength(4);
});

it('retains the last remote action and only consumes devices belonging to that seat', () => {
  const g = duel();
  g.team[0].stock[9] = 1;
  g.step({...press,weapon:9},{...press,weapon:9});
  expect(g.available(9)).toBe(true);
  g.step(idle);
  g.step(press);
  expect(g.sounds).toContain(550);
  expect(g.blasts).toHaveLength(0);
  g.step(idle);
  g.step(idle);
  expect(g.devices.map(d=>d.owner)).toEqual([1]);
  expect(g.blasts).toHaveLength(1);
  expect(g.available(9)).toBe(false);
});

it('sweeps moving effects into walls and restores transient state across the wire', () => {
  const g = new Game({...arena,solids:[[24,19,25,22]]},12,0,{duel:5});
  g.step({...press,weapon:8},{...press,weapon:7});
  expect(g.flights[0].x).toBeCloseTo(21.05);
  const copy = duel();
  applySnapshot(copy,JSON.parse(JSON.stringify(snapshot(g))));
  expect(copy.flights).toEqual(g.flights);
  expect(copy.devices).toEqual(g.devices);
  expect(copy.team[0].stock[8]).toBe(79);
  expect(copy.team[1].stock[7]).toBe(39);
  for(let i=0;i<5;i++) g.step(idle);
  expect(g.blasts[0].x).toBeCloseTo(24);
  expect(g.flights).toHaveLength(0);
});

it('hits multiple actors before a wall and no actors behind it', () => {
  const g = new Game({...room,solids:[[33,20,34,21]]});
  g.best = 125;
  const targets = [23,32,35].map(x=>new Actor(x,20.5));
  g.enemies.push(...targets);
  g.step({...press,weapon:10});
  expect(targets.map(t=>t.hp)).toEqual([0,0,100]);
  expect(g.shot?.endX).toBe(33);
  expect(g.cooldown).toBe(2);
  g.step({...idle,held:true});
  g.step({...idle,held:true});
  expect(g.team[0].stock[10]).toBe(13);
});

it('refills each depleted slot without changing the other player or choosing a locked item', () => {
  const found = new Set<number>();
  for (let seed = 0; seed < 2700 && found.size < 9; seed += 70) {
    const g = new Game({...arena, pickups:[arena.start]},seed,0,{duel:5});
    g.team[0].stock.fill(0);
    const other = g.team[1].stock.slice();
    g.step(idle);
    expect(g.team[1].stock).toEqual(other);
    const slot = slots.find(slot => g.team[0].stock[slot] > 0)!;
    expect(g.team[0].stock[slot]).toBe(capacity(slot,200));
    found.add(slot);
  }
  expect([...found].sort((a,b)=>a-b)).toEqual(slots.slice(1));
});

it('drops a pending release when control is interrupted or the selected slot changes', () => {
  const g = duel();
  g.step({...press,weapon:5,held:true});
  g.player.wait = 2;
  for (let i = 0; i < 3; i++) g.step(idle);
  g.step({...press,weapon:5,held:true});
  g.step({...idle,weapon:6});
  g.step({...idle,weapon:5});
  expect(g.flights).toHaveLength(0);
  expect(g.team[0].stock[5]).toBe(80);
});

it('reapplies owned flags for a new class upgrade, never for revisiting a multiplier', () => {
  const g = new Game(arena,12,0,{coop:true});
  applyMilestones(g.team,1,22);
  const [a,b] = g.team;
  a.weapon = 2;
  b.weapon = 3;
  for (const state of g.team) {
    state.ammo = 7;
    state.shells = 6;
    state.cooldown = 2;
  }
  applyMilestones(g.team,22,23);
  expect([a.ammo,b.ammo,a.shells,b.shells]).toEqual([200,200,6,6]);
  expect([a.cooldown,b.cooldown]).toEqual([0,2]);
  a.ammo = 1;
  a.cooldown = 2;
  applyMilestones(g.team,23,23);
  expect([a.ammo,a.cooldown]).toEqual([1,2]);
  applyMilestones(g.team,23,31);
  a.stock[4] = 1;
  applyMilestones(g.team,31,32);
  expect(a.stock[4]).toBe(1);
});

it.each([4,6] as const)('withdraws obsolete routes after placing slot %i', slot => {
  const g = new Game(room,12,0,{difficulty:2});
  const direct = new Actor(19.5,20.5);
  const diagonal = new Actor(20.5,19.5);
  const unrelated = new Actor(24.5,20.5);
  direct.target = [20.5,20.5];
  diagonal.target = [21.5,20.5];
  unrelated.target = [23.5,20.5];
  g.enemies.push(direct,diagonal,unrelated);
  g.step({...press,weapon:slot});
  expect(g.barrels.size+g.walls.size).toBe(1);
  expect(direct.target).not.toEqual([20.5,20.5]);
  expect(diagonal.target).not.toEqual([21.5,20.5]);
  expect(unrelated.target).toEqual([23.5,20.5]);
});

it('cannot box in a nearby teammate whose collision area overlaps a placement', () => {
  const g = duel();
  g.team[1].actor.x = 21.1;
  g.step({...press,weapon:6});
  expect(g.walls.size).toBe(0);
  expect(g.team[0].stock[6]).toBe(20);
});

it.each([4,5,6])('maps mutation hotkeys, milestones and both cycle directions for mode %i', difficulty=>{
  const g=new Game(room,12,0,{difficulty});
  const order=[1,6,2,4,3,5,7,8,9,10] as const;
  expect(g.order).toEqual(order);
  expect(new Set(g.milestones.map(([n])=>n)).size).toBe(58);
  for(const [i,slot] of order.entries()){
    if (!i) continue;
    const level=[1,5,10,15,20,30,40,50,55,70][i];
    g.best=level-1;
    expect(g.available(slot)).toBe(false);
    g.best=level;
    expect(g.available(slot)).toBe(true);
    expect(g.cycle(-1)).toBe(slot);
    expect(g.milestones.find(([n])=>n===level)?.[1]).toContain('['+((i+1)%10)+']');
  }
  g.weapon=6;
  expect(g.cycle(1)).toBe(2);
  g.ammo=0;
  expect(g.cycle(1)).toBe(4);
  expect(new Game(arena,12,0,{difficulty,duel:5}).order).toEqual(slots);
});
