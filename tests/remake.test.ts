import { describe, expect, it } from 'vitest';
import { Actor, Game, Room, waveRules, devilRules } from '../src/remake/core';

const room: Room = {
  size: [30, 30],
  start: [10.5, 10.5],
  spawn: [[0, 10]],
  solids: [],
};
const idle = { x: 0, y: 0, fire: false };
function advance(g: Game, n: number) {
  for (let i = 0; i < n; i++) g.step(idle);
}
describe('enemy sounds', () => {
  for (const weapon of [1, 2] as const) {
    it(
      'plays one death voice and no nonlethal cries for slot ' + weapon,
      () => {
        const g = new Game(room);
        g.best = 5;
        const z = new Actor(12.5, 10.5);
        g.enemies.push(z);
        const shots = weapon === 1 ? 4 : 3;
        for (let i = 0; i < shots; i++) {
          g.step({ ...idle, weapon, fire: true });
          expect(g.sounds[0]).toBe(weapon === 1 ? 558 : 562);
          if (i < shots - 1) {
            expect(z.hp).toBeGreaterThan(0);
            expect(g.sounds).toHaveLength(1);
            advance(g, g.cooldown - 1);
          }
        }
        expect(z.hp).toBe(0);
        expect(g.sounds).toHaveLength(2);
        expect([542, 543, 544, 545]).toContain(g.sounds[1]);
        const later: number[] = [];
        for (let i = 0; i < 20; i++) {
          g.step(idle);
          later.push(...g.sounds);
        }
        expect(later).toEqual([539]);
      },
    );
  }
});

describe('single room', () => {
  it('does not connect diagonal regions through a sealed corner', () => {
    const g = new Game({
      ...room,
      solids: [
        [0, 10, 10, 11],
        [10, 0, 11, 10],
      ],
    });
    const z = new Actor(8.5, 8.5);
    g.enemies.push(z);
    advance(g, 10);
    expect(z.target).toBeUndefined();
    expect([z.x, z.y]).toEqual([8.5, 8.5]);
  });
  it('rebuilds routes when the player crosses a cell boundary', () => {
    const g = new Game({ ...room, start: [10.95, 10.5] });
    const z = new Actor(10.5, 6.5);
    g.enemies.push(z);
    g.step(idle);
    expect(z.target).toEqual([10.5, 7.5]);
    z.target = undefined;
    g.step({ ...idle, x: 1 });
    expect(z.target).toEqual([11.5, 7.5]);
  });
  it('does not wrap overhanging walls into the next row', () => {
    const g = new Game({
      ...room,
      start: [1.5, 10.5],
      solids: [[30, 9, 33, 10]],
    });
    g.step({ ...idle, x: 1 });
    expect(g.player.x).toBeCloseTo(1.66);
  });
  it('moves four cells per axis per second and retains direction', () => {
    const g = new Game(room);
    for (let i = 0; i < 25; i++) g.step({ x: 1, y: -1, fire: false });
    g.step(idle);
    expect(g.player.x).toBeCloseTo(14.5);
    expect(g.player.y).toBeCloseTo(6.5);
    expect(g.player.dir).toBe(7);
    expect(g.enemies).toHaveLength(1);
  });
  it('stops movement and shots at the same wall', () => {
    const g = new Game({ ...room, solids: [[12, 9, 13, 12]] });
    const z = new Actor(14.5, 10.5);
    g.enemies.push(z);
    g.step({ ...idle, fire: true });
    expect(g.shot?.endX).toBeCloseTo(12, 1);
    expect(g.sounds).toEqual([558, 553]);
    expect(z.hp).toBe(100);
    for (let i = 0; i < 16; i++) g.step({ ...idle, x: 1 });
    expect(g.player.x).toBeLessThan(12 - 0.45 * 0.85);
    expect(g.player.x).toBeGreaterThan(11.4);
  });
  it('selects the first target, honors cooldown and requires a new press', () => {
    const g = new Game(room);
    const near = new Actor(13, 10.5),
      far = new Actor(16, 10.5);
    g.enemies.push(far, near);
    g.step({ ...idle, fire: true });
    expect(near.hp).toBe(74);
    for (let i = 0; i < 7; i++) g.step({ ...idle, fire: true });
    expect(near.hp).toBe(74);
    g.step({ ...idle, held: true });
    expect(near.hp).toBe(74);
    for (let i = 0; i < 3; i++) {
      g.step({ ...idle, fire: true });
      advance(g, 7);
    }
    expect(g.score).toBe(200);
    expect(far.hp).toBe(100);
    expect(near.action).toBe('Dying');
    advance(g, 80);
    expect(near.action).toBe('Dead');
    expect(g.multiplier).toBe(1);
  });
  it('keeps upgrades after the multiplier falls', () => {
    const g = new Game(room);
    g.step({ ...idle, weapon: 2 });
    expect(g.weapon).toBe(1);
    for (let i = 0; i < 4; i++) {
      const z = new Actor(13, 10.5);
      z.hp = 26;
      g.enemies.push(z);
      g.step({ ...idle, fire: i < 2, held: true });
      advance(g, 7);
    }
    expect(g.best).toBe(5);
    advance(g, 90);
    expect(g.multiplier).toBeLessThan(5);
    g.step({ ...idle, weapon: 2, held: true });
    expect(g.ammo).toBe(99);
    expect(g.sounds).toContain(562);
    expect(g.cooldown).toBe(4);
  });
  it('waits for attack animation, then deals damage and regenerates', () => {
    const g = new Game(room);
    g.enemies.push(new Actor(11.5, 10.5));
    advance(g, 17);
    expect(g.player.hp).toBe(200);
    g.step(idle);
    expect(g.player.hp).toBe(150);
    g.step(idle);
    expect(g.player.hp).toBe(150);
    advance(g, 12);
    expect(g.player.hp).toBeCloseTo(150 + 200 / 750);
  });
});

