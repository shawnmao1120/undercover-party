const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const no=()=>{},grad={addColorStop:no};
const ctx=new Proxy({createLinearGradient:()=>grad,createRadialGradient:()=>grad,measureText:t=>({width:String(t).length*7})},{get(o,k){return k in o?o[k]:no}});
const elements=new Map();function el(id){return{id,value:'',width:264,height:172,clientWidth:1280,clientHeight:800,hidden:true,disabled:false,style:{},classList:{add:no,remove:no,toggle:no},setAttribute(k,v){this[k]=v},addEventListener:no,getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:1280,height:800})}}
const get=id=>{if(!elements.has(id))elements.set(id,el(id));return elements.get(id)};
const doc={getElementById:get,querySelectorAll:()=>[],querySelector:()=>get('dialog'),createElement:()=>el('canvas'),documentElement:el('html')};
let networkCalls=0;
const sandbox={document:doc,window:{addEventListener:no},innerWidth:1280,innerHeight:800,devicePixelRatio:1,requestAnimationFrame:no,performance:{now:()=>0},AbortController,sessionStorage:{getItem:()=>null,setItem:no,removeItem:no},setTimeout:()=>0,clearTimeout:no,fetch:()=>{networkCalls++;throw Error('AI must not call network')},console};
vm.createContext(sandbox);for(const file of ['game.js','network.js','solo-ai.js'])vm.runInContext(fs.readFileSync('dist/'+file,'utf8'),sandbox);
const run=s=>vm.runInContext(s,sandbox);
run(`const assertLocal=(b,msg)=>{if(!b)throw Error(msg||'assert')};
 const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const pos=(p,x,y)=>{p.x=x;p.y=y};
 const testMatch=(count=8,faction='crew',difficulty='normal',seed=7)=>new PracticeMatch({count,faction,difficulty,random:rng(seed)});
`);
const checked=run(`(()=>{
 for(let n=4;n<=15;n++){
  const p=trialTempo(n),m=new PracticeMatch({count:n,tempo:'trial',faction:'wolf',random:rng(72)});
  assertLocal(m.pace.kill===p.kill&&m.pace.discuss===p.discuss&&m.pace.vote===p.vote);
  assertLocal(m.players.filter(p=>p.role==='wolf').length===(n>=11?3:n>=7?2:1));
  assertLocal(m.me.killAt===15&&m.baseSight()===normalRoomSight(n));
  assertLocal(p.wolves<=maxWolfSeats(n));
 }
 const m=new PracticeMatch({count:7,tempo:'trial',faction:'wolf',random:rng(11)});m.start();m.time=15;const target=m.players.find(p=>p.role==='crew');pos(m.me,29,22.5);pos(target,29,23.5);assertLocal(m.kill(m.me,target));assertLocal(m.me.killAt===55);
 const text=resultReport('AI',m.players,m.progress(),'wolf','測試',{settings:m.pace,tempo:m.tempo,difficulty:m.difficulty});
 assertLocal(text.includes('AI 節奏：實戰試驗')&&text.includes('AI 難度：普通')&&!text.includes(target.name));
 setResultReport(text,'room-secret-A');assertLocal(!$('resultReportBox').value.includes('room-secret-A'));
 $('resultBalanceFeedback').value='wolf';$('resultBalanceFeedback').onchange();$('resultPaceFeedback').value='slow';$('resultPaceFeedback').onchange();
 assertLocal($('resultReportBox').value.includes('陣營平衡：狼人偏強')&&$('resultReportBox').value.includes('對局節奏：偏慢'));
 setResultReport(text+'\\n新統計','room-secret-A');assertLocal($('resultReportBox').value.includes('陣營平衡：狼人偏強'));
 $('resultMapFeedback').value='secret arbitrary injection';$('resultMapFeedback').onchange();assertLocal(!$('resultReportBox').value.includes('secret'));
 setResultReport(text,'room-secret-B');assertLocal($('resultBalanceFeedback').value===''&&!$('resultReportBox').value.includes('玩家主觀回饋'));
 return 'PASS trial presets all 12 sizes, lawful role counts and cooldown, anonymous feedback allowlist/same-round retention/new-round reset';
})()`);
console.log(checked);
get('practiceButton').onclick();get('aiCount').value='7';get('aiTempo').value='trial';get('aiTempo').onchange();assert.match(get('aiTempoInfo').textContent,/2 狼/);assert.match(get('aiTempoInfo').textContent,/40 秒/);
get('aiDifficulty').value='normal';get('aiFaction').value='wolf';get('aiStart').onclick();assert(run("SpaceAI.active()"));assert.equal(networkCalls,0);
const comparisons=run(`(()=>{
 const out=[];
 for(const n of [4,7,10,12,15])for(const seed of [11,29,57])for(const tempo of ['scaled','explore','trial']){
  const m=new PracticeMatch({count:n,tempo,difficulty:'normal',random:rng(seed)});m.bots.push(m.me);m.start();
  for(let i=0;i<6000&&!m.winner;i++)m.tick(.12);
  assertLocal(m.players.every(p=>isFree(p.x,p.y)));
  out.push({n,seed,tempo,wolves:m.players.filter(p=>p.role==='wolf').length,winner:m.winner||'unfinished',seconds:Math.round(m.time),kills:m.totalKills,firstKill:m.firstKillAt==null?null:Math.round(m.firstKillAt)});
 }
 return out;
})()`);
console.log('V110 SIMULATED seeded matches '+JSON.stringify(comparisons));
