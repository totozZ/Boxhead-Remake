import assert from 'node:assert/strict';
import { Game } from '../src/remake/core.ts';
import { automatic, capacity, effectLevels, interval, reach, slots, strength, widthLevel }
  from '../src/remake/progression.ts';
import sample from '../.local/upgrade-reference.json' with { type: 'json' };

const room = { size:[9,9], start:[4.5,4.5], spawn:[[0,0]], solids:[] };
const games = slots.map(() => new Game(room));
const num = value => value === 'undefined' ? 0 : Number(value);
let active = 0, refills = 0, resets = 0;
assert.equal(sample.rows.length,126);
for (const [i,row] of sample.rows.entries()) {
  const best = i+1;
  assert.equal(Number(row[0]),best);
  assert.equal(row.length,120);
  for (const slot of slots) {
    const g = games[slot-1];
    const state = g.team[0];
    state.weapon = slot;
    state.stock[slot] = 1;
    state.cooldown = 1;
    g.setMultiplier(best);
    const start = 1 + (slot-1)*11;
    const [enabled,stock,total,auto,delay,range,damage,wide,split,extra,cooldown] =
      row.slice(start,start+11);
    const label = 'multiplier ' + best + ', slot ' + slot;
    assert.equal(String(g.available(slot)),enabled,label);
    if (enabled !== 'true') continue;
    active++;
    if (slot !== 1) assert.equal(capacity(slot,best),num(total),label+' capacity');
    assert.equal(state.stock[slot],num(stock),label+' stock');
    assert.equal(state.cooldown,num(cooldown),label+' cooldown');
    if (+stock > 1) refills++;
    if (+cooldown === 0) resets++;
    assert.equal(String(automatic(slot,best)),auto,label+' auto');
    assert.equal(interval(slot,best),num(delay),label+' interval');
    assert.equal(reach(slot,best),num(range),label+' range');
    assert.equal(strength(slot,best),num(damage),label+' damage');
    if (slot === 3) assert.equal(widthLevel(best),num(wide),label+' width');
    if (slot === 5 || slot === 8)
      assert.deepEqual(effectLevels(slot,best),{split:!!num(split),level:num(extra)},label);
  }
  for (const [j,slot] of [4,7,9].entries()) {
    const start = 111+j*3;
    const [split,big,bigger] = row.slice(start,start+3).map(v=>v==='true');
    assert.deepEqual(effectLevels(slot,best),{split,level:bigger ? 2 : big ? 1 : 0},
      'Object flags at '+best+', slot '+slot);
  }
}
console.log('Ruffle inventory comparison passed', {
  rows:sample.rows.length,slots:slots.length,active,refills,resets,
});
