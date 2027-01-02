const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const rootDir=path.resolve(__dirname,'..');
class El{
 constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.style={setProperty:(k,v)=>this.style[k]=v};this.dataset={};this.attrs={};this.disabled=false;this.open=false}
 append(...items){this.children.push(...items)}
 setAttribute(k,v){this.attrs[k]=String(v)}
 replaceChildren(...items){this.children=items}
 get textContent(){return (this._text||'')+this.children.map(x=>x.textContent||'').join('')}
 set textContent(v){this._text=String(v)}
}
const flat=e=>[e,...(e.children||[]).flatMap(flat)];
const document={createElement(tag){return new El(tag,this)},getElementById(id){return flat(this.head).find(x=>x.id===id)||null}};
document.head=document.createElement('head');
const context={document};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(rootDir,'dist/remake-characters.js'),'utf8'),context);
const {SWCharacterPicker:picker}=context;
const chars=Array.from({length:15},(_,id)=>({id,name:'角色 '+id,title:'套裝 '+id,color:'#'+String(id).padStart(6,'0')}));
const me={id:'host',characterId:1,host:true},guest={id:'guest',characterId:2,name:'Guest'},bot={id:'bot',characterId:3,name:'Bot',bot:true};
const room={code:'ABCDEF',phase:'lobby',epoch:0,characterMode:true,characters:chars,roster:[me,guest,bot],capacity:8};
const host=document.createElement('div'),calls=[];const choose=(...args)=>calls.push(args);
let expanded;
const ui=picker.render(host,room,me,choose,{base:'/space-wolves-remake-beta1',onToggle:v=>expanded=v});
assert(ui);assert.equal(ui.tagName,'section');assert.equal(ui.dataset.expanded,'false');
const cards=flat(ui).filter(x=>x.className==='swCharCard');assert.equal(cards.length,15);
assert.equal(cards[1].dataset.state,'mine');assert(cards[1].disabled);assert.equal(cards[2].dataset.state,'taken');assert(cards[2].disabled);assert.equal(cards[3].dataset.state,'bot');assert(!cards[3].disabled);
cards[2].onclick();assert.equal(calls.length,0);cards[3].onclick();assert.deepEqual(calls[0],[3,1]);
cards[14].onclick();assert.deepEqual(calls[1],[14,1]);const toggle=flat(ui).find(x=>x.className==='swCharToggle');assert.equal(toggle.attrs['aria-expanded'],'false');toggle.onclick();assert.equal(expanded,true);assert.equal(ui.dataset.expanded,'true');assert.equal(toggle.attrs['aria-expanded'],'true');toggle.onclick();assert.equal(expanded,false);assert.equal(ui.dataset.expanded,'false');
assert(flat(ui).some(x=>x.style.backgroundImage?.includes('characters-beta2.webp')));
const busy=document.createElement('div');picker.render(busy,room,me,choose,{disabled:true,open:true});assert(flat(busy).filter(x=>x.className==='swCharCard').every(x=>x.disabled));
assert.equal(picker.render(document.createElement('div'),{...room,characterMode:false},me,choose),null);
assert.equal(flat(document.head).filter(x=>x.id==='swCharacterPickerStyle').length,1);
const page=fs.readFileSync(path.join(rootDir,'../lobby.html'),'utf8'),network=fs.readFileSync(path.join(rootDir,'dist/network.js'),'utf8');
assert(page.includes("swAct114('selectCharacter',{characterId,expectedCharacterId})"));
assert(page.includes('swQueuedCharacter114={code:room.code,epoch:room.epoch,data}'));
assert(network.includes("act('selectCharacter',{characterId,expectedCharacterId})"));
assert(network.includes("if(room.characterMode){"));
assert(document.head.children[0].textContent.includes('@media(min-width:1024px)'));
assert(document.head.children[0].textContent.includes('.swCharBox[data-expanded="false"] .swCharContents{display:block}'));
assert(page.includes('swWaitingMain114')&&page.includes('SWCharacterPicker.render(pickerParent'));
assert(network.includes('netWaitingSplit'));
console.log('PASS shared 15-card UI, selected/occupied/AI/free state, lock and click handlers, mobile CSS, both waiting-room bindings');
(async()=>{
 // Real platform adapter: a player's selection made during background sync is queued,
 // and repeated clicks are collapsed to the last intended character.
 const a=page.indexOf('let swListBusy114=false'),b=page.indexOf("fetch('/space-wolves-remake-beta1/availability'",a);
 const status={room,me};const calls=[];let releaseSync,releaseSelect;
 const sandbox={state:status,document:{hidden:false},clearTimeout(){},setTimeout(){return 1},info(){},$:()=>null,storage:new Map(),fakeCall:(action,data)=>{calls.push({action,data});return new Promise(resolve=>{if(action==='sync')releaseSync=resolve;else if(action==='selectCharacter')releaseSelect=resolve;else throw Error(action)})}};
 vm.createContext(sandbox);vm.runInContext(page.slice(a,b),sandbox);
 vm.runInContext("swState114=state;swRead114=k=>k===swSessionKey114?{token:'token',code:'ABCDEF'}:null;swStore114=()=>{};swCall114=fakeCall;swPaintWait114=()=>{};",sandbox);
 const running=sandbox.swAct114('sync');await sandbox.swAct114('selectCharacter',{characterId:9,expectedCharacterId:1});await sandbox.swAct114('selectCharacter',{characterId:14,expectedCharacterId:1});assert.equal(calls.length,1);
 releaseSync(status);await running;
 assert.equal(calls.length,2);assert.equal(calls[1].action,'selectCharacter');assert.equal(calls[1].data.characterId,14);
 releaseSelect({room:{...room,roster:[{...me,characterId:14},guest,bot]},me:{...me,characterId:14}});await new Promise(r=>setImmediate(r));
 assert.equal(calls.length,2);console.log('PASS room sync queues newest explicit character pick, no duplicate actions');
})().catch(e=>{console.error(e);process.exitCode=1});
