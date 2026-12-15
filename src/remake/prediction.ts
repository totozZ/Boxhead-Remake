import type { Actor, Game, Input } from './core';

type Step = Pick<Input,'x'|'y'> & { seq: number; time: number };

// Only preview local movement. Keep world simulation, damage and inventory on the server.
export class MovementPreview {
  private steps: Step[] = [];
  clear() { this.steps.length = 0; }
  record(seq: number | undefined, {x,y}: Input, time: number) {
    if (!seq || (!x && !y && !this.steps.length)) return;
    this.steps.push({seq,x,y,time});
    if (this.steps.length > 16) this.steps.shift();
  }
  acknowledge(seq: number) {
    while (this.steps.length && this.steps[0].seq <= seq) this.steps.shift();
  }
  draw(game: Game, index: number, time: number, draw: () => void) {
    const state = game.team[index];
    if (!state || !this.steps.length) return draw();
    if (time - this.steps[0].time > 700 || !state.actor.hp || state.actor.impact || state.actor.wait) this.clear();
    game.team[index] = game.previewMovement(state, this.steps);
    try { draw(); } finally { game.team[index] = state; }
  }
}

// Each track owns a display position. The server and the preview keep their exact coordinates.
export class SceneMotion {
  private last = 0;
  private players: Actor[] = [];
  private enemies: Actor[] = [];

  clear() {
    this.last = 0;
    this.players = [];
    this.enemies = [];
  }

  sample(game: Game, viewer: number, now: number): Game {
    const dt = now - this.last;
    this.last = now;
    function move(target: Actor, old?: Actor, local = false) {
      if (!old || old.kind !== target.kind || !old.hp || !target.hp || target.impact ||
          dt <= 0 || dt >= 120) return target;
      const dx = target.x - old.x, dy = target.y - old.y;
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      if (!distance || distance > (local ? 1 : .6)) return target;
      // One normal step per 40 ms per axis. Absorb small ack bursts without overshooting.
      const fraction = local ? Math.max(.004 * dt / distance, dt / 80) : dt / 40;
      if (fraction >= 1 || distance < .005) return target;
      return Object.assign(Object.create(Object.getPrototypeOf(target)), target, {x:old.x + dx*fraction, y:old.y + dy*fraction}) as Actor;
    }
    this.players = game.team.map(({actor}, i) => move(actor, this.players[i], i === viewer));
    // Enemy rows have no stable IDs. Never blend across roster changes.
    const sameCount = game.enemies.length === this.enemies.length;
    this.enemies = game.enemies.map((actor,i) => move(actor, sameCount ? this.enemies[i] : undefined));
    const team = game.team.map((state,i) => Object.assign(Object.create(Object.getPrototypeOf(state)), state, {actor:this.players[i]}));
    return Object.assign(Object.create(game), {team, enemies:this.enemies});
  }
}

// Retain only the latest four seconds at normal cadence, including through pause.
export class MotionStats {
  private last?: number;
  private target?: {x:number; y:number};
  private samples: {gap:number; correction:number}[] = [];

  reset() {
    this.samples = [];
    this.last = this.target = undefined;
  }

  predicted(actor: Actor) { this.target = actor; }

  received(actor: Actor, now: number) {
    if (this.last !== undefined && this.target) {
      const correction = 32 * Math.hypot(actor.x - this.target.x, actor.y - this.target.y);
      this.samples.push({gap:now - this.last, correction});
      if (this.samples.length > 100) this.samples.shift();
    }
    this.last = now;
    this.target = actor;
  }

  get label() {
    if (!this.samples.length) return '';
    const p95 = (key:'gap'|'correction') => this.samples.map(s => s[key]).sort((a,b)=>a-b)
      [Math.ceil(this.samples.length*.95)-1].toFixed(1);
    return '快照间隔 P95 ' + p95('gap') + 'ms · 预测校正 P95 ' + p95('correction') + 'px';
  }
}
