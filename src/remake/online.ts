import type { Input } from './core';
import type { Snapshot } from './snapshot';

export function roomURL(code: string) {
  return '?mode=coop&room=' + Number(code.slice(0, 2)) + '&difficulty=' + code[2] + '&online=' + code;
}

export function connectRoom(code: string, hooks: {
  lobby: (title: string, status: string, action: string) => void;
  start: (reset: boolean) => void;
  state: (state: Snapshot) => void;
}) {
  const info = document.querySelector<HTMLElement>('#netinfo')!;
  const invite = document.querySelector<HTMLInputElement>('#invite')!;
  let socket: WebSocket, index = 0, key = '', stopped = false, attempts = 0;
  let received = 0, sent = 0, ping = 0, frames = 0, entities = 0, last = 0;
  let lastMessage = performance.now();
  const send = (data: object) => {
    if (socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 8192) return;
    const text = JSON.stringify(data);
    socket.send(text);
    sent += text.length;
  };
  function open() {
    socket = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/play');
    lastMessage = performance.now();
    socket.onopen = () => send({ type: 'join', code, key });
    socket.onmessage = e => {
      lastMessage = performance.now();
      received += e.data.length;
      const m = JSON.parse(e.data);
      if (m.type === 'seat') {
        attempts = 0;
        index = m.index;
        key = m.key;
        code = m.code;
        history.replaceState(null, '', roomURL(code));
        invite.hidden = false;
        invite.onclick = async () => {
          try {
            await navigator.clipboard.writeText(location.href);
            invite.value = '已复制邀请链接';
          } catch { window.prompt('复制邀请链接', location.href); }
        };
      } else if (m.type === 'lobby') {
        const offline = m.seats.includes('offline');
        const ready = m.seats[index] === 'ready';
        const label = m.finished ? 'GAME OVER · ' + m.score : '房间 ' + code;
        const other = m.seats[1 - index];
        hooks.lobby(label, '你是 P' + (index + 1) + '　' +
          (offline ? '等待断线重连' : !other ? '等待好友加入' : other === 'ready' ? '队友已准备' : '队友未准备') +
          (ready ? '　已准备' : '') + '\n联机采用标准速度和规则，使用本机移动与射击键',
          offline || ready ? '' : m.finished ? '再来一局' : m.ticks ? '准备继续' : '准备');
      } else if (m.type === 'start') hooks.start(!m.ticks);
      else if (m.type === 'state') {
        frames++;
        entities = m.state.enemies.length + 2;
        last = m.state.ticks;
        hooks.state(m.state);
      } else if (m.type === 'pong') ping = Math.round(performance.now() - m.time);
    };
    socket.onclose = e => {
      if (stopped) return;
      if (e.code >= 4000 || ++attempts > 12 || !key) {
        stopped = true;
        invite.hidden = true;
        clearInterval(timer);
        const reasons: Record<string,string> = { full: '房间已满', missing: '未找到房间', expired: '重连超时',
          'host-left': '房主已退出', 'guest-left': '队友已退出', map: '地图加载失败' };
        hooks.lobby('联机结束', reasons[e.reason] ?? '连接失败，请返回主菜单重试', '');
        return;
      }
      hooks.lobby('正在重连', '第 ' + attempts + ' 次尝试', '');
      setTimeout(open, 1000);
    };
  }
  const timer = setInterval(() => {
    if (socket.readyState === WebSocket.OPEN && performance.now() - lastMessage > 7000) socket.close();
    send({ type: 'ping', time: performance.now() });
    info.textContent = 'P' + (index + 1) + ' · ' + ping + 'ms · ' + frames + ' Hz · 帧 ' + last +
      ' · ' + entities + ' 实体 · ↑' + (sent/1024).toFixed(1) + ' ↓' + (received/1024).toFixed(1) + ' KB/s';
    sent = received = frames = 0;
  }, 1000);
  document.querySelector('#back')!.addEventListener('click', () => send({ type: 'leave' }));
  open();
  return {
    get index() { return index; },
    ready: () => send({ type: 'ready' }),
    pause: () => send({ type: 'pause' }),
    input: (input: Input) => send({ ...input, type: 'input' }),
  };
}
