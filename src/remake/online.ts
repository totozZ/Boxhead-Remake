import { session, type RoomHooks, type RoomSocket } from './session';

export function roomURL(code: string) {
  return '?mode=coop&room=' + Number(code.slice(0, 2)) + '&difficulty=' + code[2] + '&online=' + code;
}

export function connectRoom(code: string, hooks: RoomHooks) {
  const info = document.querySelector<HTMLElement>('#netinfo')!;
  const invite = document.querySelector<HTMLInputElement>('#invite')!;
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/play';
  // Some engines lose replaceState data on reload. Never claim the tab's backup
  // on a new navigation, including links opened with a copied sessionStorage.
  const backup = 'boxhead-remake.reload-seat.v1';
  let saved = history.state;
  try {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (!saved && navigation?.type === 'reload') saved = JSON.parse(sessionStorage.getItem(backup) ?? 'null');
    else if (!saved) sessionStorage.removeItem(backup);
  } catch { /* Storage may be unavailable. */ }
  const resumeKey = code.length === 9 && saved?.code === code &&
    typeof saved.key === 'string' && /^[a-f0-9]{40}$/.test(saved.key) ? saved.key : '';
  function forgetSeat() {
    invite.hidden = true;
    history.replaceState(null, '');
    try { sessionStorage.removeItem(backup); } catch { /* Optional recovery. */ }
  }
  const room = session(code, () => {
    const socket = new WebSocket(url);
    socket.binaryType = 'arraybuffer';
    return socket as RoomSocket;
  }, {
    ...hooks,
    maxPlayers: 4,
    stats(text) { info.textContent = text; },
    retryHandshake: true,
    disconnected() { invite.hidden = true; },
    end: forgetSeat,
    rehost(settings) { location.replace(roomURL(settings) + '&capacity=' + room.capacity); },
    seat(code, _index, key) {
      history.replaceState({code, key}, '', roomURL(code));
      try { sessionStorage.setItem(backup, JSON.stringify({code,key})); } catch { /* Optional recovery. */ }
      invite.hidden = false;
      const share = matchMedia('(any-pointer: coarse)').matches && typeof navigator.share === 'function';
      invite.value = share ? '分享邀请' : '复制邀请链接';
      invite.onclick = async () => {
        const external = document.querySelector<HTMLMetaElement>('meta[name="invite-origin"]')?.content;
        const target = new URL(roomURL(code), external || location.href);
        const access = document.querySelector<HTMLMetaElement>('meta[name="playtest"]')?.content;
        if (access && external) target.search='?i='+code+access;
        else if (access) target.searchParams.set('access',access);
        const link = target.href;
        if (share) {
          try {
            await navigator.share({title:(room.capacity > 2 ? 'Boxhead 多人合作 · ' : 'Boxhead 双人合作 · ')+code, url:link});
            return;
          } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') return;
          }
        }
        try {
          await navigator.clipboard.writeText(link);
          invite.value = '已复制邀请链接';
        } catch { window.prompt('复制邀请链接', link); }
      };
    },
  }, resumeKey);
  const online = () => room.network(true);
  const offline = () => room.network(false);
  // A suspended tab may miss the online event, including a back/forward cache restore.
  const foreground = () => {
    if (!document.hidden && navigator.onLine) online();
  };
  document.addEventListener('visibilitychange', foreground);
  window.addEventListener('pageshow', foreground);
  window.addEventListener('online', online);
  window.addEventListener('offline', offline);
  document.querySelector('#back')!.addEventListener('click', () => {
    document.removeEventListener('visibilitychange', foreground);
    window.removeEventListener('pageshow', foreground);
    window.removeEventListener('online', online);
    window.removeEventListener('offline', offline);
    room.leave();
    forgetSeat();
  });
  return room;
}
