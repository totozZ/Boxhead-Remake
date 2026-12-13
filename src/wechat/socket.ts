import type { RoomSocket } from '../remake/session';

declare const __SOCKET_URL__: string;
export const defaultEndpoint = __SOCKET_URL__;
interface Task {
  send(options: {data: string; fail(): void; complete(): void}): void;
  close(options: object): void;
  onOpen(cb: () => void): void;
  onMessage(cb: (event: {data: string | ArrayBuffer}) => void): void;
  onClose(cb: (event: {code: number; reason: string}) => void): void;
  onError(cb: () => void): void;
}
declare const wx: { connectSocket(options: {url: string; protocols: string[]; tcpNoDelay: boolean}): Task };

export function openSocket(url = __SOCKET_URL__): RoomSocket {
  let task: Task | undefined;
  const socket: RoomSocket = {
    readyState: 0, bufferedAmount: 0, onopen: null, onmessage: null, onclose: null,
    send(data) {
      socket.bufferedAmount += data.length;
      task?.send({ data, fail, complete: () => { socket.bufferedAmount -= data.length; } });
    },
    close: fail,
  };
  const timeout = setTimeout(fail, 8000);
  function finish(code: number, reason: string) {
    if (socket.readyState === 3) return;
    clearTimeout(timeout);
    socket.readyState = 3;
    socket.onclose?.({ code, reason });
  }
  function fail() {
    finish(1006, 'disconnected');
    task?.close({});
  }
  try {
    task = wx.connectSocket({ url, protocols: ['boxhead-v1'], tcpNoDelay: true });
    task.onOpen(() => {
      if (socket.readyState !== 0) return;
      clearTimeout(timeout);
      socket.readyState = 1;
      socket.onopen?.();
    });
    task.onMessage(e => { if (socket.readyState === 1) socket.onmessage?.(e); });
    task.onClose(e => finish(e.code, e.reason));
    task.onError(fail);
  } catch { setTimeout(fail, 0); }
  return socket;
}
