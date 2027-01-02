const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const html=fs.readFileSync(path.resolve(__dirname,'../../lobby.html'),'utf8');
const begin=html.indexOf('function spaceWolvesVisible116()'),end=html.indexOf('function render(){',begin);
const calls=[];let opened,redirect;
function element(tag,text='',cls=''){return {tag,textContent:text,className:cls,dataset:{},style:{},children:[],disabled:false,setAttribute(){},append(...items){this.children.push(...items)},replaceChildren(){this.children=[]},add(item){this.children.push(item)}}}
const waiting=element('section');
const s={view:'全部',query:'',spaceWolvesEnabled116:true,spaceWolvesPublic116:true,availableOnly116:false,keys:[],norm116:x=>String(x||'').toLowerCase().trim(),document:{createElement:element},window:{open:(...x)=>opened=x,top:{location:{assign:x=>redirect=x}}},clearTimeout(){},$:id=>id==='swWait114'?waiting:null,node:element,avatar7:()=>element('span'),Option:function(t,v){this.text=t;this.value=v},crypto:require('node:crypto').webcrypto};
vm.createContext(s);vm.runInContext(html.slice(begin,end),s);
assert(s.spaceWolvesVisible116());let card=s.spaceWolvesCard116();card.children[1].onclick();assert.deepEqual(opened,['/space-wolves-remake-beta1/','_blank','noopener']);
const a=html.indexOf('let swListBusy114=false'),b=html.indexOf("fetch('/space-wolves-remake-beta1/availability'",a);
assert(a>0&&b>a);vm.runInContext(html.slice(a,b),s);s.swLaunch114();assert.equal(redirect,'/space-wolves-remake-beta1/?pw-room=1');
assert(html.includes("swSessionKey114='spaceWolfRoom-remake-beta1'"));assert(html.includes("mapVersion:'remake-beta1'"));
const host={id:'host',name:'Host',avatar:null,host:true,bot:false,ready:true,online:true},guest={id:'guest',name:'Guest',avatar:null,host:false,bot:false,ready:true,online:true},room={code:'ABCDEF',capacity:8,roster:[host,guest],settings:{difficulty:'normal',wolves:0,discuss:25,vote:25,kill:25},rules:{advanced:false,events:false},expert:false,mobility:false,quickSignals:false};
s.state={room,me:host};s.actions=calls;vm.runInContext('swState114=state;swAct114=(...a)=>actions.push(a);swPaintWait114()',s);
const flat=e=>[e,...(e.children||[]).flatMap(flat)];
let btn=flat(waiting).find(x=>x.textContent==='一鍵補滿電腦（6）');assert(btn&&!btn.disabled);btn.onclick();assert.deepEqual(Array.from(calls[0]),['fillBots']);
s.state={room:{...room,roster:[host,guest,...Array.from({length:6},(_,i)=>({id:'bot'+i,name:'AI',bot:true,ready:true,online:true}))]},me:host};vm.runInContext("swState114=state;swWaitSig114='';swPaintWait114()",s);btn=flat(waiting).find(x=>x.textContent==='席位已滿');assert(btn?.disabled);
s.state={room,me:guest};vm.runInContext("swState114=state;swWaitSig114='';swPaintWait114()",s);assert(!flat(waiting).some(x=>(x.textContent||"").includes('補滿電腦')));
console.log('PASS native lobby card, route, session handoff, host-only fill, correct slot count, disabled full');

// A click arriving during an in-flight background sync must run once afterwards.
(async()=>{
 const box={...s};
 // Restore the real adapter in a fresh VM.
 vm.createContext(box);vm.runInContext(html.slice(a,b),box);
 const hostRoom={...room,phase:'lobby',epoch:0};const fullRoom={...hostRoom,roster:[host,guest,...Array.from({length:6},(_,i)=>({id:'b'+i,bot:true,ready:true,online:true}))]};
 const states=new Map([['spaceWolfRoom-remake-beta1',{token:'dummy',code:hostRoom.code}]]);
 const history=[];let resolveSync,resolveFill;
 Object.assign(box,{state:{room:hostRoom,me:host},history,states,
  readState:k=>states.get(k)||null,storeState:(k,v)=>states.set(k,v),info(){},finish(){},clearTimeout(){},document:{hidden:false},
  $:()=>null,setTimeout(){return 1},fakeCall:(action,data)=>{history.push({action,data});return new Promise(resolve=>{if(action==='sync')resolveSync=resolve;else if(action==='fillBots')resolveFill=resolve;else throw Error(action)})}});
 vm.runInContext("swState114=state;swRead114=readState;swStore114=storeState;swCall114=fakeCall;swPaintWait114=()=>{};",box);
 const sync=box.swAct114('sync');
 await box.swAct114('fillBots');await box.swAct114('fillBots');
 assert.equal(history.length,1);
 resolveSync({room:hostRoom,me:host});await sync;
 assert.equal(history.length,2);assert.equal(history[1].action,'fillBots');assert(history[1].data.requestId);
 resolveFill({room:fullRoom,me:host,confirmedRequest:history[1].data.requestId});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(history.length,2);assert.equal(states.get('pwSwFillPendingRemakeBeta1'),null);
 console.log('PASS one-click fill queued during in-flight room sync; repeated click collapses to one request');
})().catch(e=>{console.error(e);process.exitCode=1});
