export function command(g,s) {
  const p=s.actor;
  const dist=z=>Math.hypot(z.x-p.x,z.y-p.y);
  const z=g.enemies.filter(z=>z.hp>0 && z.action!=='Air').sort((a,b)=>dist(a)-dist(b))[0];
  const input={x:0,y:0,fire:true,held:true,spread:false,weapon:g.available(2,s)?2:1};
  if (!p.hp || !z) return {...input,fire:false,held:false};
  const step=(x,y)=>{
    const angle=Math.round(Math.atan2(y,x)*4/Math.PI)*Math.PI/4;
    input.x=Math.round(Math.cos(angle)); input.y=Math.round(Math.sin(angle));
  };
  if (!s.cooldown || s.cooldown===1) step(z.x-p.x,z.y-p.y);
  else if (g.siege && g.siege.age<g.siege.duration && g.siege.points.some(([x,y])=>Math.hypot(p.x-x,p.y-y)<g.siege.radius))
    step(p.x<11?-1:1,0);
  else if (dist(z)<2.3) step(p.x-z.x,p.y-z.y);
  return input;
}
