const assert=require('node:assert/strict');
const core=require('./core')({fail:s=>{throw Error(s)},shuffle:x=>x,makeDeck:()=>[]});
function fixture(hero){const mk=(id,hero,role)=>({id,name:id,hero,role,alive:true,hp:2,maxHp:4,hand:[],equip:{},judge:[],skills:{}});let p=mk('a',hero,'主公'),q=mk('b','張飛','反賊'),t=mk('c','諸葛亮','忠臣');p.hand=[1,2,3,4].map(id=>({id,name:'殺',suit:'♠'}));let r={players:[p,q,t],turn:'a',phase:'play',pending:null,deck:[5,6,7,8].map(id=>({id,name:'閃'})),discard:[],logs:[]};let use=(skill,cardIds=[],target='b',victim='c')=>core.action(r,p,{action:'skill',skill,cardIds,target,victim});return {r,p,q,t,use}}
{let {p,q,use}=fixture('劉備');use('仁德',[1]);use('仁德',[2]);assert.equal(p.hp,3);use('仁德',[3,4]);assert.equal(p.hp,3);assert.equal(q.hand.length,4)}
{let {p,use}=fixture('孫權');use('制衡',[1,2]);assert.equal(p.hand.length,4);assert.throws(()=>use('制衡',[3]));}
{let {p,use}=fixture('黃蓋');use('苦肉');assert.equal(p.hp,1);assert.equal(p.hand.length,6)}
{let {q,use}=fixture('華佗');use('青囊',[1]);assert.equal(q.hp,3);assert.throws(()=>use('青囊',[2]));}
{let {p,q,use}=fixture('孫尚香');use('結姻',[1,2]);assert.equal(p.hp,3);assert.equal(q.hp,3);assert.throws(()=>use('結姻',[3,4]));}
{let {r,p,t,use}=fixture('貂蟬');assert.throws(()=>use('離間',[1]),/離間目標/);assert.equal(p.hand.length,4);assert.equal(r.phase,'play');t.hand.push({id:9,name:'閃'});use('離間',[1]);assert.equal(r.phase,'duel');assert.equal(r.pending.actor,'c');assert.equal(p.hand.length,3);}
console.log('6 active skill scenarios passed');
