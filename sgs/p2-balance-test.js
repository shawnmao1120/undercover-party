'use strict';
const assert=require('node:assert/strict'),R=require('./expansion15');
const core=require('./core')({fail:s=>{throw Error(s)},shuffle:a=>a,makeDeck:()=>[]});
let id=0,count=0;
const card=(name='閃',suit='♥',extra={})=>({id:++id,name,suit,rank:5,...extra});
function setup(heroes,turn=0){
 const ps=heroes.map((hero,i)=>({id:String(i),name:hero,hero,role:['主公','反賊','忠臣','內奸'][i],alive:true,hp:4,maxHp:4,hand:[],equip:{},judge:[],skills:{}}));
 const r={players:ps,turn:String(turn),lord:'0',phase:'play',settings:{cards14:false},deck:Array.from({length:90},()=>card()),discard:[],logs:[]};
 core.exp.beginTurn(r,ps[turn],false);return [r,...ps];
}
function act(r,p,a){return core.action(r,p,a)}
function skill(r,p,n,a){return act(r,p,{action:'skill',skill:n,...a})}
function resp(r,p,a={cardId:null}){return act(r,p,{action:'respond',...a})}
function end(r,p){return act(r,p,{action:'end'})}
function slash(r,p,q,suit='♥'){const k=card('殺',suit);p.hand.push(k);act(r,p,{action:'play',cardId:k.id,target:q.id})}
function test(n,f){f();console.log('PASS',n);count++}
function stateCardCount(r){return [...r.deck,...r.discard,...r.players.flatMap(p=>[...p.hand,...Object.values(p.equip),...p.judge]),...(r.attackCards||[])].map(c=>c.id)}
test('曹仁・整軍只在零手牌時補牌，鎮關仍正常',()=>{
 let[r,p,q]=setup(['曹仁','關羽','孫權','張飛']);p.hand=[card()];end(r,p);assert.equal(p.hand.length,1);
 [r,p,q]=setup(['曹仁','關羽','孫權','張飛']);end(r,p);assert.equal(p.hand.length,1);slash(r,q,p);assert.equal(r.pending.skillName,'鎮關');resp(r,p,{cardId:p.hand[0].id});assert.equal(p.hp,4);
});
test('張角・紅判補二、黑判原效果、同回合不能重複',()=>{
 let[r,p,q]=setup(['張角','關羽','孫權','張飛']);const k=card('殺','♣');p.hand=[k];q.hand=[card()];r.deck.push(card('桃','♦'));
 skill(r,p,'天兆',{cardIds:[k.id],target:q.id});assert.equal(p.hand.length,2);assert.equal(q.hand.length,1);assert.throws(()=>skill(r,p,'天兆',{cardIds:[p.hand[0].id],target:q.id}));
 [r,p,q]=setup(['張角','關羽','孫權','張飛']);p.hand=[card('殺','♣')];q.hand=[card()];r.deck.push(card('桃','♣'));
 skill(r,p,'天兆',{cardIds:[p.hand[0].id],target:q.id});assert.equal(r.pending.skillName,'天兆棄牌');resp(r,q,{cardId:q.hand[0].id});assert.equal(p.hand.length,0);assert.equal(q.hand.length,0);
});
test('龐統・浴火棄全部手牌後復活摸三，每局只一次',()=>{
 let[r,p,q]=setup(['張飛','龐統','孫權','劉備']);q.hp=1;q.hand=[card('桃'),card('閃')];const old=[...q.hand];
 slash(r,p,q);resp(r,q);assert.equal(r.pending.skillName,'浴火');resp(r,q,{accept:true});
 assert.equal(q.hp,1);assert.equal(q.hand.length,3);assert(old.every(c=>r.discard.includes(c)));assert(core.ex13.used(r,q,'浴火','game'));
 slash(r,p,q);resp(r,q);assert.equal(r.phase,'rescue');assert.notEqual(r.pending.skillName,'浴火');
});
for(const [hero,n] of [['袁紹','號軍'],['賈詡','亂策']]){
 test(n+'・單挑一張手牌一個目標，錯誤代價不扣牌',()=>{
  let[r,p,q,t,u]=setup([hero,'關羽','孫權','張飛']);t.alive=u.alive=false;p.hand=[card(),card()];const ids=p.hand.map(c=>c.id);
  for(const a of [{cardIds:ids,targets:[q.id]},{cardIds:[ids[0]],targets:[p.id]},{cardIds:[ids[0]],targets:[q.id,q.id]},{cardIds:[ids[0]],targets:[]}])assert.throws(()=>skill(r,p,n,a));
  assert.deepEqual(p.hand.map(c=>c.id),ids);
  skill(r,p,n,{cardIds:[ids[0]],targets:[q.id]});if(n==='號軍')resp(r,q);
  assert.equal(q.hp,3);assert.equal(p.hand.length,1);assert.equal(r.phase,'play');assert.throws(()=>skill(r,p,n,{cardIds:[ids[1]],targets:[q.id]}));
 });
 test(n+'・兩目標仍消耗兩張，依序結算',()=>{
  let[r,p,q,t]=setup([hero,'關羽','孫權','張飛']);p.hand=[card(),card()];q.hand=[card()];t.hand=[card()];
  const ids=p.hand.map(c=>c.id),qid=q.hand[0].id,tid=t.hand[0].id;
  assert.throws(()=>skill(r,p,n,{cardIds:[ids[0]],targets:[q.id,t.id]}));
  assert.throws(()=>skill(r,p,n,{cardIds:ids,targets:[q.id,q.id]}));
  skill(r,p,n,{cardIds:ids,targets:[q.id,t.id]});assert.equal(r.pending.actor,q.id);resp(r,q,{cardId:qid});assert.equal(r.pending.actor,t.id);resp(r,t,{cardId:tid});
  assert.equal(r.phase,'play');assert.equal(q.hand.length,0);assert.equal(t.hand.length,0);assert.equal(p.hand.length,n==='號軍'?2:0);
 });
}
test('太史慈・破兵首次成功摸一，再次拆裝不摸；維持不造成傷害',()=>{
 let[r,p,q]=setup(['太史慈','關羽','孫權','張飛']);p.equip.weapon=card('諸葛連弩','♣',{slot:'weapon',range:1});q.equip.weapon=card('青釭劍','♠',{slot:'weapon',range:2});q.equip.armor=card('八卦陣','♠',{slot:'armor'});
 slash(r,p,q);resp(r,q);assert.equal(r.pending.skillName,'破兵');resp(r,p,{slot:'weapon'});assert.equal(p.hand.length,1);assert.equal(q.hp,4);assert(!q.equip.weapon);
 slash(r,p,q);resp(r,q);resp(r,p,{slot:'armor'});assert.equal(p.hand.length,1);assert.equal(q.hp,4);assert(!q.equip.armor);
 const ids=stateCardCount(r);assert.equal(ids.length,new Set(ids).size);
});
test('太史慈・放棄破兵仍造成傷害，無額外摸牌',()=>{
 let[r,p,q]=setup(['太史慈','關羽','孫權','張飛']);q.equip.weapon=card('青釭劍','♠',{slot:'weapon',range:2});slash(r,p,q);resp(r,q);resp(r,p);assert.equal(q.hp,3);assert.equal(p.hand.length,0);assert(q.equip.weapon);
});
test('馬岱・封路僅增加對方至馬岱的距離，下回合開始清除',()=>{
 let[r,p,q,t,u]=setup(['馬岱','關羽','孫權','張飛']);p.hand=[card('閃','♣')];assert.equal(core.dist12(r,p,q),1);assert.equal(core.dist12(r,q,p),1);
 skill(r,p,'封路',{cardIds:[p.hand[0].id],target:q.id});assert.equal(core.dist12(r,p,q),1);assert.equal(core.dist12(r,q,p),2);assert.equal(core.dist12(r,t,p),2);assert(core.legal(r,p,q.id));
 end(r,p);assert.equal(core.legal(r,q,p.id),false);end(r,q);end(r,t);end(r,u);assert.equal(core.dist12(r,q,p),1);
});
test('馬騰・騎令僅在受令者下回合殺造成傷害時補牌一次，距離持續',()=>{
 let[r,p,q,t]=setup(['馬騰','關羽','孫權','張飛']);p.hand=[card()];q.equip.weapon=card('諸葛連弩','♣',{slot:'weapon',range:1});
 skill(r,p,'鐵騎令',{target:q.id,cardId:p.hand[0].id});assert.equal(p.hand.length,0);assert.equal(core.range13(r,q),1);
 end(r,p);assert.equal(core.range13(r,q),2);slash(r,q,t);t.hand.push(card());resp(r,t,{cardId:t.hand[0].id});assert.equal(p.hand.length,0);
 slash(r,q,t);resp(r,t);assert.equal(t.hp,3);assert.equal(p.hand.length,1);assert.equal(core.range13(r,q),2);
 slash(r,q,t);resp(r,t);assert.equal(t.hp,2);assert.equal(p.hand.length,1);
 end(r,q);assert.equal(core.range13(r,q),1);
});
test('馬騰・未造成傷害、非殺傷害、死亡發令者均不摸牌',()=>{
 let[r,p,q,t]=setup(['馬騰','關羽','孫權','張飛']);p.hand=[card()];skill(r,p,'鐵騎令',{target:q.id,cardId:p.hand[0].id});end(r,p);
 const before=q.hand.length;core.ex15.damage(r,{card:{name:'決鬥'}},q,t,1);assert.equal(p.hand.length,0);
 core.ex15.damage(r,{card:{name:'殺'}},q,t,0);assert.equal(p.hand.length,0);assert.equal(q.hand.length,before);
 p.alive=false;core.ex15.damage(r,{card:{name:'殺'}},q,t,1);assert.equal(p.hand.length,0);
});
test('AI・袁紹剩一張手牌仍可選擇一名敵人',()=>{
 let[r,p,q,t,u]=setup(['袁紹','關羽','孫權','張飛']);t.alive=u.alive=false;p.hand=[card('閃電','♠')];const out=core.exp.propose(r,p,'play',{difficulty:'normal',ally:()=>false,value:()=>1});assert.deepEqual(out,{skill:'號軍',cardIds:[p.hand[0].id],targets:[q.id]});
});
console.log(count+' P2 balance scenarios passed');
