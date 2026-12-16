const assert=require('node:assert/strict');const core=require('./core')({shuffle:x=>x,makeDeck:()=>[]});
function fixture(hero){let players=['a','b','c','d'].map((id,i)=>({id,name:id,hero:i?'張飛':hero,role:i?'反賊':'主公',alive:true,hp:4,maxHp:4,hand:[],equip:{},judge:[],skills:{}}));return {r:{players,turn:'a',phase:'play',deck:[{id:9,name:'桃'},{id:8,name:'閃'},{id:7,name:'殺'}],discard:[],logs:[]},p:players[0],q:players[1]}}
{let {r,p}=fixture('黃月英');p.hand=[{id:1,name:'無中生有',trick:true}];core.action(r,p,{action:'play',cardId:1});assert.equal(p.hand.length,3);assert(r.logs.includes('a 發動 集智'))}
{let {r,p,q}=fixture('張飛');q.hero='黃月英';p.hand=[{id:1,name:'無中生有',trick:true}];q.hand=[{id:2,name:'無懈可擊',trick:true}];core.action(r,p,{action:'play',cardId:1});core.action(r,q,{action:'respond',cardId:2});assert.equal(q.hand.length,1);assert(r.logs.includes('b 發動 集智'));assert.equal(p.hand.length,0)}
{let {r,p}=fixture('孫尚香');p.equip.weapon={id:1,name:'青釭劍',slot:'weapon'};p.hand=[{id:2,name:'麒麟弓',slot:'weapon'}];core.action(r,p,{action:'play',cardId:2});assert.equal(p.hand.length,2);assert(r.logs.includes('a 發動 梟姬'));assert.equal(p.equip.weapon.id,2)}
console.log('3 passive skill checks passed');
