import { recordFloor, type FloorMarks } from '../src/remake/snapshot';
import { afterEach, expect, it, vi } from 'vitest';
import { deflateSync, strToU8 } from 'fflate';
import { session, type RoomSocket } from '../src/remake/session';

afterEach(() => vi.useRealTimers());

function setup(resumeKey = '', cold = false) {
  vi.useFakeTimers();
  const sockets: RoomSocket[] = [];
  const sent: string[] = [];
  const state = vi.fn();
  const stats = vi.fn();
  const roster = vi.fn();
  const lobby = vi.fn(), end = vi.fn(), rehost = vi.fn();
  const client = session(resumeKey ? '010123456' : '010', () => {
    const socket: RoomSocket = {
      readyState: 1, bufferedAmount: 0, send: data => sent.push(data),
      close: vi.fn(), onopen: null, onmessage: null, onclose: null,
    };
    sockets.push(socket);
    return socket;
  }, { state, lobby, rehost, retryHandshake: true, start: vi.fn(), end, seat: vi.fn(), stats,
    preferred: 'Bambo', roster }, resumeKey);
  const socket = sockets[0];
  const message = (value: object) => socket.onmessage!({data: JSON.stringify(value)});
  if (cold) return { socket, sockets, client, message, sent, state, stats, roster, lobby, end, rehost };
  if (resumeKey) socket.onopen!();
  message({type:'seat',key:'resume',code:'010123456',index:0});
  if (!resumeKey) message({type:'start',epoch:1,ticks:0});
  return { socket, sockets, client, message, sent, state, stats, roster, lobby, end, rehost };
}

it('retries two failed handshakes, ignores late opens and allows manual recovery', () => {
  const {client,sockets,lobby,sent} = setup('', true);
  for (const [i,wait] of [400,1200,2000].entries()) {
    sockets[i].onclose!({code:1006,reason:''});
    sockets[i].onopen!();
    vi.advanceTimersByTime(wait);
  }
  expect(sent).toHaveLength(0);
  expect(sockets).toHaveLength(3);
  expect(lobby).toHaveBeenLastCalledWith('连接失败',expect.any(String),'重试');
  client.ready();
  sockets[3].onopen!();
  expect(JSON.parse(sent[0]).type).toBe('join');
  client.leave();
});

it('does not duplicate an anonymous join if the seat response is lost', () => {
  const {client,sockets,socket,lobby} = setup('', true);
  socket.onopen!();
  socket.onclose!({code:1006,reason:''});
  vi.advanceTimersByTime(3000);
  expect(sockets).toHaveLength(1);
  expect(lobby).toHaveBeenLastCalledWith('连接失败',expect.any(String),'重试');
  client.leave();
});

it('recovers once when only heartbeats and duplicate frames arrive without a close callback', () => {
  const {client,socket,sockets,message,lobby,state,sent} = setup();
  const frame = {type:'state',epoch:1,frame:1,state:{ticks:1,enemies:[]}};
  message(frame);
  for (let i=0; i<3; i++) {
    message({type:'pong',time:Date.now(),epoch:1,frame:i+1,stale:0});
    message(frame);
    vi.advanceTimersByTime(1000);
  }
  expect(lobby).toHaveBeenLastCalledWith('正在重连',expect.stringContaining('画面同步中断'),'');
  expect(socket.close).toHaveBeenCalledOnce();
  message({...frame,frame:2});
  expect(state).toHaveBeenCalledOnce();
  socket.onclose!({code:1006,reason:''});
  vi.advanceTimersByTime(1100);
  expect(sockets).toHaveLength(2);
  sockets[1].onopen!();
  expect(JSON.parse(sent.at(-1)!)).toMatchObject({type:'join',key:'resume'});
  client.leave();
});

