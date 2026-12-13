import { discoveryPort, privateIPv4, query, response } from '../remake/lan';

interface Datagram {
  bind(): number;
  send(opts: {address: string; port: number; message: string}): void;
  onMessage(cb: (e: {message: ArrayBuffer; remoteInfo: {address: string; port: number}}) => void): void;
  onError(cb: () => void): void;
  close(): void;
}
declare const wx: {createUDPSocket(): Datagram};

export function findHost(done: (address: string) => void) {
  const nonce = Array.from({length:16}, () => Math.floor(Math.random()*16).toString(16)).join('');
  let udp: Datagram | undefined, closed = false;
  const timeout = setTimeout(() => finish(''), 3000);
  const retry = setTimeout(send, 900);
  function finish(result?: string) {
    if (closed) return;
    closed = true;
    clearTimeout(timeout);
    clearTimeout(retry);
    try { udp?.close(); } catch { /* Socket may already be closed. */ }
    if (result !== undefined) done(result);
  }
  function send() {
    try {
      udp?.send({address:'255.255.255.255', port:discoveryPort, message:query(nonce)});
    } catch { finish(''); }
  }
  try {
    udp = wx.createUDPSocket();
    udp.onError(() => finish(''));
    udp.onMessage(({message, remoteInfo}) => {
      if (remoteInfo.port !== discoveryPort || !privateIPv4(remoteInfo.address) ||
          message.byteLength !== response(nonce).length) return;
      if (String.fromCharCode(...new Uint8Array(message)) === response(nonce)) finish(remoteInfo.address);
    });
    udp.bind();
    send();
  } catch { finish(''); }
  return () => finish();
}
