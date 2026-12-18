'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const root=__dirname,html=fs.readFileSync(path.join(root,'whitechapel.html'),'utf8'),js=fs.readFileSync(path.join(root,'whitechapel.js'),'utf8'),mobile=fs.readFileSync(path.join(root,'wc134.js'),'utf8');
const source=html.split('/* WC380_PRIVATE_FOOTPRINT_START */')[1].split('/* WC380_PRIVATE_FOOTPRINT_END */')[0];
class E{
 constructor(tag,attrs={}){this.tag=tag;this.attrs={...attrs};this.children=[];this.style={};this.dataset={ownId:attrs['data-own-id']}}
 append(n){this.children.push(n)}
 replaceChildren(){this.children=[]}
 get firstElementChild(){return this.children[0]}
 setAttribute(k,v){this.attrs[k]=v}
 querySelector(sel){return this.children.find(x=>'.'+x.attrs.class===sel)||this.children.map(x=>x.querySelector(sel)).find(Boolean)}
}
const layer=new E('g');
const ctx=vm.createContext({nodes:[{id:'101',x:180,y:100},{id:'102',x:40,y:20},{id:'103',x:600,y:350},{id:'A',x:200,y:30}],$:id=>layer,el:(tag,attrs,parent)=>{const e=new E(tag,attrs);parent.append(e);return e},scale:1,tx:0,ty:0,view:{clientWidth:700,clientHeight:400}});
vm.runInContext(source+';this.api={wcPrivateJackId,wcDrawPrivateFootprint,wcSizePrivateFootprint}',ctx);
const {wcPrivateJackId:id,wcDrawPrivateFootprint:draw,wcSizePrivateFootprint:resize}=ctx.api;
for(const phase of ['jack','move','action','nightEnd','end']){
 assert.equal(id({phase,wcOnlineRole:0,jack:'101',hide:'102',mid:'103'}),'101');
 for(const role of [1,2,5,undefined,null,'0'])assert.equal(id({phase,wcOnlineRole:role,jack:'101'}),'');
}
for(const phase of ['setup','deploy','crime','lobby'])assert.equal(id({phase,wcOnlineRole:0,jack:'101'}),'');
assert.equal(id({phase:'jack',wcOnlineRole:0,jack:null,mid:'103'}),'');
assert.equal(id({phase:'jack',wcOnlineRole:0,jack:'101',cover:true}),'');
assert.equal(id({phase:'jack',wcOnlineRole:0,jack:'A'}),'');
draw({phase:'jack',wcOnlineRole:0,jack:'101'});let a=layer.firstElementChild;
assert.equal(a.attrs['data-own-id'],'101');assert.equal(a.attrs['pointer-events'],'none');
assert.equal(a.querySelector('.wcFootprintSymbol').children.length,2);
draw({phase:'move',wcOnlineRole:0,jack:'102'});a=layer.firstElementChild;
assert.equal(layer.children.length,1);assert.equal(a.attrs['data-own-id'],'102');
draw({phase:'action',wcOnlineRole:0,jack:'102'});a=layer.firstElementChild;assert.equal(a.attrs['data-own-id'],'102');
ctx.scale=.35;resize();assert.equal(a.querySelector('.wcFootprintSymbol').attrs.transform,'scale('+1/.35+')');
ctx.tx=-3000;resize();assert.equal(a.style.display,'none');ctx.tx=0;resize();assert.equal(a.style.display,'');
draw({phase:'action',wcOnlineRole:1,jack:'102'});assert.equal(layer.children.length,0);
draw({phase:'action',wcOnlineRole:0,jack:'102'});draw({phase:'setup',wcOnlineRole:0,jack:null});assert.equal(layer.children.length,0);
draw(null);assert.equal(layer.children.length,0);
assert.match(html,/wcDrawPrivateFootprint\(game\)/);assert.match(html,/wcSizePublicCrime\(\);wcSizePrivateFootprint\(\)/);
assert.match(js,/wcOnlineRole:d\.role/);assert.match(js,/if\(!d\.g\)\{if\(game\)\{game=null/);
assert.match(mobile,/wcPrivateJackId\(\{\.\.\.g,wcOnlineRole:d\.role\}\)/);
console.log('PASS authenticated own-role marker, turn transition persistence, no hidden preview/intermediate path, role/lobby reset, zoom and hit-test isolation');