it('keeps a responsive lobby open but recovers when its transport hangs in closing', () => {
  const {client,socket,sockets,message} = setup();
  message({type:'lobby',epoch:1,seats:['waiting','waiting']});
  for(let i=0;i<10;i++) {
    vi.advanceTimersByTime(1000);
    message({type:'pong',time:Date.now(),epoch:1,frame:0,stale:0});
  }
  expect(socket.close).not.toHaveBeenCalled();
  socket.readyState = 2;
  vi.advanceTimersByTime(8000);
  expect(sockets).toHaveLength(2);
  client.leave();
});

it('silences in-flight frames and drops held and queued controls until resume', () => {
  const {client,message,socket,sent,state} = setup();
  const held = {x:1,y:0,fire:true,held:true};
  socket.bufferedAmount = 3000;
  client.input(held);
  socket.bufferedAmount = 0;
  client.pause();
  client.pause();
  client.input(held);
  const snapshot = {ticks:1,enemies:[],sounds:[540]};
  message({type:'state',epoch:1,frame:1,state:snapshot});
  expect(state).toHaveBeenLastCalledWith({...snapshot,sounds:[]});
  expect(sent).toEqual([JSON.stringify({type:'pause'})]);
  message({type:'start',epoch:2,ticks:1});
  client.input({x:0,y:0,fire:false});
  expect(JSON.parse(sent[1])).toMatchObject({x:0,fire:false,held:false,epoch:2});
  message({type:'state',epoch:2,frame:1,state:snapshot});
  expect(state).toHaveBeenLastCalledWith(snapshot);
  client.leave();
});

it('counts down server time only while a teammate is offline', () => {
  const {client,message,lobby} = setup();
  const room = {type:'lobby',epoch:1,seats:['waiting','offline'],seconds:17};
  const heartbeat = {type:'pong',epoch:1,frame:0,time:Date.now(),stale:0};
  message(room);
  expect(lobby).toHaveBeenLastCalledWith('房间 010123456',expect.stringContaining('剩余 17 秒'),'');
  message({...heartbeat,seconds:16});
  message({...heartbeat,seconds:17});
  message({...heartbeat,seconds:15,epoch:0});
  expect(lobby).toHaveBeenLastCalledWith('房间 010123456',expect.stringContaining('剩余 16 秒'),'');
  message({...room,seats:['waiting','waiting']});
  message({...heartbeat,seconds:14});
  expect(lobby).toHaveBeenLastCalledWith('房间 010123456',expect.stringContaining('队友未准备'),'准备');
  client.leave();
});

it('withdraws only confirmed readiness in the current lobby and ignores clicks after start', () => {
  const {client,message,sent,lobby} = setup();
  const room = {type:'lobby',epoch:4,ticks:75,seats:['waiting','waiting']};
  message(room);
  client.ready();
  client.ready();
  expect(sent.map(s=>JSON.parse(s))).toEqual(Array(2).fill({type:'ready',epoch:4}));
  message({...room,seats:['ready','waiting']});
  expect(lobby).toHaveBeenLastCalledWith(expect.any(String),expect.any(String),'取消准备');
  client.ready();
  expect(JSON.parse(sent.at(-1)!)).toEqual({type:'unready',epoch:4});
  message(room);
  expect(lobby).toHaveBeenLastCalledWith(expect.any(String),expect.any(String),'准备继续');
  message({type:'start',epoch:5,ticks:75});
  client.ready();
  expect(sent).toHaveLength(3);
  client.leave();
});

it('preserves the seat after automatic retries and stops on definitive expiry', () => {
  const {client,sockets,sent,lobby,end} = setup();
  for (let i=0; i<=12; i++) {
    const socket = sockets[i];
    socket.readyState = 3;
    socket.onclose!({code:1006,reason:''});
    vi.advanceTimersByTime(1000);
  }
  expect(sockets).toHaveLength(13);
  expect(lobby).toHaveBeenLastCalledWith('连接失败',expect.any(String),'重试');
  expect(end).not.toHaveBeenCalled();
  client.ready();
  const retry = sockets[13];
  retry.onopen!();
  expect(JSON.parse(sent.at(-1)!)).toMatchObject({type:'join',key:'resume',code:'010123456'});
  retry.onclose!({code:4000,reason:'expired'});
  expect(end).toHaveBeenCalledOnce();
  expect(lobby).toHaveBeenLastCalledWith('联机结束','重连超时','建新房');
  client.ready();
  expect(sockets).toHaveLength(14);
});

