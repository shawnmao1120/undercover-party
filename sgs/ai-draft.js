'use strict';
// Draft weights describe play styles, not a win-rate or strength ranking.
// Accept only the bot's own offer/role and public room settings.
const GROUPS={
 sustain:'曹操 趙雲 諸葛亮 司馬懿 夏侯惇 郭嘉 甄姬 陸遜 華佗 曹仁 魏延 龐統 典韋 徐盛 董卓 周泰 左慈 華雄 小喬',
 support:'劉備 華佗 郭嘉 孫尚香 魯肅 荀彧 馬騰 張郃 法正',
 offense:'關羽 張飛 許褚 周瑜 馬超 甘寧 黃蓋 呂布 貂蟬 夏侯淵 黃忠 魏延 太史慈 張角 袁紹 典韋 馬岱 凌統 賈詡 董卓 徐晃 孫策 華雄',
 control:'司馬懿 諸葛亮 張遼 甘寧 大喬 張角 袁紹 馬岱 徐盛 賈詡 徐晃 張郃 貂蟬',
 flexible:'孫權 黃月英 呂蒙 陸遜 姜維 左慈 周瑜 趙雲 甄姬'
};
const sets=Object.fromEntries(Object.entries(GROUPS).map(([k,v])=>[k,new Set(v.split(' '))]));
const ROLE={
 主公:{sustain:3,support:1,flexible:2},
 忠臣:{support:3,control:2,sustain:1},
 反賊:{offense:3,control:2,flexible:1},
 內奸:{sustain:3,flexible:3,control:1}
};
function weights(offers,role,difficulty,capacity,roster){
 const candidates=[...new Set(offers)].filter(h=>Object.hasOwn(roster,h));
 return candidates.map(hero=>{
  if(difficulty==='easy')return {hero,weight:10};
  let score=0;
  for(const [tag,value] of Object.entries(ROLE[role]||{}))if(sets[tag].has(hero))score+=value;
  if(role==='主公'&&capacity>=5&&['曹操','劉備','孫權'].includes(hero))score+=1;
  if(role==='主公'&&roster[hero][0]>=4)score+=1;
  if(role==='內奸'&&capacity<=4&&sets.sustain.has(hero))score++;
  // Even on hard, every offered hero remains possible.
  return {hero,weight:10+score*(difficulty==='hard'?3:2)};
 });
}
function choose(offers,role,difficulty,capacity,roster,randomInt){
 const rows=weights(offers,role,difficulty,capacity,roster);if(!rows.length)return undefined;
 let i=randomInt(rows.reduce((s,r)=>s+r.weight,0));
 for(const r of rows){if(i<r.weight)return r.hero;i-=r.weight}
 return rows.at(-1).hero;
}
module.exports={weights,choose};
