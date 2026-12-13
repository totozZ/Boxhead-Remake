import { afterEach, expect, it, vi } from 'vitest';
import { session, type RoomSocket } from '../src/remake/session';

afterEach(() => vi.useRealTimers());

function setup() {
  vi.useFakeTimers();
  const sockets: RoomSocket[] = [];
  const sent: string[] = [];
  const state = vi.fn();
  const client = session('010', () => {
    const socket: RoomSocket = {
      readyState: 1, bufferedAmount: 0, send: data => sent.push(data),
      close: vi.fn(), onopen: null, onmessage: null, onclose: null,
    };
    sockets.push(socket);
    return socket;
  }, { state, lobby: vi.fn(), start: vi.fn(), end: vi.fn(), seat: vi.fn(), stats: vi.fn() });
  const socket = sockets[0];
  const message = (value: object) => socket.onmessage!({data: JSON.stringify(value)});
  message({type:'seat',key:'resume',code:'010123456',index:0});
  message({type:'start',epoch:1,ticks:0});
  return { socket, sockets, client, message, sent, state };
}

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
