import { drawSiege, warning } from './siege-art.ts';
import { rallyRadius, Actor, type Game, type Room, type Pair } from './core.ts';
import { baseCharacters, characters, type Character } from './characters.ts';
export { characters };

type Model = {
  Empty: boolean;
  XSIInfo?: { vPosition: { mX: number; mY: number; mZ: number } };
  PEdge?: number[][];
  Shadow?: number[][];
  Shape_vList: number[][];
  Shape_Material: string[];
  Shape_Brightness: number[];
  Shape_Matrix: (
    | { a: number; b: number; c: number; d: number; tx: number; ty: number }
    | 0
  )[];
};
type Clip = {
  frames: { Models: Record<string, Model> }[][];
  sequence: number[];
};
export type Xsi = {
  splats: [number, number, number][];
  flash: Record<number, Pair>;
  clips: Record<string, Clip>;
  materials: Record<string, { mColor?: number }>;
};
type Part = [number, number, number];
export type Scene = Room & {
  number: number;
  pickupOrigin: Pair;
  floor: [string, [number, number, number, number, number, number], Pair][];
  blocks: [number, number, Part, Part][];
};
type Context = CanvasRenderingContext2D;
const path = '/remake-assets/';
async function json<T>(name: string): Promise<T> {
  const url = path + name + '.json';
  try {
    const response = await fetch(url);
    if (response.ok) return await response.json();
    if (![502,503,504].includes(response.status)) throw Error(name);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
  }
  // Retry just the missing resource after a transient network or gateway error.
  await new Promise(resolve => setTimeout(resolve,250));
  const retry = await fetch(url);
  if (!retry.ok) throw Error(name);
  return retry.json();
}

export async function load(number = 12, online = false) {
  const packed = online && document.querySelector('meta[name="bundled-sprites"]');
  const [base, xsi, manifest, selected] = await Promise.all([
    json<Scene>('room'),
    json<Xsi>('xsi'),
    json<{ files: Record<string, string>; symbols: Record<string, string>; sprites?: Record<string,string> }>(
      packed ? 'browser' : 'manifest',
    ),
    number === 12 ? null : json<Scene>('room-' + number),
  ]);
  const room = selected
    ? { ...selected, origins: base.origins, devilHands: base.devilHands }
    : base;
  const images: Record<string, HTMLImageElement> = {};
  const audio: Record<number, HTMLAudioElement> = {};
  await Promise.all(
    Object.entries(manifest.files).map(async ([id, file]) => {
      if (file.endsWith('.wav')) {
        const lazy = online || typeof AudioContext === 'undefined';
        const sound = lazy ? new Audio() : new Audio(path + file);
        if (lazy) {
          sound.preload = 'none';
          // Some media backends allocate a decoder on src assignment even with preload=none.
          if (typeof AudioContext === 'undefined') {
            sound.dataset.pendingSrc = path + file;
          } else sound.src = path + file;
        }
        audio[+id] = sound;
        return;
      }
      const img = new Image();
      const sprite = manifest.sprites?.[file];
      img.src = sprite ? 'data:image/png;base64,' + sprite : path + file;
      await img.decode();
      images[id] = img;
      if (manifest.symbols[id]) images[manifest.symbols[id]] = img;
    }),
  );
  if (
    room.number !== number ||
    room.blocks.some(
      ([, , base, cover]) => !images[base[0]] || !images[cover[0]],
    ) ||
    !room.devilHands ||
    !room.devilSpawn ||
    baseCharacters.some((name) =>
      ['Back', 'Front', 'Side', 'Top'].some((side) => !images[name + '_Body_' + side]),
    ) ||
    !images['wall-9'] ||
    !images[631] || !images[614] || !images['blast-17'] || !audio[548] ||
    !images[716] ||
    !images['fireball-15'] ||
    !xsi.splats ||
    !images[645] ||
    !audio[551] ||
    [542, 543, 544, 545, 554, 555, 563, 564].some((id) => !audio[id]) ||
    !room.pickupOrigin ||
    !room.origins?.['3/Walk'] || !room.origins['8/Walk'] || !room.origins['10/Walk'] ||
    [549,550,552,557,559,560,561].some(id => !audio[id]) ||
    [580,637,642,662,667,673,679,680].some(id => !images[id]) ||
    !images['580-6'] || !images['637-2'] || !images['642-2'] ||
    !xsi.flash ||
    !images[675] ||
    !images[677]
  )
    throw Error('Stale asset bundle');
  return { room, xsi, images, audio };
}
type Assets = Pick<Awaited<ReturnType<typeof load>>, 'room' | 'images' | 'xsi'>;
export function browserSurface(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d')!;
}
function polygon(c: Context, points: number[]) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
}
const swat: Record<string, number> = {
  Bandana: 51,
  Cloth: 51,
  LowerArm: 51,
  UpperArm: 51,
  Hand: 0,
};
const colors: Record<Character, Record<string, number>> = {
  Falcon: { Hair: 0xffffff, Bandana: 0xd42e52, UpperArm: 0xf2f6ff, LowerArm: 0xc42743, Hand: 0x20233f, Foot: 0x293859 },
  Onyx: { Hair: 0x181721, Bandana: 0xffd56a, UpperArm: 0x252636, LowerArm: 0xffbe31, Hand: 0x1a1926, Foot: 0x161622 },
  Frost: { Hair: 0xe1faff, Bandana: 0x00dfff, UpperArm: 0xdffbff, LowerArm: 0x127dbe, Hand: 0x10253b, Foot: 0x13243e },
  Ember: { Hair: 0x272231, Bandana: 0xff5a12, UpperArm: 0xf44216, LowerArm: 0x47263a, Hand: 0xffb021, Foot: 0x201925 },
  Swat: swat,
  Bond: { ...swat, Hair: 0 },
  GIJOE: {
    Hair: 0, Bandana: 14601386, Cloth: 14601386,
    UpperArm: 14601386, LowerArm: 14601386, Hand: 16764057,
  },
  Bambo: {
    Hair: 0, Bandana: 16711680, LowerArm: 16764057, UpperArm: 16764057, Hand: 0,
  },
};
const devil: Record<string, number> = {
  Bandana: 0xff0000,
  LowerArm: 0xff0000,
  UpperArm: 0xff0000,
  Hand: 0,
  Foot: 0,
};
const zombie: Record<string, number> = {
  Bandana: 11584734,
  LowerArm: 11584734,
  UpperArm: 16777215,
  Hand: 11584734,
};

