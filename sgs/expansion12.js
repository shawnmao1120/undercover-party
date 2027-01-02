'use strict';
// Original expansion rules. Host adapter owns all card movement and damage resolution.
const heroes=Object.freeze({曹仁:[4,'魏','鎮關、整軍'],夏侯淵:[4,'魏','奔襲、疾進'],黃忠:[4,'蜀','穿雲、精射'],魏延:[4,'蜀','逆勢、浴戰'],太史慈:[4,'吳','雙戟、破兵'],魯肅:[3,'吳','互援、籌略'],張角:[3,'群','天兆、雷引'],袁紹:[4,'群','號軍、雄據']});
const isBlack=c=>['♠','♣'].includes(c?.suit);
const lanes=['weapon','armor','plus','minus'];
function create(ops){
 const required=['draw','discardHand','transfer','discardEquip','judge','damage','emit','legalAttack','distance'];for(const k of required)if(typeof ops[k]!=='function')throw Error('Missing host hook: '+k);
 function fail(s){throw Error(s)}
 const live=r=>r.players.filter(p=>p.alive);
 const find=(r,id)=>live(r).find(p=>p.id===id);
 const state=r=>r.expansion12??={round:1,turn:0,turnFlags:{},roundFlags:{},attackCount:{},handLimit:{},attackSeq:0,attackTokens:{},started:false};
 function key(p,n){return `${p.id}:${n}`}
 function used(r,p,n,round=false){return !!(round?state(r).roundFlags:state(r).turnFlags)[key(p,n)]}
 function mark(r,p,n,round=false,targets=[]){(round?state(r).roundFlags:state(r).turnFlags)[key(p,n)]=true;ops.emit(r,p,n,targets)}
 function checkHero(p,n){if(!p?.alive||p.hero!==n)fail('無效武將')}
 function requirePlay(r,p){if(r.phase!=='play'||r.turn!==p.id||r.pending)fail('非合法出牌時機')}
 function cards(p,ids,n){if(!Array.isArray(ids)||ids.length!==n||new Set(ids).size!==n)fail('手牌數量無效');const c=ids.map(id=>p.hand.find(k=>k.id===id));if(c.some(k=>!k))fail('手牌不存在');return c}
 function target(r,p,id){let q=find(r,id);if(!q||q===p)fail('無效目標');return q}
 function beginTurn(r,p,roundStart=false){if(!p?.alive||r.turn!==p.id)fail('無效回合');let s=state(r);if(s.started&&roundStart){s.round++;s.roundFlags={}}s.started=true;s.turn++;s.turnFlags={};s.attackCount={};s.handLimit={};s.attackTokens={};if(p.hero==='魯肅'&&live(r).every(q=>p.hand.length<=q.hand.length)){mark(r,p,'籌略');ops.draw(r,p,1)}}
 function endTurn(r,p){if(r.turn!==p.id||!p.alive)return;if(p.hero==='曹仁'&&p.hand.length===0&&!used(r,p,'整軍')){mark(r,p,'整軍');ops.draw(r,p,1)}}
 function range(r,p,base){return p.hero==='黃忠'&&!p.equip?.weapon?Math.max(2,base):base}
 function bypassDistance(r,p){return p.hero==='夏侯淵'&&(state(r).attackCount[p.id]||0)===0&&r.turn===p.id}
 function attackLimit(r,p,base=1){return p.hero==='魏延'&&p.hp<=2?base+1:base}
 function declareAttack(r,p,q,{extra=false}={}){if(!p.alive||!q.alive||p===q)fail('攻擊目標無效');let s=state(r),count=s.attackCount[p.id]||0;let token={id:++s.attackSeq,source:p.id,target:q.id,first:count===0,turn:s.turn,extra:!!extra,distance:ops.distance(r,p,q)};s.attackCount[p.id]=count+1;s.attackTokens[token.id]=token;return token}
 function attackContext(r,p,q,t){const real=state(r).attackTokens[t?.id];if(!real||real!==t||real.source!==p.id||real.target!==q.id||real.turn!==state(r).turn)fail('攻擊事件已失效');return real}
 function cancelAttack(r,p,source,t,id){checkHero(p,'曹仁');let x=attackContext(r,source,p,t);if(x.done||x.cancel||used(r,p,'鎮關',true))fail('鎮關不可再使用');cards(p,[id],1);ops.discardHand(r,p,id);mark(r,p,'鎮關',true,[source.id]);x.cancel=true;x.done=true;return {cancel:true}}
 function modifyDamage(r,p,q,t,amount,boost=false){let x=attackContext(r,p,q,t);if(x.done||x.cancel||!Number.isInteger(amount)||amount<=0)fail('無效傷害事件');if(boost){checkHero(p,'黃忠');if(r.turn!==p.id||x.distance<2||used(r,p,'穿雲'))fail('穿雲不可發動');mark(r,p,'穿雲',false,[q.id]);return amount+1}return amount}
 function onAttackHit(r,p,q,t,amount){let x=attackContext(r,p,q,t);if(x.done||x.cancel||!Number.isInteger(amount)||amount<=0)return false;x.done=true;if(p.alive&&p.hero==='夏侯淵'&&x.first&&r.turn===p.id&&!used(r,p,'疾進')){mark(r,p,'疾進');ops.draw(r,p,1)}return true}
 function onDamageTaken(r,p,slot){checkHero(p,'魏延');if(used(r,p,'浴戰')||!lanes.includes(slot)||!p.equip[slot])fail('浴戰不可發動');ops.discardEquip(r,p,slot);mark(r,p,'浴戰');ops.draw(r,p,2)}
 function extraAfterDodge(r,p,original,t,id,dest){checkHero(p,'太史慈');let x=attackContext(r,p,original,t),q=target(r,p,dest);if(!x.dodged||x.done||used(r,p,'雙戟')||q===original||!ops.legalAttack(r,p,q,{ignoreCount:true}))fail('雙戟不可發動');cards(p,[id],1);ops.discardHand(r,p,id);mark(r,p,'雙戟',false,[q.id]);x.done=true;return {extraAttack:q.id}}
 function flagDodged(r,p,q,t){let x=attackContext(r,p,q,t);if(x.done||x.cancel)fail('攻擊已結算');x.dodged=true}
 function replaceDamage(r,p,q,t,slot){checkHero(p,'太史慈');let x=attackContext(r,p,q,t);if(x.done||x.cancel||x.dodged||!lanes.includes(slot)||!q.equip[slot])fail('破兵不可發動');ops.discardEquip(r,q,slot);if(!used(r,p,'破兵')){mark(r,p,'破兵',false,[q.id]);ops.draw(r,p,1)}else ops.emit(r,p,'破兵',[q.id]);x.done=true;return {damage:0}}
 function aid(r,p,id,dest){checkHero(p,'魯肅');requirePlay(r,p);if(used(r,p,'互援'))fail('互援已使用');let q=target(r,p,dest);cards(p,[id],1);ops.transfer(r,p,q,id);mark(r,p,'互援',false,[q.id]);ops.draw(r,p,1);ops.draw(r,q,1)}
 function omen(r,p,id,dest,done=()=>{}){checkHero(p,'張角');requirePlay(r,p);if(used(r,p,'天兆'))fail('天兆已使用');let q=target(r,p,dest);if(!isBlack(cards(p,[id],1)[0]))fail('需要黑色手牌');ops.discardHand(r,p,id);mark(r,p,'天兆',false,[q.id]);ops.judge(r,q,'天兆',j=>{if(q.alive&&isBlack(j)&&q.hand.length){
  if(typeof ops.chooseOmenDiscard==='function')return ops.chooseOmenDiscard(r,p,q,id=>{ops.discardHand(r,q,id);done(j)});
  const k=ops.chooseDiscard?.(q)||q.hand[0];ops.discardHand(r,q,k.id)
 }else if(p.alive&&['♥','♦'].includes(j?.suit))ops.draw(r,p,2);done(j)})}
 function judgmentDone(r,p,card){return card?.suit==='♠'?live(r).filter(q=>q!==p&&q.hero==='張角'&&!used(r,q,'雷引',true)).map(q=>q.id):[]}
 function thunderEligible(r,p,round){return !!(p?.alive&&p.hero==='張角'&&state(r).round===round&&!used(r,p,'雷引',true))}
 function thunderStrike(r,p,id,round,done=()=>{}){if(!thunderEligible(r,p,round))fail('雷引不可發動');let q=target(r,p,id);mark(r,p,'雷引',true,[q.id]);return ops.damage(r,p,q,1,done,'雷引')}
 function command(r,p,ids,targets){checkHero(p,'袁紹');requirePlay(r,p);if(used(r,p,'號軍')||!Array.isArray(targets)||targets.length<1||targets.length>2||new Set(targets).size!==targets.length)fail('號軍無效');cards(p,ids,targets.length);const qs=targets.map(id=>target(r,p,id));for(const id of ids)ops.discardHand(r,p,id);mark(r,p,'號軍',false,qs.map(q=>q.id));return {source:p.id,targets:qs.map(q=>q.id),index:0,closed:false}}
 function commandReply(r,queue,p,id,done=()=>{}){if(queue.closed||queue.targets[queue.index]!==p.id||queue.resolving||!p.alive||!find(r,queue.source))fail('號軍回應無效');const src=find(r,queue.source);if(id!=null)cards(p,[id],1);queue.resolving=true;let finish=()=>{if(!queue.resolving)return;queue.resolving=false;queue.index++;while(queue.index<queue.targets.length&&!find(r,queue.targets[queue.index]))queue.index++;queue.closed=queue.index>=queue.targets.length||!find(r,queue.source);done(queue)};if(id!=null){ops.transfer(r,p,src,id);finish()}else ops.damage(r,src,p,1,finish)}
 function handLimit(r,p,base=p.hp){if(p.hero!=='袁紹'||r.turn!==p.id)return base;let s=state(r);if(!(p.id in s.handLimit)){s.handLimit[p.id]=live(r).every(q=>p.hand.length>=q.hand.length);if(s.handLimit[p.id])mark(r,p,'雄據')}return base+(s.handLimit[p.id]?1:0)}
 // Policy sees only own hand and publicly visible opponents' HP, hand counts, equipment,
 // and the host's public-action allegiance estimate. It never reads other card identities or the deck.
 function propose(r,p,event,options={}){
  const difficulty=options.difficulty||'normal',easy=difficulty==='easy',hard=difficulty==='hard';
  const value=options.value||((c)=>({桃:10,閃:7,無懈可擊:6,殺:4,無中生有:9}[c.name]||2));
  const ally=options.ally||(()=>false),affinity=options.affinity||((q)=>ally(q)?3:0);
  const cheap=(p.hand||[]).slice().sort((a,b)=>value(a)-value(b));
  const foes=live(r).filter(q=>q!==p&&!ally(q)),friends=live(r).filter(q=>q!==p&&ally(q));
  const pressure=q=>-affinity(q)*1.5+(q.hp<=1?5:q.hp===2?2:0)+(q.hand.length===0?3:q.hand.length===1?1:0);
  const rank=(arr,score)=>easy?arr:[...arr].sort((a,b)=>score(b)-score(a));
  const spend=(c,max)=>!!c&&(easy||value(c)<=max);
  const lowCost=hard?(p.hp<=2?3:4):5;
  const eqValue=(q,slot)=>{
   let c=q.equip?.[slot];if(!c)return 0;
   if(slot==='armor')return c.name==='八卦陣'||q.hp<=2?9:7;
   if(slot==='weapon')return c.name==='諸葛連弩'?9:c.range>=3?6:4;
   return slot==='plus'?(q.hp<=2?8:5):3;
  };
  if(event==='play'&&r.turn===p.id){
   if(p.hero==='魯肅'&&!used(r,p,'互援')&&friends.length){
    const q=rank(friends,t=>affinity(t)*2+(t.hp<=2?5:0)+(t.hand.length<=1?5:0)-t.hand.length)[0];
    const c=cheap[0];
    if(spend(c,hard?4:6)||(!easy&&c&&q.hp===1&&c.name==='桃'&&p.hp>=3&&cheap.filter(x=>x.name==='桃').length>1))return {skill:'互援',cardIds:[c.id],target:q.id};
   }
   if(p.hero==='張角'&&!used(r,p,'天兆')){
    const c=cheap.find(c=>isBlack(c)&&spend(c,p.hp<=2?3:lowCost));
    // Red omen now refunds two; still prefer a meaningful black discard.
    const q=rank(foes.filter(q=>q.hand.length),t=>pressure(t)+(t.hand.length===1?5:0)-Math.max(0,t.hand.length-2))[0]||(!easy&&c&&value(c)<=2?rank(foes,pressure)[0]:null);
    if(c&&q)return {skill:'天兆',cardIds:[c.id],target:q.id};
   }
   if(p.hero==='袁紹'&&!used(r,p,'號軍')&&cheap.length){
    const candidates=rank(foes,q=>pressure(q)+(q.hand.length===0?7:q.hand.length===1?3:0));
    const targets=[],cost=[];
    for(const q of candidates){const c=cheap[cost.length];if(!c||targets.length===2)break;
     const lethal=q.hand.length===0&&q.hp===1,cap=lethal?8:q.hand.length===0?6:p.hp<=2?3:hard?4:5;
     if(easy||value(c)<=cap){targets.push(q.id);cost.push(c.id)}
    }
    if(targets.length)return {skill:'號軍',cardIds:cost,targets};
   }
  }
  if(event==='incoming'&&p.hero==='曹仁'&&!used(r,p,'鎮關',true)&&cheap.length){
   const c=cheap[0],dodge=cheap.find(c=>c.name==='閃'),source=options.sourcePlayer;
   const armor=p.equip?.armor?.name==='八卦陣'&&source?.equip?.weapon?.name!=='青釭劍';
   if(easy?(!dodge||p.hp<=1):(!armor||p.hp<=1)&&(!dodge||value(c)+2<value(dodge)||source?.equip?.weapon?.name==='青龍偃月刀')&&(p.hp<=1||value(c)<9))
    return {skill:'鎮關',cardId:c.id};
  }
  if(event==='afterDamage'&&p.hero==='魏延'&&!used(r,p,'浴戰')){
   const slots=lanes.filter(k=>p.equip[k]);const reserve=hard?(p.hp<=2?6:8):9;
   let slot=easy?slots[0]:slots.sort((a,b)=>eqValue(p,a)-eqValue(p,b))[0];
   if(slot&&(easy||eqValue(p,slot)<=reserve||p.hand.length===0&&p.hp>2))return {skill:'浴戰',slot};
  }
  if(event==='dodge'&&p.hero==='太史慈'&&!used(r,p,'雙戟')){
   const c=cheap[0],q=rank(foes.filter(q=>q.id!==options.target&&ops.legalAttack(r,p,q,{ignoreCount:true})),t=>pressure(t)-(t.equip?.armor?.name==='八卦陣'?2:0))[0];
   if(q&&spend(c,q.hp===1&&q.hand.length===0?6:lowCost))return {skill:'雙戟',cardId:c.id,target:q.id};
  }
  if(event==='hit'&&p.hero==='黃忠'&&options.distance>=2&&!used(r,p,'穿雲')&&(!options.targetPlayer||!ally(options.targetPlayer)))return {skill:'穿雲'};
  if(event==='hit'&&p.hero==='太史慈'){
   const q=options.targetPlayer;if(q&&q.hp>1&&!ally(q)){
    const slots=lanes.filter(k=>q.equip[k]).sort((a,b)=>eqValue(q,b)-eqValue(q,a));
    const slot=slots[0];
    // Never give up a finishing blow; preserve damage against an already weak opponent.
    if(slot&&(easy?slot==='armor':q.hp>=2&&eqValue(q,slot)>=(q.hp===2?9:hard?8:7)&&q.hero!=='孫尚香'&&q.hero!=='凌統'))return {skill:'破兵',slot};
   }
  }
  if(event==='commandReply'){
   const c=cheap[0],source=options.sourcePlayer;
   if(c&&(easy||p.hp<=1||ally(source)||value(c)<=6||p.hand.length>=4||p.hp===2&&c.name!=='桃'))return {cardId:c.id};
   return {cardId:null};
  }
  return null;
 }
 return {state,beginTurn,endTurn,range,bypassDistance,attackLimit,declareAttack,cancelAttack,modifyDamage,onAttackHit,onDamageTaken,flagDodged,extraAfterDodge,replaceDamage,aid,omen,judgmentDone,thunderEligible,thunderStrike,command,commandReply,handLimit,propose};
}
module.exports={heroes,create};