describe('wave progression', () => {
  it('caps simultaneous spawns, speed and difficulty independently', () => {
    expect(waveRules(1)).toMatchObject({ total: 10, spawnDelay: 25 });
    expect(waveRules(2).speed).toBeCloseTo(0.024);
    expect(waveRules(12)).toMatchObject({ total: 65, limit: 60 });
    expect(waveRules(100)).toEqual({
      total: 505,
      limit: 60,
      spawnDelay: 1,
      speed: 0.1,
    });
    expect(waveRules(101)).toEqual(waveRules(100));
  });
  it('retries a blocked spawn on the next tick', () => {
    const g = new Game(room);
    advance(g, 26);
    g.enemies[0].wait = 30;
    advance(g, 26);
    expect(g.remaining).toBe(9);
    g.enemies[0].x = 2.5;
    advance(g, 1);
    expect(g.remaining).toBe(8);
  });
  it('finishes the death animation, fades and releases corpses before advancing', () => {
    const g = new Game(room);
    g.remaining = 0;
    g.waveKills = 9;
    const z = new Actor(12, 10.5);
    z.hp = 26;
    g.enemies.push(z);
    g.step({ ...idle, fire: true });
    advance(g, 14);
    expect(z.corpseTicks).toBe(50);
    advance(g, 51);
    expect(g.wave).toBe(1);
    advance(g, 1);
    expect(g.wave).toBe(2);
    expect(g.enemies).toHaveLength(0);
    expect(g.waveKills).toBe(0);
    expect(g.score).toBe(200);
  });
});

it('retains the firing pose while the player turns on the following tick', () => {
  const g = new Game(room);
  g.step({ ...idle, fire: true, y: -1 });
  const shot = g.shot!;
  expect(shot).toMatchObject({ action: 'Walk', dir: 6, weapon: 1 });
  g.step({ ...idle, x: -1 });
  expect(g.player.dir).toBe(4);
  expect(g.shot?.dir).toBe(6);
  expect(g.shot?.frame).not.toBe(g.player.frame);
  g.step(idle);
  expect(g.shot).toBeUndefined();
});

