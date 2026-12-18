'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const root=__dirname,html=fs.readFileSync(path.join(root,'whitechapel.html'),'utf8');
const js=fs.readFileSync(path.join(root,'whitechapel.js'),'utf8'),mobile=fs.readFileSync(path.join(root,'wc134.js'),'utf8');
const part=html.split('/* WC380_PUBLIC_CRIME_MARKER_START */')[1].split('/* WC380_PUBLIC_CRIME_MARKER_END */')[0];
class E{
 constructor(tag,attrs={}){this.tag=tag;this.attrs={...attrs};this.children=[];this.style={};this.dataset={crimeId:attrs['data-crime-id']}}
 append(n){this.children.push(n)}
 replaceChildren(){this.children=[]}
 get firstElementChild(){return this.children[0]}
 setAttribute(k,v){this.attrs[k]=v}
 querySelector(sel){return this.children.find(x=>'.'+x.attrs.class===sel)||this.children.map(x=>x.querySelector(sel)).find(Boolean)}
}
const layer=new E('g');
const ctx=vm.createContext({nodes:[{id:'101',x:180,y:100},{id:'102',x:40,y:20},{id:'103',x:600,y:350},{id:'A',x:200,y:30}],$:id=>layer,el:(tag,attrs,parent)=>{const e=new E(tag,attrs);parent.append(e);return e},scale:1,tx:0,ty:0,view:{clientWidth:700,clientHeight:400}});
vm.runInContext(part+';this.api={wcPublicCrimeId,wcDrawPublicCrime,wcSizePublicCrime}',ctx);
const {wcPublicCrimeId:id,wcDrawPublicCrime:draw,wcSizePublicCrime:resize}=ctx.api;
for(const phase of ['setup','deploy','crime'])assert.equal(id({phase,crime:'101',jack:'102',targets:['103']}),'');
for(const phase of ['jack','move','action','nightEnd','end'])assert.equal(id({phase,crime:'101',jack:'102',hide:'103'}),'101');
assert.equal(id({phase:'jack',jack:'101',hide:'102',targets:['103']}),'');
assert.equal(id({phase:'jack',crime:'A'}),'');
assert.equal(id({phase:'jack',crime:'999'}),'');
draw({phase:'jack',crime:'101',jack:'102'});
assert.equal(layer.children.length,1);
let a=layer.firstElementChild;
assert.equal(a.attrs['data-crime-id'],'101');
assert.equal(a.attrs['pointer-events'],'none');
assert.equal(a.querySelector('.wcCrimeLabel').children[1].textContent,'案發點 101');
assert.equal(a.querySelector('.wcCrimeRing').attrs.r,13);
ctx.scale=.35;resize();
assert.equal(a.querySelector('.wcCrimeSymbol').attrs.transform,'scale('+1/.35+')');
assert.equal(a.querySelector('.wcCrimeRing').attrs.r,13);
ctx.scale=4;resize();assert.equal(a.querySelector('.wcCrimeRing').attrs.r,44);
ctx.tx=-3000;resize();assert.equal(a.style.display,'none');
ctx.scale=.35;ctx.tx=0;resize();assert.equal(a.style.display,'');
draw({phase:'move',crime:'101',jack:'103'});assert.equal(layer.children.length,1);
draw({phase:'setup',crime:null,targets:['103']});assert.equal(layer.children.length,0);
draw({phase:'action',crime:'102'});assert.equal(layer.firstElementChild.attrs['data-crime-id'],'102');
draw(null);assert.equal(layer.children.length,0);
assert.match(html,/<g id="wcCrimeMarker" pointer-events="none"/);
assert.match(html,/wcDrawPublicCrime\(game\);wcDrawPrivateFootprint\(game\);wcDrawFinalReveal\(game\);if\(game\)/);
assert.match(html,/function transform\(\).*wcSizePublicCrime\(\)/);
assert.match(js,/publicCrime=wcPublicCrimeId\(g\)/);assert.match(mobile,/crime=wcPublicCrimeId\(g\)/);
assert.match(js,/PW112\.post\('\/api'/);assert.match(html,/whitechapel\.js\?v=3\.8\.0-wc-api6/);
console.log('PASS public-only marker, phase guard, zoom/viewport scaling, redraw/no duplication, night reset, desktop/mobile status, previous API fix');
