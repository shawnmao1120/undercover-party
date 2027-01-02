'use strict';
const assert=require('node:assert/strict');
const {create}=require('./p2-stats');
const {botAction,botRelations,act}=require('./server');
const AI=require('./ai15'),AI13=require('./ai13');
const core=require('./core')({fail:s=>{throw Error(s)},shuffle:a=>a,makeDeck:()=>[]});
let n=0;function test(name,fn){fn();console.log('PASS',name);n++}
const card=(id,name,suit='♣',extra={})=>({id,name,suit,rank:4,...extra});
function setup(hero,role='忠臣'){
 const players=Array.from({length:5},(_,i)=>({id:String(i),name:'P'+i,hero:i?'關羽':hero,role:i?i===1?'主公':'反賊':role,heroName:hero,alive:true,hp:3,maxHp:4,hand:[],equip:{},judge:[],skills:{}}));
 const [p,l,a,b,t]=players,r={players,turn:p.id,lord:l.id,phase:'play',deck:[],discard:[],logs:['P4 對 P1 使用殺'],botDifficulty:'normal',settings:{cards14:false},started:true};core.exp.beginTurn(r,p);
 return {r,p,l,a,b,t,players};
}
test('stats exclude live games, deduplicate settlement, split manual/automatic and role',()=>{
 const b=create(()=>100),r={matchId:'secretMatch',players:[]};
 const a={role:'主公',offers:['張角','曹操'],name:'alice',secret:'private'},c={role:'反賊',offers:['張角','龐統'],bot:true};
 b.select(r,a,'張角',true);b.select(r,a,'曹操',true);b.select(r,c,'龐統',true);
 assert.equal(b.snapshot(['張角']).completedMatches,0);assert(!b.finish(r));r.winner='主公與忠臣';assert(b.finish(r));assert(!b.finish(r));
 let x=b.snapshot(['張角','曹操','龐統']);assert.equal(x.completedMatches,1);assert.deepEqual(x.selected,{manual:1,automatic:1});assert.deepEqual(x.heroes[0].manual.主公,{offered:1,picked:1,wins:1});assert.deepEqual(x.heroes[0].automatic.反賊,{offered:1,picked:0,wins:0});
 assert(!JSON.stringify(x).includes('alice'));assert(!JSON.stringify(x).includes('secretMatch'));assert(!JSON.stringify(x).includes('private'));
 r.matchId='other';r.winner=null;b.select(r,a,'曹操',true);assert.equal(b.snapshot(['曹操']).completedMatches,1);r.winner='反賊';b.finish(r);assert.equal(b.snapshot(['曹操']).heroes[0].manual.主公.picked,1);
});
test('stats endpoint lists all available heroes with zero baseline, no room credential required',()=>{
 const x=act({action:'balanceStats'});assert.equal(x.version,'V2.0.3 Final');assert(x.heroes.length>=50);assert(x.heroes.every(h=>h.manual&&h.automatic));assert(!Object.hasOwn(x,'players'));
});
test('Ma Teng uses cheap riding order even without additional range if credible attack',()=>{
 const {r,p,l,t,players}=setup('馬騰');p.hp=4;p.hand=[card(1,'樂不思蜀'),card(2,'閃'),card(3,'桃','♥')];l.hand=[card(4,'殺'),card(5,'閃')];l.equip.weapon=card(6,'麒麟弓','♥',{slot:'weapon',range:5});t.hp=2;
 const affinity=q=>q===p||q===l?5:-5,ally=q=>affinity(q)>0,enemy=q=>q!==p&&!ally(q),value=k=>({桃:10,閃:7,殺:4}[k.name]||2);
 const o=AI.makePolicy(r,p,{difficulty:'normal',live:players,affinity,ally,enemy,core,value}).active();assert.equal(o.skill,'鐵騎令');assert.equal(o.target,l.id);assert.equal(o.cardId,1);
});
test('Pang Tong uses rebirth instead of a lone peach, preserves larger valuable hand with peach',()=>{
 const {r,p,players}=setup('龐統');p.hp=0;r.phase='exp12';r.pending={skillName:'浴火',expOptions12:[{accept:true}]};
 const affinity=q=>q===p?5:-5,ally=q=>affinity(q)>0,enemy=q=>q!==p&&!ally(q),value=k=>({桃:10,閃:7,殺:4}[k.name]||2);
 const policy=()=>AI13.makePolicy(r,p,{difficulty:'normal',live:players,affinity,ally,enemy,core,available:[],value});
 p.hand=[card(1,'桃','♥')];assert(policy().respond().accept);
 p.hand.push(card(2,'閃'),card(3,'無中生有'));assert.equal(policy().respond().cardId,null);
});
test('Ma Teng heals before paying optional orders',()=>{
 const {r,p,l}=setup('馬騰');p.hp=2;p.hand=[card(1,'桃','♥'),card(2,'樂不思蜀'),card(3,'閃')];l.hand=[card(5,'殺'),card(6,'閃')];const o=botAction(r,p);assert.equal(o.action,'play');assert.equal(o.cardId,1);
});
test('normal AI harvest scores scarce defense over low utility card; easy original selection',()=>{
 const {r,p}=setup('張飛');p.hp=2;r.phase='harvest';r.harvest={cards:[card(1,'樂不思蜀'),card(2,'閃')]};assert.equal(botAction(r,p).cardId,2);r.botDifficulty='easy';assert.equal(botAction(r,p).cardId,1);
});
test('renegade will not attack living lord while others survive, rebel prefers lord',()=>{
 const {r,p,l,t,players}=setup('張飛','內奸');p.hand=[card(1,'殺')];p.equip.weapon=card(2,'麒麟弓','♥',{slot:'weapon',range:5});l.hp=1;t.hp=2;assert.notEqual(botAction(r,p).target,l.id);p.role='反賊';assert.equal(botAction(r,p).target,l.id);
 for(const q of players.filter(q=>q!==p)){const cards=q.hand;q.hand=new Proxy(cards,{get(a,k){if(k==='length')return a.length;throw Error('hidden hand')}});Object.defineProperty(q,'role',{get(){throw Error('hidden role')}})}
 assert.equal(typeof botRelations(r,p).affinity(t),'number');assert.equal(botAction(r,p).target,l.id);
});
console.log(n+' Alpha 2 scenarios passed');