describe('map and actor contacts', () => {
  it('slides along a wall and resolves a living actor overlap', () => {
    const g = new Game({ ...room, solids: [[11, 8, 12, 13]] });
    g.step({ ...idle, x: 1, y: 1 });
    expect(g.player.x).toBe(10.5);
    expect(g.player.y).toBeCloseTo(10.66);
    const z = new Actor(10.5, 11.5);
    z.wait = 3;
    g.enemies.push(z);
    g.step(idle);
    expect(g.player.y).toBeCloseTo(10.6);
  });
  it('blocks diagonal shots through a shared corner', () => {
    const g = new Game({
      ...room,
      solids: [
        [11, 10, 12, 11],
        [10, 11, 11, 12],
      ],
    });
    const z = new Actor(12.5, 12.5);
    g.enemies.push(z);
    g.step({ x: 1, y: 1, fire: true, spread: false });
    expect(z.hp).toBe(100);
    expect(g.shot?.endX).toBeCloseTo(11);
    expect(g.shot?.endY).toBeCloseTo(11);
  });
  it('uses the animation offset and stops at the nearest target regardless of order', () => {
    const g = new Game({ ...room, origins: { '1/Stand': [[[0.8, 0.3]]] } });
    const near = new Actor(13, 11.1),
      far = new Actor(14, 10.8);
    g.enemies.push(far, near);
    g.step({ ...idle, fire: true, spread: false });
    expect(g.shot?.originX).toBeCloseTo(11.3);
    expect(near.hp).toBe(74);
    expect(far.hp).toBe(100);
    expect(g.shot?.endX).toBeCloseTo(13 - Math.sqrt(0.45 ** 2 - 0.3 ** 2));
  });
  it('stops at the wall even if the pose extends inside it', () => {
    const g = new Game({
      ...room,
      origins: { '1/Stand': [[[0.8, 0]]] },
      solids: [[11, 10, 12, 11]],
    });
    g.step({ ...idle, fire: true });
    expect(g.shot?.endX).toBe(11);
    expect(g.sounds).toContain(553);
  });
});

describe('supply pickups', () => {
  const supply: Room = { ...room, spawn: [], pickups: [[10.5, 10.5]] };
  it('consumes a fixed pickup without a reward when the pistol is the only weapon', () => {
    const g = new Game(supply);
    g.player.hp = 60;
    g.step(idle);
    expect(g.sounds).toEqual([551]);
    expect(g.player.hp).toBeCloseTo(60 + 200 / 750);
    expect(g.pickupOpacity(g.pickups[0])).toBe(0);
    advance(g, 751);
    expect(g.sounds).toHaveLength(0);
    g.step(idle);
    expect(g.sounds).toEqual([551]);
  });
  it('can restore life instead of ammunition when another weapon is unlocked', () => {
    const g = new Game(supply, 1000);
    g.best = 5;
    g.player.hp = 40;
    g.ammo = 50;
    g.step(idle);
    expect(g.player.hp).toBe(200);
    expect(g.ammo).toBe(50);
  });
  function streak(interval: number) {
    const g = new Game({ ...room, spawn: [] });
    for (let i = 0; i < 5; i++) {
      if (i) advance(g, interval - 1);
      const z = new Actor(13.2, 10.5);
      z.hp = 26;
      g.enemies.push(z);
      g.step({ ...idle, fire: true });
    }
    return g;
  }
  it('requires five rapid kills and removes a collected drop permanently', () => {
    expect(streak(18).pickups).toHaveLength(0);
    const g = streak(8);
    expect(g.pickups).toHaveLength(1);
    expect(g.pickups[0]).toMatchObject({ x: 13.5, y: 10.5 });
    g.player.x = 13.1;
    g.ammo = 0;
    g.step(idle);
    expect(g.ammo).toBe(100);
    expect(g.pickups).toHaveLength(0);
    advance(g, 753);
    expect(g.pickups).toHaveLength(0);
  });
  it('fades a temporary drop during the last second and expires it', () => {
    const g = streak(8);
    advance(g, 239);
    expect(g.pickupOpacity(g.pickups[0])).toBeCloseTo(12 / 25);
    advance(g, 13);
    expect(g.pickups).toHaveLength(0);
  });
});

