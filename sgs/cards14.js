'use strict';
// Original expansion, Beta 1, 18 kinds / 28 physical cards. No treasure slot.
const names={整軍:['♥ 4','♦ 9'],固守:['♠ 6','♣ 8'],斷糧奇襲:['♠ 4','♣ 10'],十面埋伏:['♠ 9','♣ 9'],烈焰箭雨:['♥ 8','♦ 11'],逆轉軍機:['♥ 7','♦ 12'],奇兵調度:['♣ 3','♦ 6'],破陣令:['♠ 11','♣ 12'],分兵策:['♥ 3','♦ 3'],封關令:['♠ 7','♣ 7'],雷霆戰戟:['♠ 13'],赤鳳弓:['♥ 12'],銀風刀:['♣ 11'],鎮岳槌:['♦ 13'],玄龍戰甲:['♠ 2'],寒鐵護心:['♣ 2'],踏雪駒:['♥ 5'],赤鬃戰馬:['♦ 5']};
const basic=new Set(['整軍','固守']),delayed=new Set(['斷糧奇襲','封關令']);
const equipment={雷霆戰戟:['weapon',3],赤鳳弓:['weapon',4],銀風刀:['weapon',2],鎮岳槌:['weapon',2],玄龍戰甲:['armor',0],寒鐵護心:['armor',0],踏雪駒:['plus',0],赤鬃戰馬:['minus',0]};
const prompts=new Set(['固守','十面埋伏','十面埋伏第二張','奇兵調度','逆轉軍機','分兵策','整軍','雷霆戰戟','赤鳳弓','銀風刀','銀風刀棄牌','鎮岳槌','寒鐵護心']);
const deck=()=>Object.entries(names).flatMap(([name,ss])=>ss.map(s=>{const [suit,rank]=s.split(' '),e=equipment[name];return {name,suit,rank:Number(rank),...(e?{slot:e[0],range:e[1]}:basic.has(name)?{}:{trick:true}),...(name==='烈焰箭雨'?{damageType:'fire'}:{})}}));
const enabled=r=>r.settings?.cards14===true;
const flags=r=>r.cards14Flags??={};
const used=(r,name)=>!!flags(r)[name];
const mark=(r,name)=>flags(r)[name]=true;
const armorOff=(r,p)=>!!r.cards14Flags?.armorOff?.includes(p.id);
const weaponUsed=(r,p,name)=>!!r.cards14Flags?.weapon?.[p.id]?.[name];
function markWeapon(r,p,name){const f=flags(r);(f.weapon??={});(f.weapon[p.id]??={})[name]=true}
const armorUsed=(r,p,name)=>!!r.cards14ArmorUsed?.[p.id]?.[name];
function markArmor(r,p,name){const f=r.cards14ArmorUsed??={};(f[p.id]??={})[name]=true}
function beginArmor(r,p){if(r.cards14ArmorUsed)delete r.cards14ArmorUsed[p.id]}
// Public presentation events contain only already revealed card names and seat IDs.
function visual(r,name,kind,source,targets=[]){
 if(!enabled(r)||!Object.hasOwn(names,name)||!['cast','equip','trigger','judge'].includes(kind)||!r.players.some(p=>p.id===source))return;
 const ids=[...new Set(targets)].filter(id=>r.players.some(p=>p.id===id));
 (r.cards14Fx??=[]).push({seq:r.cards14FxSeq=(r.cards14FxSeq||0)+1,name,kind,source,targets:ids.length?ids:[source]});
 r.cards14Fx=r.cards14Fx.slice(-32);
}
function resetVisual(r){r.cards14Fx=[];r.cards14FxSeq=0}
module.exports={visual,resetVisual,names,basic,delayed,equipment,prompts,deck,enabled,flags,used,mark,armorOff,weaponUsed,markWeapon,armorUsed,markArmor,beginArmor};
