import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import vm from 'node:vm';
import fs from 'node:fs';
import {makeHandler} from '../dist/server/index.js';
const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');sqlite.exec(fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort().map(f=>fs.readFileSync('drizzle/'+f,'utf8')).join('\n'));
class Statement{constructor(s,a=[]){this.s=s;this.a=a}bind(...a){return new Statement(this.s,a)}async first(){return sqlite.prepare(this.s).get(...this.a)??null}async all(){return {results:sqlite.prepare(this.s).all(...this.a)}}async run(){return{meta:{changes:Number(sqlite.prepare(this.s).run(...this.a).changes)}}}}
const DB={prepare:s=>new Statement(s),async batch(stmts){sqlite.exec('BEGIN');try{const r=[];for(const s of stmts)r.push(await (/^SELECT/i.test(s.s.trim())?s.all():s.run()));sqlite.exec('COMMIT');return r}catch(e){sqlite.exec('ROLLBACK');throw e}}};
let now=1797959900000;const worker=makeHandler({},()=>now);
const no=()=>{};const grad={addColorStop:no};const ctx=new Proxy({createLinearGradient:()=>grad,createRadialGradient:()=>grad,measureText:t=>({width:String(t).length*7})},{get(o,k){return k in o?o[k]:no}});
function browser(saved=new Map(),hash='',pathname='/',viewport={}){
 const elements=new Map(),timers=new Map(),listeners=new Map();let counter=0,loseAction=null,held=null,denied=null,corrupted=null,requests=[],clipboard="",copyFail=false;const location={origin:"https://example.test",pathname,search:"",hash,assign:v=>{location.pathname=v}};function el(id){return{id,value:'',width:264,height:172,clientWidth:1280,clientHeight:800,hidden:true,disabled:false,style:{},classList:{add:no,remove:no,toggle:no},setAttribute(k,v){this[k]=v},addEventListener:no,getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:1280,height:800})}}
 const get=id=>{if(!elements.has(id))elements.set(id,el(id));return elements.get(id)};
 const doc={hidden:false,addEventListener:(event,cb)=>{const a=listeners.get(event)||[];a.push(cb);listeners.set(event,a)},getElementById:get,querySelectorAll:()=>[],querySelector:()=>get('dialog'),createElement:()=>el('canvas'),documentElement:el('html')};
 const sandbox={crypto:globalThis.crypto,document:doc,window:{addEventListener:(event,cb)=>{const a=listeners.get(event)||[];a.push(cb);listeners.set(event,a)}},innerWidth:viewport.width??1280,innerHeight:viewport.height??800,devicePixelRatio:viewport.dpr??1,requestAnimationFrame:no,performance:{now:()=>now},Date:class extends Date{static now(){return now}},AbortController,sessionStorage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},location,history:{replaceState(){location.hash=""}},navigator:{onLine:true,clipboard:{writeText:async text=>{if(copyFail)throw Error("clipboard denied");clipboard=text}}},setTimeout:(cb,ms)=>{timers.set(++counter,{cb,ms});return counter},clearTimeout:id=>timers.delete(id),fetch:async(url,options)=>{assert.equal(url,(pathname.startsWith('/space-wolves/')?'/space-wolves':'')+'/api/room');const parsed=JSON.parse(options.body);requests.push(parsed.action);if(denied?.action===parsed.action){const reject=denied;denied=null;return new Response(reject.plain?'authentication required':JSON.stringify({ok:false,key:reject.status===503?'engine_busy':undefined,error:'暫時無法連線'}),{status:reject.status})}const result=await worker.fetch(new Request('https://example.test'+url.replace(/^\/space-wolves/,''),options),{DB});if(loseAction===JSON.parse(options.body).action){loseAction=null;throw Error('simulated lost response after server commit')}if(held?.action===JSON.parse(options.body).action){const h=held;held=null;h.entered();await h.wait}if(corrupted?.action===parsed.action){const c=corrupted;corrupted=null;return new Response(JSON.stringify(c.modify(await result.json())),{status:result.status,headers:result.headers})}return result},console};
 vm.createContext(sandbox);vm.runInContext(fs.readFileSync('dist/game.js','utf8'),sandbox);vm.runInContext(fs.readFileSync('dist/network.js','utf8'),sandbox);vm.runInContext(fs.readFileSync('dist/solo-ai.js','utf8'),sandbox);
 return {get,saved,location,clipboard:()=>clipboard,failClipboard:()=>{copyFail=true},setOnline:online=>{sandbox.navigator.onLine=online;for(const cb of listeners.get(online?'online':'offline')||[])cb()},setHidden:hidden=>{doc.hidden=hidden;for(const cb of listeners.get('visibilitychange')||[])cb()},page:(event,persisted=true)=>{for(const cb of listeners.get(event)||[])cb({persisted})},holdNext:action=>{let entered,release,fail;const wait=new Promise((r,j)=>{release=r;fail=()=>j(Error('late obsolete request failure'))}),started=new Promise(r=>entered=r);held={action,entered,wait};return {started,release,fail}},nextDelay:()=>[...timers.values()].filter(v=>v.ms<6500).at(-1)?.ms,loseNext:action=>{loseAction=action},denyNext:(action,status,plain=false)=>{denied={action,status,plain}},corruptNext:(action,modify)=>{corrupted={action,modify}},requests:action=>requests.filter(a=>a===action).length,eval:s=>vm.runInContext(s,sandbox),async poll(max=1600){const entry=[...timers.entries()].filter(([,v])=>v.ms<=max).at(-1);assert(entry,'poll timer');timers.delete(entry[0]);now+=Math.max(entry[1].ms,300);await entry[1].cb();},async click(id){assert.equal(typeof get(id).onclick,'function',id);return await get(id).onclick()}}
}
const a=browser(),c=browser(),d=browser();let b;const clients=[a,null,c,d];
await a.click('netButton');a.get('netName').value='星際房主';a.get('netCapacity').value='4';await a.click('netCreate');assert(a.eval('SpaceNet.active()'));const room=JSON.parse(a.saved.get('spaceWolfRoom-v03')).code;assert.equal(room.length,6);
await a.click('netInvite');assert.equal(a.clipboard(),'https://example.test/#room='+room);assert(!a.clipboard().includes(JSON.parse(a.saved.get('spaceWolfRoom-v03')).token));
const invited=browser(new Map(),'#room='+room.toLowerCase());assert.equal(invited.get('netPanel').hidden,false);assert.equal(invited.get('netCodeInput').value,room);assert(!invited.eval('SpaceNet.active()'));
const invalidInvite=browser(new Map(),'#room=BAD%22');assert.equal(invalidInvite.get('netPanel').hidden,true);assert(!invalidInvite.eval('SpaceNet.active()'));
await a.click('netRoomReport');assert.match(a.clipboard(),/模式：多人/);assert.match(a.clipboard(),/連線：同步正常/);assert(!a.clipboard().includes(room));assert(!a.clipboard().includes('星際房主'));assert(!a.clipboard().includes(JSON.parse(a.saved.get('spaceWolfRoom-v03')).token));
const activeInvite=browser(a.saved,'#room=ABC234');assert.match(activeInvite.get('netContent').innerHTML,/正在恢復原房間/);assert(activeInvite.eval('SpaceNet.active()'));
const invitedJoin=invited;invitedJoin.get('netName').value='星際船員1';await invitedJoin.click('netJoin');assert(invitedJoin.eval('SpaceNet.active()'));assert.equal(invitedJoin.location.hash,'');await invitedJoin.click('netReady');b=invitedJoin;clients[1]=invitedJoin;
console.log('PASS V1.0.6 invite link, explicit join, normalized code, malformed hash rejected, current session wins, anonymous diagnostics');
let index=1;for(const u of clients.slice(2)){await u.click('netButton');u.get('netName').value='星際船員'+(++index);u.get('netCodeInput').value=room;await u.click('netJoin');assert(u.eval('SpaceNet.active()'));await u.click('netReady')}
await a.poll();assert.match(a.get('netContent').innerHTML,/星際船員/);await a.click('netStart');
assert.equal(a.get('roleOverlay').hidden,false);assert(!a.eval('SpaceNet.canMove()'));await a.click('roleContinue');
for(const u of clients.slice(1)){await u.poll();assert.equal(u.get('roleOverlay').hidden,false);await u.click('roleContinue');assert(u.eval('SpaceNet.canMove()'))}
assert.equal(clients.filter(u=>u.eval('player.wolf')).length,1);for(const u of clients){assert.equal(u.eval('assignedTasks().length'),4);assert.match(u.get('teamCount').textContent,/0 \/ 12/)}
a.eval('player.x=29;player.y=23.1;SpaceNet.capture(player)');await a.poll();await b.poll();assert.equal(b.eval('SpaceNet.remotes().find(p=>p.name==="星際房主").ty'),23.1);b.eval('SpaceNet.interpolate(.2)');assert.equal(b.eval('SpaceNet.remotes().find(p=>p.name==="星際房主").y'),23.1);
const resumed=browser(a.saved);await resumed.poll();assert(resumed.eval('SpaceNet.canMove()'));assert.equal(resumed.eval('player.y'),23.1);assert.equal(resumed.eval('player.name'),'星際房主');
const live=[resumed,b,c,d];let wolf=live.find(u=>u.eval('player.wolf')),others=live.filter(u=>!u.eval('player.wolf'));assert(wolf);
assert.equal(wolf.get('killButton').hidden,false);for(const u of others)assert.equal(u.get('killButton').hidden,true);
now+=16000;const fixture=(u,x,y)=>sqlite.prepare('UPDATE sw_players SET x=?,y=?,last_seen=?,moved_at=? WHERE name=? AND room_code=?').run(x,y,now,now,u.eval('player.name'),room);
// The wolf's real client can open and solve a private fake task without crew progress.
const fakeTask=wolf.eval('assignedTasks().find(t=>t.type==="nav"||t.type==="comms")');
fixture(wolf,fakeTask.x,fakeTask.y);const fakeClient=browser(wolf.saved);await fakeClient.poll();
assert.match(fakeClient.get('missionTitle').innerHTML,/偽裝任務/);assert.equal(fakeClient.get('wolfActions').hidden,false);
fakeClient.eval('interact()');assert.equal(fakeClient.get('modalTitle').textContent,fakeTask.name);
for(const key of (fakeTask.type==='nav'?[1,2,3,4]:[3,1,4,2]))await fakeClient.click('taskKey'+key);
assert.equal(fakeClient.get('modal').hidden,true);assert.equal(fakeClient.eval('assignedTasks().filter(t=>t.done).length'),1);assert.equal(fakeClient.get('teamCount').textContent,'0 / 12');
const fakeReload=browser(wolf.saved);await fakeReload.poll();assert.equal(fakeReload.eval('assignedTasks().filter(t=>t.done).length'),1);assert.equal(fakeReload.get('teamCount').textContent,'0 / 12');
fixture(wolf,29,22.5);fixture(others[0],29,23.5);fixture(others[1],28.5,23.5);fixture(others[2],36.5,20.5);
const ww=browser(wolf.saved),vv=browser(others[0].saved),rr=browser(others[1].saved),far=browser(others[2].saved);const next=[ww,vv,rr,far];
for(const u of next)await u.poll();await ww.poll();ww.eval('SpaceNet.interpolate(.2)');assert(ww.eval('!!SpaceNet.killTarget()'));assert.equal(ww.get('killButton').disabled,false);
const targetName=ww.eval('SpaceNet.killTarget().name');const dead=next.find(u=>u.eval('player.name')===targetName);assert(dead!==ww);
await ww.click('killButton');assert(ww.eval('signalEffects.length>0'));ww.eval('frame(1000)');await dead.poll();dead.eval('frame(1000)');assert(dead.eval('player.ghost'));assert.equal(dead.get('roleTag').textContent,'✧ 幽靈');
const aliveReport=next.find(u=>u!==ww&&u!==dead&&u!==far);await aliveReport.poll();aliveReport.eval('frame(1000)');assert(aliveReport.eval('!!SpaceNet.reportable()'));
await aliveReport.eval('SpaceNet.report(SpaceNet.reportable())');assert.equal(aliveReport.get('meetingOverlay').hidden,false);assert(!aliveReport.eval('SpaceNet.canMove()'));
for(const u of next.filter(u=>u!==aliveReport)){await u.poll();assert.equal(u.get('meetingOverlay').hidden,false);assert(!u.eval('SpaceNet.canMove()'))}
now+=56000;for(const u of next){await u.poll();assert.equal(u.get('meetingOverlay').hidden,true);assert(u.eval('SpaceNet.canMove()'))}
// All clients receive the same emergency, while only the wolf can start it.
await ww.poll();ww.eval('frame(3000)');assert.equal(ww.get('sabotageButton').hidden,false);assert.equal(ww.get('sabotageButton').disabled,false);
await ww.click('sabotageButton');assert.match(ww.get('modalBody').innerHTML,/電力故障/);await ww.click('sab-blackout');
for(const u of next.filter(u=>u!==ww)){await u.poll();u.eval('frame(4000)');assert.equal(u.get('emergencyPanel').hidden,false);assert.equal(u.get('sabotageButton').hidden,true);assert.match(u.get('emergencyTitle').textContent,/電力故障/);assert.equal(u.eval('currentSight()'),u===dead?6.6:2.7)}
fixture(aliveReport,17.5,23.5);const repairClient=browser(aliveReport.saved);await repairClient.poll();assert(repairClient.eval('SpaceNet.repairable()?.id==="breaker"'));repairClient.eval('interact()');assert.match(repairClient.get('modalTitle').textContent,/緊急配電盤/);
await repairClient.click('repairKey1');assert.equal(repairClient.get('repairConfirm').disabled,true);
for(const i of [2,1,3])await repairClient.click('repairKey'+i);assert.equal(repairClient.get('repairConfirm').disabled,false);await repairClient.click('repairConfirm');assert.equal(repairClient.get('modal').hidden,true);assert.match(repairClient.get('emergencyTime').textContent,/已解除/);assert.equal(repairClient.eval('currentSight()'),6.6);await ww.poll();assert.match(ww.get('emergencyTime').textContent,/已解除/);
console.log('PASS Alpha 0.5 client: wolf sabotage menu, shared emergency HUD, crew-only blackout radius, rejoin repair node, puzzle and restored vision');
// Alpha 0.7 monitored client: real authorized snapshots rendered in four panels.
fixture(far,39.5,22.5);const monitorClient=browser(far.saved);await monitorClient.poll();assert.equal(monitorClient.get('monitorButton').disabled,false);
await monitorClient.click('monitorButton');assert.equal(monitorClient.get('modalTitle').textContent,'艙室監視終端');await monitorClient.poll();assert.match(monitorClient.get('monitorFeed').innerHTML,/中央大廳/);assert.match(monitorClient.get('monitorFeed').innerHTML,/電力室/);assert.match(monitorClient.get('monitorFeed').innerHTML,/氧氣室/);assert.match(monitorClient.get('monitorFeed').innerHTML,/貨運艙/);assert.match(monitorClient.get('monitorStatus').textContent,/即時同步/);
monitorClient.eval('closeModal()');assert.equal(monitorClient.get('modal').hidden,true);
console.log('PASS Alpha 0.7 client: four private tasks, fake task sequence & reconnect, signal animation, monitoring panels');
// Alpha 0.6 end-to-end through the actual frontend/Worker: central terminal, chat, ballots, winner.
fixture(far,29,22.5);const central=browser(far.saved);await central.poll();assert.equal(central.get('emergencyCall').disabled,false);await central.click('emergencyCall');assert.match(central.get('modalTitle').textContent,/召集緊急會議/);await central.click('confirmMeeting');assert.equal(central.get('meetingOverlay').hidden,false);assert.match(central.get('meetingStage').textContent,/緊急討論/);
const finalClients=[ww,repairClient,central,dead];
for(const u of finalClients.filter(u=>u!==central))await u.poll();
central.get('chatInput').value='測試 <b>我的線索</b>';await central.get('chatForm').onsubmit({preventDefault(){}});
await repairClient.poll();assert.match(repairClient.get('meetingChat').innerHTML,/&lt;b&gt;我的線索&lt;\/b&gt;/);assert.equal(central.get('chatInput').value,'');assert.equal(dead.get('chatInput').disabled,true);assert.equal(central.get('voteConfirm').disabled,true);
now+=25001;for(const u of finalClients)await u.poll();
assert.match(central.get('meetingStage').textContent,/秘密投票/);
const wolfID=sqlite.prepare('SELECT id FROM sw_players WHERE name=? AND room_code=?').get(ww.eval('player.name'),room).id;
for(const u of [repairClient,central]){await u.click('vote-'+wolfID);assert.equal(u.get('voteConfirm').disabled,false);await u.click('voteConfirm');assert.equal(u.get('voteConfirm').disabled,true);assert.equal(u.get('voteConfirm').textContent,'已投票')}
await ww.poll();assert.equal(ww.get('votedCount').textContent,'2 / 3 已投票');assert.equal(ww.get('meetingRoster').innerHTML.includes('voteTotal'),false);await ww.click('voteSkip');await ww.click('voteConfirm');
const midReload=browser(central.saved);await midReload.poll();assert.equal(midReload.get('voteConfirm').textContent,'已投票');
now+=25001;for(const u of finalClients){await u.poll();assert.equal(u.get('resultOverlay').hidden,false);assert.equal(u.get('meetingOverlay').hidden,true);assert.equal(u.get('resultTitle').textContent,'船員獲勝');assert.match(u.get('resultRoster').innerHTML,/狼人/);assert(!u.eval('SpaceNet.canMove()'))}
const finalReload=browser(ww.saved);await finalReload.poll();assert.equal(finalReload.get('resultTitle').textContent,'船員獲勝');finalReload.denyNext('sync',503);await finalReload.poll();assert.equal(finalReload.get('resultRetry').hidden,false);await finalReload.click('resultRetry');await finalReload.poll();assert.equal(finalReload.get('resultRetry').hidden,true);assert.match(finalReload.get('resultSubtitle').textContent,/敗北/);
await finalReload.click('resultReportCopy');assert.match(finalReload.clipboard(),/對局時間：\d+ 秒/);assert.match(finalReload.clipboard(),/暗殺次數：1/);const balanceFixture=sqlite.prepare('SELECT r.round_started_at,r.ended_at,MIN(b.created_at) firstKill FROM sw_rooms r JOIN sw_bodies b ON b.room_code=r.code AND b.epoch=r.epoch WHERE r.code=?').get(room);assert(balanceFixture.firstKill>balanceFixture.round_started_at);assert(finalReload.clipboard().includes('首次暗殺：'+Math.round((balanceFixture.firstKill-balanceFixture.round_started_at)/1000)+' 秒'));assert(finalReload.clipboard().includes('對局時間：'+Math.round((balanceFixture.ended_at-balanceFixture.round_started_at)/1000)+' 秒'));assert.match(finalReload.clipboard(),/設定：討論 25 秒/);assert.match(finalReload.clipboard(),/太空狼人殺 V1.0.13 Final 對局摘要/);assert.match(finalReload.clipboard(),/勝利陣營：船員/);assert.match(finalReload.clipboard(),/真人 4 \/ AI 0/);assert(!finalReload.clipboard().includes(room));assert(!finalReload.clipboard().includes('星際房主'));assert(!finalReload.clipboard().includes(JSON.parse(finalReload.saved.get('spaceWolfRoom-v03')).token));assert(!finalReload.clipboard().includes('玩家主觀回饋'));finalReload.get('resultBalanceFeedback').value='crew';finalReload.get('resultBalanceFeedback').onchange();finalReload.get('resultMapFeedback').value='small';finalReload.get('resultMapFeedback').onchange();await finalReload.click('resultReportCopy');assert.match(finalReload.clipboard(),/陣營平衡：船員偏強/);assert.match(finalReload.clipboard(),/地圖感受：偏小／擁擠/);finalReload.page('pagehide');finalReload.page('pageshow');await finalReload.poll();assert.equal(finalReload.get('resultBalanceFeedback').value,'crew');finalReload.get('resultNetworkFeedback').value='PRIVATE arbitrary text';finalReload.get('resultNetworkFeedback').onchange();await finalReload.click('resultReportCopy');assert(!finalReload.clipboard().includes('PRIVATE arbitrary text'));finalReload.failClipboard();await finalReload.click('resultReportCopy');assert.equal(finalReload.get('resultReportBox').hidden,false);assert.match(finalReload.get('resultReportBox').value,/全艦任務/);
console.log('PASS V1.0.6 result share includes only anonymous aggregate, clipboard denial fallback');
const host=finalClients.find(u=>u.eval('player.name')==='星際房主');assert(host);host.page('pagehide');assert(host.get('resultReturn').disabled);host.page('pageshow');assert(host.get('resultReturn').disabled);await host.poll();assert(!host.get('resultReturn').disabled);await host.click('resultReturn');assert(!host.eval('SpaceNet.canMove()'));assert.equal(host.get('resultOverlay').hidden,true);for(const u of finalClients.filter(u=>u!==host)){await u.poll();assert(!u.eval('SpaceNet.canMove()'));assert(!u.eval('player.ghost'));assert.equal(u.get('resultOverlay').hidden,true)}
const leaver=finalClients.find(u=>u!==host);await leaver.click('netLeave');assert(!leaver.eval('SpaceNet.active()'));assert(leaver.eval('SpaceNet.canMove()'));
console.log('PASS Alpha 0.6 client: actual emergency control, escaped chat, discussion/vote phases, anonymous vote & skip, reload, final victory screen, host replay and leave');

