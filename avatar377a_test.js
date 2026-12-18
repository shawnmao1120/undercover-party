/* Test catalog IDs, new picker and SGS seat renderer without external browser dependencies. */
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=__dirname;
require('./avatars377a.js');
const A=global.PWAvatar377a;
assert.deepStrictEqual(A.groups.map(x=>x.items.length),[20,10,10,10,10]);
assert.equal(new Set(A.items.map(x=>x.src)).size,60);assert.equal(A.frames.length,8);
for(let i=0;i<60;i++)for(let j=0;j<8;j++){
 const v=A.info('pw'+i+'f'+j);assert.equal(v.index,i);assert.equal(v.frame,j);assert.equal(v.src,A.items[i].src);assert.ok(fs.existsSync(path.join(root,v.src)));
}
for (const bad of [undefined,null,'a0f0','a119f7','turtle12','😀','pw60f0','pw01f0','pw0f8','pw0f0\n',{},'../../'])assert.equal(A.normalize(bad),'pw0f0');
class N {
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.attributes={};this.style={setProperty:(k,v)=>this.style[k]=v};this.scrollTop=0;this.value='';}
 append(...children){this.children.push(...children)}
 replaceChildren(...children){this.children=children}
 setAttribute(k,v){this.attributes[k]=v}
 querySelector(tag){return this.children.find(n=>n.tag===tag)}
 dispatchEvent(){updateAvatarPicker()}
}
const elements={avatar:new N('select'),avatarSelected:new N('summary'),avatarOptions:new N('div'),avatarPicker:new N('details'),pcEdit:new N('section')};
global.$=i=>elements[i];global.document={createElement:tag=>new N(tag),createTextNode:s=>s};let persisted={};global.localStorage={setItem:(k,v)=>persisted[k]=v,getItem:k=>persisted[k]||null};
elements.avatar.value=A.DEFAULT;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const options=[...html.matchAll(/<option value="(pw\d+f\d+)">/g)].map(m=>m[1]);assert.equal(options.length,480);assert.equal(new Set(options).size,480);
assert(!html.includes('const avatarArt='));assert(!html.includes('function legacyAvatarNode'));
const block=html.slice(html.indexOf('const frameColors=PWAvatar377a'),html.indexOf('let roster=[]',html.indexOf('const frameColors=PWAvatar377a')));
vm.runInThisContext(block);
elements.pcEdit.scrollTop=175;
updateAvatarPicker();
assert.equal(elements.pcEdit.scrollTop,175);
const cats=()=>elements.avatarOptions.children[0].children,frames=()=>elements.avatarOptions.children[1].children,portraits=()=>elements.avatarOptions.children[2].children;
assert.equal(cats().length,5);assert.equal(frames().length,8);assert.equal(portraits().length,20);
for(let k=0;k<5;k++){elements.pcEdit.scrollTop=175+k;cats()[k].onclick();assert.equal(elements.pcEdit.scrollTop,175+k);assert.equal(portraits().length,k===0?20:10);portraits().at(-1).onclick();frames()[7].onclick();assert.equal(A.info(elements.avatar.value).frame,7);assert.equal(persisted.partyAvatar,elements.avatar.value);assert.equal(portraits().at(-1).attributes['aria-pressed'],'true');assert.equal(elements.pcEdit.scrollTop,175+k)}
assert.equal(elements.avatar.value,'pw59f7');
assert.match(html,/#profileDialog #pcEdit #avatarOptions\{[^}]*height:auto!important;max-height:none!important;overflow:visible!important/);
assert.match(html,/#profileDialog #pcEdit\{overflow-y:auto;overflow-x:hidden;scrollbar-gutter:stable\}/);
assert(!block.includes('root.scrollTop'));
assert.equal(avatarNode('a119f7').querySelector('img').src,A.items[0].src);
assert.equal(avatarNode('pw59f7').querySelector('img').src,A.items[59].src);
const sgs=fs.readFileSync(path.join(root,'sgs','index.html'),'utf8');
assert(!sgs.includes('const platformAvatars='));
vm.runInThisContext(sgs.slice(sgs.indexOf('function seatAvatar(a)'),sgs.indexOf('const $=id=>',sgs.indexOf('function seatAvatar(a)'))));
assert.equal(seatAvatar('pw59f7').src,A.items[59].src);assert.equal(seatAvatar('a0f0').src,A.items[0].src);
console.log('PASS 60 portraits, 480 valid IDs, retired/invalid IDs, 5 picker groups, frame selection, local persistence SGS rendering, one scroll surface declaration and preserved outer scroll position');
