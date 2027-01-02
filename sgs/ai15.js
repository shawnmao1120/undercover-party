'use strict';
// V1.5 RC 2 AI. Opponent decisions use only public HP, seat distances,
// equipment, judgement, hand COUNT and inferred affinity; no hidden roles/deck/hand faces.
const R=require('./expansion15');
const red=c=>['♥','♦'].includes(c?.suit),black=c=>['♠','♣'].includes(c?.suit);
const pick=(items,score)=>items.map((o,i)=>({o,i,s:score(o)})).filter(x=>Number.isFinite(x.s)).sort((a,b)=>b.s-a.s||a.i-b.i)[0];
const handCount=q=>q?.hand?.length||0;
const eqValue=(q,slot)=>{
 const c=q?.equip?.[slot];if(!c)return 0;
 if(slot==='armor')return q.hp<=2?8.5:6.4;
 if(slot==='plus')return q.hp<=2?6.7:4.4;
 if(slot==='minus')return 3.7;
 return c.name==='諸葛連弩'?7.5:(c.range||1)+2.2;
};
function makePolicy(r,p,ctx){
 const {difficulty,live,affinity,ally,enemy,core,value}=ctx;
 const easy=difficulty==='easy',hard=difficulty==='hard',hand=p.hand||[],x=r.pending||{};
 const find=id=>live.find(q=>q.id===id),card=id=>hand.find(c=>c.id===id);
 const foes=live.filter(q=>q!==p&&enemy(q)),friends=live.filter(q=>q!==p&&ally(q));
 const slashCount=hand.filter(c=>c.name==='殺').length,peachCount=hand.filter(c=>c.name==='桃').length,dodgeCount=hand.filter(c=>c.name==='閃').length;
 const risk=p.hp<=2;
 function cost(c){
  if(!c)return Infinity;
  let v=value(c);if(c.name==='桃')v+=(peachCount===1?4:1)+(risk?3:0);
  if(c.name==='閃'&&dodgeCount===1)v+=risk?5:2;
  if(c.name==='殺'&&slashCount===1&&r.phase==='play'&&core.canSlash12(r,p))v+=2;
  if(c.name==='無懈可擊'&&risk)v+=2;
  if(c.slot&&!p.equip[c.slot])v+=2;
  return v;
 }
 const threat=q=>q?Math.min(3,handCount(q)*.4)+(q.equip?.weapon?1:0)+(q.hero==='華雄'&&q.hp>=4?1.1:0)+(q.id===r.lord?2:0):0;
 const foeValue=q=>q?Math.min(4,Math.max(0,-affinity(q))*.5)+threat(q)+(q.hp===1?3:q.hp===2?1.4:0):0;
 const blocked=q=>q?.hero==='諸葛亮'&&!handCount(q);
 function extraReach(from,against,replacingWeapon=false){let base=core.range13(r,from)-(replacingWeapon&&R.state(r).forms[from.id]==='weapon'?1:0);return against.filter(q=>q!==from&&!blocked(q)&&core.dist12(r,from,q)===base+1)}
 function respond(){
  const opts=x.expOptions12||[],name=x.skillName,target=find(x.target),attacker=find(x.source),amount=Number.isFinite(x.ai15Damage)?x.ai15Damage:1;
  const res=o=>o?{action:'respond',...o}:{action:'respond',cardId:null};
  const mode=m=>opts.find(o=>o.mode===m),accept=()=>opts.find(o=>o.accept===true);
  const cards=opts.filter(o=>o.cardId!==undefined&&card(o.cardId));
  const cheapest=pick(cards,o=>-cost(card(o.cardId)));
  const cap=easy?8:hard?5.2:6.2;
  if(['承志','霸王覺醒','戰魂'].includes(name))return res(accept());
  if(name==='兵略'){
   const reach=extraReach(p,foes);const wanted=reach.length&&(slashCount>0||hand.length<p.hp)&&(!risk||hand.length<=p.hp+1||reach.some(q=>q.hp<=2));
   return res(mode(wanted?'range':'limit')||opts[0]);
  }
  if(name==='幻形'){
   const reach=extraReach(p,foes,true);
   const threatened=foes.some(q=>!blocked(p)&&core.dist12(r,q,p)<=core.range13(r,q)&&handCount(q)>0);
   const selected=reach.length&&slashCount&&!risk?'weapon':risk&&dodgeCount&&threatened&&hand.length>=2?'guard':'wisdom';
   return res(mode(selected)||opts[0]);
  }
  if(name==='追怨'){
   // Decline still lets Fa Zheng draw; only give a known useful card to a likely ally.
   if(!target||!ally(target))return res(null);
   const gift=pick(cards,o=>{const c=card(o.cardId);return c.name==='桃'&&target.hp===1&&p.hp>=3&&peachCount>=2?10: -Infinity});
   return res(gift?.o);
  }
  if(name==='花映'){
   const selected=pick(cards,o=>{let q=find(o.target);if(!q||q===p)return -Infinity;
    let paid=cost(card(o.cardId)),urgent=p.hp<=amount;
    if(ally(q))return (p.hp===amount||urgent&&peachCount-Number(card(o.cardId)?.name==='桃')>=amount-p.hp)&&q.hp>1&&q.id!==r.lord?(q.hp>=3?7:3)-paid*.4: -Infinity;
    if(!enemy(q))return -Infinity;
    return 7+foeValue(q)+(q.hp===1?5:0)+(urgent?6:0)-paid*.73;
   });
   if(!selected||selected.s<(risk?0.3:hard?3.2:2.1))return res(null);
   return res(selected.o);
  }
  if(name==='遁世'){
   if(!cheapest)return res(null);
   const unique=[...new Map(cards.map(o=>[o.cardId,o])).values()].sort((a,b)=>cost(card(a.cardId))-cost(card(b.cardId)));
   if(unique.length<2)return res(null);
   const total=cost(card(unique[0].cardId))+cost(card(unique[1].cardId));
   const saves=p.hp===amount,remainsLethal=amount>p.hp,peachesAfter=peachCount-unique.slice(0,2).filter(o=>card(o.cardId)?.name==='桃').length;
   if(saves||p.hp<=3&&!remainsLethal&&total<=(risk?14:cap+3)||remainsLethal&&peachesAfter>=amount-p.hp&&total<14)return res(unique[0]);
   return res(null);
  }
  if(name==='遁世第二張')return res(cheapest?.o); // first choice committed only upon confirming second
  if(name==='悍斬'){
   if(!target||!enemy(target)||target.hp<=amount||!cheapest)return res(null);
   const lethal=target.hp===amount+1;
   return res(cost(card(cheapest.o.cardId))<=cap+(lethal?3:0)&&(!risk||lethal||hand.length>2)?cheapest.o:null);
  }
  if(name==='破陣'){
   if(!target||!enemy(target))return res(null);
   const best=pick(cards,o=>eqValue(target,o.slot)+(o.slot==='armor'?1.2:0)+(target.equip?.[o.slot]?.name==='諸葛連弩'?2:0)-cost(card(o.cardId))*.84-(target.hero==='孫尚香'?3:target.hero==='凌統'?1.4:0));
   return res(best&&best.s>(risk?2.5:hard?1.4:.5)?best.o:null);
  }
  return res(null);
 }
 function active(){
  const opts=core.ex15.options(r,p),n=core.ex15.available(r,p)[0];
  if(!n||!opts.length)return null;
  const best=pick(opts,o=>{
   const q=find(o.target);if(!q)return -Infinity;
   if(n==='移陣'){
    if(!ally(q))return -Infinity;
    const slot=o.slot,own=eqValue(p,slot),benefit=eqValue({...q,equip:{...q.equip,[slot]:p.equip[slot]}},slot);
    if((slot==='armor'||slot==='plus')&&risk)return -Infinity;
    if(slot==='weapon'&&slashCount&&foes.some(t=>core.legal(r,p,t.id)&&core.dist12(r,p,t)>1))return -Infinity;
    return 5+(q.hp<=2&&['armor','plus'].includes(slot)?3:0)+benefit*.38-own*.65;
   }
   if(n==='截糧'){
    if(!enemy(q)||!black(card(o.cardId)))return -Infinity;
    const c=card(o.cardId);return 5+foeValue(q)*.6+(handCount(q)<=1?1.2:0)-cost(c)*.92;
   }
   if(n==='鐵騎令'){
    if(!ally(q))return -Infinity;
    const reach=extraReach(q,foes).length;
    const already=foes.filter(t=>!blocked(t)&&core.dist12(r,q,t)<=core.range13(r,q));
    const c=card(o.cardId);
    // P2: an existing attack opportunity can also earn Ma Teng a card.
    // A cheap card and a credible public attack opportunity only; never read allied hand faces.
    if(!reach&&(easy||!already.length||handCount(q)<2||cost(c)>3||risk&&hand.length<=2))return -Infinity;
    const weak=already.some(t=>t.hp<=2);
    return 3+Math.min(3,reach*1.3)+(handCount(q)>=2?1:0)+(!easy&&already.length?1.5+Number(weak):0)-cost(c)*.95;
   }
   return -Infinity;
  });
  const threshold=easy?2.8:hard?1.3:1.8;
  return best&&best.s>threshold?{action:'skill',skill:n,...best.o}:null;
 }
 function preferredSlash(q,c){
  if(!q||!c)return 0;
  let s=0;
  if(p.hero==='孫策'&&red(c)&&!R.used(r,p,'霸勇'))s+=2.5;
  s+=recoverySlashBonus(r,p,q,c);
  if(p.hero==='華雄'&&p.hp>q.hp&&q.hp===2&&hand.length>=2&&!R.used(r,p,'悍斬'))s+=2.8;
  if(p.hero==='張郃'&&Object.keys(q.equip||{}).length&&hand.length>=2)s+=1;
  return s;
 }
 return {respond,active,cost,preferredSlash};
}
function recoverySlashBonus(r,p,q,c){return q?.hero==='華雄'&&red(c)&&p.hp<p.maxHp&&!R.used(r,q,'恃勇','round')?3.5:0;}
const HEROES=new Set(Object.keys(R.heroes));
module.exports={makePolicy,HEROES,recoverySlashBonus};
