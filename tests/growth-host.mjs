// Test build only. Replay the fixed seed and bot commands until the first clear.
import {Game} from '../src/remake/core.ts';
import {command} from './growth-bot.mjs';
import '../server/main.ts';
const step=Game.prototype.step;
Game.prototype.step=function(...inputs) {
  if (this.superMode && !this.draft && this.wave===1 && this.team.length===4) {
    if (!this.ticks) {
      this.seed=12;
      this.threatSeed=12 ^ 0x786fa;
      this.rewardSeed=12;
    }
    inputs=this.team.map(s=>command(this,s));
  }
  // Respawns can sustain an idle group indefinitely. Force a wipe only
  // after the test has observed combat resuming in wave two.
  if (this.superMode && this.wave===2 && this.enemies.filter(z=>z.hp>0).length>=4)
    for (const s of this.team) s.actor.hp=0;
  step.apply(this,inputs);
};
