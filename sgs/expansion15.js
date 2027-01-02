'use strict';
// Original V1.5 rules. Server adapter owns physical card movement and damage.
const heroes=Object.freeze({
 張郃:[4,'魏','移陣、破陣'],徐晃:[4,'魏','截糧、持軍'],姜維:[4,'蜀','兵略、承志'],法正:[3,'蜀','償恩、追怨'],
 孫策:[4,'吳','霸勇、霸王覺醒'],周泰:[4,'吳','戰魂、堅毅'],小喬:[3,'吳','花映、芳華'],馬騰:[4,'群','鐵騎令、西涼奔襲'],左慈:[3,'群','幻形、遁世'],華雄:[6,'群','悍斬、恃勇']
});
const prompts=new Set(['兵略','承志','霸王覺醒','幻形','破陣','追怨','戰魂','花映','遁世','遁世第二張','悍斬']);
const red=c=>['♥','♦'].includes(c?.suit),black=c=>['♠','♣'].includes(c?.suit);
const activeNames={張郃:'移陣',徐晃:'截糧',馬騰:'鐵騎令'};
function state(r){return r.expansion15??={used:{},supply:{},orders:{},forms:{},dealt:{},issued:{}}}
function stamp(r,scope){return scope==='game'?1:scope==='round'?(r.expansion12?.round||1):(r.expansion12?.turn||0)}
function used(r,p,name,scope='turn'){return state(r).used[p.id+':'+name]===stamp(r,scope)}
function create(o){
 const live=r=>r.players.filter(p=>p.alive), target=(r,id)=>live(r).find(p=>p.id===id);
 function mark(r,p,n,scope='turn',targets=[],variant){state(r).used[p.id+':'+n]=stamp(r,scope);o.emit(r,p,n,targets,variant)}
 function ready(r,p,n,scope='turn'){return p?.alive&&!used(r,p,n,scope)}
 function begin(r,p,done){
  const s=state(r);s.dealt[p.id]=false;delete s.forms[p.id+':兵略'];
  s.issued[p.id]=s.orders[p.id]?{source:s.orders[p.id],rewarded:false}:null;delete s.orders[p.id];
  if(p.hero==='姜維'){
   const choose=()=>o.offer(r,p,'兵略',[{mode:'range'},{mode:'limit'}],a=>{if(a){s.forms[p.id+':兵略']=a.mode;mark(r,p,'兵略','turn',[],a.mode)}done()});
   if(p.hp<=2&&ready(r,p,'承志','game'))return o.offer(r,p,'承志',[{accept:true}],a=>{if(a){mark(r,p,'承志','game');o.heal(r,p,p,1);o.draw(r,p,2)}choose()});
   return choose();
  }
  if(p.hero==='孫策'&&p.hp===1&&ready(r,p,'霸王覺醒','game'))return o.offer(r,p,'霸王覺醒',[{accept:true}],a=>{if(a){mark(r,p,'霸王覺醒','game');o.heal(r,p,p,1)}done()});
  if(p.hero==='左慈')return o.offer(r,p,'幻形',['weapon','wisdom','guard'].map(mode=>({mode})),a=>{s.forms[p.id]=a?.mode||'guard';mark(r,p,'幻形','turn',[],s.forms[p.id]);done()},true);
  return done();
 }
 function range(r,p,base){const s=state(r);return base+(r.turn===p.id&&s.forms[p.id+':兵略']==='range'?1:0)+(used(r,p,'霸王覺醒','game')?1:0)+(s.forms[p.id]==='weapon'?1:0)+(r.turn===p.id&&s.issued[p.id]?1:0)}
 function limit(r,p,base){return base+(r.turn===p.id&&state(r).forms[p.id+':兵略']==='limit'?1:0)}
 function drawModifier(r,p){const s=state(r),cut=s.supply[p.id]?1:0;delete s.supply[p.id];return (s.forms[p.id]==='wisdom'?1:0)-cut}
 function end(r,p){if(p?.alive&&p.hero==='徐晃'&&!state(r).dealt[p.id]&&p.hand.length<=2&&ready(r,p,'持軍')){mark(r,p,'持軍');o.draw(r,p,1)}}
 function options(r,p){let n=activeNames[p.hero];if(!n||!p.alive||r.turn!==p.id||r.phase!=='play'||r.pending||!ready(r,p,n))return [];
  return live(r).filter(q=>q!==p).flatMap(q=>n==='移陣'?Object.keys(p.equip).filter(slot=>!q.equip[slot]).map(slot=>({target:q.id,slot})):n==='截糧'?o.distance(r,p,q)<=2&&!state(r).supply[q.id]?p.hand.filter(black).map(c=>({target:q.id,cardId:c.id})):[]:!state(r).orders[q.id]?p.hand.map(c=>({target:q.id,cardId:c.id})):[]);
 }
 function available(r,p){return options(r,p).length?[activeNames[p.hero]]:[]}
 function active(r,p,a){const n=activeNames[p.hero];if(a.skill!==n)o.fail('無效風雲技能');const opts=options(r,p);
  if(a.targets!==undefined||a.victim!==undefined||(a.cardIds!==undefined&&(!Array.isArray(a.cardIds)||a.cardIds.length!==(n==='移陣'?0:1)))||(n==='移陣'&&a.cardId!==undefined)||(n!=='移陣'&&a.slot!==undefined))o.fail('無效技能參數');
  if(a.cardId!==undefined&&a.cardIds!==undefined)o.fail('重複手牌參數');
  const id=a.cardIds?.[0]??a.cardId;
  const opt=opts.find(x=>x.target===a.target&&(n==='移陣'?x.slot===a.slot:x.cardId===id));if(!opt)o.fail('無效風雲目標或代價');
  const q=target(r,opt.target);
  if(n==='移陣'){o.moveEquip(r,p,q,opt.slot);o.draw(r,p,2)}
  else {o.discard(r,p,opt.cardId);if(n==='截糧')state(r).supply[q.id]=true;else state(r).orders[q.id]=p.id}
  mark(r,p,n,'turn',[q.id])
 }
 function heal(r,p,t,amount){if(amount>0&&p?.alive&&p!==t&&t.hero==='法正'&&ready(r,t,'償恩','round')){mark(r,t,'償恩','round',[p.id]);o.draw(r,t,1);o.draw(r,p,1)}}
 function beforeAttackDamage(r,x,p,t,n,done){
  if(n<=0||x.transfer15||x.hpLoss13||x.skillCost||x.card?.name!=='殺'||p?.hero!=='華雄'||!p.alive||p===t||p.hp<=t.hp||!ready(r,p,'悍斬')||!p.hand.length||x.boost15)return done(n);
  x.boost15=true;return o.offer(r,p,'悍斬',p.hand.map(c=>({cardId:c.id})),a=>{if(a){o.discard(r,p,a.cardId);mark(r,p,'悍斬','turn',[t.id]);n++}done(n)},false,{damage:n})
 }
 function beforeDamage(r,x,p,t,n,done){
  if(n<=0||x.hpLoss13||x.skillCost)return done(n);
  if(t.hero==='左慈'&&n>=2&&ready(r,t,'遁世','game')&&t.hand.length>=2&&!x.escape15){
   x.escape15=true;return o.offer(r,t,'遁世',t.hand.map(c=>({cardId:c.id})),a=>{if(!a)return beforeDamage(r,x,p,t,n,done);return o.offer(r,t,'遁世第二張',t.hand.filter(c=>c.id!==a.cardId).map(c=>({cardId:c.id})),b=>{if(b){o.discard(r,t,a.cardId);o.discard(r,t,b.cardId);mark(r,t,'遁世','game');n--}beforeDamage(r,x,p,t,n,done)},false,{damage:n})},false,{damage:n})
  }
  if(t.hero==='小喬'&&!x.transfer15&&!x.flower15&&ready(r,t,'花映','round')){
   x.flower15=true;const opts=t.hand.filter(red).flatMap(c=>live(r).filter(q=>q!==t).map(q=>({cardId:c.id,target:q.id})));
   if(opts.length)return o.offer(r,t,'花映',opts,a=>{if(!a)return beforeDamage(r,x,p,t,n,done);const q=target(r,a.target);o.discard(r,t,a.cardId);mark(r,t,'花映','round',[q.id]);return o.transferDamage(r,x,q,()=>{if(q.alive)o.draw(r,q,1);if(t.alive)beforeDamage(r,x,p,t,n-1,done);else done(0)})},false,{damage:n})
  }
  if(t.hero==='周泰'&&t.hp>0&&n>=t.hp&&ready(r,t,'戰魂','game')&&!x.soul15){
   x.soul15=true;return o.offer(r,t,'戰魂',[{accept:true}],a=>{if(a){mark(r,t,'戰魂','game');n=t.hp-1}done(n)},false,{damage:n})
  }
  return done(n)
 }
 function damage(r,x,p,t,n){if(n<=0||x.hpLoss13||x.skillCost)return; if(p?.alive){state(r).dealt[p.id]=true;if(!x.transfer15&&x.card?.name==='殺'){
  const order=state(r).issued[p.id];
  if(r.turn===p.id&&order&&!order.rewarded){
   order.rewarded=true;const issuer=target(r,order.source);
   if(issuer?.hero==='馬騰'){o.emit(r,issuer,'鐵騎令',[p.id]);o.draw(r,issuer,1)}
  }
  if(p.hero==='孫策'&&red(x.card)&&ready(r,p,'霸勇')){mark(r,p,'霸勇');o.draw(r,p,1)}
  if(p.hero==='馬騰'&&(p.equip.plus||p.equip.minus)&&ready(r,p,'西涼奔襲')){mark(r,p,'西涼奔襲');o.draw(r,p,1)}
 }}
  if(!x.transfer15&&x.card?.name==='殺'&&red(x.card)&&p?.alive&&p!==t&&t.hero==='華雄'&&ready(r,t,'恃勇','round')){if(p.hp<p.maxHp){mark(r,t,'恃勇','round',[p.id]);o.heal(r,t,p,1)}else state(r).used[t.id+':恃勇']=stamp(r,'round')}
 }
 function afterDamage(r,x,p,t,done){if(!x.damageAmount||x.hpLoss13||x.skillCost||x.after15)return done();x.after15=true;
  const revenge=()=>{if(t.hero==='法正'&&t.alive&&p?.alive&&p!==t&&ready(r,t,'追怨','round')){mark(r,t,'追怨','round',[p.id]);if(!p.hand.length){o.draw(r,t,1);return done()}return o.offer(r,p,'追怨',p.hand.map(c=>({cardId:c.id})),a=>{if(a)o.give(r,p,t,a.cardId);else o.draw(r,t,1);done()})}return done()};
  if(!x.transfer15&&x.card?.name==='殺'&&p?.hero==='張郃'&&p.alive&&t.alive&&ready(r,p,'破陣')&&p.hand.length&&Object.keys(t.equip).length){
   return o.offer(r,p,'破陣',p.hand.flatMap(c=>Object.keys(t.equip).map(slot=>({cardId:c.id,slot}))),a=>{if(a){o.discard(r,p,a.cardId);o.discardEquip(r,t,a.slot);mark(r,p,'破陣','turn',[t.id])}revenge()})
  }return revenge()
 }
 function dodge(r,x,t){if(!x?.realDodge15||x.damageAmount||!t?.alive||x.card?.name!=='殺')return;let n=t.hero==='周泰'&&t.hp===1?'堅毅':t.hero==='小喬'&&red(x.card)?'芳華':t.hero==='左慈'&&state(r).forms[t.id]==='guard'?'幻形·守':null;
  if(n&&ready(r,t,n,'round')){mark(r,t,n,'round');o.draw(r,t,1)}}
 return {begin,range,limit,drawModifier,end,options,available,active,heal,beforeAttackDamage,beforeDamage,damage,afterDamage,dodge};
}
function status(r,p){
 if(!r.started||r.winner||!p.alive||!Object.hasOwn(heroes,p.hero))return undefined;
 const s=state(r),active=activeNames[p.hero],once={};
 for(const n of ({姜維:['承志'],孫策:['霸王覺醒'],周泰:['戰魂'],左慈:['遁世']}[p.hero]||[]))once[n]=used(r,p,n,'game');
 return {active,activeUsed:active?used(r,p,active):undefined,once,strategy:p.hero==='姜維'&&r.turn===p.id?s.forms[p.id+':兵略']:undefined,form:p.hero==='左慈'?s.forms[p.id]:undefined};
}
// Public effects only: all entries correspond to an announced skill or public form.
function publicStatus(r,p){
 if(!r.started||r.winner||!p.alive)return [];
 const s=r.expansion15;if(!s)return [];
 const t=[];
 if(s.supply[p.id])t.push('supply');
 if(s.orders[p.id])t.push('order');
 if(r.turn===p.id&&s.issued[p.id])t.push('orderActive');
 if(p.hero==='姜維'&&r.turn===p.id&&['range','limit'].includes(s.forms[p.id+':兵略']))t.push('strategy:'+s.forms[p.id+':兵略']);
 if(p.hero==='左慈'&&['weapon','wisdom','guard'].includes(s.forms[p.id]))t.push('form:'+s.forms[p.id]);
 if(p.hero==='孫策'&&used(r,p,'霸王覺醒','game'))t.push('awakened');
 return t;
}
module.exports={heroes,prompts,state,used,create,status,publicStatus};
