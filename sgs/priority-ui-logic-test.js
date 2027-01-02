'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class El{
 constructor(tag){this.tagName=tag;this.children=[];this.parentElement=null;this.dataset={};this.events={};this.open=false;this.hidden=false;this.className='';this.style={setProperty(){}};this.classList={contains:n=>this.className.split(' ').includes(n),toggle:(n,active)=>{let c=new Set(this.className.split(' ').filter(Boolean));active?c.add(n):c.delete(n);this.className=[...c].join(' ')}}}
 append(...els){for(const e of els){if(e.parentElement)e.parentElement.children=e.parentElement.children.filter(x=>x!==e);this.children.push(e);e.parentElement=this}}
 replaceChildren(...els){this.children.forEach(e=>e.parentElement=null);this.children=[];this.append(...els)}
 setAttribute(k,v){(this.attrs??={})[k]=v}
 querySelectorAll(t){return all(this).filter(e=>e.tagName===t)}
 addEventListener(k,f){(this.events[k]??=[]).push(f)}
 showModal(){this.open=true}
 close(){this.open=false;for(const f of this.events.close||[])f()}
}
const body=new El('body');body.className='battle';const head=new El('head');
const all=(e)=>[e,...e.children.flatMap(all)],find=id=>all(body).find(e=>e.id===id),buttons=(e)=>all(e).filter(n=>n.tagName==='button');
const actions=new El('div');actions.id='actions';const legacy=new El('button');legacy.textContent='♥5 桃';const skill=new El('button');skill.textContent='其他技能';actions.append(legacy,skill);body.append(actions);
const events=[],base=[],effects=[],context={document:{createElement:t=>new El(t),getElementById:find,body,head},sourceCards:{桃:'fixture:peach',殺:'fixture:slash'},newArt:{桃:true,殺:true},shortEffects:{桃:'回復1點體力',殺:'造成1點傷害'},descriptions:{},effectsEnabled:true,performance:{now:()=>100},setInterval:()=>{},MutationObserver:class{observe(){}},syncChoice:v=>base.push(v.pending?.actor),battleEffects:v=>effects.push(v),call:async(action,a)=>{events.push({action,a})},skillDialog:(id,title)=>{const d=new El('dialog');d.id=id;d.textContent=title;body.append(d);return d},skillBtn:(e,t,fn)=>{const b=new El('button');b.textContent=t;b.onclick=fn;e.append(b);return b},sgsRc2Warn:()=>{},window:{}};
vm.createContext(context);
const script=fs.readFileSync(__dirname+'/mobile135.js','utf8').split('// Public harvest P0 —')[1];
vm.runInContext('// Public harvest P0 —'+script,context);
const players=[{id:'a',name:'A',hero:'張飛',alive:true,equip:{}},{id:'b',name:'B',hero:'陸遜',alive:true,equip:{armor:{name:'仁王盾'}}}];
let v={started:true,code:'T',matchId:'1',revision:1,deadline:10000,serverNow:100,me:'a',turn:'a',phase:'harvest',pending:{actor:'a',cardName:'五穀豐登'},players,pool:[{id:4,name:'桃',suit:'♥',rank:5}],hand:[{id:1,name:'殺',suit:'♠'},{id:2,name:'殺',suit:'♥'},{id:3,name:'閃',suit:'♣'}],harvestPublic:{id:1,source:'a',order:['a','b'],current:'a',cards:[{id:4,name:'桃',suit:'♥',rank:5,pickedBy:null}],skipped:[],complete:false}};
const snapshot=v=>{context.roomFlowState123=v;context.syncChoice(v);context.battleEffects(v)};
(async()=>{
 snapshot(v);assert.equal(base.at(-1),null);assert.equal(effects.at(-1),v);assert(!find('pwHarvestModal'));assert.equal(find('pwHarvestPublic').parentElement,body);assert(legacy.classList.contains('phLegacyPick'));assert(!skill.classList.contains('phLegacyPick'));
 const b=buttons(find('pwHarvestPublic'))[0];assert.equal(all(b).find(e=>e.tagName==='img').src,'fixture:peach');assert.equal(all(b).find(e=>e.tagName==='figcaption').textContent,'♥5');assert.equal(all(b).find(e=>e.tagName==='small').textContent,'回復1點體力');assert(!b.disabled);
 await buttons(find('pwHarvestPublic'))[0].onclick();assert.equal(events.at(-1).a.cardId,4);
 snapshot({...v,pending:{actor:'b'},harvestPublic:{...v.harvestPublic,current:'b',cards:[{...v.harvestPublic.cards[0],pickedBy:'a'}]}});assert(buttons(find('pwHarvestPublic'))[0].disabled);assert(buttons(find('pwHarvestPublic'))[0].classList.contains('phTaken'));assert.equal(all(buttons(find('pwHarvestPublic'))[0]).find(e=>e.tagName==='img').src,'fixture:peach');
 snapshot({...v,phase:'counter'});assert.equal(base.at(-1),'a');assert(find('pwHarvestPublic').classList.contains('phDock'));assert(!legacy.classList.contains('phLegacyPick'));assert(buttons(find('pwHarvestPublic'))[0].disabled);
 snapshot({...v,phase:'lianying'});assert.equal(base.at(-1),'a');assert(find('pwHarvestPublic').classList.contains('phDock'));assert.equal(find('pwHarvestPublic').parentElement,body);
 const play={...v,phase:'play',pending:null,harvestPublic:null};snapshot(play);assert(find('pwHarvestPublic').hidden);
 let result=context.call('play',{cardId:1,target:'b'});assert(find('sgsShieldConfirm').open);buttons(find('sgsShieldConfirm'))[0].onclick();await result;assert.equal(events.length,1);
 result=context.call('play',{cardId:1,target:'b'});buttons(all(body).filter(e=>e.id==='sgsShieldConfirm').at(-1))[1].onclick();await result;assert.equal(events.at(-1).a.cardId,1);
 await context.call('play',{cardId:2,target:'b'});assert.equal(events.at(-1).a.cardId,2);
 snapshot({...play,cards14:{armorOff:['b']}});await context.call('play',{cardId:1,target:'b'});assert.equal(events.at(-1).a.cardId,1);
 snapshot({...play,players:[{...players[0],equip:{weapon:{name:'青釭劍'}}},players[1]]});await context.call('play',{cardId:1,target:'b'});assert.equal(events.at(-1).a.cardId,1);
 snapshot({...play,players:[{...players[0],equip:{weapon:{name:'丈八蛇矛'}}},players[1]]});result=context.call('play',{cardIds:[1,3],target:'b'});assert(all(body).filter(e=>e.id==='sgsShieldConfirm').at(-1).open);buttons(all(body).filter(e=>e.id==='sgsShieldConfirm').at(-1))[0].onclick();await result;const before=events.length;await context.call('play',{cardIds:[1,2],target:'b'});assert.equal(events.length,before+1);
 snapshot(play);result=context.call('play',{cardId:1,target:'b'});snapshot({...play,revision:2});await result;assert.equal(events.length,before+1);assert(!all(body).filter(e=>e.id==='sgsShieldConfirm').at(-1).open);
 console.log('PASS P1a: existing card art and suit/effect labels, public selection and original FX payload, original counter/skill UI, hide legacy buttons only, shield warning/cancel/confirm/bypass, stale-state cancellation');
})().catch(e=>{console.error(e);process.exitCode=1});
