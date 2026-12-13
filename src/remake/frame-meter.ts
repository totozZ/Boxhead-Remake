// Count completed scene draws, not animation callbacks or network packets.
export class FrameMeter {
  private since = 0;
  private previous = 0;
  private ticks = 0;
  private updates = 0;
  private updateMs = 0;
  private drawMs = 0;
  private intervals: number[] = [];
  label = '';

  constructor(private clock = () => globalThis.performance?.now?.() ?? Date.now()) {}

  reset(ticks: number) {
    this.begin(this.clock(), ticks);
    this.label = '';
  }

  private begin(now: number, ticks: number) {
    this.since = this.previous = now;
    this.ticks = ticks;
    this.updates = this.updateMs = this.drawMs = 0;
    this.intervals.length = 0;
  }

  update(run: () => void) {
    const start = this.clock();
    run();
    this.updateMs += Math.max(0, this.clock() - start);
    this.updates++;
  }

  draw(ticks: number, render: () => void) {
    const start = this.clock();
    render();
    const now = this.clock();
    if (now < this.previous || ticks < this.ticks) {
      this.reset(ticks);
      return;
    }
    this.drawMs += Math.max(0, now - start);
    this.intervals.push(now - this.previous);
    this.previous = now;
    const duration = now - this.since;
    if (duration < 1000) return;
    const frames = this.intervals.length;
    this.intervals.sort((a,b) => a-b);
    const p95 = this.intervals[Math.ceil(frames * .95) - 1];
    const rate = (count: number) => Math.round(count * 1000 / duration);
    const update = this.updates ? ' · 更新 ' + (this.updateMs / this.updates).toFixed(1) + 'ms' : '';
    this.label = rate(frames) + ' FPS · 逻辑 ' + rate(ticks - this.ticks) + 'Hz · P95 ' +
      Math.round(p95) + 'ms' + update + ' · 绘制 ' + (this.drawMs / frames).toFixed(1) + 'ms';
    this.begin(now, ticks);
  }
}
