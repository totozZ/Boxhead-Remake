import { gunzipSync, strFromU8 } from 'fflate';
import { Game } from '../remake/core';
import { Renderer, type Scene, type Xsi } from '../remake/render';
import { TouchInput } from '../remake/touch';

type Finger = { identifier: number; clientX: number; clientY: number };
type Listener = (event: { changedTouches: Finger[] }) => void;
type Sound = { src: string; play(): void; stop(): void };
type Pack = { rooms: Scene[]; xsi: Xsi; manifest: {
  files: Record<string, string>; symbols: Record<string, string>;
} };
declare const wx: {
  createCanvas(): HTMLCanvasElement;
  createImage(): HTMLImageElement;
  createInnerAudioContext(): Sound;
  getFileSystemManager(): { readFileSync(path: string): ArrayBuffer };
  getWindowInfo(): { windowWidth: number; windowHeight: number; pixelRatio: number;
    safeArea?: { left: number; right: number; top: number; bottom: number } };
  getStorageSync(key: string): unknown;
  setStorageSync(key: string, value: number): void;
  onHide(cb: () => void): void;
  onShow(cb: () => void): void;
  onWindowResize(cb: () => void): void;
  onTouchStart(cb: Listener): void;
  onTouchMove(cb: Listener): void;
  onTouchEnd(cb: Listener): void;
  onTouchCancel(cb: Listener): void;
};

const screen = wx.createCanvas();
const c = screen.getContext('2d')!;
function surface(w: number, h: number) {
  const canvas = wx.createCanvas();
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d')!;
}
const scene = surface(640, 480);
const touch = new TouchInput();
const sounds = new Map<number, Sound>();
const images: Record<string, HTMLImageElement> = {};
let pack: Pack, game: Game, renderer: Renderer;
let room = 12, running = false, visible = true, muted = false;
let width = 0, height = 0, ratio = 1, left = 0, top = 0;
let joystick = { x: 0, y: 0 };
let previous = 0, elapsed = 0;
const zones = new Map<string, { x: number; y: number; r: number }>();
const names = ['Boxy','Buttons','Mazey','Gladiator','Strip','Tight','Columns','Castle',
  'Big Boxy','Recty','Patchy','Forest Box','Tight 2','Massive','Thin Line','4 Castles','The Strips','Big One'];

