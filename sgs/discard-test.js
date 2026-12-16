const assert=require('node:assert/strict');const core=require('./core')({fail:s=>{throw Error(s)},shuffle:x=>x,makeDeck:()=>[]});
function fixture(){let p={id:'a',name:'A',hero:'關羽',role:'主公',alive:true,hp:1,maxHp:4,hand:[1,2,3].map(id=>({id,name:'殺',suit:'♠'})),equip:{},judge:[],skills:{}},q={id:'b',name:'B',hero:'張飛',role:'反賊',alive:true,hp:4,hand:[],equip:{},judge:[],skills:{}};return {p,r:{players:[p,q],turn:'a',phase:'discard',deck:[],discard:[],logs:[]}}}
for(let ids of [[1],[1,1],[1,99],[1,2,3]]){let {p,r}=fixture();assert.throws(()=>core.action(r,p,{action:'discard',cardIds:ids}));assert.equal(p.hand.length,3);assert.equal(r.turn,'a')}
{let {p,r}=fixture();core.action(r,p,{action:'discard',cardIds:[1,2]});assert.deepEqual(p.hand.map(c=>c.id),[3]);assert.equal(r.turn,'b')}
{let {p,r}=fixture();core.action(r,p,{action:'discard',cardId:1});assert.equal(p.hand.length,2);assert.equal(r.phase,'discard')}
console.log('6 discard checks passed');
