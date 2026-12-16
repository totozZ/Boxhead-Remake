import { gunzipSync, strFromU8 } from 'fflate';
import { readAmmo } from '../remake/core';
import { session } from '../remake/session';
import { FrameMeter } from '../remake/frame-meter';
import { clipVolume } from '../remake/audio';
import { inviteCode, validRoom as valid } from '../remake/invite';
import { baseCharacters, captions, isCharacter, nextCharacter, type Character } from '../remake/characters';
import { applySnapshot } from '../remake/snapshot';
import { findHost } from './discovery';
import { privateIPv4, roomPort } from '../remake/lan';
import { defaultEndpoint, openSocket } from './socket';
import { classicDifficulties as difficulties, Game } from '../remake/core';
import { Renderer, type Scene, type Xsi } from '../remake/render';
import { TouchInput } from '../remake/touch';

type Finger = { identifier: number; clientX: number; clientY: number };
type Listener = (event: { changedTouches: Finger[] }) => void;
type Sound = { src: string; volume: number; play(): void; stop(): void };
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
  setStorageSync(key: string, value: unknown): void;
  getNetworkType?(options: {success(result: { networkType: string }): void; fail(): void}): void;
  onNetworkStatusChange?(cb: (event: { isConnected: boolean }) => void): void;
  onHide(cb: () => void): void;
  onShow(cb: (event?: Launch) => void): void;
  getLaunchOptionsSync(): Launch;
  shareAppMessage(options: {title: string; query: string}): void;
  showKeyboard(options: object): void;
  onKeyboardConfirm(cb: (event: {value: string}) => void): void;
  onWindowResize(cb: () => void): void;
  onTouchStart(cb: Listener): void;
  onTouchMove(cb: Listener): void;
  onTouchEnd(cb: Listener): void;
  onTouchCancel(cb: Listener): void;
};