const herald = { Charcoal: 0x5422a3, LightSteelBlue: 0xe2baff, UpperArm: 0x885bdc, LowerArm: 0xdab0ff, Hand: 0x412173 };
const tiles = {
  Frost: ['#102441','#1877bd','#56faff'],
  Ember: ['#25172a','#b72a16','#ff981b'],
  Falcon: ['#1b2744','#f8faff','#f1264d'],
  Onyx: ['#11111c','#2d3045','#ffd14e'],
  runner: ['#451637','#ad206b','#ff8cd6'],
  shell: ['#233b38','#547265','#ffc743'],
  cracked: ['#153c27','#579927','#eaff37'],
  herald: ['#281541','#6b29be','#dfbdff'],
};
const runner = { Charcoal: 0x7c165b, LightSteelBlue: 0xff79ce, UpperArm: 0xb13983, LowerArm: 0xff79ce, Hand: 0xffdeb2 };
const shell = { Charcoal: 0x34514c, LightSteelBlue: 0xffc743, UpperArm: 0xf1a51e, LowerArm: 0x39564d, Hand: 0x233431 };
const cracked = { ...shell, Charcoal: 0x68b729, LightSteelBlue: 0xeeff4e, UpperArm: 0x538427, LowerArm: 0xb3ed27 };

function clipFrame(clip: Clip, pose: Pick<Actor, 'dir' | 'frame'>) {
  const dir =
    Math.round((pose.dir * clip.frames.length) / 8) % clip.frames.length;
  const frame = clip.sequence[Math.floor(pose.frame) % clip.sequence.length];
  return { dir, frame };
}

const groups = ['', 'Player_Handgun_', 'Player_UZI_', 'Player_Shotgun_',
  'Player_', 'Player_', 'Player_', 'Player_', 'Player_Rocket_', 'Player_', 'Player_Railgun_'];
type Shot = NonNullable<Game['shot']>;
export function flashPosition(clips: Xsi['clips'], shot: Shot): Pair {
  const clip =
    clips[
      groups[shot.weapon] + shot.action
    ];
  const { dir, frame } = clipFrame(clip, shot);
  const v = clip.frames[dir][frame].Models.GunPosition_Right.XSIInfo!.vPosition;
  // XSI_DI negates Z, then CThing_Position projects it with -sin(45°).
  return [
    shot.x * 32 + v.mX * 0.35,
    shot.y * 32 + (v.mZ - v.mY) * Math.SQRT1_2 * 0.35,
  ];
}

