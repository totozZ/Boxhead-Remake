import { expect, it } from 'vitest';
import { Game, type Room } from '../src/remake/core';
import { snapshot, applySnapshot } from '../src/remake/snapshot';

it('reconstructs a cooperative display after skipped snapshots without simulating the client', () => {
  const map: Room = { size: [40,40], start: [20.5,20.5], spawn: [[0,0]], solids: [],
    partners: [[24.5,20.5]], walls: [[10.5,10.5]], barrels: [[12.5,12.5]] };
  const host = new Game(map, 42, 0, { coop: true, difficulty: 1 });
  const guest = new Game(map, 12, 0, { coop: true, difficulty: 1 });
  for (let i = 0; i < 200; i++) {
    host.step({ x: 0, y: 0, fire: i % 20 === 0, weapon: 2 });
    if (i % 7) continue;
    const data = JSON.parse(JSON.stringify(snapshot(host)));
    applySnapshot(guest, data);
    expect(JSON.parse(JSON.stringify(snapshot(guest)))).toEqual(data);
    expect(guest.comboRatio).toBe(host.comboRatio);
    expect(guest.waveTotal).toBe(host.waveTotal);
    expect(guest.partner.actor.radius).toBe(host.partner.actor.radius);
    expect(guest.walls.size).toBe(1);
    expect(guest.barrels.size).toBe(1);
  }
  expect(guest.enemies[0].opacity()).toBe(1);
});
