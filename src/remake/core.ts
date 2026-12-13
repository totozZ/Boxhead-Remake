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
export type Slot = 1 | 2 | 3;
export type Input = {
  x: number;
  y: number;
  fire: boolean;
  held?: boolean;
  equalSpeed?: boolean;
  spread?: boolean;
  weapon?: Slot;
};
export const fps = 25;
export const difficulties = [
  { label: '新手', wave: 1, multiplier: 1 },
  { label: '进阶', wave: 10, multiplier: 10 },
  { label: '专家', wave: 20, multiplier: 30 },
  { label: '噩梦', wave: 35, multiplier: 50 },
] as const;
export type GameOptions = {
  coop?: boolean;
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
    readonly kind: 'player' | 'zombie' | 'devil' = 'zombie',
  ) {
    if (kind === 'zombie') this.action = 'Zombie_Stand';
    this.hp = kind === 'devil' ? 1000 : kind === 'player' ? 200 : 100;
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

export class PlayerState {
  weapon: Slot = 1;
  ammo = 100;
  shells = 20;
  shield = 0;
  deaths = 0;
  respawn = 0;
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
  get ammoLimit() {
    return this.best >= 39 ? 400 : this.best >= 17 ? 200 : 100;
  }
  get shellLimit() {
    return this.best >= 41 ? 80 : this.best >= 21 ? 40 : 20;
  }
  available(slot: Slot, state = this.team[0]) {
    return slot === 1 || (slot === 2 ? this.best >= 5 && state.ammo > 0
      : this.best >= 10 && state.shells > 0);
  }
  cycle(step: 1 | -1, state = this.team[0]): Slot {
    let slot = state.weapon;
    do {
      slot = ((slot + step + 2) % 3 + 1) as Slot;
    } while (!this.available(slot, state));
    return slot;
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
  private blocked = new Set<number>();
  private breach?: Float64Array;
  private readonly distance: Float64Array;
  private readonly neighbors: Int32Array;
  private readonly queue: Int32Array;
  private goal = -1;
  private secondGoal = -1;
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

    if (!this.target) this.beginWave(this.difficulty.wave);
    this.effectSeed = seed ^ 0x6a09e667;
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
    if (options.coop || this.target) {
      const spawn = this.partnerSpawn(this.player);
      if (!spawn) throw Error('Missing valid second spawn');
      this.team.push(new PlayerState(new Actor(...spawn, 'player')));
    }
    this.setMultiplier(this.target ? 200 : this.difficulty.multiplier);
    // Actor reservations are
    // checked separately in pursue(), so they never invalidate these edges.
    const [width, height] = room.size;
    const cells = width * height;
    this.distance = new Float64Array(cells);
    this.queue = new Int32Array(cells);
    this.neighbors = new Int32Array(cells * directions.length).fill(-1);
    this.rebuildEdges();
  }
  private rebuildEdges() {
    this.goal = -1;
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
    for (const pos of [...(this.room.partners ?? []), ...(this.room.starts ?? [this.room.start])]) {
      const [x, y] = pos;
      const dx = Math.abs(x - other.x), dy = Math.abs(y - other.y);
      const d = dx * dx + dy * dy;
      // Prefer in-view starts, with a remote fallback for separated duel players.
      const remote = dx > 19 || dy > 13;
      const rank = remote ? -1 / d : d;
      if (this.target ? d < 1 || rank <= best : remote || d < 4 || d >= best) continue;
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
  private beginWave(wave: number) {
    this.wave = wave;
    // CUpgrades builds its spawn tables before State_InitWorld changes FPS.
    this.rules = waveRules(wave);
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
    if (!this.remaining && !this.devilRemaining && !this.enemies.length) {
      this.beginWave(this.wave + 1);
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
  private mapFree(x: number, y: number, r: number) {
    return (
      x >= 1 + r &&
      y >= 1 + r &&
      x <= this.room.size[0] - 1 - r &&
      y <= this.room.size[1] - 1 - r &&
      !this.wall(x - r, y - r) &&
      !this.wall(x + r, y - r) &&
      !this.wall(x - r, y + r) &&
      !this.wall(x + r, y + r)
    );
  }
  private move(dx: number, dy: number, p = this.player, impact = false) {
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
        if (z === p || z.hp <= 0) continue;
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
      if (!this.mapFree(x, y, r)) {
        if (this.mapFree(x, p.y, r)) y = p.y;
        else if (this.mapFree(p.x, y, r)) x = p.x;
        else return;
        changed = true;
      }
      if (!changed) break;
    }
    p.x = x;
    p.y = y;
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
    actor.hp = Math.max(0, actor.hp - damage);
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
        actor.animate(actor.kind !== 'zombie' ? 'Stand' : 'Zombie_Stand', 0);
      }
    }
    return true;
  }
  // Shared distance field, rebuilt when the player changes cells or terrain opens.
  private routes() {
    const first = this.player.hp > 0 ? this.player : this.partner?.actor ?? this.player;
    const second = this.partner?.actor;
    const goal = this.key(first.x, first.y);
    const other = second && second.hp > 0 && second !== first ? this.key(second.x, second.y) : -1;
    if (goal === this.goal && other === this.secondGoal) return;
    this.goal = goal;
    this.secondGoal = other;
    const { distance, neighbors, queue } = this;
    distance.fill(Infinity);
    distance[goal] = 0;
    queue[0] = goal;
    let end = 1;
    if (other >= 0 && other !== goal) {
      distance[other] = 0;
      queue[end++] = other;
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
    breach[this.goal] = 0;
    if (sources === 2) breach[other] = 0;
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
      this.enemies.push(
        new Actor(x + 0.5, y + 0.5, devil ? 'devil' : 'zombie'),
      );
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
    const ammoLimit = this.ammoLimit, shellLimit = this.shellLimit;
    this.best = Math.max(this.best, this.multiplier);
    for (const state of this.team) {
      if (this.ammoLimit > ammoLimit) state.ammo = this.ammoLimit;
      if (this.shellLimit > shellLimit) state.shells = this.shellLimit;
    }
    this.decay = comboTicks(this.multiplier, this.rate);
  }
  private recordKill(z: Actor) {
    // One quiet vocalization on death, never on a nonlethal hit.
    this.voiceSeed = (Math.imul(1664525, this.voiceSeed) + 1013904223) >>> 0;
    this.sounds.push(542 + (this.voiceSeed >>> 30));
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
    const ammoWeight = this.best >= 5 ? (1 - state.ammo / this.ammoLimit) * 0.75 + 0.25 : 0;
    const shellWeight = this.best >= 10 ? (1 - state.shells / this.shellLimit) * 0.75 + 0.25 : 0;
    const lifeWeight = (1 - state.actor.hp / 200) * (ammoWeight + shellWeight);
    this.rewardSeed = (Math.imul(1664525, this.rewardSeed) + 1013904223) >>> 0;
    const roll = (this.rewardSeed / 2 ** 32) * (ammoWeight + shellWeight + lifeWeight);
    if (roll < ammoWeight) {
      state.ammo = this.ammoLimit;
      if (state.weapon === 2) state.cooldown = 0;
      this.pickupMessage = 'UZI 弹药已补满';
    } else if (roll < ammoWeight + shellWeight) {
      state.shells = this.shellLimit;
      if (state.weapon === 3) state.cooldown = 0;
      this.pickupMessage = '霰弹枪弹药已补满';
    } else if (lifeWeight > 0) {
      state.actor.hp = 200;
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
    // Remove before propagating so overlapping chains visit each object once.
    const pending = [first];
    for (const id of pending) {
      const point = this.barrels.get(id);
      if (!point) continue;
      this.barrels.delete(id);
      const [x, y] = point;
      this.blasts.push({ x, y, frame: 0 });
      this.sounds.push(548);
      for (const actor of [...this.team.map((s) => s.actor), ...this.enemies]) {
        const d = Math.hypot(actor.x - x, actor.y - y);
        if (d <= 2) this.hurt(actor, x, y, d <= 1 ? 100 : d <= 1.5 ? 75 : 50, 'blast');
      }
      for (const [key, wall] of this.walls) {
        const d = Math.hypot(wall.x - x, wall.y - y);
        if (d <= 2) this.damageWall(key, d <= 1 ? 100 : d <= 1.5 ? 75 : 50);
      }
      for (const [next, [a, b]] of this.barrels)
        if (Math.hypot(a - x, b - y) <= 2) pending.push(next);
    }
    this.rebuildEdges();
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
    if (spread && state.weapon !== 3) {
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
    const uzi = slot === 2, shotgun = slot === 3;
    const range = shotgun ? (best >= 35 ? 10.5 : 7)
      : uzi && best >= 61 ? 100 : uzi && best >= 23 ? 12 : 8;
    const damage = shotgun ? (best >= 56 ? 102 : 51)
      : uzi ? (best >= 90 ? 140 : best >= 48 ? 70 : 35) : best >= 8 ? 52 : 26;
    state.cooldown = shotgun ? (best >= 43 ? 3 : 12) : uzi ? (best >= 13 ? 2 : 4) : 8;
    if (uzi) state.ammo--;
    if (shotgun) state.shells--;
    this.sounds.push(shotgun ? 561 : uzi ? 562 : 558);

    const angles = [0];
    if (shotgun) {
      const wide = best >= 51 ? 2 : best >= 31 ? 1 : 0;
      const step = 1.25 * (wide + 1);
      angles.push(-step, step);
      if (wide) angles.push(-2 * step, 2 * step);
    }
    // Resolve the entire volley against one snapshot, then apply its effects.
    const traces = angles.map((angle) => {
      const a = (angle * Math.PI) / 180;
      return this.trace(p, ox, oy, dx * Math.cos(a) - dy * Math.sin(a),
        dy * Math.cos(a) + dx * Math.sin(a), range);
    });
    for (const { hit, object, wall } of traces) {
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
  private trace(p: Actor, ox: number, oy: number, dx: number, dy: number, range: number) {
    const startX = p.x + ox, startY = p.y + oy;
    // A muzzle beyond a thin corner must not bypass the blocking cell.
    let object = -1;
    const remember = (id: number) => { object = id; };
    const obstruction = this.wallDistance(p.x, p.y, ox, oy, 1, remember);
    const wall = Number.isFinite(obstruction)
      ? 0
      : this.wallDistance(startX, startY, dx, dy, range, remember);
    let distance = Math.min(range, wall);
    let hit: Actor | undefined;
    // Damage filtering happens after contact, including a protected teammate.
    const targets = this.partner ? [p === this.player ? this.partner.actor : this.player, ...this.enemies] : this.enemies;
    for (const z of targets) {
      if (z === p || z.hp <= 0) continue;
      const rx = z.x - startX,
        ry = z.y - startY;
      const along = rx * dx + ry * dy,
        side = rx * dy - ry * dx;
      const chord = z.radius ** 2 - side ** 2;
      if (chord <= 0) continue;
      const half = Math.sqrt(chord);
      if (along + half < 0) continue;
      const entry = Math.max(0, along - half);
      if (entry < distance) {
        hit = z;
        distance = entry;
      }
    }
    const x = Number.isFinite(obstruction)
      ? p.x + ox * obstruction
      : startX + dx * distance;
    const y = Number.isFinite(obstruction)
      ? p.y + oy * obstruction
      : startY + dy * distance;
    return { hit, object, wall, end: [x, y] as Pair };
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
          for (const a of hits) this.hurt(a, ball.x, ball.y, 50, 'fireball');
          return false;
        }
        ball.x = x;
        ball.y = y;
      }
      ball.frame = (ball.frame + 1) % 16;
      return true;
    });
  }
  private pursue(z: Actor) {
    const other = this.partner?.actor;
    const p = other && other.hp > 0 && (this.player.hp <= 0 ||
      Math.hypot(other.x - z.x, other.y - z.y) < Math.hypot(this.player.x - z.x, this.player.y - z.y))
      ? other : this.player;
    const devil = z.kind === 'devil';
    const speed = this.rules.speed * (devil ? 2 : 1);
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
          this.hurt(p, z.x, z.y, 50, 'melee');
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
      z.animate('Zombie_Attack', 0);
      this.sounds.push(546);
      return;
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
          this.sounds.push(546);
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
        if (
          cost >= best ||
          this.enemies.some(
            (other) =>
              other !== z &&
              other.hp > 0 &&
              ((other.target?.[0] === a + 0.5 && other.target[1] === b + 0.5) ||
                this.key(other.x, other.y) === this.key(a, b)),
          )
        )
          continue;
        best = cost;
        z.target = [a + 0.5, b + 0.5];
      }
    }
    if (!z.target) return;
    const u = z.target[0] - z.x,
      v = z.target[1] - z.y,
      d = Math.hypot(u, v);
    z.dir = direction(u, v);
    z.animate(devil ? 'Walk' : 'Zombie_Walk', 0.34);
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
    if (state.shot && state.shot.until <= this.ticks) state.shot = undefined;
    if (state.shield > 0) state.shield--;
    if (!this.advanceImpact(p)) {
      if (p.wait > 0) p.wait--;
      else {
        p.hp = Math.min(200, p.hp + 200 / (this.rate * 30));
        if (x || y) p.dir = direction(x, y);
        const oldX = p.x,
          oldY = p.y;
        // Classic AS2 ScaleN multiplies both axes independently.
        const step = input.equalSpeed
          ? 0.16 / Math.max(1, Math.hypot(x, y))
          : 0.16;
        const other = this.team.find((s) => s !== state && s.actor.hp > 0)?.actor;
        let dx = x * step, dy = y * step;
        if (other && !this.target) {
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
        const automatic = state.weapon === 3 ? this.best >= 18 : this.best >= 3;
        if ((fire || (input.held && automatic)) && !state.cooldown)
          this.fire(state, input.spread !== false);
      }
    }
  }
  private fallen(state: PlayerState) {
    const p = state.actor;
    state.shot = undefined;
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
    const other = this.team.find((s) => s !== state)!.actor;
    const spawn = this.partnerSpawn(other);
    if (!spawn) return;
    [p.x, p.y] = spawn;
    p.hp = 200;
    p.wait = 0;
    p.animate('Stand', 0);
    state.shield = this.target ? 25 : 125;
    state.weapon = 1;
    state.ammo = this.ammoLimit;
    state.shells = this.shellLimit;
    state.cooldown = 0;
  }
  step(input: Input, second: Input = { x: 0, y: 0, fire: false }) {
    this.awards.length = 0;
    this.sounds.length = 0;
    this.splats.length = 0;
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
    for (const state of this.team) {
      if (state.actor.hp <= 0) this.fallen(state);
      else this.control(state, state === this.partner ? second : input);
    }
    if (this.multikill && this.multikillTimer-- < 0) this.multikill = 0;
    this.updatePickups();
    if (this.target) return;
    this.updateWave();
    this.advanceFireballs();
    this.routes();
    for (const z of this.enemies) this.pursue(z);
  }
}
