import type { Game, Input } from './core';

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