// Alpha 0.9 real frontend lobby controls and mixed room reconnect.
const mixedHost=browser(),mixedGuest=browser();
await mixedHost.click('netButton');mixedHost.get('netName').value='混合房主';mixedHost.get('netCapacity').value='6';await mixedHost.click('netCreate');
const mixedCode=JSON.parse(mixedHost.saved.get('spaceWolfRoom-v03')).code;
await mixedGuest.click('netButton');mixedGuest.get('netName').value='混合好友';mixedGuest.get('netCodeInput').value=mixedCode;await mixedGuest.click('netJoin');await mixedGuest.click('netReady');
await mixedHost.poll();
mixedHost.get('netOutfit').value='bunny';await mixedHost.get('netOutfit').onchange();
mixedGuest.get('netOutfit').value='crown';await mixedGuest.get('netOutfit').onchange();await mixedHost.poll();
assert.equal(mixedHost.eval('player.outfit'),'bunny');assert.equal(mixedGuest.eval('player.outfit'),'crown');assert.match(mixedHost.get('netContent').innerHTML,/♛/);
for(let i=0;i<4;i++)await mixedHost.click('netAddBot');
assert.match(mixedHost.get('netContent').innerHTML,/2 真人 \/ 4 AI/);
let id=sqlite.prepare('SELECT id FROM sw_players WHERE room_code=? AND is_bot=1 ORDER BY slot LIMIT 1').get(mixedCode).id;
await mixedHost.click('removeBot-'+id);assert.match(mixedHost.get('netContent').innerHTML,/2 真人 \/ 3 AI/);await mixedHost.click('netAddBot');
for(const [el,value] of [['netDifficulty','hard'],['netWolfCount','2'],['netDiscuss','15'],['netVote','35'],['netKill','30']]){mixedHost.get(el).value=value;await mixedHost.get(el).onchange()}
await mixedGuest.poll();const guestHTML=mixedGuest.get('netContent').innerHTML;assert.match(guestHTML,/AI 困難/);assert.match(guestHTML,/投票 35 秒/);assert(!guestHTML.includes('id="netAddBot"'));
await mixedHost.click('netStart');assert.equal(mixedHost.get('roleOverlay').hidden,false);await mixedHost.click('roleContinue');
await mixedGuest.poll();await mixedGuest.click('roleContinue');
const priorBots=sqlite.prepare('SELECT x,y,seq FROM sw_players WHERE room_code=? AND is_bot=1 ORDER BY slot').all(mixedCode);now+=1200;await mixedHost.poll();await mixedGuest.poll();
const currentBots=sqlite.prepare('SELECT x,y,seq FROM sw_players WHERE room_code=? AND is_bot=1 ORDER BY slot').all(mixedCode);
assert(currentBots.some((p,i)=>p.x!==priorBots[i].x||p.y!==priorBots[i].y));
const oldRole=mixedGuest.eval('player.wolf'),reloaded=browser(mixedGuest.saved);await reloaded.poll();assert.equal(reloaded.eval('player.wolf'),oldRole);assert.equal(reloaded.eval('player.outfit'),'crown');assert.equal(reloaded.eval('assignedTasks().length'),4);
await mixedHost.click('netButton');await mixedHost.click('netReturn');assert.match(mixedHost.get('netContent').innerHTML,/2 真人 \/ 4 AI/);assert.match(mixedHost.get('netContent').innerHTML,/對局設定/);
console.log('PASS Alpha 0.9 client: host add/remove AI, synchronized custom options, start, live bot movement, reconnect and rematch');
// Actual simulated DOM to Worker: optional boost toggle, button and reload.
await mixedGuest.poll();await mixedGuest.click('netReady');await mixedHost.poll();
mixedHost.get('netMobility').value='1';await mixedHost.get('netMobility').onchange();await mixedGuest.poll();assert.match(mixedGuest.get('netContent').innerHTML,/衝刺：開啟/);
await mixedHost.click('netStart');await mixedHost.click('roleContinue');await mixedGuest.poll();await mixedGuest.click('roleContinue');
assert.equal(mixedHost.get('boostButton').hidden,false);assert.equal(mixedHost.get('boostButton').disabled,false);
await mixedHost.click('boostButton');assert.equal(mixedHost.get('boostLabel').textContent,'衝刺中');assert.equal(mixedHost.eval('SpaceNet.moveSpeed()'),5);assert.equal(mixedHost.get('boostButton').disabled,true);
const boostReload=browser(mixedHost.saved);await boostReload.poll();assert.equal(boostReload.get('boostButton').hidden,false);assert.equal(boostReload.get('boostButton').disabled,true);
now+=3000;await boostReload.poll();assert.equal(boostReload.eval('SpaceNet.moveSpeed()'),3.7);assert.match(boostReload.get('boostLabel').textContent,/秒/);
console.log('PASS Beta 1.2 frontend: room toggle, button, speed, cooldown and reload recovery');

