import { session, type RoomHooks, type RoomSocket } from './session';

export function roomURL(code: string) {
  return '?mode=coop&room=' + Number(code.slice(0, 2)) + '&difficulty=' + code[2] + '&online=' + code;
}

export function connectRoom(code: string, hooks: RoomHooks) {
  const info = document.querySelector<HTMLElement>('#netinfo')!;
  const invite = document.querySelector<HTMLInputElement>('#invite')!;
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/play';
  const room = session(code, () => {
    const socket = new WebSocket(url);
    socket.binaryType = 'arraybuffer';
    return socket as RoomSocket;
  }, {
    ...hooks,
    stats(text) { info.textContent = text; },
    end() { invite.hidden = true; },
    seat(code) {
      history.replaceState(null, '', roomURL(code));
      invite.hidden = false;
      invite.onclick = async () => {
        try {
          await navigator.clipboard.writeText(location.href);
          invite.value = '已复制邀请链接';
        } catch { window.prompt('复制邀请链接', location.href); }
      };
    },
  });
  document.querySelector('#back')!.addEventListener('click', room.leave);
  return room;
}
