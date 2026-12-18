'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'sgs/index.html'),'utf8'),mobile=fs.readFileSync(path.join(__dirname,'sgs/mobile135.js'),'utf8');
const block=html.split('/* SGS11A13_HAND_HINT_START')[1].split('/* SGS11A13_HAND_HINT_END */')[0];
const helpers=block.slice(block.indexOf('*/')+2);
function extract(name,next){const i=html.indexOf('function '+name+'('),j=html.indexOf(next,i+10);assert(i>=0&&j>i);return html.slice(i,j)}
const support=extract('seatDistance','\nfunction attackLegal')+'\n'+extract('attackLegal','\nfunction paintSeatChoice')+'\n'+extract('canPlaySlash','function targetPick')+'\n'+extract('responseNeed','\nfunction skillDialog');
const calls=[],nodes={},classList={remove(){},add(){}};
const ctx=vm.createContext({$:id=>nodes[id],document:{querySelectorAll:()=>[]},call:(...a)=>calls.push(a),targetPick:(...a)=>calls.push(['targetPick',...a]),trickPick:(...a)=>calls.push(['trickPick',...a]),toggleDiscard33:(...a)=>calls.push(['discard',...a]),paintSeatChoice(){},console});
vm.runInContext(support+'\n'+helpers+'\nlet seatChoice=null;this.api={sgs13TargetSet,sgs13TargetReason,sgs13HandState,sgs13PaintHand,sgs13ClickCard,sgs13PaintTargetReasons,setView(v){sgs13LatestView=v},setChoice(v){seatChoice=v}}',ctx);
const {sgs13HandState:state,sgs13TargetSet:set,sgs13TargetReason:reason,sgs13ClickCard:click,setView,setChoice,sgs13PaintTargetReasons:paintReasons,sgs13PaintHand:paint}=ctx.api;
const card=(name,id=1,extra={})=>({id,name,suit:'♠',...extra});
const v={started:true,code:'TEST',matchId:'round',revision:1,phase:'play',me:'a',turn:'a',hand:[card('殺'),card('閃',2)],pending:null,players:[
 {id:'a',hero:'劉備',alive:true,hp:4,maxHp:4,equip:{},judge:[],handCount:2},
 {id:'b',hero:'張飛',alive:true,hp:4,maxHp:4,equip:{},judge:[],handCount:1},
 {id:'c',hero:'諸葛亮',alive:true,hp:3,maxHp:3,equip:{},judge:[],handCount:0},
 {id:'d',hero:'陸遜',alive:true,hp:3,maxHp:3,equip:{plus:{name:'馬'}},judge:[],handCount:2}
]};
const clone=x=>JSON.parse(JSON.stringify(x)),kind=(v,c)=>state(v,c).kind;
assert.equal(kind(v,card('殺')),'ready');
assert.deepEqual(Array.from(set(v,v.players[0],'殺').players,p=>p.id),['b']);
assert.equal(reason(v,v.players[0],v.players[2],'殺').short,'空城');
assert.equal(reason(v,v.players[0],v.players[3],'殺').short,'超距 2/1');
assert.equal(reason(v,v.players[0],v.players[0],'殺').short,'自身');
assert.equal(kind({...v,slashUsed:true},card('殺')),'blocked');
let w=clone(v);w.slashUsed=true;w.players[0].equip.weapon={name:'諸葛連弩',range:1};assert.equal(kind(w,card('殺')),'ready');
w=clone(v);w.players[0].hero='張飛';w.slashUsed=true;assert.equal(kind(w,card('殺')),'ready');
w=clone(v);w.players[0].hero='馬超';assert.equal(reason(w,w.players[0],w.players[3],'殺'),null);
w=clone(v);w.players[0].equip.minus={};assert.equal(reason(w,w.players[0],w.players[3],'殺'),null);
w=clone(v);w.players[1].alive=false;assert.equal(reason(w,w.players[0],w.players[1],'殺').short,'已陣亡');
assert.equal(kind(v,card('桃')),'blocked');w=clone(v);w.players[0].hp=3;assert.equal(kind(w,card('桃')),'ready');
assert.equal(kind(v,card('青釭劍',1,{slot:'weapon'})),'ready');
assert.equal(kind(v,card('閃')),'blocked');assert.equal(kind(v,card('無懈可擊')),'blocked');
for(const n of ['無中生有','南蠻入侵','萬箭齊發','五穀豐登','桃園結義','閃電'])assert.equal(kind(v,card(n)),'ready',n);
w=clone(v);w.players[0].judge=[{name:'閃電'}];assert.equal(kind(w,card('閃電')),'blocked');
assert.equal(reason(v,v.players[0],v.players[3],'順手牽羊').short,'謙遜');
assert.equal(reason(v,v.players[0],v.players[2],'過河拆橋').short,'無牌');
w=clone(v);w.players[1].judge=[{name:'樂不思蜀'}];assert.equal(reason(w,w.players[0],w.players[1],'樂不思蜀').short,'重複判定');
w=clone(v);w.players[0].hero='黃月英';w.players[3].hero='甘寧';assert.equal(reason(w,w.players[0],w.players[3],'順手牽羊'),null);
assert.equal(kind(v,card('借刀殺人')),'blocked');w=clone(v);w.players[1].equip.weapon={name:'青釭劍',range:2};assert.equal(kind(w,card('借刀殺人')),'ready');
assert.equal(kind({...v,phase:'discard'},card('閃')),'ready');
assert.equal(kind({...v,turn:'b'},card('殺')),'wait');
w=clone(v);w.players[0].autoPlay=true;assert.equal(kind(w,card('殺')),'wait');
w=clone(v);w.players[0].alive=false;assert.equal(kind(w,card('殺')),'wait');
function response(phase,cardName,hero='劉備'){const w=clone(v);w.phase=phase;w.turn='b';w.players[0].hero=hero;w.pending={actor:'a',target:'b',cardName};return w}
assert.equal(kind(response('counter','五穀豐登'),card('無懈可擊')),'ready');
assert.equal(kind(response('counter','五穀豐登'),card('殺')),'blocked');
assert.equal(kind(response('group','南蠻入侵'),card('殺')),'ready');
assert.equal(kind(response('group','萬箭齊發'),card('閃')),'ready');
assert.equal(kind(response('dodge','殺','甄姬'),card('殺')),'skill');
assert.equal(kind(response('dodge','殺','趙雲'),card('殺')),'skill');
assert.equal(kind(response('rescue','殺','華佗'),card('閃',1,{suit:'♥'})),'skill');
assert.equal(kind(response('borrow','借刀殺人'),card('殺')),'blocked');
assert.equal(kind(response('follow','殺'),card('殺')),'blocked');
w=response('borrow','借刀殺人');w.players[0].equip.weapon={name:'青釭劍',range:2};assert.equal(kind(w,card('殺')),'ready');
w=response('judgeSkill','閃電');assert.equal(kind(w,card('閃')),'skill');
w=response('liuli','殺');w.pending.liuliOptions=[{cardId:1,targets:['b']}];assert.equal(kind(w,card('殺')),'skill');assert.equal(kind(w,card('閃',2)),'blocked');
w=clone(v);w.players[0].hero='趙雲';assert.equal(kind(w,card('閃')),'skill');
w=clone(v);w.players[0].hero='關羽';assert.equal(kind(w,card('閃',1,{suit:'♥'})),'skill');
assert.equal(kind({...v,pending:{actor:'b'}},card('殺')),'wait');
// Test initial click goes to original callbacks, while a clearly invalid card
// only explains; never sends an invalid extra request or locks inspection.
nodes.sgs13HandHint={textContent:'',dataset:{}};
setView(v);click({classList},2);assert.equal(calls.length,0);assert.match(nodes.sgs13HandHint.textContent,/僅限/);click({classList},1);assert.equal(calls[0][0],'targetPick');
setView({...v,phase:'discard'});click({classList},2);assert.equal(calls[1][0],'discard');
setView(response('dodge','殺'));const rr=response('dodge','殺');rr.hand=[card('閃',2),card('殺')];setView(rr);click({classList},2);assert.deepEqual(Array.from(calls[2].slice(0,1)),['respond']);
const dist={dataset:{},textContent:'距離 2 · 鄰座'};
const seat={id:'seat-d',dataset:{},title:'',querySelectorAll:()=>[dist],removeAttribute(){this.title=''}};
nodes.players={querySelectorAll:()=>[seat]};
setChoice({reasons:{d:{short:'超距 2/1',message:'距離 2 超出攻擊範圍 1'}}});paintReasons();assert.equal(dist.textContent,'超距 2/1');assert.match(seat.title,/距離 2/);
setChoice(null);paintReasons();assert.equal(dist.textContent,'距離 2 · 鄰座');assert(!('sgs13Unavailable' in dist.dataset));
// Paint the actual hand model on mock DOM, preserving inspectability.
const figures=[1,2].map(id=>({dataset:{cardId:String(id)},title:'',attrs:{},setAttribute(k,x){this.attrs[k]=x}}));
nodes.handPanel={dataset:{}};nodes.hand={querySelectorAll:()=>figures};nodes.sgs13HandLabel={hidden:false};nodes.sgs13HandHint={textContent:'',dataset:{}};
setChoice(null);paint(v);assert.equal(figures[0].dataset.sgs13State,'ready');assert.equal(figures[1].dataset.sgs13State,'blocked');assert.match(nodes.sgs13HandHint.textContent,/可直接使用 1 張/);assert.match(figures[1].attrs['aria-label'],/閃/);
nodes.sgs13HandHint.textContent='手動顯示原因';paint(v);assert.equal(nodes.sgs13HandHint.textContent,'手動顯示原因');
paint({...v,revision:2,phase:'discard'});assert.equal(figures[1].dataset.sgs13State,'ready');assert.match(nodes.sgs13HandHint.textContent,/棄置/);
assert(html.includes('margin-inline-start:auto'));assert(html.includes('margin-inline-end:auto'));assert(html.includes('#handPanel[data-sgs13-crowded=true]>#hand{gap:3px}'));assert(html.includes('f.oncontextmenu=e=>{e.preventDefault();zoomArt(img.src,c.name)}'));
assert(mobile.includes('inspectButton.hidden=choosing||!v.hand?.length;'));
assert(mobile.includes('sync.inspectContext!==inspectContext'));
console.log('PASS hand availability, public distance/target rules, counter/response, discard, skill conversion, safe click routing, target reason cleanup, centered non-clipping hand, mobile inspection');
