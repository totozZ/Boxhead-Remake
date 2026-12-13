// Preloaded only by the benchmark child. No metrics endpoint or game data.
const { channel } = require('node:diagnostics_channel');
const samples = [];
let peakHeap = 0, peakRss = 0, peakExternal = 0;
function sample() {
  const { heapUsed, rss, external } = process.memoryUsage();
  peakHeap = Math.max(peakHeap, heapUsed);
  peakRss = Math.max(peakRss, rss);
  peakExternal = Math.max(peakExternal, external);
}
setInterval(sample, 250).unref();
channel('boxhead.rooms.tick').subscribe(value => samples.push(value));

function summarize() {
  sample();
  const totals = samples.map(s => s.totalMs).sort((a,b) => a-b);
  const steps = samples.reduce((n,s) => n+s.steps,0);
  const logic = samples.reduce((n,s) => n+s.logicMs,0);
  samples.length = 0;
  return {
    steps, stepMs: steps ? logic/steps : 0,
    ticks: totals.length, tickP95: totals[Math.ceil(totals.length*.95)-1] ?? 0,
    overBudget: totals.filter(ms => ms > 40).length,
    peakHeap, peakRss, peakExternal,
  };
}

process.on('message', command => {
  if (command !== 'idle') return;
  const stats = summarize();
  // Only collect between batches, after all room sockets have closed.
  setImmediate(() => {
    global.gc();
    setImmediate(() => {
      global.gc();
      const { heapUsed, rss, external } = process.memoryUsage();
      process.send({...stats, heapUsed, rss, external});
      peakHeap = heapUsed;
      peakRss = rss;
      peakExternal = external;
    });
  });
});
