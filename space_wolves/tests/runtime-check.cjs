const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const noOp=()=>{};const gradient={addColorStop:noOp};const calls={fill:0,drawImage:0};
const ctx=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,measureText:text=>({width:String(text).length*7}),fill(){calls.fill++},drawImage(){calls.drawImage++}},{get(o,k){return k in o?o[k]:noOp}});
function el(id){return {id,width:264,height:172,clientWidth:1280,clientHeight:800,hidden:true,disabled:false,style:{},classList:{add:noOp,remove:noOp,toggle:noOp},setAttribute(k,v){this[k]=v},addEventListener:noOp,getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:1280,height:800})}}
const elements={};const get=id=>elements[id]??=el(id);const doc={getElementById:get,querySelectorAll:()=>[],querySelector:()=>get('dialog'),createElement:()=>el('cache'),activeElement:null,documentElement:el('html')};
const sandbox={document:doc,window:{addEventListener:noOp},innerWidth:1280,innerHeight:800,devicePixelRatio:1,requestAnimationFrame:noOp,setTimeout:()=>0,clearTimeout:noOp,console};
vm.createContext(sandbox);vm.runInContext(fs.readFileSync('dist/game.js','utf8'),sandbox);
const test=vm.runInContext(`(()=>{
frame(16);
const visibleCount=visibilityPoly.length;const cacheSize=[floorCache.width,floorCache.height];
toggleVision();const fullVision=!visionEnabled;frame(32);
toggleVision();const normalVision=visionEnabled;
const h=hatches[0];player.x=h.x;player.y=h.y;near=nearest();const hatchFound=near?.type==='hatch';interact();
$('travelHatch').onclick();const transported=player.x===h.dest.x&&player.y===h.dest.y;const closed=$('modal').hidden;
frame(48);const atDest=tile(player.x,player.y).name===h.dest.room;
reset();frame(64);return {visibleCount,cacheSize,fullVision,normalVision,hatchFound,transported,closed,atDest,spawn:player.x===SPAWN.x&&player.y===SPAWN.y,resetUI:$('interact').disabled}
})()`,sandbox);
console.log(test,calls);assert.equal(test.visibleCount,192);assert(test.cacheSize.every(v=>v<4097));assert(test.fullVision&&test.normalVision&&test.hatchFound&&test.transported&&test.closed&&test.atDest&&test.spawn&&test.resetUI);assert(calls.drawImage>=4);
console.log('PASS: full script initialization, 4 render frames, vision toggle and fog polygon, hatch modal/transport, reset');
// All four puzzle styles work through real UI handlers in solo canvas/DOM simulation.
const puzzle=vm.runInContext(`(()=>{
 taskAssignment=(1<<tasks.length)-1;
 tasks.forEach(t=>t.done=false);
 const byType=type=>tasks.find(t=>t.type===type);
 openTaskPuzzle(byType('comms'));for(const key of [3,1,4,2])$('taskKey'+key).onclick();
 openTaskPuzzle(byType('oxygen'));for(let i=0;i<4;i++)$('taskKey'+i).onclick();
 openTaskPuzzle(byType('med'));$('powerRange').value='20';$('powerRange').oninput();const wrong=$('confirmPower').disabled;$('powerRange').value='50';$('powerRange').oninput();$('confirmPower').onclick();
 openTaskPuzzle(byType('cargo'));for(const key of [0,4,1,7,2,5,3,6])$('matchKey'+key).onclick();
 return {wrong,completed:['comms','oxygen','med','cargo'].every(t=>byType(t).done),count:tasks.filter(t=>t.done).length,closed:$('modal').hidden}
})()`,sandbox);
assert(puzzle.wrong&&puzzle.completed&&puzzle.closed);assert.equal(puzzle.count,4);
console.log('PASS Alpha 0.7: sequence, switch, calibration slider and paired-label puzzle controls');
