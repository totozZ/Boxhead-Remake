import { inflateSync, strFromU8 } from 'fflate';
import type { Input } from './core';
import type { Snapshot } from './snapshot';
import { isCharacter, type Character } from './characters';

export type RoomHooks = {
  preferred?: Character;
  acknowledged?: (sequence: number) => void;
  capacity?: number;
  maxPlayers?: number;
  rehost?: (settings: string) => void;
  roster?: (players: Character[], canChoose: boolean, seats: string[], capacity: number) => void;
  lobby: (title: string, status: string, action: string) => void;
  start: (reset: boolean) => void;
  state: (state: Snapshot) => void;
};

export interface RoomSocket {
  readyState: number;
  bufferedAmount: number;
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((e: {data: string | ArrayBuffer}) => void) | null;
  onclose: ((e: {code: number; reason: string}) => void) | null;
}

export function session(code: string, createSocket: () => RoomSocket, hooks: RoomHooks & {
  seat(code: string, index: number, key: string): void;
  stats(text: string): void;
  retryHandshake?: boolean;
  disconnected?(): void;
  end(): void;
}, resumeKey = '') {
  let socket: RoomSocket, index = 0, key = resumeKey, stopped = false, attempts = 0;
  let received = 0, sent = 0, ping = 0, frames = 0, entities = 0, last = 0;
  let epoch = 0, frame = 0, seq = 0, gaps = 0, stale = 0, reconnects = 0, delay = 0;
  let previous: Input | undefined, lastSent = 0, pending: Input | undefined;
  let active = false, pausing = false, queuedAt = 0;
  let lastMessage = Date.now(), measured = lastMessage;
  let lastSnapshot = lastMessage, retired = false;
  let snapshotRate = 0;
  let retryable = false, offline = false, canRehost = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let probeTimer: ReturnType<typeof setTimeout> | undefined;
  function cancelWakeups() {
    clearTimeout(retryTimer);
    clearTimeout(probeTimer);
    retryTimer = probeTimer = undefined;
  }
  let capacity = hooks.capacity ?? 2;
  let lobbyEpoch = 0, waiting = false;
  let offlineTitle = '', shownSeconds = Infinity;
  function showRemaining(seconds: number) {
    if (!offlineTitle || !Number.isInteger(seconds) || seconds < 0 || seconds >= shownSeconds) return;
    shownSeconds = seconds;
    hooks.lobby(offlineTitle, '你是 P' + (index+1) + '　等待断线重连 · 剩余 ' + seconds + ' 秒', '');
  }
  function input(value: Input) {
    if (!active || pausing || socket.readyState !== 1) return;
    const now = Date.now();
    if (pending && now - queuedAt > 480) pending = undefined;
    const next = { cancel: value.cancel || pending?.cancel || undefined, x: value.x, y: value.y, held: !!value.held, fire: !!(value.fire || pending?.fire),
      weapon: value.weapon ?? pending?.weapon };
    if (socket.bufferedAmount > 2048) {
      if (!pending || value.fire || value.weapon || value.cancel) queuedAt = now;
      pending = next;
      return;
    }
    pending = undefined;
    // Moving samples get an individual sequence so a snapshot can retire each predicted step.
    const predicting = capacity > 2 && hooks.acknowledged && (next.x || next.y);
    if (!predicting && !next.cancel && !next.fire && !next.weapon && previous && previous.x === next.x && previous.y === next.y &&
        previous.held === next.held && now - lastSent < 160) return;
    send({ ...next, type: 'input', epoch, frame, seq: ++seq });
    previous = next;
    lastSent = now;
    return seq;
  }
  const send = (data: object) => {
    if (retired || socket?.readyState !== 1) return;
    const text = JSON.stringify(data);
    socket.send(text);
    sent += text.length;
  };
  function disconnect(reason: string) {
    if (retired || stopped) return;
    const current = socket;
    // Some transports never finish the close handshake. Retire this generation first.
    current.onclose?.({code:1006,reason});
    current.close();
  }
  function open() {
    if (stopped) return;
    cancelWakeups();
    try { socket = createSocket(); }
    catch {
      retryable = true;
      hooks.lobby('连接失败', '无法建立连接，请检查网络和服务地址', '重试');
      return;
    }
    const current = socket;
    let joined = false;
    retired = false;
    lastMessage = Date.now();
    socket.onopen = () => {
      if (stopped || retired || current !== socket || joined) return;
      joined = true;
      send({ type: 'join', code, key, growth: code[2]==='6' && hooks.maxPlayers===4 || undefined, maxPlayers: hooks.maxPlayers, capacity: code.length === 3 ? hooks.capacity : undefined, encoding: 'deflate1', compressLobby: true,
        character: key ? undefined : hooks.preferred });
    };
    socket.onmessage = e => {
      if (stopped || retired || current !== socket || current.readyState !== 1) return;
      clearTimeout(probeTimer);
      probeTimer = undefined;
      lastMessage = Date.now();
      const payload = e.data;
      received += typeof payload === 'string' ? payload.length : payload.byteLength;
      let m;
      try {
        if (typeof payload === 'string') m = JSON.parse(payload);
        else {
          const sequence = new DataView(payload).getUint32(0);
          m = JSON.parse(strFromU8(inflateSync(new Uint8Array(payload,4))));
          if (sequence === 0) {
            if (m.type !== 'lobby' || !m.checkpoint) throw Error('Invalid checkpoint');
          } else if (m.type !== 'state' || sequence !== m.frame) throw Error('Invalid frame');
        }
      } catch {
        disconnect('invalid-frame');
        return;
      }
      if (m.type === 'seat') {
        if (attempts) reconnects++;
        attempts = 0;
        index = m.index;
        key = m.key;
        code = m.code;
        hooks.seat(code, index, key);
      } else if (m.type === 'lobby') {
        if (m.epoch < Math.max(epoch, lobbyEpoch) || (m.epoch === epoch && m.frame < frame)) return;
        active = false;
        if (Array.isArray(m.characters) && m.characters.length > index && m.characters.length <= (hooks.maxPlayers ?? 2) &&
            m.characters.every(isCharacter)) hooks.roster?.(m.characters, m.canChoose === true, m.seats, m.capacity ?? 2);
        // A reconnect can miss start even if this client played the previous epoch.
        const restoring = m.epoch > epoch;
        const rebuild = m.checkpoint?.floorHistory && lobbyEpoch !== m.epoch;
        if (m.checkpoint && (restoring || rebuild || m.frame > frame)) {
          if (!restoring && m.frame > frame) gaps += m.frame - frame - 1;
          epoch = m.epoch;
          frame = m.frame;
          last = m.checkpoint.ticks;
          hooks.state({ ...m.checkpoint, sounds: [] });
        }
        const offline = m.seats.includes('offline');
        const ready = m.seats[index] === 'ready';
        lobbyEpoch = m.epoch;
        waiting = ready;
        const label = m.finished ? 'GAME OVER · ' + m.score : '房间 ' + code;
        offlineTitle = offline ? label : '';
        shownSeconds = Infinity;
        if (offline && Number.isInteger(m.seconds) && m.seconds >= 0) return showRemaining(m.seconds);
        const others = m.seats.filter((status: string,i: number) => i !== index && status !== 'left');
        const allReady = others.length > 0 && others.every((s: string) => s === 'ready');
        capacity = m.capacity ?? 2;
        const group = capacity > 2;
        hooks.lobby(label, '你是 P' + (index + 1) + '　' +
          (offline ? '等待断线重连' : !others.length ? '等待好友加入' : allReady ? '队友已准备' : '队友未准备') +
          (ready ? '　已准备' : '') + (group ? '\n' + (others.length + 1) + '/' + m.capacity + ' 人 · ' +
            (m.finished ? '全员准备再开' : m.ticks ? '全员准备继续' : '至少两人，全员准备开局') : '\n联机采用标准速度和规则，使用本机移动与射击键'),
          offline || (ready && allReady) ? '' : ready ? '取消准备' :
            m.finished ? '再来一局' : m.ticks ? '准备继续' : '准备');
      } else if (m.type === 'start') {
        if (m.epoch <= Math.max(epoch, lobbyEpoch)) return;
        pausing = false;
        offlineTitle = '';
        waiting = false;
        active = true;
        lastSnapshot = measured = lastMessage;
        snapshotRate = frames = sent = received = 0;
        epoch = m.epoch;
        frame = seq = delay = 0;
        previous = pending = undefined;
        hooks.start(!m.ticks);
      } else if (m.type === 'state') {
        if (!active || m.epoch !== epoch || m.frame <= frame) return;
        lastSnapshot = lastMessage;
        gaps += m.frame - frame - 1;
        frame = m.frame;
        frames++;
        entities = m.state.enemies.length + (m.state.team?.filter((s: {departed?: boolean}) => !s.departed).length ?? 2);
        last = m.state.ticks;
        const accepted = m.ack?.[index];
        if (Number.isSafeInteger(accepted) && accepted >= 0 && accepted <= seq) hooks.acknowledged?.(accepted);
        // Preserve the final scene while the pause travels to the host.
        hooks.state(pausing ? {...m.state, sounds: []} : m.state);
        if (lastMessage - measured >= 1000) report(lastMessage);
      } else if (m.type === 'pong') {
        if (m.epoch === lobbyEpoch) showRemaining(m.seconds);
        ping = Math.max(0, Date.now() - m.time);
        stale = m.stale;
        if (m.epoch === epoch) delay = Math.max(0, m.frame - frame) + Math.round(ping / 80);
      }
    };
    socket.onclose = e => {
      if (stopped || retired || current !== socket) return;
      cancelWakeups();
      retired = true;
      hooks.disconnected?.();
      offlineTitle = '';
      active = false;
      if (e.code >= 4000 && e.reason !== 'busy' && e.reason !== 'timeout') {
        stopped = true;
        hooks.end();
        clearInterval(timer);
        const reasons: Record<string,string> = { started: '对局已开始，仅原玩家可回房', version: '多人房间请使用新版网页', full: '房间已满', missing: '未找到房间', expired: '重连超时',
          'host-left': '房主已退出', 'guest-left': '队友已退出', map: '地图加载失败',
          replaced: '已在其他页面恢复对局' };
        canRehost = !!hooks.rehost && ['expired','missing','host-left','guest-left'].includes(e.reason);
        const reason = e.reason === 'missing' && key ? '原房间已关闭' : reasons[e.reason];
        hooks.lobby('联机结束', reason ?? '连接失败，请返回主菜单重试', canRehost ? '建新房' : '');
        return;
      }
      if (offline) {
        hooks.lobby('网络已断开', '联网后自动重连，房间保留时间有限', '重试');
        return;
      }
      // A lost handshake cannot have allocated a seat. Once join is sent,
      // avoid a second anonymous join when the seat reply may have been lost.
      if (hooks.retryHandshake && !key && !joined && e.code === 1006 && attempts < 2) {
        attempts++;
        hooks.lobby('正在连接', '实时连接未建立，正在重试 ' + attempts + ' / 2', '');
        retryTimer = setTimeout(open, attempts === 1 ? 400 : 1200);
        return;
      }
      if (!key || ++attempts > 12 || e.reason === 'busy') {
        retryable = true;
        const detail = e.reason === 'busy' ? '服务器已满，请稍后重试' :
          e.reason === 'timeout' ? '连接超时，请检查网络' :
          key ? '自动重连未成功，请检查网络' : '无法连接，请检查网络和房间服务';
        hooks.lobby('连接失败', detail, '重试');
        return;
      }
      const hint = e.reason === 'stalled' ? '画面同步中断 · ' : e.reason === 'timeout' ? '连接超时 · ' : '';
      hooks.lobby('正在重连', hint + '第 ' + attempts + ' / 12 次尝试', '');
      retryTimer = setTimeout(open, 1000);
    };
  }
  function report(now: number) {
    const seconds = Math.max(0.001, (now - measured) / 1000);
    measured = now;
    if (active) snapshotRate = Math.round(frames / seconds);
    hooks.stats('P' + (index + 1) + ' · ' + ping + 'ms · 快照 ' + snapshotRate + '/25 Hz · 帧 ' + last +
      ' · ' + entities + ' 实体 · ↑' + (sent/1024/seconds).toFixed(1) + ' ↓' + (received/1024/seconds).toFixed(1) + ' KB/s' +
      ' · 估延 ' + delay + ' 帧 · 缺帧 ' + gaps + ' · 旧输入 ' + stale + ' · 重连 ' + reconnects);
    sent = received = frames = 0;
  }
  const timer = setInterval(() => {
    if (retryable || retired) return;
    const now = Date.now();
    if (active && now - lastSnapshot >= 3000) return disconnect('stalled');
    if (now - lastMessage >= 7000) return disconnect('timeout');
    send({ type: 'ping', time: now });
    if (!active || now - measured >= 1500) report(now);
  }, 1000);

  open();
  return {
    get capacity() { return capacity; },
    get index() { return index; },
    get ended() { return stopped; },
    network(connected: boolean) {
      if (stopped || retryable) return;
      if (!connected) {
        if (offline) return;
        offline = true;
        cancelWakeups();
        if (!retired) disconnect('offline');
        else hooks.lobby('网络已断开', '联网后自动重连，房间保留时间有限', '重试');
        return;
      }
      if (offline || retryTimer !== undefined) {
        if (offline) attempts++;
        offline = false;
        hooks.lobby('正在重连', '网络已恢复，正在连接房间', '');
        open();
      } else if (!retired && socket.readyState === 1 && probeTimer === undefined) {
        // Some phones report a network change without reporting a loss first.
        probeTimer = setTimeout(() => disconnect('timeout'), 1200);
        send({ type: 'ping', time: Date.now() });
      }
    },
    leave() {
      canRehost = false;
      cancelWakeups();
      stopped = true;
      clearInterval(timer);
      send({ type: 'leave' });
      socket?.close();
    },
    ready() {
      if (canRehost) {
        canRehost = false;
        // Carry only the map and difficulty. Never reuse the old seat or invitation.
        hooks.rehost?.(code.slice(0,3));
        return;
      }
      if (stopped) return;
      if (!retryable && !offline) {
        if (!active) send({ type: waiting ? 'unready' : 'ready', epoch: lobbyEpoch });
        return;
      }
      offline = retryable = false;
      attempts = 0;
      hooks.lobby('正在连接', '正在重新连接房间服务', '');
      open();
    },
    choose: (character: Character) => send({ type: 'character', character }),
    pause() {
      if (stopped || (active && pausing)) return;
      pausing = active;
      previous = pending = undefined;
      send({ type: 'pause' });
    },
    pickCard(wave:number,card:number) {
      if (active && !pausing) send({type:'choose',epoch,wave,card});
    },
    resetInput() { previous=pending=undefined; },
    input,
  };
}
