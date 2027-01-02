'use strict';
// Read-only stats dialog behavior with a deterministic DOM/fetch fixture.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {act}=require('./server');
const source=fs.readFileSync(require.resolve('./mobile135.js'),'utf8').split('// P2 RC 2: read-only')[1].split('// P2 Beta 1: clear only')[0];
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.events={};this.attrs={};this.value='';this.selectedIndex=0;this.open=false;}
 append(...nodes){for(const n of nodes){if(this.tag==='select'&&this.children.length===0)this.value=n.value;this.children.push(n)}}
 get options(){return this.children} setAttribute(k,v){this.attrs[k]=v} replaceChildren(...nodes){this.children=nodes}
 addEventListener(n,f){this.events[n]=f} showModal(){this.open=true} close(){this.open=false;this.events.close?.()}
}
const label=new Node('small');label.textContent='V2.0.3 Final｜多人連線';label.after=x=>label.button=x;
const document={body:new Node('body'),querySelectorAll:()=>[label],getElementById:()=>null,createElement:t=>new Node(t)};
const requests=[];
const fetch=(url,o)=>new Promise((resolve,reject)=>{requests.push({url,body:JSON.parse(o.body),signal:o.signal,resolve,reject});});
const ctx={document,fetch,AbortController,setTimeout,clearTimeout};vm.runInNewContext('// P2 RC 2: read-only'+source,ctx);
const dialog=document.body.children[0],controls=dialog.children[1],status=dialog.children[2],composition=dialog.children[3],duration=dialog.children[4],table=dialog.children.at(-1).children[0];
const [mode,capacity,role,sort,refresh]=controls.children;const choose=(select,v)=>{select.value=v;select.selectedIndex=select.options.findIndex(o=>o.value===v);select.onchange()};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const response=(req,report)=>req.resolve({ok:true,json:async()=>report});
(async()=>{
 assert.equal(mode.value,'pureHuman');label.button.onclick();assert(dialog.open);assert.equal(requests[0].body.capacity,0);assert(refresh.disabled);assert.equal(status.textContent,'載入中…');
 choose(capacity,'8');assert(requests[0].signal.aborted);assert.equal(requests[1].body.capacity,8);assert.equal(composition.textContent,'');assert.equal(duration.textContent,'');
 // A late response from all capacities must never show under the 8-player filter.
 response(requests[0],{...act({action:'balanceStats'}),completedMatches:123});await tick();assert.equal(status.textContent,'載入中…');
 response(requests[1],act({action:'balanceStats',capacity:8}));await tick();assert(!refresh.disabled);assert.match(status.textContent,/純真人全員自主 0 個座位樣本/);assert.match(composition.textContent,/含開局電腦 0/);assert.match(dialog.children[5].textContent,/統計起算（本機時間）/);assert.match(dialog.children[5].textContent,/本伺服器已結束的對局/);assert.equal(table.children[1].children.length,act({action:'balanceStats'}).heroes.length);
 choose(mode,'human');assert.match(status.textContent,/真人自主（含與電腦同局）/);choose(role,'反賊');choose(sort,'winRate');assert.equal(requests.length,2);
 refresh.onclick();assert.equal(table.children.length,0);assert.equal(composition.textContent,'');assert(!dialog.children[5].textContent.includes('統計起算（本機時間）'));dialog.close();assert(requests[2].signal.aborted);
 response(requests[2],{...act({action:'balanceStats',capacity:8}),completedMatches:321});await tick();assert.equal(table.children.length,0);
 label.button.onclick();requests[3].reject(Error('offline'));await tick();assert.match(status.textContent,/暫時無法取得統計/);assert(!refresh.disabled);
 refresh.onclick();response(requests[4],act({action:'balanceStats',capacity:8}));await tick();assert.equal(table.children[1].children.length,act({action:'balanceStats'}).heroes.length);
 console.log('PASS RC2 stats modal: all-human default, capacity filter, late response protection, closed dialog cancellation, retry, sort and role selection');
})().catch(e=>{console.error(e);process.exitCode=1});