// Test an uncertain network response after committing the action: no replay, resume same seat.
now+=20000;sqlite.prepare('UPDATE sw_players SET kill_ready_at=? WHERE room_code=?').run(now+90000,mixedCode);sqlite.prepare('UPDATE sw_rooms SET sabotage_ready_at=? WHERE code=?').run(now+90000,mixedCode);
await boostReload.poll();assert.equal(boostReload.get('boostButton').disabled,false);
boostReload.loseNext('boost');await boostReload.click('boostButton');assert(!boostReload.eval('SpaceNet.canMove()'));assert.match(boostReload.get('networkStatus').textContent,/重連/);
const cooldownAfterCommit=sqlite.prepare('SELECT boost_ready_at FROM sw_players WHERE name=? AND room_code=?').get('混合房主',mixedCode).boost_ready_at;assert(cooldownAfterCommit>now);
await boostReload.poll();assert(boostReload.eval('SpaceNet.canMove()'));assert.equal(boostReload.get('boostButton').disabled,true);
assert.equal(sqlite.prepare('SELECT boost_ready_at FROM sw_players WHERE name=? AND room_code=?').get('混合房主',mixedCode).boost_ready_at,cooldownAfterCommit);
console.log('PASS Beta 1.2 weak network: lost action response, freeze, re-sync without double execution');
// Beta 1.3: real frontend private/nearby signal controls and new role actions.
const eHost=browser(),eGuest=browser();
await eHost.click('netButton');eHost.get('netName').value='擴充房主';eHost.get('netCapacity').value='10';await eHost.click('netCreate');
const eCode=JSON.parse(eHost.saved.get('spaceWolfRoom-v03')).code;
await eGuest.click('netButton');eGuest.get('netName').value='擴充好友';eGuest.get('netCodeInput').value=eCode;await eGuest.click('netJoin');await eGuest.click('netReady');
await eHost.poll();for(let i=0;i<8;i++)await eHost.click('netAddBot');
eHost.get('netAdvanced').value='2';await eHost.get('netAdvanced').onchange();await eGuest.poll();assert.match(eGuest.get('netContent').innerHTML,/職業：擴充/);
await eHost.click('netStart');await eHost.click('roleContinue');await eGuest.poll();await eGuest.click('roleContinue');
sqlite.prepare("UPDATE sw_rooms SET ai_tick_at=? WHERE code=?").run(now+900000,eCode);
sqlite.prepare("UPDATE sw_players SET role='crew',specialty='none',alive=1,x=29,y=22.5,last_seen=?,skill_used=0 WHERE room_code=?").run(now,eCode);
sqlite.prepare("UPDATE sw_players SET role='wolf' WHERE room_code=? AND name='擴充房主'").run(eCode);
sqlite.prepare("UPDATE sw_players SET role='wolf' WHERE room_code=? AND is_bot=1 AND slot=2").run(eCode);
const privateWolf=browser(eHost.saved),publicCrew=browser(eGuest.saved);await privateWolf.poll();await publicCrew.poll();
assert.equal(privateWolf.get('quickSignalButton').hidden,false);await privateWolf.click('quickSignalButton');assert.match(privateWolf.get('modalBody').innerHTML,/狼人私密頻道/);
const marked=sqlite.prepare("SELECT id FROM sw_players WHERE room_code=? AND name='擴充好友'").get(eCode).id;
privateWolf.get('signalTarget').value=marked;await privateWolf.click('signal-focus');assert.match(privateWolf.get('quickSignalFeed').innerHTML,/鎖定目標/);await publicCrew.poll();assert(!publicCrew.get('quickSignalFeed').innerHTML.includes('鎖定目標'));
await publicCrew.click('quickSignalButton');assert(!publicCrew.get('modalBody').innerHTML.includes('狼人私密頻道'));await publicCrew.click('signal-help');await privateWolf.poll();assert.match(privateWolf.get('quickSignalFeed').innerHTML,/需要協助/);
sqlite.prepare("UPDATE sw_players SET specialty='scout',skill_used=0,scout_until=0 WHERE id=?").run(marked);
const scoutClient=browser(eGuest.saved);await scoutClient.poll();assert.equal(scoutClient.get('skillTitle').textContent,'偵察員');await scoutClient.click('skillButton');assert.equal(scoutClient.eval('SpaceNet.sightRadius()'),8.4);
sqlite.prepare("UPDATE sw_players SET specialty='comms',skill_used=0,scout_until=0,x=7.5,y=9.1 WHERE id=?").run(marked);
const commsClient=browser(eGuest.saved);await commsClient.poll();assert.equal(commsClient.get('skillButton').textContent,'遠端召集');await commsClient.click('skillButton');assert.match(commsClient.get('modalTitle').textContent,/遠端召集/);await commsClient.click('confirmMeeting');assert.equal(commsClient.get('meetingOverlay').hidden,false);assert.equal(commsClient.get('quickSignalFeed').hidden,true);
console.log('PASS Beta 1.3 frontend: expert options, wolf-only menu and filtered feed, scout skill, remote meeting UI');
// A remote ghost sees and collects its own stars, whereas a living client sees none.
sqlite.prepare("UPDATE sw_rooms SET meeting_until=0,meeting_resolved=1 WHERE code=?").run(eCode);
sqlite.prepare("UPDATE sw_players SET alive=0,x=7.5,y=9.1,ghost_mask=0 WHERE id=?").run(marked);
const ghostClient=browser(eGuest.saved);await ghostClient.poll();ghostClient.eval('frame(5000)');assert.equal(ghostClient.get('ghostPanel').hidden,false);assert.match(ghostClient.get('ghostTitle').textContent,/0 \/ 3/);
await ghostClient.click('ghost-north');ghostClient.eval('frame(5100)');assert.match(ghostClient.get('ghostTitle').textContent,/1 \/ 3/);
await privateWolf.poll();privateWolf.eval('frame(5000)');assert.equal(privateWolf.get('ghostPanel').hidden,true);
const ghostReload=browser(eGuest.saved);await ghostReload.poll();ghostReload.eval('frame(5000)');assert.match(ghostReload.get('ghostTitle').textContent,/1 \/ 3/);
console.log('PASS Beta 1.4 frontend: ghost HUD, real collect action, privacy, reload');
// Host's recommended pace updates the actual synchronized room settings; custom settings remain in control.
const tempoHost=browser(),tempoGuest=browser();await tempoHost.click('netButton');tempoHost.get('netName').value='節奏房主';tempoHost.get('netCapacity').value='15';await tempoHost.click('netCreate');
const tempoCode=JSON.parse(tempoHost.saved.get('spaceWolfRoom-v03')).code;
await tempoGuest.click('netButton');tempoGuest.get('netName').value='節奏好友';tempoGuest.get('netCodeInput').value=tempoCode;await tempoGuest.click('netJoin');await tempoGuest.click('netReady');await tempoHost.poll();
const tempoRow=()=>sqlite.prepare('SELECT discuss_ms,vote_ms,kill_ms,wolf_count FROM sw_rooms WHERE code=?').get(tempoCode);
let count=2;for(const [n,d,v,k,w] of [[4,25,15,40,0],[6,25,15,20,0],[7,35,25,30,0],[11,45,35,30,0],[14,45,35,30,0],[15,45,35,40,4]]){
 while(count<n){await tempoHost.click('netAddBot');count++}
 assert.match(tempoHost.get('netContent').innerHTML,new RegExp(n+' 人建議節奏'));
 await tempoHost.click('netTrialTempo');await tempoGuest.poll();
 const trialSettings={discuss_ms:n>=11?45000:35000,vote_ms:n>=11?35000:25000,kill_ms:n===4||[7,8,11,12].includes(n)?40000:30000,wolf_count:n>=11?3:n>=7?2:1};
 assert.deepEqual({...tempoRow()},trialSettings);assert(!tempoGuest.get('netContent').innerHTML.includes('id="netTrialTempo"'));
 await tempoHost.poll();await tempoHost.click('netExploreTempo');await tempoGuest.poll();
 const friendly={discuss_ms:d*1000,vote_ms:n>=11?35000:25000,kill_ms:[7,8,11,12].includes(n)?30000:40000,wolf_count:n>=13?3:n>=9?2:1};
 assert.deepEqual({...tempoRow()},friendly);assert(!tempoGuest.get('netContent').innerHTML.includes('id="netExploreTempo"'));
 await tempoHost.click('netTempo');await tempoGuest.poll();
 assert.deepEqual({...tempoRow()},{discuss_ms:d*1000,vote_ms:v*1000,kill_ms:k*1000,wolf_count:w});
 assert.match(tempoGuest.get('netContent').innerHTML,new RegExp('討論 '+d+' 秒'));assert(!tempoGuest.get('netContent').innerHTML.includes('id="netTempo"'));
}
tempoHost.get('netKill').value='20';await tempoHost.get('netKill').onchange();assert.equal(tempoRow().kill_ms,20000);
// Four wolves are opt-in, valid only in a full 15-seat room; opening safety is shared.
const bot=sqlite.prepare('SELECT id FROM sw_players WHERE room_code=? AND is_bot=1 LIMIT 1').get(tempoCode);
await tempoHost.click('removeBot-'+bot.id);assert(tempoHost.get('netStart').disabled||tempoHost.get('netContent').innerHTML.includes('狼人'));
await tempoHost.click('netStart');assert.equal(sqlite.prepare('SELECT phase FROM sw_rooms WHERE code=?').get(tempoCode).phase,'lobby');
await tempoHost.click('netAddBot');await tempoGuest.poll();await tempoHost.click('netTempo');await tempoHost.poll();await tempoGuest.poll();await tempoHost.click('netStart');
const full=sqlite.prepare('SELECT role,kill_ready_at FROM sw_players WHERE room_code=?').all(tempoCode);assert.equal(full.length,15);assert.equal(full.filter(p=>p.role==='wolf').length,4);assert(full.filter(p=>p.role==='wolf').every(p=>p.kill_ready_at===now+30000));assert(full.filter(p=>p.role==='crew').every(p=>p.kill_ready_at===now+15000));
await tempoHost.click('roleContinue');await tempoHost.click('netButton');await tempoHost.click('netReturn');
console.log('PASS V1.0.6 full 15-seat opt-in 4 wolves, 14-seat guard and opening protection');

