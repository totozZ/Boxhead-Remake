import { expect, it } from 'vitest';
import { TouchInput } from '../src/remake/touch';

it('quantizes eight directions and ignores other fingers and dead zone jitter', () => {
  const pad = new TouchInput();
  pad.begin(1, 'stick');
  for (const [x, y] of [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]]) {
    pad.move(1, x, y);
    pad.move(2, 0, 0);
    expect(pad.sample()).toMatchObject({ x, y });
  }
  pad.move(1, 0.1, 0.1);
  expect(pad.sample()).toMatchObject({ x: 0, y: 0 });
});

it('keeps short taps for one tick, separates hold and clears cancelled input', () => {
  const pad = new TouchInput();
  pad.begin(2, 'shoot');
  pad.end(2);
  pad.begin(3, 'cycle');
  expect(pad.sample()).toMatchObject({ fire: true, held: false, cycle: true });
  pad.begin(4, 'shoot');
  expect(pad.sample()).toMatchObject({ fire: true, held: true, cycle: false });
  expect(pad.sample()).toMatchObject({ fire: false, held: true });
  pad.clear();
  pad.begin(4, 'shoot');
  pad.end(4, true);
  expect(pad.sample()).toMatchObject({ fire: false, held: false });
});
