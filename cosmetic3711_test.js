/* Exercise actual browser module with controlled API responses and a minimal DOM. */
const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
class E{
 constructor(){this.value='';this.textContent='';this.dataset={};this.children=[];this.listeners={};this.hidden=false;this.disabled=false;this.open=false}
 addEventListener(t,f){(this.listeners[t]??=[]).push(f)}
 fire(t){const e={defaultPrevented:false,preventDefault(){this.defaultPrevented=true}};(this.listeners[t]||[]).forEach(f=>f(e));return e}
 append(...x){this.children.push(...x)}
 replaceChildren(...x){this.children=x}
 setAttribute(k,v){this[k]=v}
 querySelectorAll(){return []}
 focus(){}
}
const ids=new Map,el=id=>{if(!ids.has(id))ids.set(id,new E);return ids.get(id)};
el('profileDialog').open=true;el('name').value='測試玩家';
E.prototype.scrollIntoView=function(){};
const queue=[],calls=[],tabs=[];
const ctx=vm.createContext({document:{getElementById:el,createElement:()=>new E},window:{},visitor:'private-test',pcTab:t=>tabs.push(t),requestAnimationFrame:f=>f(),avatarNode:()=>new E,PW112:{post:(r,d)=>{calls.push(d);return new Promise((resolve,reject)=>queue.push({resolve,reject}))}},console});
vm.runInContext(fs.readFileSync(path.join(__dirname,'cosmetic3711.js'),'utf8'),ctx);
const api=ctx.window.pcCosmetic3711,base={publicId:'a'.repeat(24),settings:{theme:'ocean',badges:[],visibility:'private',revision:0},
 themes:['ocean','pearl','coral','voyage','jade','mystic','royal','legend'].map((id,i)=>({id,label:id,requirement:'條件',unlocked:i<5})),
 badges:['first','explorer','puzzle','regular','legend'].map((id,i)=>({id,label:id,tier:'bronze',requirement:'條件',unlocked:i<4}))};
const flush=()=>new Promise(r=>setImmediate(r));
const theme=i=>el('pcCosThemes3711').children[i],badge=i=>el('pcCosBadgeChoices3711').children[i];
(async()=>{
 api.open();assert.equal(calls.at(-1).action,'profile_cosmetics');queue.shift().resolve(base);await flush();
 assert.equal(theme(0)['aria-pressed'],'true');assert(theme(5).disabled);assert(badge(4).disabled);
 theme(4).onclick();badge(0).onclick();badge(1).onclick();badge(2).onclick();
 assert(badge(3).disabled);badge(3).onclick();assert.equal(el('pcCosCount3711').textContent,'3 / 3');
 assert.equal(el('pcCosPreview3711').dataset.pwskin3711,'jade');assert(!api.canClose());assert.equal(tabs.at(-1),'edit');
 el('pcCosVisibility3711').value='friends';el('pcCosVisibility3711').fire('change');
 let p=api.save();assert.equal(calls.at(-1).action,'profile_cosmetics_save');const settings=JSON.parse(JSON.stringify(calls.at(-1).settings));assert.deepEqual(settings,{theme:'jade',badges:['first','explorer','puzzle'],visibility:'friends',revision:0});
 api.save();assert.equal(queue.length,1);queue.shift().reject({transport:true});await p;assert(!el('pcCosSave3711').disabled);
 p=api.save();const saved={...base,status:'saved',settings:{...settings,revision:1}};queue.shift().resolve(saved);await p;
 assert(api.canClose());assert.equal(el('pcCosOverview3711').dataset.pwskin3711,'jade');assert.equal(el('pcCosCardBadges3711').children.length,3);
 theme(1).onclick();p=api.save();queue.shift().resolve({...base,status:'conflict',settings:{theme:'coral',badges:[],visibility:'private',revision:2}});await p;
 assert(!api.canClose());assert(el('pcCosSave3711').disabled);api.reset();assert(api.canClose());
 api.peer({cosmetics:{theme:'legend',badges:[{id:'first',label:'<b>徽章</b>',tier:'gold'}]}});assert.equal(el('peerWho120').dataset.pwskin3711,'legend');assert.equal(el('pcCosPeerBadges3711').children[0].textContent,'<b>徽章</b>');
 api.peer(null);assert.equal(el('peerWho120').dataset.pwskin3711,'ocean');assert(el('pcCosPeerBadges3711').hidden);
 p=api.load(true);el('profileDialog').open=false;el('profileDialog').fire('close');queue.shift().resolve(saved);await p;assert.equal(el('pcCosOverview3711').dataset.pwskin3711,'ocean');
 console.log('PASS cosmetics UI: locked themes and badges, 3-badge limit, preview, dirty guard, repeated save, retry, conflict, peer clearing and stale response');
})().catch(e=>{console.error(e);process.exitCode=1});
