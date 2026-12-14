import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { crowd, command } from './crowd.mjs';
import map from '../.local/web/remake-assets/room-18.json' with {type:'json'};

function measure(count, frames) {
  const game = crowd(map,count,frames);
  const times = [], hash = createHash('sha256');
  let peak = 0, peakHeap = 0;
  for (let tick=0; tick<frames; tick++) {
    const input = command(tick);
    const start = performance.now();
    game.step(input);
    times.push(performance.now()-start);
    assert.equal(game.enemies.length,count);
    hash.update(JSON.stringify([game.player,game.enemies,game.sounds]));
    if (tick%25 === 0) {
      const {rss,heapUsed} = process.memoryUsage();
      peak = Math.max(peak,rss);
      peakHeap = Math.max(peakHeap,heapUsed);
    }
  }
  assert.equal(game.ticks,frames);
  times.sort((a,b)=>a-b);
  return {count, frames, median:times[Math.floor(frames/2)].toFixed(3),
    p95:times[Math.floor(frames*.95)].toFixed(3), over40:times.filter(t=>t>40).length,
    rssMiB:(peak/2**20).toFixed(1),heapMiB:(peakHeap/2**20).toFixed(1),digest:hash.digest('hex')};
}
// Recorded with the full scan in 006f838, before the reservation index.
const baseline = {
  100: '0ce1767ac655fe78c85c9f59dbc98000fb234bdcf085a6176a4aa220be761ff0',
  150: '375d971ce3590584a9c8e87efeee81544a6d3e627f271a30da954dc16afc513e',
  300: '52e1a1eb65ad4fea68ae37707a3fa0e61a818b635793cba101e40b718e412200',
};
measure(100,200);
for (const count of [100,150,300]) {
  const result = measure(count,1500);
  assert.equal(result.digest,baseline[count]);
  console.log(JSON.stringify(result));
}
