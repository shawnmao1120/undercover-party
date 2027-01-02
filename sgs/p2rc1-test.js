'use strict';
const assert=require('node:assert/strict'),E=require('./ai-endgame'),{botAction,expire,act}=require('./server'),{create}=require('./p2-stats');
const core=require('./core')({fail:s=>{throw Error(s)},shuffle:a=>a,makeDeck:()=>[]});
let n=0;function test(name,fn){fn();console.log('PASS',name);n++}
const c=(id,name,extra={})=>({id,name,suit:'♣',rank:5,...extra});
function setup(hero='關羽',difficulty='normal'){
 const players=Array.from({length:4},(_,i)=>({id:String(i),name:'P'+i,hero:i?'張飛':hero,role:i===0?'主公':i===1?'反賊':i===2?'內奸':'忠臣',alive:i!==3,hp:3,maxHp:4,hand:[],equip:{},judge:[],skills:{}}));
 const [p,a,b]=players,r={players,turn:p.id,lord:p.id,phase:'play',deck:[],discard:[],logs:['P1 對 P0 使用殺','P2 對 P0 使用殺'],botDifficulty:difficulty,settings:{cards14:false},started:true};core.exp.beginTurn(r,p);
 return {r,p,a,b,players};
}
test('late AI chooses armour-bypassing weapon rather than keeping weak weapon; easy unchanged',()=>{
 const {r,p,a,b}=setup();p.hand=[c(1,'青釭劍',{slot:'weapon',range:2}),c(2,'殺')];p.equip.weapon=c(3,'雌雄雙股劍',{slot:'weapon',range:2});a.equip.armor=c(4,'八卦陣',{slot:'armor'});b.equip.armor=c(5,'仁王盾',{slot:'armor'});
 assert.equal(botAction(r,p).cardId,1);r.botDifficulty='easy';assert.notEqual(botAction(r,p).cardId,1);
});
test('late dismantle targets armor or blocking mount, does not inspect hidden hand faces/roles',()=>{
 const {r,p,a,b}=setup();p.hand=[c(1,'殺')];a.hand=[c(2,'閃'),c(3,'桃')];a.equip.armor=c(4,'八卦陣',{slot:'armor'});
 for(const q of [a,b]){q.hand=new Proxy(q.hand,{get(o,k){if(k==='length')return o.length;throw Error('hidden hand')}});Object.defineProperty(q,'role',{get(){throw Error('hidden role')}})}
 r.phase='trickpick';r.pending={actor:p.id,source:p.id,target:a.id,card:c(5,'過河拆橋')};assert.equal(botAction(r,p).slot,'armor');
 a.equip.plus=c(6,'大宛',{slot:'plus'});assert.equal(botAction(r,p).slot,'plus');
});
test('late duel avoids blind self-damage, but can challenge empty hand',()=>{
 const {r,p,a,b}=setup();p.hero='張飛';p.hand=[c(1,'決鬥',{trick:true}),c(2,'閃')];a.hand=[c(3,'殺')];b.hand=[c(4,'殺')];assert.notEqual(botAction(r,p).cardId,1);
 b.hand=[];assert.equal(botAction(r,p).cardId,1);assert.equal(botAction(r,p).target,b.id);
});
test('late discard trades surplus dodge for a legal offensive option; keeps final defence',()=>{
 const {r,p}=setup();p.hero='張飛';p.hand=[c(1,'閃'),c(2,'閃'),c(3,'閃'),c(4,'桃'),c(5,'殺')];r.phase='discard';const out=botAction(r,p);
 assert.equal(out.cardIds.length,2);assert(!out.cardIds.includes(4));assert(!out.cardIds.includes(5));assert(out.cardIds.every(x=>[1,2,3].includes(x)));
});
test('timeout discards exact excess once and ends turn, including zero-excess recovery',()=>{
 for(const extra of [3,0]){
  const {r,p}=setup();r.phase='discard';r.deadline=Date.now()-1;p.hp=3;p.hand=Array.from({length:3+extra},(_,i)=>c(100+i,'閃'));r.deck=[c(200,'殺'),c(201,'桃')];
  assert(expire(r));assert.equal(p.hand.length,3);assert.notEqual(r.turn,p.id);
 }
});
test('duration buckets contain only settled matches, no duplicates, no private data',()=>{
 let now=0;const b=create(()=>now),p={role:'主公',offers:['甲']},r={players:[p]};
 for(const [i,m] of [10,15,30,60].entries()){
  r.matchId='secret'+i;r.winner=null;b.begin(r);b.select(r,p,'甲',true);now+=m*60000;
  assert.equal(b.snapshot(['甲']).completedMatches,i);r.winner='主公與忠臣';assert(b.finish(r));assert(!b.finish(r));
 }
 const x=b.snapshot(['甲']);assert.deepEqual(x.duration,{under15:1,from15to30:1,from30to60:1,over60:1});assert(!JSON.stringify(x).includes('secret'));assert.equal(act({action:'balanceStats'}).version,'V2.0.3 Final');
});
console.log(n+' RC 1 scenarios passed');