function resize() {
  const w = wx.getWindowInfo();
  ratio = Math.min(2, w.pixelRatio || 1);
  screen.width = Math.round(w.windowWidth * ratio);
  screen.height = Math.round(w.windowHeight * ratio);
  left = w.safeArea?.left ?? 0;
  top = (w.safeArea?.top ?? 0) + 44;
  width = (w.safeArea?.right ?? w.windowWidth) - left;
  height = (w.safeArea?.bottom ?? w.windowHeight) - top;
  clear();
}
function clear() {
  touch.clear();
  joystick = { x: 0, y: 0 };
}
function pause() {
  running = false;
  clear();
  for (const sound of sounds.values()) sound.stop();
}
function text(label: string, x: number, y: number, size = 15, color = '#fff') {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold ' + size + 'px sans-serif';
  c.fillStyle = color;
  c.fillText(label, x, y);
}
function circle(x: number, y: number, r: number, color: string) {
  c.beginPath();
  c.arc(x,y,r,0,2*Math.PI);
  c.fillStyle = color;
  c.fill();
}
function zone(id: string, label: string, x: number, y: number, r: number, color = '#35363a') {
  zones.set(id, { x, y, r });
  circle(x,y,r,color);
  text(label,x,y,Math.min(17,r*.62));
}
function draw() {
  zones.clear();
  c.save();
  c.scale(ratio, ratio);
  c.fillStyle = '#101114';
  c.fillRect(0,0,screen.width/ratio,screen.height/ratio);
  c.translate(left,top);
  const wide = width > height;
  const size = Math.min(width * (wide ? .64 : 1), (height - (wide ? 64 : 235)) * 4/3);
  const cx = width / 2, x = cx - size/2, y = 30, bottom = y + size*.75;
  c.drawImage(scene.canvas,x,y,size,size*.75);
  text('HP ' + Math.ceil(game.player.hp) + '     WAVE ' + game.wave + '     ' + game.score + '  ×' + game.multiplier,cx,13);
  text(['','PISTOL ∞','UZI ' + game.ammo,'SHOTGUN ' + game.shells][game.weapon], cx,bottom+18,16,'#ffc354');
  if (running) {
    const radius = Math.min(62, width*.078 + (wide ? 0 : 27));
    const sy = wide ? height*.68 : Math.min(height-70, bottom + 166);
    const sx = wide ? width*.095 : width*.21;
    zone('stick','',sx,sy,radius);
    circle(sx+joystick.x*radius*.58, sy+joystick.y*radius*.58,radius*.39,'#eee');
    zone('shoot','射击',width-sx,sy,Math.min(46,radius),'#be2a20');
    zone('cycle','切换',width-sx,sy-86,29);
    zone('pause','暂停',wide ? sx : cx,wide ? 30 : sy,24);
  } else {
    const cy = y + size*.375;
    c.fillStyle = '#080808dc';
    c.fillRect(x,cy-65,size,130);
    text(game.result || (game.ticks ? '已暂停' : 'BOXHEAD'),cx,cy-42,22);
    text(room + ' / ' + names[room-1].toUpperCase(),cx,cy-11);
    zone('prev','‹',cx-108,cy,23);
    zone('next','›',cx+108,cy,23);
    zone('play',game.ticks && !game.result ? '继续' : '开始',cx,cy+32,26,'#bd281e');
    zone('audio',muted ? '静音' : '音效',cx+84,cy+38,21);
    if (game.ticks) zone('reset','重开',cx-84,cy+38,21);
  }
  c.restore();
}
function select(id: number) {
  room = (id+17)%18+1;
  const base = pack.rooms[11];
  const map = { ...pack.rooms[room-1], origins: base.origins, devilHands: base.devilHands };
  game = new Game(map, Math.floor(Math.random()*2147483647));
  renderer = new Renderer(scene,{ room: map, images, xsi: pack.xsi },game.best,surface);
  renderer.draw(game);
  try { wx.setStorageSync('room',room); } catch { /* Session only. */ }
  draw();
}
function frame() {
  const now = Date.now();
  if (visible && running) {
    elapsed += Math.max(0,Math.min(200,now-previous));
    if (elapsed >= 40) {
      while (elapsed >= 40 && running) {
        elapsed -= 40;
        const input = touch.sample();
        game.step({ ...input, weapon: input.cycle ? game.cycle(1) : undefined });
        renderer.stamp(game);
        if (!muted) for (const id of game.sounds) {
          const sound = sounds.get(id);
          sound?.stop();
          sound?.play();
        }
        if (game.result) pause();
      }
      renderer.draw(game);
      draw();
    }
  }
  previous = now;
  requestAnimationFrame(frame);
}
function move(f: Finger) {
  const z = zones.get('stick');
  if (!z) return;
  const pos = touch.move(f.identifier,(f.clientX-left-z.x)/z.r,(f.clientY-top-z.y)/z.r);
  if (pos) joystick = pos;
}
function begin(f: Finger) {
  for (const [id,z] of zones) {
    if (Math.hypot(f.clientX-left-z.x,f.clientY-top-z.y)>z.r) continue;
    if (id === 'stick' || id === 'shoot' || id === 'cycle') {
      touch.begin(f.identifier,id);
      move(f);
    } else if (id === 'pause') pause();
    else if (id === 'prev' || id === 'next') select(room+(id==='prev'?-1:1));
    else if (id === 'audio') {
      muted = !muted;
      try { wx.setStorageSync('mute', Number(muted)); } catch { /* Session only. */ }
    } else {
      if (game.result || id === 'reset') select(room);
      elapsed = 0;
      previous = Date.now();
      running = true;
    }
    draw();
    break;
  }
}
async function boot() {
  resize();
  c.save();
  c.scale(ratio,ratio);
  text('BOXHEAD  /  加载中',left+width/2,top+height/2);
  c.restore();
  const data = wx.getFileSystemManager().readFileSync('assets/data.bin');
  pack = JSON.parse(strFromU8(gunzipSync(new Uint8Array(data))));
  await Promise.all(Object.entries(pack.manifest.files).map(async ([id,file]) => {
    const src = 'assets/' + file;
    if (file.endsWith('.wav')) {
      const sound = wx.createInnerAudioContext();
      sound.src = src;
      sounds.set(+id,sound);
    } else {
      const img = wx.createImage();
      await new Promise<void>((resolve,reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(Error(src));
        img.src = src;
      });
      images[id] = img;
      if (pack.manifest.symbols[id]) images[pack.manifest.symbols[id]] = img;
    }
  }));
  try {
    const saved = Number(wx.getStorageSync('room'));
    if (Number.isInteger(saved) && saved >= 1 && saved <= 18) room = saved;
    muted = wx.getStorageSync('mute') === 1;
  } catch { /* Defaults. */ }
  resize();
  select(room);
  wx.onTouchStart(e => e.changedTouches.forEach(begin));
  wx.onTouchMove(e => e.changedTouches.forEach(move));
  wx.onTouchEnd(e => e.changedTouches.forEach(f => {
    if (touch.move(f.identifier,0,0)) joystick = { x: 0, y: 0 };
    touch.end(f.identifier);
  }));
  wx.onTouchCancel(clear);
  wx.onHide(() => { visible = false; pause(); });
  wx.onShow(() => { visible = true; resize(); draw(); });
  wx.onWindowResize(() => { resize(); draw(); });
  requestAnimationFrame(frame);
}
boot().catch(error => {
  console.error(error);
  text('资源加载失败',left + width/2,top + height/2 + 32);
});
