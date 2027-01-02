'use strict';
const assert=require('node:assert/strict');
const {act,audit}=require('./server');
const core=require('./core')({fail:s=>{throw Error(s)},shuffle:a=>a,makeDeck:()=>[]});
const fixed=['曹操','劉備','孫權'];
let checks=0;
const test=(name,fn)=>{fn();checks++;console.log('PASS',name)};
for(let n=4;n<=8;n++)test(n+' 人：主公專屬候選保留、普通候選無重複或缺額',()=>{
 for(const random of [false,true]){
  const a=act({action:'create',name:'A',capacity:n});
  const clients=[a,...Array.from({length:n-1},(_,i)=>act({action:'join',code:a.code,name:'P'+i}))];
  const go=(p,action,extra={})=>act({action,code:a.code,secret:p.secret,...extra});
  clients.forEach(c=>go(c,'ready'));go(a,'start');
  const lord=clients.find(c=>go(c,'state').role==='主公');
  const v=go(lord,'state');assert.equal(v.offers.length,5);assert.deepEqual(v.offers.slice(0,3).map(o=>o.name),fixed);
  const h=v.offers[random?3:0].name;go(lord,'select',{hero:h});
  const offers=clients.filter(c=>c!==lord).map(c=>go(c,'state').offers);
  offers.forEach(o=>{assert.equal(o.length,3);o.forEach(k=>{assert(!fixed.includes(k.name));assert.notEqual(k.name,h)})});
  assert.equal(new Set(offers.flat().map(o=>o.name)).size,(n-1)*3);
 }
});
let id=0;
const c=(name='殺',suit='♠',extra={})=>({name,suit,rank:5,id:++id,...extra});
function fixture(hero='黃忠',n=6){
 const players=Array.from({length:n},(_,i)=>({id:'p'+i,name:'P'+i,hero:i===0?hero:'關羽',role:i===0?'主公':i===1?'忠臣':'反賊',alive:true,hp:4,maxHp:4,hand:[],equipment:{},equip:{},judge:[],skills:{}}));
 const r={players,turn:players[0].id,lord:players[0].id,phase:'play',deck:Array.from({length:30},()=>c('閃')),discard:[],logs:[]};
 core.exp.beginTurn(r,players[0]);return r;
}
function reply(r,p,a={cardId:null}){core.action(r,p,{action:'respond',...a})}
function attack(r,target,suit='♥'){
 const p=r.players[0],k=c('殺',suit);p.hand.push(k);
 core.action(r,p,{action:'play',cardId:k.id,target:target.id});
}
for(const dist of [1,2,3])test('黃忠：有效距離 '+dist+' 的穿雲觸發',()=>{
 const r=fixture(),p=r.players[0],t=r.players[dist];
 assert.equal(core.range13(r,p),2);
 if(dist===3)p.equip.weapon=c('貫石斧','♦',{slot:'weapon',range:3});
 attack(r,t);reply(r,t);
 if(dist>=2){assert.equal(r.pending?.skillName,'穿雲');reply(r,p,{accept:true});assert.equal(t.hp,2);assert(core.exp.state(r).turnFlags[p.id+':穿雲'])}
 else{assert.equal(t.hp,3);assert(!core.exp.state(r).turnFlags[p.id+':穿雲'])}
 assert.equal(r.phase,'play');
});
test('黃忠：閃避成功不觸發穿雲、同回合一次、放棄不加傷',()=>{
 let r=fixture(),p=r.players[0],t=r.players[2];let dodge=c('閃');t.hand=[dodge];attack(r,t);reply(r,t,{cardId:dodge.id});assert.equal(t.hp,4);assert.equal(r.phase,'play');assert(!core.exp.state(r).turnFlags[p.id+':穿雲']);
 r=fixture();p=r.players[0];t=r.players[2];attack(r,t);reply(r,t);reply(r,p);assert.equal(t.hp,3);assert(!core.exp.state(r).turnFlags[p.id+':穿雲']);
 r=fixture();p=r.players[0];t=r.players[2];p.equip.weapon=c('貫石斧','♦',{slot:'weapon',range:3});attack(r,t);reply(r,t);reply(r,p,{accept:true});r.used=false; // simulate an extra permitted slash in same turn, only for testing the once-per-turn flag
 attack(r,t);reply(r,t);assert.equal(r.phase,'play');assert.equal(t.hp,1);
});
test('仁王盾：普通黑殺抵消並提示，紅殺與青釭劍不受阻',()=>{
 for(const [suit,bypass,blocked] of [['♠',false,true],['♣',false,true],['♥',false,false],['♠',true,false]]){
  const r=fixture('張飛'),p=r.players[0],t=r.players[1];t.equip.armor=c('仁王盾','♣',{slot:'armor'});
  if(bypass)p.equip.weapon=c('青釭劍','♠',{slot:'weapon',range:2});
  attack(r,t,suit);
  if(blocked){assert.equal(t.hp,4);assert.equal(r.phase,'play');assert(r.logs.some(l=>l.includes('仁王盾抵消黑色殺')&&l.includes(p.name)&&l.includes(t.name)))}
  else{assert.equal(r.phase,'dodge');reply(r,t);assert.equal(t.hp,3)}
 }
});
test('五穀豐登：連營合法插入時公開牌池保留，響應後繼續',()=>{
 const r=fixture('陸遜',4),p=r.players[0],k=c('五穀豐登','♥',{trick:true});p.hand=[k];
 core.action(r,p,{action:'play',cardId:k.id});assert.equal(r.phase,'lianying');assert.equal(r.harvestPublic.cards.length,4);
 reply(r,p,{cardId:-1});assert.equal(r.phase,'harvest');
 while(r.phase==='harvest'){let q=r.players.find(q=>q.id===r.pending.actor);reply(r,q,{cardId:r.harvest.cards[0].id})}
 assert(r.harvestPublic.complete);assert.equal(r.harvestPublic.cards.filter(c=>c.pickedBy!==null).length,4);
});
console.log(checks+' priority-fix test groups passed');
