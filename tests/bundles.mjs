// Compare built clients with the local extraction. Never upload or copy assets.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { readBundle } from '../tools/extraction/bundle.ts';

const expected = readBundle('.local/web/remake-assets','web');
const dist = 'dist-remake/remake-assets';
const json = name => JSON.parse(expected.get(name).toString());
const {hashes,web,...manifest} = json('manifest.json');
const media = Object.values(manifest.files);
const rooms = Array.from({length:18},(_,i)=>json(i===11?'room.json':'room-'+(i+1)+'.json'));
assert.deepEqual(readdirSync(dist).sort(),[...expected.keys()].sort());
for (const [name,bytes] of expected)
  assert.ok(bytes.equals(readFileSync(join(dist,name))), 'Web bundle differs: '+name);
for (const orientation of ['portrait','landscape']) {
  const root = '.local/wechat-'+orientation;
  const assets = join(root,'assets');
  assert.equal(JSON.parse(readFileSync(join(root,'game.json'))).deviceOrientation,orientation);
  assert.deepEqual(readdirSync(assets).sort(),['data.bin',...media].sort());
  const pack = JSON.parse(gunzipSync(readFileSync(join(assets,'data.bin'))));
  assert.deepEqual(pack.manifest,manifest);
  assert.deepEqual(pack.rooms,rooms,orientation+' map data differs');
  assert.deepEqual(pack.xsi,json('xsi.json'),orientation+' animation data differs');
  for (const name of media)
    assert.ok(expected.get(name).equals(readFileSync(join(assets,name))),orientation+' differs: '+name);
}
console.log('Web and both mini game bundles match the extraction', {
  webOnly:web.length, sharedMedia:media.length, rooms:rooms.length, clips:Object.keys(manifest.animations).length,
});