console.log('PASS V1.0.10 exploration preset, host-only, legacy recommendations, manual overrides, anonymous balance report');
// At-least-once delivery: recover the exact original room and seat after an ambiguous entry response.
const entryHost=browser();await entryHost.click('netButton');entryHost.get('netName').value='RC1重試房主';entryHost.get('netCapacity').value='4';entryHost.loseNext('create');await entryHost.click('netCreate');
assert.equal(entryHost.eval('SpaceNet.active()'),false);assert(entryHost.saved.get('spaceWolfPendingEntry-v1'));assert.match(entryHost.get('netContent').innerHTML,/重新確認/);
const oldHost=sqlite.prepare("SELECT id,room_code FROM sw_players WHERE name='RC1重試房主'").get();assert(oldHost);
const restoredEntry=browser(entryHost.saved);await restoredEntry.poll();assert(restoredEntry.eval('SpaceNet.active()'));assert.equal(restoredEntry.saved.get('spaceWolfPendingEntry-v1'),undefined);assert.equal(JSON.parse(restoredEntry.saved.get('spaceWolfRoom-v03')).code,oldHost.room_code);
assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM sw_players WHERE name='RC1重試房主'").get().n,1);
const entryGuest=browser();await entryGuest.click('netButton');entryGuest.get('netName').value='RC1重試好友';entryGuest.get('netCodeInput').value=oldHost.room_code;entryGuest.loseNext('join');await entryGuest.click('netJoin');
assert(entryGuest.saved.get('spaceWolfPendingEntry-v1'));await entryGuest.click('netRetryEntry');assert(entryGuest.eval('SpaceNet.active()'));
assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM sw_players WHERE room_code=?").get(oldHost.room_code).n,2);
entryGuest.loseNext('sync');await entryGuest.poll();assert.equal(entryGuest.get('networkRetry').hidden,false);assert.equal(entryGuest.eval('SpaceNet.canMove()'),false);
await entryGuest.click('networkRetry');await entryGuest.poll();assert.equal(entryGuest.get('networkRetry').hidden,true);
await entryGuest.click('netReady');await restoredEntry.poll();await restoredEntry.click('netStart');await restoredEntry.click('roleContinue');await entryGuest.poll();await entryGuest.click('roleContinue');
entryGuest.get('settings').onclick();assert.equal(entryGuest.get('modal').hidden,false);
await restoredEntry.click('netButton');await restoredEntry.click('netReturn');await entryGuest.poll();assert.equal(entryGuest.get('modal').hidden,true);
console.log('PASS RC1 frontend: lost create/join response, reload recovery, retry button, no extra seats, stale modal dismissed on round change');

