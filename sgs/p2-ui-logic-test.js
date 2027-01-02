'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class El{
 constructor(tag,text=''){this.tagName=tag;this.textContent=text;this.children=[];this.dataset={}}
 append(el){this.children.push(el);el.parent=this}
 remove(){this.parent.children=this.parent.children.filter(x=>x!==this)}
 querySelectorAll(tag){return this.children.filter(q=>q.tagName===tag)}
}
const sent=[],dialogs=[],warns=[];
const ctx={
 descriptions:{},pw15Help:{},pw15PublicLabels:{order:['騎令待發',''],orderActive:['騎令生效','']},seatDistance:()=>0,
 skillButtons(v,a){
  a.append(new El('button','原有技能'));
  if(v.phase==='exp12')a.append(new El('strong','浴火・棄置所有手牌並恢復至 1 點體力（每局一次）'));
  if(v.phase==='play'&&v.hand.length>=2&&v.players.filter(q=>q.alive).length>=3)a.append(new El('button','發動 '+(v.players[0].hero==='賈詡'?'亂策':'號軍')));
 },
 skillBtn(a,text,fn){const e=new El('button',text);e.onclick=fn;a.append(e);return e},
 pw13Guard(v){if(ctx.roomFlowState123?.revision===v.revision)return true;warns.push('expired');return false},
 pw13ClearIntent(){ctx.pw13Intent=null},pw13Intent:null,pw13Tag:()=>{},
 pickCards28(title,cards,min,max,fn){dialogs.push({kind:'cards',title,cards,min,max,fn})},
 chooseSeats(v,players,title,fn){dialogs.push({kind:'targets',players,title,fn})},
 call(action,a){sent.push(JSON.parse(JSON.stringify({action,a})))}
};
vm.createContext(ctx);
const src=fs.readFileSync(__dirname+'/mobile135.js','utf8').split('// P2 Alpha 2: balance-only UI adapter.')[1];assert(src);vm.runInContext('// P2 Alpha 2: balance-only UI adapter.'+src,ctx);
function view(hero,others=1,cards=1){return {started:true,phase:'play',me:'0',turn:'0',revision:3,players:[{id:'0',hero,alive:true,equip:{}},...Array.from({length:others},(_,i)=>({id:String(i+1),alive:true,equip:{}}))],hand:Array.from({length:cards},(_,i)=>({id:i+10,suit:'♣',name:'閃'})),exp12:{used:[]},exp13:{active:['亂策'],roads:[]}}}
function render(v){ctx.roomFlowState123=v;let a=new El('div');ctx.skillButtons(v,a);return a}
function testSingle(hero,n){let v=view(hero);let a=render(v);const b=a.children.filter(e=>e.textContent==='發動 '+n);assert.equal(b.length,1);b[0].onclick();let select=dialogs.at(-1);assert.equal(select.min,1);assert.equal(select.max,1);select.fn([10]);let to=dialogs.at(-1);assert.deepEqual(to.players.map(q=>q.id),['1']);to.fn(['1']);assert.deepEqual(sent.at(-1),{action:'skill',a:{skill:n,cardIds:[10],targets:['1']}})}
testSingle('袁紹','號軍');testSingle('賈詡','亂策');console.log('PASS one-card / one-target duel UI, both heroes');
for(const [hero,n] of [['袁紹','號軍'],['賈詡','亂策']]){
 const v=view(hero,3,3),a=render(v),buttons=a.children.filter(e=>e.textContent==='發動 '+n);
 assert.equal(buttons.length,1);assert(a.children.some(e=>e.textContent==='原有技能'));
 buttons[0].onclick();const selection=dialogs.at(-1);assert.equal(selection.max,2);selection.fn([10,11]);dialogs.at(-1).fn(['1']);assert(!dialogs.at(-1).players.some(q=>q.id==='1'));dialogs.at(-1).fn(['2']);assert.deepEqual(sent.at(-1),{action:'skill',a:{skill:n,cardIds:[10,11],targets:['1','2']}});
}console.log('PASS both multi-target dialogs, exact payment, no duplicated buttons');
let v=view('賈詡',2,2),a=render(v);a.children.find(e=>e.textContent==='發動 亂策').onclick();const prev=sent.length;ctx.roomFlowState123={...v,revision:4};dialogs.at(-1).fn([10]);assert.equal(sent.length,prev);assert.equal(warns.length,1);console.log('PASS stale revision guarded');
v=view('袁紹');v.exp12.used=['號軍'];assert(!render(v).children.some(e=>e.dataset.p2Variable));v=view('賈詡');v.exp13.active=[];assert(!render(v).children.some(e=>e.dataset.p2Variable));console.log('PASS used skill not offered');
v=view('龐統');v.phase='exp12';v.pending={actor:'0',skillName:'浴火'};assert(render(v).children.some(e=>e.textContent.includes('並摸三張牌')));assert(ctx.descriptions.龐統.includes('摸三張牌'));assert(ctx.descriptions.曹仁.includes('若沒有手牌'));assert(ctx.pw15PublicLabels.orderActive[1].includes('馬騰摸一張牌'));console.log('PASS skill and prompt descriptions');
v=view('馬岱',1,1);v.exp13.roads=[{owner:'0',target:'1'}];assert.equal(ctx.seatDistance(v,v.players[0],v.players[1]),1);assert.equal(ctx.seatDistance(v,v.players[1],v.players[0]),2);console.log('PASS directional UI distance');
