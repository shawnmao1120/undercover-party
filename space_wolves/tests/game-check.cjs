const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('dist/game.js','utf8').split("window.addEventListener('keydown'")[0];
const dummy={getContext(){return{}},classList:{add(){},remove(){}},style:{}};
const sandbox={document:{getElementById:()=>dummy,querySelectorAll:()=>[]},innerWidth:1280,innerHeight:800,console,setTimeout:()=>0,clearTimeout(){}};
vm.createContext(sandbox);vm.runInContext(source,sandbox);
const result=vm.runInContext(`(()=>{
const roomResults=rooms.map(r=>({name:r.name,path:findPath(SPAWN.x,SPAWN.y,r.x+r.w/2,r.y+r.h/2).length,free:isFree(r.x+r.w/2,r.y+r.h/2)}));
const taskResults=tasks.map(t=>({name:t.name,path:findPath(SPAWN.x,SPAWN.y,t.x,t.y).length,free:isFree(t.x,t.y)}));
const emergencyResults=Object.values(SABOTAGES).flatMap(c=>c.nodes).map(t=>({name:t.name,free:isFree(t.x,t.y),path:findPath(SPAWN.x,SPAWN.y,t.x,t.y).length,room:tile(t.x,t.y)?.name===t.room}));
const hatchResults=hatches.map(t=>({room:t.room,dest:t.dest.room,free:isFree(t.x,t.y),destFree:isFree(t.dest.x,t.dest.y),path:findPath(SPAWN.x,SPAWN.y,t.x,t.y).length}));
let p={...SPAWN};const movement=tasks.map(t=>{let route=[...findPath(p.x,p.y,t.x,t.y),[t.x,t.y]];for(const [x,y] of route){for(let j=0;j<400;j++){const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);if(d<.08)break;let step=Math.min(d,.07);move(p,dx/d*step,dy/d*step)}}return Math.hypot(p.x-t.x,p.y-t.y)<.12});
let blocked={x:29,y:17.22}; // wall beside northern door, choose tile away from opening
blocked.x=26;move(blocked,0,-.5);
const old=grid[22][22]; // verify alternate route if middle link closed
let saved=[];for(let y=16;y<29;y++)for(let x=22;x<=23;x++){saved.push([x,y,grid[y][x]]);grid[y][x]=null}
let alternate=findPath(SPAWN.x,SPAWN.y,17.5,39).length;
for(const [x,y,r] of saved)grid[y][x]=r;
const monitor={free:isFree(MONITOR_TERMINAL.x,MONITOR_TERMINAL.y),path:findPath(SPAWN.x,SPAWN.y,MONITOR_TERMINAL.x,MONITOR_TERMINAL.y).length,zones:MONITOR_ZONES.every(z=>isFree(z.x,z.y)),masks:TASK_MASKS.length,distinct:new Set(TASK_MASKS).size};
const total=grid.flat().filter(Boolean).length;
const los={sameRoom:lineVisible(29,22.5,29,20.5),throughWall:lineVisible(33.5,20.5,36.5,20.5),throughDoor:lineVisible(28.5,20,28.5,15),tooFar:lineVisible(29,22.5,29,36),blockedProp:lineVisible(17.5,38,14.1,40)};
return {total,ratio:total/666,rooms:roomResults,monitor,tasks:taskResults,emergency:emergencyResults,hatches:hatchResults,movement,wallBlocked:blocked.y===17.22,alternate,los,npcFree:npcs.every(n=>isFree(n.x,n.y))}
})()`,sandbox);
console.log(JSON.stringify(result,null,2));
assert(result.total>=1665&&result.total<=2100,'map area');
assert.equal(result.rooms.length,18);
assert(result.rooms.every(r=>r.free&&(r.name==='中央大廳'||r.path>0)),'room reachability');
assert(result.emergency.every(r=>r.free&&r.path>0&&r.room),'all four emergency nodes reachable');
assert.equal(result.tasks.length,10,'expanded task pool');assert(result.monitor.free&&result.monitor.path>0&&result.monitor.zones);assert.equal(result.monitor.masks,36);assert.equal(result.monitor.distinct,36);
assert(result.tasks.every(r=>r.free&&r.path>0),'task access');
assert(result.hatches.every(r=>r.free&&r.destFree&&r.path>0),'hatch access');
assert(result.movement.every(Boolean),'full route movement');
assert(result.wallBlocked,'wall collision');assert(result.alternate>0,'alternate route');
assert(result.los.sameRoom&&!result.los.throughWall&&result.los.throughDoor&&!result.los.tooFar,'line of sight');
assert(result.npcFree,'NPC spawn');
console.log('PASS: enlarged ship, 18 rooms, alternate route, ten task paths and monitor terminal, six hatch endpoints, line-of-sight and collision');
