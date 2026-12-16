import {command} from './growth-bot.mjs';
// Fixed scenarios, one wave per run. Bots see full world state and aim in eight directions.
import {growthLevel, rewardWave} from '../src/remake/growth.ts';
import {Game} from '../src/remake/core.ts';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const room=n=>JSON.parse(readFileSync('.local/web/remake-assets/room'+(n===12?'':'-'+n)+'.json'));
const map={...room(1),origins:room(12).origins,devilHands:room(12).devilHands};
const builds=[['damage','rate'],['move','range'],['health','damage'],['damage','rate','move','health','range']];
for (const wave of [1,5,10,20]) for (const count of [1,2,3,4]) {
  const results=[];
  for (const build of builds) {
    const g=new Game(map,12,0,{difficulty:6,onlinePlayers:count===1?undefined:count});
    g.beginWave(wave);
    g.setMultiplier(wave===1?1:wave*2);
    for(const s of g.team) {
      for(let i=0;i<growthLevel(wave)-1;i++) {
        const key=[...build.slice(i%build.length),...build,...Object.keys(s.growth)].find(k=>s.growth[k]<8);
        s.growth[key]++;
      }
      s.actor.hp=s.maxHealth;
    }
    let lost=0,downs=0;
    for(let i=0;i<4000 && g.wave===wave && !g.draft && !g.result;i++){
      const hp=g.team.map(s=>s.actor.hp);
      g.step(...g.team.map(s=>command(g,s)));
      g.team.forEach((s,j)=>{
        lost+=Math.max(0,hp[j]-s.actor.hp);
        if (hp[j] && !s.actor.hp) downs++;
      });
    }
    const cleared=rewardWave(wave)?!!g.draft:g.wave===wave+1;
    assert(cleared || g.result || g.ticks===4000);
    results.push([cleared?'clear':g.kills+'/'+g.waveTotal,Math.round(g.ticks/25),Math.round(lost/count),downs].join(':'));
  }
  console.log(wave,count,results.join(' '));
}

// Continuous games use only the actual random offers, with no seeded unlocks.
for (const count of [1,2,3,4]) {
  const levels=[], picks={};
  for (const seed of [12,41,77]) for (const build of builds) {
    const g=new Game(map,seed,seed^125,{difficulty:6,onlinePlayers:count===1?undefined:count});
    for (let i=0;i<8000 && !g.result;i++) {
      if (g.draft) {
        for (const [j,cards] of g.draft.offers.entries()) {
          const key=[...build].sort((a,b)=>g.team[j].growth[a]-g.team[j].growth[b])
            .find(k=>cards.includes(k))??cards[0];
          assert(g.choose(j,g.wave,cards.indexOf(key)));
          picks[key]=(picks[key]??0)+1;
        }
      }
      g.step(...g.team.map(s=>command(g,s)));
    }
    levels.push(g.wave);
  }
  console.log('continuous',count,levels.join(','),JSON.stringify(picks));
}