it('waits for a manual retry on busy and cancels it on leave', () => {
  const {client,socket,sockets,lobby} = setup();
  socket.onclose!({code:4000,reason:'busy'});
  expect(lobby).toHaveBeenLastCalledWith('连接失败','服务器已满，请稍后重试','重试');
  client.leave();
  client.ready();
  vi.advanceTimersByTime(3000);
  expect(sockets).toHaveLength(1);
});

it('uses the server roster on resume and ignores unsupported or oversized rosters', () => {
  const {client,roster,message,sent} = setup('resume');
  expect(JSON.parse(sent[0])).not.toHaveProperty('character');
  const lobby = {type:'lobby', seats:['waiting','waiting'], canChoose:true};
  for (const characters of [[],['Bond','unknown'],['Swat','Bond','GIJOE']])
    message({...lobby,characters});
  expect(roster).not.toHaveBeenCalled();
  message({...lobby,characters:['GIJOE','Bond']});
  expect(roster).toHaveBeenCalledExactlyOnceWith(['GIJOE','Bond'],true,['waiting','waiting'],2);
  client.choose('Swat');
  expect(JSON.parse(sent.at(-1)!)).toEqual({type:'character',character:'Swat'});
  client.leave();
});

it('samples snapshot rate from start and holds the last full window during pause', () => {
  const {client,message,stats} = setup();
  const lobby = {type:'lobby',seats:['waiting','waiting']};
  message(lobby);
  vi.advanceTimersByTime(850);
  message({type:'start',epoch:2,ticks:0});
  for (let frame=1; frame<=25; frame++) {
    vi.advanceTimersByTime(40);
    message({type:'state',epoch:2,frame,state:{ticks:frame,enemies:[]}});
  }
  expect(stats).toHaveBeenLastCalledWith(expect.stringContaining('快照 25/25 Hz'));
  message(lobby);
  vi.advanceTimersByTime(1600);
  expect(stats).toHaveBeenLastCalledWith(expect.stringContaining('快照 25/25 Hz'));
  client.leave();
});

it('hydrates a paused round once even before the first tick of a resumed epoch', () => {
  const {message,client,socket,sockets,state,sent} = setup('resume');
  expect(JSON.parse(sent[0])).toMatchObject({type:'join',code:'010123456',key:'resume'});
  const lobby = {type:'lobby',epoch:5,frame:0,seats:['waiting','waiting'],
    checkpoint:{ticks:450,enemies:[],sounds:[540]}};
  message(lobby);
  message(lobby);
  message({...lobby,epoch:4,frame:1});
  expect(state).toHaveBeenCalledExactlyOnceWith({...lobby.checkpoint,sounds:[]});
  socket.onclose!({code:4002,reason:'replaced'});
  vi.advanceTimersByTime(2500);
  expect(sockets).toHaveLength(1);
  client.leave();
});

it('decodes UTF-8 snapshots and closes on a mismatched frame prefix', () => {
  const {client,socket,state} = setup();
  const snapshot = {ticks:1,enemies:[],pickupMessage:'中文'};
  const body = deflateSync(strToU8(JSON.stringify({type:'state',epoch:1,frame:1,state:snapshot})));
  const packet = new Uint8Array(4 + body.length);
  packet.set(body,4);
  const prefix = new DataView(packet.buffer);
  prefix.setUint32(0,1);
  socket.onmessage!({data:packet.buffer});
  expect(state).toHaveBeenCalledWith(snapshot);
  prefix.setUint32(0,2);
  socket.onmessage!({data:packet.buffer});
  expect(socket.close).toHaveBeenCalledOnce();
  expect(state).toHaveBeenCalledOnce();
  client.leave();
});