// Return from background is gated on a new server snapshot, not a stale in-flight response.
const bg=browser(new Map(),'','/space-wolves/',{width:390,height:844,dpr:3});await bg.click('netButton');bg.get('netName').value='RC2手機';bg.get('netCapacity').value='4';await bg.click('netCreate');for(let i=0;i<3;i++)await bg.click('netAddBot');
await bg.click('netStart');await bg.click('roleContinue');assert(bg.eval('SpaceNet.canMove()'));
const held=bg.holdNext('sync'),oldPoll=bg.poll();await held.started;
bg.setHidden(true);assert.equal(bg.eval('SpaceNet.canMove()'),false);
bg.setHidden(false);assert.match(bg.get('networkStatus').textContent,/恢復同步中/);assert.equal(bg.eval('SpaceNet.canMove()'),false);
held.release();await oldPoll;assert.equal(bg.eval('SpaceNet.canMove()'),false);assert.equal(bg.nextDelay(),1);
await bg.poll();assert(bg.eval('SpaceNet.canMove()'));
bg.setHidden(true);assert(bg.nextDelay()>=2400&&bg.nextDelay()<2580);await bg.poll(3000);assert.equal(bg.eval('SpaceNet.canMove()'),false);
bg.setHidden(false);bg.loseNext('sync');await bg.poll();assert.equal(bg.eval('SpaceNet.canMove()'),false);assert(bg.nextDelay()>=1400);
await bg.click('networkRetry');await bg.poll();assert(bg.eval('SpaceNet.canMove()'));
console.log('PASS RC2 foreground recovery barrier, stale in-flight response, background cadence, failed-resume backoff');

const integrated=browser(new Map(),'','/space-wolves/');await integrated.click('settings');assert.match(integrated.get('modalBody').innerHTML,/返回 PARTY WORLD/);await integrated.click('backToParty');assert.equal(integrated.location.pathname,'/');
const swLobby=browser(new Map(),'','/space-wolves/');await swLobby.click('netButton');swLobby.get('netName').value='PW子路徑';swLobby.get('netCapacity').value='4';await swLobby.click('netCreate');await swLobby.click('netInvite');
const swCode=JSON.parse(swLobby.saved.get('spaceWolfRoom-v03')).code;assert.equal(swLobby.clipboard(),'https://example.test/space-wolves/#room='+swCode);await swLobby.click('netLeave');
console.log('PASS PARTY WORLD subpath API, invitation link and return-to-lobby control');

// V1.0.6: first-motion acceleration, touch cancellation, immediate offline barrier,
// stale response after offline/online transitions, identity and coordinate recovery.
const net102=browser(bg.saved,'','/space-wolves/');await net102.poll();
assert(net102.eval('SpaceNet.canMove()'));
const room102=net102.saved.get('spaceWolfRoom-v03');
const joy=net102.get('joy');
joy.onpointerdown({pointerId:7,clientX:750,clientY:420,preventDefault(){}});
assert.equal(net102.eval('joy.id'),7);
joy.onpointercancel({pointerId:7});assert.equal(net102.eval('joy.id'),null);assert.equal(net102.eval('joy.x'),0);
await net102.poll();assert(net102.nextDelay()>=500);
net102.eval('player.x+=.18;SpaceNet.capture(player)');assert(net102.nextDelay()<=180);
const delayed=net102.holdNext('sync'),flight=net102.poll();await delayed.started;
// Pending movement counts toward prediction budget; don't allow unbounded extrapolation.
net102.eval('for(let i=0;i<17;i++){player.x+=.2;SpaceNet.capture(player)}');
assert.equal(net102.eval('SpaceNet.canMove()'),false);
net102.setOnline(false);assert.match(net102.get('networkStatus').textContent,/網路已離線/);assert(!net102.eval('SpaceNet.canMove()'));
assert.equal(net102.eval('SpaceNet.remotes().length'),0);assert(net102.get('networkRetry').disabled);
net102.setOnline(true);assert(!net102.eval('SpaceNet.canMove()'));
delayed.release();await flight;assert.equal(net102.nextDelay(),1);assert(!net102.eval('SpaceNet.canMove()'));
await net102.poll();assert(net102.eval('SpaceNet.canMove()'));assert.equal(net102.saved.get('spaceWolfRoom-v03'),room102);
assert.equal(net102.eval('player.x'),sqlite.prepare('SELECT x FROM sw_players WHERE room_code=? AND name=?').get(JSON.parse(room102).code,net102.eval('player.name')).x);
net102.setOnline(false);assert(!net102.eval('SpaceNet.canMove()'));net102.setOnline(true);assert.equal(net102.nextDelay(),1);await net102.poll();assert(net102.eval('SpaceNet.canMove()'));
console.log('PASS V1.0.6 pointer cancellation, idle-to-moving poll, in-flight prediction budget, network event recovery, same seat and authoritative position');

// V1.0.6 mobile back/forward-cache wake and a mutation that completed while frozen.
net102.eval('player.x+=.15;SpaceNet.capture(player)');
const stale=net102.holdNext('sync'),stalePoll=net102.poll();await stale.started;
net102.page('pagehide');assert(!net102.eval('SpaceNet.canMove()'));assert.equal(net102.eval('SpaceNet.remotes().length'),0);
net102.page('pageshow');assert(!net102.eval('SpaceNet.canMove()'));
stale.fail();await stalePoll;assert.equal(net102.nextDelay(),1);assert.equal(net102.eval('SpaceNet.diagnostics().failures'),0);assert(!net102.eval('SpaceNet.canMove()'));
await net102.poll();assert(net102.eval('SpaceNet.canMove()'));assert.equal(net102.saved.get('spaceWolfRoom-v03'),room102);
net102.page('pagehide');assert.equal(net102.nextDelay(),undefined);assert.equal(net102.get('networkRetry').disabled,true);net102.page('pageshow');assert.equal(net102.nextDelay(),1);await net102.poll();assert(net102.eval('SpaceNet.canMove()'));
const sleeping=browser(new Map(),'','/space-wolves/',{width:390,height:844,dpr:3});await sleeping.click('netButton');sleeping.get('netName').value='V106手機休眠';sleeping.get('netCapacity').value='4';await sleeping.click('netCreate');
const seat=JSON.parse(sleeping.saved.get('spaceWolfRoom-v03'));
const mutation=sleeping.holdNext('addBot'),adding=sleeping.click('netAddBot');await mutation.started;
sleeping.page('pagehide');sleeping.page('pageshow');mutation.release();await adding;
assert.equal(sleeping.nextDelay(),1);assert.match(sleeping.get('networkStatus').textContent,/恢復同步中/);
const countSeats=()=>sqlite.prepare('SELECT count(*) n FROM sw_players WHERE room_code=?').get(seat.code).n;
assert.equal(countSeats(),2);await sleeping.poll();assert.equal(countSeats(),2);assert.equal(sleeping.saved.get('spaceWolfRoom-v03'),JSON.stringify(seat));assert.match(sleeping.get('networkStatus').textContent,/等待室/);
await sleeping.click('netLeave');
console.log('PASS V1.0.6 page freeze/wake, stale error ignored, pending mutation reconciled once, same seat and blocked controls');

