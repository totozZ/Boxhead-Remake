import { networkInterfaces } from 'node:os';
import { existsSync } from 'node:fs';

const host = process.argv[2];
const addresses = Object.values(networkInterfaces()).flat().filter(n =>
  n && n.family === 'IPv4' && !n.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address));
const nic = addresses.find(n => n.address === host);
if (!nic) {
  console.log('请使用 npm run lan -- 加上本机局域网 IPv4 地址');
  for (const address of addresses) console.log(address.address);
  process.exitCode = host ? 1 : 0;
} else if (!existsSync('dist-remake/index.html') || !existsSync('.local/host/game.cjs')) {
  throw Error('请先运行 npm run build:remake');
} else {
  process.argv = [process.execPath, '.local/host/game.cjs', '--lan', host];
  await import('../.local/host/game.cjs');
}