// CHud.AddScore and Draw use screen coordinates. Advance once per logical
// update, even when several updates are presented together.
export class ScoreEffects {
  flights: { x: number; y: number; dx: number; dy: number; points: number }[] = [];
  messages: { text: string; age: number; y: number; move: number }[] = [];
  constructor(private best = 1) {}

  step(game: Game, camera: { x: number; y: number }, width = 640, height = 480) {
    for (const award of game.awards) {
      const x = award.x * 32 - camera.x, y = award.y * 32 - camera.y;
      if (y <= 0) continue;
      const scale = 5 / Math.hypot(width / 2 - x, y);
      this.flights.push({ x, y, dx: (width / 2 - x) * scale, dy: -y * scale, points: award.points });
    }
    for (const f of this.flights) {
      f.x += f.dx;
      f.y += f.dy;
      f.dx *= 1.05;
      f.dy *= 1.05;
    }
    if (this.flights.length) this.flights = this.flights.filter((f) => f.y > 0);
    for (const [level, text] of game.milestones) {
      if (this.best >= level || game.best < level) continue;
      for (const m of this.messages) m.move += 19;
      this.messages.push({ text, age: 0, y: height, move: 100 });
    }
    this.best = game.best;
    for (const m of this.messages) {
      m.y -= m.move * 0.25;
      m.move *= 0.75;
      m.age += 25 / game.rate;
    }
    if (this.messages.length) this.messages = this.messages.filter((m) => m.age < 75);
  }

  draw(c: Context) {
    c.save();
    c.font = 'bold 16px Arial, sans-serif';
    c.textAlign = 'center';
    c.lineWidth = 3;
    c.lineJoin = 'round';
    c.strokeStyle = '#121212';
    c.fillStyle = 'white';
    for (const f of this.flights) {
      c.globalAlpha = Math.max(0, Math.min(1, (f.y - 40) / 100));
      c.strokeText('+' + f.points, f.x, f.y);
      c.fillText('+' + f.points, f.x, f.y);
    }
    c.fillStyle = '#00ff00';
    for (const m of this.messages) {
      c.globalAlpha = Math.min(1, (75 - m.age) / 12.5);
      c.strokeText(m.text, c.canvas.width / 2, m.y);
      c.fillText(m.text, c.canvas.width / 2, m.y);
    }
    c.restore();
  }
}

export class Renderer {
  private effects = new ScoreEffects();
  swapped = false;
  partnerCharacter: Character = 'Bond';
  viewer?: number;
  roster: Character[] = [];
  private camera(game: Game) {
    const first = game.player, second = game.partner?.actor;
    const p = (this.viewer !== undefined && game.team[this.viewer]?.actor) || (!second || !second.hp ? first : !first.hp ? second : {
      x: (first.x + second.x) / 2, y: (first.y + second.y) / 2,
    });
    const {width,height} = this.c.canvas;
    const x = Math.max(
      32,
      Math.min(this.floor.canvas.width - width - 32, Math.round(p.x * 32 - width / 2)),
    );
    // Keep the head visible when the player reaches the north boundary.
    const y = Math.max(
      0,
      Math.min(this.floor.canvas.height - height - 32, Math.round(p.y * 32 - height / 2)),
    );
    return { x, y };
  }
  private floor: Context;
  private cache = new Map<string, HTMLCanvasElement>();
  constructor(
    private c: Context,
    private assets: Assets,
    initialBest: number,
    private createSurface: (w: number, h: number) => Context,
  ) {
    const { room } = assets;
    this.floor = this.createSurface(room.size[0] * 32, room.size[1] * 32);
    this.resetFloor(initialBest);
  }
  resetFloor(initialBest = 1) {
    this.effects = new ScoreEffects(initialBest);
    const { room, images } = this.assets;
    const f = this.floor;
    f.clearRect(0, 0, f.canvas.width, f.canvas.height);
    for (const [id, m, origin] of room.floor) {
      f.save();
      f.transform(...m);
      f.drawImage(images[id], ...origin);
      f.restore();
    }
  }
  stamp(game: Game, history?: import('./snapshot').FloorMarks[]) {
    if (history) {
      this.resetFloor(game.best);
      for (const marks of history) this.paintMarks(marks);
    }
    this.effects.step(game, this.camera(game), this.c.canvas.width, this.c.canvas.height);
    this.paintMarks(game);
  }
  private paintMarks(game: import('./snapshot').FloorMarks) {
    const f = this.floor;
    for (const [x, y] of game.rubble)
      f.drawImage(this.assets.images[614], x * 32 - 61, y * 32 - 61);
    for (const { x, y, frame } of game.blasts)
      if (frame === 0) f.drawImage(this.assets.images[614], x * 32 - 61, y * 32 - 61);
    for (const mark of game.splats) {
      const [id, x, y] = this.assets.xsi.splats[mark.variant];
      f.save();
      f.translate(mark.x * 32, mark.y * 32);
      f.scale(1, 0.6);
      f.rotate((mark.rotation * 2 * Math.PI) / 3);
      f.drawImage(this.assets.images[id], x, y);
      f.restore();
    }
  }
  character: Character = 'Swat';

