import { fresh, offer, pressure, rewardWave, value, type Draft, type Growth, type Attribute } from './growth.ts';
import { inside, leapPoint, rainPoints, siegeRules as siege, type Siege } from './siege.ts';
import { fieldOrder, fieldUnlock, fieldUpgrades, upgrades, applyMilestones, automatic, capacity, effectLevels, interval, inventory,
  isSlot, reach, slots, strength, widthLevel, type EffectSlot, type Slot } from './progression.ts';
export { capacity, isSlot, slots, upgrades, type Slot } from './progression.ts';

export type Pair = [number, number];
export type Room = {
  partners?: Pair[];
  starts?: Pair[];
  devilSpawn?: Pair[];
  devilHands?: [number, number, number][];
  pickups?: Pair[];
  origins?: Record<string, Pair[][]>;
  size: Pair;
  start: Pair;
  spawn: Pair[];
  barrels?: Pair[];
  walls?: Pair[];
  solids: [number, number, number, number][];
};
export function readAmmo(state: PlayerState) {
  return inventory[state.weapon][0] + ' ' + (state.weapon === 1 ? '∞' : state.stock[state.weapon]);
}
export type Input = {
  cancel?: boolean;
  x: number;
  y: number;
  fire: boolean;
  held?: boolean;
  equalSpeed?: boolean;
  spread?: boolean;
  weapon?: Slot;
};
export const fps = 25;
export const classicDifficulties = [
  { label: '新手', wave: 1, multiplier: 1 },
  { label: '进阶', wave: 10, multiplier: 10 },
  { label: '专家', wave: 20, multiplier: 30 },
  { label: '噩梦', wave: 35, multiplier: 50 },
] as const;
export const difficulties = [
  ...classicDifficulties,
  { label: '异变', wave: 1, multiplier: 1, mutants: true },
  { label: '异变', wave: 10, multiplier: 10, mutants: true },
  { label: '超级异变', wave: 1, multiplier: 1, mutants: true, growth: true },
] as const;
export const rallyRadius = 4;
export type GameOptions = {
  coop?: boolean;
  onlinePlayers?: 2 | 3 | 4;
  duel?: 5 | 10 | 20 | 50;
  difficulty?: number;
  speed?: 0.5 | 1 | 2;
  devils?: boolean;
  collisions?: boolean;
  damage?: boolean;
};
// Gameplay tuning in degrees, not values recovered from the Flash scripts.
export const spreadDegrees = { 1: 2, 2: 4 } as const;
const directions = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];
const direction = (x: number, y: number) =>
  (Math.round((Math.atan2(y, x) * 4) / Math.PI) + 8) % 8;
// CUpgrades.InitLists builds 100 rows. Later waves reuse the last row.
export function waveRules(wave: number) {
  const level = Math.min(100, wave);
  const total = 10 + 5 * (level - 1);
  return {
    total,
    limit: Math.min(total, 60),
    spawnDelay: Math.max(fps - level + 1, 1),
    speed: 0.02 * Math.min(1 + (level / 100) * 10, 5),
  };
}

export function devilRules(wave: number) {
  const level = Math.min(wave, 100);
  let limit = 0;
  // Match InitLists' repeated floating-point additions before flooring.
  for (let i = 1; i < level && limit < 5; i++)
    limit = i === 1 ? 1 : Math.min(5, limit + 0.3);
  return {
    total: level < 2 ? 0 : 1 + Math.floor((level - 2) / 4),
    limit: Math.floor(limit),
    spawnDelay: Math.max(25, 250 - level + 1),
  };
}

type Fireball = {
  owner: Actor;
  x: number;
  y: number;
  height: number;
  dx: number;
  dy: number;
  frame: number;
};

export class Actor {
  attackDelay = 5;
  aim = 0;
  get radius() {
    return this.kind === 'devil' ? 0.42 : 0.45;
  }

  hp = 100;
  dir = 0;
  action = 'Stand';
  frame = 0;
  wait = 0;
  corpseTicks = 0;
  impact?: {
    dx: number;
    dy: number;
    ticks: number;
    facing: number;
    action: string;
    frame: number;
  };
  target?: Pair;
  constructor(
    public x: number,
    public y: number,
    readonly kind: 'player' | 'zombie' | 'devil' | 'runner' | 'shell' | 'herald' | 'siege' = 'zombie',
  ) {
    this.action = this.idleAction;
    if (kind === 'siege') this.attackDelay = siege.firstCast;
    this.hp = kind === 'siege' ? 700 : kind === 'devil' ? 1000 : kind === 'player' ? 200 : kind === 'shell' ? 250 : kind === 'herald' ? 150 : 100;
  }
  get idleAction() {
    return this.kind === 'player' || this.kind === 'devil' ? 'Stand' : 'Zombie_Stand';
  }
  get armored() {
    return this.kind === 'shell' && this.hp > 100;
  }
  opacity(rate = fps) {
    return this.action === 'Dead'
      ? Math.max(0, Math.min(1, this.corpseTicks / rate))
      : 1;
  }
  animate(action: string, rate: number) {
    if (action !== this.action) this.frame = 0;
    this.action = action;
    this.frame += rate;
  }
}

type Pickup = { x: number; y: number; available: number; expires?: number };
function comboTicks(index: number, rate: number) {
  return (
    ((101 - Math.min(index, 100)) ** 2.5 / 100000.00000000003) * (rate * 3 - 3) +
    3
  );
}

type Device = { slot: 7 | 9; owner: number; x: number; y: number; armed: boolean; timer: number };
type Flight = {
  kind: 'grenade' | 'cluster' | 'rocket';
  owner: number; x: number; y: number; z: number;
  dx: number; dy: number; dz: number; life: number; best: number;
};

export class PlayerState {
  growth?: Growth;
  lastAuto?: Attribute;
  get maxHealth() { return value(this.growth,'health'); }
  get stride() { return .16*value(this.growth,'move')/100; }
  // Carry fractional ticks across consecutive shots to avoid dead rate upgrades.
  remainder = 0;
  reload(base:number) {
    if (!this.growth) return base;
    const ticks=base*100/value(this.growth,'rate')+this.remainder;
    const whole=Math.max(1,Math.round(ticks));
    this.remainder=ticks-whole;
    return whole;
  }
  weapon: Slot = 1;
  stock = [0,...slots.map(slot => capacity(slot, 1))];
  get ammo() { return this.stock[2]; }
  set ammo(value: number) { this.stock[2] = value; }
  get shells() { return this.stock[3]; }
  set shells(value: number) { this.stock[3] = value; }
  charging = 0;
  remote = false;
  shield = 0;
  deaths = 0;
  respawn = 0;
  departed?: boolean;
  constructor(readonly actor: Actor) {}
  cooldown = 0;
  shot?: {
    weapon: Slot;
    action: string;
    frame: number;
    dir: number;
    x: number;
    y: number;
    originX: number;
    originY: number;
    ends: Pair[];
    endX: number;
    endY: number;
    until: number;
  };
}

