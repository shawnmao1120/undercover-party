/* Presentation layer for the existing network battle. No new game commands. */
(()=>{
 const $=id=>document.getElementById(id);
 const media=matchMedia('(max-width:820px), (max-width:900px) and (orientation:portrait), (max-width:1100px) and (max-height:540px)');
 let state=null,tab='battle',room='',inspect=false,menu=false,targetKey='',active=false,deadlineAt=0;
 let eventPrev=null,eventLast=null,eventBadges=new Map();
 let listMode=false,detailId=null,ringObserver=null,layoutFrame=0,layoutFull=false;
 let motionBatch=[],motionQueue=[];
 const activeMotion=new Map();
 const CENTER_KEY="@tableCenter";
 const motionKey=e=>e.heroSkill?'heroSkill164':e.anchor==='center'?CENTER_KEY:e.id;
 const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
 const btn=(id,label,fn)=>{const b=document.createElement('button');b.type='button';b.id=id;b.textContent=label;b.onclick=fn;return b};
 function toggleMenu(on){menu=!!on;document.body.classList.toggle('sgs135Menu',menu);$('sgs135More')?.setAttribute('aria-expanded',String(menu))}
 function setInspect(on){inspect=!!on;const b=$('sgs135Inspect');if(b){b.textContent=inspect?'取消查看':'查看牌面';b.setAttribute('aria-pressed',String(inspect))}}
 function select(t){
  const wasBattle=tab==='battle';tab=t;document.body.dataset.sgs135Tab=t;if(t!=='battle'){clearMotion();if(wasBattle)sgs166Stop()}
  for(const name of ['battle','log','chat'])$('sgs135_'+name)?.setAttribute('aria-pressed',String(t===name));
  if(t!=='battle'){closeDetail();setInspect(false);pw17ShowTab(t)}
  toggleMenu(false);
 }
 function init(){
  if($('sgs135Tabs')||!$('pw17Bar'))return;
  const nav=document.createElement('nav');nav.id='sgs135Tabs';nav.setAttribute('aria-label','手機對局分頁');
  for(const [t,label] of [['battle','戰場'],['log','紀錄'],['chat','聊天']])nav.append(btn('sgs135_'+t,label,()=>select(t)));
  document.querySelector('main').append(nav);
  $('effects')?.addEventListener('click',()=>queueMicrotask(paintMotionPreference));
  $('toolbar').append(btn('sgs1381Layout','切換玩家列表',()=>{listMode=!listMode;clearMotion();paintRing();toggleMenu(false)}));
  $('players').addEventListener('scroll',()=>{if(active)scheduleLayout(false)},{passive:true});
  $('players').addEventListener('click',e=>{const seat=e.target.closest('li[id^=seat-]');if(!active||listMode||!seat||seatChoice)return;e.preventDefault();e.stopImmediatePropagation();openDetail(seat.id.slice(5))},true);
  $('players').addEventListener('keydown',e=>{const seat=e.target.closest('li[id^=seat-]');if(!active||listMode||!seat||seatChoice||!['Enter',' '].includes(e.key))return;e.preventDefault();e.stopImmediatePropagation();openDetail(seat.id.slice(5))},true);
  if(window.ResizeObserver){ringObserver=new ResizeObserver(()=>scheduleLayout(false));ringObserver.observe($('players'))}
  document.addEventListener('contextmenu',e=>{if(active&&e.target.closest('#offers,#heroConfirm')){e.preventDefault();e.stopImmediatePropagation()}},true);
  const status=$('status'),wrap=document.createElement('div');wrap.id='sgs137Status';
  const event=document.createElement('div');event.id='sgs137Event';event.setAttribute('role','status');event.setAttribute('aria-live','polite');event.setAttribute('aria-atomic','true');
  const label=document.createElement('b');label.id='sgs137Kind';const message=document.createElement('span');message.id='sgs137Text';event.append(label,message);
  status.before(wrap);wrap.append(status,event);

  const more=btn('sgs135More','更多',()=>toggleMenu(!menu));more.setAttribute('aria-expanded','false');more.setAttribute('aria-controls','toolbar');$('pw17Bar').append(more);
  const row=document.createElement('div');row.id='sgs135HandHead';const me=document.createElement('span');me.id='sgs135Me';row.append(me,btn('sgs135Inspect','查看牌面',()=>setInspect(!inspect)));$('handPanel').prepend(row);
  $('hand').addEventListener('click',e=>{
   if(!active||!inspect)return;const card=e.target.closest('figure[data-card-id]');if(!card)return;
   e.preventDefault();e.stopImmediatePropagation();const img=card.querySelector('img');
   if(img)zoomArt(img.src,card.dataset.cardName||img.alt);
  },true);
  $('toolbar').addEventListener('click',e=>{if(e.target.closest('button:not(:disabled)'))toggleMenu(false)});
  document.addEventListener('pointerdown',e=>{if(active&&menu&&!e.target.closest('#toolbar,#sgs135More'))toggleMenu(false)});
  document.addEventListener('keydown',e=>{if(active&&menu&&e.key==='Escape')toggleMenu(false)});
 }
 function viewport(){
  const vv=window.visualViewport,h=Math.max(1,vv&&Math.abs(vv.scale-1)<.01?Math.min(innerHeight,vv.height):innerHeight);
  const height=Math.floor(h)+'px';if(document.body.style.getPropertyValue('--sgs135-height')!==height)document.body.style.setProperty('--sgs135-height',height);
  const bar=$('pw17Bar')?.getBoundingClientRect();if(active&&bar)document.body.style.setProperty('--sgs135-notice-top',Math.max(12,Math.min(bar.bottom+5,h*.30))+'px');
 }
 function targets(){
  if(!active)return;
  if(seatChoice)closeDetail();
  paintRingChoice();
  const key=seatChoice?JSON.stringify(seatChoice.ids):'';
  if(key&&key!==targetKey){
   select('battle');
   requestAnimationFrame(()=>{
    if(!active||!seatChoice)return;
    const target=$('players').querySelector('li.pickable');
    if(target&&!$('players').classList.contains('sgs1381Ring'))target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'});
   })
  }
  targetKey=key;
 }
 // Compact view of the existing authoritative seat order. Keep the actual DOM
 // seats and original target callbacks, using the same effective distance helper.
 const slots={
  4:[[1,2],[0,1],[1,0],[2,1]],
  5:[[1,2],[0,1],[0,0],[2,0],[2,1]],
  6:[[1,2],[0,2],[0,0],[1,0],[2,0],[2,2]],
  7:[[1,2],[0,2],[0,1],[0,0],[2,0],[2,1],[2,2]],
  8:[[1,2],[0,2],[0,1],[0,0],[1,0],[2,0],[2,1],[2,2]]
 };
 function paintRingChoice(){
  const board=$('players');if(!active||!board?.classList.contains('sgs1381Ring'))return;
  for(const seat of board.querySelectorAll('li[id^=seat-]')){
   if(!seatChoice)seat.tabIndex=0;
   if(seatChoice?.ids.includes(seat.id.slice(5)))seat.setAttribute('aria-pressed',String(seat.classList.contains('picked')));else seat.removeAttribute('aria-pressed');
  }
 }
 function sizeRing(){
  const board=$('players');if(!active||!board?.classList.contains('sgs1381Ring')||!board.clientHeight)return;
  const short=board.clientHeight<158;
  board.classList.toggle('sgs1381Short',short);board.classList.toggle('sgs1381Tiny',short&&board.clientHeight<136);
  const n=state?.players?.length||0;
  if(short){
   // A two-row perimeter fits the short landscape board, keeping seats in order.
   const lower=Math.ceil(n/2),left=Math.floor((lower-1)/2),upper=n-lower;
   for(let k=0;k<n;k++){
    const seat=board.querySelector('li[data-ring-index="'+k+'"]');if(!seat)continue;
    let col,row,count;
    if(k<=left){col=left-k;row=1;count=lower}
    else if(k<=left+upper){col=k-left-1;row=0;count=upper}
    else{col=lower-(k-left-upper);row=1;count=lower}
    seat.style.setProperty('--ring-x',((col+.5)/count*100)+'%');
    seat.style.setProperty('--ring-y',row?'100%':'0%');seat.dataset.ringBottom=String(!!row);
    seat.style.setProperty('--ring-short-w',(100/Math.max(lower,upper))+'%');
   }
  }
 }
 function miniElement(tag,cls,text){const e=document.createElement(tag);e.className=cls;e.textContent=text;return e}
 function paintRing(){
  const board=$('players');if(!active||!state||!board)return;
  const v=state,n=v.players.length,i=v.players.findIndex(p=>p.id===v.me);
  const enabled=!listMode&&!!slots[n]&&i>=0;
  board.classList.toggle('sgs1381Ring',enabled);
  const layout=$('sgs1381Layout');if(layout)layout.textContent=enabled?'切換玩家列表':'切換圓桌';
  if(!enabled){for(const seat of board.querySelectorAll('[data-ring-index]')){seat.removeAttribute('aria-label');seat.removeAttribute('aria-pressed');seat.removeAttribute('role');seat.tabIndex=seatChoice&&(seatChoice.ids.includes(seat.id.slice(5))||seatChoice.reasons?.[seat.id.slice(5)])?0:-1}return}
  const me=v.players[i],live=v.players.filter(p=>p.alive),mi=live.indexOf(me);
  const neighbors=new Set(mi>=0&&live.length>1?[live[(mi+1)%live.length].id,live[(mi+live.length-1)%live.length].id]:[]);
  for(const [index,p] of v.players.entries()){
   const seat=$('seat-'+p.id);if(!seat)continue;
   const k=(index-i+n)%n,[x,y]=slots[n][k];seat.dataset.ringIndex=k;
   seat.style.setProperty('--ring-col',x);seat.style.setProperty('--ring-row',y);
   const self=p.id===v.me,dead=p.alive===false,neighbor=neighbors.has(p.id);
   const distance=dead?'陣亡':self?'你':me.alive?'距離 '+seatDistance(v,me,p):'—';
   const label=(p.hero||'選將中')+' · '+p.name+'，'+distance+(neighbor?'，鄰座':'')+'，體力 '+(p.hp??'—')+'/'+(p.maxHp??'—')+'，手牌 '+(p.handCount??0);
   const mark=dead?(self?'你·陣亡':'陣亡'):self?'你':neighbor?(p.role==='主公'?'♛鄰座':'鄰座'):p.role==='主公'?'主公':'';
   const signature=JSON.stringify([p.hero,p.name,p.hp,p.maxHp,p.handCount,p.alive,mark,distance,p.role,p.equip,p.judge,p.online,p.autoPlay,p.autoControlled]);
   let mini=seat.querySelector('.sgs1381Mini');
   if(!mini||mini.dataset.sig!==signature){
    if(!mini){mini=document.createElement('div');mini.className='sgs1381Mini';seat.append(mini)}
    mini.dataset.sig=signature;
    const top=miniElement('div','sgs1381Top','');
    top.append(miniElement('b','sgs1381Hero',p.hero||'選將中'),miniElement('span','sgs1381Mark',mark));
    const hp=miniElement('div','sgs1381Hp','');
    const heart=miniElement('span','sgs1381Heart',p.alive===false||p.hp<=0?'♡':'♥');
    heart.setAttribute('aria-hidden','true');heart.dataset.critical=String(p.alive!==false&&p.hp<=1);
    hp.append(heart,miniElement('span','sgs1381HpValue',(p.hp??'—')+'/'+(p.maxHp??'—')),miniElement('span','sgs1381HandValue','· '+(p.handCount??0)+'張'));
    const d=miniElement('div','sgs1381Dist',distance);
    mini.replaceChildren(top,miniElement('div','sgs1381Name',p.name),hp,d);
   }
   seat.dataset.ringNeighbor=String(neighbor);seat.dataset.ringDead=String(dead);
   seat.setAttribute('aria-label',label+(seatChoice?.reasons?.[p.id]?'，'+seatChoice.reasons[p.id].message:''));seat.setAttribute('role','button');
  }
  sizeRing();paintRingChoice();if(detailId)updateDetail();
 }
 function closeDetail(){const d=$('sgs1381Detail');detailId=null;if(d?.open)d.close()}
 function openDetail(id){
  if(seatChoice||!state?.players.some(p=>p.id===id))return;
  closeDetail();detailId=id;
  let d=$('sgs1381Detail');if(!d){d=document.createElement('dialog');d.id='sgs1381Detail';d.className='artPreview';d.setAttribute('aria-labelledby','sgs1381Title');const h=document.createElement('h2');h.id='sgs1381Title';const content=document.createElement('div');content.id='sgs1381Content';d.append(h,content,btn('sgs1381Close','關閉',closeDetail));d.addEventListener('close',()=>{if(!d.open)detailId=null});document.body.append(d)}
  updateDetail();d.showModal();
 }
 function updateDetail(){
  const v=state,p=v?.players.find(p=>p.id===detailId),me=v?.players.find(p=>p.id===v.me),body=$('sgs1381Content');if(!p||!body){closeDetail();return}
  const title=(p.hero||'選將中')+' · '+p.name;
  $('sgs1381Title').textContent=title;
  const rows=[['身分',p.role||'身分隱藏'],['體力',(p.hp??'—')+'/'+(p.maxHp??'—')],['手牌',(p.handCount??0)+' 張'],['攻擊範圍',p.equip?.weapon?.range||1],['與你的距離',p.id===v.me?'自己':p.alive===false?'已陣亡':me?.alive?seatDistance(v,me,p):'—'],...Object.entries({weapon:'武器',armor:'防具',plus:'+1馬',minus:'-1馬'}).map(([slot,label])=>[label,p.equip?.[slot]?.name||'空']),['判定',(p.judge||[]).map(c=>c.name).join('、')||'空']];
  const sig=JSON.stringify([title,rows]);if(body.dataset.sig===sig)return;body.dataset.sig=sig;
  const data=document.createElement('dl');for(const [k,value] of rows){data.append(miniElement('dt','',k),miniElement('dd','',String(value)))}
  body.replaceChildren(data);
  const img=$('seat-'+p.id)?.querySelector('.heroPortrait');
  if(img&&!img.hidden&&img.getAttribute('src')){const view=btn('sgs1381Art','查看武將牌',()=>zoomArt(img.src,img.alt));body.append(view)}
 }
 // Timing is presentation-only: never extend the server's deadline or auto-submit.
 function paintClock(){
  if(!active)return;
  for(const d of document.querySelectorAll('#choiceDialog[open],#guanxingDialog[open],dialog.skillPicker[open]')){
   let clock=d.querySelector(':scope > .sgs136Clock');
   if(!clock){clock=document.createElement('div');clock.className='sgs136Clock';d.querySelector('h2')?.after(clock)}
   const sec=deadlineAt?Math.max(0,Math.ceil((deadlineAt-performance.now())/1000)):null;
   const label=sec===null?'等待伺服器同步':'剩餘操作時間 '+sec+' 秒';
   if(clock.textContent!==label)clock.textContent=label;
   clock.classList.toggle('urgent',sec!==null&&sec<=5);
  }
 }
 // Lightweight mobile effects use only already-public action and seat data.
 // They never modify seat elements, target handling, card state, timers or requests.
 function motionAllowed(){
  return sgsRc1MayPresent()&&active&&tab==='battle'&&state?.started&&document.body.dataset.sgs135Select!=='true'&&
   !document.hidden&&!sgs177Focus()&&typeof effectsEnabled!=='undefined'&&effectsEnabled&&!motionPreference.matches;
 }
 function clearMotion(){
  motionQueue=[];
  for(const entry of [...activeMotion.values()])finishMotion(entry,false);
 }
 function finishMotion(entry,drain=true){
  const key=motionKey(entry.event);if(activeMotion.get(key)!==entry)return;
  activeMotion.delete(key);entry.observer?.disconnect();entry.canvas?.cancelCinema35?.();entry.stage.remove();
  if(key===CENTER_KEY)entry.center?.classList.remove('sgsRc12CenterPlaying');
  if(drain)queueMicrotask(drainMotion);
 }
 function refreshMotion(){
  for(const entry of [...activeMotion.values()])if(!positionMotion(entry))finishMotion(entry);
 }
 function paintMotionPreference(){
  const b=$('effects');if(!b)return;document.body.dataset.sgs1391Effects=effectsEnabled&&!motionPreference.matches?'on':'off';
  if(active){
   const label=effectsEnabled?'特效：電影版':'特效：關閉';
   if(b.textContent!==label)b.textContent=label;
   b.dataset.sgs1382Mobile='true';
  }else if(b.dataset.sgs1382Mobile){
   delete b.dataset.sgs1382Mobile;b.textContent=effectsEnabled?'特效：電影版':'特效：關閉';
  }
  if(!motionAllowed())clearMotion();
 }
 // Resolve public log participants without guessing when the names are ambiguous.
 function publicLogMotion(line,players){
  if(typeof line!=='string')return null;
  const matches=[...players.values()].filter(p=>line.startsWith(p.name+' ')).sort((a,b)=>b.name.length-a.name.length);
  if(!matches.length)return null;
  const actor=matches[0],rest=line.slice(actor.name.length+1),ambiguous=matches[1]?.name===actor.name,actorId=ambiguous?null:actor.id;
  const judge=rest.match(/^(洛神|八卦陣|閃電|樂不思蜀) 判定 /);
  const skill=rest.match(/^發動\s*([^\s，。！：·]+)/)||rest.match(/^(閉月|天妒|鬼才|鐵騎|仁王盾)(?:\s|抵消|$)/);
  // Use the central queue, with exact source/target IDs for supported casts.
  // Ambiguous names and other trick families retain central visuals.
  // Judgment and actual damage remain independent, seat-specific events.
  const direction=sgs161Direction(line,[...players.values()]);
  const trick=direction?.name||(!judge&&!skill&&typeof trickEvent25==='function'?trickEvent25(rest):null);
  if(trick)return {kind:'card',anchor:'center',id:actorId,source:actorId,label:trick,text:line,weight:4,direction};
  if(ambiguous)return null;
  if(judge)return {kind:judge[1]==='洛神'||judge[1]==='八卦陣'?'skill':'card',id:actorId,source:actorId,label:judge[1],text:line,weight:4};
  if(skill)return {kind:'skill',id:actorId,source:actorId,label:skill[1].slice(0,12),text:line,weight:4};
  if(rest==='摸牌')return {kind:'draw',id:actorId,source:actorId,label:'摸牌',text:line,weight:1};
  if(/^棄牌|^棄置/.test(rest))return {kind:'discard',id:actorId,source:actorId,label:'棄牌',text:line,weight:1};
  if(rest==='使用桃救援')return null; // confirmed life event provides the animation
  const info=typeof visualEvent==='function'?visualEvent(line):{};
  const targeted=rest.match(/^對 (.+) 使用殺$/)||rest.match(/^使用\s+[^ ]+ 對 (.+)$/)||rest.match(/^放置\s+[^ ]+ 至 (.+)$/);
  const card=info.card||rest.match(/^放置 (樂不思蜀|閃電) 至 /)?.[1]||(targeted&&/^對 .* 使用殺$/.test(rest)?'殺':null);
  let id=actorId;
  if(targeted){
   const targets=[...players.values()].filter(p=>p.name===targeted[1]);
   if(targets.length!==1)return null;
   id=targets[0].id;
  }
  if(card&&battleKind(line)!=='dodge')return {kind:'card',id,source:actorId,label:card,text:line,weight:2};
  return null;
 }
 // Each effect follows an authoritative seat ID. The overlay is a sibling of
 // that seat (not a child of the greyed-out hero or a re-rendered portrait).
 // Re-read the current DOM rectangle every animation frame: hand/prompt size,
 // iOS viewport and replaced player images cannot leave a stale screen point.
 function positionMotion(entry){
  if(!motionAllowed()||!entry.stage.isConnected||(state?.winner&&entry.event.kind!=='death'))return false;
  const board=$('players');
  if(entry.event.anchor==='center'){
   // The table center is the anchor, not an arbitrary empty area. As an
   // absolute child it follows all reflows and stays behind the pile/text.
   const center=$('tableCenter');if(!board||!center||entry.stage.parentElement!==center)return false;
   const r=center.getBoundingClientRect(),b=board.getBoundingClientRect();
   return r.width>=26&&r.height>=18&&r.left>=Math.max(0,b.left)-2&&r.top>=Math.max(0,b.top)-2&&r.right<=Math.min(innerWidth,b.right)+2&&r.bottom<=Math.min(innerHeight,b.bottom)+2;
  }
  const seat=$('seat-'+entry.event.id);if(!seat||!board)return false;
  const r=seat.getBoundingClientRect(),b=board.getBoundingClientRect();
  const left=Math.max(b.left,0),top=Math.max(b.top,0),right=Math.min(b.right,innerWidth),bottom=Math.min(b.bottom,innerHeight);
  if(r.width<18||r.height<18||r.left<left-2||r.top<top-2||r.right>right+2||r.bottom>bottom+2)return false;
  const img=seat.querySelector('.heroPortrait'),q=img?.getBoundingClientRect();
  const portrait=!!(q&&q.width>=12&&q.height>=16&&!img.hidden&&getComputedStyle(img).visibility!=='hidden'&&q.left>=r.left-1&&q.top>=r.top-1&&q.right<=r.right+1&&q.bottom<=r.bottom+1);
  // When the small-screen layout deliberately hides portraits, use a faint
  // canvas within the correct seat, plus its border; never cover another seat.
  const anchor=portrait?q:r;
  entry.stage.dataset.anchor=portrait?'portrait':'seat';
  const rectKey=[r.left,r.top,r.width,r.height,anchor.left-r.left,anchor.top-r.top,anchor.width,anchor.height].join(',');
  if(entry.rectKey!==rectKey){
   entry.rectKey=rectKey;
   Object.assign(entry.stage.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
   Object.assign(entry.host.style,{left:(anchor.left-r.left)+'px',top:(anchor.top-r.top)+'px',width:anchor.width+'px',height:anchor.height+'px'});
  }
  return true;
 }
 function soundMotion169(e,created=false){
  if(e.chainFx){if(!created)sgs175Cue(e.chainFx,true);return}
  if(e.combat){if(!created)sgs166CombatAudio(e.combat);return}
  if(e.variant==='lightning'&&e.kind==='attack'){if(!created)sgs171PlayCue('thunder-hit',true);return}
  if(e.life){if(!created)sgs178LifeFallback(e.life);return}
  if(e.heroSkill||e.direction||e.anchor==='center'){
   const name=e.heroSkill?.name||e.direction?.name||e.label;
   if(Object.hasOwn(sgs171Tricks,name))sgs171CardSound(name,!created);
   else fx32Sound(name);
  }else if(e.kind==='draw'||e.kind==='equip'||e.kind==='card')playSound(e.kind==='draw'?'draw':'card');
 }
 function startMotion(e){
  const centered=e.anchor==='center',center=centered?$('tableCenter'):null;
  if(centered&&!center)return false;
  const stage=document.createElement('div'),host=document.createElement('div');
  stage.className='sgsRc11FxStage'+(centered?' sgsRc12CenterFx':'');
  stage.dataset.targetId=centered?'tableCenter':e.id;stage.dataset.eventKind=e.kind;stage.setAttribute('aria-hidden','true');host.className='sgsRc11FxHost';stage.append(host);
  if(centered){stage.dataset.anchor='center';center.append(stage)}
  else document.body.append(stage);
  const entry={event:e,stage,host,center,canvas:null,observer:null,rectKey:''};
  activeMotion.set(motionKey(e),entry);
  if(!positionMotion(entry)){finishMotion(entry,false);return false}
  const fxName=e.fxName||({attack:e.variant==='lightning'?'閃電':e.variant==='break'?'破盾':'殺',dodge:'閃',heal:'桃',death:'英雄落幕'})[e.kind]||e.label||'戰鬥';
  const amount=e.kind==='attack'&&/^−\d+$/.test(e.label||'')?Number(e.label.slice(1)):null;
  let canvas=e.chainFx?sgs175Play(e.chainFx,()=>positionMotion(entry),true):e.heroSkill?sgs164Play(e.heroSkill,()=>positionMotion(entry),true):centered&&e.direction?sgs161PlayDirection(e.direction,()=>positionMotion(entry),true,true):null;
  if((e.heroSkill||e.chainFx)&&!canvas){finishMotion(entry,false);return false}
  if(!canvas&&!centered&&e.life){canvas=sgs167PlayLife(e.life,()=>positionMotion(entry),true,true);if(!canvas){finishMotion(entry,false);return false}}
  if(!canvas&&!centered&&e.variant==='lightning'&&e.kind==='attack'){canvas=sgs162aThunder(e.id,amount,()=>positionMotion(entry),true,true);if(!canvas){finishMotion(entry,false);return false}}
  if(!canvas&&!centered&&e.combat&&fxQuality===2){
   canvas=sgs163PlayWeapon(e.combat,()=>positionMotion(entry),true,true);
   if(!canvas){finishMotion(entry,false);return false}
  }
  if(!canvas){
   if(centered&&!sgs16TrickProfiles[fxName])center.classList.add('sgsRc12CenterPlaying');
   canvas=centered&&sgs16TrickProfiles[fxName]
    ?sgs16PlayTrick(fxName,host,()=>positionMotion(entry),true)
    :cinema34(fxName,null,amount,{host,anchored:true,centered,label:e.label||fxName,valid:()=>positionMotion(entry)});
  }
  if(!canvas){finishMotion(entry,false);return false}
  entry.canvas=canvas;sgs177Stamp(canvas,e);if(canvas.dataset.groupSync!=='174'&&!canvas.dataset.pw12ManagedAudio)soundMotion169(e,true);canvas.dataset.eventKind=e.kind;if(!canvas.classList.contains('sgs161DirectionCanvas')&&!e.chainFx)canvas.dataset.targetId=centered?'tableCenter':e.id;
  entry.observer=new MutationObserver(()=>{if(!canvas.isConnected)finishMotion(entry)});
  entry.observer.observe(canvas.parentElement,{childList:true});return true;
 }
 const motionRank=e=>e.kind==='death'?100:e.weight+(e.anchor==='center'?.5:e.kind==='skill'?.25:0);
 // A1.6.5: only one visible movie canvas, FIFO within each public update.
 // Minor visuals are expendable under load; actual combat and named effects are not coalesced.
 const importantMotion=e=>!!(e.life||e.heroSkill||e.anchor==='center'||e.combat||e.kind==='death'||e.variant==='lightning'||e.kind==='skill'||e.kind==='attack');
 function trimMotionQueue(){
  motionQueue=sgs169Cull(motionQueue.filter(e=>!state?.winner||e.kind==='death'));
 }
 function enqueueMotion(e){
  if(!importantMotion(e)){
   // Only the newest low-impact action for a seat is necessary.
   motionQueue=motionQueue.filter(q=>importantMotion(q)||motionKey(q)!==motionKey(e));
  }
  motionQueue.push({...e,at:performance.now(),priority:e.variant==='lightning'||sgs170aMelee(e.combat)?3:sgs169Priority(e)});
 }
 function drainMotion(){
  if(!motionAllowed()){clearMotion();return}
  trimMotionQueue();
  while(activeMotion.size<1&&motionQueue.length){const e=motionQueue.shift(),rate=sgs169Tempo(motionQueue,e);if(!sgs169WithPace(rate,()=>startMotion(e)))soundMotion169(e,false)}
 }
 function playMobileMotion(events){
  if(!events.length||!motionAllowed())return;
  const logs=[],combat=[],inferred=[],minor=new Map();
  for(const e of events){
   if(state.winner)continue;
   if(e.anchor!=='center'&&(!e.id||!state.players.some(p=>p.id===e.id)))continue;
   if(e.confirmedCombat){combat.push(e);continue}
   if(e.logRecord&&importantMotion(e)){logs.push(e);continue}
   if(importantMotion(e)){inferred.push(e);continue}
   if(!minor.has(e.id)||motionRank(e)>motionRank(minor.get(e.id)))minor.set(e.id,e);
  }
  // Only real chronological IDs are compared; HP diffs are snapshot-level.
  for(const e of sgs177OrderBatch(logs.reverse(),combat,[...inferred,...minor.values()]))enqueueMotion(e);
  trimMotionQueue();drainMotion();paintEvents();
 }
 // Public state only. Do not derive events from private hands or hidden roles.
 function syncEvents(v,on){
  motionBatch=[];
  if(!v?.started){eventPrev=null;eventLast=null;eventBadges.clear();clearMotion();return}
  const key=JSON.stringify([v.code,v.matchId||'']);
  const snap={key,logs:[...(v.logs||[])],seq:v.combatFx?.at(-1)?.seq||0,groupCastSeq:sgs162Seq(v),skillSeq164:sgs164Seq(v),chainSeq175:sgs175ChainSeq(v),logSeq175:sgs175LogSeq(v),players:new Map(v.players.map(p=>[p.id,{id:p.id,name:p.name,hero:p.hero,hp:p.hp,alive:p.alive,equip:Object.fromEntries(Object.entries(p.equip||{}).filter(([,c])=>c?.name).map(([slot,c])=>[slot,{name:c.name,id:c.id}]))}]))};
  const old=eventPrev;eventPrev=snap;
  if(sgsRc1Rebase){
   const line=sgsRc1Latest(v);eventLast=line?{kind:battleKind(line),text:line}:null;eventBadges.clear();clearMotion();
  }else if(!old||old.key!==key||snap.seq<old.seq){
   eventLast=null;eventBadges.clear();clearMotion();
  }else if(on){
   const events=[],handled=new Set(),now=performance.now();
   const add=(kind,text,id,badge,weight,source=null,variant=null,label=badge,fxName=null,combat=null)=>{
    events.push({kind,text,weight,id,source,variant,label,fxName,combat});if(id&&badge){const prev=eventBadges.get(id);if(!prev||prev.expires<=now||weight>=prev.weight)eventBadges.set(id,{kind,text:badge,weight,expires:now+3200})}
   };
   const name=id=>{const p=snap.players.get(id);return p?.name||'玩家'};
   for(const e of v.combatFx||[]){
    if(e.seq<=old.seq||!snap.players.has(e.target))continue;
    const target=name(e.target),source=name(e.source),before=events.length;
    if(e.result==='hit'||e.result==='lightning'){
     const amount=Number(e.amount);if(!Number.isFinite(amount)||amount<=0)continue;
     add('attack',e.result==='lightning'?target+' 受到閃電傷害 '+amount+' 點':target+' 受到 '+amount+' 點傷害（'+source+' 攻擊）',e.target,'傷害 −'+amount,5,e.source,e.result==='lightning'?'lightning':'attack','−'+amount,e.result==='lightning'?'閃電':profiles37[e.weapon]?e.weapon:'殺',e.result==='lightning'?null:{...e,amount,breakBefore:(v.combatFx||[]).some(q=>q.seq===e.seq-1&&q.seq>old.seq&&q.result==='shieldBreak'&&q.source===e.source&&q.target===e.target)});handled.add(e.target);
    }else if(e.result==='dodge')add('dodge',target+' 成功閃避'+(e.source?' '+source+' 的攻擊':''),e.target,'閃避',3,e.source,null,'閃避',null,e);
    else if(e.result==='block')add('dodge',target+' 抵擋攻擊',e.target,'抵擋',3,e.source,null,'抵擋',null,e);
    else if(e.result==='shieldBreak')add('attack',target+' 的防禦被突破',e.target,'破盾',4,e.source,'break','破盾',null,e);
    if(events.length>before){events.at(-1).order175=e.order175;events.at(-1).confirmedCombat=true;events.at(-1).combatSeq=e.seq;}
   }
   const lines=sgs175NewLogs(old,v);
   for(const e of sgs167StateEvents(old,v,(v.combatFx||[]).filter(q=>q.seq>old.seq),lines)){
    const id=e.target,p=snap.players.get(id);if(!p)continue;
    const kind=e.kind==='death'?'death':e.kind==='damage'||e.kind==='danger'?'attack':'heal';
    const badge=e.kind==='death'?'陣亡':e.kind==='danger'?'瀕危':e.kind==='revive'?'脫離瀕危':e.kind==='damage'?'體力 −'+e.amount:'體力 +'+e.amount;
    const text=e.kind==='rescue'&&e.source?name(e.source)+' 救援 '+p.name+'，'+badge:p.name+' · '+badge;
    add(kind,text,id,badge,e.kind==='death'?6:e.kind==='danger'?6:5,e.source,null,badge);
    events.at(-1).life=e;
   }
   for(const [id,p] of snap.players){
    const q=old.players.get(id);if(!q||!q.hero||!p.hero||p.alive===false)continue;
    for(const slot of new Set([...Object.keys(q.equip),...Object.keys(p.equip)])){
     const before=q.equip[slot],after=p.equip[slot];
     if(before?.id===after?.id&&before?.name===after?.name)continue;
     if(after&&before)add('equip',p.name+' 更換裝備：'+before.name+' → '+after.name,id,'更換 '+after.name,4,null,null,'更換 '+after.name,profiles37[after.name]?after.name:null);
     else if(after)add('equip',p.name+' 裝備 '+after.name,id,'裝備 '+after.name,4,null,null,'裝備 '+after.name,profiles37[after.name]?after.name:null);
     else if(before)add('equip',p.name+' 失去裝備 '+before.name,id,'失去 '+before.name,4);
    }
   }
   const logMotion=sgs175Notices(lines,v,old).map(({line,direction,heroSkill,chainFx,display175,order175})=>{const m=chainFx?{kind:'card',anchor:'center',id:chainFx.source,source:chainFx.source,label:chainFx.kind==='duel'?'決鬥響應':chainFx.kind==='settle'?'反制結算':'連鎖反制',text:display175,weight:4,chainFx}:heroSkill?{kind:'skill',id:heroSkill.source,source:heroSkill.source,label:heroSkill.name,text:line,weight:4,heroSkill}:direction?.group?{kind:'card',anchor:'center',id:direction.source,source:direction.source,label:direction.name,text:line,weight:4,direction}:publicLogMotion(line,snap.players);return m?{...m,order175,logRecord:true}:null}).filter(Boolean);
   // Combat results and card-play logs may refer to the same action. Keep named
   // skills, but avoid playing a duplicate card animation for an actual hit/dodge.
   motionBatch=[...events,...logMotion.filter(e=>e.anchor==='center'||(!sgs178OwnsLife(e.text,events.filter(q=>q.life).map(q=>q.life),v.players)&&!events.some(q=>q.source===(e.source||e.id)&&q.id===e.id&&['attack','dodge'].includes(q.kind)&&e.kind==='card')))];
   if(events.length){
    // Prefer the local player's critical updates, then the latest important event.
    eventLast=events.reduce((a,b)=>a.weight+(a.id===v.me?1:0)>b.weight+(b.id===v.me?1:0)?a:b);
   }else{
    const newest=logMotion.reduce((a,b)=>!a||motionRank(b)>motionRank(a)?b:a,null);
    const line=lines.find(x=>battleKind(x));
    if(newest)eventLast=newest;else if(line)eventLast={kind:battleKind(line),text:line};
   }
  }else{eventLast=null;eventBadges.clear()}
  if(!on)return;
  paintEvents();
 }
 function paintEvents(){
  if(!active||!$('sgs137Event'))return;
  const visual=sgs177Focus()?null:[...activeMotion.values()].sort((a,b)=>motionRank(b.event)-motionRank(a.event))[0]?.event;
  const shown=visual||eventLast;
  const e=$('sgs137Event'),kind=shown?sgs11FeedbackKind(shown.text,shown.kind):'idle';
  const label=sgs11FeedbackLabels[kind]||'戰況';
  if(e.dataset.kind!==kind)e.dataset.kind=kind;
  if($('sgs137Kind').textContent!==label)$('sgs137Kind').textContent=label;
  const text=shown?.text||'等待戰鬥動態';
  const textEl=$('sgs137Text'),skill=shown?.heroSkill;
  if(textEl.textContent!==text||(textEl.dataset.sgs178Skill||'')!==(skill?.name||''))sgs178Label(textEl,text,skill);
  const now=performance.now();
  for(const [id,event] of eventBadges){if(event.expires<=now)eventBadges.delete(id)}
  for(const seat of $('players').querySelectorAll('li[id^=seat-]')){
   const id=seat.id.slice(5),event=eventBadges.get(id),banner=seat.querySelector('.heroBanner');seat.dataset.ringEvent=event?.kind||'';if(!banner)continue;
   let badge=banner.querySelector('.sgs137Badge');
   if(!event){badge?.remove();continue}
   if(!badge){badge=document.createElement('span');badge.className='sgs137Badge';banner.append(badge)}
   if(badge.dataset.kind!==event.kind)badge.dataset.kind=event.kind;
   if(badge.textContent!==event.text)badge.textContent=event.text;
  }
 }
 function sync(v,layoutOnly=false){
  const fresh=v!==state;state=v;
  // Only a fresh server snapshot establishes the deadline. Resize and rotation
  // must not restart the old countdown or replay already-presented events.
  if(fresh)deadlineAt=v?.deadline&&Number.isFinite(v.serverNow)?performance.now()+Math.max(0,v.deadline-v.serverNow):0;
  const on=!!v?.started&&media.matches&&document.body.classList.contains('pw17');
  if(on)init();const changed=on!==active;active=on;
  if(layoutOnly&&!changed){if(active){viewport();sizeRing();paintClock()}return}
  document.body.classList.toggle('sgs135',on);
  if(!layoutOnly)syncEvents(v,on);else if(changed)clearMotion();
  if(!on){paintMotionPreference();if(changed){closeDetail();$('players')?.classList.remove('sgs1381Ring','sgs1381Short','sgs1381Tiny');for(const seat of $('players').querySelectorAll('[data-ring-index]')){seat.removeAttribute('aria-label');seat.removeAttribute('aria-pressed');seat.removeAttribute('role');seat.tabIndex=seatChoice&&(seatChoice.ids.includes(seat.id.slice(5))||seatChoice.reasons?.[seat.id.slice(5)])?0:-1}delete document.body.dataset.sgs135Tab;delete document.body.dataset.sgs135Select;delete document.body.dataset.sgs136Discard;toggleMenu(false);setInspect(false);document.body.style.removeProperty('--sgs135-height');document.body.style.removeProperty('--sgs135-notice-top')}return}
  viewport();
  if(room!==v.code||changed){if(room!==v.code){clearMotion();listMode=false;closeDetail()}room=v.code;tab='battle';targetKey='';sync.last='';select('battle');setInspect(false)}
  const choosing=!!v.offers?.length&&!v.players.find(p=>p.id===v.me)?.hero;
  document.body.dataset.sgs135Select=String(choosing);
  const me=v.players.find(p=>p.id===v.me),head=$('sgs135Me');
  if(head)head.textContent=choosing?'請選擇武將':(me?.hero||'等待選將')+' · '+(me?.role||'身分隱藏')+(me?.hp!=null?' · 體力 '+me.hp+'/'+(me.maxHp??'—'):'')+' · 手牌 '+(v.hand?.length||0);
  const discarding=!v.winner&&v.phase==='discard'&&v.turn===v.me&&me?.alive;
  document.body.dataset.sgs136Discard=String(!!discarding);
  const forced=discarding||v.pending?.actor===v.me;
  const inspectButton=$('sgs135Inspect');inspectButton.hidden=choosing||!v.hand?.length;
  const inspectContext=JSON.stringify([v.code,v.matchId,v.phase,v.turn,v.pending?.actor,!!v.winner]);
  if(choosing||!v.hand?.length||sync.inspectContext!==inspectContext)setInspect(false);sync.inspectContext=inspectContext;
  if(forced||choosing||v.winner)closeDetail();
  paintClock();
  if(choosing&&tab!=='battle'&&changed)select('battle');
  // Only navigate when a new personal operation arrives, not on every clock tick.
  const key=JSON.stringify([v.phase,v.turn,v.pending?.actor,v.offers?.length,!!v.winner]);
  if(sync.last!==key&&tab!=='battle'&&(choosing||v.turn===v.me||v.pending?.actor===v.me)){select('battle')}
  sync.last=key;paintRing();targets();paintMotionPreference();if(motionBatch.length){if(motionAllowed())playMobileMotion(motionBatch);else if(!v.winner&&sgsRc1MayPresent()&&!sgs177Focus())for(const e of [...motionBatch.filter(q=>q.anchor==='center'||q.heroSkill).reverse(),...motionBatch.filter(q=>q.anchor!=='center'&&!q.heroSkill)])soundMotion169(e,false)}motionBatch=[];
 }
 // Collapse viewport, orientation, scroll and ResizeObserver bursts into one layout per frame.
 function scheduleLayout(full=true){
  layoutFull=layoutFull||full;if(layoutFrame||document.hidden)return;
  layoutFrame=requestAnimationFrame(()=>{layoutFrame=0;const update=layoutFull;layoutFull=false;
   if(update&&state)sync(state,true);else if(active){viewport();sizeRing()}
   if(active)refreshMotion();
  });
 }
 setInterval(()=>{if(document.hidden||!active)return;paintClock();paintEvents();paintMotionPreference()},250);
 window.addEventListener('resize',()=>scheduleLayout(true),{passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){if(layoutFrame)cancelAnimationFrame(layoutFrame);layoutFrame=0;layoutFull=false;clearMotion()}else scheduleLayout(true)});
 motionPreference.addEventListener('change',paintMotionPreference);
 window.visualViewport?.addEventListener('resize',()=>scheduleLayout(true),{passive:true});
 media.addEventListener('change',()=>scheduleLayout(true));
 window.PWSgs135={sync,targets,compact:()=>active,quietMotion:()=>{clearMotion();motionBatch=[];eventBadges.clear();paintEvents()},motionPressure:()=>motionQueue.filter(e=>sgs169Priority(e)>0).length};
 if(typeof pw17State!=='undefined'&&pw17State)sync(pw17State);
})();
