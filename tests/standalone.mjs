import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { get } from 'node:https';
import { mkdtempSync, readFileSync, unlinkSync, rmdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { WebSocket } from 'ws';

const dir = mkdtempSync(join(tmpdir(), 'boxhead-host-'));
const cert = join(dir,'test.crt'), key = join(dir,'test.key');
const gitSSL = 'C:/Program Files/Git/usr/bin/openssl.exe';
const ssl = existsSync(gitSSL) ? gitSSL : 'openssl';
const sockets = [];
let child;
try {
  execFileSync(ssl,['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1',
    '-addext','subjectAltName=IP:127.0.0.1','-out',cert,'-keyout',key],{windowsHide:true,stdio:'ignore'});
  const ca = readFileSync(cert);
  child = spawn(process.execPath,[resolve('.local/host/game.cjs')],{cwd:dir,windowsHide:true,
    env:{...process.env,BOXHEAD_WEB:resolve('dist-remake'),BOXHEAD_PORT:'0',BOXHEAD_CERT:cert,BOXHEAD_KEY:key},
    stdio:['ignore','pipe','inherit']});
  const signal = AbortSignal.timeout(12000);
  const [line] = await once(child.stdout,'data',{signal});
  const base = line.toString().trim();
  assert.match(base,/^https:\/\/127\.0\.0\.1:\d+\/$/);
  async function request(path) {
    const req = get(base+path,{ca,signal});
    const [res] = await once(req,'response',{signal});
    assert.equal(res.socket.authorized,true);
    let text = '';
    for await (const chunk of res) text += chunk;
    return {text,status:res.statusCode};
  }
  const html = await request('');
  assert.equal(html.status,200);
  const script = html.text.match(/src="\/(assets\/[^"]+\.js)"/)[1];
  assert.equal((await request(script)).status,200);
  assert.equal((await request('remake-assets/room.json')).status,200);
  assert.equal((await request('game.cjs')).status,404);
  assert.equal((await request('remake-assets/547.wav')).status,404);
  assert.equal((await request('remake-assets/preview-18.png')).status,200);
  assert.equal((await request('remake-assets/642-2.png')).status,200);
  const lobbies = new Map();
  let compressedSeen = false;
  const decode = raw => {
    if (raw[0] !== 0) return JSON.parse(raw);
    compressedSeen = true;
    assert.equal(raw.readUInt32BE(0),0);
    const text = inflateRawSync(raw.subarray(4));
    assert.ok(raw.length < text.length);
    console.log('WSS checkpoint bytes including prefix:', raw.length, 'JSON:', text.length);
    return JSON.parse(text);
  };
  const connect = async (code,native=false,key,compressLobby) => {
    const ws = new WebSocket(base.replace('https:', 'wss:')+'play',
      native ? ['boxhead-v1'] : [], {ca,origin:native ? undefined : new URL(base).origin});
    sockets.push(ws);
    lobbies.set(ws, []);
    ws.on('message', raw => {
      const packet = decode(raw);
      if (packet.type === 'lobby') lobbies.get(ws).push(packet);
    });
    await once(ws,'open',{signal});
    ws.send(JSON.stringify({type:'join',code,key,encoding:key?'deflate1':undefined,compressLobby}));
    const [raw] = await once(ws,'message',{signal});
    return JSON.parse(raw);
  };
  const first = await connect('181');
  const second = await connect(first.code,true);
  assert.equal(second.index,1);
  assert.deepEqual(JSON.parse((await request('health')).text),{rooms:1,clients:2});
  const states = sockets.map(ws=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(Error('No state')),{once:true});
    ws.on('message',raw=>{
      const m=JSON.parse(raw);
      if(m.type==='state') resolve(m.state);
    });
    ws.send(JSON.stringify({type:'ready'}));
  }));
  const [a,b]=await Promise.all(states);
  assert.equal(a.ticks,1);
  assert.deepEqual(a,b);
  const nextLobby = ws => new Promise((resolve,reject) => {
    signal.addEventListener('abort',()=>reject(Error('Missing lobby')),{once:true});
    function receive(raw) {
      const packet = decode(raw);
      if (packet.type !== 'lobby') return;
      ws.off('message',receive);
      resolve(packet);
    }
    ws.on('message',receive);
  });
  async function action(type, epoch) {
    const packets = Promise.all(sockets.slice(0,2).map(nextLobby));
    sockets[0].send(JSON.stringify({type,epoch}));
    return packets;
  }
  const paused = await action('pause',1);
  assert.ok(paused[0].checkpoint.ticks >= 1);
  assert.deepEqual(paused[0].checkpoint,paused[1].checkpoint);
  // Model a full history with one mark per event frame, keeping real lobby fields.
  const full = {...paused[0].checkpoint, floorHistory: Array.from({length:256}, (_,i) => ({
    rubble:[], blasts:[], splats:[{x:5+i/100,y:8+i/100,variant:i%3,rotation:i%3}],
  }))};
  const synthetic = JSON.stringify({...paused[0],checkpoint:full});
  console.log('Synthetic 256-mark checkpoint JSON and compressed bytes:',
    Buffer.byteLength(synthetic), 4+deflateRawSync(synthetic,{level:1}).length);
  let bytes = 0, baseline = 0, fullBaseline = 0;
  for (let i=0;i<10;i++) {
    for (const packet of await action(i%2 ? 'unready' : 'ready',1)) {
      assert.equal(packet.seats[0],i%2 ? 'waiting' : 'ready');
      assert.ok(!('checkpoint' in packet));
      bytes += Buffer.byteLength(JSON.stringify(packet));
      fullBaseline += Buffer.byteLength(JSON.stringify({...packet,checkpoint:full}));
      baseline += Buffer.byteLength(JSON.stringify({...packet,checkpoint:paused[0].checkpoint}));
    }
  }
  console.log('10 readiness changes across two seats, JSON payload bytes:', {bytes,baseline,fullBaseline});
  const peerUpdate = nextLobby(sockets[1]);
  const replaced = once(sockets[0],'close',{signal});
  const resumed = await connect(first.code,false,first.key,true);
  assert.equal(resumed.index,0);
  assert.ok(!('checkpoint' in await peerUpdate));
  const restored = lobbies.get(sockets[2])[0] ?? await nextLobby(sockets[2]);
  assert.ok(compressedSeen);
  assert.deepEqual(restored.checkpoint,paused[0].checkpoint);
  const [status,reason] = await replaced;
  assert.equal(status,4002);
  assert.equal(reason.toString(),'replaced');
  // Older clients request compressed live frames only.
  compressedSeen = false;
  const replacementClosed = once(sockets[2],'close',{signal});
  await connect(first.code,false,first.key);
  const legacy = lobbies.get(sockets[3])[0] ?? await nextLobby(sockets[3]);
  assert.equal(compressedSeen,false);
  assert.deepEqual(legacy.checkpoint,restored.checkpoint);
  await replacementClosed;
  const closed = Promise.all([sockets[1],sockets[3]].map(ws=>once(ws,'close',{signal})));
  sockets[3].send(JSON.stringify({type:'leave'}));
  await closed;
  assert.deepEqual(JSON.parse((await request('health')).text),{rooms:0,clients:0});
  console.log('Standalone HTTPS, verified WSS peers, matching snapshots and room cleanup passed');
} finally {
  for (const ws of sockets) ws.terminate();
  if (child && child.exitCode===null && child.kill()) await once(child,'exit');
  for (const path of [cert,key]) if (existsSync(path)) unlinkSync(path);
  rmdirSync(dir);
}
