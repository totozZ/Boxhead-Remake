import { Actor, Game, PlayerState } from './core';

// Only render state crosses the wire. Seeds, pathfinding and map data stay on the host.
export function snapshot(g: Game) {
  const { ticks, score, best, multiplier, comboRatio, kills, wave, waveKills, waveTotal,
    pickupMessage, team, pickups, sounds, awards, splats, rubble, blasts, fireballs, devices, flights, smoke } = g;
  return {
    draft: g.draft, siege: g.siege, ticks, score, best, multiplier, comboRatio, kills, wave, waveKills, waveTotal,
    pickupMessage, team, pickups, sounds, awards, splats, rubble, blasts, fireballs, devices, flights, smoke,
    barrels: [...g.barrels], walls: [...g.walls],
    enemies: g.enemies.map(a => [a.kind, a.x, a.y, a.hp, a.dir, a.action, a.frame, a.corpseTicks] as const),
  };
}

export type FloorMarks = Pick<Game, 'rubble' | 'blasts' | 'splats'>;
export type Snapshot = ReturnType<typeof snapshot> & { floorHistory?: FloorMarks[] };

export function recordFloor(history: FloorMarks[], game: FloorMarks) {
  const blasts = game.blasts.filter(b => b.frame === 0);
  if (!game.rubble.length && !game.splats.length && !blasts.length) return;
  history.push({ rubble: game.rubble.slice(), splats: game.splats.slice(), blasts: blasts.map(b => ({...b})) });
  if (history.length > 256) history.shift();
}

export function applySnapshot(g: Game, state: Snapshot) {
  const { floorHistory, enemies, team, barrels, walls, comboRatio, waveTotal, ...values } = state;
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
