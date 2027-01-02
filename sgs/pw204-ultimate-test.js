'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ui=fs.readFileSync(require.resolve('./mobile135.js'),'utf8');
const css=fs.readFileSync(require.resolve('./mobile135.css'),'utf8');
const code=ui.slice(ui.lastIndexOf('// V2.0.4 Final —'));
assert(code.length>10000);
class Element {
 constructor(tag){this.tag=tag;this.dataset={};this.style={};this.children=[];this.attrs={};this.classList={contains:s=>s==='battle',add(){},remove(){}};this.textContent='';this.hidden=false;this.events={};this.open=false;}
 after(e){elements[e.id]=e}append(...e){this.children.push(...e);for(const a of e)if(a.id)elements[a.id]=a}addEventListener(n,f){this.events[n]=f}setAttribute(n,v){this.attrs[n]=v}querySelector(s){return this[s]??=new Element(s)}querySelectorAll(){return []}remove(){}showModal(){this.open=true}close(){this.open=false;this.events.close?.()}
 getBoundingClientRect(){return {left:0,top:0,right:900,bottom:600,width:900,height:600}}
}
const elements={effects:new Element('button'),players:new Element('ol')},body=new Element('body'),reduce={matches:false,addEventListener(){}},doc={title:'三國群英 V2.0.3 Final',body,hidden:false,getElementById:id=>elements[id]||null,createElement:t=>new Element(t),querySelectorAll:()=>[],addEventListener(){}};
let calls=0;
const env={document:doc,battleEffects:v=>{calls++;return v},localStorage:{getItem:()=>null,setItem(){}},window:{addEventListener(){},PWSgs135:{compact:()=>false}},matchMedia:()=>reduce,effectsEnabled:true,MutationObserver:class{observe(){}},requestAnimationFrame:()=>99,cancelAnimationFrame(){},performance:{now:()=>1000},setTimeout:()=>99,clearTimeout(){},queueMicrotask:fn=>fn(),innerWidth:900,innerHeight:600,devicePixelRatio:1};
vm.createContext(env);vm.runInContext(code,env);
const U=env.window.PW204Ultimate;assert.equal(U.version,'V2.0.4 Final');assert(doc.title.includes(U.version));assert(elements.pw204UltimateToggle&&elements.pw204PreviewButton);
const A={id:'a',name:'甲'},B={id:'b',name:'乙'},C={id:'c',name:'丙'},D={id:'d',name:'丁'};
const v={code:'R',matchId:'M',started:true,players:[A,B,C,D],groupCastFx:[],combatFx:[],logs:[],logOrder175:[],harvestPublic:null};
let state=U.snapshot(v);
const cast={...v,groupCastFx:[{seq:1,name:'萬箭齊發',source:'a',targets:['b','c','d'],order175:1},{seq:2,name:'南蠻入侵',source:'b',targets:['a','c','d'],order175:2},{seq:3,name:'桃園結義',source:'a',targets:['a','b','c','d'],order175:3},{seq:4,name:'五穀豐登',source:'c',targets:['a','b','c','d'],order175:4}],logs:['丙 桃園結義恢復1點體力','乙 桃園結義恢復1點體力'],logOrder175:[6,5],combatFx:[{seq:1,result:'lightning',target:'d',amount:3,order175:7},{seq:2,result:'block',target:'b',amount:0,order175:8}],harvestPublic:{id:4,cards:[{id:10,pickedBy:null},{id:11,pickedBy:null}],complete:false}};
let r=U.collect(cast,state);assert.equal(r.out.filter(e=>e.kind==='cast').length,4);assert.deepEqual([...r.out.find(e=>e.kind==='heal').targets],['c','b']);assert.deepEqual([...r.out.find(e=>e.kind==='lightning').targets],['d']);assert.equal(r.out.filter(e=>e.kind==='reveal').length,1);assert.equal(r.out.some(e=>e.kind==='claim'),false);
assert.equal(U.collect(cast,r.next).out.length,0);
const fast={...cast,harvestPublic:{id:4,order:['a','b','c','d'],cards:[{id:10,pickedBy:'d'},{id:11,pickedBy:'b'}],complete:true}};
const fastR=U.collect(fast,state);
assert.equal(fastR.out.filter(e=>e.kind==='reveal').length,1);
assert.deepEqual([...fastR.out.filter(e=>e.kind==='claim').map(e=>e.targets[0])],['b','d']);
assert.equal(U.collect(fast,null).out.length,0);
assert.equal(U.collect(fast,state,true).out.length,0);
assert.equal(U.collect(fast,fastR.next).out.length,0);
const historical={...fast,groupCastFx:[]};
assert.equal(U.collect(historical,state).out.filter(e=>e.kind==='claim').length,0);
const picked={...cast,harvestPublic:{...cast.harvestPublic,cards:[{id:10,pickedBy:'b'},{id:11,pickedBy:null}]}};
let cr=U.collect(picked,r.next);assert.equal(cr.out.length,1);assert.equal(cr.out[0].cardId,'10');assert.equal(cr.out[0].targets[0],'b');assert.equal(U.collect(picked,cr.next).out.length,0);
for(const fixture of [{...cast,matchId:'NEW'},{...cast,winner:'主公'},{...cast,started:false}])assert.equal(U.collect(fixture,state).out.length,0);
assert.equal(U.collect(cast,state,true).out.length,0);assert.equal(U.collect(cast,null).out.length,0);assert.equal(U.collect(v,r.next).out.length,0);
const invalid={...v,groupCastFx:[{seq:1,name:'萬箭齊發',source:'fake',targets:['a']}],combatFx:[{seq:1,result:'lightning',amount:0,target:'b'},{seq:2,result:'lightning',amount:3,target:'fake'}],logs:['乙 桃園結義恢復1點體力','甲 放置 閃電 至 甲'],logOrder175:[3,2],players:[A,B,{...C,name:'乙'},D]};
assert.equal(U.collect(invalid,state).out.length,0);
assert.equal(U.collect({...v,logs:['閃電傳至 乙'],logOrder175:[1]},state).out.length,0);
assert.equal(U.collect({...picked,harvestPublic:{...picked.harvestPublic,cards:[{id:10,pickedBy:'x'},{id:11,pickedBy:null}]}},r.next).out.length,0);
assert.equal(env.battleEffects(v),v);env.battleEffects(cast);assert.equal(calls,2);assert.equal(U.diagnostics().cast,4);assert.equal(U.diagnostics().lightning,1);
elements.pw204UltimateToggle.events.click();assert.equal(U.diagnostics().enabled,false);assert.equal(U.diagnostics().active,false);assert.equal(U.diagnostics().queued,0);
assert(css.includes('.pw204UltimateCanvas')&&css.includes('pointer-events:none!important'));assert(css.includes('@media(prefers-reduced-motion:reduce)'));
assert(!/\bfetch\s*\(|\bcall\s*\(|\.hand\b|\.role\b/.test(code));
console.log('PASS V2.0.4 Final: public cast, confirmed heal/lightning, harvest reveal/claim, duplicate/reconnect/mute protection, unchanged legacy function, cosmetic-only API');

// Alpha 2 public card semantics. The wrong names, malformed metadata, old
// packets, rejoin and fake damage claims must not generate new presentations.
const extra={...v,logs:['丁 樂不思蜀 判定 ♣7','丙 樂不思蜀 判定 ♥12','甲 放置 樂不思蜀 至 丙','甲 使用 決鬥 對 乙'],logOrder175:[21,20,19,18],chainFx175:[
 {seq:22,chain:22,kind:'duel',source:'b',target:'a',actor:'b'},
 {seq:23,chain:23,kind:'counter',source:'c',target:'a',affected:'b',count:1},
 {seq:24,chain:23,kind:'counter',source:'d',target:'c',affected:'b',count:2},
 {seq:25,chain:23,kind:'settle',source:'d',target:'b',count:2,outcome:'restored'},
 {seq:26,chain:26,kind:'counter',source:'a',target:null,affected:'c',count:1},
 {seq:27,chain:26,kind:'settle',source:'a',target:'c',count:1,outcome:'cancelled'}
],cards14Fx:[{seq:1,kind:'cast',name:'烈焰箭雨',source:'a',targets:['b','c']}]};
const ex=U.collect(extra,state),visual=ex.out.filter(e=>e.alpha2);
assert.equal(visual.length,11);
for(const kind of ['duelCast','duelClash','fireCast','counter','settle','delayed','judgment'])assert(visual.some(e=>e.kind===kind),kind);
assert.deepEqual([...visual.filter(e=>e.kind==='judgment').map(e=>e.suit)],['♥','♣']);
assert.deepEqual([...visual.filter(e=>e.kind==='settle').map(e=>e.outcome)],['restored','cancelled']);
assert.deepEqual([...visual.find(e=>e.kind==='fireCast').targets],['b','c']);
assert.equal(visual.find(e=>e.kind==='counter'&&e.count===1&&e.source==='a').targets[0],'c');
assert.equal(U.collect(extra,ex.next).out.length,0);
assert.equal(U.collect(extra,null).out.length,0);assert.equal(U.collect(extra,state,true).out.length,0);
assert.equal(U.collect(v,ex.next).out.length,0);
const bad={...v,players:[A,{...B,name:'甲'},C,D],logs:['甲 使用 決鬥 對 丙','丙 樂不思蜀 判定 ♥0','丁 樂不思蜀 判定 ♥14','丙 放置 樂不思蜀 至 甲','丙 使用 火攻 對 丁'],logOrder175:[10,11,12,13,14],chainFx175:[
 {seq:1,chain:1,kind:'settle',source:'c',target:'d',count:2,outcome:'cancelled'},
 {seq:2,chain:2,kind:'duel',source:'c',target:'c',actor:'c'},
 {seq:3,chain:3,kind:'counter',source:'fake',target:'d',count:1}
],cards14Fx:[{seq:1,kind:'cast',name:'烈焰箭雨',source:'a',targets:['a']},{seq:2,kind:'cast',name:'烈焰箭雨',source:'c',targets:['a','a']},{seq:3,kind:'cast',name:'火攻',source:'c',targets:['d']}]};
assert.equal(U.collect(bad,state).out.length,0);
assert(!visual.some(e=>Object.hasOwn(e,'amount')||Object.hasOwn(e,'damage')));
console.log('PASS V2.0.4 Final: exact duel/response, flame cast only, chain counter + settled parity, valid heart/nonheart judgment, ambiguity/replay/private-outcome defenses');
