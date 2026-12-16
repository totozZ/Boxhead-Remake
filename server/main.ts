import { createServer as http, type RequestListener } from 'node:http';
import { createServer as https } from 'node:https';
import { networkInterfaces } from 'node:os';
import { readFileSync, readdirSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { readBundle } from '../tools/extraction/bundle';
import { playtest } from './playtest';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { createHash } from 'node:crypto';
import { attachRooms } from './rooms';
import { discovery } from './discovery';
import { privateIPv4, roomPort } from '../src/remake/lan';
import type { Room } from '../src/remake/core';

const root = resolve(process.env.BOXHEAD_WEB || 'dist-remake');
const trial = process.argv[2] === '--playtest' ? playtest(process.argv.includes('--public')) : undefined;
const lan = process.argv[2] === '--lan';
const host = lan ? process.argv[3] : '127.0.0.1';
const nic = Object.values(networkInterfaces()).flat().find(n => n?.address === host && n.family === 'IPv4');
if (lan && (!nic || nic.internal || !privateIPv4(host))) throw Error('请选择本机局域网 IPv4 地址');
const { BOXHEAD_CERT: cert, BOXHEAD_KEY: key } = process.env;
if (trial && (cert || key)) throw Error('内测入口使用本机 HTTP，请先清除 BOXHEAD_CERT 和 BOXHEAD_KEY');
if (!!cert !== !!key || (lan && cert)) throw Error('独立 HTTPS 模式需同时配置证书与密钥，局域网发现模式使用 HTTP');
const port = trial ? 0 : lan ? roomPort : Number(process.env.BOXHEAD_PORT ?? roomPort);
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
// Combine small sprites in memory only. Keep the checked resource manifest intact.
const manifest = JSON.parse(files.get('/remake-assets/manifest.json')!.toString());
const sprites: Record<string,string> = {};
for (const file of Object.values<string>(manifest.files)) {
  if (file.endsWith('.png')) sprites[file] = files.get('/remake-assets/' + file)!.toString('base64');
}
files.set('/remake-assets/browser.json',Buffer.from(JSON.stringify({
  files:manifest.files, symbols:manifest.symbols, sprites,
})));
files.set('/index.html',Buffer.from(files.get('/index.html')!.toString().replace('<title>',
  '<meta name="bundled-sprites" content="1"><title>')));
if (trial) {
  const html = files.get('/index.html')!.toString();
  const version = createHash('sha256').update(html).digest('hex').slice(0,8);
  files.set('/index.html',Buffer.from(html.replace('<title>',
    '<meta name="playtest" data-version="' + version + '" content="' + trial.access + '"><title>').replace('2–4 人联机 · ONLINE','2–4 人联机 · ' + version)));
  console.log('网页版本 ' + version);
}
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

const brotli = new Map<string,Buffer>();
const compressed = new Map<string,Buffer>();
for (const [path,data] of files) {
  if (data.length > 1024 && /\.(json|html|js|css)$/.test(path)) {
    if (path.endsWith('/xsi.json')) {
      brotli.set(path,brotliCompressSync(data,{params:{[constants.BROTLI_PARAM_QUALITY]:6}}));
    }
    const zipped = gzipSync(data, {level: 5});
    if (zipped.length < data.length) compressed.set(path,zipped);
  }
}
function encoding(header = '', hasBr = false) {
  let gzip = 0, br = 0;
  for (const item of header.split(',')) {
    const [coding, weight = 'q=1'] = item.trim().toLowerCase().split(/\s*;\s*/);
    if (!/^q=(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(weight)) continue;
    if (coding === 'gzip') gzip = Number(weight.slice(2));
    if (coding === 'br' && hasBr) br = Number(weight.slice(2));
  }
  return br && br >= gzip ? 'br' : gzip ? 'gzip' : undefined;
}

const serve: RequestListener = (req,res) => {
  const path = (req.url ?? '').split('?')[0] || '/';
  const file = path === '/' ? '/index.html' : path;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control','no-cache');
  if (trial && !trial.allow(req,res)) return;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405,{Allow:'GET, HEAD'}).end();
    return;
  }
  if (path === '/health') {
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(rooms.counts()));
    return;
  }
  let data = files.get(file);
  if (!data) { res.writeHead(404).end(); return; }
  const zipped = compressed.get(file);
  if (zipped) {
    res.setHeader('Vary','Accept-Encoding');
    const coding = encoding(req.headers['accept-encoding'],brotli.has(file));
    if (coding) {
      data = coding === 'br' ? brotli.get(file)! : zipped;
      res.setHeader('Content-Encoding',coding);
    }
  }
  res.writeHead(200,{'Content-Type':types[extname(file)],'Content-Length':data.length});
  res.end(req.method === 'HEAD' ? undefined : data);
};
const server = cert && key
  ? https({cert:readFileSync(cert),key:readFileSync(key)},serve)
  : http(serve);
server.on('upgrade', (req,socket) => {
  if (req.url !== '/play') socket.destroy();
});
const rooms = attachRooms(server, id => ({...maps[id-1], origins, devilHands}), trial?.authorized);
server.listen(port, host, () => {
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('未能读取监听地址');
  if (trial) return trial.start('http://' + host + ':' + address.port, stop, address => {
    // Only the tunnel's validated HTTPS origin may be used for invitations.
    const html = files.get('/index.html')!.toString();
    const page = Buffer.from(html.replace('<title>', '<meta name="invite-origin" content="' + address + '"><title>'));
    files.set('/index.html', page);
    compressed.set('/index.html', gzipSync(page, {level: 5}));
  });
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
if (!trial) {
  process.once('SIGTERM',stop);
  process.once('SIGINT',stop);
}
