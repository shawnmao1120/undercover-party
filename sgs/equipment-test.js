const assert=require('node:assert/strict');const core=require('./core')({fail:s=>{throw Error(s)},shuffle:x=>x,makeDeck:()=>[]});
function fixture(){let players=Array.from({length:4},(_,i)=>({id:String(i),name:String(i),hero:'張飛',role:i?'反賊':'主公',alive:true,hp:4,maxHp:4,hand:[],equip:{},judge:[],skills:{}}));let [p,q,t,u]=players;p.hero='關羽';p.hand=[{id:1,name:'殺',suit:'♠'},{id:2,name:'殺',suit:'♥'}];return {r:{players,turn:p.id,phase:'play',deck:[],discard:[],logs:[],used:false},p,q,t,u}}
let n=0;function test(fn){fn();n++}function play(r,p,q){core.action(r,p,{action:'play',cardId:1,target:q.id})}
test(()=>{let {r,p,q}=fixture();q.equip.armor={name:'仁王盾'};play(r,p,q);assert.equal(r.phase,'play');assert.equal(q.hp,4)});
test(()=>{let {r,p,q}=fixture();p.equip.weapon={name:'青釭劍',range:2};q.equip.armor={name:'仁王盾'};play(r,p,q);assert.equal(r.phase,'dodge');core.action(r,q,{action:'respond',cardId:null});assert.equal(q.hp,3)});
test(()=>{let {r,p,q}=fixture();p.equip.weapon={name:'青釭劍',range:2};q.equip.armor={name:'八卦陣'};play(r,p,q);assert.throws(()=>core.action(r,q,{action:'respond',armor:true}),/不可發動/)});
test(()=>{let {r,p,t}=fixture();assert.throws(()=>play(r,p,t),/無效攻擊目標/);p.equip.minus={name:'赤兔'};play(r,p,t);assert.equal(r.phase,'dodge')});
test(()=>{let {r,p,q}=fixture();q.equip.plus={name:'的盧'};assert.throws(()=>play(r,p,q),/無效攻擊目標/);p.equip.weapon={name:'青釭劍',range:2};play(r,p,q);assert.equal(r.phase,'dodge')});
test(()=>{let {r,p,q}=fixture();p.equip.weapon={name:'青龍偃月刀',range:3};q.hand=[{id:3,name:'閃'}];play(r,p,q);core.action(r,q,{action:'respond',cardId:3});assert.equal(r.phase,'follow');delete p.equip.weapon;assert.throws(()=>core.action(r,p,{action:'respond',cardId:2}),/不可追殺/);assert.equal(p.hand.length,1)});
console.log(n+' equipment checks passed');
