import { deflateRawSync } from 'node:zlib';
import { channel } from 'node:diagnostics_channel';
import { randomBytes, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage, Server } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { Game, isSlot, type Input, type Room as MapData } from '../src/remake/core';
import { snapshot, recordFloor, type FloorMarks } from '../src/remake/snapshot';
import { isCharacter, type Character } from '../src/remake/characters';

const idle = (): Input => ({ x: 0, y: 0, fire: false });
const timing = channel('boxhead.rooms.tick');
const retentionMs = 30000;
function remaining(r: Room, now = Date.now()) {
  let ms = Infinity;
  for (const seat of r.seats) {
    if (!seat.socket) ms = Math.min(ms, seat.last + retentionMs - now);
  }
  return ms === Infinity ? undefined : Math.max(0,Math.ceil(ms / 1000));
}
type Seat = {
  character: Character;
  checkpointEpoch?: number;
  compressed?: boolean;
  compressLobby?: boolean;
  key: string; socket?: WebSocket; ready: boolean; input: Input; last: number; lastInput: number; sequence: number; stale: number;
};
type Room = { capacity: 2 | 3 | 4; code: string; seats: Seat[]; game?: Game; finished: boolean; ending: number; floor: FloorMarks[]; epoch: number; frame: number };
// Frame zero is reserved for negotiated lobby checkpoints. Live frames start at one.
function pack(data: string, frame: number) {
  const prefix = Buffer.allocUnsafe(4);
  prefix.writeUInt32BE(frame);
  return Buffer.concat([prefix, deflateRawSync(data, {level: 1})]);
}
const send = (ws: WebSocket | undefined, data: unknown) => {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
};

function localMap(id: number): MapData {
  const file = 'room' + (id === 12 ? '' : '-' + id) + '.json';
  const map = JSON.parse(readFileSync('.local/web/remake-assets/' + file, 'utf8'));
  const { origins, devilHands } = JSON.parse(readFileSync('.local/web/remake-assets/room.json', 'utf8'));
  return { ...map, origins, devilHands };
}

