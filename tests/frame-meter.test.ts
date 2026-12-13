import { expect, it } from 'vitest';
import { FrameMeter } from '../src/remake/frame-meter';

it('separates catch-up logic steps from drawn frames and measures their own costs', () => {
  let time = 100;
  const meter = new FrameMeter(() => time);
  meter.reset(300);
  for (let i=1; i<=20; i++) {
    const count = i%4 === 0 ? 2 : 1;
    time += (i===1 ? 90 : i===2 ? 10 : 50) - 3 - count;
    for (let j=0; j<count; j++) meter.update(() => { time++; });
    meter.draw(300+i+Math.floor(i/4), () => { time+=3; });
  }
  expect(meter.label).toBe('20 FPS · 逻辑 25Hz · P95 50ms · 更新 1.0ms · 绘制 3.0ms');
});

it('ignores pause duration and never reports server processing time from snapshots', () => {
  let time = 0;
  const meter = new FrameMeter(() => time);
  meter.reset(0);
  time = 900;
  meter.draw(20, () => {});
  time += 60000;
  meter.reset(20);
  for (let i=1; i<=10; i++) {
    time += 98;
    meter.draw(20+3*i, () => { time+=2; });
  }
  expect(meter.label).toBe('10 FPS · 逻辑 30Hz · P95 100ms · 绘制 2.0ms');
  time -= 4000;
  meter.draw(51, () => {});
  expect(meter.label).toBe('');
});