type Launch = { query?: { room?: string } };
let net: ReturnType<typeof session> | undefined;
let diagnostics = '';
let lanMenu = false, lanHost = '', candidate = '', lanHint = '', enteringIP = false;
let cancelSearch: (() => void) | undefined;
function search() {
  cancelSearch?.();
  lanMenu = true;
  candidate = '';
  lanHint = '正在查找同一网络的电脑…';
  cancelSearch = findHost(ip => {
    candidate = ip;
    lanHint = ip ? '找到 ' + ip : '未发现服务，请手动输入电脑 IP';
    draw();
  });
}
let code = '', heading = '', detail = '', action = '', invitation = '';
let joining = '';
let invalidInvite = false;
type ReturnSeat = { code: string; key: string; host: string; endpoint: string; saved: number };
let returning: ReturnSeat | undefined, confirmReturn = false;
function address(host: string) {
  return host ? 'ws://' + host + ':' + roomPort + '/play' : defaultEndpoint;
}
function saveSeat(value?: ReturnSeat) {
  returning = value;
  try { wx.setStorageSync('returnSeat', value ?? ''); } catch { /* Storage may be unavailable. */ }
}
function loadSeat() {
  const value = wx.getStorageSync('returnSeat') as ReturnSeat | undefined;
  if (!value) return;
  if (typeof value.code === 'string' && valid(value.code) &&
      typeof value.key === 'string' && /^[a-f0-9]{40}$/.test(value.key) &&
      typeof value.host === 'string' && (!value.host || privateIPv4(value.host)) &&
      value.endpoint === address(value.host) && Number.isFinite(value.saved) &&
      value.saved <= Date.now() && Date.now() - value.saved <= 40000) returning = value;
  else saveSeat();
}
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
const meter = new FrameMeter();
const sounds = new Map<number, Sound>();
const images: Record<string, HTMLImageElement> = {};
let pack: Pack, game: Game, renderer: Renderer;
let room = 12, running = false, visible = true, muted = false;
let volume = 100;
function applyAudio() {
  for (const [id,sound] of sounds) {
    sound.volume = clipVolume(id,volume);
    if (muted) sound.stop();
  }
}
let selectedDifficulty = 0;
let preferred: Character | undefined, pendingCharacter: Character | undefined;
let roster: Character[] = [], canChoose = false;
function rememberCharacter(character: Character) {
  preferred = character;
  try { wx.setStorageSync('character',character); } catch { /* Session only. */ }
}
let width = 0, height = 0, ratio = 1, left = 0, top = 0;
let menuScale = 1, menuY = 0;
let joystick = { x: 0, y: 0 };
let previous = 0, elapsed = 0;
const zones = new Map<string, { x: number; y: number; r: number; halfWidth?: number }>();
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
  const size = Math.min(width * (wide ? .64 : 1), Math.max(1,height - (wide ? 64 : 235)) * 4/3);
  const cx = width / 2, x = cx - size/2, y = 30, bottom = y + size*.75;
  c.drawImage(scene.canvas,x,y,size,size*.75);
  const me = game.team[net?.index ?? 0];
  text((net ? 'P' + (net.index+1) + '   ' : '') + 'HP ' + Math.ceil(me.actor.hp) + '     WAVE ' + game.wave + '     ' + game.score + '  ×' + game.multiplier,cx,13);
  text(readAmmo(me), cx,bottom+18,16,'#ffc354');
  if (running) {
    menuScale = 1;
    const radius = Math.min(62, width*.078 + (wide ? 0 : 27));
    const sy = wide ? height*.68 : Math.min(height-70, bottom + 166);
    const sx = wide ? width*.095 : width*.21;
    zone('stick','',sx,sy,radius);
    circle(sx+joystick.x*radius*.58, sy+joystick.y*radius*.58,radius*.39,'#eee');
    zone('shoot','射击',width-sx,sy,Math.min(46,radius),'#be2a20');
    zone('cycle','切换',width-sx,sy-86,29);
    zone('pause','暂停',wide ? sx : cx,wide ? 30 : sy,24);
  } else {
    // Keep the menu between the two HUD rows even on short, inset screens.
    const cy = menuY = y + size*.375;
    menuScale = Math.min(1, width/280, (cy-25)/115, (bottom+5-cy)/113);
    c.translate(cx,cy);
    c.scale(menuScale,menuScale);
    c.translate(-cx,-cy);
    const panelWidth = Math.max(274,size);
    const panelX = cx-panelWidth/2;
    c.fillStyle = '#080808dc';
    c.fillRect(panelX,cy-65,panelWidth,130);
    if (game.ticks && meter.label) {
      c.fillRect(panelX,cy-87,panelWidth,22);
      text(meter.label,cx,cy-76,Math.min(12,panelWidth/29),'#8deaff');
    }
    if (net) {
      if (invitation) {
        text('加入房间 ' + invitation + '？',cx,cy-44,18);
        text(net.ended ? '原房间已结束' : !code ? '将停止连接原房间' :
          net.index === 0 ? '你是房主，换房将关闭 ' + code : '将退出房间 ' + code,cx,cy-18,14,'#ffc354');
        zone('decline','取消',cx-55,cy+27,26);
        zone('switch','换房',cx+55,cy+27,26,'#167247');
        c.restore();
        return;
      }
      text(heading,cx,cy-43,heading.length > 15 ? 13 : 17);
      zone('audio',muted ? '静音' : '音效',cx-110,cy-43,22,muted ? '#77362a' : '#205268');
      zone('volume',volume+'%',cx+110,cy-43,22,'#205268');
      if (!game.ticks && code) {
        c.fillStyle = '#080808dc';
        c.fillRect(panelX,cy-87,panelWidth,22);
        text(names[room-1].toUpperCase()+' · '+game.difficulty.label+' · 第 '+game.wave+' 波',cx,cy-76,14,'#ffc354');
      }
      const parts = diagnostics.split(' · ');
      if (code && roster.length && (canChoose || !game.ticks)) {
        for (const i of [0,1]) {
          const editable = canChoose && net.index === i;
          const px = cx + (i ? 64 : -64);
          if (editable) zones.set('character',{x:px,y:cy+85,r:20,halfWidth:62});
          c.fillStyle = editable ? '#205268' : '#151515';
          c.fillRect(px-62,cy+66,124,38);
          text('P'+(i+1)+'  '+(roster[i] ? captions[roster[i]] : '—')+(editable ? '  ›' : ''),px,cy+85,15);
        }
      } else if (parts.length > 6) {
        c.fillStyle = '#080808dc';
        c.fillRect(panelX,cy+65,panelWidth,24);
        text(parts.slice(1,3).concat(parts.slice(-3)).join('  '),cx,cy+77,11,'#8deaff');
      }
      text(detail,cx,cy-15,13);
      zone('leave','退出',cx-88,cy+29,24);
      if (action) zone('ready',action,cx,cy+29,33,'#bd281e');
      if (net.ended) zone('join','换房',cx+88,cy+29,24,'#205268');
      if (code) zone('share','邀请',cx+88,cy+29,24);
      c.restore();
      return;
    }
    if (confirmReturn && returning) {
      text('回到房间 ' + returning.code,cx,cy-43,18);
      text(returning.host ? '原局域网主机 ' + returning.host : '默认联机服务',cx,cy-15,14);
      zone('discard','放弃',cx-55,cy+28,25);
      zone('restore','确认',cx+55,cy+28,25,'#167247');
      c.restore();
      return;
    }
    if (lanMenu) {
      text('局域网',cx,cy-45,18);
      text(lanHint,cx,cy-17,14);
      zone('back','返回',cx-108,cy+30,23);
      zone('manual','输入',cx-54,cy+30,23);
      zone('scan','查找',cx,cy+30,23);
      if (candidate) zone('accept','使用',cx+54,cy+30,23,'#167247');
      if (lanHost) zone('default','默认',cx+108,cy+30,23);
      c.restore();
      return;
    }
    if (!game.ticks) {
      zone('lan','局域网',cx-90,cy-88,26,'#205268');
      if (lanHost) {
        c.fillStyle = '#080808dc';
        c.fillRect(panelX,cy+65,panelWidth,26);
        text('LAN '+lanHost,cx,cy+78,14,'#8deaff');
      }
      zone('host','建房',cx-84,cy+38,21);
      zone('join',invitation ? '受邀' : '加入',cx,cy-88,23,'#205268');
      if (invalidInvite && !invitation) text('房号无效',cx,cy+103,14,'#ff745f');
      if (returning) zone('return','回房',cx+90,cy-88,24,'#167247');
      if (invitation) text(invitation,returning ? cx : cx+78,returning ? cy+103 : cy-88,14);
    }
    if (game.ticks) text(game.result || '已暂停',cx,cy-42,22);
    else {
      zones.set('difficulty',{x:cx-65,y:cy-43,r:20,halfWidth:63});
      zones.set('character',{x:cx+65,y:cy-43,r:20,halfWidth:63});
      c.fillStyle = '#205268';
      for (const px of [cx-65,cx+65]) c.fillRect(px-63,cy-60,126,34);
      text('难度 · '+game.difficulty.label+'  ›',cx-65,cy-43,15);
      text('角色 · '+captions[renderer.character]+'  ›',cx+65,cy-43,14);
    }
    text(room + ' / ' + names[room-1].toUpperCase(),cx,cy-11);
    zone('prev','‹',cx-108,cy,23);
    zone('next','›',cx+108,cy,23);
    zone('play',game.ticks && !game.result ? '继续' : '开始',cx,cy+32,26,'#bd281e');
    zone('audio',muted ? '静音' : '音效',cx+84,cy+38,21);
    if (game.ticks) zone('reset','重开',cx-84,cy+38,21);
  }
  c.restore();
}
function select(id: number, online = false, difficulty = selectedDifficulty) {
  room = (id+17)%18+1;
  const base = pack.rooms[11];
  const map = { ...pack.rooms[room-1], origins: base.origins, devilHands: base.devilHands };
  game = new Game(map, Math.floor(Math.random()*2147483647), undefined, { coop: online, difficulty });
  meter.reset(0);
  renderer = new Renderer(scene,{ room: map, images, xsi: pack.xsi },game.best,surface);
  renderer.character = online ? roster[0] ?? 'Swat' : preferred ?? 'Swat';
  if (online) renderer.partnerCharacter = roster[1] ?? 'Bond';
  renderer.draw(game);
  if (!online) try { wx.setStorageSync('room',room); } catch { /* Session only. */ }
  draw();
}
function drawScene() {
  renderer.draw(game);
  draw();
}
function playSounds() {
  if (!muted) for (const id of game.sounds) {
    const sound = sounds.get(id);
    sound?.stop();
    sound?.play();
  }
}
function connect(value: string, resumeKey = '') {
  if (net?.ended) net = undefined;
  if (net) return;
  invalidInvite = false;
  pause();
  diagnostics = '';
  heading = '正在连接';
  roster = [];
  canChoose = false;
  pendingCharacter = undefined;
  action = detail = code = invitation = '';
  joining = value;
  const id = Number(value.slice(0,2)), difficulty = Number(value[2]);
  const endpoint = address(lanHost);
  net = session(value, () => openSocket(endpoint), {
    preferred,
    roster(players, editable) {
      roster = players;
      canChoose = editable;
      renderer.character = players[0];
      renderer.partnerCharacter = players[1] ?? 'Bond';
      if (pendingCharacter && players[net!.index] === pendingCharacter) {
        rememberCharacter(pendingCharacter);
        pendingCharacter = undefined;
      }
      if (visible) renderer.draw(game);
    },
    seat(id, _index, key) {
      code = id;
      saveSeat({code, key, host: lanHost, endpoint, saved: Date.now()});
    },
    stats(value) {
      diagnostics = value;
      if (returning && code && Date.now() - returning.saved >= 10000)
        saveSeat({...returning, saved: Date.now()});
    },
    end() { code = ''; saveSeat(); },
    rehost: settings => connect(settings),
    lobby(label, message, button) {
      pause();
      if (!button || button === '重试') canChoose = false;
      heading = label;
      detail = message.split('\n')[0];
      action = button;
      draw();
    },
    start(reset) {
      if (reset) select(id,true,difficulty);
      if (!visible || invitation) { net?.pause(); return; }
      clear();
      meter.reset(game.ticks);
      previous = Date.now();
      elapsed = 0;
      running = true;
      draw();
    },
    state(state) {
      applySnapshot(game,state);
      renderer.stamp(game, state.floorHistory);
      if (!visible) return;
      if (running) meter.draw(game.ticks,drawScene);
      else drawScene();
      if (running) playSounds();
    },
  }, resumeKey);
  select(id,true,difficulty);
}
function frame() {
  const now = Date.now();
  if (visible && running) {
    elapsed += Math.max(0,Math.min(200,now-previous));
    if (elapsed >= 40) {
      while (elapsed >= 40 && running) {
        elapsed -= 40;
        const input = touch.sample();
        const command = { ...input, weapon: input.cycle ? game.cycle(1,game.team[net?.index ?? 0]) : undefined };
        if (net) { net.input(command); continue; }
        meter.update(() => game.step(command));
        renderer.stamp(game);
        playSounds();
        if (game.result) pause();
      }
      if (!net) meter.draw(game.ticks,drawScene);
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
  if (!visible) return;
  const px = width/2 + (f.clientX-left-width/2)/menuScale;
  const py = menuY + (f.clientY-top-menuY)/menuScale;
  for (const [id,z] of zones) {
    const dx = px-z.x, dy = py-z.y;
    if (z.halfWidth ? Math.abs(dx)>z.halfWidth || Math.abs(dy)>z.r : Math.hypot(dx,dy)>z.r) continue;
    if (id === 'stick' || id === 'shoot' || id === 'cycle') {
      touch.begin(f.identifier,id);
      move(f);
    } else if (id === 'pause') {
      pause();
      if (net) {
        heading = '正在暂停';
        action = detail = '';
        net.pause();
      }
    } else if (id === 'return') confirmReturn = true;
    else if (id === 'discard') { confirmReturn = false; saveSeat(); }
    else if (id === 'restore' && returning) {
      confirmReturn = false;
      if (Date.now() - returning.saved > 40000) saveSeat();
      else {
        lanHost = returning.host;
        connect(returning.code, returning.key);
      }
    } else if (id === 'lan' || id === 'scan') search();
    else if (id === 'back' || id === 'accept' || id === 'default') {
      cancelSearch?.();
      if (id === 'accept') lanHost = candidate;
      if (id === 'default') lanHost = '';
      lanMenu = enteringIP = false;
    } else if (id === 'manual') {
      cancelSearch?.();
      enteringIP = true;
      lanHint = '输入电脑的局域网 IPv4 地址';
      wx.showKeyboard({ defaultValue: lanHost, maxLength: 15, multiple: false,
        confirmHold: false, confirmType: 'done', keyboardType: 'text' });
    } else if (id === 'character') {
      if (net) {
        pendingCharacter = nextCharacter(roster[net.index], baseCharacters);
        net.choose(pendingCharacter);
      } else {
        rememberCharacter(nextCharacter(renderer.character, baseCharacters));
        select(room);
      }
    } else if (id === 'difficulty') {
      selectedDifficulty = (selectedDifficulty+1)%difficulties.length;
      try { wx.setStorageSync('difficulty',selectedDifficulty); } catch { /* Session only. */ }
      select(room);
    } else if (id === 'host') connect(String(room).padStart(2,'0')+selectedDifficulty);
    else if (id === 'join') {
      if (invitation) connect(invitation);
      else wx.showKeyboard({ defaultValue: '', maxLength: 512, multiple: false,
        confirmHold: false, confirmType: 'done', keyboardType: 'text' });
    } else if (id === 'ready') net?.ready();
    else if (id === 'decline') invitation = '';
    else if (id === 'leave' || id === 'switch') {
      net?.leave();
      saveSeat();
      net = undefined;
      if (id === 'switch') connect(invitation);
      else select(room);
    } else if (id === 'share') {
      wx.shareAppMessage({ title: 'Boxhead 双人合作 · ' + code, query: 'room=' + code });
    }
    else if (id === 'prev' || id === 'next') select(room+(id==='prev'?-1:1));
    else if (id === 'audio' || id === 'volume') {
      if (id === 'audio') muted = !muted;
      else volume = volume === 25 ? 100 : volume-25;
      applyAudio();
      try {
        wx.setStorageSync('mute', Number(muted));
        wx.setStorageSync('volume', volume);
      } catch { /* Session only. */ }
    } else {
      if (game.result || id === 'reset') select(room);
      meter.reset(game.ticks);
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
    const savedVolume = wx.getStorageSync('volume');
    if (typeof savedVolume === 'number' && [25,50,75,100].includes(savedVolume)) volume = savedVolume;
    const character = wx.getStorageSync('character');
    if (isCharacter(character)) preferred = character;
    const level = wx.getStorageSync('difficulty');
    if (typeof level === 'number' && Number.isInteger(level) && difficulties[level]) selectedDifficulty = level;
    loadSeat();
  } catch { /* Defaults. */ }
  applyAudio();
  resize();
  select(room);
  wx.onTouchStart(e => e.changedTouches.forEach(begin));
  wx.onTouchMove(e => e.changedTouches.forEach(move));
  wx.onTouchEnd(e => e.changedTouches.forEach(f => {
    if (touch.move(f.identifier,0,0)) joystick = { x: 0, y: 0 };
    touch.end(f.identifier);
  }));
  wx.onTouchCancel(clear);
  wx.onKeyboardConfirm?.(({value}) => {
    if (running || (net && (!net.ended || invitation))) return;
    if (lanMenu && enteringIP) {
      enteringIP = false;
      candidate = privateIPv4(value.trim()) ? value.trim() : '';
      lanHint = candidate ? '确认 ' + candidate : '请输入有效的局域网 IPv4 地址';
      draw();
    } else if (!lanMenu) {
      const target = inviteCode(value);
      invalidInvite = !target;
      if (target) connect(target);
      else {
        if (net?.ended) detail = '房号无效，请输入 9 位房号或邀请链接';
        draw();
      }
    }
  });
  function receive(options?: Launch) {
    const value = options?.query?.room ?? '';
    if (typeof value !== 'string' || !valid(value)) return;
    if (net && !net.ended) {
      if (value === (code || joining)) {
        invitation = '';
        return;
      }
      if (running) {
        pause();
        net.pause();
      }
    }
    invitation = value;
  }
  receive(wx.getLaunchOptionsSync?.());
  draw();
  let networkRevision = 0;
  wx.onNetworkStatusChange?.(({ isConnected }) => {
    networkRevision++;
    net?.network(isConnected);
  });
  wx.onHide(() => {
    networkRevision++;
    cancelSearch?.();
    lanMenu = enteringIP = false;
    visible = false;
    net?.pause();
    pause();
  });
  wx.onShow(options => {
    visible = true;
    receive(options);
    resize();
    drawScene();
    const roomSession = net;
    if (!roomSession) return;
    const revision = ++networkRevision;
    // A delayed result must never override a newer disconnect or wake another room.
    const probe = () => {
      if (visible && net === roomSession && revision === networkRevision) roomSession.network(true);
    };
    if (!wx.getNetworkType) return probe();
    try {
      wx.getNetworkType({
        success({networkType}) { if (networkType !== 'none') probe(); },
        fail: probe,
      });
    } catch { probe(); }
  });
  wx.onWindowResize(() => { resize(); draw(); });
  requestAnimationFrame(frame);
}
boot().catch(error => {
  console.error(error);
  text('资源加载失败',left + width/2,top + height/2 + 32);
});