it('coalesces held movement but sends releases and fresh taps immediately', () => {
  const {client,sent,socket} = setup();
  const input = {x:1,y:0,fire:false};
  for (let i=0; i<10; i++) {
    client.input(input);
    vi.advanceTimersByTime(40);
  }
  expect(sent).toHaveLength(3);
  client.input({...input,x:0});
  expect(sent).toHaveLength(4);
  socket.bufferedAmount = 3000;
  client.input({...input,fire:true});
  socket.bufferedAmount = 0;
  client.input({...input,x:0});
  expect(JSON.parse(sent.at(-1)!)).toMatchObject({fire:true,x:0,seq:5});
  socket.bufferedAmount = 3000;
  client.input({...input,fire:true});
  vi.advanceTimersByTime(500);
  socket.bufferedAmount = 0;
  client.input(input);
  expect(JSON.parse(sent.at(-1)!)).toMatchObject({fire:false});
  client.leave();
});

it('fences old rounds, repeated checkpoints and callbacks from replaced sockets', () => {
  const {message,client,socket,sockets,state} = setup();
  const snap = { ticks:4, enemies:[], sounds:[540] };
  message({type:'state',epoch:1,frame:4,state:snap});
  message({type:'state',epoch:1,frame:3,state:snap});
  const paused = {type:'lobby',epoch:1,frame:6,seats:['waiting','waiting'],checkpoint:snap};
  message(paused);
  message(paused);
  expect(state).toHaveBeenLastCalledWith({...snap,sounds:[]});
  message({type:'start',epoch:2,ticks:6});
  message({type:'state',epoch:1,frame:7,state:snap});
  expect(state).toHaveBeenCalledTimes(2);
  socket.onclose!({code:1006, reason:''});
  vi.advanceTimersByTime(1100);
  expect(sockets).toHaveLength(2);
  message({type:'state',epoch:2,frame:1,state:snap});
  expect(state).toHaveBeenCalledTimes(2);
  client.leave();
});

it('recovers missed starts and fences delayed lobby and start packets', () => {
  const { message, state, lobby, client } = setup();
  const checkpoint = {ticks:3,enemies:[],sounds:[1]};
  const paused = {type:'lobby',epoch:3,frame:3,seats:['waiting','waiting'],checkpoint};
  message(paused);
  message(paused);
  message({...paused,epoch:4,frame:0});
  expect(state).toHaveBeenCalledTimes(2);
  expect(state).toHaveBeenLastCalledWith({...checkpoint,sounds:[]});
  message({type:'start',epoch:5,ticks:3});
  message({...paused,epoch:4});
  message({type:'state',epoch:5,frame:2,state:checkpoint});
  message({...paused,epoch:5,frame:1});
  message({type:'start',epoch:5,ticks:3});
  message({type:'state',epoch:5,frame:2,state:checkpoint});
  expect(lobby).toHaveBeenCalledTimes(3);
  expect(state).toHaveBeenCalledTimes(3);
  client.leave();
});

it('retains only recent floor changes and snapshots mutable blast frames', () => {
  const history: FloorMarks[] = [];
  const marks: FloorMarks = { rubble: [], splats: [], blasts: [{x:1,y:2,frame:0}] };
  recordFloor(history, marks);
  marks.blasts[0].frame++;
  recordFloor(history, marks);
  expect(history).toHaveLength(1);
  expect(history[0].blasts[0].frame).toBe(0);
  for (let i=0;i<257;i++) {
    marks.rubble[0] = [i,0];
    recordFloor(history, marks);
  }
  expect(history).toHaveLength(256);
  expect(history[0].rubble).toEqual([[1,0]]);
});

it('rebuilds a paused floor once even if the last live frame arrived', () => {
  const {message, state, client} = setup();
  const checkpoint = {ticks:1,enemies:[],sounds:[],floorHistory:[]};
  message({type:'state',epoch:1,frame:1,state:checkpoint});
  const pause = {type:'lobby',epoch:1,frame:1,seats:['waiting','waiting'],checkpoint};
  message(pause);
  message(pause);
  expect(state).toHaveBeenCalledTimes(2);
  client.leave();
});

