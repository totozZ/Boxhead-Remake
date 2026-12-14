import { expect, it } from 'vitest';
import { Actor, Game, type Room } from '../src/remake/core';

const room: Room = {size:[20,20],start:[12.5,10.5],spawn:[[0,0]],solids:[]};
const idle = {x:0,y:0,fire:false};

it('does not assign the same free target to two enemies during one step', () => {
  const game = new Game(room);
  const first = new Actor(6.5,10.5), second = new Actor(6.5,10.5);
  game.enemies.push(first,second);
  game.step(idle);
  expect(first.target).toEqual([7.5,10.5]);
  expect(second.target).toBeDefined();
  expect(second.target).not.toEqual(first.target);
});

it('allows immediate reuse of a vacated cell unless another occupant remains', () => {
  for (const overlap of [true,false]) {
    const game = new Game(room);
    const first = new Actor(7.99,10.5), second = new Actor(6.5,10.5);
    first.target = [8.5,10.5];
    game.enemies.push(first,second);
    if (overlap) {
      const stationary = new Actor(7.5,10.5);
      stationary.wait = 2;
      game.enemies.push(stationary);
    }
    game.step(idle);
    expect(first.x).toBeGreaterThan(8);
    if (overlap) expect(second.target).not.toEqual([7.5,10.5]);
    else expect(second.target).toEqual([7.5,10.5]);
  }
});