// V1.0.7 quieter polling only outside encounters; foreground movement wakes it promptly.
const quietHost=browser(),quietGuest=browser();
await quietHost.click('netButton');quietHost.get('netName').value='節流船員';quietHost.get('netCapacity').value='2';await quietHost.click('netCreate');
const quietCode=JSON.parse(quietHost.saved.get('spaceWolfRoom-v03')).code;
await quietHost.poll();assert(quietHost.nextDelay()>=1450&&quietHost.nextDelay()<1490);
await quietGuest.click('netButton');quietGuest.get('netName').value='節流好友';quietGuest.get('netCodeInput').value=quietCode;await quietGuest.click('netJoin');await quietGuest.click('netReady');await quietHost.poll();await quietHost.click('netStart');await quietHost.click('roleContinue');await quietGuest.poll();await quietGuest.click('roleContinue');
const placeQuiet=(u,x,y)=>sqlite.prepare('UPDATE sw_players SET x=?,y=?,last_seen=?,moved_at=? WHERE room_code=? AND name=?').run(x,y,now,now,quietCode,u.eval('player.name'));
placeQuiet(quietHost,29,22.5);placeQuiet(quietGuest,5.5,5.5);await quietHost.poll();
assert.equal(quietHost.eval('SpaceNet.remotes().length'),0);assert(quietHost.nextDelay()>=750&&quietHost.nextDelay()<790);
assert(quietHost.eval('SpaceNet.diagnostics().syncRequests')>0);
quietHost.eval('player.x+=.18;SpaceNet.capture(player)');assert(quietHost.nextDelay()<=180);await quietHost.poll();
// No reduced cadence when the server supplies a nearby player or active emergency.
placeQuiet(quietGuest,29,22.5);await quietHost.poll();assert(quietHost.eval('SpaceNet.remotes().length')>0);assert(quietHost.nextDelay()>=550&&quietHost.nextDelay()<590);
placeQuiet(quietGuest,5.5,5.5);sqlite.prepare("UPDATE sw_rooms SET sabotage_id='test',sabotage_type='oxygen',sabotage_state='active',sabotage_deadline=? WHERE code=?").run(now+100000,quietCode);
await quietHost.poll();assert(quietHost.nextDelay()>=550&&quietHost.nextDelay()<590);
quietHost.get('settings').onclick();quietHost.get('guide').onclick();assert(!quietHost.get('modalBody').innerHTML.includes('guidePractice'));quietHost.get('close').onclick();
assert(!quietHost.eval('playtestReport()').includes(quietCode));assert.match(quietHost.eval('playtestReport()'),/本次連線同步請求：\d+/);
console.log('PASS V1.0.7 adaptive lobby/quiet vs encounter and sabotage cadence, instant movement wake, anonymous sync counter, no live tutorial route');

// V1.0.10 confirmed vs uncertain actions, never replay a mutation automatically.
const receiptHost=browser(new Map(),'','/space-wolves/');
await receiptHost.click('netButton');receiptHost.get('netName').value='回執測試房主';receiptHost.get('netCapacity').value='4';await receiptHost.click('netCreate');
const receiptSeat=receiptHost.saved.get('spaceWolfRoom-v03'),receiptCode=JSON.parse(receiptSeat).code;
const botQty=()=>sqlite.prepare('SELECT count(*) n FROM sw_players WHERE room_code=? AND is_bot=1').get(receiptCode).n;
receiptHost.loseNext('addBot');await receiptHost.click('netAddBot');assert.equal(botQty(),1);
assert(receiptHost.saved.has('spaceWolfPendingAction-v1'));assert.match(receiptHost.get('netContent').innerHTML,/操作待確認/);
const resumedReceipt=browser(receiptHost.saved,'','/space-wolves/');await resumedReceipt.poll();assert.equal(botQty(),1);assert.equal(resumedReceipt.saved.get('spaceWolfRoom-v03'),receiptSeat);
assert.equal(resumedReceipt.saved.get('spaceWolfPendingAction-v1'),undefined);assert.equal(resumedReceipt.eval('SpaceNet.diagnostics().recoveredActions'),1);assert(!resumedReceipt.get('netContent').innerHTML.includes('操作待確認'));
resumedReceipt.denyNext('addBot',503);await resumedReceipt.click('netAddBot');assert.equal(botQty(),1);
const rejectedOp=JSON.parse(resumedReceipt.saved.get('spaceWolfPendingAction-v1'));await resumedReceipt.poll();assert.equal(botQty(),1);assert.equal(JSON.parse(resumedReceipt.saved.get('spaceWolfPendingAction-v1')).id,rejectedOp.id);
await resumedReceipt.click('netAddBot');assert.equal(botQty(),2);assert.equal(resumedReceipt.saved.get('spaceWolfPendingAction-v1'),undefined);
assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM sw_action_receipts WHERE room_code=? AND request_id=?').get(receiptCode,rejectedOp.id).n,1);
resumedReceipt.denyNext('sync',401,true);await resumedReceipt.poll();assert.equal(resumedReceipt.saved.get('spaceWolfRoom-v03'),receiptSeat);assert(resumedReceipt.eval('SpaceNet.active()'));assert.match(resumedReceipt.get('networkStatus').textContent,/需重新驗證/);
await resumedReceipt.click('networkRetry');await resumedReceipt.poll();assert.equal(resumedReceipt.saved.get('spaceWolfRoom-v03'),receiptSeat);assert.match(resumedReceipt.get('networkStatus').textContent,/等待室/);
const receiptGuest=browser(new Map(),'','/space-wolves/');await receiptGuest.click('netButton');receiptGuest.get('netName').value='回執好友';receiptGuest.get('netCodeInput').value=receiptCode;await receiptGuest.click('netJoin');await receiptGuest.click('netReady');await resumedReceipt.poll();await resumedReceipt.click('netStart');await resumedReceipt.click('roleContinue');await receiptGuest.poll();await receiptGuest.click('roleContinue');
await resumedReceipt.click('emergencyCall');await resumedReceipt.click('confirmMeeting');assert.equal(resumedReceipt.get('meetingOverlay').hidden,false);
resumedReceipt.get('chatInput').value='斷線聊天只送一次';resumedReceipt.loseNext('chat');await resumedReceipt.get('chatForm').onsubmit({preventDefault(){}});
const msgQty=()=>sqlite.prepare("SELECT count(*) n FROM sw_chat WHERE room_code=? AND text='斷線聊天只送一次'").get(receiptCode).n;assert.equal(msgQty(),1);
assert(resumedReceipt.saved.has('spaceWolfPendingAction-v1'));assert.equal(resumedReceipt.get('chatInput').value,'斷線聊天只送一次');
await resumedReceipt.poll();assert.equal(msgQty(),1);assert.equal(resumedReceipt.get('chatInput').value,'');assert.equal(resumedReceipt.saved.get('spaceWolfPendingAction-v1'),undefined);
assert.match(resumedReceipt.eval('playtestReport()'),/已確認失聯操作：2/);assert(!resumedReceipt.eval('playtestReport()').includes('斷線聊天只送一次'));assert(!resumedReceipt.eval('playtestReport()').includes(receiptCode));
console.log('PASS V1.0.10 frontend receipt sync after reload, pre-dispatch rejection manual same-ID retry, no automatic mutation, site authorization preserves seat, lost chat response clears only acknowledged draft, anonymous metrics and finished controls blocked on wake');

