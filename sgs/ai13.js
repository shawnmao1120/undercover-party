'use strict';
// Alpha 5 AI only. All opposing information is public (hand count, HP,
// equipment, judgement, revealed identity/public inferred affinity).
// No random deck inspection, hand identities, or unrevealed role.
const HEROES=new Set(['典韋','荀彧','龐統','馬岱','凌統','徐盛','賈詡','董卓']);
const black=c=>['♠','♣'].includes(c.suit),red=c=>['♥','♦'].includes(c.suit);
const choose=(list,score)=>[...list].sort((a,b)=>score(b)-score(a))[0];
const directTricks=new Set(['決鬥','過河拆橋','順手牽羊','借刀殺人']);
function makePolicy(r,p,ctx){
 const {difficulty,live,affinity,ally,enemy,core,available,value}=ctx;
 const easy=difficulty==='easy',hard=difficulty==='hard';
 const hand=p.hand,card=id=>hand.find(c=>c.id===id),find=id=>live.find(q=>q.id===id);
 const critical=p.hp<=2,peaches=hand.filter(c=>c.name==='桃').length,dodges=hand.filter(c=>c.name==='閃').length,
 slashes=hand.filter(c=>c.name==='殺').length;
 const cost=c=>{
  if(!c)return Infinity;
  let v=value(c);
  if(easy)return v;
  if(c.name==='桃')v+=peaches<=1?3:0;
  if(c.name==='閃'&&dodges===1)v+=critical?4:2;
  if(c.name==='殺'&&slashes===1&&r.phase==='play'&&core.canSlash12(r,p))v+=2;
  if(c.name==='無懈可擊'&&critical)v+=2;
  if(c.slot==='armor'&&p.hero==='徐盛'&&!p.equip.armor)v+=4;
  if(c.name==='閃電'&&p.role==='主公')v-=1;
  return v;
 };
 const cheapest=hand.filter(Boolean).slice().sort((a,b)=>cost(a)-cost(b));
 const hostile=q=>q&&q!==p&&!ally(q);
 const clearEnemy=q=>hostile(q)&&affinity(q)<0;
 const enemyScore=q=>!q?-999:Math.max(0,-affinity(q))*.55+(q.hp<=1?3:0)+(q.hand.length===0?2:0)+(q.equip.weapon?0.6:0);
 const cap=easy?6:hard?4.5:5;
 const slotCost=(q,slot,own=false)=>{
  const e=q.equip?.[slot];if(!e)return -999;
  if(slot==='armor')return own?(q.hp<=2?10:6.5):e.name==='八卦陣'?7:6;
  if(slot==='plus')return own?(q.hp<=2?8:3.7):5;
  if(slot==='minus')return own?2.5:3.8;
  if(slot==='weapon')return own?(e.name==='諸葛連弩'&&slashes>1?9:e.range>=3?5:3.6):e.name==='諸葛連弩'?9:(e.range||1)+3;
  return 3;
 };
 function respond(){
  const x=r.pending||{},opts=x.expOptions12||[],n=x.skillName,src=find(x.source),target=find(x.target);
  const options=opts.filter(o=>o.cardId!==undefined&&card(o.cardId)).sort((a,b)=>cost(card(a.cardId))-cost(card(b.cardId)));
  const first=options[0],c0=card(first?.cardId),c1=card(options[1]?.cardId);
  const accept=()=>opts.find(o=>o.accept===true);
  let selected=null;
  switch(n){
   case '亂策棄牌':selected=first;break; // mandatory
   case '威陣棄牌':
    if(first&&(critical||cost(c0)<=cap||p.hp===3&&hand.length>p.hp+1))selected=first;break;
   case '旋鋒':{
    const options2=opts.filter(o=>hostile(find(o.target))&&find(o.target)?.equip?.[o.slot]);
    selected=choose(options2,o=>slotCost(find(o.target),o.slot)+enemyScore(find(o.target))-(find(o.target).hero==='孫尚香'?3:0)-(find(o.target).hero==='凌統'?1.5:0));
    // Equip loss may directly benefit other heroes. Prefer meaningful hostile equipment.
    if(selected&&!easy&&!clearEnemy(find(selected.target))&&slotCost(find(selected.target),selected.slot)<4)selected=null;
    break;
   }
   case '狂戟':{
    // Offered only after hit; never spend equipment for already-lethal ordinary damage.
    const base=1+(x.bonus13&&x.bonusTarget13===target?.id?x.bonus13:0);
    if(!hostile(target)||target.hp<=base)break;
    const best=choose(opts.filter(o=>p.equip?.[o.slot]),o=>-slotCost(p,o.slot,true));
    const lethal=target.hp<=base+1;
    if(best&&(slotCost(p,best.slot,true)<=(lethal?(critical?5:8):easy?5:3.7)))selected=best;
    break;
   }
   case '死守':{
    // Avoid paying two scarce defense cards for nonlethal one-point damage.
    const amount=1+((x.bonus13&&x.bonusTarget13===p.id)?x.bonus13:0)+(src?.hero==='許褚'&&r.naked&&src.id===r.turn?1:0);
    const urgent=p.hp<=amount;
    const total=cost(c0)+cost(c1);
    if(first&&c1&&(urgent||total<=(critical?10:easy?9:hard?5.5:7)||(p.hp<=3&&hand.length>=p.hp+3&&total<=10)))selected=first;
    break;
   }
   case '死守第二張':selected=first;break;
   case '籌謀':case '鳳策':case '疾刃':selected=accept();break;
   case '浴火':
    // Own peaches can reliably rescue the exact deficit. Otherwise prefer guaranteed resurrection.
    if(easy||peaches<Math.max(1,1-p.hp)||hand.length<=Math.max(1,1-p.hp)+1)selected=accept();
    break;
   case '威陣':
    if(hostile(target)&&first){
     const empty=!target.hand.length,lethal=empty&&target.hp===2;
     if(lethal?cost(c0)<=cap+3:empty?target.hp>1&&cost(c0)<=cap:
       (target.hand.length===1&&cost(c0)<=Math.min(cap,3.5)&&(!critical||hand.length>=3))||
       (target.hp>1&&hand.length>=3&&cost(c0)<=Math.min(cap,4.2)))selected=first;
    }break;
   case '暴威':
    if(hostile(target)&&first&&target.hp>1&&(cost(c0)<=cap||(target.hp===2&&cost(c0)<=cap+3&&!critical)))selected=first;
    break;
   case '避禍':{
    if(!first||!src||src===p)break;
    const trick=x.card?.name;
    // Known allies can attempt to remove harmful judgement with a dismantle.
    if(ally(src)&&trick==='過河拆橋'&&p.judge.length)break;
    if(trick==='決鬥'){
     if(!ally(src)&&(critical||!slashes||cost(c0)<=cap))selected=first;
    }else if(trick==='借刀殺人'){
     if(!ally(src)&&(p.equip.weapon||critical)&&cost(c0)<=cap+1)selected=first;
    }else if(!ally(src)&&(!directTricks.has(trick)||trick==='順手牽羊'||trick==='過河拆橋')){
     // Sacrifice a cheap card to protect a valuable public equipment slot or scarce own hand.
     if(cost(c0)<=cap&&(hand.length>=2||!!p.equip.armor||!!p.equip.weapon))selected=first;
    }break;
   }
   case '奢宴':{
    // Extra card for real life loss after discard. Never spend last 2 HP.
    const threats=live.filter(q=>hostile(q)&&core.legal(r,q,p.id)).length;
    if(p.hp>=3&&hand.length<=(easy?3:2)&&(p.hp>=4||threats<=1&&dodges>=1)&&(easy||peaches||p.hp>=4))selected=accept();
    if(hard&&p.role==='主公'&&p.hp<=3)selected=null;
    break;
   }
  }
  return selected?{action:'respond',...selected}:{action:'respond',cardId:null};
 }
 function active(){
  const others=live.filter(q=>q!==p),foes=others.filter(hostile);
  if(available.includes('獻策')){
   let buddies=others.filter(ally),q=choose(buddies,t=>affinity(t)*.3+(t.hp<=2?4:0)+Math.max(0,4-t.hand.length)*1.5-(t.hand.length>=t.hp+3?5:0));
   // Can donate a surplus peach to a known dying ally, but keep the last life-saving card.
   let c=cheapest.find(c=>cost(c)<=cap);
   if(q&&q.hp<=1&&peaches>=2&&p.hp>=3&&!easy)c=hand.find(c=>c.name==='桃')||c;
   if(q&&c&&(easy||hand.length>1||q.hp<=1)&&(q.hand.length<q.hp+3||easy))return {action:'skill',skill:'獻策',target:q.id,cardIds:[c.id]};
  }
  if(available.includes('封路')){
   const c=cheapest.find(c=>black(c)&&cost(c)<=cap);
   // 封路 is directional in P2: it cannot obstruct Ma Dai's own Slash.
   const candidates=foes.filter(q=>q.hero!=='夏侯淵'&&core.dist12(r,q,p)===(q.equip.weapon?.range||1)+(q.hero==='馬岱'?1:0));
   const q=choose(candidates,q=>enemyScore(q)+q.hand.length*.35+(q.equip.weapon?2:0));
   if(c&&q&&(critical||!easy&&q.hand.length>=2&&hand.length>=3&&clearEnemy(q)||easy&&p.hp<=3)&&(!critical||hand.length>=2||!dodges))return {action:'skill',skill:'封路',cardIds:[c.id],target:q.id};
  }
  if(available.includes('亂策')&&foes.length&&hand.length){
   const ranked=[...foes].sort((a,b)=>scoreChaos(b)-scoreChaos(a)),ts=[],cs=[];
   // A spare Slash without a legal target is a real opportunity cost, not an
   // automatic reason to keep the card. Retain peaches, last dodge and usable Slash.
   const attackAvailable=core.canSlash12(r,p)&&foes.some(q=>core.legal(r,p,q.id));
   const rankCost=c=>cost(c)-(c.name==='殺'&&!attackAvailable?2:0);
   const availableCards=[...cheapest].sort((a,b)=>rankCost(a)-rankCost(b));
   for(const q of ranked){const c=availableCards[cs.length];if(!c||ts.length===2)break;
    const lethal=!q.hand.length&&q.hp===1,empty=!q.hand.length;
    const limit=lethal?8:empty?5.5:critical?2.5:q.hand.length===1&&clearEnemy(q)?4.5:3.5;
    if((easy?cost(c)<=6:rankCost(c)<=limit)&&(!critical||hand.length-cs.length>=2||lethal)&&(!hard||empty||hand.length-cs.length>=3&&clearEnemy(q))){ts.push(q.id);cs.push(c.id)}
   }
   if(ts.length)return {action:'skill',skill:'亂策',cardIds:cs,targets:ts};
  }
  return null;
 }
 function scoreChaos(q){return enemyScore(q)+(!q.hand.length?(q.hp===1?10:5):q.hand.length===1?2:0)}
 function preferredSlash(q){
  if(!hard)return 0;
  // These are only tie-break bonuses in the existing legal-target search.
  switch(p.hero){
   case '典韋':return q.hp===2&&Object.keys(p.equip).some(s=>slotCost(p,s,true)<=5)?2.5:0;
   case '董卓':return p.hp>q.hp&&q.hp===2&&cheapest.some(c=>cost(c)<=cap)?2.5:0;
   case '徐盛':return !q.hand.length&&q.hp===2&&hand.length>=2?3:q.hand.length===1&&hand.length>=3?1.8:0;
   case '馬岱':return core.dist12(r,p,q)>(p.equip.weapon?.range||1)?1.1:0;
   default:return 0;
  }
 }
 function trickColor(cards){
  // For 鳳策 choose red of an already chosen trick type, not a new target or illegal card.
  if(p.hero==='龐統'&&!easy&&availableFeng())return cards.find(c=>red(c))||cards[0];
  return cards[0];
 }
 function availableFeng(){return !core.ex13.used(r,p,'鳳策')}
 return {respond,active,preferredSlash,trickColor,cost};
}
module.exports={HEROES,makePolicy};
