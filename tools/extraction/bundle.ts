import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Manifest = {
  version: number;
  hashes: Record<string,string>;
  files: Record<string,string>;
  web: string[];
};

function stale(name: string): never {
  throw Error('本地资源缺失或版本不匹配 ' + name + '，请运行 npm run extract 后重新构建');
}

// Keep the checked bytes for the consumer so it cannot accidentally read a
// different extraction between validation and packing.
export function readBundle(root: string, target: 'web' | 'wechat',
  read: (path: string) => Buffer = readFileSync) {
  const load = (name: string) => {
    try { return read(join(root,name)); }
    catch { return stale(name); }
  };
  const source = load('manifest.json');
  let manifest: Manifest;
  try { manifest = JSON.parse(source.toString()); }
  catch { return stale('manifest.json'); }
  if (manifest?.version !== 2 || !manifest.hashes || !manifest.files ||
      !Array.isArray(manifest.web) || !manifest.files['580-6'] || !manifest.files[680] ||
      !manifest.files['642-2'] || !manifest.files['637-2'])
    stale('manifest.json');
  const names = new Set(Object.values(manifest.files));
  if (names.size !== 146) stale('manifest.json');
  for (const name of names)
    if (typeof name !== 'string' || !/^[\w-]+\.(png|wav)$/.test(name)) stale('manifest.json');
  for (let i = 1; i <= 18; i++) names.add(i === 12 ? 'room.json' : 'room-' + i + '.json');
  names.add('xsi.json');
  if (target === 'web') {
    if (manifest.web.length !== 28 || new Set(manifest.web).size !== 28) stale('manifest.json');
    for (const name of manifest.web) {
      if (typeof name !== 'string' || !/^(preview|menu|portrait)-\d+\.png$/.test(name)) stale('manifest.json');
      names.add(name);
    }
  }
  const files = new Map([['manifest.json',source]]);
  for (const name of names) {
    const data = load(name);
    if (!data.length || createHash('sha256').update(data).digest('hex') !== manifest.hashes[name])
      stale(name);
    files.set(name,data);
  }
  const shared = JSON.parse(files.get('room.json')!.toString());
  if (!shared.origins?.['8/Walk'] || !shared.origins?.['10/Walk']) stale('room.json');
  return files;
}
