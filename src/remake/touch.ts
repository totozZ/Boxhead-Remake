import type { Input } from './core';

// Platform adapters pass a touch identifier and offsets in joystick radii.
export class TouchInput {
  private stick?: number;
  private trigger?: number;
  private x = 0;
  private y = 0;
  private pressed = false;
  private cycle = false;
  private cancelled = false;

  begin(id: number, action: 'stick' | 'shoot' | 'cycle') {
    if (action === 'stick' && this.stick === undefined) this.stick = id;
    if (action === 'shoot' && this.trigger === undefined) {
      this.cancelled = false;
      this.trigger = id;
      this.pressed = true;
    }
    if (action === 'cycle') this.cycle = true;
  }
  move(id: number, dx: number, dy: number) {
    if (id !== this.stick) return;
    const length = Math.hypot(dx, dy);
    const angle = Math.round(Math.atan2(dy, dx) * 4 / Math.PI) * Math.PI / 4;
    this.x = length < 0.22 ? 0 : Math.round(Math.cos(angle)) || 0;
    this.y = length < 0.22 ? 0 : Math.round(Math.sin(angle)) || 0;
    return { x: dx / Math.max(1, length), y: dy / Math.max(1, length) };
  }
  end(id: number, cancelled = false) {
    if (id === this.stick) {
      this.stick = undefined;
      this.x = this.y = 0;
    }
    if (id === this.trigger) {
      this.trigger = undefined;
      if (cancelled) { this.pressed = false; this.cancelled = true; }
    }
  }
  clear() {
    if (this.trigger !== undefined) this.cancelled = true;
    this.stick = this.trigger = undefined;
    this.x = this.y = 0;
    this.pressed = this.cycle = false;
  }
  get moving() { return !!(this.x || this.y); }
  sample(): Input & { cycle: boolean } {
    const input = { x: this.x, y: this.y, held: this.trigger !== undefined,
      fire: this.pressed, cycle: this.cycle };
    this.pressed = this.cycle = false;
    if (!this.cancelled) return input;
    this.cancelled = false;
    return { ...input, cancel: true };
  }
}
