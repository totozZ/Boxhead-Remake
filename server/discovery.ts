import { createSocket } from 'node:dgram';
import { answer, discoveryPort } from '../src/remake/lan';

function ipv4(address: string) {
  return address.split('.').reduce((n, byte) => (n << 8) | Number(byte), 0);
}

// Broadcast reception needs a wildcard bind. Respond only on the selected subnet.
export function discovery(address: string, netmask: string, port = discoveryPort) {
  const udp = createSocket('udp4');
  const mask = ipv4(netmask);
  udp.on('message', (message, source) => {
    if (message.length !== 31 || ((ipv4(source.address) ^ ipv4(address)) & mask)) return;
    const reply = answer(message.toString('utf8'));
    if (reply) udp.send(reply, source.port, source.address);
  });
  udp.on('error', err => console.warn('UDP 发现不可用，请手动输入电脑地址', err.message));
  udp.bind(port, address === '127.0.0.1' ? address : '0.0.0.0');
  return udp;
}