  // Original 64px material tiles. Reuse the mesh UVs in every animation.
  private tile(style: keyof typeof tiles, mat: string) {
    const key = 'tile/' + style + '/' + mat;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const c = this.createSurface(64, 64);
    const [dark, mid, bright] = tiles[style];
    c.fillStyle = dark;
    c.fillRect(0,0,64,64);
    c.fillStyle = mid;
    if (mat.startsWith('Head_')) {
      c.fillRect(0,0,64,28);
      c.fillStyle = bright;
      c.fillRect(0,28,64,6);
      if (mat === 'Head_Front') {
        c.fillRect(6,36,52,10);
        c.fillStyle = '#fff';
        c.fillRect(11,37,42,4);
      }
    } else {
      c.fillRect(5,4,54,50);
      c.fillStyle = bright;
      if (style === 'Falcon') {
        polygon(c,[0,5,32,33,64,5,64,26,32,54,0,26]);
        c.fill();
      } else if (style === 'Onyx' || style === 'herald') {
        polygon(c,[32,0,60,30,32,60,4,30]);
        c.fill();
        c.fillStyle = dark;
        polygon(c,[32,15,45,30,32,45,19,30]);
        c.fill();
      } else if (style === 'shell') {
        for (const y of [10,30,50]) c.fillRect(0,y,64,8);
      } else if (style === 'cracked' || style === 'Ember') {
        polygon(c,[31,0,54,0,34,25,54,25,11,61,24,35,7,35]);
        c.fill();
      } else if (style === 'runner') {
        for (const x of [10,38]) c.fillRect(x,0,13,56);
      } else {
        for (const y of [5,30]) {
          polygon(c,[0,y,32,y+14,64,y,64,y+10,32,y+24,0,y+10]);
          c.fill();
        }
      }
      c.fillStyle = dark;
      c.fillRect(0,56,64,8);
    }
    this.cache.set(key,c.canvas);
    return c.canvas;
  }

  portrait(character: Character) {
    const pose = new Actor(0,0,'player');
    pose.dir = character === 'Ember' || character === 'Onyx' ? 3 : 1;
    return this.sprite(pose,true,1,undefined,character);
  }

