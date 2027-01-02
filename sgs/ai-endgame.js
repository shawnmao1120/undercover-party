'use strict';
// RC1: late-game decisions only. Own cards and public opponent counts,
// HP, equipment, judgement and inferred alliances; never inspect hidden cards/roles.
const active=(r,live)=>r.botDifficulty!=='easy'&&live.length<=3;
const armour={八卦陣:6.5,仁王盾:5.6,玄龍戰甲:6,寒鐵護心:5.2};
const offensiveTricks=new Set(['過河拆橋','順手牽羊','樂不思蜀','決鬥','南蠻入侵','萬箭齊發','斷糧奇襲','封關令','十面埋伏','烈焰箭雨','破陣令']);
const isSlash=(p,c)=>c.name==='殺'||p.hero==='關羽'&&['♥','♦'].includes(c.suit)||p.hero==='趙雲'&&c.name==='閃';
function weaponScore(r,p,c,foes,core){
 if(!c)return 0;
 const slashes=p.hand.filter(k=>isSlash(p,k)).length,range=core.range13(r,p,c.range||1);
 const reach=foes.filter(q=>!(q.hero==='諸葛亮'&&!q.hand.length)&&core.dist12(r,p,q)<=range+(core.exp.bypassDistance(r,p)?99:0));
 let s=3+reach.length*3+(c.range||1)*.3;
 if(c.name==='青釭劍')s+=reach.filter(q=>q.equip?.armor).length*4;
 if(c.name==='諸葛連弩'&&p.hero!=='張飛')s+=Math.min(3,Math.max(0,slashes-1))*3;
 if(c.name==='貫石斧'&&p.hand.length>=3)s+=reach.some(q=>q.hp<=2)?3:1;
 if(c.name==='丈八蛇矛'&&!slashes&&p.hand.length>=3)s+=2.5;
 if(c.name==='青龍偃月刀'&&slashes>=2)s+=1.5;
 if(c.name==='麒麟弓'&&reach.some(q=>q.equip?.plus||q.equip?.minus))s+=2;
 if(c.name==='赤鳳弓'||c.name==='雷霆戰戟')s+=1.3;
 return s;
}
function upgrade(r,p,foes,core){
 if(!foes.length)return null;
 let best=null;
 for(const c of p.hand){
  if(!['weapon','armor'].includes(c.slot)||!p.equip[c.slot])continue;
  const old=p.equip[c.slot],score=k=>k.slot==='weapon'?weaponScore(r,p,k,foes,core):(armour[k.name]||4)-(k.name==='八卦陣'&&foes.some(q=>q.equip?.weapon?.name==='青釭劍')?3:0);
  const gain=score(c)-score(old);
  // Strict improvement; no swapping equivalent mounts or animation loops.
  if(gain>=1.5&&(!best||gain>best.gain))best={card:c,gain};
 }
 return best?.card||null;
}
function trickSlot(r,p,t,{core,enemy}){
 const eq=t.equip||{},judge=t.judge||[];
 if(!enemy(t)&&judge.length)return {slot:'judge',judgeId:judge[0].id};
 const opts=[];const add=(slot,score)=>{if(eq[slot])opts.push({slot,score})};
 let canReach=core.legal(r,p,t.id),slash=p.hand.some(c=>isSlash(p,c));
 add('armor',p.equip?.weapon?.name==='青釭劍'?3:slash&&canReach?10:7);
 add('plus',!canReach&&core.dist12(r,p,t)<=core.range13(r,p)+1?11:5.5);
 add('weapon',eq.weapon?.name==='諸葛連弩'?9:eq.weapon?.name==='青釭劍'&&p.equip?.armor?9:5);
 add('minus',4);
 if(t.hero==='孫尚香'||t.hero==='凌統')for(const o of opts)o.score-=3;
 if(t.hand.length)opts.push({slot:'hand',score:t.hand.length<=1?8:4});
 if(judge.length)opts.push({slot:'judge',judgeId:judge[0].id,score:-4});
 const best=opts.sort((a,b)=>b.score-a.score)[0];
 return best?{slot:best.slot,...(best.judgeId!==undefined?{judgeId:best.judgeId}:{})}:null;
}
function duelTarget(p,foes){
 const slashes=p.hand.filter(c=>isSlash(p,c)).length;
 return [...foes].filter(q=>!(q.hero==='諸葛亮'&&!q.hand.length)&&
  (q.hand.length===0||slashes>0&&(p.hp>2||q.hand.length<=slashes+1)))
 .sort((a,b)=>(a.hand.length-b.hand.length)*2+a.hp-b.hp)[0];
}
function discardOrder(p,base){
 if(p.hp<=2)return [...p.hand].sort((a,b)=>base(a)-base(b));
 const keep=new Set(),rank=pred=>{
  const c=p.hand.filter(pred).sort((a,b)=>base(b)-base(a))[0];if(c)keep.add(c);
 };
 rank(c=>c.name==='閃');rank(c=>c.name==='桃');rank(c=>isSlash(p,c));
 const score=c=>base(c)+(keep.has(c)?3:0)+(offensiveTricks.has(c.name)?2:0)-(c.name==='閃'&&!keep.has(c)?3:0);
 return [...p.hand].sort((a,b)=>score(a)-score(b));
}
module.exports={active,upgrade,trickSlot,duelTarget,discardOrder};
