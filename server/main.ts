import { createServer as http, type RequestListener } from 'node:http';
import { createServer as https } from 'node:https';
import { networkInterfaces } from 'node:os';
import { readFileSync, readdirSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { readBundle } from '../tools/extraction/bundle';
import { attachRooms } from './rooms';
import { discovery } from './discovery';
import { privateIPv4, roomPort } from '../src/remake/lan';
import type { Room } from '../src/remake/core';

const root = resolve(process.env.BOXHEAD_WEB || 'dist-remake');
const lan = process.argv[2] === '--lan';
const host = lan ? process.argv[3] : '127.0.0.1';
const nic = Object.values(networkInterfaces()).flat().find(n => n?.address === host && n.family === 'IPv4');
if (lan && (!nic || nic.internal || !privateIPv4(host))) throw Error('请选择本机局域网 IPv4 地址');
const { BOXHEAD_CERT: cert, BOXHEAD_KEY: key } = process.env;
if (!!cert !== !!key || (lan && cert)) throw Error('独立 HTTPS 模式需同时配置证书与密钥，局域网发现模式使用 HTTP');
const port = lan ? roomPort : Number(process.env.BOXHEAD_PORT ?? roomPort);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('端口无效');

// Cache one build in memory so a running match never mixes two versions.
const types: Record<string,string> = {
  '.js':'text/javascript', '.css':'text/css', '.png':'image/png',
  '.json':'application/json', '.wav':'audio/wav', '.html':'text/html; charset=utf-8',
};
const files = new Map<string,Buffer>();
files.set('/index.html', readFileSync(join(root,'index.html')));
for (const entry of readdirSync(join(root,'assets'), {withFileTypes:true})) {
  if (!entry.isFile() || !/^[\w.-]+$/.test(entry.name) || !types[extname(entry.name)]) continue;
  files.set('/assets/'+entry.name, readFileSync(join(root,'assets',entry.name)));
}
for (const [name,data] of readBundle(join(root,'remake-assets'),'web'))
  files.set('/remake-assets/'+name,data);
const maps = Array.from({length:18}, (_, i): Room => {
  const file = '/remake-assets/room' + (i === 11 ? '' : '-' + (i+1)) + '.json';
  const bytes = files.get(file);
  if (!bytes) throw Error('缺少地图 ' + file + '，请重新提取并构建');
  const map = JSON.parse(bytes.toString());
  if (map.number !== i+1 || !map.partners?.length) throw Error('地图版本不匹配 ' + file);
  return map;
});
const { origins, devilHands } = maps[11];
if (!origins || !devilHands) throw Error('缺少共享动画数据');

const serve: RequestListener = (req,res) => {
  const path = (req.url ?? '').split('?')[0] || '/';
  const file = path === '/' ? '/index.html' : path;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control','no-cache');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405,{Allow:'GET, HEAD'}).end();
    return;
  }
  if (path === '/health') {
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(rooms.counts()));
    return;
  }
  const data = files.get(file);
  if (!data) { res.writeHead(404).end(); return; }
  res.writeHead(200,{'Content-Type':types[extname(file)],'Content-Length':data.length});
  res.end(req.method === 'HEAD' ? undefined : data);
};
const server = cert && key
  ? https({cert:readFileSync(cert),key:readFileSync(key)},serve)
  : http(serve);
server.on('upgrade', (req,socket) => {
  if (req.url !== '/play') socket.destroy();
});
const rooms = attachRooms(server, id => ({...maps[id-1], origins, devilHands}));
server.listen(port, host, () => {
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('未能读取监听地址');
  console.log((cert ? 'https' : 'http') + '://' + host + ':' + address.port + '/');
  if (lan && nic) {
    const udp = discovery(host, nic.netmask);
    server.once('close', () => { try { udp.close(); } catch { /* Already closed. */ } });
    console.log('微信小游戏可在局域网菜单查找或输入 ' + host);
  }
});
function stop() {
  rooms.stop();
  server.close();
  server.closeAllConnections();
}
process.once('SIGTERM',stop);
process.once('SIGINT',stop);
