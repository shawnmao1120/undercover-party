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
const queue=[],calls=[],tabs=[];
const ctx=vm.createContext({document:{getElementById:el,createElement:()=>new E},window:{},Option:function(t,v){this.text=t;this.value=v},visitor:'private-test',pcTab:t=>tabs.push(t),PW112:{post:(r,d)=>{calls.push(d);return new Promise((resolve,reject)=>queue.push({resolve,reject}))}},console});
vm.runInContext(fs.readFileSync(path.join(__dirname,'achievement3710.js'),'utf8'),ctx);
const api=ctx.window.pcAchievement3710,base={publicId:'a'.repeat(24),settings:{title:'',visibility:'private',revision:0},total:2,unlocked:1,achievements:[
 {id:'first',title:'初航旅人',description:'完成一場',goal:1,progress:1,unlocked:true,tier:'bronze',category:'voyage'},
 {id:'legend',title:'深海傳奇',description:'完成 200 場',goal:200,progress:1,unlocked:false,tier:'gold',category:'voyage'}
]};
const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 api.open();assert.equal(calls.at(-1).action,'profile_achievements');assert(el('pcAchSave3710').disabled);
 queue.shift().resolve(base);await flush();
 assert.equal(el('pcAchOverviewCount3710').textContent,'1 / 2 已解鎖');
 assert.equal(el('pcTitleSelect3710').children.length,2);assert.equal(el('pcTitleSelect3710').children[1].value,'first');
 assert.equal(el('pcAchList3710').children.length,2);
 assert.equal(el('pcTitleVisibility3710').value,'private');assert(api.canClose());
 el('pcTitleSelect3710').value='first';el('pcTitleSelect3710').fire('change');el('pcTitleVisibility3710').value='friends';el('pcTitleVisibility3710').fire('change');
 assert(!el('pcAchSave3710').disabled);assert(!api.canClose());assert.equal(tabs.at(-1),'achievement');
 let pending=api.save();assert.equal(calls.at(-1).action,'profile_title_save');assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1).settings)),{title:'first',visibility:'friends',revision:0});
 api.save();assert.equal(queue.length,1);queue.shift().reject({transport:true});await pending;assert(!el('pcAchSave3710').disabled);
 pending=api.save();let current={...base,status:'saved',settings:{title:'first',visibility:'friends',revision:1}};queue.shift().resolve(current);await pending;
 assert(api.canClose());assert.equal(el('pcAchCardTitle3710').textContent,'初航旅人');assert.equal(el('pcAchOverviewTitle3710').textContent,'初航旅人');
 el('pcTitleVisibility3710').value='all';el('pcTitleVisibility3710').fire('change');pending=api.save();
 let other={...base,status:'conflict',settings:{title:'',visibility:'private',revision:2}};queue.shift().resolve(other);await pending;
 assert(el('pcAchSave3710').disabled);assert(!api.canClose());api.reset();assert(api.canClose());assert.equal(el('pcTitleSelect3710').value,'');
 api.peer({title:'<b>海龜</b>'});assert.equal(el('peerTitle3710').textContent,'<b>海龜</b>');assert(!el('peerTitle3710').hidden);api.peer({title:null});assert(el('peerTitle3710').hidden);
 pending=api.load(true);el('profileDialog').open=false;el('profileDialog').fire('close');queue.shift().resolve(current);await pending;
 assert.equal(el('pcAchOverviewCount3710').textContent,'尚未讀取成就');assert.equal(el('pcTitleSelect3710').value,'');
 console.log('PASS achievement UI: authoritative progress, unlocked options only, dirty guard, retry, revision conflict, peer title clearing, stale response ignored');
})().catch(e=>{console.error(e);process.exitCode=1});
