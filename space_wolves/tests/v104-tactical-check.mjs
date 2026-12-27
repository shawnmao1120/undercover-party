import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {isFree as serverFree,lineVisible as serverVisible,SPAWN_POINTS} from '../dist/server/index.js';

const dummy={getContext(){return{}},classList:{add(){},remove(){}},style:{}};
const sandbox={document:{getElementById:()=>dummy,querySelectorAll:()=>[]},innerWidth:1280,innerHeight:800,console,setTimeout:()=>0,clearTimeout(){}};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('dist/game.js','utf8').split("window.addEventListener('keydown'")[0],sandbox);
const run=src=>vm.runInContext(src,sandbox);
const plain=src=>JSON.parse(JSON.stringify(run(src)));
// Previous V1.0.3 distances were measured using the same four endpoints and
// exact same cardinal BFS. Validate the four purposeful shortcuts.
const pairs=[
 {from:[17.5,5.5],to:[28.5,6.5],baseline:24},
 {from:[29.5,22.5],to:[39.5,22.5],baseline:24},
 {from:[49.5,22.5],to:[58.5,22.5],baseline:23},
 {from:[17.5,40.5],to:[28.5,40.5],baseline:27},
];
for(const route of pairs){
 const start=route.from.join(','),end=route.to.join(',');
 const result=plain(`(()=>{const path=findPath(${start},${end}),[x,y]=[${start}],p={x,y};for(const [tx,ty] of [...path,[${end}]])for(let i=0;i<100;i++){const dx=tx-p.x,dy=ty-p.y,d=Math.hypot(dx,dy);if(d<.025)break;const step=Math.min(.06,d);move(p,dx/d*step,dy/d*step)}return {length:path.length,hit:Math.hypot(p.x-(${route.to[0]}),p.y-(${route.to[1]}))<.05}})()`);
 assert(result.length>0&&result.length<route.baseline&&result.hit);
 route.current=result.length;
}
// Identical collision for every tile center, new routes included.
const tiles=plain('grid.flatMap((row,y)=>row.map((_,x)=>[x+.5,y+.5,isFree(x+.5,y+.5)]))');
for(const [x,y,free] of tiles)assert.equal(serverFree(x,y),free,`client/server collision: ${x},${y}`);
const coverPairs=[
 [17.5,5.5,21.5,5.5],[4.5,21.1,8.5,21.1],[48.5,19.5,48.5,24.5],[37.5,38.6,41.5,38.6]
];
for(const [x,y,tx,ty] of coverPairs){
 assert(serverFree(x,y)&&serverFree(tx,ty));
 assert(!serverVisible(x,y,tx,ty,null,8.4)&&!serverVisible(tx,ty,x,y,null,8.4));
 assert.equal(run(`lineVisible(${x},${y},${tx},${ty},null,8.4)`),false);
 const len=run(`findPath(${x},${y},${tx},${ty}).length`);assert(len>Math.floor(Math.hypot(tx-x,ty-y)),'cover still has a walkable detour');
}
assert.equal(run('rooms.length'),18);assert.equal(run('grid.flat().filter(Boolean).length'),1965);
assert.equal(tiles.filter(r=>r[2]).length,1836);
assert(SPAWN_POINTS.every(([x,y])=>serverFree(x,y)));
const connections=plain('tacticalPaths.map(p=>[p.x,p.y,p.w,p.h])');
for(const [x,y,w,h] of connections)for(let dx=0;dx<w;dx++)for(let dy=0;dy<h;dy++)assert(serverFree(x+dx+.5,y+dy+.5));
assert(plain('tacticalCover.map(p=>[p.x,p.y])').every(([x,y])=>!serverFree(x,y)));
console.log('PASS V1.0.4 routes and full map parity',JSON.stringify({routes:pairs,tiles:1965,walkable:1836,cover:4,checked:tiles.length}));
// Re-use the actual practice engine, excluding its DOM controller binding.
const solo=fs.readFileSync('dist/solo-ai.js','utf8');
const classEnd=solo.indexOf('\n(() => {');
assert(classEnd>0,'practice engine boundary');
vm.runInContext(solo.slice(0,classEnd),sandbox);
const balance=plain(`(()=>{
 const cases=[4,6,7,10,11,15].map(count=>{const m=new PracticeMatch({count,tempo:'scaled',faction:'crew'});m.start();const sight=m.radius(m.me);m.me.alive=false;return [count,sight,m.radius(m.me)]});
 const classic=new PracticeMatch({count:15,tempo:'classic',faction:'crew'});
 const expert=new PracticeMatch({count:15,tempo:'scaled',advanced:true,expert:true,events:true,faction:'crew'});expert.start();
 const scout=expert.players.find(p=>p.specialty==='scout');const base=expert.radius(scout);expert.spaceEvent={type:'dust',until:1};const blockedDust=!expert.scout(scout);expert.spaceEvent=null;
 expert.sabotage={state:'active',type:'blackout'};const blockedBlackout=!expert.scout(scout);expert.sabotage=null;
 const canUse=expert.scout(scout),upgrade=expert.radius(scout),once=!expert.scout(scout);expert.time+=13;
 return {cases,classic:classic.radius(classic.me),base,blockedDust,blockedBlackout,canUse,upgrade,once,expired:expert.radius(scout)}
})()`);
assert.deepEqual(balance.cases,[[4,6.6,6.6],[6,6.6,6.6],[7,6,6.6],[10,6,6.6],[11,5.4,6.6],[15,5.4,6.6]]);
assert.equal(balance.classic,6.6);assert.equal(balance.base,5.4);assert(balance.blockedDust&&balance.blockedBlackout&&balance.canUse&&balance.once);assert.equal(balance.upgrade,8.4);assert.equal(balance.expired,5.4);
console.log('PASS V1.0.4 scaled practice sight and specialist guards',JSON.stringify(balance));
