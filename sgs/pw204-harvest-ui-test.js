'use strict';
// Executes the original public-picker DOM code and Alpha 1a in the same VM.
// Fake geometry makes pre-dock source coordinates, server confirmation and
// exact public art cloning deterministic without a browser or network.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ui=fs.readFileSync(require.resolve('./mobile135.js'),'utf8'),css=fs.readFileSync(require.resolve('./mobile135.css'),'utf8');
const original=ui.slice(ui.indexOf('// Public harvest P0 — P1a:'),ui.indexOf('// SGS P1: warn before'));
const moduleCode=ui.slice(ui.lastIndexOf('// V2.0.4 Final —'));
assert(original.includes("await call('respond',{cardId:id})"));assert(moduleCode.includes('function demoHarvest('));
const animations=[],responses=[],raf=new Map();let sequence=0,now=1000;
class Element{
 constructor(tag){this.tag=tag;this.dataset={};this.style={setProperty(k,v){this[k]=v}};this.attrs={};this.children=[];this.events={};this.className='';this.hidden=false;this.open=false;this.textContent='';this.offsetWidth=94;this.offsetHeight=132;
  this.classList={contains:(c)=>this.className.split(/\s+/).includes(c),add:(...cs)=>{this.className=[...new Set(this.className.split(/\s+/).filter(Boolean).concat(cs))].join(' ')},remove:(...cs)=>{this.className=this.className.split(/\s+/).filter(c=>!cs.includes(c)).join(' ')},toggle:(c,b)=>{const yes=b===undefined?!this.classList.contains(c):b;if(yes)this.classList.add(c);else this.classList.remove(c);return yes}};
 }
 setAttribute(k,v){this.attrs[k]=v}removeAttribute(k){delete this.attrs[k];if(k==='id')delete this.id}addEventListener(k,v){this.events[k]=v}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n)}}replaceChildren(...nodes){for(const n of this.children)n.parent=null;this.children=[];this.append(...nodes)}
 after(n){const p=this.parent;assert(p);n.parent=p;p.children.splice(p.children.indexOf(this)+1,0,n)}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null}}
 querySelectorAll(s){const found=[];const matches=n=>s.startsWith('.')?n.classList.contains(s.slice(1)):s.startsWith('#')?n.id===s.slice(1):s==='[data-close]'?n.attrs['data-close']!==undefined:n.tag===s;const visit=n=>{for(const a of n.children){if(matches(a))found.push(a);visit(a)}};visit(this);return found}
 querySelector(s){return this.querySelectorAll(s)[0]||null}
 cloneNode(deep){const e=new Element(this.tag);e.className=this.className;e.textContent=this.textContent;e.src=this.src;e.alt=this.alt;e.dataset={...this.dataset};e.attrs={...this.attrs};if(deep)e.append(...this.children.map(x=>x.cloneNode(true)));return e}
 set innerHTML(_){if(this.tag==='dialog'){const c=new Element('canvas'),a=new Element('div'),b=new Element('button');a.className='pw204PreviewActions';b.attrs['data-close']='';this.append(c,a,b)}}
 showModal(){this.open=true}close(){this.open=false;this.events.close?.()}
 getBoundingClientRect(){
  if(this.id==='players')return {left:20,top:55,width:1000,height:650,right:1020,bottom:705};
  if(this.id?.startsWith('seat-')){const i=['A','B','C','D'].indexOf(this.id.slice(5)),left=[100,840,820,100][i],top=[110,110,550,550][i];return {left,top,width:120,height:100,right:left+120,bottom:top+100}}
  if(this.classList.contains('phCard')){const root=this.parent?.parent?.parent,i=this.parent.children.indexOf(this),dock=root?.classList.contains('phDock'),left=200+i*120,top=dock?28:305;return {left,top,width:108,height:158,right:left+108,bottom:top+158}}
  if(this.classList.contains('phFace')&&this.parent){const b=this.parent.getBoundingClientRect(),left=b.left+7,top=b.top+3;return {left,top,width:94,height:132,right:left+94,bottom:top+132}}
  return {left:5,top:5,right:105,bottom:105,width:100,height:100};
 }
 animate(keyframes,options){const anim={node:this,keyframes,options,cancel(){this.oncancel?.()},finish(){this.onfinish?.()}};animations.push(anim);return anim}
}
const body=new Element('body'),head=new Element('head'),toolbar=new Element('div'),fx=new Element('button'),players=new Element('ol');body.className='battle';fx.id='effects';players.id='players';toolbar.append(fx);body.append(toolbar,players);
for(const id of ['A','B','C','D']){const e=new Element('li');e.id='seat-'+id;players.append(e)}
const reduce={matches:false,addEventListener(){}},doc={body,head,title:'三國群英 V2.0.2 Final',hidden:false,getElementById:id=>body.querySelector('#'+id),querySelectorAll:s=>body.querySelectorAll(s),createElement:t=>new Element(t),addEventListener(){}};
const env={document:doc,window:{addEventListener(){},PWSgs135:{compact:()=>false}},localStorage:{getItem:()=>null,setItem(){}},matchMedia:()=>reduce,effectsEnabled:true,MutationObserver:class{observe(){}},requestAnimationFrame:f=>{const n=++sequence;raf.set(n,f);return n},cancelAnimationFrame:id=>raf.delete(id),performance:{now:()=>now},setTimeout:()=>99,clearTimeout(){},setInterval:()=>99,queueMicrotask:f=>f(),innerWidth:1040,innerHeight:795,devicePixelRatio:1,battleEffects:v=>v,call:(...args)=>{responses.push(args);return Promise.resolve()},sourceCards:{殺:'provided-art:slash',閃:'provided-art:dodge',桃:'provided-art:peach',無中生有:'provided-art:trick'},shortEffects:{殺:'示意效果',閃:'示意效果',桃:'示意效果',無中生有:'示意效果'},sgsRc1MayPresent:()=>true,sgsRc1Rebase:false};
vm.createContext(env);vm.runInContext(original,env);vm.runInContext(moduleCode,env);
const root=doc.getElementById('pwHarvestPublic'),U=env.window.PW204Ultimate;
assert.equal(U.version,'V2.0.4 Final');
const ps=['A','B','C','D'].map(id=>({id,name:id,hero:'武將'+id,alive:true})),cards=[{id:17,name:'殺',rank:7,suit:'♠',pickedBy:null},{id:18,name:'閃',rank:8,suit:'♦',pickedBy:null},{id:19,name:'桃',rank:3,suit:'♥',pickedBy:null},{id:20,name:'無中生有',rank:11,suit:'♥',pickedBy:null}];
const empty={code:'Q',matchId:'M',started:true,me:'A',players:ps,phase:'play',groupCastFx:[],combatFx:[],logs:[],logOrder175:[],harvestPublic:null,serverNow:1000,deadline:16000};
const event={seq:1,name:'五穀豐登',source:'A',targets:ps.map(p=>p.id),order175:1};
const base={...empty,phase:'harvest',pending:{actor:'A'},groupCastFx:[event],harvestPublic:{id:1,source:'A',order:['A','B','C','D'],cards,skipped:[],complete:false,current:'A'}};
const clone=v=>JSON.parse(JSON.stringify(v));
const flights=()=>body.querySelectorAll('.pw204PublicFly');
const state=(arr,actor,complete=false)=>({...base,phase:complete?'play':'harvest',pending:complete?null:{actor},harvestPublic:{...base.harvestPublic,cards:base.harvestPublic.cards.map((c,i)=>({...c,pickedBy:arr[i]||null})),current:complete?null:actor,complete,...(complete?{completedAt:1000}:{})}});
(async()=>{
 env.battleEffects(empty);env.battleEffects(base);
 assert.equal(root.hidden,false);assert(root.classList.contains('pw204HarvestStage'));assert(root.classList.contains('pw204Reveal'));assert.equal(root.querySelectorAll('.pw204RevealFace').length,4);
 const btns=root.querySelectorAll('.phCard');assert.equal(btns.length,4);assert(btns.every(b=>!b.disabled));assert.equal(btns[0].querySelector('img').src,'provided-art:slash');
 const origRect=btns[0].querySelector('.phFace').getBoundingClientRect();await btns[0].onclick();
 assert.equal(responses.length,1);assert.equal(responses[0][0],'respond');assert.equal(responses[0][1].cardId,17);
 assert.equal(flights().length,0,'no optimistic claim animation');
 env.battleEffects(state(['A'],'B'));
 assert(root.classList.contains('phObserve'));assert(root.querySelectorAll('.phCard').every(b=>b.disabled));assert(root.querySelectorAll('.phCard')[0].classList.contains('phTaken'));
 assert.equal(flights().length,1);const first=flights()[0];assert.equal(first.querySelector('img').src,'provided-art:slash');assert.equal(first.style.top,origRect.top+'px');assert(first.querySelector('.phSuit').textContent.includes('♠7'));
 env.battleEffects(state(['A'],'B'));assert.equal(flights().length,1,'duplicate state no duplicate flight');
 animations.find(a=>a.node===first).finish();
 assert.equal(flights().length,0);assert.equal(body.querySelectorAll('.pw204HarvestArrival').length,1);
 // Poll merges two confirmed choices. The final snapshot docks the original picker;
 // the two flying cards must still start at their pre-dock screens.
 const mid=state(['A','B'],'C');env.battleEffects(mid);
 const prevY=root.querySelectorAll('.phCard')[2].querySelector('.phFace').getBoundingClientRect().top;
 const final=state(['A','B','C','D'],null,true);env.battleEffects(final);
 assert(root.classList.contains('phDock'));assert.equal(flights().length,3);
 const tail=flights().slice(-2);assert(tail.every(n=>n.style.top===prevY+'px'));assert.equal(tail[0].querySelector('img').src,'provided-art:peach');assert.equal(tail[1].querySelector('img').src,'provided-art:trick');
 assert.equal(animations.find(a=>a.node===tail[1]).options.delay,105);
 const toggle=doc.getElementById('pw204UltimateToggle');toggle.events.click();assert(!root.classList.contains('pw204HarvestStage'));assert.equal(flights().length,0);assert.equal(body.querySelectorAll('.pw204HarvestArrival').length,0);
 toggle.events.click();assert(root.classList.contains('pw204HarvestStage'));env.battleEffects(final);assert.equal(flights().length,0);
 // Reconnect and background snapshots never replay old public claims.
 env.sgsRc1Rebase=true;env.battleEffects({...base,matchId:'NEXT'});env.sgsRc1Rebase=false;
 env.battleEffects({...base,matchId:'NEXT'});assert.equal(flights().length,0);
 assert(css.includes('.pw204HarvestStage')&&css.includes('pw204PhysicalReveal')&&css.includes('pw204HarvestArrival'));
 assert(!/\bfetch\s*\(|\bcall\s*\(|\.hand\b|\.role\b/.test(moduleCode));
 console.log('PASS live-picker DOM: original public faces and click handler, per-card reveal, no optimistic flight, batched and last-card pre-dock flights, receipt glow, opt-out and reconnect');
})().catch(e=>{console.error(e);process.exitCode=1});
