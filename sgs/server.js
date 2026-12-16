const http=require('node:http'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const rooms=new Map(); const completed=new Map();
function collect(r){if(!r.winner||!r.matchId||r.recorded)return;r.recorded=true;completed.set(r.matchId,{match:r.matchId,mode:r.players.some(p=>p.bot)?'mixed':'human',players:r.players.filter(p=>!p.bot).map(p=>({visitor:p.visitor,role:p.role,outcome:(r.winner==='主公與忠臣'?['主公','忠臣'].includes(p.role):p.role===r.winner)?'win':'loss'}))});}
function settlements(){for(const r of rooms.values())collect(r);return [...completed.values()]}
function acknowledge(ids){for(const id of ids)completed.delete(id)} const ROOM_TTL=6*60*60*1000; const ONLINE_MS=15000, HOST_MS=60000; const online=p=>p.bot||Date.now()-(p.lastSeen||0)<ONLINE_MS; function migrate(r){const h=r.players.find(p=>p.id===r.host);if(h&&Date.now()-h.lastSeen>=HOST_MS){const next=r.players.find(p=>!p.bot&&online(p));if(next)r.host=next.id}} const token=()=>crypto.randomBytes(24).toString('hex');
function fail(s){throw Error(s)}
const heroes={曹操:[4,"魏","奸雄"],劉備:[4,"蜀","仁德"],孫權:[4,"吳","制衡"],關羽:[4,"蜀","武聖"],張飛:[4,"蜀","咆哮"],趙雲:[4,"蜀","龍膽"],諸葛亮:[3,"蜀","觀星、空城"],司馬懿:[3,"魏","反饋、鬼才"],許褚:[4,"魏","裸衣"],周瑜:[3,"吳","英姿"],黃月英:[3,"蜀","集智、奇才"],呂蒙:[4,"吳","克己"],夏侯惇:[4,"魏","剛烈"],張遼:[4,"魏","突襲"],郭嘉:[3,"魏","天妒、遺計"],甄姬:[3,"魏","傾國、洛神"],馬超:[4,"蜀","馬術、鐵騎"],甘寧:[4,"吳","奇襲"],黃蓋:[4,"吳","苦肉"],大喬:[3,"吳","國色、流離"],陸遜:[3,"吳","謙遜、連營"],孫尚香:[3,"吳","結姻、梟姬"],華佗:[3,"群","急救、青囊"],呂布:[4,"群","無雙"],貂蟬:[3,"群","離間、閉月"]};
const roles={4:['主公','忠臣','反賊','內奸'],5:['主公','忠臣','反賊','反賊','內奸'],6:['主公','忠臣','反賊','反賊','反賊','內奸'],7:['主公','忠臣','忠臣','反賊','反賊','反賊','內奸'],8:['主公','忠臣','忠臣','反賊','反賊','反賊','反賊','內奸']};
const basicSpec={殺:{'♠':[7,8,8,9,9,10,10],'♣':[2,3,4,5,6,7,8,8,9,9,10,10,11,11],'♥':[10,10,11],'♦':[6,7,8,9,10,13]},閃:{'♥':[2,2,13],'♦':[2,2,3,4,5,6,7,8,9,10,11,11]},桃:{'♥':[3,4,6,7,8,9,12],'♦':[12]}};
const equipment={雌雄雙股劍:['weapon',2,'♠',2],貫石斧:['weapon',3,'♦',5],諸葛連弩:['weapon',1,'♣',1],青釭劍:['weapon',2,'♠',6],青龍偃月刀:['weapon',3,'♠',5],丈八蛇矛:['weapon',3,'♠',12],方天畫戟:['weapon',4,'♦',12],麒麟弓:['weapon',5,'♥',5],八卦陣:['armor',0,'♠',2],仁王盾:['armor',0,'♣',2],赤兔:['minus',0,'♥',5],大宛:['minus',0,'♠',13],紫騂:['minus',0,'♦',13],的盧:['plus',0,'♣',5],絕影:['plus',0,'♠',5],爪黃飛電:['plus',0,'♥',13]};
const tricks={過河拆橋:6,順手牽羊:5,決鬥:3,無中生有:4,南蠻入侵:3,萬箭齊發:1,桃園結義:1,樂不思蜀:3,閃電:2,五穀豐登:2,借刀殺人:2,無懈可擊:3};
const makeDeck=()=>Object.entries(basicSpec).flatMap(([name,suits])=>Object.entries(suits).flatMap(([suit,ranks])=>ranks.map(rank=>({name,suit,rank})))).concat(Object.entries(equipment).map(([name,[slot,range,suit,rank]])=>({name,slot,range,suit,rank}))).concat(Object.entries(tricks).flatMap(([name,n])=>Array.from({length:n},(_,i)=>({name,suit:["♠","♥","♣","♦"][i%4],rank:i+1,trick:true}))));
function shuffle(a){for(let i=a.length-1;i>0;i--){let j=crypto.randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
const core=require('./core')({fail,shuffle,makeDeck});
function reset(r){collect(r);for(const k of Object.keys(r))if(!['code','capacity','players','host','revision','name','private','passwordHash','botDifficulty'].includes(k))delete r[k];r.started=false;r.phase='lobby';for(const p of r.players){for(const k of Object.keys(p))if(!['id','secret','name','lastSeen','requests','visitor','avatar','bot'].includes(k))delete p[k];p.ready=!!p.bot}}
function setup(r){r.matchId=crypto.randomUUID();r.phase='lord';let rr=shuffle([...roles[r.capacity]]);r.players.forEach((p,i)=>{p.role=rr[i];p.hand=[];p.offers=[]});let lord=r.players.find(p=>p.role==='主公');r.lord=lord.id;let fixed=['曹操','劉備','孫權'];lord.offers=fixed.concat(shuffle(Object.keys(heroes).filter(h=>!fixed.includes(h))).slice(0,2));}
function select(r,p,h){if(!['lord','select'].includes(r.phase)||p.hero||!p.offers.includes(h))fail('無效選將');p.hero=h;p.offers=[];p.hp=heroes[h][0]+(p.role==='主公'&&r.capacity>=5?1:0);if(r.phase==='lord'){if(p.id!==r.lord)fail('主公優先');let pool=shuffle(Object.keys(heroes).filter(x=>x!==h));for(let q of r.players)if(q!==p)q.offers=pool.splice(0,3);r.phase='select'}if(r.players.every(q=>q.hero)){core.start(r)}}
// Server-authoritative deadlines; one automatic operation per expired window.
const LIMITS={lord:45000,select:45000,play:60000,discard:20000};
function clock(r,renew=false){if(!r.started||r.winner||r.phase==='finished'){delete r.deadline;return}if(renew||!r.deadline)r.deadline=Date.now()+(LIMITS[r.phase]||20000)}
function expire(r){if(!r.deadline||Date.now()<r.deadline)return false;
 let p=r.players.find(q=>q.id===(r.pending?.actor??r.turn));let a={action:'respond',cardId:null};
 if(r.phase==='lord'||r.phase==='select'){for(const q of r.players.filter(q=>!q.hero&&q.offers?.length))select(r,q,q.offers[0]);}
 else {if(!p?.alive)return false;
 if(r.phase==='play')a={action:'end'};
 else if(r.phase==='discard')a={action:'discard',cardId:p.hand[0]?.id};
 else if(r.phase==='bow')a.slot=null;
 else if(r.phase==='harvest')a.cardId=r.harvest.cards[0]?.id;
 else if(r.phase==='yijiGive'){a.cardId=r.pending.yijiCards[0]?.id;a.target=p.id;}
 else if(r.phase==='trickpick'){let t=r.players.find(q=>q.id===r.pending.target);if(t.hand.length)a.slot='hand';else if(t.judge.length){a.slot='judge';a.judgeId=t.judge[0].id}else a.slot=Object.keys(t.equip).find(k=>t.equip[k]);}
 core.action(r,p,a);}
 r.revision=(r.revision||0)+1;clock(r,true);return true;
}
const controlled=p=>p.bot||!online(p);
function botStep(r){
 if(!r.started||r.winner)return false;
 let p;if(['lord','select'].includes(r.phase)){p=r.players.find(q=>controlled(q)&&!q.hero&&q.offers?.length);if(!p)return false;select(r,p,p.offers[0]);}
 else {p=r.players.find(q=>q.id===(r.pending?.actor??r.turn)&&controlled(q)&&q.alive);if(!p)return false;
 const a=botAction(r,p);core.action(r,p,a);}
 r.revision=(r.revision||0)+1;clock(r,true);return true;
}
// Infer allegiance only from public actions, never living opponents' roles.
function botRelations(r,p){
 const scores=new Map(r.players.map(q=>[q.id,q.id===r.lord?8:0]));
 const add=(id,n)=>scores.set(id,Math.max(-8,Math.min(8,(scores.get(id)||0)+n)));
 for(const line of [...(r.logs||[])].reverse()){
  const matches=[];
  for(const a of r.players)for(const b of r.players)if(a!==b){
   if(line===a.name+' 對 '+b.name+' 使用殺'||['決鬥','過河拆橋','順手牽羊'].some(n=>line===a.name+' 使用 '+n+' 對 '+b.name)||line===a.name+' 放置 樂不思蜀 至 '+b.name)matches.push([a,b]);
  }
  if(matches.length!==1)continue;
  const [a,b]=matches[0];if(a.id===r.lord)continue;
  if(b.id===r.lord)add(a.id,-4);else if(Math.abs(scores.get(b.id))>=2)add(a.id,-Math.sign(scores.get(b.id)));
 }
 const affinity=q=>{if(q===p)return 10;const v=scores.get(q.id)||0;if(p.role==='反賊')return -v;if(p.role==='內奸'){if(q.id===r.lord)return r.players.filter(t=>t.alive).length>2?3:-8;return -Math.max(1,v<0?3:1);}return v;};
 return {affinity,enemy:q=>q!==p&&affinity(q)<=0,ally:q=>affinity(q)>0};
}
function botAction(r,p){const difficulty=r.botDifficulty||'normal', hand=p.hand, x=r.pending||{}, live=r.players.filter(q=>q.alive), lord=r.lord;
 const card=n=>hand.find(c=>c.name===n), reply=(c,extra={})=>({action:'respond',cardId:c?.id??null,...extra}), play=(c,extra={})=>({action:'play',cardId:c.id,...extra});
 const relations=botRelations(r,p); const enemy=relations.enemy;
 const distance=q=>Math.max(1,Math.min(Math.abs(live.indexOf(p)-live.indexOf(q)),live.length-Math.abs(live.indexOf(p)-live.indexOf(q)))+(q.equip.plus?1:0)-(p.equip.minus?1:0)-(p.hero==='馬超'?1:0));
 const slash=()=>card('殺')||hand.find(c=>p.hero==='趙雲'&&c.name==='閃'||p.hero==='關羽'&&['♥','♦'].includes(c.suit));
 const slashReply=()=>{let c=slash();if(!c&&p.equip.weapon?.name==='丈八蛇矛'&&hand.length>=2)return reply(null,{cardIds:cheap().slice(0,2).map(c=>c.id)});return reply(c,c&&c.name!=='殺'?{as:'殺'}:{})};
 const ally=relations.ally;
 const value=c=>({桃:10,閃:7,無懈可擊:6,殺:4,無中生有:9}[c.name]||2);
 const cheap=()=>[...hand].sort((a,b)=>value(a)-value(b));
 const foes=live.filter(enemy).sort((a,b)=>difficulty==='easy'?0:(relations.affinity(a)-relations.affinity(b))*2+a.hp-b.hp);
 const male=q=>!['大喬','孫尚香','貂蟬','甄姬','黃月英'].includes(q.hero);
 const skill=(name,ids=[],target)=>({action:'skill',skill:name,cardIds:ids.map(c=>c.id),target:target?.id});
 if(r.phase==='guanxing'){let cards=x.guanxingCards;let rest=[...cards],top=[];for(const j of [...(p.judge||[])].reverse()){if(!rest.length)break;let safe=c=>j.name==='樂不思蜀'?c.suit==='♥':j.name==='閃電'?!(c.suit==='♠'&&Number(c.rank)>=2&&Number(c.rank)<=9):true;let i=rest.findIndex(safe);top.push(rest.splice(i<0?0:i,1)[0])}let score=c=>value(c)+(c.name==='桃'&&p.hp<p.maxHp?5:0)+(c.name==='閃'&&!hand.some(h=>h.name==='閃')?3:0);rest.sort((a,b)=>score(b)-score(a));top.push(...rest.splice(0,2));return reply(null,{top:top.map(c=>c.id),bottom:rest.map(c=>c.id)})}if(r.phase==='counter'){const t=live.find(q=>q.id===x.target), c=card('無懈可擊');if(!t||!c)return reply(null);const beneficial=['無中生有','桃園結義','五穀豐登'].includes(x.card?.name);const want=beneficial?ally(t):enemy(t)&&relations.affinity(t)<0;const oppose=beneficial?relations.affinity(t)<0:ally(t);return reply((x.counterCount%2?want:oppose)?c:null);}
 if(r.phase==='judgeSkill'){const t=live.find(q=>q.id===x.target), j=x.judgeCard; if(!t||!j||difficulty==='easy')return reply(null);const label=x.judgeLabel;const good=c=>label==='閃電'?!(c.suit==='♠'&&c.rank>=2&&c.rank<=9):label==='剛烈'?c.suit!=='♥':label==='樂不思蜀'?c.suit==='♥':['八卦陣','鐵騎'].includes(label)?['♥','♦'].includes(c.suit):label==='洛神'?['♠','♣'].includes(c.suit):null;const desired=ally(t)?true:relations.affinity(t)<0?false:null;if(desired===null||good(j)===null||good(j)===desired)return reply(null);return reply(cheap().find(c=>good(c)===desired&&value(c)<=4));}
 if(r.phase==='play'){let c=card('桃');if(c&&p.hp<p.maxHp)return play(c);c=hand.find(c=>c.slot&&!p.equip[c.slot]);if(c)return play(c);c=card('無中生有');if(c)return play(c);
 const injured=live.find(q=>ally(q)&&q.hp<q.maxHp);
 if(difficulty==='hard'&&p.hero==='孫尚香'&&!p.skills['結姻']&&hand.length>=2){let q=live.find(q=>q!==p&&ally(q)&&male(q)&&q.hp<q.maxHp);if(q)return skill('結姻',cheap().slice(0,2),q);}
 if(difficulty==='hard'&&p.hero==='貂蟬'&&!p.skills['離間']&&hand.length){let q=foes.filter(male);let victim=q.find(t=>!(t.hero==='諸葛亮'&&!t.hand.length));let source=q.find(t=>t!==victim);if(victim&&source)return {...skill('離間',cheap().slice(0,1),source),victim:victim.id};}
 if(p.hero==='華佗'&&!p.skills['青囊']&&injured&&hand.length)return skill('青囊',cheap().slice(0,1),injured);
 if(p.hero==='孫權'&&!p.skills['制衡']&&cheap().some(c=>value(c)<=2))return skill('制衡',cheap().filter(c=>value(c)<=2));
 if(p.hero==='黃蓋'&&p.hp>2&&hand.length<3)return skill('苦肉');
 if(p.hero==='劉備'&&p.hp<p.maxHp&&(p.skills['仁德']||0)<2&&hand.length>=3){let q=live.find(q=>q!==p&&ally(q));if(q)return skill('仁德',cheap().slice(0,2),q);}
 c=card('桃園結義');if(c&&injured&&!foes.some(q=>q.hp<q.maxHp))return play(c);
 for(const n of ['過河拆橋','順手牽羊','樂不思蜀','決鬥']){c=card(n);if(!c)continue;let q=foes.find(q=>n==='樂不思蜀'?q.hero!=='陸遜'&&!q.judge.some(k=>k.name===n):n==='決鬥'?!(q.hero==='諸葛亮'&&!q.hand.length): (q.hand.length||q.judge.length||Object.keys(q.equip).length)&&(n!=='順手牽羊'||q.hero!=='陸遜'&&(p.hero==='黃月英'||distance(q)<=1)));if(q)return play(c,{target:q.id});}
 if(difficulty!=='easy'){
 c=card('借刀殺人');if(c){for(const q of live.filter(q=>q!==p&&q.equip.weapon)){const victim=foes.find(t=>t!==q&&!(t.hero==='諸葛亮'&&!t.hand.length)&&Math.max(1,Math.min(Math.abs(live.indexOf(q)-live.indexOf(t)),live.length-Math.abs(live.indexOf(q)-live.indexOf(t)))+(t.equip.plus?1:0)-(q.equip.minus?1:0)-(q.hero==='馬超'?1:0))<=q.equip.weapon.range);if(victim)return play(c,{target:q.id,victim:victim.id});}}
 for(const n of ['南蠻入侵','萬箭齊發']){c=card(n);if(c&&foes.length>live.filter(q=>q!==p&&ally(q)).length)return play(c);}
 c=card('五穀豐登');if(c&&hand.length<=3)return play(c);
 for(const [hero,n,test] of [['甘寧','過河拆橋',c=>['♠','♣'].includes(c.suit)],['大喬','樂不思蜀',c=>c.suit==='♦']]){if(p.hero!==hero)continue;c=cheap().find(c=>value(c)<=2&&test(c));let q=foes.find(q=>n==='樂不思蜀'?q.hero!=='陸遜'&&!q.judge.some(k=>k.name===n):q.hand.length||q.judge.length||Object.keys(q.equip).length);if(c&&q)return play(c,{as:n,target:q.id});}
 }
 let t=live.filter(q=>enemy(q)&&distance(q)<=(p.equip.weapon?.range||1)&&!(q.hero==='諸葛亮'&&!q.hand.length)).sort((a,b)=>difficulty==='easy'?0:(relations.affinity(a)-relations.affinity(b))*2+a.hp-b.hp)[0];c=slash();if(t&&c&&(!r.used||p.hero==='張飛'||p.equip.weapon?.name==='諸葛連弩'))return play(c,{target:t.id,...(c.name==='殺'?{}:{as:'殺'})});if(t&&!c&&p.equip.weapon?.name==='丈八蛇矛'&&hand.length>=2&&!r.used)return {action:'play',cardIds:cheap().slice(0,2).map(c=>c.id),target:t.id};return {action:'end'};}
 if(r.phase==='discard'){let c=cheap()[0];return {action:'discard',cardId:c.id};}
 if(r.phase==='dodge'||r.phase==='group'&&x.card?.name==='萬箭齊發'){if(!x.armorUsed&&p.equip.armor?.name==='八卦陣'&&(r.phase==='group'||live.find(q=>q.id===x.source)?.equip.weapon?.name!=='青釭劍'))return reply(null,{armor:true});let c=card('閃')||hand.find(c=>p.hero==='趙雲'&&c.name==='殺'||p.hero==='甄姬'&&['♠','♣'].includes(c.suit));return reply(c,c&&c.name!=='閃'?{as:'閃'}:{});}
 if(r.phase==='borrow'&&live.some(q=>q.id===x.target&&ally(q)))return reply(null);
 if(['duel','borrow','follow','group'].includes(r.phase))return slashReply();
 if(r.phase==='rescue'){let t=live.find(q=>q.id===x.target);if(!t||!ally(t))return reply(null);let c=card('桃');if(c)return reply(c);c=p.hero==='華佗'&&p.id!==r.turn&&hand.find(c=>['♥','♦'].includes(c.suit));return c?reply(c,{as:'桃'}):reply(null);}
 if(r.phase==='tuxi'){let targets=foes.filter(q=>q.hand.length).slice(0,2).map(q=>q.id);return targets.length>=1?reply(null,{cardId:-1,targets}):reply(null);}
 if(r.phase==='damageSkill'){let src=live.find(q=>q.id===x.source);if(x.skillName==='奸雄')return reply(null,{cardId:-1});if(x.skillName==='反饋'&&src){let slot=Object.keys(src.equip).find(k=>src.equip[k])||(src.hand.length?'hand':null);if(slot)return reply(null,{cardId:-1,slot});}return reply(null);}
 if(r.phase==='swordOffer')return reply(null,{cardId:enemy(live.find(q=>q.id===x.target))?-1:null});
 if(r.phase==='swordPay')return reply(hand.length>2?cheap()[0]:null);
 if(r.phase==='axe'&&hand.length>=2&&enemy(live.find(q=>q.id===x.target)))return reply(null,{cardIds:cheap().slice(0,2).map(c=>c.id)});
 if(r.phase==='gangliePay'&&hand.length>=2&&p.hp<=2)return reply(null,{cardId:-1,cardIds:cheap().slice(0,2).map(c=>c.id)});
 if(r.phase==='liuli'){let opt=core.liuliOptions(r,p).find(o=>o.targets.some(id=>foes.some(q=>q.id===id)));if(opt)return reply(null,{cardId:opt.cardId??null,slot:opt.slot,target:opt.targets.find(id=>foes.some(q=>q.id===id))});}

 if(r.phase==='harvest')return reply(difficulty==='hard'?[...r.harvest.cards].sort((a,b)=>value(b)-value(a))[0]:r.harvest.cards.find(c=>c.name==='桃')||r.harvest.cards[0]);
 if(r.phase==='yijiGive')return reply(x.yijiCards[0],{target:p.id});
 if(r.phase==='trickpick'){let t=r.players.find(q=>q.id===x.target);return reply(null,t.hand.length?{slot:'hand'}:t.judge.length?{slot:'judge',judgeId:t.judge[0].id}:{slot:Object.keys(t.equip).find(k=>t.equip[k])});}
 if(r.phase==='bow'){let t=live.find(q=>q.id===x.target);return reply(null,{slot:t&&enemy(t)?(['plus','minus'].find(k=>t.equip[k])||null):null});}
 if(r.phase==='naked')return reply(null,{cardId:foes.some(q=>distance(q)<=(p.equip.weapon?.range||1))&&slash()?-1:null});
 if(['lianying','tiandu','luoshen','ganglie','yiji','tieqi'].includes(r.phase))return {action:'respond',cardId:-1};
 return reply(null);
}
function sweep(){for(const r of rooms.values())try{if(r.players.filter(p=>!p.bot).every(p=>Date.now()-p.lastSeen>ROOM_TTL)){collect(r);rooms.delete(r.code);continue}if(!botStep(r))expire(r)}catch(e){console.error('Timeout settlement failed',r.code,e.message);clock(r,true)}}
function view(r,p){return {revision:r.revision||0,deadline:r.deadline,serverNow:Date.now(),code:r.code,name:r.name,capacity:r.capacity,botDifficulty:r.botDifficulty||'normal',started:r.started,phase:r.phase||'lobby',me:p.id,host:r.host,lord:r.lord,turn:r.turn,slashUsed:!!r.used,skipPlay:!!r.skipPlay,winner:r.winner,result:r.winner?r.players.map(q=>({id:q.id,won:r.winner==='主公與忠臣'?['主公','忠臣'].includes(q.role):q.role===r.winner})):undefined,logs:r.logs,combatFx:r.combatFx||[],pending:r.pending?{liuliOptions:r.phase==='liuli'&&r.pending.actor===p.id?core.liuliOptions(r,p):undefined,guanxingCards:r.pending.actor===p.id?r.pending.guanxingCards:undefined,actor:r.pending.actor,source:r.pending.source??r.counter?.source,lastCaster:r.counter?.lastCaster,skillName:r.pending.skillName,judgeCard:r.pending.judgeCard,yijiCards:r.pending.actor===p.id?r.pending.yijiCards:undefined,target:r.pending.target,counterCount:r.pending.counterCount,armorUsed:r.pending.armorUsed,cardName:r.pending.card?.name}:null,pool:r.harvest?.cards||[],role:p.role,offers:(p.offers||[]).map(h=>({name:h,hp:heroes[h][0]+(p.role==='主公'&&r.capacity>=5?1:0),faction:heroes[h][1],skill:heroes[h][2]})),skills:p.skills||{},hand:p.hand||[],deckCount:r.deck?.length,discardCount:r.discard?.length,players:r.players.map(q=>({id:q.id,name:q.name,bot:!!q.bot,autoControlled:!!(r.started&&!r.winner&&!q.bot&&!online(q)),avatar:q.avatar,online:online(q),ready:q.ready,role:q.id===p.id||q.id===r.lord||q.alive===false||r.winner?q.role:undefined,hero:q.hero,hp:q.hp,maxHp:q.maxHp,alive:q.alive,faction:q.hero?heroes[q.hero][1]:undefined,judge:q.judge||[],equip:q.equip||{},handCount:q.hand?.length||0}))}}
function act(a){if(a.action==='list')return {rooms:[...rooms.values()].filter(r=>r.players.length).map(r=>({code:r.code,game:'sgs',name:r.name||'三國殺',private:!!r.private,host:r.players.find(p=>p.id===r.host)?.name||'',count:r.players.length,capacity:r.capacity,phase:r.started?'play':'lobby'}))};let r,p;if(a.action==='create'){let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));let capacity=Number(a.capacity);if(!Number.isInteger(capacity)||capacity<4||capacity>8)fail('人數須為4至8');if(!String(a.name||'').trim())fail('請輸入暱稱');if(a.private&&!String(a.password||'').trim())fail('請設定密碼');r={code,capacity,players:[],started:false,name:String(a.roomName||'三國殺').slice(0,40),private:!!a.private,passwordHash:a.private?crypto.createHash('sha256').update(String(a.password)).digest('hex'):null};rooms.set(code,r)}else{r=rooms.get(String(a.code||'').toUpperCase());if(!r)fail('房間不存在')}
if(['create','join'].includes(a.action)){if(a.action==='join'&&r.private&&crypto.createHash('sha256').update(String(a.password||'')).digest('hex')!==r.passwordHash)fail('房間密碼錯誤');if(r.started||r.players.length>=r.capacity)fail('房間已滿或已開始');let name=String(a.name||'').trim().slice(0,24);if(!name)fail('請輸入暱稱');p={id:token().slice(0,12),secret:token(),name,avatar:typeof a.avatar==='string'&&/^a(?:[0-9]|[1-9][0-9])f[0-7]$/.test(a.avatar)?a.avatar:undefined,visitor:typeof a.visitor==='string'&&/^[a-fA-F0-9-]{36}$/.test(a.visitor)?a.visitor.toLowerCase():undefined,ready:false,lastSeen:Date.now()};r.players.push(p);r.revision=(r.revision||0)+1;if(!r.host)r.host=p.id;return {...view(r,p),secret:p.secret}}
p=r.players.find(p=>!p.bot&&p.secret===a.secret);if(!p)fail('無效房間憑證');p.lastSeen=Date.now();migrate(r);if(expire(r)&&a.action!=='state')fail('操作已超時，請重新確認');if(a.action!=='state'&&typeof a.requestId==='string'&&p.requests?.includes(a.requestId))return view(r,p);if(a.action!=='state'&&a.revision!==undefined&&a.revision!==(r.revision||0))fail('操作已過期，請重新確認');switch(a.action){case 'state':break;case 'botDifficulty':if(r.started||p.id!==r.host||!['easy','normal','hard'].includes(a.difficulty))fail('無法調整電腦難度');r.botDifficulty=a.difficulty;break;case 'addBot':case 'fillBots':case 'removeBot':{if(r.started||p.id!==r.host)fail('僅房主可於等待房間調整電腦');if(a.action==='removeBot'){let q=r.players.find(q=>q.bot&&q.id===a.target);if(!q)fail('找不到電腦');r.players=r.players.filter(x=>x!==q)}else{if(r.players.length>=r.capacity)fail('房間已滿');do{let n=1;while(r.players.some(q=>q.name==='電腦 '+n))n++;r.players.push({id:token().slice(0,12),bot:true,name:'電腦 '+n,ready:true,lastSeen:Date.now()})}while(a.action==='fillBots'&&r.players.length<r.capacity)}break;}case 'reset':if(p.id!==r.host||r.phase!=='finished')fail('僅房主可於結算後返回房間');reset(r);break;case 'skill':case 'play':case 'respond':case 'discard':case 'end':core.action(r,p,a);break;case 'capacity':{let n=Number(a.capacity);if(r.started||p.id!==r.host||!Number.isInteger(n)||n<4||n>8||n<r.players.length)fail('無法調整房間人數');r.capacity=n;break}case 'ready':if(r.started)fail('已開始');p.ready=!p.ready;break;case 'start':if(p.id!==r.host||r.started||r.players.length!==r.capacity||!r.players.every(x=>x.ready))fail('須滿員且全員準備，由房主開始');r.started=true;setup(r);break;case 'select':select(r,p,a.hero);break;case 'leave':if(r.started&&r.phase!=='finished'){p.bot=true;p.secret=undefined;p.visitor=undefined;p.ready=true;}else if(r.started){collect(r);p.bot=true;p.secret=undefined;p.visitor=undefined;}else r.players=r.players.filter(x=>x!==p);if(!r.players.some(q=>!q.bot)){collect(r);rooms.delete(r.code);}else{if(r.host===p.id)r.host=r.players.find(q=>!q.bot).id;r.revision=(r.revision||0)+1;}return {};default:fail('未知操作')}if(a.action!=='state'){if(typeof a.requestId==='string'){(p.requests??=[]).push(a.requestId);if(p.requests.length>256)p.requests.shift()}r.revision=(r.revision||0)+1;clock(r,true);}return view(r,p)}
const server=http.createServer(async(req,res)=>{res.setHeader('Cache-Control','no-store');if(req.method==='POST'&&['/api','/sgs/api'].includes(req.url)){try{let b='';for await(const c of req){b+=c;if(b.length>8192)fail('請求過大')}let v=act(JSON.parse(b));res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v))}catch(e){res.statusCode=400;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:e.message}))}return}const routes={'/':'index.html','/practice.html':'practice.html','/art.js':'art.js','/lobby':'lobby.html','/sgs/':'index.html','/sgs/practice.html':'practice.html','/sgs/art.js':'art.js'};let f=Object.hasOwn(routes,req.url)?routes[req.url]:null;if(!f){res.statusCode=404;return res.end()}res.setHeader('Content-Type',f==='art.js'?'text/javascript; charset=utf-8':'text/html; charset=utf-8');fs.createReadStream(path.join(__dirname,f)).pipe(res)});if(require.main===module){setInterval(sweep,1000).unref();server.listen(process.env.PORT||3000,'0.0.0.0');}// Internal test diagnostic, never exposed through HTTP.
function audit(code){const r=rooms.get(code);if(!r?.deck)fail('No active deck');const cards=[...r.deck,...r.discard,...r.players.flatMap(p=>[...p.hand,...Object.values(p.equip),...p.judge]),...(r.attackCards||[]),...(r.activeTrick?[r.activeTrick]:[]),...(r.harvest?.cards||[]),...(['judgeSkill','tiandu'].includes(r.phase)&&r.pending?.judgeCard?[r.pending.judgeCard]:[]),...(r.pending?.yijiCards||[])];if(r.resolvingJudge)cards.push(r.resolvingJudge);const ids=cards.map(c=>c.id);const total=makeDeck().length;if(ids.length!==total||new Set(ids).size!==total||ids.some(id=>!Number.isInteger(id)||id<0||id>=total))fail(`Card conservation: ${ids.length}/${total}, unique ${new Set(ids).size}, phase ${r.phase}`);return total}
module.exports={act,expire,sweep,audit,settlements,acknowledge,botRelations,botAction};