describe('eight-way movement', () => {
  it.each([
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ])('compares classic and equal-speed distances for (%i, %i)', (x, y) => {
    for (const equalSpeed of [false, true]) {
      const g = new Game(room);
      for (let i = 0; i < 25; i++) g.step({ ...idle, x, y, equalSpeed });
      const dx = g.player.x - room.start[0],
        dy = g.player.y - room.start[1];
      expect(Math.hypot(dx, dy)).toBeCloseTo(
        equalSpeed ? 4 : 4 * Math.hypot(x, y),
        10,
      );
      const dir = (Math.round((Math.atan2(y, x) * 4) / Math.PI) + 8) % 8;
      g.step({ ...idle, equalSpeed, fire: true });
      expect(g.shot?.dir).toBe(dir);
      expect(g.player.action).toBe('Stand');
    }
  });
  it('can switch modes and release one key without residual movement', () => {
    const g = new Game(room);
    g.step({ ...idle, x: -1, y: -1 });
    g.step({ ...idle, x: -1, y: -1, equalSpeed: true });
    const x = 10.5 - 0.16 - 0.16 * Math.SQRT1_2;
    expect(g.player.x).toBeCloseTo(x);
    expect(g.player.y).toBeCloseTo(x);
    expect(g.player.dir).toBe(5);
    g.step({ ...idle, x: -1, equalSpeed: true });
    expect(g.player.x).toBeCloseTo(x - 0.16);
    expect(g.player.y).toBeCloseTo(x);
    expect(g.player.dir).toBe(4);
  });
});

describe('hit feedback', () => {
  it('plays both reaction clips with deterministic per-tick decals', () => {
    const reactions = new Set<string>();
    const variants = new Set<number>();
    for (const seed of [12, 1000, 2000, 3000, 4000]) {
      const g = new Game(room, seed);
      const z = new Actor(12.5, 10.5);
      g.enemies.push(z);
      g.step({ ...idle, fire: true });
      reactions.add(z.action);
      for (const mark of g.splats) {
        variants.add(mark.variant);
        expect(
          Math.min(Math.abs(mark.x - z.x), Math.abs(mark.x - 12.5)),
        ).toBeLessThanOrEqual(0.25);
        expect(Math.abs(mark.y - z.y)).toBeLessThanOrEqual(0.25);
        expect(mark.rotation).toBeLessThan(3);
      }
      advance(g, 10);
      expect(g.splats).toHaveLength(0);
      expect(z.action).not.toMatch(/^Hit/);
    }
    expect(reactions).toEqual(new Set(['HitFront', 'HitRear']));
    expect(variants.size).toBeGreaterThan(1);
  });
  it('locks input during knockback and restores control after three recovery ticks', () => {
    const g = new Game(room);
    g.enemies.push(new Actor(11.5, 10.5));
    advance(g, 18);
    expect(g.playerHit?.ticks).toBe(9);
    const input = { x: -1, y: -1, equalSpeed: true, fire: true };
    g.step(input);
    expect(g.player.x).toBeCloseTo(10.2);
    expect(g.player.y).toBe(10.5);
    g.step(input);
    expect(g.player.x).toBeCloseTo(10.2 - 0.3 * 0.65);
    for (let i = 0; i < 10; i++) g.step(input);
    expect(g.playerHit).toBeUndefined();
    expect(g.shot).toBeUndefined();
    expect(g.player.dir).toBe(0);
    g.step(input);
    expect(g.shot?.dir).toBe(5);
  });
  it('recovers without tunnelling through a wall', () => {
    const g = new Game({ ...room, solids: [[9, 9, 10, 12]] });
    g.enemies.push(new Actor(11.5, 10.5));
    advance(g, 30);
    expect(g.player.x).toBe(10.5);
    expect(g.playerHit).toBeUndefined();
    g.step({ ...idle, y: 1 });
    expect(g.player.y).toBeCloseTo(10.66);
  });
  it('refreshes an interrupted enemy reaction without double scoring', () => {
    const g = new Game(room);
    const z = new Actor(12, 10.5);
    g.enemies.push(z);
    for (let i = 0; i < 4; i++) {
      g.step({ ...idle, fire: true });
      expect(z.impact?.ticks).toBe(9);
      advance(g, 7);
    }
    expect(g.kills).toBe(1);
    expect(g.score).toBe(200);
    expect(z.x).toBeGreaterThan(14);
  });
});

