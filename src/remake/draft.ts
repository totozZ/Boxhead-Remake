import './draft.css';
import type {Game, PlayerState, Slot} from './core';
import {growthLevel, names, value, type Attribute} from './growth';
import {interval, reach, strength, inventory} from './progression';

function display(state:PlayerState, slot:Slot, {best,rate}:Game, key:Attribute, extra:number) {
  const n=value(state.growth,key,extra);
  switch(key) {
    case 'health': return String(n);
    case 'move': return (rate*.16*n/100).toFixed(2);
    case 'rate': return (rate*n/100/interval(slot,best)).toFixed(2);
    case 'range': return (reach(slot,best)*n/100).toFixed(2);
    case 'damage': return String(+(strength(slot,best)*n/100).toFixed(2));
  }
}

export function draftPanel(pick:(index:number,card:number)=>void,pause:()=>void) {
  const root=document.querySelector<HTMLElement>('#draft')!;
  const offers=root.querySelector<HTMLElement>('#offers')!;
  root.querySelector<HTMLInputElement>('#hold')!.onclick=pause;
  let last='';
  return (game:Game, running:boolean, seat?:number)=>{
    const d=game.draft;
    if (!running || !d) {
      if (root.hidden) return;
      root.hidden=true;
      if (last) offers.replaceChildren();
      last='';
      return;
    }
    if (root.hidden) root.hidden=false;
    root.querySelector('time')!.textContent=Math.ceil(d.left/25)+' s';
    root.querySelector('progress')!.value=d.left;
    const signature=[game.wave,...d.picks,...game.team.map(s=>s.departed)].join('/');
    if (signature===last) return;
    last=signature;
    root.querySelector('b')!.textContent=String(growthLevel(game.wave,true));
    const ready=game.team.filter((s,i)=>!s.departed && d.picks[i]).length;
    const total=game.team.filter(s=>!s.departed).length;
    game.team.forEach((s,i)=>{
      if (s.departed || (seat!==undefined && seat!==i)) return;
      // A teammate locking in must not remove a card under another pointer.
      const id='cards-'+i;
      const existing=offers.querySelector<HTMLElement>('#'+id);
      const row=existing??document.createElement('div');
      const label=existing?.previousElementSibling??document.createElement('h3');
      const chosen=d.picks[i];
      label.textContent='P'+(i+1)+'　'+(chosen?'已选择 '+names[chosen]+' · 等待队友':
        d.offers[i].length?'选择强化 · 仅本局有效':'属性已满 · 恢复生命')+'　'+ready+'/'+total;
      if (existing) {
        if (chosen) for (const button of row.querySelectorAll('button')) {
          button.disabled=true;
          button.classList.toggle('locked',button.dataset.stat===chosen);
        }
        return;
      }
      row.id=id;
      row.className='cards';
      offers.append(label,row);
      if (chosen) return;
      d.offers[i].forEach((key,j)=>{
        const card=document.createElement('button');
        const shortcut=seat===undefined && i===1?'ASD'[j]:String(j+1);
        const gun=[1,2,3,10].includes(s.weapon)?s.weapon:1;
        const unit=key==='health'?'点':key==='move'?'格/秒':inventory[gun][1]+
          (key==='rate'?' · 次/秒':key==='range'?' · 格':gun===3?' · 单粒':' · 单发');
        card.dataset.stat=key;
        card.innerHTML='<kbd>'+shortcut+'</kbd>'+names[key]+'<small>'+display(s,gun,game,key,0)+
          ' → '+display(s,gun,game,key,1)+'</small><small>'+unit+'</small>';
        card.onclick=()=>pick(i,j);
        row.append(card);
      });
    });
  };
}