  private sprite(
    actor: Actor,
    player: boolean,
    weapon: number,
    reaction?: Game['playerHit'],
    character = this.character,
  ) {
    const {
      xsi: { clips, materials },
      images,
    } = this.assets;
    const name = reaction?.action ?? (actor.action === 'Windup' ? 'Zombie_Stand'
      : actor.action === 'Rush' || actor.action === 'Rally' ? 'Zombie_Walk' : actor.action);
    const style = player ? character : actor.kind === 'shell' && !actor.armored ? 'cracked' : actor.kind;
    const palette: Record<string,number> = player ? colors[character] : style === 'devil' ? devil
      : style === 'herald' ? herald : style === 'runner' ? runner : style === 'shell' ? shell : style === 'cracked' ? cracked : zombie;
    const group = player
      ? actor.hp <= 0 || reaction
        ? 'Player_'
        : groups[weapon]
      : actor.kind === 'devil'
        ? 'Devil_'
        : 'Zombie_';
    const clip = clips[group + name];
    const { dir, frame } = clipFrame(
      clip,
      reaction ? { dir: actor.dir, frame: reaction.frame } : actor,
    );
    const key = [style, group, name, dir, frame].join('/');
    const existing = this.cache.get(key);
    if (existing) return existing;
    const base = clips['Player_' + name].frames[dir][frame].Models;
    const overlay = clip.frames[dir][frame].Models;
    const skin = player && (character === 'Swat' || character === 'GIJOE')
      ? clips['Player_Alternate1_' + name].frames[dir][frame].Models
      : overlay;
    const models: Model[] = [];
    for (const id of Object.keys(overlay).reverse()) {
      if (
        ['Body_Front', 'Body_Back', 'GunPosition_Right'].includes(id) ||
        (!player && id === 'Weapon_Right')
      )
        continue;
      const part =
        skin[id] && !skin[id].Empty
          ? skin[id]
          : overlay[id].Empty
            ? base[id]
            : overlay[id];
      if (part && !part.Empty) models.push(part);
    }
    const c = this.createSurface(128, 128);
    c.translate(64, 80);
    const scale = actor.kind === 'devil' || actor.armored ? 0.42 : actor.kind === 'runner' ? 0.32 : 0.35;
    c.scale(actor.armored ? scale * 1.25 : scale, scale);
    c.globalAlpha = 0.18;
    for (const part of models)
      for (const points of part.Shadow ?? []) {
        polygon(c, points);
        c.fill();
      }
    c.globalAlpha = 1;
    c.lineWidth = 2;
    c.lineJoin = 'round';
    for (const part of models) {
      for (const points of part.PEdge ?? []) {
        polygon(c, points);
        c.stroke();
      }
      part.Shape_vList.forEach((points, i) => {
        polygon(c, points);
        const mat = part.Shape_Material[i],
          m = part.Shape_Matrix[i];
        const custom = mat.startsWith('Body_') || mat.startsWith('Head_');
        const texture = custom && style in tiles ? this.tile(style as keyof typeof tiles,mat) : images[
            mat.startsWith('Body_')
              ? (player ? character + '_' : group) + mat
              : player && character === 'Bambo' && mat.startsWith('Head_')
              ? 'Bambo_' + mat
              : mat + '_MC'
          ];
        if (m && texture) {
          // Existing path stays in device space while the fill uses the texture matrix.
          c.save();
          c.transform(m.a, m.b, m.c, m.d, m.tx, m.ty);
          c.fillStyle = c.createPattern(texture, 'repeat')!;
          c.fill();
          c.restore();
        } else {
          const value =
            palette[mat] ??
            materials[mat]?.mColor ??
            0;
          c.fillStyle = '#' + value.toString(16).padStart(6, '0');
          c.fill();
        }
        const shade = part.Shape_Brightness[i];
        if (shade) {
          c.fillStyle = shade > 0 ? 'white' : 'black';
          c.globalAlpha = Math.min(1, Math.abs(shade) * 0.5);
          c.fill();
          c.globalAlpha = 1;
        }
      });
    }
    this.cache.set(key, c.canvas);
    return c.canvas;
  }
  draw(game: Game) {
    const c = this.c;
    if (!game.target) {
      this.drawView(game, this.camera(game));
      this.effects.draw(c);
      return;
    }
    c.save();
    c.fillStyle = '#101114';
    c.fillRect(0, 0, 640, 480);
    c.textAlign = 'center';
    c.font = 'bold 19px monospace';
    game.team.forEach(({ actor }, i) => {
      const left = (this.swapped ? 1 - i : i) * 320;
      c.fillStyle = i ? '#59e6ff' : '#ffbf46';
      c.fillText('P' + (i + 1), left + 160, 62);
      c.fillText(String(game.team[1 - i].deaths), left + 160, 442);
      c.save();
      c.beginPath();
      c.rect(left, 80, 320, 320);
      c.clip();
      c.translate(left, 80);
      c.scale(2 / 3, 2 / 3);
      this.drawView(game, {
        x: Math.max(32, Math.min(this.floor.canvas.width - 512, Math.round(actor.x * 32) - 240)),
        y: Math.max(0, Math.min(this.floor.canvas.height - 512, Math.round(actor.y * 32) - 240)),
      });
      c.restore();
    });
    c.fillStyle = '#101114';
    c.fillRect(319, 80, 2, 320);

    c.restore();
  }
  private drawView(game: Game, { x, y }: { x: number; y: number }) {
    const { enemies } = game,
      { images, room } = this.assets;
    const c = this.c;

    c.save();
    c.translate(-x, -y);
    c.drawImage(this.floor.canvas, 0, 0);
    // Pulse on the floor underneath the actors. The outer edge is the actual range.
    for (const h of enemies) {
      if (h.kind !== 'herald' || h.hp <= 0) continue;
      const phase = (game.ticks % 40) / 40;
      c.save();
      c.strokeStyle = '#8931d1';
      c.lineWidth = 2;
      for (const r of [1, phase]) {
        c.globalAlpha = r === 1 ? .32 : .6 * (1-phase);
        c.beginPath();
        c.arc(h.x*32,h.y*32,rallyRadius*32*r,0,2*Math.PI);
        c.stroke();
      }
      c.restore();
    }
    if (game.siege) warning(c,game.siege,false);
    // Draw obstacle bases above the stained floor, keeping wall faces clean.
    for (const [bx, by, [id, ox, oy]] of room.blocks)
      c.drawImage(images[id], Math.round(bx + ox), Math.round(by + oy));
    const layers = [...enemies, ...game.team.map((state) => state.actor)].map((a) => ({
      depth: a.action==='Air' ? Infinity : a.hp <= 0 ? -1 : a.y * 32,
      draw: () => {
        const state = a.kind === 'player' ? game.team.find((s) => s.actor === a) : undefined;
        if (!state) c.globalAlpha = a.opacity(game.rate);
        else if (a.action === 'Dead') c.globalAlpha = Math.max(0, Math.min(1, (state.respawn - 26) / game.rate));
        else if (state.shield % 2) c.globalAlpha = 0.5;
        if (a.kind==='siege') {
          drawSiege(c,a,game.siege);
          c.globalAlpha=1;
          return;
        }
        if (a.action === 'Rally' && a.hp > 0) {
          c.save();
          c.translate(Math.round(a.x*32),Math.round(a.y*32)-45);
          c.fillStyle = '#a758ff';
          c.strokeStyle = '#361162';
          polygon(c,[-6,3,0,-2,6,3,6,7,0,2,-6,7]);
          c.closePath();
          c.fill();
          c.stroke();
          c.restore();
        }
        if (a.kind === 'runner' && a.hp > 0 && (a.action === 'Windup' || a.action === 'Rush')) {
          c.save();
          c.translate(Math.round(a.x*32),Math.round(a.y*32));
          c.scale(1,.55);
          c.strokeStyle = a.action === 'Rush' ? '#fff2bd' : '#ff3785';
          c.lineWidth = 3;
          c.beginPath();
          c.arc(0,0,a.action === 'Rush' ? 15 : 25 - a.frame,0,2*Math.PI);
          c.stroke();
          c.restore();
        }
        c.drawImage(
          this.sprite(
            a,
            !!state,
            state?.weapon ?? 1,
            state && !state.shot ? a.impact : undefined,
            state ? this.roster[game.team.indexOf(state)] ?? (state === game.partner ? this.partnerCharacter : this.character) : this.character,
          ),
          Math.round(a.x * 32) - 64,
          Math.round(a.y * 32) - 80,
        );
        c.globalAlpha = 1;
      },
    }));
    for (const { x, y, hp, fade } of game.walls.values())
      layers.push({
        depth: y * 32,
        draw: () => {
          const frame = Math.min(9, Math.floor((1000 - hp) / 100));
          c.globalAlpha = fade / 5;
          c.drawImage(images['wall-' + frame], x * 32 - 22, y * 32 - 35);
          c.globalAlpha = 1;
        },
      });
    for (const [x, y] of game.barrels.values())
      layers.push({
        depth: y * 32,
        draw: () => c.drawImage(images[631], x * 32 - 18, y * 32 - 33),
      });
    for (const { x, y, frame } of game.blasts)
      layers.push({
        depth: y * 32 + 32,
        draw: () => c.drawImage(images['blast-' + Math.floor(frame)], x * 32 - 108, y * 32 - 105),
      });
    for (const d of game.devices) {
      const symbol = d.slot === 7 ? 642 : 637;
      const alternate = Math.floor(d.timer < 0 ? game.ticks / game.rate : d.timer) % 2;
      const image = images[alternate ? symbol + '-2' : symbol];
      layers.push({depth:d.y*32-16, draw:() => {
        c.drawImage(image,d.x*32-image.width/2,d.y*32-image.height/2);
      }});
    }
    for (const s of game.smoke) layers.push({depth:s.y*32, draw:() => {
      const image = images[s.life === 6 ? 580 : '580-' + (7-s.life)];
      c.drawImage(image,s.x*32-64,s.y*32-88);
    }});
    for (const f of game.flights) {
      const image = images[f.kind === 'rocket' ? 673 : f.kind === 'cluster' ? 662 : 667];
      layers.push({depth:f.y*32+20,draw:() => {
        c.save();
        c.translate(f.x*32,(f.y-f.z*Math.SQRT1_2)*32);
        if (f.kind === 'rocket') c.rotate(Math.atan2(f.dy,f.dx));
        c.drawImage(image,-image.width/2,-image.height/2);
        c.restore();
      }});
    }
    for (const ball of game.fireballs) {
      layers.push({
        depth: ball.y * 32 + 20,
        draw: () => {
          const img = images['fireball-' + ball.frame];
          c.save();
          c.translate(ball.x * 32, (ball.y - ball.height * Math.SQRT1_2) * 32);
          c.globalAlpha = 205 / 256;
          c.shadowColor = '#fc0';
          c.shadowBlur = 8;
          c.drawImage(
            img,
            -42 * 0.15,
            -64 * 0.15,
            img.width * 0.15,
            img.height * 0.15,
          );
          c.restore();
        },
      });
    }
    for (const item of game.pickups) {
      if (item.available > game.ticks) continue;
      layers.push({
        depth: item.y * 32,
        draw: () => {
          c.globalAlpha = game.pickupOpacity(item);
          c.drawImage(
            images[645],
            item.x * 32 + room.pickupOrigin[0],
            item.y * 32 + room.pickupOrigin[1],
          );
          c.globalAlpha = 1;
        },
      });
    }
    for (const [bx, by, , [id, ox, oy]] of room.blocks)
      layers.push({
        depth: by,
        draw: () =>
          c.drawImage(images[id], Math.round(bx + ox), Math.round(by + oy)),
      });
    for (const l of layers.sort((a, b) => a.depth - b.depth)) l.draw();
    if (game.siege) warning(c,game.siege,true);
    if (game.partner) {
      c.save();
      c.font = 'bold 12px Arial';
      c.textAlign = 'center';
      c.lineWidth = 3;
      c.strokeStyle = '#111';
      for (const [i, { actor }] of game.team.entries()) {
        if (!actor.hp) continue;
        const px = Math.round(actor.x * 32), py = Math.max(y + 14, Math.round(actor.y * 32) - 49);
        c.fillStyle = ['#ffbe44','#59e6ff','#8cff80','#ff95de'][i];
        c.strokeText('P' + (i + 1), px, py);
        c.fillText('P' + (i + 1), px, py);
      }
      c.restore();
    }
    for (const { shot } of game.team) {
      if (!shot) continue;
      const a = (shot.dir * Math.PI) / 4;
      const { xsi } = this.assets;
      const [sx, sy] = flashPosition(xsi.clips, shot);
      const dx = Math.cos(a),
        dy = Math.sin(a);
      for (const [endX, endY] of shot.ends) {
        const ex = sx + (endX - shot.originX) * 32,
          ey = sy + (endY - shot.originY) * 32;
        if ((ex - sx) * dx + (ey - sy) * dy > 0) {
          // Use the collision endpoint for both frames. Fade without rerolling.
          c.strokeStyle =
            shot.weapon === 10 ? '#9966ffbf' :
            shot.until === game.ticks + 2 ? '#fffacacc' : '#fffaca77';
          c.lineWidth = shot.weapon === 10 ? 2 : 1.5;
          c.beginPath();
          c.moveTo(sx, sy);
          c.lineTo(ex, ey);
          c.stroke();
        }
      }
      if (shot.until === game.ticks + 2) {
        // CDrawPrimitive_MovieClip_OmniDirectional._Buffer, front then top.
        c.save();
        c.translate(sx, sy);
        // Symbol 684 reuses the same two shapes at 125%.
        if (shot.weapon === 3) c.scale(1.25, 1.25);
        const front = shot.weapon === 10 ? 679 : 675;
        const top = shot.weapon === 10 ? 680 : 677;
        c.scale(1, 0.5);
        if (Math.abs(dy) > 1e-6) {
          c.save();
          c.transform(-dy, dx, 0, 1, 0, 0);
          c.drawImage(images[front], ...xsi.flash[front]);
          c.restore();
        }
        c.rotate(a);
        c.drawImage(images[top], ...xsi.flash[top]);
        c.restore();
      }
    }
    c.restore();

  }
}
