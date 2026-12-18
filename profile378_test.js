/* Exercise the actual browser module with a minimal DOM and controlled API responses. */
const assert=require('assert'),fs=require('fs'),path=require('path'),vm=require('vm');
class E {
 constructor(){this.value='';this.textContent='';this.dataset={};this.listeners={};this.children=[];this.disabled=false;this.open=false;this.hidden=false}
 addEventListener(t,f){(this.listeners[t]??=[]).push(f)}
 fire(t){const e={prevented:false,preventDefault(){this.prevented=true}};for(const f of this.listeners[t]||[])f(e);return e}
 replaceChildren(...x){this.children=x}
 focus(){this.focused=true}
 select(){this.selected=true}
 setSelectionRange(a,b){this.selection=[a,b]}
}
const ids=new Map,el=id=>{if(!ids.has(id))ids.set(id,new E);return ids.get(id)};
const root=el('profileDialog');root.open=true;
el('name').value='測試玩家';el('avatar').value='pw5f2';
const queue=[],calls=[],tabs=[],copies=[];
const id='1234567890abcdef12345678',defaultCard={bio:'',favorite:'',visibility:'private',revision:0};
const context=vm.createContext({document:{getElementById:el,execCommand:()=>true},window:{},navigator:{clipboard:{writeText:async v=>copies.push(v)}},Option:function(t,v){this.text=t;this.value=v},PW_GAMES:{mine:'矮人礦坑',sgs:'三國殺'},avatarNode:a=>({avatar:a}),visitor:'PRIVATE-GUEST-TEST',pcTab:t=>tabs.push(t),PW112:{post:(route,d)=>{calls.push(d);return new Promise((resolve,reject)=>queue.push({resolve,reject}))}},console});
vm.runInContext(fs.readFileSync(path.join(__dirname,'profile378.js'),'utf8'),context);
const api=context.window.pcCard378,flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 api.open();assert(el('pcCardSave378').disabled);assert.equal(calls.at(-1).action,'profile_card_settings');
 queue.shift().resolve({publicId:id,card:defaultCard});await flush();
 assert.equal(el('pcCardId378').value,id);assert.equal(el('pcVisibility378').value,'private');
 assert.equal(el('pcCardSave378').disabled,true);assert.equal(api.canClose(),true);
 el('pcBio378').value='🐢'.repeat(81);el('pcBio378').fire('input');assert.equal(Array.from(el('pcBio378').value).length,80);
 el('pcBio378').value='一起玩桌遊';el('pcBio378').fire('input');
 el('pcFavorite378').value='mine';el('pcFavorite378').fire('change');
 el('pcVisibility378').value='friends';el('pcVisibility378').fire('change');
 assert(!el('pcCardSave378').disabled);assert.equal(api.canClose(),false);assert.equal(tabs.at(-1),'card');
 let promise=api.save();let request=calls.at(-1);
 assert.equal(request.action,'profile_card_save');assert.equal(request.card.revision,0);
 assert.equal(el('pcCardSave378').disabled,true);assert.equal(api.canClose(),false);
 api.save();assert.equal(calls.filter(q=>q.action==='profile_card_save').length,1);
 queue.shift().reject({transport:true});await promise;
 assert.equal(el('pcBio378').value,'一起玩桌遊');assert(!el('pcCardSave378').disabled);
 promise=api.save();queue.shift().resolve({status:'saved',publicId:id,card:{...request.card,revision:1}});await promise;
 assert.equal(api.canClose(),true);assert.equal(el('pcOverviewBio378').textContent,'一起玩桌遊');
 el('pcCardCopy378').onclick();await flush();assert.equal(copies[0],id);assert(!copies.includes('PRIVATE-GUEST-TEST'));
 el('pcBio378').value='本分頁修改';el('pcBio378').fire('input');
 promise=api.save();assert.equal(calls.at(-1).card.revision,1);
 const newer={bio:'另一分頁內容',favorite:'sgs',visibility:'private',revision:2};
 queue.shift().resolve({status:'conflict',publicId:id,card:newer});await promise;
 assert.equal(el('pcBio378').value,'本分頁修改');assert(el('pcCardSave378').disabled);
 assert.equal(api.canClose(),false);api.reset();assert.equal(el('pcBio378').value,newer.bio);assert.equal(api.canClose(),true);
 api.peer({card:{bio:'<img src=x onerror=alert(1)>',favorite:'mine'}});assert.equal(el('peerBio378').textContent,'<img src=x onerror=alert(1)>');assert.equal(el('peerCardExtra378').hidden,false);
 api.peer({card:null});assert.equal(el('peerCardExtra378').hidden,true);assert.equal(el('peerBio378').textContent,'');
 promise=api.load(true);assert.equal(api.canClose(),true);root.open=false;root.fire('close');queue.shift().resolve({publicId:id,card:newer});await promise;
 assert.equal(el('pcCardId378').value,'');assert.equal(el('pcBio378').value,'');
 // Account ID (not login token) only, no duplicate submissions, stale results ignored.
 console.log('PASS card editor: Unicode limit, draft close guard, retry without overwrite, conflict reset, copy only public ID, private peer clearing, stale response ignored');
})().catch(e=>{console.error(e);process.exitCode=1});
