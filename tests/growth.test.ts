import { expect, it } from 'vitest';
import {Actor,Game, type Room} from '../src/remake/core';
import {attributes,fresh,growthLevel,offer,value} from '../src/remake/growth';
import {applySnapshot,snapshot} from '../src/remake/snapshot';
import {inviteCode} from '../src/remake/invite';

const map:Room={size:[40,40],start:[20.5,20.5],partners:[[25.5,20.5]],solids:[],spawn:[[2,2],[37,37],[2,37]]};
const idle={x:0,y:0,fire:false};
const make=()=>new Game(map,12,0,{difficulty:6,onlinePlayers:4});
function clear(g:Game) {
  g.remaining=0;
  g.step(idle);
  return g.draft!;
}
it('starts weaker for every seat, keeps duel isolated and transfers the draft',()=>{
  expect(inviteCode('016123456')).toBe('016123456');
  const g=make();
  for(const s of g.team) {
    expect(s.actor.hp).toBe(170);
    expect(s.stride).toBeCloseTo(.144);
    expect(s.growth).toEqual(fresh());
  }
  expect(new Game(map,12,0,{difficulty:6,duel:5}).team[0].growth).toBeUndefined();
  const d=clear(g);
  for(const cards of d.offers) expect(new Set(cards).size).toBe(3);
  expect(new Set(d.offers.map(cards=>cards.join())).size).toBeGreaterThan(1);
  const client=make();
  applySnapshot(client,JSON.parse(JSON.stringify(snapshot(g))));
  expect(client.draft).toEqual(d);
  expect(client.team[0].maxHealth).toBe(170);
});

it('freezes combat for exactly 250 steps and never grants twice',()=>{
  const g=make();
  const d=clear(g);
  const ticks=g.ticks;
  expect(g.choose(0,0,0)).toBe(false);
  for(const card of [-1,1.1,3]) expect(g.choose(0,1,card)).toBe(false);
  expect(g.choose(0,1,1)).toBe(true);
  expect(g.choose(0,1,2)).toBe(false);
  g.team[0].cooldown=5;
  for(let i=0;i<249;i++) g.step({x:1,y:0,fire:true});
  expect(g.ticks).toBe(ticks);
  expect(g.team[0].cooldown).toBe(5);
  expect(g.player.x).toBe(20.5);
  expect(d.left).toBe(1);
  g.step(idle);
  expect(g.wave).toBe(2);
  expect(g.draft).toBeNull();
  expect(g.team[0].lastAuto).toBeUndefined();
  expect(g.team[1].lastAuto).toBeTruthy();
  for (const s of g.team) expect(Object.values(s.growth!).reduce((a,b)=>a+b)).toBe(1);
});

it('counts downed players, preserves health gains on respawn and excludes departures next wave',()=>{
  const g=make();
  g.partner.actor.hp=0;
  g.partner.actor.action='Dead';
  g.partner.respawn=2;
  const d=clear(g);
  d.offers[1][0]='health';
  g.retireGuest(3);
  expect(g.choose(3,1,0)).toBe(false);
  for(let i=0;i<3;i++) expect(g.choose(i,1,0)).toBe(true);
  expect(g.partner.actor.hp).toBe(0);
  g.step(idle);
  expect(g.waveTotal).toBe(23);
  g.step(idle);
  expect(g.partner.actor.hp).toBe(190);
  expect(g.partner.shield).toBeGreaterThan(0);
  expect(make().partner.maxHealth).toBe(170);
});

it('caps each stat, drops maxed cards and gives only the health difference',()=>{
  const g=make();
  g.player.hp=55;
  const d=clear(g);
  const before=g.player.hp;
  d.offers[0][0]='health';
  g.choose(0,1,0);
  expect(g.player.hp).toBeCloseTo(before+20);
  const growth=fresh();
  for(const key of attributes){
    growth[key]=8;
    expect(offer(growth,()=>.3)).not.toContain(key);
    expect(value(growth,key,1)).toBe(value(growth,key));
  }
  expect(offer(growth,()=>0)).toEqual([]);
});

it('applies damage and effective reach, carries fractional cooldown and predicts movement',()=>{
  const g=new Game(map,12,0,{difficulty:6});
  const s=g.team[0], z=new Actor(28,20.5);
  g.enemies.push(z);
  g.step({...idle,fire:true,spread:false});
  expect(z.hp).toBe(100);
  s.cooldown=0;
  s.growth!.range++;
  s.growth!.damage++;
  g.step({...idle,fire:true,spread:false});
  expect(z.hp).toBeCloseTo(100-26*.86);
  const total=()=>Array.from({length:100},()=>s.reload(2)).reduce((a,b)=>a+b);
  expect(total()).toBeCloseTo(222,0);
  s.growth!.rate++;
  expect(total()).toBeCloseTo(213,0);
  const right={...idle,x:1};
  const preview=g.previewMovement(s,[right]);
  g.step(right);
  expect(g.player.x).toBeCloseTo(preview.actor.x);
});

it('offers on odd clears only and keeps the displayed level between rewards',()=>{
  const g=new Game(map,12,0,{difficulty:6});
  for(let wave=1;wave<=10;wave++){
    expect(g.wave).toBe(wave);
    expect(growthLevel(g.wave)).toBe(1+Math.floor(wave/2));
    clear(g);
    if(wave%2){
      expect(growthLevel(g.wave,true)).toBe(2+Math.floor(wave/2));
      expect(g.choose(0,wave,0)).toBe(true);
      g.step(idle);
    } else expect(g.choose(0,wave,0)).toBe(false);
    expect(g.draft).toBeNull();
    expect(g.wave).toBe(wave+1);
    expect(Object.values(g.team[0].growth!).reduce((a,b)=>a+b)).toBe(Math.ceil(wave/2));
  }
  const g8={...fresh(),damage:8,rate:8};
  expect(value(g8,'damage')*value(g8,'rate')).toBe(12656);
});
