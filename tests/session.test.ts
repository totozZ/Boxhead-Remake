import { afterEach, expect, it, vi } from 'vitest';
import { deflateSync, strToU8 } from 'fflate';
import { session, type RoomSocket } from '../src/remake/session';

afterEach(() => vi.useRealTimers());

function setup(resumeKey = '') {
  vi.useFakeTimers();
  const sockets: RoomSocket[] = [];
  const sent: string[] = [];
  const state = vi.fn();
  const stats = vi.fn();
  const roster = vi.fn();
  const client = session(resumeKey ? '010123456' : '010', () => {
    const socket: RoomSocket = {
      readyState: 1, bufferedAmount: 0, send: data => sent.push(data),
      close: vi.fn(), onopen: null, onmessage: null, onclose: null,
    };
    sockets.push(socket);
    return socket;
  }, { state, lobby: vi.fn(), start: vi.fn(), end: vi.fn(), seat: vi.fn(), stats,
    preferred: 'Bambo', roster }, resumeKey);
  const socket = sockets[0];
  const message = (value: object) => socket.onmessage!({data: JSON.stringify(value)});
  if (resumeKey) socket.onopen!();
  message({type:'seat',key:'resume',code:'010123456',index:0});
  if (!resumeKey) message({type:'start',epoch:1,ticks:0});
  return { socket, sockets, client, message, sent, state, stats, roster };
}

it('uses the server roster on resume and ignores unsupported or oversized rosters', () => {
  const {client,roster,message,sent} = setup('resume');
  expect(JSON.parse(sent[0])).not.toHaveProperty('character');
  const lobby = {type:'lobby', seats:['waiting','waiting'], canChoose:true};
  for (const characters of [[],['Bond','unknown'],['Swat','Bond','GIJOE']])
    message({...lobby,characters});
  expect(roster).not.toHaveBeenCalled();
  message({...lobby,characters:['GIJOE','Bond']});
  expect(roster).toHaveBeenCalledExactlyOnceWith(['GIJOE','Bond'],true);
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
