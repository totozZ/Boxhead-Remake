import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { expect, it } from 'vitest';
import { readBundle } from '../tools/extraction/bundle';

function fixture() {
  const ids = ['580-6','637-2','642-2','680',...Array.from({length:142},(_,i)=>String(i))];
  const files = Object.fromEntries(ids.map(id=>[id,id+'.png']));
  const web = Array.from({length:28},(_,i)=>'preview-'+i+'.png');
  const data = new Map<string,Buffer>();
  const hashes: Record<string,string> = {};
  function add(name: string, value = name) {
    const bytes = Buffer.from(value);
    hashes[name] = createHash('sha256').update(bytes).digest('hex');
    data.set(name,bytes);
  }
  for (const name of [...Object.values(files),...web,'xsi.json']) add(name);
  for (let i=1;i<=18;i++) if (i!==12) add('room-'+i+'.json');
  add('room.json',JSON.stringify({origins:{'8/Walk':[], '10/Walk':[]}}));
  const manifest = {version:2,files,web,hashes};
  data.set('unlisted.wav',Buffer.from('old'));
  function load(target: 'web' | 'wechat') {
    return readBundle('fixture',target,path=>{
      const name = basename(path);
      if (name==='manifest.json') return Buffer.from(JSON.stringify(manifest));
      const bytes = data.get(name);
      if (!bytes) throw Error('missing');
      return bytes;
    });
  }
  return {data,manifest,load};
}

it('only includes listed media and keeps web-only files out of the mini game', () => {
  const {load,data} = fixture();
  expect(load('web').size).toBe(194);
  expect(load('web').has('unlisted.wav')).toBe(false);
  data.delete('preview-1.png');
  expect(load('wechat').size).toBe(166);
  expect(()=>load('web')).toThrow('preview-1.png');
});

it('rejects damaged media, old manifests and missing shared clips before packaging', () => {
  const {load,data,manifest} = fixture();
  manifest.version = 1;
  expect(()=>load('web')).toThrow('npm run extract');
  manifest.version = 2;
  data.set('642-2.png',Buffer.from('wrong'));
  expect(()=>load('wechat')).toThrow('642-2.png');
  data.set('642-2.png',Buffer.from('642-2.png'));
  data.delete('room.json');
  expect(()=>load('web')).toThrow('room.json');
});

it('rejects file references outside the bundle', () => {
  const {load,manifest} = fixture();
  manifest.files[680] = '../680.png';
  expect(()=>load('wechat')).toThrow('manifest.json');
});
