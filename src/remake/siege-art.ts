import type { Actor } from './core.ts';
import { siegeRules, type Siege } from './siege.ts';

type Brush = CanvasRenderingContext2D;
function disk(c:Brush,x:number,y:number,r:number,fill:string,stroke:string,width=2) {
  c.beginPath(); c.arc(x,y,r,0,Math.PI*2);
  c.fillStyle=fill; c.fill(); c.strokeStyle=stroke; c.lineWidth=width; c.stroke();
}
function block(c:Brush,x:number,y:number,w:number,h:number,d:number,front:string,top:string,side:string) {
  c.fillStyle=front;
  c.fillRect(x,y,w,h);
  c.fillStyle=top;
  c.beginPath(); c.moveTo(x,y); c.lineTo(x+d*.55,y-d); c.lineTo(x+w+d*.55,y-d); c.lineTo(x+w,y); c.fill();
  c.fillStyle=side;
  c.beginPath(); c.moveTo(x+w,y); c.lineTo(x+w+d*.55,y-d); c.lineTo(x+w+d*.55,y+h-d); c.lineTo(x+w,y+h); c.fill();
}
const slate = ['#414455','#747c88','#22222d'] as const;
const basalt = ['#262332','#504653','#13131c'] as const;
const lava = ['#ff6029','#ffbb50','#a12418'] as const;

export function warning(c:Brush,s:Siege,foreground:boolean) {
  const leap=s.kind==='leap', r=s.radius*32, t=s.age/s.duration, after=s.age-s.duration;
  if (after>=18) return;
  for (const [x,y] of s.points) {
    c.save(); c.translate(x*32,y*32);
    if (after<0 && !foreground) {
      disk(c,0,0,r,'rgba(247,5,27,'+(.23+t*.25)+')','#b51222',3);
      disk(c,0,0,r*t,'transparent','#ffcf92',2);
      if (leap) {
        for (let i=0;i<8;i++) {
          c.rotate(Math.PI/4); c.fillStyle='#ffedb6';
          c.beginPath(); c.moveTo(-7,r-4); c.lineTo(7,r-4); c.lineTo(0,r-17); c.fill();
        }
      } else {
        const h=64+12*t;
        c.fillStyle='rgba(255,20,30,.15)'; c.fillRect(-r,-h,r*2,h);
        c.save(); c.translate(0,-h); c.scale(1,.32);
        disk(c,0,0,r,'rgba(255,20,30,.15)','rgba(244,0,15,.8)',4);
        c.restore();
        c.fillStyle='#f7333388';
        for (const side of [-r,r]) c.fillRect(side,-h,2,h);
        disk(c,0,0,6+t*12,'#36070b66','transparent');
      }
    } else if (foreground && !leap && after<0 && after>=-13) {
      const height=220*(1-(1+after/13)**2);
      for (let i=-1;i<=1;i++) {
        const w=i?10:25;
        block(c,i*21-w/2,-height-w-Math.abs(i)*14,w,w*.85,w*.45,...slate);
      }
    } else if (foreground && after>=0) {
      const u=after/18;
      c.globalAlpha=1-u;
      disk(c,0,0,r*(.5+.55*u),'#ffbe6038','#fff1c3',7*(1-u));
      for (let i=0;i<(leap?32:14);i++) {
        const a=i*2.4, d=r*(.22+u)*(.55+i%6/10), w=4+i%8;
        block(c,Math.cos(a)*d,Math.sin(a)*d-4*u*(1-u)*(22+i%5*8),w,w*.8,w/2,...slate);
      }
    }
    c.restore();
  }
}

// Layered stone armour, molten seams and a recessed visor. Feet anchor the shadow.
export function drawSiege(c:Brush,z:Actor,s:Siege|null) {
  c.save();
  const air=z.action==='Air' && s ? 1+(s.age-s.duration)/siegeRules.flight : 0;
  const [x,y]=air && s?s.points[0]:[z.x,z.y];
  c.translate((z.x+(x-z.x)*air)*32,(z.y+(y-z.y)*air)*32);
  c.save(); c.scale(1,.45); disk(c,0,0,31-air*6,'#170d164d','transparent'); c.restore();
  c.translate(0,-4*air*(1-air)*116);
  const dead=z.hp<=0, fall=dead?(z.action==='Dead'?1:z.frame/5):0;
  const walk=z.action==='Zombie_Walk'?Math.sin(z.frame*.55):0;
  const crouch=z.action==='Crouch'?Math.min(1,z.frame/14):z.action==='Recover'?1-z.frame/siegeRules.recovery:0;
  const raise=z.action==='Summon'?Math.min(1,z.frame/12):air?1:0;
  const punch=z.action==='Zombie_Attack'?Math.sin(z.frame*.785):0;
  c.scale(Math.cos(z.dir*Math.PI/4)<0?-1:1,1);
  c.rotate(fall*1.42);
  for (const i of [-1,1]) {
    block(c,i*10-9,-18+walk*i*5,16,18,6,...basalt);
    block(c,i*10-9,-8+walk*i*5,16,3,0,...lava);
  }
  c.translate(0,crouch*17+Math.abs(walk)*3);
  block(c,-20,-50,37,34,9,...basalt);
  block(c,-17,-46,31,20,5,...slate);
  for (let i=0;i<3;i++) block(c,-10+i*3,-41+i*5,20-i*6,3,1,...lava);
  for (const i of [-1,1]) {
    if (raise) {
      c.save(); c.translate(i*16,-41); c.rotate(i*.56);
      block(c,-7,-30*raise,14,30*raise,3,...slate);
      c.restore();
    }
    c.save(); c.translate(i*(26+raise*5),-43-raise*26+walk*i*4);
    c.rotate(i*(-raise*2.55-punch*.8));
    block(c,-9,-6,17,25,6,...basalt);
    block(c,-11,-8,21,14,7,...slate);
    block(c,-9,5,17,4,2,...lava);
    block(c,-12,14,22,18,7,...basalt);
    for(let k=0;k<3;k++) block(c,-10+k*7,21,5,10,2,...slate);
    c.restore();
  }
  c.translate(3*Math.cos(z.dir*Math.PI/4),punch*6);
  block(c,-14,-69,26,24,10,...slate);
  block(c,-13,-62,24,9,0,...basalt);
  if (!dead) block(c,-10,-60,20,4,0,...lava);
  block(c,-10,-51,19,7,2,...basalt);
  for (let k=0;k<4;k++) block(c,-8+k*5,-51,2,5,0,...slate);
  c.restore();
}
