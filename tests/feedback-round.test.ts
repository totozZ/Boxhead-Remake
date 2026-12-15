import { expect, it } from 'vitest';
import { Actor, Game, type Room } from '../src/remake/core';
import { MovementPreview } from '../src/remake/prediction';
import { snapshot } from '../src/remake/snapshot';

const map: Room = { size:[40,40], start:[15.5,15.5], spawn:[[3,3]], solids:[] };
const idle = { x:0, y:0, fire:false };
const east = {...idle, x:1};

it('previews only unacknowledged movement without mutating the authoritative snapshot', () => {
  const game = new Game(map,12,0,{onlinePlayers:4});
  const before = JSON.stringify(snapshot(game));
  const preview = new MovementPreview();
  for (let i=1; i<=5; i++) preview.record(i,east,i*40);
  preview.acknowledge(2);
  preview.draw(game,0,220,() => expect(game.player.x).toBeCloseTo(15.98));
  expect(JSON.stringify(snapshot(game))).toBe(before);
  preview.acknowledge(5);
  preview.draw(game,0,260,() => expect(game.player.x).toBe(15.5));
  preview.record(6,east,300);
  preview.draw(game,0,1010,() => expect(game.player.x).toBe(15.5));
});

it('respects barriers, damage recovery and retirement during movement prediction', () => {
  const g = new Game({...map,solids:[[17,14,18,18]]},12,0,{onlinePlayers:4});
  const actor = g.team[0];
  const steps = Array(16).fill(east);
  const projected = g.previewMovement(actor,steps);
  expect(projected.actor.x).toBeGreaterThan(actor.actor.x);
  expect(projected.actor.x).toBeLessThan(17);
  actor.actor.wait = 1;
  expect(g.previewMovement(actor,steps)).toBe(actor);
  g.retireGuest(2);
  expect(g.previewMovement(g.team[2],steps)).toBe(g.team[2]);
});

it('plays one shared enemy voice per wave across simultaneous and repeated attacks', () => {
  const g = new Game(map);
  for (let i=0; i<30; i++) {
    g.step(idle);
    expect(g.sounds).not.toContain(546);
  }
  expect(g.enemies.length).toBe(1);
  g.enemies.push(new Actor(16.5,15.5),new Actor(14.5,15.5));
  const voices = [];
  for (let i=0;i<18;i++) {
    g.step(idle);
    voices.push(...g.sounds.filter(id=>id>=542 && id<=546));
  }
  expect(voices).toEqual([546]);
  g.remaining = 0;
  g.enemies.length = 0;
  g.step(idle);
  expect(g.wave).toBe(2);
  g.enemies.push(new Actor(Math.floor(g.player.x)+1.5,Math.floor(g.player.y)+.5));
  g.step(idle);
  expect(g.sounds).toContain(546);
});

it('does not restart the death voice for every enemy killed together', () => {
  const g = new Game({...map,barrels:[[19.5,15.5]]});
  for (const y of [14.5,16.5]) g.enemies.push(new Actor(19.5,y));
  g.step({...idle,fire:true,spread:false});
  expect(g.kills).toBe(2);
  expect(g.sounds.filter(id=>id>=542 && id<=546)).toHaveLength(1);
});