describe('devil', () => {
  it('uses a separate spawn schedule and live cap', () => {
    expect(devilRules(1).limit).toBe(0);
    expect(devilRules(2)).toEqual({ total: 1, limit: 1, spawnDelay: 249 });
    expect(devilRules(5).total).toBe(1);
    expect(devilRules(6).total).toBe(2);
    expect(devilRules(101)).toEqual({ total: 25, limit: 5, spawnDelay: 151 });
  });
  function encounter(solids: Room['solids'] = []) {
    const g = new Game({ ...room, solids });
    const boss = new Actor(6.5, 10.5, 'devil');
    g.enemies.push(boss);
    return { g, boss };
  }
  it('locks aim during windup and accelerates the released shot', () => {
    const { g, boss } = encounter();
    advance(g, 6);
    expect(boss.action).toBe('Devil_Attack');
    for (let i = 0; i < 10; i++) g.step({ ...idle, y: 1 });
    expect(g.fireballs).toHaveLength(1);
    const ball = g.fireballs[0];
    expect(ball.dy).toBe(0);
    g.step(idle);
    expect(ball.dx).toBeCloseTo(0.153);
    advance(g, 19);
    expect(g.player.hp).toBe(200);
  });
  it('blocks sight through walls and through other devils', () => {
    for (const solid of [true, false]) {
      const { g, boss } = encounter(solid ? [[8, 8, 9, 13]] : []);
      if (!solid) {
        const other = new Actor(8.5, 10.5, 'devil');
        other.wait = 50;
        g.enemies.push(other);
      }
      advance(g, 18);
      expect(boss.action).not.toBe('Devil_Attack');
      expect(g.fireballs).toHaveLength(0);
    }
  });
  it('can hit a zombie between the devil and the player', () => {
    const { g } = encounter();
    const z = new Actor(8.5, 10.5);
    z.wait = 50;
    g.enemies.push(z);
    advance(g, 22);
    expect(z.hp).toBe(50);
    expect(g.player.hp).toBe(200);
    expect(g.fireballs).toHaveLength(0);
  });
  it('interrupts windup and drops one timed reward on death', () => {
    const { g, boss } = encounter();
    advance(g, 6);
    g.player.dir = 4;
    g.step({ ...idle, fire: true });
    expect(boss.hp).toBe(974);
    expect(boss.impact).toBeDefined();
    advance(g, 9);
    expect(g.fireballs).toHaveLength(0);
    boss.hp = 26;
    g.step({ ...idle, fire: true });
    expect(g.score).toBe(2000);
    expect(g.pickups).toHaveLength(1);
    expect(g.pickups[0].expires).toBe(g.ticks + 251);
  });
  it('waits for pending devils when zombies are cleared early', () => {
    const g = new Game({ ...room, devilSpawn: [[0, 10]] });
    g.remaining = 0;
    g.step(idle);
    expect(g.waveTotal).toBe(16);
    g.remaining = 0;
    g.waveKills = 15;
    advance(g, 24);
    expect(g.enemies).toHaveLength(0);
    g.step(idle);
    expect(g.enemies[0].kind).toBe('devil');
    expect(g.wave).toBe(2);
  });
});

