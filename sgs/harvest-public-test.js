'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),path=require('node:path');
// Test-only room access: actual API and actual deck; no production exports or mutations.
const filename=path.join(__dirname,'server.js'),m=new Module(filename,module);
m.filename=filename;m.paths=module.paths;
m._compile(fs.readFileSync(filename,'utf8')+'\nmodule.exports._rooms=rooms;',filename);
const {act,audit,expire,_rooms:rooms}=m.exports;
let checks=0;
const test=(name,fn)=>{fn();checks++;console.log('PASS',name)};
function setup(n){
 const first=act({action:'create',name:'A',capacity:n});
 const clients=[first,...Array.from({length:n-1},(_,i)=>act({action:'join',code:first.code,name:'P'+i}))];
 const go=(c,action,extra={})=>act({action,code:first.code,secret:c.secret,...extra});
 for(const c of clients)go(c,'ready');
 go(first,'start');
 let room=rooms.get(first.code);
 let lord=clients.find(c=>go(c,'state').role==='主公');
 let v=go(lord,'state');go(lord,'select',{hero:v.offers[0].name});
 for(const c of clients.filter(c=>c!==lord)){v=go(c,'state');go(c,'select',{hero:v.offers[0].name})}
 // Force a clean deterministic card context in test-only room, and preserve card conservation.
 const p=room.players.find(p=>p.id===room.turn);
 for(const q of room.players){room.deck.push(...q.hand);q.hand=[];q.hero='關羽'}
 const extract=name=>{let i=room.deck.findIndex(c=>c.name===name);assert(i>=0);return room.deck.splice(i,1)[0]};
 const harvest=extract('五穀豐登');p.hand.push(harvest);const publicCards=Array.from({length:n},()=>extract('殺'));room.deck.push(...publicCards);
 const byId=id=>clients.find(c=>go(c,'state').me===id);
 const views=()=>clients.map(c=>go(c,'state'));
 const state=()=>views()[0];
 const play=()=>go(byId(p.id),'play',{cardId:harvest.id});
 const reply=(id,cardId)=>go(byId(id),'respond',{cardId});
 return {room,p,clients,go,byId,views,state,play,reply,extract,first};
}
function publicEqual(f){
 const views=f.views();const h=views[0].harvestPublic;
 for(const v of views){assert.deepEqual(v.harvestPublic,h);assert(v.players.every(p=>!('hand'in p)&&!('secret'in p)))}
 return h;
}
for(const n of [4,6,8])test(n+' 人同步、順序、重連、已選卡與牌堆守恆',()=>{
 const f=setup(n);f.play();let h=publicEqual(f);
 assert.equal(h.cards.length,n);assert.equal(h.order[0],f.p.id);assert.equal(h.current,f.p.id);
 const order=[...h.order],all=h.cards.map(c=>c.id);
 assert.throws(()=>f.reply(order[1],all[0]),/響應/);
 for(let i=0;i<n;i++){
  const v=f.state();assert.equal(v.phase,'harvest');assert.equal(v.pending.actor,order[i]);
  if(i)assert.throws(()=>f.reply(order[i],all[0]),/公開牌/);
  f.reply(order[i],all[i]);h=publicEqual(f);
  assert.equal(h.cards.filter(c=>c.pickedBy!==null).length,i+1);
  assert.equal(h.cards[i].pickedBy,order[i]);
  assert.equal(f.go(f.byId(order[i]),'state').harvestPublic.cards[i].pickedBy,order[i]);
  assert(f.state().logs.some(l=>l.includes('獲得公開牌')&&l.includes(h.cards[i].name)));
  audit(f.first.code);
 }
 assert.equal(f.state().phase,'play');assert(h.complete);assert.equal(h.current,null);assert.equal(f.state().pool.length,0);
});
test('無懈可擊抵消一人的選牌，其他人照常、剩牌棄置',()=>{
 const f=setup(4);const q=f.room.players.find(q=>q!==f.p);const neg=f.extract('無懈可擊');q.hand.push(neg);
 f.play();let v=f.state();assert.equal(v.phase,'counter');assert.equal(v.harvestPublic.current,f.p.id);
 f.reply(q.id,neg.id);let h=publicEqual(f);assert(h.skipped.some(x=>x.id===f.p.id&&x.reason==='counter'));
 while((v=f.state()).phase==='harvest')f.reply(v.pending.actor,v.pool[0].id);
 h=publicEqual(f);assert(h.complete);assert.equal(h.cards.filter(c=>c.pickedBy===null).length,1);
 assert(f.room.discard.some(c=>c.id===h.cards.find(c=>c.pickedBy===null).id));audit(f.first.code)
});
test('超時自動選取，所有人可見',()=>{
 const f=setup(4);f.play();const first=f.state().pool[0];f.room.deadline=Date.now()-1;
 expire(f.room,true);const h=publicEqual(f);assert.equal(h.cards.find(c=>c.id===first.id).pickedBy,f.p.id);audit(f.first.code)
});
test('AI 選牌使用同一公開牌池',()=>{
 const f=setup(4);f.play();const action=m.exports.botAction(f.room,f.p,'hard');
 assert.equal(action.action,'respond');assert(f.state().pool.some(c=>c.id===action.cardId));
 f.reply(f.p.id,action.cardId);assert.equal(publicEqual(f).cards.find(c=>c.id===action.cardId).pickedBy,f.p.id);audit(f.first.code)
});
console.log(checks+' public harvest scenarios passed');
