import { Actor, Game } from '../src/remake/core.ts';

export function crowd(map,count,frames) {
  // Synthetic crowd, not a gameplay wave. Use real terrain and leave the
  // player's lane clear at the start. No production settings are changed.
  const starts = [];
  for (let y=2; y<map.size[1]-2; y+=2) {
    for (let x=2; x<map.size[0]-2; x+=2) {
      const distance = Math.hypot(x+.5-map.start[0],y+.5-map.start[1]);
      if (distance < 9 || map.solids.some(([l,t,r,b]) => x>=l && x<r && y>=t && y<b)) continue;
      starts.push({x:x+.5,y:y+.5,distance});
    }
  }
  starts.sort((a,b) => a.distance-b.distance);
  const game = new Game(map,12,0,{difficulty:3,devils:false});
  game.remaining = 0;
  game.team[0].shield = frames+1;
  for (const {x,y} of starts.slice(0,count)) game.enemies.push(new Actor(x,y));
  return game;
}
export const command = tick => ({x:tick%100 < 50 ? 1 : -1, y:0,fire:false});