describe('shot spread', () => {
  for (const weapon of [1, 2] as const) {
    function shoot(spread: boolean, offset: number) {
      const g = new Game(room, 12, 1970);
      g.best = 5;
      const z = new Actor(17.5, 10.5 + offset);
      g.enemies.push(z);
      g.step({ ...idle, weapon, fire: true, spread });
      return { g, z };
    }
    it('changes both hits and misses for slot ' + weapon, () => {
      expect(shoot(false, -0.4).z.hp).toBeLessThan(100);
      expect(shoot(true, -0.4).z.hp).toBe(100);
      expect(shoot(false, 0.55).z.hp).toBe(100);
      const { g, z } = shoot(true, 0.55);
      expect(z.hp).toBeLessThan(100);
      const shot = g.shot!;
      expect(Math.hypot(shot.endX - 17.5, shot.endY - 11.05)).toBeCloseTo(0.45);
      expect(shot.endY).toBeGreaterThan(shot.originY);
    });
    it(
      'clips the angled tracer against the first wall for slot ' + weapon,
      () => {
        const g = new Game(
          { ...room, start: [10.5, 10.9], solids: [[11, 11, 15, 12]] },
          12,
          1970,
        );
        g.best = 5;
        const z = new Actor(17.5, 11.3);
        g.enemies.push(z);
        g.step({ ...idle, weapon, fire: true });
        expect(g.shot!.endY).toBeCloseTo(11);
        expect(g.shot!.endX).toBeLessThan(15);
        expect(g.sounds).toContain(553);
        expect(z.hp).toBe(100);
      },
    );
    it(
      'rolls once per shot, preserving direction, range and spawn order for slot ' +
        weapon,
      () => {
        const g = new Game(room),
          control = new Game(room);
        g.best = control.best = 5;
        const offsets: number[] = [];
        for (let i = 0; i < 64; i++) {
          g.step({ ...idle, weapon, held: true });
          control.step(idle);
          if (!g.shot || g.shot.until !== g.ticks + 2) continue;
          const s = g.shot;
          expect(s.dir).toBe(0);
          expect(
            Math.hypot(s.endX - s.originX, s.endY - s.originY),
          ).toBeCloseTo(8);
          const angle =
            (Math.atan2(s.endY - s.originY, s.endX - s.originX) * 180) /
            Math.PI;
          expect(Math.abs(angle)).toBeLessThanOrEqual(weapon === 1 ? 2 : 4);
          offsets.push(angle);
        }
        expect(new Set(offsets).size).toBe(weapon === 1 ? 8 : 16);
        expect(Math.min(...offsets)).toBeLessThan(0);
        expect(Math.max(...offsets)).toBeGreaterThan(0);
        expect(g.enemies).toEqual(control.enemies);
      },
    );
  }
});

describe('player XSI timing', () => {
  it('starts at zero, turns without restarting and wraps on the walk cycle', () => {
    const g = new Game(room);
    g.step({ ...idle, x: -1 });
    expect(g.player.frame).toBe(0);
    g.step({ ...idle, y: -1 });
    expect(g.player.frame).toBeCloseTo(0.32);
    for (let i = 0; i < 24; i++) g.step({ ...idle, y: -1 });
    expect(g.player.frame).toBeCloseTo(0);
    g.step(idle);
    expect(g.player.frame).toBe(0);
    advance(g, 4);
    expect(g.player.frame).toBeCloseTo(0.28);
  });

  it('restarts on wall contact or a weapon change', () => {
    const g = new Game({ ...room, solids: [[11, 10, 13, 12]] });
    g.best = 5;
    g.step({ ...idle, x: -1 });
    g.step({ ...idle, x: 1 });
    expect(g.player.frame).toBeCloseTo(0.32);
    g.step({ ...idle, x: 1 });
    expect(g.player.action).toBe('Stand');
    expect(g.player.frame).toBe(0);
    g.step(idle);
    g.step({ ...idle, weapon: 2 });
    expect(g.player.frame).toBe(0);
  });
});

