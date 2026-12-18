/* Execute the actual connection module without real browser or network. */
const assert=require('assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const source=fs.readFileSync(path.join(__dirname,'net139.js'),'utf8');
(async()=>{
 let now=10000,online=true,hidden=false,requests=[],responses=[],events={},docEvents={},changes=[];
 const storage={getItem(){throw Error('storage blocked')},setItem(){throw Error('storage blocked')}};
 const document={get hidden(){return hidden},addEventListener(k,f){docEvents[k]=f}};
 const window={addEventListener(k,f){events[k]=f},pw121InstanceChanged:key=>changes.push(key)};
 const ctx=vm.createContext({window,parent:window,document,navigator:{get onLine(){return online}},location:{origin:'http://test'},sessionStorage:storage,Date:{now:()=>now},setTimeout,clearTimeout,AbortController,TypeError,queueMicrotask,fetch:async(url,opts)=>{
  requests.push(JSON.parse(opts.body));const resp=responses.shift();if(resp instanceof Error)throw resp;
  if(!resp)throw Error('Unexpected request');
  return {status:resp.status||200,ok:(resp.status||200)<400,headers:{get:k=>resp.headers?.[k]},json:async()=>resp.body}
 }});
 vm.runInContext(source,ctx);const pw=window.PW112;
 const result=(core,sgs,body={ok:true},status=200)=>({headers:{'X-Party-Instance':core,'X-Party-Sgs-Instance':sgs},body,status});
 responses.push(result('core1','sgs1'),result('core2','sgs2'),result('core2','sgs2'));
 await pw.post('/api',{action:'list'});await pw.post('/sgs/api',{action:'state'});await pw.post('/api',{action:'list'});
 assert.deepEqual(changes,['core','sgs']);assert.equal(window.pw121Restarts.core,now);
 // Distinguish confirmed validation errors from unknown mutation outcomes.
 responses.push(result('core2',null,{error:'房間已關閉',roomStatus121:'gone'},400));
 await assert.rejects(pw.post('/api',{action:'state'}),e=>!e.transport&&e.roomStatus121==='gone');
 responses.push(result('core2',null,{error:'busy'},503));
 await assert.rejects(pw.post('/api',{action:'create'}),e=>e.transport);
 responses.push(result('core2',null,[]));
 await assert.rejects(pw.post('/api',{action:'list'}),e=>e.transport);
 assert.equal(requests.length,6); // never automatically replay a mutation
 const tr=pw.tracker();let wakes=0;pw.watch(tr,()=>wakes++);
 tr.ok();assert(tr.healthy());events.focus();assert.equal(wakes,0);
 const stamp=tr.stamp();hidden=true;docEvents.visibilitychange();assert(!tr.healthy());assert(!tr.ok(stamp));
 tr.ok(tr.stamp());assert(!tr.healthy());
 hidden=false;docEvents.visibilitychange();assert.equal(wakes,1);assert(!tr.healthy());
 tr.ok(tr.stamp());assert(tr.healthy());assert.equal(tr.info().kind,'restored');
 tr.fail({transport:true},true);assert(!tr.healthy());assert(!tr.canPoll());assert.equal(tr.info().kind,'retry');
 online=false;events.offline();assert.equal(tr.info().kind,'offline');
 online=true;events.online();assert.equal(wakes,2);assert(!tr.healthy());
 const stale=tr.stamp();events.pageshow({persisted:true});assert(!tr.ok(stale));
 pw.afterStale(tr,stale,()=>wakes++);await Promise.resolve();assert.equal(wakes,4);
 tr.ok(tr.stamp());assert(tr.healthy());assert.match(tr.info().detail,/上一個操作/);
 assert.equal(pw.readSession(storage,'blocked','token'),null);
 console.log('PASS transport: storage-denied instance restart, errors vs unknown mutation, no replay, hidden/foreground/offline/BFCache and stale response guards');
})().catch(e=>{console.error(e);process.exitCode=1});
