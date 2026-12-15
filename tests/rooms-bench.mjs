import { writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { WebSocket } from 'ws';

const count = Number(process.argv[2] || 8);
const cycles = Number(process.argv[3] || 1);
assert(Number.isInteger(cycles) && cycles > 0 && cycles <= 100);
const capacity = Number(process.argv[4] || 2);
assert([2,3,4].includes(capacity));
const frames = 160;
assert(Number.isInteger(count) && count > 0 && count <= 32);
const host = spawn(process.execPath, ['--expose-gc','--require','./tests/rooms-probe.cjs','.local/host/game.cjs'], {
  env: {...process.env, BOXHEAD_PORT:'0', BOXHEAD_CERT:'', BOXHEAD_KEY:''}, windowsHide:true, stdio:['ignore','pipe','inherit','ipc'],
});
const clients = [];
let signal = AbortSignal.timeout(25000);
const mib = bytes => (bytes/1048576).toFixed(2);
async function idle() {
  const reply = once(host,'message',{signal});
  host.send('idle');
  const [stats] = await reply;
  return stats;
}
try {
  const [line] = await once(host.stdout,'data',{signal});
  const base = line.toString().trim();
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/);
  async function connect(code, compact) {
    const ws = new WebSocket(base.replace('http:', 'ws:')+'play','boxhead-v1');
    clients.push(ws);
    await once(ws,'open',{signal});
    ws.send(JSON.stringify({type:'join',code,capacity,maxPlayers:4, encoding: compact ? 'deflate1' : undefined}));
    const [seat] = await once(ws,'message',{signal});
    return { ws, ...JSON.parse(seat) };
  }
  const baseline = await idle();
  const results = [];
  console.log('Idle baseline MiB: heap '+mib(baseline.heapUsed)+', RSS '+mib(baseline.rss)+', external '+mib(baseline.external));
  for(let cycle=1; cycle<=cycles; cycle++) {
    signal = AbortSignal.timeout(25000);
    console.log('Batch '+cycle+'/'+cycles);
    const rooms = await Promise.all(Array.from({length:count},async (_,i)=>{
      const p1 = await connect(String(18-i%4)+'3',false);
      const group = [p1];
      while (group.length < capacity) {
        const peer = await connect(p1.code,true);
        assert.equal(peer.index,group.length);
        group.push(peer);
      }
      return group;
    }));
    assert.equal(new Set(rooms.map(([a])=>a.code)).size,count);
    const health = async () => (await fetch(base+'health',{signal})).json();
    assert.deepEqual(await health(),{rooms:count,clients:count*capacity});
    let plain=0,packed=0,compressed=0,peak=0,slowest=Infinity;
    const intervals=[];
    await Promise.all(rooms.map(async pair=>{
      const streams = await Promise.all(pair.map(({ws,index}) => new Promise((resolve,reject)=>{
        const data = [];
        let start,prev,initialX,moved=false;
        const timeout = setTimeout(()=>reject(Error('timed out after '+data.length+' frames')),16000);
        ws.on('message',(raw,binary)=>{
          if(data.length===frames)return;
          try {
            const msg = binary ? inflateRawSync(raw.subarray(4)) : raw;
            const m=JSON.parse(msg);
            if(m.type!=='state')return;
            const now=performance.now();
            if(prev)intervals.push(now-prev);
            prev=now;
            start ??= now;
            assert.equal(m.frame,data.length+1);
            const x = m.state.team[index].actor.x;
            initialX ??= x;
            moved ||= x !== initialX;
            if(cycles>1 && m.frame%4===1) {
              const side = index===0 ? 1 : -1;
              const x = Math.floor(m.frame/20)%2 ? side : -side;
              ws.send(JSON.stringify({type:'input',x,y:0,epoch:m.epoch,frame:m.frame,seq:m.frame}));
            }
            peak=Math.max(peak,m.state.enemies.length);
            if(binary) {
              assert.equal(raw.readUInt32BE(),m.frame);
              compressed++;
            }
            if(index===0)plain+=raw.length;
            else packed+=raw.length;
            data.push(msg.toString());
            if(data.length===frames) {
              if(cycles>1)assert(moved,'Player did not move');
              slowest=Math.min(slowest,1000*(frames-1)/(now-start));
              clearTimeout(timeout);
              resolve(data);
            }
          } catch(e) {clearTimeout(timeout);reject(e);}
        });
        ws.send(JSON.stringify({type:'ready'}));
      })));
      for (const stream of streams.slice(1)) assert.deepEqual(streams[0],stream);
    }));
    packed /= capacity - 1;
    intervals.sort((a,b)=>a-b);
    const intervalP95 = intervals[Math.ceil(intervals.length*.95)-1];
    const rate = n => (n/count/frames*25/1024).toFixed(1);
    console.log(count+' rooms, '+clients.length+' clients, '+frames+' frames each, peak enemies '+peak);
    console.log('Slowest '+slowest.toFixed(2)+' Hz, p95 frame interval '+intervalP95.toFixed(1)+' ms');
    console.log('Payload at 25 Hz: '+rate(plain)+' vs '+rate(packed)+' KiB/s/player, saved '+((1-packed/plain)*100).toFixed(1)+'%, compressed '+compressed);
    assert.equal(compressed,count*frames*(capacity-1));
    assert(packed < plain);
    const closed = Promise.all(clients.map(ws=>once(ws,'close',{signal})));
    for(const [p1] of rooms)p1.ws.send(JSON.stringify({type:'leave'}));
    await closed;
    assert.deepEqual(await health(),{rooms:0,clients:0});
    clients.length = 0;
    const stats = await idle();
    assert(stats.steps >= count*frames && stats.ticks >= frames);
    assert(stats.stepMs > 0 && stats.tickP95 > 0 && stats.peakHeap > 0);
    console.log('Server step mean '+stats.stepMs.toFixed(3)+' ms/room, tick p95 '+stats.tickP95.toFixed(2)+' ms, over 40 ms '+stats.overBudget+'/'+stats.ticks);
    console.log('Sampled peak -> idle MiB: heap '+mib(stats.peakHeap)+' -> '+mib(stats.heapUsed)+
      ', RSS '+mib(stats.peakRss)+' -> '+mib(stats.rss)+', external '+mib(stats.peakExternal)+' -> '+mib(stats.external));
    results.push({cycle,slowest,intervalP95,peakEnemies:peak,plain,packed,compressed,...stats});
  }
  const report = {node:process.version,count,capacity,cycles,frames,movement:cycles>1,baseline,results};
  writeFileSync(cycles>1 ? '.local/rooms-soak.json' : '.local/rooms-bench.json', JSON.stringify(report,null,2));
} finally {
  clients.forEach(ws=>ws.terminate());
  if(host.exitCode===null && host.kill())await once(host,'exit');
}