// V1.0.11 feedback: distinguish busy, offline, stale response, retry and confirmed state.
const ux=browser(new Map(),'','/space-wolves/',{width:390,height:844,dpr:3});
await ux.click('netButton');ux.get('netName').value='連線體驗測試';ux.get('netCapacity').value='4';await ux.click('netCreate');
assert(ux.get('networkDetail').hidden);
const uxHold=ux.holdNext('addBot'),uxAdding=ux.click('netAddBot');await uxHold.started;
assert.match(ux.get('networkDetail').textContent,/正在處理操作/);
assert.equal(ux.eval('SpaceNet.canMove()'),false);
await ux.click('netAddBot');uxHold.release();await uxAdding;
assert(ux.get('networkDetail').hidden);
const uxCode=JSON.parse(ux.saved.get('spaceWolfRoom-v03')).code;
assert.equal(sqlite.prepare('SELECT count(*) n FROM sw_players WHERE room_code=? AND is_bot=1').get(uxCode).n,1);
ux.denyNext('addBot',503);await ux.click('netAddBot');assert.match(ux.get('networkDetail').textContent,/恢復房間/);assert(!ux.get('networkRetry').hidden);
assert.equal(ux.eval('SpaceNet.diagnostics().failedRequests'),1);
await ux.poll();assert.match(ux.get('networkDetail').textContent,/先前操作待確認/);assert.equal(ux.eval('SpaceNet.diagnostics().recoveries'),1);
await ux.click('netAddBot');assert(ux.get('networkDetail').hidden);
const uxOld=ux.holdNext('sync'),uxPolling=ux.poll();await uxOld.started;
ux.setOnline(false);assert.match(ux.get('networkDetail').textContent,/網路恢復/);assert(ux.get('networkRetry').disabled);assert.equal(ux.eval('SpaceNet.diagnostics().ping'),null);
ux.setOnline(true);assert.match(ux.get('networkDetail').textContent,/恢復房間/);assert(ux.get('networkRetry').disabled);
now+=950;uxOld.release();await uxPolling;assert.equal(ux.eval('SpaceNet.diagnostics().ping'),null);assert.equal(ux.eval('SpaceNet.diagnostics().recoveries'),1);
await ux.poll();assert(ux.get('networkDetail').hidden);assert.equal(ux.eval('SpaceNet.diagnostics().recoveries'),2);assert.equal(ux.eval('SpaceNet.diagnostics().failedRequests'),1);assert.equal(ux.eval('SpaceNet.diagnostics().ping'),0);
assert.match(ux.eval('playtestReport()'),/本次連線請求失敗：1/);assert.match(ux.eval('playtestReport()'),/成功恢復連線：2/);assert(!ux.eval('playtestReport()').includes(uxCode));assert(!ux.eval('playtestReport()').includes('連線體驗測試'));
ux.eval("pressed.add('w');joy.id=12;joy.x=1;autoRoute=[{x:12,y:12}];player.moving=true");ux.page('blur');
assert(ux.eval('pressed.size===0&&joy.id===null&&joy.x===0&&autoRoute.length===0&&!player.moving'));
await ux.click('netLeave');assert(ux.get('networkDetail').hidden);assert.equal(ux.eval('SpaceNet.diagnostics().mode'),'自由探索');
console.log('PASS V1.0.11 mobile-width UX, busy duplicate prevention, uncertain action guidance, offline and stale response, recovery counters, anonymous report, blur input cleanup and leave reset');

// V1.0.12: room preflight and meeting UX with actual authoritative Worker responses.
let polish=browser(new Map(),'','/space-wolves/',{width:390,height:844,dpr:3});
const polishFriend=browser(new Map(),'','/space-wolves/',{width:390,height:844,dpr:3});
await polish.click('netButton');polish.get('netName').value='完成度房主';polish.get('netCapacity').value='8';await polish.click('netCreate');
const polishCode=JSON.parse(polish.saved.get('spaceWolfRoom-v03')).code;
const hint=()=>polish.get('netContent').innerHTML;
assert.match(hint(),/至少需要 2 人/);
await polish.click('netStart');assert.equal(sqlite.prepare('SELECT phase FROM sw_rooms WHERE code=?').get(polishCode).phase,'lobby');
await polishFriend.click('netButton');polishFriend.get('netName').value='完成度好友';polishFriend.get('netCodeInput').value=polishCode;await polishFriend.click('netJoin');await polish.poll();
assert.match(hint(),/1 人尚未準備/);
// Real DOM replaces the lobby contents; emulate its scroll reset on innerHTML assignment.
const lobbyContent=polish.get('netContent'),lobbyDialog=polish.get('netDialog'),lobbyRoster=polish.get('netRoster'),lobbyFocus=polish.get('netDifficulty');
let lobbyMarkup=lobbyContent.innerHTML,focusRestored=0;lobbyDialog.scrollTop=210;lobbyRoster.scrollTop=72;
lobbyContent.contains=e=>e===lobbyFocus;lobbyFocus.focus=opts=>{assert.equal(opts.preventScroll,true);focusRestored++};
polish.eval("document.activeElement=document.getElementById('netDifficulty')");
Object.defineProperty(lobbyContent,'innerHTML',{configurable:true,get(){return lobbyMarkup},set(v){lobbyMarkup=v;lobbyDialog.scrollTop=0;lobbyRoster.scrollTop=0}});
await polishFriend.click('netReady');await polish.poll();assert.match(hint(),/所有開局條件已符合/);
assert.equal(lobbyDialog.scrollTop,210);assert.equal(lobbyRoster.scrollTop,72);assert(focusRestored>0);
polish.eval("document.activeElement=null");
await polish.click('netAddBot');assert.match(hint(),/含 AI 需至少 4 人/);await polish.click('netAddBot');
polish.get('netAdvanced').value='2';await polish.get('netAdvanced').onchange();assert.match(hint(),/擴充職業需至少 8 人/);
polish.get('netAdvanced').value='0';await polish.get('netAdvanced').onchange();assert.match(hint(),/所有開局條件已符合/);
polish.denyNext('sync',503);await polish.poll();assert.equal(polish.get('netRetry').hidden,false);assert.match(hint(),/等待連線同步/);
await polish.click('netRetry');await polish.poll();assert.equal(polish.get('netRetry').hidden,true);assert.match(hint(),/所有開局條件已符合/);
await polish.click('netStart');await polish.click('roleContinue');await polishFriend.poll();await polishFriend.click('roleContinue');
await polish.click('emergencyCall');await polish.click('confirmMeeting');await polishFriend.poll();
assert.equal(polish.get('meetingOverlay').hidden,false);
const draftKey='spaceWolfMeetingDraft-v1',draftText='尚未送出的線索';
function typeDraft(u,t){u.get('chatInput').value=t;u.get('chatInput').oninput()}
function submitDraft(u){return u.get('chatForm').onsubmit({preventDefault(){}})}
// Chinese IME candidate confirmation must not submit unfinished text or block IME default.
const imeInput=polishFriend.get('chatInput');imeInput.oncompositionstart();typeDraft(polishFriend,'中文候選字');
let imePrevented=false;imeInput.onkeydown({key:'Enter',isComposing:true,keyCode:229,preventDefault(){imePrevented=true}});assert.equal(imePrevented,false);
await submitDraft(polishFriend);imeInput.oncompositionend();await submitDraft(polishFriend);
assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM sw_chat WHERE room_code=? AND text=?').get(polishCode,'中文候選字').n,0);
now+=200;await submitDraft(polishFriend);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM sw_chat WHERE room_code=? AND text=?').get(polishCode,'中文候選字').n,1);
typeDraft(polish,draftText);assert.equal(JSON.parse(polish.saved.get(draftKey)).text,draftText);
assert(!polish.eval('playtestReport()').includes(draftText));
polish=browser(polish.saved,'','/space-wolves/',{width:390,height:844,dpr:3});await polish.poll();assert.equal(polish.get('chatInput').value,draftText);
polish.setOnline(false);assert.equal(polish.get('meetingRetry').hidden,false);assert.equal(polish.get('meetingRetry').disabled,true);assert.match(polish.get('chatNote').textContent,/可繼續編輯草稿/);
typeDraft(polish,'離線新增的線索');await submitDraft(polish);assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM sw_chat WHERE room_code=? AND text=?").get(polishCode,'離線新增的線索').n,0);
polish.setOnline(true);await polish.poll();assert.equal(polish.get('meetingRetry').hidden,true);assert.equal(polish.get('chatInput').value,'離線新增的線索');
polish.denyNext('sync',503);await polish.poll();assert.equal(polish.get('meetingRetry').disabled,false);await polish.click('meetingRetry');await polish.poll();assert.equal(polish.get('meetingRetry').hidden,true);
// A lost message response must clear the acknowledged draft, never a newer draft.
polish.loseNext('chat');await submitDraft(polish);assert(polish.saved.has('spaceWolfPendingAction-v1'));
typeDraft(polish,'後來編輯的新線索');polish=browser(polish.saved,'','/space-wolves/',{width:390,height:844,dpr:3});await polish.poll();
assert.equal(polish.get('chatInput').value,'後來編輯的新線索');assert.equal(JSON.parse(polish.saved.get(draftKey)).text,'後來編輯的新線索');assert(!polish.saved.has('spaceWolfPendingAction-v1'));
assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM sw_chat WHERE room_code=? AND text=?').get(polishCode,'離線新增的線索').n,1);
now+=1200;await submitDraft(polish);assert.equal(polish.get('chatInput').value,'');assert(!polish.saved.has(draftKey));
// Reading older chat must not jump down when another participant sends a message.
const chatLog=polish.get('meetingChat');chatLog.scrollHeight=1200;chatLog.clientHeight=150;chatLog.scrollTop=110;
typeDraft(polishFriend,'新的公開討論');now+=1200;await submitDraft(polishFriend);await polish.poll();
assert.match(chatLog.innerHTML,/新的公開討論/);assert.equal(chatLog.scrollTop,110);assert.equal(polish.get('chatLatest').hidden,false);
await polish.click('chatLatest');assert.equal(chatLog.scrollTop,1200);assert.equal(polish.get('chatLatest').hidden,true);
now+=26000;await polish.poll();await polishFriend.poll();
const friendID=sqlite.prepare('SELECT id FROM sw_players WHERE room_code=? AND name=?').get(polishCode,'完成度好友').id;
const voteRoster=polish.get('meetingRoster');let voteMarkup=voteRoster.innerHTML;voteRoster.scrollTop=95;
Object.defineProperty(voteRoster,'innerHTML',{configurable:true,get(){return voteMarkup},set(v){voteMarkup=v;voteRoster.scrollTop=0}});
await polish.click('vote-'+friendID);assert.equal(voteRoster.scrollTop,95);assert.match(polish.get('ballotNote').textContent,/已選擇：完成度好友/);assert(!polish.get('voteConfirm').disabled);
polish.setOnline(false);await polish.click('voteSkip');assert(polish.get('voteConfirm').disabled);
polish.setOnline(true);await polish.poll();assert.match(polish.get('ballotNote').textContent,/已選擇：完成度好友/);
polish.loseNext('vote');await polish.click('voteConfirm');await polish.poll();
assert.equal(polish.get('voteConfirm').textContent,'已投票');assert.match(polish.get('ballotNote').textContent,/選票已鎖定：完成度好友/);
assert(!polish.saved.has(draftKey));
typeDraft(polish,'會議結束後不應保留');await polishFriend.poll();await polishFriend.click('voteSkip');await polishFriend.click('voteConfirm');now+=30000;await polish.poll();assert(!polish.saved.has(draftKey));
assert(!polish.eval('playtestReport()').includes('會議結束後不應保留'));
console.log('PASS V1.0.12 authoritative room preflight, all overlay retries, scoped draft reload and receipt/newer draft isolation, chat scroll preservation and jump, explicit vote choice, offline vote protection and meeting cleanup');

