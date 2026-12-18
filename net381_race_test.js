/* RC2: deterministic delayed-header / delayed-body / iframe race regression. */
const assert=require('assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const source=fs.readFileSync(process.env.PW_NET_TEST_SOURCE||path.join(__dirname,'net139.js'),'utf8');
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {resolve,reject,promise}};
const origin='http://test', clock={now:()=>10000}, events=[], requests=[];
const blocked={getItem(){throw Error('storage disabled')},setItem(){throw Error('storage disabled')}};
const main={location:{origin},pw121InstanceChanged:k=>events.push('main:'+k),addEventListener(){}};
main.parent=main;
const child={location:{origin},parent:main,pw121InstanceChanged:k=>events.push('child:'+k),addEventListener(){}};
function install(w){
 const queue=[];
 const ctx=vm.createContext({window:w,parent:w.parent,document:{hidden:false,addEventListener(){}},
  navigator:{onLine:true},location:w.location,sessionStorage:blocked,Date:clock,setTimeout,clearTimeout,AbortController,
  TypeError,queueMicrotask,fetch:(url,opts)=>{
   requests.push({url,data:JSON.parse(opts.body)});assert(queue.length,'unexpected request');
   return queue.shift();
  }});
 vm.runInContext(source,ctx);
 return {pw:w.PW112,queue};
}
function response(core,sgs=null,body={ok:true},status=200){
 return {status,ok:status<400,headers:{get:k=>k==='X-Party-Instance'?core:k==='X-Party-Sgs-Instance'?sgs:null},json:()=>Promise.resolve(body)};
}
function dispatch(client,r,action='state',url='/api'){
 client.queue.push(Promise.resolve(r));return client.pw.post(url,{action});
}
const stale=e=>e?.transport===true&&/舊伺服器回應/.test(e.message);
(async()=>{
 const p=install(main),c=install(child);
 await dispatch(p,response('core1'));
 await dispatch(c,response('core1','sgs1'), 'state','/sgs/api');
 assert.deepEqual(events,[]);
 const room=p.pw.tracker(),sgsRoom=c.pw.tracker('sgs');room.ok();sgsRoom.ok();
 const roomStamp=room.stamp(),sgsStamp=sgsRoom.stamp();assert(room.healthy()&&sgsRoom.healthy());
 // A request issued in the child can arrive after the new main process.
 const h=deferred(),late=dispatch(c,h.promise,'state','/sgs/api');
 const staleHeader=assert.rejects(late,stale);
 await dispatch(p,response('core2'));
 h.resolve(response('core1','sgs1',{code:'obsolete-room'}));
 await staleHeader;assert.deepEqual(events,['main:core']);
 assert(!room.healthy()&&!sgsRoom.healthy());assert(!room.ok(roomStamp)&&!sgsRoom.ok(sgsStamp));
 room.ok(room.stamp());sgsRoom.ok(sgsRoom.stamp());
 // A slow old body can contain an application-level error. It must be
 // classified as uncertain transport instead of telling the UI to leave.
 const body=deferred(),entered=deferred(),r=response('core2');
 r.status=400;r.ok=false;r.json=()=>{entered.resolve();return body.promise};
 const oldError=dispatch(c,r);
 const staleBody=assert.rejects(oldError,stale);
 await entered.promise;
 await dispatch(p,response('core3'));
 body.resolve({error:'房間已關閉',roomStatus121:'gone'});
 await staleBody;assert.deepEqual(events,['main:core','main:core']);
 // An SGS-only engine restart is shared even if core instance is unchanged.
 room.ok(room.stamp());sgsRoom.ok(sgsRoom.stamp());assert(room.healthy()&&sgsRoom.healthy());
 const beforeSgs=sgsRoom.stamp();
 const s=deferred(),sgLate=dispatch(p,s.promise,'state','/sgs/api');
 const sgRejected=assert.rejects(sgLate,stale);
 await dispatch(c,response('core3','sgs2'),'state','/sgs/api');
 s.resolve(response('core3','sgs1'));await sgRejected;
 assert.deepEqual(events,['main:core','main:core','child:sgs','main:sgs']);
 assert(room.healthy()&&!sgsRoom.healthy()&&!sgsRoom.ok(beforeSgs));
 // Late unknown process with an older request sequence is ambiguous.
 const unknown=deferred(),unknownLate=dispatch(c,unknown.promise);
 const unknownRejected=assert.rejects(unknownLate,stale);
 await dispatch(p,response('core3'));
 unknown.resolve(response('unknown-old'));await unknownRejected;
 // Older reads within the same generation remain valid (callers have
 // independent room-state sequencing); this change doesn't serialize reads.
 const same=deferred(),sameLate=dispatch(c,same.promise);
 await dispatch(p,response('core3'));
 same.resolve(response('core3',null,{valid:true}));assert.equal((await sameLate).valid,true);
 // A stale mutation gets a transport classification, never replayed.
 const mutation=deferred(),pending=dispatch(c,mutation.promise,'create');
 const rejected=assert.rejects(pending,stale);
 await dispatch(p,response('core4'));
 mutation.resolve(response('core3',null,{code:'OLD',token:'test'}));await rejected;
 assert.equal(requests.filter(r=>r.data.action==='create').length,1);
 assert.equal(main.pw121Restarts.core,10000);assert.equal(main.pw121Restarts.sgs,10000);
 assert.equal(main.pw380InstanceState.keys.core.id,'core4');
 assert.equal(main.pw380InstanceState.keys.sgs.id,'sgs2');
 // A fresh request routed to a known retired process remains quarantined.
 await assert.rejects(dispatch(p,response('core1')),stale);
 assert.equal(main.pw380InstanceState.keys.core.id,'core4');
 assert.equal(events.filter(e=>e==='main:core').length,3);
 await dispatch(p,response('core4'));
 console.log('PASS RC2 race: shared iframe generations and immediate tracker gating with blocked storage, delayed headers/body, stale 400 and SGS restart, ambiguous old process, same-generation concurrency, no mutation replay');
})().catch(e=>{console.error(e);process.exitCode=1});