describe('room barrels', () => {
  it('blocks a corridor until the chain clears and refreshes stationary routes', () => {
    const g = new Game({
      ...room, solids: [[12, 0, 13, 10], [12, 11, 13, 30]],
      barrels: [[12.5, 10.5], [13.5, 10.5], [14.5, 10.5], [17.5, 10.5]],
    });
    g.step(idle);
    expect(g['distance'][10 * 30 + 15]).toBe(Infinity);
    g.step({ ...idle, fire: true, spread: false });
    expect(g['distance'][10 * 30 + 15]).toBe(5);
    expect(g.barrels.size).toBe(1);
    expect(g.blasts).toHaveLength(3);
    expect(g.player.hp).toBe(150);
    expect(g.sounds.filter((id) => id === 548)).toHaveLength(3);
    advance(g, 8);
    expect(g.blasts).toHaveLength(0);
    expect(new Game(g.room).barrels.size).toBe(4);
  });

  it('stops movement and respects solid cover', () => {
    const g = new Game({ ...room, barrels: [[11.5, 10.5]] });
    g.step({ ...idle, x: 1 });
    expect(g.player.x).toBe(10.5);
    const covered = new Game({
      ...room, solids: [[11, 10, 12, 11]], barrels: [[12.5, 10.5]],
    });
    covered.step({ ...idle, fire: true });
    expect(covered.barrels.size).toBe(1);
  });

  it('applies distance tiers once per actor, including a lethal hit', () => {
    const g = new Game({ ...room, barrels: [[14.5, 10.5]] });
    const actors = [1, 1.5, 2, 2.1].map((d) => new Actor(14.5, 10.5 + d));
    g.enemies.push(...actors);
    g.step({ ...idle, fire: true, spread: false });
    expect(actors.map((a) => a.hp)).toEqual([0, 25, 50, 100]);
    expect(g.kills).toBe(1);
  });
});

describe('breakable scenery', () => {
  const corridor: Room = {
    ...room,
    walls: [[13.5, 10.5]],
    solids: [[13, 0, 14, 10], [13, 11, 14, 30]],
  };
  it('keeps blocking until fade ends, then opens the stationary route', () => {
    const g = new Game(corridor);
    const shot = { ...idle, fire: true, spread: false };
    for (let i = 0; i < 38; i++) {
      g.step(shot);
      advance(g, 7);
    }
    expect([...g.walls.values()][0].hp).toBe(12);
    g.step(shot);
    expect(g.rubble).toEqual(corridor.walls);
    advance(g, 3);
    expect(g.walls.size).toBe(1);
    expect(g['distance'][10 * 30 + 14]).toBe(Infinity);
    g.step(idle);
    expect(g.walls.size).toBe(0);
    expect(g['distance'][10 * 30 + 14]).toBe(4);
    expect(new Game(corridor).walls.size).toBe(1);
  });
  it('lets isolated zombies reach and break a wall', () => {
    const g = new Game(corridor);
    const z = new Actor(17.5, 10.5);
    g.enemies.push(z);
    g.remaining = 0;
    advance(g, 800);
    expect(g.walls.size).toBe(0);
    expect(z.x).toBeLessThan(13);
  });
  it('applies nearby blast damage without deleting an intact wall', () => {
    const g = new Game({ ...corridor, barrels: [[12.5, 10.5]] });
    g.step({ ...idle, fire: true });
    expect([...g.walls.values()][0].hp).toBe(900);
  });
});
