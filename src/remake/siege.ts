import type { Actor, Pair } from './core.ts';

export const siegeRules = {
  radius: 4.8, rockRadius: 1.35, rainTicks: 34, flight: 19, recovery: 29,
  rainDamage: 45, leapDamage: 75, firstCast: 38,
};
export type Siege = {
  kind: 'rain' | 'leap'; points: Pair[]; radius: number; duration: number; age: number;
};
type Free = (x:number,y:number) => boolean;
export const inside = (p: Actor, [x,y]: Pair, r:number) => Math.hypot(p.x-x,p.y-y) < r-1e-8;

// Look for an unobstructed exit at baseline speed. Do not require a player
// to round a blind corner or rely on faster diagonal controls.
function exit(p:Actor, point:Pair, radius:number, free:Free) {
  for (let i=0;i<8;i++) {
    const dx = Math.cos(i*Math.PI/4), dy = Math.sin(i*Math.PI/4);
    for (let d=.1; d<=radius+.11; d+=.1) {
      const x=p.x+d*dx, y=p.y+d*dy;
      if (!free(x,y)) break;
      if (Math.hypot(x-point[0],y-point[1]) >= radius-1e-8) return true;
    }
  }
  return false;
}

export function leapPoint(players:Actor[], free:Free) {
  const r = siegeRules.radius;
  let best: Pair | undefined, count = 0, cost = Infinity;
  function consider(point:Pair) {
    if (!free(...point)) return;
    const covered = players.filter(p=>inside(p,point,r));
    const sum = covered.reduce((n,p)=>n+(p.x-point[0])**2+(p.y-point[1])**2,0);
    if (covered.length<count || (covered.length===count && sum>=cost)) return;
    if (!covered.every(p=>exit(p,point,r,free))) return;
    best = point;
    count = covered.length;
    cost = sum;
  }
  for (const p of players) consider([p.x,p.y]);
  if (players.length===1 && best) return best;
  // Include group centroids as well as legal cell centres around each target.
  for (let mask=1;mask<1<<players.length;mask++) {
    const group = players.filter((_,i)=>mask & (1<<i));
    consider([group.reduce((s,p)=>s+p.x,0)/group.length,group.reduce((s,p)=>s+p.y,0)/group.length]);
  }
  for (const p of players) for (let x=-5;x<=5;x++) for (let y=-5;y<=5;y++)
    consider([Math.floor(p.x)+x+.5,Math.floor(p.y)+y+.5]);
  return best;
}

export function rainPoints(players:Actor[], [w,h]:Pair, free:Free, random:()=>number, wave:number) {
  const points:Pair[] = [], r=siegeRules.rockRadius;
  function add(point:Pair) {
    if (!free(...point) || points.some(([x,y])=>Math.hypot(x-point[0],y-point[1])<2*r+1)) return;
    if (players.some(p=>inside(p,point,r) && !exit(p,point,r,free))) return;
    points.push(point);
  }
  // Mix nearby rolls with map-wide rolls so large maps still see the cast.
  for (const p of players) for (let i=0;i<12;i++) {
    const angle=random()*2*Math.PI, d=i===0 ? random()*1.1 : 3+random()*4;
    add([p.x+Math.cos(angle)*d,p.y+Math.sin(angle)*d]);
  }
  const budget=points.length+Math.min(16,6+Math.floor(wave/3));
  for (let i=0;i<100 && points.length<budget;i++)
    add([Math.floor(random()*w)+.5,Math.floor(random()*h)+.5]);
  return points;
}