it('accepts compressed lobby checkpoints only with a reserved zero prefix', () => {
  const {client,socket,state,sent} = setup('resume');
  expect(JSON.parse(sent[0])).toMatchObject({encoding:'deflate1',compressLobby:true});
  const checkpoint = {ticks:75,enemies:[],sounds:[1],pickupMessage:'补给',floorHistory:[]};
  const body = deflateSync(strToU8(JSON.stringify({
    type:'lobby',epoch:2,frame:4,seats:['waiting','waiting'],checkpoint,
  })));
  const packet = new Uint8Array(4 + body.length);
  packet.set(body,4);
  socket.onmessage!({data:packet.buffer});
  expect(state).toHaveBeenCalledExactlyOnceWith({...checkpoint,sounds:[]});
  new DataView(packet.buffer).setUint32(0,4);
  socket.onmessage!({data:packet.buffer});
  expect(socket.close).toHaveBeenCalledOnce();
  client.leave();
});

it('waits offline without consuming retries and resumes once without a close callback', () => {
  const {client,sockets,socket,lobby,sent} = setup();
  client.network(false);
  client.network(false);
  vi.advanceTimersByTime(15000);
  expect(socket.close).toHaveBeenCalledOnce();
  expect(lobby).toHaveBeenLastCalledWith('网络已断开',expect.any(String),'重试');
  expect(sockets).toHaveLength(1);
  client.network(true);
  sockets[1].onopen!();
  expect(JSON.parse(sent[0])).toMatchObject({type:'join',key:'resume'});
  socket.onclose!({code:4002,reason:'replaced'});
  vi.advanceTimersByTime(1100);
  expect(sockets).toHaveLength(2);
  client.leave();
  client.network(false);
  client.network(true);
  expect(sockets).toHaveLength(2);
});

it('cancels pending retries on network changes and allows manual recovery', () => {
  const {client,sockets,socket} = setup();
  socket.onclose!({code:1006,reason:''});
  client.network(true);
  expect(sockets).toHaveLength(2);
  vi.advanceTimersByTime(1050);
  expect(sockets).toHaveLength(2);
  sockets[1].onclose!({code:1006,reason:''});
  client.network(false);
  vi.advanceTimersByTime(1500);
  expect(sockets).toHaveLength(2);
  client.ready();
  expect(sockets).toHaveLength(3);
  client.leave();
});

it('checks a changed network without replacing a responsive socket', () => {
  const {client,socket,message,sockets} = setup();
  client.network(true);
  message({type:'pong',time:Date.now(),epoch:1,frame:0,stale:0});
  vi.advanceTimersByTime(1300);
  expect(socket.close).not.toHaveBeenCalled();
  client.network(true);
  vi.advanceTimersByTime(2200);
  expect(socket.close).toHaveBeenCalledOnce();
  expect(sockets).toHaveLength(2);
  client.leave();
});

it('offers a fresh room only on explicit request after a lost room', () => {
  const {socket,client,rehost,lobby,end} = setup('resume');
  socket.onclose!({code:4000,reason:'missing'});
  expect(end).toHaveBeenCalledOnce();
  expect(lobby).toHaveBeenLastCalledWith('联机结束','原房间已关闭','建新房');
  client.network(true);
  expect(rehost).not.toHaveBeenCalled();
  client.ready();
  client.ready();
  expect(rehost).toHaveBeenCalledExactlyOnceWith('010');
});

it('never rehosts from a replaced seat or after leaving', () => {
  for (const reason of ['replaced','expired']) {
    const {client,socket,rehost} = setup();
    socket.onclose!({code:4002,reason});
    if (reason === 'expired') client.leave();
    client.ready();
    expect(rehost).not.toHaveBeenCalled();
  }
});
