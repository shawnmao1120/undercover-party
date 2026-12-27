const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('lobby.html','utf8'),start=html.indexOf('function spaceWolvesVisible116()'),end=html.indexOf('function render(){',start);
assert(start>0&&end>start);
const children=[];let opened;
function el(tag){return{tag,dataset:{},style:{},children:[],setAttribute(){},append(...x){this.children.push(...x)}}}
const sandbox={view:'全部',query:'',spaceWolvesEnabled116:false,spaceWolvesPublic116:false,availableOnly116:false,norm116:s=>String(s||'').toLowerCase().trim(),document:{createElement:el},window:{open:(...x)=>{opened=x}}};
vm.createContext(sandbox);vm.runInContext(html.slice(start,end),sandbox);
assert.equal(sandbox.spaceWolvesVisible116(),false);
sandbox.spaceWolvesEnabled116=true;assert.equal(sandbox.spaceWolvesVisible116(),true);
sandbox.view='推理';sandbox.query='太空';assert.equal(sandbox.spaceWolvesVisible116(),true);
sandbox.query='三國殺';assert.equal(sandbox.spaceWolvesVisible116(),false);
sandbox.query='';sandbox.availableOnly116=true;assert.equal(sandbox.spaceWolvesVisible116(),false);
sandbox.availableOnly116=false;sandbox.view='收藏';assert.equal(sandbox.spaceWolvesVisible116(),false);
const card=sandbox.spaceWolvesCard116();assert.equal(card.dataset.spaceWolves,'playtest');card.children[1].onclick();
assert.deepEqual(opened,['/space-wolves/','_blank','noopener']);
sandbox.spaceWolvesPublic116=true;const pub=sandbox.spaceWolvesCard116();assert.equal(pub.dataset.spaceWolves,'public');assert.equal(pub.children[1].children[2].textContent,'公開遊玩');
sandbox.spaceWolvesPublic116=false;assert.equal(sandbox.spaceWolvesCard116().children[1].children[2].textContent,'私人封測入口');
assert(html.includes('if(showSpaceWolves)games.append(spaceWolvesCard116())'));
console.log('PASS lobby card gated by availability, category/search/filter, isolated new tab navigation');
