import { Actor, Game, PlayerState } from './core';

// Only render state crosses the wire. Seeds, pathfinding and map data stay on the host.
export function snapshot(g: Game) {
  const { ticks, score, best, multiplier, comboRatio, kills, wave, waveKills, waveTotal,
    pickupMessage, team, pickups, sounds, awards, splats, rubble, blasts, fireballs } = g;
  return {
    ticks, score, best, multiplier, comboRatio, kills, wave, waveKills, waveTotal,
    pickupMessage, team, pickups, sounds, awards, splats, rubble, blasts, fireballs,
    barrels: [...g.barrels], walls: [...g.walls],
    enemies: g.enemies.map(a => [a.kind, a.x, a.y, a.hp, a.dir, a.action, a.frame, a.corpseTicks] as const),
  };
}

export type Snapshot = ReturnType<typeof snapshot>;

export function applySnapshot(g: Game, state: Snapshot) {
  const { enemies, team, barrels, walls, comboRatio, waveTotal, ...values } = state;
  Object.assign(g, values, {
    barrels: new Map(barrels), walls: new Map(walls),
    team: team.map(({ actor, ...props }) => Object.assign(
      new PlayerState(Object.assign(new Actor(actor.x, actor.y, 'player'), actor)), props)),
    enemies: enemies.map(([kind, x, y, hp, dir, action, frame, corpseTicks]) =>
      Object.assign(new Actor(x, y, kind), { hp, dir, action, frame, corpseTicks })),
  });
  Object.defineProperties(g, {
    comboRatio: { configurable: true, value: comboRatio },
    waveTotal: { configurable: true, value: waveTotal },
  });
}
