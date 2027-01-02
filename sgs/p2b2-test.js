'use strict';
const assert=require('node:assert/strict'),draft=require('./ai-draft'),AI13=require('./ai13');
const {botAction,act}=require('./server');
const core=require('./core')({fail:s=>{throw Error(s)},shuffle:a=>a,makeDeck:()=>[]});
const roster={華佗:[3],張飛:[4],孫權:[4],曹操:[4],劉備:[4]};
let n=0;function test(name,fn){fn();console.log('PASS',name);n++}
const c=(id,name,suit='♣')=>({id,name,suit,rank:5});
function setup(hero,role='忠臣'){
 const players=Array.from({length:5},(_,i)=>({id:String(i),name:'P'+i,hero:i?'關羽':hero,role:i===0?role:i===1?'主公':'反賊',alive:true,hp:3,maxHp:4,hand:[],equip:{},judge:[],skills:{}}));
 const [p,l,a,b,t]=players,r={players,turn:p.id,lord:l.id,phase:'play',deck:[],discard:[],logs:['P2 對 P1 使用殺','P3 對 P1 使用殺','P4 對 P1 使用殺'],botDifficulty:'normal',settings:{cards14:false},started:true};core.exp.beginTurn(r,p);
 return {r,p,l,a,b,t,players};
}
test('easy can pick all candidates, no first-offer bias',()=>{
 const offers=['華佗','張飛','孫權'];
 assert.equal(draft.choose(offers,'主公','easy',5,roster,()=>0),'華佗');
 assert.equal(draft.choose(offers,'主公','easy',5,roster,n=>n-1),'孫權');
 assert.deepEqual(draft.weights(offers,'主公','easy',5,roster).map(x=>x.weight),[10,10,10]);
});
test('own role adjusts draft probability without excluding offered heroes',()=>{
 const offers=['華佗','張飛','孫權'],map=(r,d)=>Object.fromEntries(draft.weights(offers,r,d,6,roster).map(x=>[x.hero,x.weight]));
 assert(map('忠臣','normal').華佗>map('忠臣','normal').張飛);
 assert(map('反賊','hard').張飛>map('反賊','hard').華佗);
 assert(map('內奸','normal').孫權>map('內奸','normal').張飛);
 for(const role of ['主公','忠臣','反賊','內奸'])for(const d of ['easy','normal','hard']){
  const s=new Set();const total=draft.weights(offers,role,d,6,roster).reduce((n,x)=>n+x.weight,0);
  for(let i=0;i<total;i++)s.add(draft.choose(offers,role,d,6,roster,()=>i));
  assert.deepEqual(s,new Set(offers));
 }
 assert.equal(draft.choose(['未知','孫權'],'主公','normal',7,roster,()=>0),'孫權');
});
test('normal Diao Chan uses cheap duel between inferred opponents, never receives hidden roles/hands',()=>{
 const {r,p,l,a,b,t}=setup('貂蟬');p.hp=3;p.hand=[c(1,'閃電'),c(2,'閃')];a.hp=1;b.hand=[c(3,'殺'),c(4,'桃')];
 for(const q of [l,a,b,t]){q.hand=new Proxy(q.hand,{get(o,k){if(k==='length')return o.length;throw Error('private hand')}});Object.defineProperty(q,'role',{get(){throw Error('hidden role')}})}
 const out=botAction(r,p);assert.equal(out.skill,'離間');assert.equal(out.victim,a.id);assert.notEqual(out.target,l.id);assert.equal(out.cardIds[0],1);
});
test('normal Sun Shangxiang heals endangered ally using cheap cards',()=>{
 const {r,p,l}=setup('孫尚香');p.hp=2;l.hp=1;p.hand=[c(1,'閃電'),c(2,'過河拆橋'),c(3,'閃')];
 const out=botAction(r,p);assert.equal(out.skill,'結姻');assert.equal(out.target,l.id);assert.deepEqual(out.cardIds,[1,2]);
});
test('Jia Xu can spend stranded Slash on empty-hand opponent, preserves Peach',()=>{
 const {r,p,a,b,t}=setup('賈詡');p.hp=3;p.hand=[c(1,'殺'),c(2,'桃','♥')];a.hp=3;b.hp=1;t.hp=4;r.used=true;
 const affinity=q=>q===p?10:-4,ally=q=>q===p,enemy=q=>q!==p,value=k=>k.name==='桃'?10:k.name==='殺'?4:2;
 const out=AI13.makePolicy(r,p,{difficulty:'normal',live:r.players,affinity,ally,enemy,core,available:['亂策'],value}).active();
 assert.equal(out.skill,'亂策');assert.deepEqual(out.cardIds,[1]);assert.deepEqual(out.targets,[b.id]);
});
test('version endpoint stays aggregate',()=>{const s=act({action:'balanceStats'});assert.equal(s.version,'V2.0.3 Final');assert.equal(s.completedMatches,0);assert(s.heroes.length>=50);assert(!Object.hasOwn(s,'players'))});
console.log(n+' Beta 2 scenarios passed');
