export const attributes = ['damage','rate','health','range','move'] as const;
export type Attribute = typeof attributes[number];
export type Growth = Record<Attribute,number>;
export type Draft = { left:number; offers:Attribute[][]; picks:(Attribute|null)[] };
export const names:Record<Attribute,string> = {
  damage:'伤害', rate:'射速', health:'最大生命', range:'射程', move:'移动速度',
};
// Health uses points. All other columns use percentage points of the current slot.
const tuning:Record<Attribute,[number,number,number]> = {
  damage:[80,6,3], rate:[90,4,2], health:[170,20,10], range:[85,9,4], move:[90,4,2],
};
export const fresh = ():Growth => ({damage:0,rate:0,health:0,range:0,move:0});
export function value(g:Growth|undefined,key:Attribute,extra=0) {
  if (!g) return key==='health'?200:100;
  const [base,early,late]=tuning[key], n=Math.min(8,g[key]+extra);
  return base+Math.min(n,3)*early+Math.max(n-3,0)*late;
}
// Reward the first clear, then alternate combat-only and reward waves.
export const rewardWave=(wave:number)=>wave%2===1;
export const growthLevel=(wave:number,drafting=false)=>1+Math.floor(wave/2)+(drafting?1:0);
export function offer(g:Growth,random:()=>number) {
  const pool=attributes.filter(k=>g[k]<8);
  const cards:Attribute[]=[];
  while(pool.length && cards.length<3) cards.push(...pool.splice(Math.floor(random()*pool.length),1));
  return cards;
}

export function pressure(wave:number,count:number) {
  const extra=count-1, late=Math.min(30,wave-1);
  return {
    quantity:1+.25*extra,
    // Without a full rescue rotation, leave room for one more early contact.
    devil:Math.min(1,.5+.25*extra+.055*late),
    contact:Math.min(50,32+9*extra+late*2),
    cadence:wave===1 && count===1 ? 1 : (1.28+Math.min(.42,late*.04))/(1+.19*extra),
    haste:1+.004*late,
    durability:1+.016*late+.035*extra*Math.min(1,late/4)-Math.max(0,2-extra)*.09,
    elite:Math.min(.45,.01*late+.026*extra),
  };
}
