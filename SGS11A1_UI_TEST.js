// Presentation model and DOM-unit checks; no game mutations or network.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'sgs','index.html'),'utf8');
const block=html.split('/* SGS11A1_PRESENTATION_START')[1].split('/* SGS11A1_PRESENTATION_END */')[0];
const code=block.slice(block.indexOf('*/')+2);
class El{
 constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.className='';this.value=''}
 set textContent(v){this.value=String(v);this.children=[]}
 get textContent(){return this.children.length?this.children.map(v=>v.textContent).join(''):this.value}
 setAttribute(k,v){this.attrs[k]=v}
 append(...children){this.children.push(...children)}
 replaceChildren(...children){this.children=children;this.value=''}
}
const status=new El('div'),ctx=vm.createContext({document:{createElement:tag=>new El(tag)},$:id=>id==='status'?status:null,seatDistance:(v,a,b)=>a.id===b.id?0:2});
vm.runInContext(code+'\nthis.api={sgs11Stage,sgs11StatusModel,sgs11PaintStatus,sgs11SeatInfo,sgs11FeedbackKind,sgs11FeedbackLabels};',ctx);
const {sgs11Stage,sgs11StatusModel,sgs11PaintStatus,sgs11SeatInfo,sgs11FeedbackKind,sgs11FeedbackLabels}=ctx.api;
const v={started:true,phase:'play',winner:null,me:'a',turn:'a',players:[
 {id:'a',name:'玩家 A',alive:true,hp:3,maxHp:4,handCount:2,equip:{}},
 {id:'b',name:'玩家 B',alive:true,hp:2,maxHp:3,handCount:5,equip:{weapon:{range:3}}},
 {id:'c',name:'玩家 C',alive:true,hp:4,maxHp:4,handCount:3,equip:{}},
 {id:'d',name:'玩家 D',alive:true,hp:3,maxHp:4,handCount:2,equip:{}},
 {id:'e',name:'玩家 E',alive:false,hp:0,maxHp:4,handCount:0,equip:{}}
]};
for(const [phase,index] of Object.entries({guanxing:0,luoshen:0,naked:2,tuxi:2,play:3,discard:4,finished:5,select:-1,lord:-1,rescue:-1,harvest:-1,duel:-1,unknown:-1}))assert.equal(sgs11Stage({...v,phase}).index,index,phase);
const counter={...v,phase:'counter',pending:{source:'a',target:'b',actor:'c',cardName:'五穀豐登',counterCount:1}};
let model=sgs11StatusModel(counter,'原始提示');assert.equal(model.owner,'你');assert.equal(model.actor,'玩家 C');assert.equal(model.target,'玩家 B');assert.match(model.message,/作用對象：玩家 B.*暫時抵消/);assert.equal(model.stage.index,-1);
assert.match(sgs11StatusModel({...counter,pending:{...counter.pending,counterCount:2}},'').message,/目前有效/);
assert.equal(sgs11Stage({...counter,pending:{source:null,target:'b',actor:'c',cardName:'樂不思蜀'}}).index,1);
assert.equal(sgs11Stage({...counter,pending:{source:'a',target:'b',actor:'c',cardName:'樂不思蜀'}}).index,-1);
assert.equal(sgs11Stage({...v,winner:'test'}).index,5);
assert.match(sgs11StatusModel({...v,me:'e'},'等待').message,/觀戰中/);
assert.match(sgs11StatusModel({...v,players:v.players.map(p=>p.id==='a'?{...p,autoPlay:true}:p)},'等待').message,/電腦代打中/);
status.textContent='等待';sgs11PaintStatus(counter);
assert.equal(status.children[0].children.length,6);assert.equal(status.children[0].children.filter(x=>x.attrs['aria-current']).length,0);
assert.match(status.textContent,/回合：你操作：玩家 C.*作用對象：玩家 B/);
status.textContent='你的出牌階段';sgs11PaintStatus(v);assert.equal(status.children[0].children[3].attrs['aria-current'],'step');
assert.match(status.textContent,/你的出牌階段/);
const neighbor=sgs11SeatInfo(v,v.players[1]),other=sgs11SeatInfo(v,v.players[2]),dead=sgs11SeatInfo(v,v.players[4]);
assert.equal(neighbor.neighbor,true);assert.equal(other.neighbor,false);assert.match(neighbor.hp.textContent,/體力 2\/3手牌 5/);assert.match(neighbor.dist.textContent,/攻擊範圍 3距離 2 · 鄰座/);assert.match(dead.dist.textContent,/已陣亡/);
assert.match(sgs11SeatInfo({...v,me:'e'},v.players[1]).dist.textContent,/距離 —/);
for(const [line,kind] of [['甲 使用無懈可擊（1）','counter'],['甲 閃電 判定 ♠5','judge'],['甲 受到1點傷害','attack'],['甲 恢復1點體力','heal'],['甲 裝備 青釭劍','equip'],['甲 打出閃','dodge'],['甲 陣亡','death'],['甲 使用 南蠻入侵','card']]){
 assert.equal(sgs11FeedbackKind(line,'card'),kind,line);assert.ok(sgs11FeedbackLabels[kind]);
}
assert.match(html,/pw17Sync\(v\);sgs11PaintStatus\(v\)/);
assert.match(html,/body\.sgs135\.pw17\.battle \.sgs11Track\{display:none\}/);
assert.match(html,/sgs-1\.1-a1/);
assert.match(html,/classList\.toggle\('pickable',!!q&&q\.ids\.includes\(id\)\)/);
console.log('PASS: stage/operation/target models; counter parity; dead/auto; desktop DOM; distance/neighbor; feedback colors/categories; mobile compact scope and existing server-driven target selection');