console.log('PASS V1.0.13 RC1 lobby scroll and keyboard focus retention, IME submit guard including compositionend, meeting roster scroll retention');


// V1.0.13 RC2: transport may return HTTP 200 with a malformed or mismatched body.
const guard=browser(new Map(),'','/space-wolves/',{width:390,height:844,dpr:3});await guard.click('netButton');guard.get('netName').value='RC2驗收房主';guard.get('netCapacity').value='4';
guard.setOnline(false);await guard.click('netCreate');
const entryKey='spaceWolfPendingEntry-v1',seatKey='spaceWolfRoom-v03';
assert(guard.saved.has(entryKey));assert.equal(guard.requests('create'),0);assert.equal(guard.eval('SpaceNet.active()'),false);
await guard.click('netRetryEntry');assert.equal(guard.requests('create'),0);
guard.setOnline(true);assert.equal(guard.requests('create'),0);
guard.corruptNext('create',s=>({...s,room:null}));await guard.click('netRetryEntry');
assert(guard.saved.has(entryKey));assert(!guard.eval('SpaceNet.active()'));assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM sw_players WHERE name='RC2驗收房主'").get().n,1);
await guard.click('netRetryEntry');assert(guard.eval('SpaceNet.active()'));assert(!guard.saved.has(entryKey));
const guardSeat=JSON.parse(guard.saved.get(seatKey)),guardCode=guardSeat.code,guardId=guardSeat.playerId;
assert.equal(guardId,sqlite.prepare('SELECT id FROM sw_players WHERE room_code=? AND name=?').get(guardCode,'RC2驗收房主').id);
for(const modify of [s=>({ok:true}),s=>({...s,room:{...s.room,code:guardCode==='ABC234'?'DEF234':'ABC234'}}),s=>({...s,me:{...s.me,id:'wrong-seat'}}),s=>({...s,players:null}),s=>({...s,room:{...s.room,epoch:-1}}),
 s=>({...s,signals:[null]}),
 s=>({...s,signals:[{senderId:'x',name:'x',kind:'unrecognized',at:s.serverNow}]}),
 s=>({...s,monitor:[{name:'test',signals:[null]}]}),
 s=>({...s,room:{...s.room,settings:{...s.room.settings,discuss:'bad'}}}),
 s=>({...s,room:{...s.room,taskProgress:{done:2,total:1}}}),
 s=>({...s,room:{...s.room,roster:s.room.roster.map(p=>({...p,role:'wolf'}))}}),
 s=>({...s,me:{...s.me,color:'invalid'}})]){
 guard.corruptNext('sync',modify);await guard.poll();assert(guard.eval('SpaceNet.active()'));assert.equal(guard.get('netRetry').hidden,false);assert.deepEqual(JSON.parse(guard.saved.get(seatKey)),guardSeat);
 await guard.click('netRetry');await guard.poll();assert.equal(guard.get('netRetry').hidden,true);assert.equal(guard.eval('player.name'),'RC2驗收房主');
}
const badReload=browser(guard.saved);badReload.corruptNext('sync',s=>{const id='another-seat',old=s.me.id;return {...s,room:{...s.room,hostId:id,roster:s.room.roster.map(p=>p.id===old?{...p,id}:p)},me:{...s.me,id}}});await badReload.poll();
assert(badReload.eval('SpaceNet.active()'));assert.equal(badReload.get('netRetry').hidden,false);assert.deepEqual(JSON.parse(badReload.saved.get(seatKey)),guardSeat);
await badReload.click('netRetry');await badReload.poll();assert.equal(badReload.get('netRetry').hidden,true);
// During creation, background-and-return must trigger fresh synchronization; no second seat.
const movingEntry=browser();await movingEntry.click('netButton');movingEntry.get('netName').value='RC2背景確認';movingEntry.get('netCapacity').value='4';
const entryHold=movingEntry.holdNext('create'),entryFlight=movingEntry.click('netCreate');await entryHold.started;movingEntry.setHidden(true);movingEntry.setHidden(false);entryHold.release();await entryFlight;
assert(movingEntry.eval('SpaceNet.active()'));assert.match(movingEntry.get('networkStatus').textContent,/恢復同步中/);assert.equal(movingEntry.get('netRetry').hidden,false);
await movingEntry.poll();assert.equal(movingEntry.get('netRetry').hidden,true);assert.equal(movingEntry.requests('create'),1);
assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM sw_players WHERE name='RC2背景確認'").get().n,1);
// A click made on a stale lobby must not send the previous round's mutation after a held sync.
const guardFriend=browser();await guardFriend.click('netButton');guardFriend.get('netName').value='RC2驗收好友';guardFriend.get('netCodeInput').value=guardCode;await guardFriend.click('netJoin');await guardFriend.click('netReady');
await guard.poll();await guard.click('netStart');assert.equal(guard.get('roleOverlay').hidden,false);
const h=guardFriend.holdNext('sync'),p=guardFriend.poll();await h.started;
const sentReady=guardFriend.requests('ready'),staleClick=guardFriend.click('netReady');h.release();await p;await staleClick;
assert.equal(guardFriend.requests('ready'),sentReady);assert.equal(guardFriend.get('roleOverlay').hidden,false);
await guardFriend.click('roleContinue');assert(guardFriend.eval('SpaceNet.canMove()'));
const finalSeat=JSON.parse(guardFriend.saved.get(seatKey));
for(const modify of [
 s=>({...s,signals:[null]}),
 s=>({...s,monitor:[{name:'test',signals:[null]}]}),
 s=>({...s,room:{...s.room,taskProgress:{done:99,total:1}}}),
 s=>({...s,room:{...s.room,event:{type:'dust',until:'oops'}}})
]){
 guardFriend.corruptNext('sync',modify);await guardFriend.poll();
 assert.equal(guardFriend.eval('SpaceNet.canMove()'),false);
 assert.deepEqual(JSON.parse(guardFriend.saved.get(seatKey)),finalSeat);
 await guardFriend.click('netRetry');await guardFriend.poll();
 assert(guardFriend.eval('SpaceNet.canMove()'));
}
console.log('PASS Final: corrupted nested lobby/playing payloads rejected before HUD mutation; controls blocked until verified same-seat recovery');
// Quit test rooms, not production data.
await guard.click('roleContinue');await guard.click('netButton');await guard.click('netLeave');await guardFriend.click('netButton');await guardFriend.click('netLeave');await movingEntry.click('netLeave');
console.log('PASS V1.0.13 RC2 malformed snapshots, room and seat identity, stored seat verification, offline entry, background entry barrier, stale lobby operation suppression and clean departure');

const publicRetry=browser();await publicRetry.click('netButton');
publicRetry.get('netName').value='Full public retry';publicRetry.get('netCapacity').value='4';
publicRetry.denyNext('create',429);await publicRetry.click('netCreate');
assert(publicRetry.saved.has('spaceWolfPendingEntry-v1'));
const retained=JSON.parse(publicRetry.saved.get('spaceWolfPendingEntry-v1')).token;
assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM sw_players WHERE name='Full public retry'").get().n,0);
await publicRetry.click('netRetryEntry');assert(publicRetry.eval('SpaceNet.active()'));
assert.equal(JSON.parse(publicRetry.saved.get('spaceWolfRoom-v03')).token,retained);
await publicRetry.click('netButton');await publicRetry.click('netLeave');
console.log('PASS public rate-limit UI: 429 preserves exact entry UUID; explicit retry creates one seat');
