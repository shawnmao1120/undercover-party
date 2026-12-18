'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const html=read('whitechapel.html'),desktop=read('whitechapel.js'),mobile=read('wc134.js');
const source=html.split('/* WC380_TRAVEL_UI_START */')[1].split('/* WC380_TRAVEL_UI_END */')[0];
const elements=new Map();
function element(id){
 if(!elements.has(id)){const c=new Set();elements.set(id,{hidden:false,disabled:false,textContent:'',attrs:{},classList:{toggle(k,v){v?c.add(k):c.delete(k)},contains(k){return c.has(k)}},setAttribute(k,v){this.attrs[k]=v}})}
 return elements.get(id)
}
const context=vm.createContext({$:element});vm.runInContext(source+';this.selection=wcTravelSelection;this.paint=wcPaintTravel',context);
const {selection,paint}=context,g={phase:'jack',coaches:2,alleys:1,turn:1,mid:null};
for(const mode of ['walk','coach','alley']){
 const x=paint(g,0,mode,true);assert.equal(x.selected,mode);assert.match(x.text,/同步中/);
 for(const k of ['walk','coach','alley']){assert.equal(element(k).classList.contains('wcTravelSelected'),k===mode);assert.equal(element(k).attrs['aria-pressed'],String(k===mode));assert.equal(element(k).textContent.startsWith('✓ '),k===mode)}
 assert.equal(element('wcTravelStatus').hidden,false);
}
assert.match(paint(g,0,'coach').text,/目前選擇：馬車/);assert.match(element('coach').textContent,/2/);
assert.equal(paint({...g,mid:'TEST'},0,'walk').selected,'coach');assert.match(element('wcTravelStatus').textContent,/已選定/);
for(const k of ['walk','coach','alley'])assert.equal(element(k).disabled,true);
paint({...g,coaches:0,alleys:0},0,'walk');assert.equal(element('coach').disabled,true);assert.equal(element('alley').disabled,true);
for(const role of [1,2,3,4,5]){
 assert.equal(paint(g,role,'coach'),null);assert.equal(element('wcTravelStatus').hidden,true);assert.equal(element('wcTravelStatus').textContent,'');
 for(const k of ['walk','coach','alley']){assert.equal(element(k).attrs['aria-pressed'],'false');assert.equal(element(k).classList.contains('wcTravelSelected'),false);assert.equal(element(k).disabled,true);assert.doesNotMatch(element(k).textContent,/✓|（/)}
}
for(const phase of ['setup','move','action','nightEnd','end'])assert.equal(selection({...g,phase},0,'coach'),null);
assert.match(desktop,/wcPaintTravel\(state.g,state.role,mode,true\)/);
assert.match(desktop,/d\.g\.mid&&mode!=='coach'/);
assert.match(mobile,/move\(\$\('wcTravelStatus'\),bar\)/);
assert.match(html,/wc-api8/);
console.log('PASS selected button, instant pending indicator, remaining charges, locked selection, unavailable actions, role privacy, mobile placement and reload recovery');