export function attachRooms(server: Server, loadMap = localMap, authorized?: (req: IncomingMessage) => boolean) {
  const hub = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const rooms = new Map<string, Room>();
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/play') return;
    if (authorized && !authorized(req)) return socket.destroy();
    if (hub.clients.size >= 160) return socket.destroy();
    // Native SocketTask may omit Origin. Browsers must still be same-origin.
    const native = !req.headers.origin && req.headers['sec-websocket-protocol'] === 'boxhead-v1';
    if (!native && !['http://', 'https://'].some(p => req.headers.origin === p + req.headers.host))
      return socket.destroy();
    hub.handleUpgrade(req, socket, head, ws => hub.emit('connection', ws, req));
  });
  function closeRoom(r: Room, reason: string) {
    rooms.delete(r.code);
    for (const s of r.seats) s.socket?.close(4001, reason);
  }
  function lobby(r: Room) {
    // Include the final frame even when the normal stream skipped a busy socket.
    // The game stays frozen until start increments epoch. Each ordered connection
    // needs the checkpoint once, including a replacement joining the same pause.
    let checkpoint: ReturnType<typeof snapshot> & { floorHistory: FloorMarks[] } | undefined;
    for (const player of r.game?.team ?? []) player.charging = 0;
    const seconds = remaining(r);
    for (const s of r.seats) {
      s.input = idle();
      if (s.socket?.readyState !== WebSocket.OPEN) continue;
      const needsState = r.game && s.checkpointEpoch !== r.epoch;
      if (needsState && r.game) {
        checkpoint ??= { ...snapshot(r.game), floorHistory: r.floor };
        s.checkpointEpoch = r.epoch;
      }
      const data = JSON.stringify({ type: 'lobby', capacity: r.capacity, checkpoint: needsState ? checkpoint : undefined, epoch: r.epoch, frame: r.frame, seats: r.seats.map(p => !p.socket ? 'offline' : p.ready ? 'ready' : 'waiting'),
        seconds, characters: r.seats.map(p => p.character), canChoose: !s.ready && (!r.game || r.finished),
        finished: r.finished, ticks: r.game?.ticks ?? 0, score: r.game?.score ?? 0 });
      s.socket.send(needsState && s.compressLobby && data.length >= 512 ? pack(data, 0) : data);
    }
  }
  hub.on('connection', ws => {
    let room: Room | undefined;
    let seat: Seat | undefined;
    const timeout = setTimeout(() => ws.close(4000, 'timeout'), 8000);
    ws.on('error', () => ws.terminate());
    ws.on('message', raw => {
      let m;
      try { m = JSON.parse(raw.toString()); } catch { return ws.close(4000, 'invalid'); }
      if (!m || typeof m !== 'object') return ws.close(4000, 'invalid');
      if (!room || !seat) {
        if (m.type !== 'join' || typeof m.code !== 'string') return ws.close(4000, 'invalid');
        let code = m.code;
        if (/^(0[1-9]|1[0-8])[0-3]$/.test(code)) {
          if (m.key) return ws.close(4000, 'invalid');
          if (rooms.size >= 64) return ws.close(4000, 'busy');
          do { code = m.code + randomInt(100000, 1000000); } while (rooms.has(code));
          const capacity = m.capacity ?? 2;
          if (![2,3,4].includes(capacity) || (capacity > 2 && m.maxPlayers !== 4)) return ws.close(4000, 'invalid');
          rooms.set(code, { capacity, code, seats: [], finished: false, ending: 0, floor: [], epoch: 0, frame: 0 });
        }
        const r = rooms.get(code);
        if (!r) return ws.close(4000, 'missing');
        if (remaining(r) === 0) {
          closeRoom(r,'expired');
          return ws.close(4000,'expired');
        }
        let s = r.seats.find(p => p.key === m.key);
        if (!s) {
          if (m.key) return ws.close(4000, 'expired');
          if (r.seats.length >= r.capacity) return ws.close(4000, 'full');
          if (r.game) return ws.close(4000, 'started');
          if (r.capacity > 2 && m.maxPlayers !== 4) return ws.close(4000, 'version');
          const character = isCharacter(m.character) ? m.character : r.seats.length ? 'Bond' : 'Swat';
          s = { character, key: randomBytes(20).toString('hex'), input: idle(), lastInput: 0, sequence: 0, stale: 0, last: Date.now(), ready: false };
          r.seats.push(s);
        }
        if (s.socket) {
          // A replacement may arrive before the old TCP connection reports closure.
          for (const p of r.seats) p.ready = false;
          s.socket.close(4002, 'replaced');
        }
        room = r;
        seat = s;
        s.compressed = m.encoding === 'deflate1';
        s.compressLobby = s.compressed && m.compressLobby === true;
        s.socket = ws;
        s.checkpointEpoch = undefined;
        s.last = Date.now();
        clearTimeout(timeout);
        send(ws, { type: 'seat', code, index: r.seats.indexOf(s), key: s.key });
        lobby(r);
        return;
      }
      if (seat.socket !== ws || !rooms.has(room.code)) return;
      seat.last = Date.now();
      if (m.type === 'ping') return send(ws, { type: 'pong', time: m.time, frame: room.frame,
        epoch: room.epoch, stale: seat.stale, seconds: remaining(room) });
      if (m.type === 'leave') return closeRoom(room, seat === room.seats[0] ? 'host-left' : 'guest-left');
      if (m.type === 'character') {
        if (seat.ready || (room.game && !room.finished) || !isCharacter(m.character) || seat.character === m.character) return;
        seat.character = m.character;
        return lobby(room);
      }
      if (m.type === 'pause') {
        // A backgrounded spectator in the lobby must not cancel the other seat's readiness.
        if (!seat.ready) return;
        for (const s of room.seats) s.ready = false;
        lobby(room);
      }
      if (m.type === 'unready') {
        // A delayed lobby click must never pause an already started round.
        if (!seat.ready || m.epoch !== room.epoch ||
            (room.seats.length >= 2 && room.seats.every(s => s.ready))) return;
        seat.ready = false;
        return lobby(room);
      }
      if (m.type === 'ready' && !seat.ready) {
        if (room.seats.some(s => !s.socket) || (m.epoch !== undefined && m.epoch !== room.epoch)) return;
        seat.ready = true;
        lobby(room);
        if (room.seats.length < 2 || !room.seats.every(s => s.ready && s.socket)) return;
        if (!room.game || room.finished) {
          const id = Number(room.code.slice(0, 2));
          try {
            room.game = new Game(loadMap(id), randomInt(0x7fffffff), randomInt(0x7fffffff),
              { coop: true, onlinePlayers: room.capacity > 2 ? room.seats.length as 2 | 3 | 4 : undefined,
                difficulty: Number(room.code[2]) });
          } catch { return closeRoom(room, 'map'); }
          room.floor.length = 0;
          room.finished = false;
          room.ending = 0;
        }
        room.epoch++;
        room.frame = 0;
        for (const s of room.seats) {
          s.sequence = 0;
          send(s.socket, { type: 'start', ticks: room.game.ticks, epoch: room.epoch });
        }
      }
      if (m.type === 'input' && seat.ready && [-1,0,1].includes(m.x) && [-1,0,1].includes(m.y)) {
        // Frame references are based on this server, independent of clock skew.
        if (m.epoch !== room.epoch || !Number.isSafeInteger(m.seq) || m.seq <= seat.sequence ||
            !Number.isSafeInteger(m.frame) || m.frame > room.frame || m.frame < Math.max(0, room.frame - 12)) {
          seat.stale++;
          return;
        }
        seat.sequence = m.seq;
        seat.lastInput = Date.now();
        seat.input = { cancel: m.cancel === true || seat.input.cancel, x: m.x, y: m.y, fire: seat.input.fire || m.fire === true, held: m.held === true,
          weapon: isSlot(m.weapon) ? m.weapon : seat.input.weapon };
      }
    });
    ws.on('close', () => {
      clearTimeout(timeout);
      if (!seat || !room || seat.socket !== ws || !rooms.has(room.code)) return;
      seat.socket = undefined;
      seat.last = Date.now();
      for (const s of room.seats) s.ready = false;
      lobby(room);
    });
  });
  // Schedule against a fixed clock so coarse timers do not slow every game tick.
  let due = performance.now() + 40;
  let timer = setTimeout(tick, 40);
  function tick() {
    const measure = timing.hasSubscribers;
    const started = measure ? performance.now() : 0;
    let steps = 0, logicMs = 0;
    for (const r of rooms.values()) {
      const now = Date.now();
      if (remaining(r,now) === 0) {
        closeRoom(r, 'expired');
        continue;
      }
      for (const s of r.seats) if (now - s.last > 10000) s.socket?.terminate();
      const g = r.game;
      if (!g || r.finished || !r.seats.every(s => s.socket && s.ready)) continue;
      // A suspended phone can stop delivering input before its socket times out.
      for (const s of r.seats) if (now - s.lastInput > 500) s.input = { ...idle(), cancel: true };
      const before = measure ? performance.now() : 0;
      // Current marks are already included in the checkpoint.
      recordFloor(r.floor, g);
      g.step(r.seats[0].input, ...r.seats.slice(1).map(s => s.input));
      if (measure) {
        logicMs += performance.now() - before;
        steps++;
      }
      const data = JSON.stringify({ type: 'state', epoch: r.epoch, frame: ++r.frame, state: snapshot(g) });
      let packed: Buffer | undefined;
      for (const s of r.seats) {
        s.input.cancel = undefined;
        s.input.fire = false;
        s.input.weapon = undefined;
        if (s.socket!.bufferedAmount >= 131072) continue;
        if (s.compressed && data.length >= 512) {
          if (!packed) {
            // Every packet decodes independently. All seats share one compression pass.
            packed = pack(data, r.frame);
          }
          s.socket!.send(packed);
        } else s.socket!.send(data);
      }
      if (g.result && ++r.ending >= 16) {
        r.finished = true;
        for (const s of r.seats) s.ready = false;
        lobby(r);
      }
    }
    const now = performance.now();
    if (steps) timing.publish({steps, logicMs, totalMs: now - started});
    due = Math.max(due + 40, now - 40);
    timer = setTimeout(tick, Math.max(1, Math.ceil(due - now)));
  }
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    for (const ws of hub.clients) ws.terminate();
    hub.close();
    rooms.clear();
  }
  server.once('close', stop);
  return { stop, counts: () => ({ rooms: rooms.size, clients: hub.clients.size }) };
}