export class Game {
  pickups: Pickup[];
  pickupMessage = '';
  private messageUntil = 0;
  private multikill = 0;
  private multikillTimer = 0;
  private rewardSeed: number;
  private wallSoundSeed: number;
  private voiceSeed: number;
  private voiced = false;
  readonly target: number;
  readonly team: PlayerState[] = [];
  get player() { return this.team[0].actor; }
  get partner() { return this.team[1]; }
  enemies: Actor[] = [];
  sounds: number[] = [];
  // Per-tick events. The renderer stamps these onto the floor exactly once.
  splats: { x: number; y: number; variant: number; rotation: number }[] = [];
  get playerHit() {
    return this.player.impact;
  }
  private effectSeed: number;
  private effectRandom() {
    this.effectSeed = (Math.imul(1664525, this.effectSeed) + 1013904223) >>> 0;
    return this.effectSeed / 2 ** 32;
  }
  private hitPose() {
    return this.effectRandom() < 0.5 ? 'HitRear' : 'HitFront';
  }
  private splat(actor: Actor) {
    this.splats.push({
      x: actor.x + this.effectRandom() * 0.5 - 0.25,
      y: actor.y + this.effectRandom() * 0.5 - 0.25,
      variant: Math.floor(this.effectRandom() * 4),
      rotation: Math.floor(this.effectRandom() * 3),
    });
  }
  ticks = 0;
  kills = 0;
  score = 0;
  multiplier = 1;
  best = 1;
  private decay = 0;
  get comboRatio() {
    return this.multiplier <= 1 ? 0 : Math.max(0, this.decay / comboTicks(this.multiplier, this.rate));
  }
  readonly awards: { x: number; y: number; points: number }[] = [];
  get weapon() { return this.team[0].weapon; }
  set weapon(value: PlayerState["weapon"]) { this.team[0].weapon = value; }
  get ammo() { return this.team[0].ammo; }
  set ammo(value: PlayerState["ammo"]) { this.team[0].ammo = value; }
  get shells() { return this.team[0].shells; }
  set shells(value: PlayerState["shells"]) { this.team[0].shells = value; }
  get cooldown() { return this.team[0].cooldown; }
  set cooldown(value: PlayerState["cooldown"]) { this.team[0].cooldown = value; }
  get shot() { return this.team[0].shot; }
  set shot(value: PlayerState["shot"]) { this.team[0].shot = value; }
  get ammoLimit() { return capacity(2, this.best); }
  get shellLimit() { return capacity(3, this.best); }
  get fieldMode() { return !this.target && 'mutants' in this.difficulty; }
  get order():readonly Slot[] { return this.fieldMode ? fieldOrder : slots; }
  get milestones() { return this.fieldMode ? fieldUpgrades : upgrades; }
  unlocked(slot:Slot) { return this.best >= (this.fieldMode ? fieldUnlock(slot) : inventory[slot][2]); }
  available(slot: Slot, state = this.team[0]) {
    return slot === 1 || (isSlot(slot) && this.unlocked(slot) &&
      (state.stock[slot] > 0 || (slot === 9 && this.devices.some(d => d.slot === 9 && d.timer < 0 && d.owner === this.team.indexOf(state)))));
  }
  cycle(step: 1 | -1, state = this.team[0]): Slot {
    const order=this.order;
    let index=order.indexOf(state.weapon);
    do {
      index=(index+step+order.length)%order.length;
    } while (!this.available(order[index],state));
    return order[index];
  }
  readonly rate: number;
  readonly collisions: boolean;
  readonly damage: boolean;
  readonly devilsEnabled: boolean;
  readonly difficulty: typeof difficulties[number];
  wave = 1;
  rules = waveRules(this.wave);
  fireballs: Fireball[] = [];
  private devils = devilRules(1);
  private devilTimer = 0;
  private devilRemaining = 0;
  get waveTotal() {
    return this.rules.total + this.devils.total;
  }
  waveKills = 0;
  remaining = this.rules.total;
  private spawnTimer = this.rules.spawnDelay;
  readonly walls = new Map<number, { x: number; y: number; hp: number; fade: number }>();
  readonly rubble: Pair[] = [];
  readonly barrels = new Map<number, Pair>();
  blasts: { x: number; y: number; frame: number }[] = [];
  devices: Device[] = [];
  flights: Flight[] = [];
  smoke: {x: number; y: number; dx: number; dy: number; life: number}[] = [];
  private delayed: {x: number; y: number; damage: number; factor:number; delay: number}[] = [];
  private placedBarrels = new Map<number,number>();
  private placement = new Map<Actor, number>();
  private flightSeed = 0;
  private blocked = new Set<number>();
  private breach?: Float64Array;
  private readonly distance: Float64Array;
  private readonly neighbors: Int32Array;
  private readonly reserved: Int32Array;
  private readonly queue: Int32Array;
  private goals: number[] = [];
  private readonly independent: boolean;
  constructor(
    readonly room: Room,
    private seed = 12,
    private spreadSeed = seed ^ 0x9e3779b9,
    options: GameOptions = {},
  ) {
    this.target = options.duel ?? 0;
    this.rate = fps * (options.speed ?? 1);
    this.collisions = options.collisions !== false;
    this.damage = !!this.target || options.damage !== false;
    this.devilsEnabled = !this.target && options.devils !== false && !!room.devilSpawn?.length;
    this.difficulty = difficulties[options.difficulty ?? 0] ?? difficulties[0];

    this.growthSeed = spreadSeed ^ 0x1763b5;
    this.threatSeed = seed ^ 0x786fa;
    this.siegeSeed = seed ^ 0x5e163;
    this.effectSeed = seed ^ 0x6a09e667;
    this.flightSeed = seed ^ 0x791c34;
    this.rewardSeed = seed;
    this.wallSoundSeed = seed;
    this.voiceSeed = seed ^ 0x243f6a88;
    this.pickups = (room.pickups ?? []).map(([x, y]) => ({
      x,
      y,
      available: 0,
    }));
    this.team.push(new PlayerState(new Actor(...room.start, 'player')));
    // Clip overhanging scenery before flattening coordinates into row indices.
    for (const [l, t, r, b] of room.solids)
      for (let y = Math.max(0, t); y < Math.min(b, room.size[1]); y++)
        for (let x = Math.max(0, l); x < Math.min(r, room.size[0]); x++)
          this.blocked.add(this.key(x, y));

    for (const [x, y] of room.walls ?? [])
      this.walls.set(this.key(x, y), { x, y, hp: 1000, fade: 5 });
    for (const point of room.barrels ?? [])
      this.barrels.set(this.key(...point), point);
    this.independent = !this.target && options.onlinePlayers !== undefined;
    const count = this.target ? 2 : options.onlinePlayers ?? (options.coop ? 2 : 1);
    while (this.team.length < count) {
      const spawn = this.partnerSpawn(this.player);
      if (!spawn) throw Error('Missing valid team spawn');
      this.team.push(new PlayerState(new Actor(...spawn, 'player')));
    }
    if (this.superMode) for (const state of this.team) {
      state.growth=fresh();
      state.actor.hp=state.maxHealth;
    }
    if (!this.target) this.beginWave(this.difficulty.wave);
    this.setMultiplier(this.target ? 200 : this.difficulty.multiplier);
    // Actor reservations are
    // checked separately in pursue(), so they never invalidate these edges.
    const [width, height] = room.size;
    const cells = width * height;
    this.distance = new Float64Array(cells);
    this.queue = new Int32Array(cells);
    this.reserved = new Int32Array(cells);
    this.neighbors = new Int32Array(cells * directions.length).fill(-1);
    this.rebuildEdges();
  }
  private rebuildEdges() {
    this.goals = [];
    this.neighbors.fill(-1);
    const [width, height] = this.room.size;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (this.wall(x, y)) continue;
        let offset = this.key(x, y) * directions.length;
        for (const [dx, dy] of directions) {
          const a = x + dx,
            b = y + dy;
          if (!this.wall(a, b) && !this.wall(a, y) && !this.wall(x, b))
            this.neighbors[offset++] = this.key(a, b);
        }
      }
    }
  }
  private partnerSpawn(other: Actor) {
    let best = this.target ? -Infinity : Infinity, point: Pair | undefined;
    const starts = [...(this.room.partners ?? []), ...(this.room.starts ?? [this.room.start])];
    // Extra seats may outnumber authored markers. Try nearby cell centres in stable order.
    if (this.independent) {
      for (let radius = 2; radius <= 6; radius++)
        for (let dy = -radius; dy <= radius; dy++)
          for (let dx = -radius; dx <= radius; dx++)
            if (Math.max(Math.abs(dx), Math.abs(dy)) === radius)
              starts.push([Math.floor(other.x) + dx + .5, Math.floor(other.y) + dy + .5]);
    }
    for (const pos of starts) {
      const [x, y] = pos;
      const dx = Math.abs(x - other.x), dy = Math.abs(y - other.y);
      const d = dx * dx + dy * dy;
      // Prefer in-view starts, with a remote fallback for separated duel players.
      const remote = dx > 19 || dy > 13;
      const rank = remote ? -1 / d : d;
      if (this.target ? d < 1 || rank <= best : remote || d < 4 || d >= best) continue;
      if (this.independent && this.team.some(({actor:a}) => a.hp > 0 && Math.hypot(a.x-x,a.y-y) < 1)) continue;
      if (!this.mapFree(x, y, 0.45)) continue;
      if (this.enemies.some((z) => z.hp > 0 && Math.hypot(z.x - x, z.y - y) < 1)) continue;
      point = pos;
      best = rank;
    }
    return point;
  }
  get duelScore() {
    return this.partner.deaths + ' : ' + this.team[0].deaths;
  }
  get result() {
    if (this.target) return this.partner.deaths >= this.target ? 'P1 WINS' :
      this.team[0].deaths >= this.target ? 'P2 WINS' : '';
    return this.team.every(({ actor }) => actor.hp <= 0) ? 'GAME OVER' : '';
  }
  get superMode() { return !this.target && 'growth' in this.difficulty; }
  draft:Draft|null=null;
  private growthSeed:number;
  private threatSeed:number;
  private pressure=pressure(1,1);
  private randomCard() {
    this.growthSeed=(Math.imul(this.growthSeed,1664525)+1013904223)>>>0;
    return this.growthSeed/4294967296;
  }
  private levelUp() {
    const offers=this.team.map(s=>{
      s.charging=0;
      s.shot=undefined;
      s.lastAuto=undefined;
      if (s.departed) return [];
      const cards=offer(s.growth!,()=>this.randomCard());
      if (!cards.length && s.actor.hp>0) s.actor.hp=s.maxHealth;
      return cards;
    });
    this.draft={left:250,offers,picks:offers.map(()=>null)};
  }
  choose(index:number,wave:number,card:number,auto=false) {
    const d=this.draft, s=this.team[index];
    if (!d || wave!==this.wave || !s?.growth || s.departed || d.picks[index] ||
        !Number.isInteger(card) || card<0 || card>=d.offers[index].length) return false;
    const key=d.offers[index][card], hp=s.maxHealth;
    s.growth[key]++;
    d.picks[index]=key;
    if (auto) s.lastAuto=key;
    if (s.actor.hp>0) s.actor.hp+=s.maxHealth-hp;
    return true;
  }
  private advanceDraft(d:Draft) {
    if (--d.left<=0) d.offers.forEach((cards,i)=>{
      if (!d.picks[i] && cards.length) this.choose(i,this.wave,Math.floor(this.randomCard()*cards.length),true);
    });
    if (this.team.every((s,i)=>s.departed || d.picks[i] || !d.offers[i].length)) {
      this.draft=null;
      this.beginWave(this.wave+1);
    }
  }
  private beginWave(wave: number) {
    this.wave = wave;
    if (this.superMode && rewardWave(wave)) for (const state of this.team) state.lastAuto=undefined;
    this.voiced = false;
    // CUpgrades builds its spawn tables before State_InitWorld changes FPS.
    this.rules = waveRules(wave);
    if (this.superMode) {
      const count=this.team.filter(s=>!s.departed).length;
      const scale=this.pressure=pressure(wave,count);
      this.rules.total=Math.round(this.rules.total*scale.quantity);
      this.rules.limit=Math.min(this.rules.total,60+5*(count-1));
      this.rules.spawnDelay=Math.max(1,Math.round(Math.max(10,this.rules.spawnDelay)*scale.cadence));
      this.rules.speed*=scale.haste;
    }
    this.devils = devilRules(this.devilsEnabled ? wave : 1);
    this.devilTimer = this.devils.spawnDelay;
    this.devilRemaining = this.devils.total;
    this.waveKills = 0;
    this.remaining = this.rules.total;
    this.spawnTimer = this.rules.spawnDelay;
  }
  private updateWave() {
    // Keep corpses until the death animation and fade have completed.
    if (this.enemies.some((z) => z.corpseTicks < 0))
      this.enemies = this.enemies.filter((z) => z.corpseTicks >= 0);
    if (!this.remaining && !this.devilRemaining &&
        (!this.enemies.length || (this.superMode && this.waveKills===this.waveTotal))) {
      if (!this.superMode || !rewardWave(this.wave)) this.beginWave(this.wave+1);
      else if (!this.result) this.levelUp();
      return;
    }
    const activeDevils = this.enemies.filter(
      (z) => z.kind === 'devil' && z.hp > 0,
    ).length;
    const alive =
      this.waveTotal -
      this.remaining -
      this.devilRemaining -
      this.waveKills -
      activeDevils;
    if (this.devilRemaining && activeDevils < this.devils.limit) {
      this.devilTimer -= this.remaining || alive ? 1 : 10;
      if (this.devilTimer <= 0) this.spawn(true);
    }
    if (this.remaining && alive < this.rules.limit && this.spawnTimer-- <= 0)
      this.spawn();
  }
  private key(x: number, y: number) {
    return Math.floor(y) * this.room.size[0] + Math.floor(x);
  }
  private wall(x: number, y: number) {
    return (
      x < 0 ||
      y < 0 ||
      x >= this.room.size[0] ||
      y >= this.room.size[1] ||
      this.blocked.has(this.key(x, y)) ||
      this.barrels.has(this.key(x, y)) ||
      this.walls.has(this.key(x, y))
    );
  }
  private mapFree(x: number, y: number, r: number, escape?: number) {
    const free = (a: number, b: number) => this.key(a, b) === escape || !this.wall(a,b);
    return (
      x >= 1 + r &&
      y >= 1 + r &&
      x <= this.room.size[0] - 1 - r &&
      y <= this.room.size[1] - 1 - r &&
      free(x - r, y - r) &&
      free(x + r, y - r) &&
      free(x - r, y + r) &&
      free(x + r, y + r)
    );
  }
  // Render-only movement uses a detached actor and the latest authoritative contacts.
  previewMovement(state: PlayerState, steps: readonly Pick<Input,'x' | 'y'>[]) {
    const source = state.actor;
    if (!source.hp || source.wait || source.impact || !steps.length) return state;
    const p = Object.assign(new Actor(source.x,source.y,'player'), source);
    for (const {x,y} of steps) {
      const oldX = p.x, oldY = p.y;
      if (x || y) p.dir = direction(x,y);
      this.move(x * state.stride, y * state.stride, p, false, source);
      const action = oldX === p.x && oldY === p.y ? 'Stand' : 'Walk';
      const period = this.room.origins?.[state.weapon + '/' + action]?.[p.dir]?.length || (action === 'Stand' ? 1 : 8);
      p.frame = action === p.action ? (p.frame + .32) % period : 0;
      p.action = action;
    }
    return Object.assign(new PlayerState(p), state, {actor:p});
  }
  private move(dx: number, dy: number, p = this.player, impact = false, source = p) {
    const escape = this.placement.get(p);
    const r = p.radius * (impact ? 1 : 0.85);
    let x = p.x + dx,
      y = p.y + dy;
    // Resolve overlaps before the full move, then try X and Y separately.
    for (let pass = 0; pass < (impact ? 1 : 3); pass++) {
      let changed = false;
      const contacts =
        p === this.player && !this.partner ? this.enemies : [...this.team.map((s) => s.actor), ...this.enemies];
      // PlayerCollide skips Mapwho only on voluntary movement.
      for (const z of impact || this.collisions ? contacts : []) {
        if (z.action === 'Air' || z === source || z.hp <= 0) continue;
        const dist = Math.hypot(x - z.x, y - z.y);
        const gap = p.radius + z.radius;
        if (dist >= gap) continue;
        if (!dist) {
          x = p.x;
          y = p.y;
          break;
        }
        x = z.x + ((x - z.x) * gap) / dist;
        y = z.y + ((y - z.y) * gap) / dist;
        changed = true;
      }
      if (!this.mapFree(x, y, r, escape)) {
        if (this.mapFree(x, p.y, r, escape)) y = p.y;
        else if (this.mapFree(p.x, y, r, escape)) x = p.x;
        else return;
        changed = true;
      }
      if (!changed) break;
    }
    p.x = x;
    p.y = y;
    if (escape !== undefined && this.mapFree(x,y,r)) this.placement.delete(p);
  }
  private hurt(
    actor: Actor,
    fromX: number,
    fromY: number,
    damage: number,
    source: 'shot' | 'blast' | 'fireball' | 'melee' = 'shot',
  ) {
    if (!this.damage && actor.kind === 'player' && (source === 'shot' || source === 'blast')) return;
    if (actor.hp <= 0 || (actor.kind === 'player' &&
        this.team.some((s) => s.actor === actor && s.shield > 0))) return;
    if (actor.action === 'Air') return;
    actor.hp = Math.max(0, actor.hp - damage);
    if (actor.kind === 'siege') {
      if (actor.hp) { this.splat(actor); return; }
      this.siege = null;
    }
    const dx = actor.x - fromX,
      dy = actor.y - fromY;
    const length = Math.hypot(dx, dy);
    const mass = actor.kind === 'devil' ? 5 : actor.kind === 'player' ? 2 : 1;
    const strength = source === 'melee'
      ? Math.max(damage / 5 / 32 / 2, 0.3)
      : Math.max(((damage / 5) * 2) / 32 / mass, 0.3);
    let ticks = 1;
    for (let speed = strength; speed >= 0.01; speed *= 0.65) ticks++;
    const facing = actor.impact?.facing ?? actor.dir;
    actor.target = undefined;
    actor.wait = 0;
    if (actor.kind === 'runner') actor.attackDelay = 40;
    if (length) actor.dir = direction(-dx, -dy);
    const action = this.hitPose();
    actor.impact = {
      dx: (dx / (length || 1)) * strength,
      dy: (dy / (length || 1)) * strength,
      ticks,
      facing,
      action,
      frame: 0,
    };
    this.splat(actor);
    if (actor.kind !== 'player') {
      actor.frame = 0;
      actor.animate(actor.hp <= 0 ? 'Dying' : action, 0);
      if (actor.hp <= 0) this.recordKill(actor);
    } else if (actor.hp <= 0) {
      actor.impact = undefined;
      if (this.target) {
        this.team.find((s) => s.actor === actor)!.deaths++;
        this.pickups.push({ x: actor.x, y: actor.y, available: this.ticks,
          expires: this.ticks + 10 * this.rate });
      }
    }
  }
  private advanceImpact(actor: Actor) {
    const hit = actor.impact;
    if (!hit) return false;
    const { x, y } = actor;
    this.move(hit.dx, hit.dy, actor, true);
    hit.dx = (actor.x - x) * 0.65;
    hit.dy = (actor.y - y) * 0.65;
    if (actor.hp > 0) {
      this.splat(actor);
      hit.frame = Math.min(1, hit.frame + 0.34);
      if (actor.kind !== 'player') actor.frame = hit.frame;
    }
    if (--hit.ticks <= 0) {
      actor.impact = undefined;
      if (actor.hp > 0) {
        actor.dir = hit.facing;
        actor.wait = 3;
        actor.animate(actor.idleAction, 0);
      }
    }
    return true;
  }
  // Shared distance field, rebuilt when the player changes cells or terrain opens.
  private routes() {
    const goals = this.team.filter(s => s.actor.hp > 0).map(({actor}) => this.key(actor.x, actor.y));
    if (goals.length === this.goals.length && goals.every((cell,i) => cell === this.goals[i])) return;
    this.goals = goals;
    const { distance, neighbors, queue } = this;
    distance.fill(Infinity);
    let end = 0;
    for (const cell of goals) {
      if (distance[cell] === 0) continue;
      distance[cell] = 0;
      queue[end++] = cell;
    }
    const sources = end;
    for (let head = 0; head < end; head++) {
      const cell = queue[head];
      const cost = distance[cell] + 1;
      const start = cell * directions.length;
      for (let i = start; i < start + directions.length; i++) {
        const next = neighbors[i];
        if (next === -1) break;
        if (distance[next] !== Infinity) continue;
        distance[next] = cost;
        queue[end++] = next;
      }
    }
    // Keep the open route preferred. Only isolated actors consult this
    // second field, which permits cardinal steps through breakable cells.
    if (!this.walls.size) {
      this.breach = undefined;
      return;
    }
    const breach = (this.breach ??= new Float64Array(distance.length));
    breach.fill(Infinity);
    for (let i = 0; i < sources; i++) breach[queue[i]] = 0;
    end = sources;
    const [width, height] = this.room.size;
    for (let head = 0; head < end; head++) {
      const cell = queue[head];
      const col = cell % width;
      const row = Math.floor(cell / width);
      for (let i = 0; i < directions.length; i += 2) {
        const a = col + directions[i][0], b = row + directions[i][1];
        if (a < 0 || b < 0 || a >= width || b >= height) continue;
        const next = this.key(a, b);
        if (breach[next] !== Infinity || this.blocked.has(next) || this.barrels.has(next))
          continue;
        breach[next] = breach[cell] + 1;
        queue[end++] = next;
      }
    }
  }
  private spawn(devil = false) {
    const points = devil ? this.room.devilSpawn! : this.room.spawn;
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    for (let i = 0; i < points.length; i++) {
      const [x, y] = points[(this.seed + i) % points.length];
      if (
        this.enemies.some(
          (z) => z.hp > 0 && this.key(z.x, z.y) === this.key(x, y),
        )
      )
        continue;
      // Replace slots, keeping wave counts, spawn RNG and progression unchanged.
      const index = this.rules.total - this.remaining;
      const slot = index % 5;
      const mutant = 'mutants' in this.difficulty;
      const elite = mutant && this.wave >= 5 && index === (this.superMode?9:3);
      const kind = devil ? 'devil' : elite ? 'siege' : mutant && slot === 0 ? 'runner'
        : mutant && slot === 2 ? 'shell'
        : mutant && this.wave >= 2 && index % 15 === 4 ? 'herald' : 'zombie';
      let variant:Actor['kind']=kind;
      if (this.superMode && kind==='zombie') {
        this.threatSeed=(Math.imul(this.threatSeed,1664525)+1013904223)>>>0;
        if (this.threatSeed/4294967296<this.pressure.elite)
          variant=index%2?'runner':'shell';
      }
      const enemy = new Actor(x + 0.5, y + 0.5, variant);
      if (kind === 'siege') {
        enemy.hp += Math.min(600,(this.wave-5)*30) + 180*(this.team.filter(s=>!s.departed).length-1);
        this.nextLeap = true;
      }
      if (this.superMode) {
        const scale=this.pressure.durability;
        const factor=kind==='siege' ? .8+(scale-1)*.5 : scale;
        enemy.hp=Math.round(enemy.hp*factor*(kind==='devil' ? this.pressure.devil : 1));
      }
      this.enemies.push(enemy);
      if (devil) {
        this.devilRemaining--;
        this.devilTimer = this.devils.spawnDelay;
        return;
      }
      this.remaining--;
      this.spawnTimer = this.rules.spawnDelay;
      break;
    }
  }
  private setMultiplier(value: number) {
    this.multiplier = Math.max(1, Math.min(999, value));
    const old = this.best;
    this.best = Math.max(old, this.multiplier);
    applyMilestones(this.team, old, this.best);
    this.decay = comboTicks(this.multiplier, this.rate);
  }
  // A single shared voice cue for the whole wave, including attacks against walls.
  private enemyVoice(id: number) {
    if (this.voiced) return;
    this.voiced = true;
    this.sounds.push(id);
  }
  private recordKill(z: Actor) {
    this.voiceSeed = (Math.imul(1664525, this.voiceSeed) + 1013904223) >>> 0;
    this.enemyVoice(542 + (this.voiceSeed >>> 30));
    this.kills++;
    this.waveKills++;
    this.setMultiplier(this.multiplier + 1);
    const devil = z.kind === 'devil';
    const points = (devil ? 1000 : 100) * this.multiplier;
    this.score += points;
    this.awards.push({ x: z.x, y: z.y, points });
    if (!devil) this.multikillTimer = comboTicks(++this.multikill, this.rate) / 6;
    if ((devil || this.multikill % 5 === 0) && !this.wall(z.x, z.y)) {
      this.pickups.push({
        x: Math.floor(z.x) + 0.5,
        y: Math.floor(z.y) + 0.5,
        available: this.ticks + 1,
        expires: this.ticks + 1 + 10 * this.rate,
      });
    }
  }
  private collect(state: PlayerState) {
    // RandomPickup scales the life weight by the sum of active non-pistol weights.
    // Keep reward draws independent of the spawn stream for deterministic replay.
    let total = 0;
    const weights: [Slot, number][] = [];
    for (const slot of slots) {
      if (slot === 1 || !this.unlocked(slot)) continue;
      total += (1 - state.stock[slot] / capacity(slot, this.best)) * 0.75 + 0.25;
      weights.push([slot, total]);
    }
    this.rewardSeed = (Math.imul(1664525, this.rewardSeed) + 1013904223) >>> 0;
    const roll = (this.rewardSeed / 2 ** 32) * (total + (1 - state.actor.hp / state.maxHealth) * total);
    const slot = weights.find(([,end]) => roll < end)?.[0];
    if (slot) {
      state.stock[slot] = capacity(slot, this.best);
      if (state.weapon === slot) state.cooldown = 0;
      this.pickupMessage = inventory[slot][1] + '弹药已补满';
    } else if (total > 0) {
      state.actor.hp = state.maxHealth;
      this.pickupMessage = '生命已补满';
    } else {
      this.pickupMessage = '尚无可补给的武器';
    }
    this.messageUntil = this.ticks + this.rate * 2;
    this.sounds.push(551);
  }
  pickupOpacity(item: Pickup) {
    if (item.available > this.ticks) return 0;
    return item.expires === undefined
      ? 1
      : Math.max(0, Math.min(1, (item.expires - this.ticks) / this.rate));
  }
  private updatePickups() {
    if (this.ticks >= this.messageUntil) this.pickupMessage = '';
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const item = this.pickups[i];
      if (item.expires !== undefined && item.expires < this.ticks) {
        this.pickups.splice(i, 1);
        continue;
      }
      if (item.available > this.ticks) continue;
      const state = this.team.find(({ actor }) => actor.hp > 0 &&
        this.key(actor.x, actor.y) === this.key(item.x, item.y));
      if (!state) continue;
      this.collect(state);
      if (item.expires !== undefined) this.pickups.splice(i, 1);
      else item.available = this.ticks + (this.target ? 10 : 30) * this.rate + 2;
    }
  }
  private damageWall(id: number, damage: number) {
    const wall = this.walls.get(id);
    if (!wall || wall.hp <= 0) return;
    wall.hp = Math.max(0, wall.hp - damage);
    if (!wall.hp) {
      wall.fade--;
      this.rubble.push([wall.x, wall.y]);
    }
  }
  private advanceWalls() {
    this.rubble.length = 0;
    let changed = false;
    for (const [id, wall] of this.walls) {
      if (!wall.hp && --wall.fade === 0) {
        this.walls.delete(id);
        changed = true;
      }
    }
    if (changed) this.rebuildEdges();
  }
  private detonate(first: number) {
    const point = this.barrels.get(first);
    if (point) this.explode(...point, 0, first);
  }
  private explode(x: number, y: number, damage: number, first?: number, factor=1) {
    // Keep chain reactions iterative. Terrain only needs one rebuild per chain.
    const pending: (number | undefined)[] = [first];
    let changed = false;
    for (const id of pending) {
      if (id !== undefined) {
        const point = this.barrels.get(id);
        if (!point) continue;
        this.barrels.delete(id);
        const owner=this.placedBarrels.get(id);
        this.placedBarrels.delete(id);
        damage = owner!==undefined ? strength(4,this.best) : 100;
        factor=owner===undefined?1:value(this.team[owner].growth,'damage')/100;
        [x,y] = point;
        this.extraEffects(4,x,y,damage,this.best,owner??0, factor);
        changed = true;
      }
      const range = 2 + Math.max(0, damage - 100) * .005;
      const amount = (d: number) => damage * (d <= range * .5 ? 1 : d <= range * .75 ? .75 : .5);
      this.blasts.push({ x, y, frame: 0 });
      this.sounds.push(548);
      for (const actor of [...this.team.map((s) => s.actor), ...this.enemies]) {
        const d = Math.hypot(actor.x - x, actor.y - y);
        if (d <= range) this.hurt(actor, x, y, amount(d)*(actor.kind==='player'?1:factor), 'blast');
      }
      for (const [key, wall] of this.walls) {
        const d = Math.hypot(wall.x - x, wall.y - y);
        if (d <= range) this.damageWall(key, amount(d));
      }
      for (const [next, [a, b]] of this.barrels)
        if (Math.hypot(a - x, b - y) <= range) pending.push(next);
    }
    if (changed) this.rebuildEdges();
  }
  private place(state: PlayerState, slot: 4 | 6 | 7 | 9) {
    const owner = this.team.indexOf(state), p = state.actor;
    if (slot === 9 && state.remote) {
      state.remote = false;
      for (const d of this.devices) {
        if (d.slot !== 9 || d.owner !== owner || d.timer >= 0) continue;
        d.timer = this.rate / 10;
        this.sounds.push(550);
      }
      return;
    }
    const x = Math.floor(p.x) + .5, y = Math.floor(p.y) + .5;
    const id = this.key(x,y);
    if (this.wall(x,y) || this.devices.some(d => d.x === x && d.y === y) ||
        [...this.enemies,...this.team.map(s => s.actor)].some(a =>
          a !== p && a.hp > 0 && this.key(a.x,a.y) === id)) return;
    if (slot === 4 || slot === 6) {
      if (this.placement.has(p)) return;
      if (this.siege?.kind === 'leap' && this.siege.age < this.siege.duration) {
        const [tx,ty] = this.siege.points[0];
        if (Math.abs(tx-x)<1 && Math.abs(ty-y)<1) return;
      }
      // A neighbour may straddle the boundary without occupying the centre cell.
      if (this.team.some(({actor:a}) => a !== p && a.hp > 0 &&
          Math.abs(a.x-x) < .5+a.radius && Math.abs(a.y-y) < .5+a.radius)) return;
      // Reject a fully enclosed placement: the owner must have an exit.
      if (![0,2,4,6].some(i => this.mapFree(x+directions[i][0],y+directions[i][1],p.radius))) return;
      // MimicItem uses the actor cell. Let its occupant exit once, without
      // granting passage through adjacent obstacles or allowing re-entry.
      this.placement.set(p,id);
      if (slot === 4) {
        this.barrels.set(id,[x,y]);
        this.placedBarrels.set(id,owner);
      } else this.walls.set(id,{x,y,hp:1000,fade:5});
      this.rebuildEdges();
      // Targets can span several ticks. Revoke paths into this cell and
      // diagonals that would now cut its corner, leaving other orders intact.
      for (const actor of this.enemies) {
        if (!actor.target) continue;
        const [tx,ty] = actor.target;
        if (this.key(tx,ty) === id || this.key(tx,actor.y) === id ||
            this.key(actor.x,ty) === id) actor.target = undefined;
      }
      this.sounds.push(549);
    } else {
      this.devices.push({slot, owner, x, y, armed: !this.target, timer: -1});
      state.remote = slot === 9;
      this.sounds.push(557);
    }
    state.stock[slot]--;
    state.cooldown = interval(slot,this.best);
  }
  private advanceDevices() {
    if (!this.devices.length) return;
    const actors = this.target ? this.team.map(s => s.actor) : this.enemies;
    this.devices = this.devices.filter(d => {
      if (d.timer < 0) {
        if (d.slot === 9) return true;
        const occupied = actors.some(a => a.hp > 0 && this.key(a.x,a.y) === this.key(d.x,d.y));
        if (!occupied) d.armed = true;
        if (!occupied || !d.armed) return true;
        this.sounds.push(550);
        d.timer = this.rate * 2;
      }
      if (--d.timer >= 0) return true;
      const damage = strength(d.slot,this.best);
      this.extraEffects(d.slot,d.x,d.y,damage,this.best,d.owner);
      this.explode(d.x,d.y,damage,undefined,value(this.team[d.owner].growth,'damage')/100);
      return false;
    });
  }
  private flightRandom() {
    this.flightSeed = (Math.imul(1664525, this.flightSeed) + 1013904223) >>> 0;
    return this.flightSeed / 2 ** 32;
  }
  private burst(f: Flight) {
    const {x,y,best,owner} = f;
    const rocket = f.kind === 'rocket';
    const damage = strength(rocket ? 8 : 5,best);
    this.explode(x,y,damage,undefined,value(this.team[owner].growth,'damage')/100);
    if (f.kind !== 'cluster') this.extraEffects(rocket ? 8 : 5,x,y,damage,best,owner);
  }
  private extraEffects(slot: EffectSlot, x: number, y: number, damage: number,
    best: number, owner: number, factor=value(this.team[owner].growth,'damage')/100) {
    const {split,level} = effectLevels(slot,best);
    if (split) for (let i = 0; i < 4; i++) {
      const a = (i + (this.flightRandom() - .5) / 2) * Math.PI / 2;
      const life = 16 + Math.floor(this.flightRandom() * 8);
      const speed = .05 + this.flightRandom() * .05;
      this.flights.push({kind:'cluster',owner,x,y,z:0,dx:Math.cos(a)*speed,dy:Math.sin(a)*speed,
        dz:.5,life,best:0});
    }
    for (let i = 0; i < level * 1.5; i++) {
      const a = (i + (this.flightRandom() - .5) / 4) * 2 * Math.PI / (level * 1.5);
      this.delayed.push({x:x+Math.cos(a),y:y+Math.sin(a),damage,factor,delay:2+Math.floor(this.flightRandom()*4)});
    }
  }
  private advanceFlights() {
    if (this.smoke.length) this.smoke = this.smoke.filter(s => {
      s.x += s.dx *= 1.2;
      s.y += s.dy *= 1.2;
      return --s.life > 0;
    });
    if (this.delayed.length) {
      const pending = this.delayed;
      this.delayed = [];
      for (const b of pending) {
        if (--b.delay > 0) this.delayed.push(b);
        else this.explode(b.x,b.y,b.damage,undefined,b.factor);
      }
    }
    if (!this.flights.length) return;
    const moving = this.flights;
    this.flights = [];
    for (const f of moving) {
      if (f.kind === 'rocket') {
        if (this.flightRandom() < .5) {
          const scale = -.5 / Math.hypot(f.dx,f.dy);
          this.smoke.push({x:f.x,y:f.y,dx:f.dx*scale,dy:f.dy*scale,life:6});
        }
        f.dx *= 1.1;
        f.dy *= 1.1;
        const speed = Math.hypot(f.dx,f.dy);
        const trace = this.trace(this.team[f.owner].actor,0,0,f.dx/speed,f.dy/speed,speed,false,f);
        [f.x,f.y] = trace.end;
        if (trace.hit || Number.isFinite(trace.wall)) { this.burst(f); continue; }
      } else {
        let bounce = false;
        f.dz -= .06;
        if (f.z + f.dz < 0) {
          f.dz = Math.abs(f.dz) <= .06 ? 0 : Math.abs(f.dz) * .5;
          f.dx *= .5;
          f.dy *= .5;
          f.z = 0;
          bounce = true;
        }
        const blockX = this.wall(f.x+f.dx,f.y), blockY = this.wall(f.x,f.y+f.dy);
        const corner = !blockX && !blockY && this.wall(f.x+f.dx,f.y+f.dy);
        if (blockX || blockY || corner) {
          f.dx *= blockX || corner ? -.25 : .25;
          f.dy *= blockY || corner ? -.25 : .25;
          bounce = true;
        }
        if (bounce && Math.hypot(f.dx,f.dy,f.dz) > .06) this.sounds.push(552);
        f.x += f.dx;
        f.y += f.dy;
        f.z += f.dz;
      }
      if (--f.life <= 0) this.burst(f);
      else this.flights.push(f);
    }
  }
  // Traverse grid boundaries, checking both incident cells at a corner.
  private wallDistance(
    x: number,
    y: number,
    dx: number,
    dy: number,
    limit: number,
    onBlock?: (id: number) => void,
  ) {
    const blocked = (a: number, b: number) => {
      if (!this.wall(a, b)) return false;
      if (a >= 0 && b >= 0 && a < this.room.size[0] && b < this.room.size[1])
        onBlock?.(this.key(a, b));
      return true;
    };
    let col = Math.floor(x),
      row = Math.floor(y);
    if (blocked(col, row)) return 0;
    const sx = Math.sign(dx),
      sy = Math.sign(dy);
    const stepX = dx ? 1 / Math.abs(dx) : Infinity,
      stepY = dy ? 1 / Math.abs(dy) : Infinity;
    let tx = dx ? (col + (sx > 0 ? 1 : 0) - x) / dx : Infinity;
    let ty = dy ? (row + (sy > 0 ? 1 : 0) - y) / dy : Infinity;
    while (Math.min(tx, ty) <= limit) {
      const t = Math.min(tx, ty);
      const crossX = tx <= t + 1e-10,
        crossY = ty <= t + 1e-10;
      if (
        (crossX && blocked(col + sx, row)) ||
        (crossY && blocked(col, row + sy))
      )
        return t;
      if (crossX) {
        col += sx;
        tx += stepX;
      }
      if (crossY) {
        row += sy;
        ty += stepY;
      }
      if (blocked(col, row)) return t;
    }
    return Infinity;
  }
  private fire(state: PlayerState, spread: boolean) {
    const p = state.actor;
    const [u, v] = directions[p.dir];
    const length = Math.hypot(u, v);
    let dx = u / length,
      dy = v / length;
    if (spread && (state.weapon === 1 || state.weapon === 2)) {
      // Draw exactly once per fired shot, independently of spawns and effects.
      this.spreadSeed =
        (Math.imul(1664525, this.spreadSeed) + 1013904223) >>> 0;
      const offset =
        (this.spreadSeed / 2 ** 31 - 1) * spreadDegrees[state.weapon];
      const angle = ((p.dir * 45 + offset) * Math.PI) / 180;
      dx = Math.cos(angle);
      dy = Math.sin(angle);
    }
    const offsets = this.room.origins?.[state.weapon + '/' + p.action]?.[p.dir];
    const [ox, oy] = offsets?.[Math.floor(p.frame) % offsets.length] ?? [0, 0];
    const startX = p.x + ox,
      startY = p.y + oy;
    const slot = state.weapon, best = this.best;
    if (slot === 4 || slot === 6 || slot === 7 || slot === 9) return this.place(state,slot);
    if (slot === 5 || slot === 8) {
      const rocket = slot === 8;
      const power = rocket ? .5 : Math.max(.25, Math.min(.75, state.charging / this.rate));
      state.charging = 0;
      state.stock[slot]--;
      state.cooldown = state.reload(interval(slot,best));
      if (rocket) this.sounds.push(560);
      const obstruction = this.wallDistance(p.x,p.y,ox,oy,1);
      const f: Flight = { kind: rocket ? 'rocket' : 'grenade', owner:this.team.indexOf(state),
        x:startX,y:startY,z:rocket ? 1 : 1.25,dx:dx*power*value(state.growth,'range')/100,dy:dy*power*value(state.growth,'range')/100,dz:rocket ? 0 : power*.5,
        life:rocket ? 100 : 60,best };
      if (rocket && Number.isFinite(obstruction)) {
        f.x = p.x + ox * obstruction;
        f.y = p.y + oy * obstruction;
        this.burst(f);
      } else this.flights.push(f);
      return;
    }
    const uzi = slot === 2, shotgun = slot === 3, rail = slot === 10;
    const range = reach(slot,best)*value(state.growth,'range')/100;
    const damage = strength(slot,best)*value(state.growth,'damage')/100;
    state.cooldown = state.reload(interval(slot,best));
    if (slot !== 1) state.stock[slot]--;
    this.sounds.push(rail ? 559 : shotgun ? 561 : uzi ? 562 : 558);

    const angles = [0];
    if (shotgun) {
      const wide = widthLevel(best);
      const step = 1.25 * (wide + 1);
      angles.push(-step, step);
      if (wide) angles.push(-2 * step, 2 * step);
    }
    // Resolve the entire volley against one snapshot, then apply its effects.
    const traces = angles.map((angle) => {
      const a = (angle * Math.PI) / 180;
      return this.trace(p, ox, oy, dx * Math.cos(a) - dy * Math.sin(a),
        dy * Math.cos(a) + dx * Math.sin(a), range, rail);
    });
    for (const { hit, object, wall, pierced } of traces) {
      if (pierced) for (const actor of pierced) this.hurt(actor, startX, startY, damage);
      if (hit) this.hurt(hit, startX, startY, damage);
      else if (this.barrels.has(object)) this.detonate(object);
      else if (Number.isFinite(wall)) {
        this.damageWall(object, damage);
        this.wallSoundSeed = (Math.imul(1664525, this.wallSoundSeed) + 1013904223) >>> 0;
        this.sounds.push(553 + Math.floor((this.wallSoundSeed / 2 ** 32) * 3));
      }
    }
    const [x, y] = traces[0].end;
    state.shot = {
      weapon: state.weapon,
      action: p.action,
      frame: p.frame,
      dir: p.dir,
      x: p.x,
      y: p.y,
      originX: startX,
      originY: startY,
      ends: traces.map((trace) => trace.end),
      endX: x,
      endY: y,
      until: this.ticks + 2,
    };
  }
  private trace(p: Actor, ox: number, oy: number, dx: number, dy: number, range: number,
    pierce = false, origin: {x:number; y:number} = p) {
    const startX = origin.x + ox, startY = origin.y + oy;
    const pierced: Actor[] | undefined = pierce ? [] : undefined;
    // A muzzle beyond a thin corner must not bypass the blocking cell.
    let object = -1;
    const remember = (id: number) => { object = id; };
    const obstruction = this.wallDistance(origin.x, origin.y, ox, oy, 1, remember);
    const wall = Number.isFinite(obstruction)
      ? 0
      : this.wallDistance(startX, startY, dx, dy, range, remember);
    let distance = Math.min(range, wall);
    let hit: Actor | undefined;
    // Damage filtering happens after contact, including a protected teammate.
    const targets = this.partner ? [...this.team.map(s => s.actor).filter(a => a !== p), ...this.enemies] : this.enemies;
    for (const z of targets) {
      if (z.action === 'Air' || z === p || z.hp <= 0) continue;
      const rx = z.x - startX,
        ry = z.y - startY;
      const along = rx * dx + ry * dy,
        side = rx * dy - ry * dx;
      const chord = z.radius ** 2 - side ** 2;
      if (chord <= 0) continue;
      const half = Math.sqrt(chord);
      if (along + half < 0) continue;
      const entry = Math.max(0, along - half);
      if (entry < distance && pierced) pierced.push(z);
      else if (entry < distance) {
        hit = z;
        distance = entry;
      }
    }
    const x = Number.isFinite(obstruction)
      ? origin.x + ox * obstruction
      : startX + dx * distance;
    const y = Number.isFinite(obstruction)
      ? origin.y + oy * obstruction
      : startY + dy * distance;
    return { hit, object, wall, pierced, end: [x, y] as Pair };
  }
  private devilAttack(z: Actor, speed: number, p: Actor) {
    if (z.action === 'Devil_Attack') {
      const before = z.frame;
      z.frame += Math.min(0.2 * speed * fps * 1.5, 1);
      if (before < 3 && z.frame >= 3) {
        const dx = Math.cos(z.aim),
          dy = Math.sin(z.aim);
        const [ox, oy, height] = this.room.devilHands?.[z.dir] ?? [
          dx * 0.63,
          dy * 0.63,
          0.84,
        ];
        if (this.wallDistance(z.x, z.y, ox, oy, 1) > 1)
          this.fireballs.push({
            owner: z,
            x: z.x + ox,
            y: z.y + oy,
            height,
            dx: dx * 0.15,
            dy: dy * 0.15,
            frame: 0,
          });
      }
      if (z.frame >= 4) z.animate('Stand', 0);
      return true;
    }
    const dx = p.x - z.x,
      dy = p.y - z.y,
      d = Math.hypot(dx, dy);
    if (z.attackDelay > 0) z.attackDelay--;
    else if (d <= 5 && this.wallDistance(z.x, z.y, dx, dy, 1) > 1) {
      const blocked = this.enemies.some((other) => {
        if (other === z || other.kind !== 'devil' || other.hp <= 0)
          return false;
        const x = other.x - z.x,
          y = other.y - z.y,
          t = (x * dx + y * dy) / (d * d);
        return (
          t > 0 &&
          t < 1 &&
          Math.hypot(x - t * dx, y - t * dy) < other.radius + 0.1
        );
      });
      if (!blocked) {
        z.target = undefined;
        const facing = direction(dx, dy);
        if (z.dir !== facing) {
          z.dir = facing;
          z.animate('Stand', 0);
        } else {
          z.aim = Math.atan2(dy, dx);
          z.animate('Devil_Attack', 0);
        }
        return true;
      }
    }
    if (d < 1) {
      z.dir = direction(dx, dy);
      z.animate('Stand', 0);
      return true;
    }
    return false;
  }
  private advanceFireballs() {
    if (!this.fireballs.length) return;
    const actors = [...this.team.map((s) => s.actor), ...this.enemies];
    this.fireballs = this.fireballs.filter((ball) => {
      ball.dx *= 1.02;
      ball.dy *= 1.02;
      // Sweep in short increments so accelerating shots cannot skip a cell.
      const steps = Math.ceil(Math.hypot(ball.dx, ball.dy) / 0.1);
      for (let i = 0; i < steps; i++) {
        const x = ball.x + ball.dx / steps,
          y = ball.y + ball.dy / steps;
        for (const [id, [bx, by]] of this.barrels) {
          if (Math.abs(x - bx) <= 0.75 && Math.abs(y - by) <= 0.75) {
            this.detonate(id);
            return false;
          }
        }
        for (const [id, wall] of this.walls) {
          if (Math.abs(x - wall.x) <= 0.75 && Math.abs(y - wall.y) <= 0.75) {
            this.damageWall(id, 50);
            return false;
          }
        }
        // Entry lanes are walkable for enemies even outside the player boundary.
        if (
          this.wall(x - 0.25, y - 0.25) ||
          this.wall(x + 0.25, y - 0.25) ||
          this.wall(x - 0.25, y + 0.25) ||
          this.wall(x + 0.25, y + 0.25)
        )
          return false;
        const hits = actors.filter(
          (a) =>
            a !== ball.owner &&
            a.hp > 0 &&
            Math.hypot(a.x - x, a.y - y) <= a.radius + 0.25,
        );
        if (hits.length) {
          for (const a of hits) this.hurt(a, ball.x, ball.y, this.superMode ? this.pressure.contact : 50, 'fireball');
          return false;
        }
        ball.x = x;
        ball.y = y;
      }
      ball.frame = (ball.frame + 1) % 16;
      return true;
    });
  }
  // Multiple actors may occupy a cell after impact, or reserve a cell they
  // already overlap. A count preserves both reservations when one moves.
  private reserve(z: Actor, change: 1 | -1) {
    if (z.hp <= 0) return;
    this.reserved[this.key(z.x,z.y)] += change;
    if (z.target) this.reserved[this.key(z.target[0],z.target[1])] += change;
  }
  // A runner telegraphs for 15 ticks, then follows the normal collision-aware
  // route for 18 fast steps. Close combat and knockback cancel the rush.
  private runnerSpeed(z: Actor, distance: number, base: number) {
    if (z.action === 'Windup') {
      if (++z.frame < 15) return 0;
      z.animate('Zombie_Stand', 0);
      z.attackDelay = 75;
    } else if (z.attackDelay > 0) {
      z.attackDelay--;
    } else if (distance <= 7) {
      z.animate('Windup', 0);
      return 0;
    }
    if (z.attackDelay > 57) return .24;
    if (z.action === 'Rush') z.animate('Zombie_Stand', 0);
    return base * 1.7;
  }
  // Resolve the aura before movement, independent of enemy iteration order.
  // Only walking speed changes. Overlapping auras cannot stack.
  private readonly rallied = new Set<Actor>();
  private rally() {
    this.rallied.clear();
    for (const h of this.enemies) {
      if (h.kind !== 'herald' || h.hp <= 0) continue;
      for (const z of this.enemies) {
        if (z.kind !== 'zombie' || z.hp <= 0) continue;
        if ((z.x-h.x)**2 + (z.y-h.y)**2 <= rallyRadius**2) this.rallied.add(z);
      }
    }
  }
  siege: Siege | null = null;
  private siegeSeed: number;
  private nextLeap = true;
  private cast(z:Actor) {
    const cast = this.siege;
    if (!cast) {
      if (--z.attackDelay>0 || z.action==='Zombie_Attack') return false;
      const players = this.team.map(s=>s.actor).filter(p=>p.hp>0);
      const free = (x:number,y:number)=>this.mapFree(x,y,.4);
      const point = this.nextLeap && leapPoint(players,free);
      const points = point ? [point] : rainPoints(players,this.room.size,free,()=>{
        this.siegeSeed = (Math.imul(1664525,this.siegeSeed)+1013904223)>>>0;
        return this.siegeSeed/4294967296;
      },this.wave);
      if (!points.length) { z.attackDelay=25; return false; }
      this.nextLeap = !point;
      this.siege = {kind:point?'leap':'rain',points,age:0,
        radius:point?siege.radius:siege.rockRadius,
        duration:point?Math.ceil(siege.radius/(.16*.75*(this.superMode ? .9 : 1))):siege.rainTicks};
      z.target = undefined;
      z.animate(point?'Crouch':'Summon',0);
      return true;
    }
    const leap = cast.kind==='leap';
    const age = ++cast.age;
    if (age===cast.duration) {
      if (leap) [z.x,z.y]=cast.points[0];
      z.animate('Recover',0);
      for (const {actor:p} of this.team) {
        const hit = cast.points.find(point=>inside(p,point,cast.radius));
        if (hit) this.hurt(p,hit[0],hit[1],leap?siege.leapDamage:siege.rainDamage,'melee');
      }
    } else if (age>=cast.duration+siege.recovery) {
      this.siege=null;
      z.attackDelay=Math.max(55,105-this.wave*2);
      z.animate(z.idleAction,0);
    } else if (leap && age<cast.duration && age>=cast.duration-siege.flight) {
      z.animate('Air',1);
    } else z.frame++;
    return true;
  }
  private pursue(z: Actor) {
    let p = this.player;
    for (let i = 1; i < this.team.length; i++) {
      const candidate = this.team[i].actor;
      if (candidate.hp > 0 && (p.hp <= 0 ||
          Math.hypot(candidate.x - z.x, candidate.y - z.y) < Math.hypot(p.x - z.x, p.y - z.y))) p = candidate;
    }
    const devil = z.kind === 'devil';
    let speed = this.rules.speed * (devil ? 2 : 1);
    if (this.advanceImpact(z) && z.hp > 0) return;
    if (z.hp <= 0) {
      if (z.action === 'Dead') z.corpseTicks--;
      if (z.action === 'Dying') this.splat(z);
      if (z.action === 'Dying' && (z.frame += 0.34) >= 5) {
        z.animate('Dead', 0);
        z.corpseTicks = this.rate * 2;
        this.sounds.push(539);
      }
      return;
    }
    if (z.kind==='siege' && this.cast(z)) return;
    if (z.wait > 0) {
      z.wait--;
      return;
    }
    const x = Math.floor(z.x),
      y = Math.floor(z.y);
    const dx = Math.floor(p.x) - x,
      dy = Math.floor(p.y) - y;
    if (devil && this.devilAttack(z, speed, p)) return;
    if (z.action === 'Zombie_Attack') {
      if ((z.frame += Math.min(0.3 * speed * 25 * 1.5, 1)) >= 4) {
        const [u, v] = directions[z.dir];
        if (dx === u && dy === v) {
          this.hurt(p, z.x, z.y, this.superMode ? this.pressure.contact : 50, 'melee');
          this.sounds.push(540);
        } else {
          this.damageWall(this.key(x + u, y + v), 50);
        }
        z.animate('Zombie_Stand', 0);
        z.wait = 10;
      }
      return;
    }
    if (
      !devil &&
      Math.abs(dx) <= 1 &&
      Math.abs(dy) <= 1 &&
      !this.wall(x + dx, y) &&
      !this.wall(x, y + dy)
    ) {
      z.target = undefined;
      z.dir = direction(dx, dy);
      if (z.kind === 'runner') z.attackDelay = 45;
      z.animate('Zombie_Attack', 0);
      this.enemyVoice(546);
      return;
    }
    const boosted = this.rallied.has(z);
    if (boosted) speed *= 1.6;
    else if (z.action === 'Rally') z.animate('Zombie_Stand', 0);
    if (z.kind === 'runner') {
      speed = this.runnerSpeed(z, Math.hypot(dx, dy), speed);
      if (!speed) return;
    } else if (z.kind === 'shell') {
      speed *= z.armored ? .8 : 1.9;
    }
    const cell = this.key(x, y);
    const breach = this.distance[cell] === Infinity ? this.breach : undefined;
    if (!z.target && breach) {
      for (const [u, v] of directions) {
        if (Math.abs(u) + Math.abs(v) !== 1) continue;
        const id = this.key(x + u, y + v);
        const wall = this.walls.get(id);
        if (!wall || wall.x !== x + u + 0.5 || wall.y !== y + v + 0.5 ||
            breach[id] >= breach[cell]) continue;
        if (!wall.hp) return;
        z.dir = direction(u, v);
        if (devil) {
          this.damageWall(id, 50);
          z.wait = 10;
        } else {
          z.animate('Zombie_Attack', 0);
          this.enemyVoice(546);
        }
        return;
      }
    }
    if (!z.target) {
      let best = Infinity;
      for (const [u, v] of directions) {
        const a = x + u,
          b = y + v;
        if (
          (devil && this.distance[this.key(a, b)] === 0) ||
          this.wall(a, b) ||
          this.wall(a, y) ||
          this.wall(x, b)
        )
          continue;
        const cost =
          (breach ?? this.distance)[this.key(a, b)] + Math.hypot(dx - u, dy - v) * 0.01;
        if (cost >= best || this.reserved[this.key(a,b)]) continue;
        best = cost;
        z.target = [a + 0.5, b + 0.5];
      }
    }
    if (!z.target) return;
    const u = z.target[0] - z.x,
      v = z.target[1] - z.y,
      d = Math.hypot(u, v);
    z.dir = direction(u, v);
    const rushing = z.kind === 'runner' && z.attackDelay > 57;
    const walk = devil ? 'Walk' : rushing ? 'Rush' : boosted ? 'Rally' : 'Zombie_Walk';
    z.animate(walk, rushing ? .68 : boosted ? .54 : .34);
    if (d <= speed) {
      [z.x, z.y] = z.target;
      z.target = undefined;
    } else {
      z.x += (speed * u) / d;
      z.y += (speed * v) / d;
    }
  }
  private control(state: PlayerState, input: Input) {
    const p = state.actor;
    const { x, y, fire } = input;
    if (input.cancel || p.impact || p.wait > 0) state.charging = 0;
    if (state.shot && state.shot.until <= this.ticks) state.shot = undefined;
    if (state.shield > 0) state.shield--;
    if (!this.advanceImpact(p)) {
      if (p.wait > 0) p.wait--;
      else {
        p.hp = Math.min(state.maxHealth, p.hp + 200 / (this.rate * 30));
        if (x || y) p.dir = direction(x, y);
        const oldX = p.x,
          oldY = p.y;
        // Classic AS2 ScaleN multiplies both axes independently.
        const step = input.equalSpeed
          ? state.stride / Math.max(1, Math.hypot(x, y))
          : state.stride;
        const other = this.team.find((s) => s !== state && s.actor.hp > 0)?.actor;
        let dx = x * step, dy = y * step;
        if (other && !this.target && !this.independent) {
          const gapX = Math.abs(p.x - other.x), gapY = Math.abs(p.y - other.y);
          if (Math.abs(p.x + dx - other.x) > Math.max(19, gapX)) dx = 0;
          if (Math.abs(p.y + dy - other.y) > Math.max(13, gapY)) dy = 0;
        }
        this.move(dx, dy, p);
        const action = oldX === p.x && oldY === p.y ? 'Stand' : 'Walk';
        const previousWeapon = state.weapon;
        if (state.cooldown) state.cooldown--;
        if (!this.available(state.weapon, state)) state.weapon = 1;
        if (input.weapon && this.available(input.weapon, state)) state.weapon = input.weapon;
        // State_PlayerControl starts a new clip at zero. Only repeated
        // updates advance the XSI sequence, including turns within a walk.
        const frames = this.room.origins?.[state.weapon + '/' + action]?.[p.dir];
        const period = frames?.length || (action === 'Stand' ? 1 : 8);
        p.frame =
          this.ticks === 1 || action !== p.action || previousWeapon !== state.weapon
            ? 0
            : (p.frame + 0.32) % period;
        p.action = action;
        const slot = state.weapon;
        if (previousWeapon !== slot) {
          state.charging = state.cooldown = 0;
          state.remote = slot === 9 && state.stock[9] === 0;
        }
        if (slot === 5) {
          if (input.cancel) return;
          if (input.held && (fire || state.charging)) state.charging++;
          else if (!input.held && (fire || state.charging)) {
            if (!state.cooldown) this.fire(state,false);
            state.charging = 0;
          }
        } else {
          if ((fire || (input.held && automatic(slot,this.best,this.fieldMode))) && !state.cooldown)
            this.fire(state, input.spread !== false);
        }
      }
    }
  }
  // Keep the seat index stable for existing world objects and reconnecting peers.
  retireGuest(index: number) {
    const state = this.team[index];
    if (!this.independent || index <= 0 || !state || state.departed) return;
    state.departed = true;
    if (this.superMode && this.ticks===0) this.beginWave(1);
    state.actor.hp = 0;
    state.actor.animate('Dead', 0);
    state.respawn = state.charging = 0;
    state.shot = undefined;
    this.placement.delete(state.actor);
    this.devices = this.devices.filter(d => d.owner !== index || d.slot !== 9 || d.timer >= 0);
  }
  private fallen(state: PlayerState) {
    if (state.departed) return;
    const p = state.actor;
    state.shot = undefined;
    this.placement.delete(p);
    state.charging = 0;
    if (p.action !== 'Dead') {
      this.splat(p);
      p.animate('Dying', 0.34);
      if (p.frame >= 5) {
        p.animate('Dead', 0);
        state.respawn = Math.ceil(this.rate * 4) + 26;
      }
      return;
    }
    if (!this.partner || this.result || --state.respawn > 0) return;
    const other = this.team.find((s) => s !== state && (this.target || s.actor.hp > 0))!.actor;
    const spawn = this.partnerSpawn(other);
    if (!spawn) return;
    [p.x, p.y] = spawn;
    p.hp = state.maxHealth;
    p.wait = 0;
    p.animate('Stand', 0);
    state.shield = this.target ? 25 : 125;
    state.weapon = 1;
    for (const slot of slots) state.stock[slot] = capacity(slot, this.best);
    state.charging = 0;
    state.remote = false;
    state.cooldown = 0;
  }
  step(input: Input, ...others: (Input | undefined)[]) {
    this.awards.length = 0;
    this.sounds.length = 0;
    this.splats.length = 0;
    if (this.draft) {
      this.rubble.length=0;
      return this.advanceDraft(this.draft);
    }
    this.advanceWalls();
    if (this.blasts.length)
      this.blasts = this.blasts.filter((blast) => (blast.frame += 2.5) < 18);
    if (this.result) {
      for (const state of this.team) if (state.actor.hp <= 0) this.fallen(state);
      for (const z of this.enemies) if (z.hp <= 0) this.pursue(z);
      return;
    }
    this.ticks++;
    if (!this.target && this.multiplier > 1 && this.decay-- < 0)
      this.setMultiplier(this.multiplier - 1);
    for (const [i,state] of this.team.entries()) {
      if (state.actor.hp <= 0) this.fallen(state);
      else this.control(state, i === 0 ? input : others[i-1] ?? { x: 0, y: 0, fire: false });
    }
    if (this.multikill && this.multikillTimer-- < 0) this.multikill = 0;
    this.advanceDevices();
    this.advanceFlights();
    this.updatePickups();
    if (this.target) return;
    this.updateWave();
    if (this.draft) return;
    this.advanceFireballs();
    this.routes();
    if ('mutants' in this.difficulty) this.rally();
    // Rebuild after spawning and damage. Later actors must see positions and
    // target changes already made by earlier actors in this very step.
    this.reserved.fill(0);
    for (const z of this.enemies) this.reserve(z,1);
    for (const z of this.enemies) {
      this.reserve(z,-1);
      this.pursue(z);
      this.reserve(z,1);
    }
  }
}
