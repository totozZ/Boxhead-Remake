import { build } from 'vite';
import { readBundle } from '../extraction/bundle.ts';
import { writeFileSync, statSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const root = '.local/web/remake-assets';
const bundle = readBundle(root,'wechat');
const json = name => JSON.parse(bundle.get(name + '.json').toString());
const orientation = process.argv.includes('--landscape') ? 'landscape' : 'portrait';
const outDir = '.local/wechat-' + orientation;
const {hashes, web, ...manifest} = json('manifest');
const rooms = Array.from({ length: 18 }, (_, i) => json(i === 11 ? 'room' : 'room-' + (i+1)));
const endpoint = new URL(process.env.WECHAT_SOCKET || 'ws://127.0.0.1:5174/play');
if (!['ws:', 'wss:'].includes(endpoint.protocol) || endpoint.username || endpoint.password ||
    endpoint.search || endpoint.hash || endpoint.pathname !== '/play') throw Error('Invalid WECHAT_SOCKET');
await build({ define: { __SOCKET_URL__: JSON.stringify(endpoint.href) }, configFile: false, publicDir: false, build: {
  outDir, emptyOutDir: false, target: 'es2019',
  lib: { entry: 'src/wechat/game.ts', name: 'Boxhead', formats: ['iife'], fileName: () => 'game.js' },
}});
const write = (name, data) => writeFileSync(join(outDir, name), JSON.stringify(data, null, 2));
write('game.json', { deviceOrientation: orientation, showStatusBar: false });
write('project.config.json', { compileType: 'game', appid: 'touristappid',
  projectname: 'Boxhead-Local-' + orientation, setting: { es6: false, minified: false } });
mkdirSync(join(outDir, 'assets'), { recursive: true });
const pack = gzipSync(JSON.stringify({ rooms, manifest, xsi: json('xsi') }), { level: 9 });
writeFileSync(join(outDir, 'assets/data.bin'), pack);
let size = pack.length + statSync(join(outDir,'game.js')).size;
for (const file of new Set(Object.values(manifest.files))) {
  const data = bundle.get(file);
  writeFileSync(join(outDir, 'assets', file), data);
  size += data.length;
}
console.log(outDir, 'game.js + local assets:', size, 'bytes');
