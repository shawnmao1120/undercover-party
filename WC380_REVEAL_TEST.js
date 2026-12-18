'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'whitechapel.html'),'utf8'),js=fs.readFileSync(path.join(__dirname,'whitechapel.js'),'utf8'),mobile=fs.readFileSync(path.join(__dirname,'wc134.js'),'utf8');
const source=html.split('/* WC380_FINAL_REVEAL_START */')[1].split('/* WC380_FINAL_REVEAL_END */')[0];
class E{
 constructor(tag,attrs={}){this.tag=tag;this.attrs={...attrs};this.children=[];this.style={};this.dataset={finalNode:attrs['data-final-node'],labelWidth:attrs['data-label-width']}}
 append(n){this.children.push(n)} replaceChildren(){this.children=[]} setAttribute(k,v){this.attrs[k]=v}
 querySelector(sel){return this.children.find(x=>'.'+x.attrs.class===sel)||this.children.map(x=>x.querySelector(sel)).find(Boolean)}
}
const layer=new E('g'),ctx=vm.createContext({nodes:[{id:'101',x:180,y:100},{id:'102',x:40,y:20}],$:id=>layer,el:(tag,attrs,parent)=>{const e=new E(tag,attrs);parent.append(e);return e},scale:1,tx:0,ty:0,view:{clientWidth:700,clientHeight:400}});
vm.runInContext(source+';this.api={wcSpecialMoveNotice,wcFinalReveal,wcFinalRevealText,wcDrawFinalReveal,wcSizeFinalReveal}',ctx);
const {wcSpecialMoveNotice:notice,wcFinalReveal:reveal,wcFinalRevealText:label,wcDrawFinalReveal:draw,wcSizeFinalReveal:resize}=ctx.api;
assert.match(notice({lastSpecialMove:'coach'}),/馬車/);assert.match(notice({lastSpecialMove:'alley'}),/小巷/);assert.equal(notice({lastSpecialMove:'walk'}),'');
for(const phase of ['setup','jack','action','move','nightEnd']){assert.equal(reveal({phase,resultReveal:{hide:'101',position:'102'}}),null);draw({phase,resultReveal:{hide:'101',position:'102'}});assert.equal(layer.children.length,0)}
assert.equal(reveal({phase:'end',hide:'101',jack:'102'}),null);
assert.match(label({phase:'end',resultReveal:{hide:'101',position:'102'}}),/藏身處.*最終位置/);
draw({phase:'end',resultReveal:{hide:'101',position:'102'}});assert.equal(layer.children.length,2);
for(const a of layer.children)assert.equal(a.attrs['pointer-events'],'none');
ctx.scale=.35;resize();assert.equal(layer.children[0].querySelector('.wcRevealSymbol').attrs.transform,'scale('+1/.35+')');
draw({phase:'end',resultReveal:{hide:'101',position:'101'}});assert.equal(layer.children.length,1);assert.match(layer.children[0].querySelector('.wcRevealLabel').children[1].textContent,/藏身處／最終位置/);
draw({phase:'setup',resultReveal:null});assert.equal(layer.children.length,0);
assert.match(js,/wcSpecialMoveNotice\(g\)/);assert.match(js,/wcFinalRevealText\(g\)/);
assert.match(mobile,/wcSpecialMoveNotice\(g\)/);assert.match(mobile,/wcFinalRevealText\(g\)/);
console.log('PASS notification enum, end-only reveal guard, two or combined markers, scaling, new game cleanup, desktop/mobile summary');
