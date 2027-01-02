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

 // Alpha 5a: read-only inspection for every player's public expansion status.
 const windInfo=Object.freeze({
  supply:['截糧','徐晃・截糧','下次正常摸牌階段少摸1張牌（最低0），結算後移除。'],
  order:['騎令待發','馬騰・鐵騎令','已獲得騎令；下個回合攻擊範圍 +1，首次以殺造成傷害時，存活的馬騰摸一張牌。'],
  orderActive:['騎令生效','馬騰・鐵騎令','本回合攻擊範圍 +1；首次以殺造成傷害時，存活的馬騰摸一張牌。回合結束後失效。'],
  'strategy:range':['兵略・攻','姜維・兵略','該武將本回合攻擊範圍 +1，回合結束後失效。'],
  'strategy:limit':['兵略・守','姜維・兵略','該武將本回合手牌上限 +1，回合結束後失效。'],
  'form:weapon':['武形','左慈・幻形','攻擊範圍 +1，持續至切換其他形態。'],
  'form:wisdom':['智形','左慈・幻形','正常摸牌階段多摸1張，持續至切換其他形態。'],
  'form:guard':['守形','左慈・幻形','每輪首次使用【閃】成功抵消【殺】後摸1張，持續至切換其他形態。'],
  awakened:['霸王覺醒','孫策・霸王覺醒','本局攻擊範圍永久 +1。']
 });
 let windView=null,windCurrent=null;
 const windTags=p=>[...new Set(Array.isArray(p?.wind)?p.wind:[])].filter(k=>Object.hasOwn(windInfo,k));
 function windBadge(p,tag,label){
  const b=document.createElement('button');b.type='button';b.className='pw15PublicBadge pw20WindButton';b.dataset.wind=tag;b.dataset.windPlayer=p.id;b.textContent=label;
  b.title=tag==='all'?'查看全部公開狀態':windInfo[tag][2];b.setAttribute('aria-label',(p.hero||p.name||'武將')+'：'+label+'，查看狀態說明');b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-controls','pw20WindPopover');return b
 }
 if(typeof pw15PublicBadges==='function'){
  pw15PublicBadges=function(p){
   const node=document.createElement('span');node.className='pw15PublicBadges';
   const tags=windTags(p);if(tags.length)node.append(windBadge(p,tags[0],windInfo[tags[0]][0]));
   // Keep every status discoverable even when the seat is too narrow to fit all badges.
   if(tags.length>1)node.append(windBadge(p,'all','+'+(tags.length-1)));
   return node
  }
 }
 function windClose(restore=false){
  const before=windCurrent;windCurrent=null;if(windView){windView.remove();windView=null}
  if(restore&&before){const seat=$('seat-'+before.id);const b=[...(seat?.querySelectorAll('.pw20WindButton')||[])].find(x=>x.dataset.wind===before.tag)||seat?.querySelector('.pw20WindButton');b?.focus({preventScroll:true})}
 }
 function windPosition(){
  if(!windView||!windCurrent)return;
  const seat=$('seat-'+windCurrent.id);
  const anchor=[...(seat?.querySelectorAll('.pw20WindButton')||[])].find(x=>x.dataset.wind===windCurrent.tag)||seat?.querySelector('.pw20WindButton');
  if(!anchor||!anchor.getClientRects().length){windClose();return}
  const r=anchor.getBoundingClientRect(),box=windView.getBoundingClientRect(),vw=window.innerWidth,vh=window.innerHeight;
  const x=Math.max(8,Math.min(vw-box.width-8,r.left)),y=r.bottom+box.height+8<=vh?r.bottom+6:Math.max(8,r.top-box.height-6);
  windView.style.left=x+'px';windView.style.top=y+'px';
 }
 function windPaint(p){
  if(!windView||!windCurrent)return;
  const tags=windTags(p);if(!tags.length||windCurrent.tag!=='all'&&!tags.includes(windCurrent.tag)){windClose();return}
  const signature=JSON.stringify([p.hero,p.name,tags,windCurrent.tag]);
  if(windView.dataset.sig!==signature){
   windView.dataset.sig=signature;
   const h=document.createElement('h3');h.id='pw20WindTitle';h.textContent=(p.hero||p.name||'武將')+'・公開狀態';
   const close=btn('pw20WindClose','關閉',()=>windClose(true));close.setAttribute('aria-label','關閉狀態說明');
   const head=document.createElement('div');head.className='pw20WindHead';head.append(h,close);
   const list=document.createElement('div');list.className='pw20WindList';
   for(const key of tags){
    const [label,skill,desc]=windInfo[key],row=document.createElement('section');row.className='pw20WindItem';row.classList.toggle('selected',key===windCurrent.tag);
    const strong=document.createElement('strong');strong.textContent=label;const source=document.createElement('small');source.textContent=skill;const body=document.createElement('p');body.textContent=desc;row.append(strong,source,body);list.append(row)
   }
   windView.replaceChildren(head,list);
  }
  windPosition()
 }
 function windOpen(b){
  const id=b.dataset.windPlayer,tag=b.dataset.wind,p=windCurrentView?.players?.find(q=>q.id===id)||state?.players?.find(q=>q.id===id);
  if(!p||!windTags(p).length||tag!=='all'&&!windTags(p).includes(tag))return;
  if(windCurrent?.id===id&&windCurrent.tag===tag){windClose();return}
  windClose();windCurrent={id,tag};
  windView=document.createElement('aside');windView.id='pw20WindPopover';windView.setAttribute('role','dialog');windView.setAttribute('aria-modal','false');windView.setAttribute('aria-labelledby','pw20WindTitle');document.body.append(windView);windPaint(p)
 }
 let windCurrentView=null;
 function windSync(v){
  windCurrentView=v;
  if(!windCurrent)return;
  const p=v?.players?.find(q=>q.id===windCurrent.id);
  if(!v?.started||v.winner||!p||p.alive===false||document.querySelector('dialog[open]'))windClose();else windPaint(p)
 }
 // Capture BEFORE the mobile ring's seat listener, and before desktop target selection.
 document.addEventListener('click',e=>{const b=e.target.closest?.('.pw20WindButton');if(!b)return;e.preventDefault();e.stopImmediatePropagation();windOpen(b)},true);
 document.addEventListener('keydown',e=>{
  const b=e.target.closest?.('.pw20WindButton');if(b&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)windOpen(b);return}
  if(e.key==='Escape'&&windView){e.preventDefault();e.stopImmediatePropagation();windClose(true)}
 },true);
 document.addEventListener('pointerdown',e=>{if(windView&&!e.target.closest?.('#pw20WindPopover,.pw20WindButton'))windClose()},true);
 window.addEventListener('resize',windPosition,{passive:true});
 document.addEventListener('scroll',windPosition,{capture:true,passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)windClose()});
 function toggleMenu(on){menu=!!on;document.body.classList.toggle('sgs135Menu',menu);$('sgs135More')?.setAttribute('aria-expanded',String(menu))}
 function setInspect(on){inspect=!!on;const b=$('sgs135Inspect');if(b){b.textContent=inspect?'取消查看':'查看牌面';b.setAttribute('aria-pressed',String(inspect))}}
 function select(t){
  const wasBattle=tab==='battle';tab=t;document.body.dataset.sgs135Tab=t;if(t!=='battle'){clearMotion();if(wasBattle)sgs166Stop()}
  for(const name of ['battle','log','chat'])$('sgs135_'+name)?.setAttribute('aria-pressed',String(t===name));
  if(t!=='battle'){windClose();closeDetail();setInspect(false);pw17ShowTab(t)}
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
  for(const tag of windTags(p)){const [label,skill,desc]=windInfo[tag];rows.push([label,skill+'｜'+desc])}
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
   const logMotion=sgs175Notices(lines,v,old).map(({line,direction,heroSkill,chainFx,display175,order175})=>{const m=chainFx?{kind:'card',anchor:'center',id:chainFx.source,source:chainFx.source,label:chainFx.kind==='duel'?'決鬥響應':chainFx.kind==='settle'?'反制結算':'連鎖反制',text:display175,weight:4,chainFx}:heroSkill?{kind:'skill',id:heroSkill.source,source:heroSkill.source,label:heroSkill.name,text:line,weight:4,heroSkill}:(direction?.group||direction?.pw20A7Resolved)?{kind:'card',anchor:'center',id:direction.source,source:direction.source,label:direction.name,text:line,weight:4,direction}:publicLogMotion(line,snap.players);return m?{...m,order175,logRecord:true}:null}).filter(Boolean);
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
 // V2.0 Alpha 1 — confirmed HP changes, cosmetic only, independent of combat queues.
 let vitalityPrev=null,vitalityNodes=[],heartbeatGroup=null;
 function clearVitality(){
  for(const node of vitalityNodes)node.remove();vitalityNodes=[];
  if(heartbeatGroup){sgs172Cancel(heartbeatGroup);heartbeatGroup=null}
 }
 function vitalityAllowed(){
  return !document.hidden&&!sgs177Focus()&&sgsRc1MayPresent()&&(!active||tab==='battle');
 }
 function heartbeat20(){
  if(!vitalityAllowed()||!sgs172CanSound()||heartbeatGroup&&!heartbeatGroup.closed)return;
  const q=sgs172Begin('vitality-heartbeat',0,.68);if(!q)return;heartbeatGroup=q;
  try{
   const start=audio.currentTime;
   for(const [offset,level] of [[0,.18],[.17,.12],[.42,.16],[.57,.09]]){
    const t=start+offset,o=audio.createOscillator(),g=audio.createGain();
    o.type='sine';o.frequency.setValueAtTime(82,t);o.frequency.exponentialRampToValueAtTime(43,t+.09);
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(level,t+.016);g.gain.exponentialRampToValueAtTime(.0001,t+.105);
    o.connect(g);g.connect(q.mix);if(sgs172Track(q,o,[g])){o.start(t);o.stop(t+.11)}
   }
  }finally{sgs172Seal(q)}
 }
 function vitalityBurst(p,amount){
  const seat=$('seat-'+p.id);
  const anchor=seat?.querySelector(active&&seat.closest('.sgs1381Ring')?'.sgs1381Hp':'.hpbar');
  if(!anchor)return;
  const r=anchor.getBoundingClientRect();
  if(r.width<8||r.height<8||r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)return;
  const node=document.createElement('div');node.className='pw20Vitality';node.dataset.kind=amount<0?'loss':'gain';
  node.setAttribute('aria-hidden','true');
  node.style.left=(r.left+r.width/2)+'px';node.style.top=(r.top+r.height/2)+'px';
  const heart=miniElement('span','pw20VitalityHeart','♥');
  const value=miniElement('b','pw20VitalityValue',(amount<0?'−':'+')+Math.abs(amount));
  node.append(heart,value);
  for(let i=0;i<6;i++){const dot=miniElement('i','pw20VitalitySpark','');dot.style.setProperty('--angle',(i*60+15)+'deg');node.append(dot)}
  while(vitalityNodes.length>=4)vitalityNodes.shift().remove();
  vitalityNodes.push(node);document.body.append(node);
  const remove=()=>{node.remove();vitalityNodes=vitalityNodes.filter(n=>n!==node)};
  node.addEventListener('animationend',e=>{if(e.target===node)remove()});
  setTimeout(remove,950);
 }
 function syncVitality(v,silent=false){
  const inBattle=v?.started&&!v.winner&&!['lord','select','dealt'].includes(v.phase);
  const snapshot=inBattle?{key:JSON.stringify([v.code,v.matchId]),turn:v.turn,players:new Map(v.players.map(p=>[p.id,{hp:p.hp,alive:p.alive}]))}:null;
  const old=vitalityPrev;vitalityPrev=snapshot;
  const bar=$('pw17Name');if(bar&&v?.started){bar.textContent=bar.textContent.replace('V1.5 Final','V2.0.2 Final');bar.title=bar.textContent}
  if(silent||!snapshot||!old||old.key!==snapshot.key||!vitalityAllowed()){clearVitality();return}
  const me=v.players.find(p=>p.id===v.me),prior=old.players.get(v.me);
  if(me?.alive!==false&&me?.hp===1&&(prior?.hp>1||(v.turn===v.me&&old.turn!==v.me)))heartbeat20();
  if(!effectsEnabled||motionPreference.matches)return;
  for(const p of v.players){
   const q=old.players.get(p.id);if(!q||!Number.isFinite(q.hp)||!Number.isFinite(p.hp)||q.hp===p.hp)continue;
   vitalityBurst(p,p.hp-q.hp);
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
 // V2.0 Alpha 2 — cinematic heavy impact and fall. Augment the original
 // confirmed-event canvas at its actual contact frame, before its UI mask.
 const pw20Clamp=x=>Math.max(0,Math.min(1,x));
 function pw20ImpactArt(ctx,c,a,t,contact,kind,compact){
  if(!['heavy','thunder','death'].includes(kind)||t<contact||!a?.r)return;
  const u=pw20Clamp((t-contact)/Math.max(.01,1-contact)),fade=Math.pow(1-u,1.4);
  if(fade<.015)return;
  const {x,y,r}=a,death=kind==='death',thunder=kind==='thunder';
  const color=death?'#9b8baf':thunder?'#778dff':'#ff562b',light=death?'#ffdf9d':thunder?'#e0faff':'#fff4a9';
  const n=compact?10:22,shake=death?0:Math.min(compact?6:13,r*.24)*Math.pow(1-pw20Clamp(u/.37),2);
  c.dataset.pw20Impact=death?'fall':thunder?'thunder':'heavy';
  c.dataset.pw20Particles=String(n);c.dataset.pw20Recoil=shake.toFixed(2);
  ctx.save();
  try{
   ctx.translate(x+Math.sin(u*52)*shake,y+Math.cos(u*43)*shake*.54);
   ctx.globalCompositeOperation='source-over';
   // Single localized flash / smoke core, no fullscreen strobe.
   const rad=r*(death?1.45:2.35);
   const g=ctx.createRadialGradient(0,0,0,0,0,rad);
   g.addColorStop(0,death?'#191424':light);g.addColorStop(.23,color+'a0');g.addColorStop(1,color+'00');
   ctx.globalAlpha=death?fade*.70:Math.max(0,1-u/.33)*.68;
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,rad,0,Math.PI*2);ctx.fill();
   if(death){
    // A cracked halo closes around the fallen hero; fragments drift downward.
    ctx.strokeStyle=light;ctx.lineWidth=compact?2:3;
    for(let i=0;i<7;i++){
     const z=i*Math.PI*2/7,rr=r*(1.0+u*.28);
     ctx.globalAlpha=fade*.8;ctx.beginPath();ctx.ellipse(0,0,rr,rr*.76,0,z+.09,z+.62);ctx.stroke();
    }
    ctx.globalAlpha=fade*.66;ctx.strokeStyle=color;ctx.lineWidth=compact?2:4;ctx.beginPath();
    ctx.moveTo(-r*.11,-r*.9);ctx.lineTo(r*.17,-r*.37);ctx.lineTo(-r*.14,0);ctx.lineTo(r*.23,r*.36);ctx.lineTo(r*.04,r*.87);ctx.stroke();
   }else{
    // Three expanding, offset pressure rings, bright edge over red/blue plasma.
    for(let j=0;j<3;j++){
     const q=pw20Clamp((u-j*.07)/(.93-j*.07));if(u<j*.07)continue;
     const rr=r*(.35+q*2.05),alpha=Math.pow(1-q,1.55);
     ctx.globalAlpha=alpha*.8;ctx.strokeStyle=color;ctx.lineWidth=Math.max(1,r*.105*(1-q));ctx.beginPath();
     ctx.ellipse(0,0,rr,rr*.73,j*.18,0,Math.PI*2);ctx.stroke();
     ctx.globalAlpha=alpha;ctx.strokeStyle=light;ctx.lineWidth=compact?1.4:2.4;ctx.stroke();
    }
    // An oversized crossing slash at contact. The underlying number/mask stays intact.
    for(const sign of [-1,1]){
     const a=Math.max(0,1-u/.55);if(!a)continue;
     ctx.save();ctx.rotate(sign*.72);ctx.globalAlpha=a*.70;ctx.fillStyle=color;
     ctx.beginPath();ctx.moveTo(-r*1.82,r*.12);ctx.quadraticCurveTo(0,-r*.27,r*1.9,-r*.13);
     ctx.quadraticCurveTo(0,r*.21,-r*1.82,r*.12);ctx.fill();
     ctx.globalAlpha=a*.95;ctx.strokeStyle=light;ctx.lineWidth=compact?1.6:3;ctx.beginPath();
     ctx.moveTo(-r*1.72,r*.10);ctx.quadraticCurveTo(0,-r*.14,r*1.72,-r*.11);ctx.stroke();ctx.restore();
    }
   }
   // Deterministic shards, no per-particle gradients, no reflow.
   for(let i=0;i<n;i++){
    const ang=i*2.399963,dist=r*(.32+u*(1.05+(i%6)*.21)),px=Math.cos(ang)*dist,py=Math.sin(ang)*dist+(death?r*u*u*.85:r*u*u*.18);
    const size=Math.max(1,r*(.045+(i%3)*.023)*(1-u*.4));
    ctx.save();ctx.translate(px,py);ctx.rotate(ang+u*(i%2?4:-4));
    ctx.fillStyle=i%4===0?light:color;ctx.globalAlpha=fade*(.5+(i%4)*.15);
    ctx.beginPath();ctx.moveTo(-size,-size*.4);ctx.lineTo(size*2,0);ctx.lineTo(0,size);ctx.closePath();ctx.fill();ctx.restore();
   }
  }finally{ctx.restore()}
 }
 // Layered bass/metal impact on the same audio mixer. Existing SFX are retained.
 function pw20ImpactBass(kind,delay=0){
  if(!sgs172CanSound()||sgs177Focus())return null;
  const fall=kind==='death',q=sgs172Begin('pw20-'+kind,3,fall?.74:.40,delay);
  if(!q)return null;
  try{
   const start=audio.currentTime+Math.max(0,delay);
   for(const [offset,from,to,level,duration] of (fall?[[0,120,53,.105,.52],[.17,205,102,.045,.5]]:[[0,114,43,.17,.32],[.012,245,82,.070,.24],[.055,73,39,.085,.28]])){
    const at=start+offset,o=audio.createOscillator(),g=audio.createGain();o.type='sine';
    o.frequency.setValueAtTime(from,at);o.frequency.exponentialRampToValueAtTime(to,at+duration);
    g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(level,at+.012);g.gain.exponentialRampToValueAtTime(.0001,at+duration);
    o.connect(g);g.connect(q.mix);if(sgs172Track(q,o,[g])){o.start(at);o.stop(at+duration+.01)}
   }
  }catch(e){sgs172Cancel(q);return null}finally{sgs172Seal(q)}
  return q;
 }
 // Alpha 2b: approved directional recoil. Original portraits remain in
 // their real seats (layout, controls and HP unchanged). The existing canvas
 // draws the moving portrait echo before its content-protection mask.
 const pw20Smooth=x=>{x=pw20Clamp(x);return x*x*(3-2*x)};
function pw20Knockback(ms,heavy,compact,space,direction){
 const total=heavy?460:300,peak=heavy?78:57;
 if(ms<0||ms>=total)return {x:0,y:0,angle:0};
 const max=Math.max(0,Math.min(heavy?(compact?23:61):(compact?10:25),space));
 const phase=ms<peak?pw20Smooth(ms/peak):1-pw20Smooth((ms-peak)/(total-peak));
 const oscillation=Math.sin(ms/1000*Math.PI*2*(heavy?20:17))*Math.exp(-ms/(heavy?95:65))*Math.min(1,ms/20);
 const shake=(heavy?(compact?4:8):(compact?1.8:3.8))*oscillation;
 const back=Math.max(0,Math.min(space,max*phase+shake));
 return {x:direction*back,y:-(heavy?5:2)*phase+shake*.22,angle:direction*((heavy?9:4)*phase+shake*.34)};
}

 const pw20RecoilCanvases=new Map(),pw20RecoilOwners=new WeakMap();
 function pw20ClearRecoil(c){
  const im=pw20RecoilCanvases.get(c);pw20RecoilCanvases.delete(c);
  if(im&&pw20RecoilOwners.get(im)===c){im.classList.remove('pw20RecoilDeparted');pw20RecoilOwners.delete(im)}
 }
 function pw20CleanupRecoil(){for(const [c] of pw20RecoilCanvases)if(!c.isConnected||!sgs16Allowed())pw20ClearRecoil(c)}
 function pw20DrawRecoil(ctx,g,e,t,compact,c){
  if(e.result!=='hit'||!(Number(e.amount)>0)||!g?.source||!g?.target){pw20ClearRecoil(c);return}
  const contact=sgs173WeaponTiming(e).contact,ms=(t-contact)*Number(c.dataset.playbackMs||1500),heavy=Number(e.amount)>=2;
  if(ms<0||ms>=(heavy?460:300)){pw20ClearRecoil(c);return}
  const a=g.source,b=g.target,box=g.box,len=Math.hypot(b.x-a.x,b.y-a.y);
  if(len<1){pw20ClearRecoil(c);return}
  const ux=(b.x-a.x)/len,uy=(b.y-a.y)/len;
  const im=portrait29(b.seat),q=b.portrait;
  const space=q?Math.max(0,Math.min(ux>.01?(box.right-q.left-q.width)/ux:ux<-.01?(q.left-box.left)/-ux:Infinity,uy>.01?(box.bottom-q.top-q.height)/uy:uy<-.01?(q.top-box.top)/-uy:Infinity)-3):0;
  // Use the approved full-size preview displacement where space permits.
  // Small/tightly packed seats use a shorter local displacement or directional flash.
  const motion=pw20Knockback(ms,heavy,compact,Math.max(0,space),1);
  const dx=motion.x*ux,dy=motion.x*uy,visible=!!(q&&im?.complete&&im.naturalWidth&&im.naturalHeight);
  c.dataset.pw20Knockback=motion.x.toFixed(2);
  c.dataset.pw20KnockbackVector=[dx.toFixed(2),dy.toFixed(2)].join(',');
  c.dataset.pw20KnockbackKind=heavy?'heavy':'normal';
  if(visible&&motion.x>.7){
   const previous=pw20RecoilCanvases.get(c);if(previous!==im)pw20ClearRecoil(c);
   const owner=pw20RecoilOwners.get(im);if(owner&&owner!==c)pw20ClearRecoil(owner);
   pw20RecoilCanvases.set(c,im);pw20RecoilOwners.set(im,c);im.classList.add('pw20RecoilDeparted');
   ctx.save();
   try{
    ctx.globalAlpha=.97;ctx.globalCompositeOperation='source-over';
    ctx.translate(q.left-box.left+q.width/2+dx,q.top-box.top+q.height/2+dy+motion.y*.35);
    ctx.rotate(motion.angle*Math.PI/180*(Math.abs(ux)>.15?Math.sign(ux):.45));
    ctx.drawImage(im,-q.width/2,-q.height/2,q.width,q.height);
    ctx.strokeStyle=heavy?'#ffad79':'#ffdfac';ctx.globalAlpha=.48;ctx.lineWidth=1.4;ctx.strokeRect(-q.width/2,-q.height/2,q.width,q.height);
   }finally{ctx.restore()}
   c.dataset.pw20RecoilMode='portrait';
  }else{pw20ClearRecoil(c);c.dataset.pw20RecoilMode='directional'}
  // Directional shards remain readable on the compact ring where hero art
  // is deliberately hidden, or where a board edge leaves no room to retreat.
  const u=pw20Clamp(ms/(heavy?460:300)),fade=Math.max(0,1-u)*.85;
  ctx.save();
  try{
   ctx.translate(b.x+dx*.3,b.y+dy*.3);ctx.rotate(Math.atan2(uy,ux));ctx.globalAlpha=fade;
   ctx.strokeStyle=heavy?'#ffbb83':'#ffecc4';ctx.lineWidth=compact?1.5:2.5;
   for(let i=-1;i<=1;i++){const y=i*(compact?5:9),r=Math.max(8,Math.min(b.size*.32,heavy?24:15));ctx.beginPath();ctx.moveTo(r*.25,y-r*.22);ctx.lineTo(r*(1.1+u),y);ctx.lineTo(r*.25,y+r*.22);ctx.stroke()}
  }finally{ctx.restore()}
 }
 if(typeof sgs170aDrawLunge==='function'){
  const base=sgs170aDrawLunge;
  sgs170aDrawLunge=function(ctx,g,e,route,t,r,compact,c,p){
   base(ctx,g,e,route,t,r,compact,c,p);
   pw20DrawRecoil(ctx,g,e,t,compact,c);
  };
 }
 if(typeof sgs163PlayWeapon==='function'){
  const base=sgs163PlayWeapon;
  sgs163PlayWeapon=function(...args){
   const c=base(...args);if(!c)return c;
   const cancel=c.cancelCinema35;c.cancelCinema35=function(){pw20ClearRecoil(c);return cancel.call(c)};
   c.finishedWeapon?.then(()=>pw20ClearRecoil(c),()=>pw20ClearRecoil(c));return c;
  };
 }
 setInterval(pw20CleanupRecoil,100);
 document.addEventListener('visibilitychange',pw20CleanupRecoil);
 window.addEventListener('resize',()=>{for(const [c] of pw20RecoilCanvases)pw20ClearRecoil(c)},{passive:true});
function pw20CinematicFoley(phase,heavy=false,delay=0){
 if(!sgs172CanSound()||sgs177Focus())return null;
 const start=audio.currentTime+Math.max(0,delay), rate=24000;
 const duration=phase==='windup'?.18:phase==='dash'?.29:phase==='impact'?(heavy?.65:.40):.25;
 const group=sgs172Begin('pw20-foley-'+phase,phase==='impact'?3:phase==='return'?1:2,duration,delay);if(!group)return null;
 try{
 const buffer=audio.createBuffer(1,Math.ceil(rate*duration),rate),data=buffer.getChannelData(0);
 let seed=514813,low=0,mid=0,prev=0;const tau=Math.PI*2;
 const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1};
 const env=(t,a,d)=>Math.min(1,t/a)*Math.exp(-t/d)*Math.min(1,(duration-t)/.024);
 for(let i=0;i<data.length;i++){
  const t=i/rate,u=t/duration,n=noise();low+=.08*(n-low);mid+=.28*(n-mid);const high=n-mid;let v=0;
  if(phase==='windup'){
   const a=env(t,.023,.079);v=a*(.12*high+.16*Math.sin(tau*(230*t-410*t*t))+.11*mid);
  }else if(phase==='dash'){
   // accelerating air: a low body, sharp air displacement and a rising sword whistle
   const a=Math.sin(Math.PI*u)**1.6;
   const f=tau*(340*t+1550*t*t);v=a*(.40*(mid-low)+.18*high+.14*Math.sin(f)*Math.sin(Math.PI*u)**2);
  }else if(phase==='impact'){
   // Immediate transient, low punch and slightly delayed metal body with ringing overtones.
   const power=heavy?1:.65;
   const thud=Math.sin(tau*(43*t+17*(1-Math.exp(-t/.046))))*env(t,.006,.14);
   const body=Math.sin(tau*(112*t+3.8*(1-Math.exp(-t/.037))))*env(t,.003,.075);
   const crack=(.68*high+.32*mid)*env(t,.0015,.018);
   const metal=(Math.sin(tau*685*t)+.52*Math.sin(tau*1119*t)+.34*Math.sin(tau*1831*t))*env(t,.003,.101);
   const d=Math.max(0,t-.036),debris=t>.036?(mid-low)*Math.exp(-d/.088)*(.5+.5*Math.sin(91*d)**2):0;
   v=power*(.46*thud+.23*body+.42*crack+.13*metal+.18*debris);
  }else{
   const a=env(t,.012,.10);v=a*(.18*(mid-low)+.08*high+.12*Math.sin(tau*(175*t-200*t*t)));
  }
  data[i]=Math.tanh(v*1.35)*Math.min(1,t/.003,Math.max(0,(duration-t)/.018));
 }
 const node=audio.createBufferSource(),g=audio.createGain();node.buffer=buffer;
 g.gain.value=phase==='impact'?(heavy?.90:.70):phase==='dash'?.85:.65;
 node.connect(g);g.connect(group.mix);if(sgs172Track(group,node,[g]))node.start(start);
 }catch(e){sgs172Cancel(group);return null}finally{sgs172Seal(group)}
 return group;
}
function pw20LifeArt(ctx,c,a,t,contact,kind,compact,source){
 const {x,y,r}=a,n=compact?12:26,after=t>=contact,u=pw20Clamp((t-contact)/(1-contact)),fade=Math.pow(1-u,1.25);
 ctx.save();
 try{
  if(kind==='danger'){
   const pulse=(Math.exp(-Math.pow((t-.24)/.055,2))+.68*Math.exp(-Math.pow((t-.36)/.054,2))+.78*Math.exp(-Math.pow((t-.65)/.07,2))+.48*Math.exp(-Math.pow((t-.78)/.06,2)))*Math.min(1,(1-t)*5);
   const grad=ctx.createRadialGradient(x,y,r*.3,x,y,r*2.45);grad.addColorStop(0,'#8f0b1e00');grad.addColorStop(.58,'#ad173652');grad.addColorStop(1,'#7a102100');
   ctx.globalAlpha=.48+pulse*.35;ctx.fillStyle=grad;ctx.beginPath();ctx.arc(x,y,r*2.45,0,Math.PI*2);ctx.fill();
   for(let j=0;j<2;j++){const rr=r*(.9+j*.13+pulse*.17);ctx.globalAlpha=(.28+pulse*.61)*(1-t*.65);ctx.strokeStyle=j?'#ff8b9e':'#df3659';ctx.lineWidth=compact?2:4;ctx.beginPath();ctx.ellipse(x,y,rr,rr*.82,0,0,Math.PI*2);ctx.stroke()}
   const pts=[[-1.12,.04],[-.53,.04],[-.27,.03],[-.12,-.47],[.09,.45],[.24,.04],[.55,.04],[1.1,.04]];
   ctx.globalAlpha=(.55+pulse*.35)*Math.min(1,t/.08,(1-t)*6);ctx.lineJoin='round';ctx.strokeStyle='#ff3354';ctx.lineWidth=compact?6:11;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(x+p[0]*r,y+p[1]*r):ctx.moveTo(x+p[0]*r,y+p[1]*r));ctx.stroke();
   ctx.strokeStyle='#ffe1d1';ctx.lineWidth=compact?1.5:2.6;ctx.stroke();
   for(let i=0;i<n;i++){const ang=i*2.39996,rr=r*(.77+(i%4)*.14+t*.32),h=2+(i%3);ctx.fillStyle=i%3?'#e63d57':'#ffb5b8';ctx.globalAlpha=(.35+pulse*.3)*(1-t);ctx.fillRect(x+Math.cos(ang)*rr,y+Math.sin(ang)*rr*.86,h,h)}
   c.dataset.alpha3='danger';return;
  }
  if(kind==='rescue'&&source&&t<contact){
   const p=pw20Smooth(t/contact),sx=source.x,sy=source.y,dx=x-sx,dy=y-sy,path=(v)=>({x:sx+dx*v,y:sy+dy*v-Math.sin(Math.PI*v)*r*1.05});
   const trail=Math.max(0,p-.30);
   for(let j=3;j>=0;j--){ctx.beginPath();for(let i=0;i<=24;i++){const q=path(trail+(p-trail)*i/24);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y)}ctx.strokeStyle=j===0?'#fff8c5':j===1?'#a6f9d6':'#e8b95a';ctx.lineWidth=(compact?2:3)*(j+1);ctx.globalAlpha=j===0?.94:.16;ctx.stroke()}
   const q=path(p),glow=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,r*.65);glow.addColorStop(0,'#ffffe1');glow.addColorStop(.24,'#bff5a7');glow.addColorStop(1,'#70d6a300');ctx.globalAlpha=1;ctx.fillStyle=glow;ctx.beginPath();ctx.arc(q.x,q.y,r*.65,0,Math.PI*2);ctx.fill();
   for(let i=0;i<(compact?5:9);i++){const v=Math.max(0,p-i*.035),j=path(v);ctx.globalAlpha=(1-i/10)*.7;ctx.fillStyle=i%2?'#a6f9d6':'#ffe09b';ctx.fillRect(j.x-2,j.y-2,4,4)}
   c.dataset.alpha3='rescue-travel';
  }
  if(!after)return;
  const revive=kind==='revive',color=revive?'#ffe49a':'#95f1bd',bright='#ffffdd',rad=r*(revive?2.25:1.7);
  const halo=ctx.createRadialGradient(x,y,0,x,y,rad);halo.addColorStop(0,bright);halo.addColorStop(.2,color+'a0');halo.addColorStop(1,color+'00');
  ctx.globalAlpha=fade*(revive?.47:.28);ctx.fillStyle=halo;ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);ctx.fill();
  for(let i=0;i<(revive?3:2);i++){
   const v=pw20Clamp((u-i*.075)/(1-i*.075));if(u<i*.075)continue;ctx.globalAlpha=Math.pow(1-v,1.4)*.8;ctx.strokeStyle=i%2?bright:color;ctx.lineWidth=compact?1.7:3.2;ctx.beginPath();ctx.ellipse(x,y,r*(.45+v*(revive?1.75:1.15)),r*(.4+v*(revive?1.25:.95)),i*.1,0,Math.PI*2);ctx.stroke()
  }
  if(revive){
   for(const sign of [-1,1]){
    ctx.save();ctx.translate(x,y);ctx.scale(sign,1);
    for(let i=0;i<6;i++){const m=i/6,alpha=fade*(1-m*.42)*Math.min(1,u/.10);ctx.globalAlpha=alpha*.9;ctx.strokeStyle=i%2?color:bright;ctx.lineWidth=compact?1.5:2.6;ctx.beginPath();ctx.moveTo(r*.06,r*.52);ctx.quadraticCurveTo(r*(.65+m*.3),r*(.27-m*.25),r*(.92+m*.67),-r*(.45+m*.68));ctx.stroke()}
    ctx.restore();
   }
   // Tall but localized golden light column.
   const column=ctx.createLinearGradient(x-r*.40,y,x+r*.40,y);column.addColorStop(0,'#fff2bc00');column.addColorStop(.50,'#fff2bc');column.addColorStop(1,'#fff2bc00');
   ctx.globalAlpha=fade*.28*Math.min(1,u/.08);ctx.fillStyle=column;ctx.fillRect(x-r*.40,y-r*1.7,r*.80,r*2.15);
  }
  for(let i=0;i<n;i++){
   const ang=i*2.39996,rr=r*(.38+u*(.8+(i%6)*.17)),px=x+Math.cos(ang)*rr,py=y+Math.sin(ang)*rr*.56-r*u*(.35+(i%5)*.17),z=1.5+(i%4);
   ctx.globalAlpha=fade*(.4+(i%4)*.15);ctx.fillStyle=i%3?color:bright;ctx.save();ctx.translate(px,py);ctx.rotate(ang+u*3);ctx.beginPath();ctx.moveTo(0,-z);ctx.lineTo(z*.55,0);ctx.lineTo(0,z);ctx.lineTo(-z*.55,0);ctx.closePath();ctx.fill();ctx.restore()
  }
  c.dataset.alpha3=revive?'revive':kind;
 }finally{ctx.restore()}
}
function pw20LifeSound(kind,allowFocus=false){
 if(!sgs172CanSound()||(!allowFocus&&sgs177Focus()))return null;
 const duration={danger:.89,"rescue-travel":.46,rescue:.63,revive:.87,heal:.42}[kind];if(!duration)return null;
 const group=sgs172Begin("pw20-life-"+kind,kind==="danger"||kind==="revive"?3:2,duration);if(!group)return null;
 const tone=(at,from,to,gain,len,type="sine",attack=.015)=>{
  const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(from,at);o.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(gain,at+Math.min(attack,len*.3));g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[g])){o.start(at);o.stop(at+len+.01)}
 };
 try{
 const at=audio.currentTime;
 if(kind==='danger'){
  // Two pronounced paired heartbeats, damped low-frequency body and realistic attack.
  for(const [offset,level] of [[0,.21],[.16,.14],[.57,.20],[.72,.12]]){
   tone(at+offset,92,40,level,.13,'sine',.012);tone(at+offset,145,62,level*.22,.095,'sine',.006)
  }
  tone(at+.025,49,42,.07,.86,'sine',.04);
 }else if(kind==='rescue-travel'){
  // Sparkling arrival sweep; no borrowed music or recordings.
  tone(at,320,750,.075,.45,'sine',.06);tone(at+.09,615,1050,.043,.35,'sine',.04);
 }else if(kind==='rescue'){
  for(const [off,f,l] of [[0,470,.11],[.09,705,.085],[.21,940,.065]]){tone(at+off,f,f*1.012,l,.40);tone(at+off,f*2.02,f*1.98,l*.22,.28)}
 }else if(kind==='revive'){
  tone(at,105,47,.17,.42,'sine',.015);tone(at+.035,330,660,.075,.55,'sine',.04);
  for(const [off,f,l] of [[.02,392,.08],[.10,588,.075],[.20,784,.077],[.31,1176,.05]]){tone(at+off,f,f*1.004,l,.54);tone(at+off,f*2.01,f*1.98,l*.20,.32)}
 }else if(kind==='heal'){
  tone(at,523,523,.09,.22);tone(at+.10,784,787,.075,.31);
 }
 }catch(e){sgs172Cancel(group);return null}finally{sgs172Seal(group)}
 return group;
}

 const pw20LifeKinds=new Set(['danger','rescue','revive','heal']);
 const pw20LifeCues={'life-danger':'danger','life-rescue':'rescue','life-revive':'revive','life-heal':'heal'};
 let pw20LifeSnapshot=null;
 function pw20SyncLife(v,silent){
  // Only public confirmed HP/alive values; no guessing healers or hidden state.
  const inBattle=!!v?.started&&!v.winner&&!['lord','select','dealt'].includes(v.phase);
  const current=inBattle?{key:JSON.stringify([v.code,v.matchId]),players:new Map(v.players.map(p=>[p.id,{hp:p.hp,alive:p.alive}]))}:null;
  const old=pw20LifeSnapshot;pw20LifeSnapshot=current;
  const seats=$('players');if(seats)for(const seat of seats.querySelectorAll('li[id^=seat-]')){
   const p=current?.players.get(seat.id.slice(5));
   seat.classList.toggle('pw20LifeDanger',!!p&&p.alive!==false&&Number.isFinite(p.hp)&&p.hp<=0);
  }
  // Existing scheduler suspends full-screen canvases during personal choices.
  // Preserve one non-blocking audio hint for a new public danger/rescue event,
  // and never replay old states on reload, reconnect or duplicate polling.
  if(silent||!current||!old||old.key!==current.key||document.hidden||!sgsRc1MayPresent()||!sgs177Focus())return;
  let cue=null;
  for(const [id,p] of current.players){
   const q=old.players.get(id);if(!q||p.alive===false||!Number.isFinite(p.hp)||!Number.isFinite(q.hp))continue;
   const kind=q.hp>0&&p.hp<=0?'danger':q.hp<=0&&p.hp>q.hp?(p.hp>0?'revive':'rescue'):null;
   if(kind&&(!cue||id===v.me||kind==='danger'&&cue.kind!=='danger'))cue={id,kind};
  }
  if(cue)pw20LifeSound(cue.kind,true);
 }
 if(typeof sgs176Accent==='function'){
  const base=sgs176Accent;
  sgs176Accent=function(ctx,c,a,t,contact,kind,compact){
   base(ctx,c,a,t,contact,kind,compact);
   pw20ImpactArt(ctx,c,a,t,contact,kind,compact);
   if(c.classList.contains('sgs167LifeCanvas')&&pw20LifeKinds.has(kind)){
    let source=null;
    if(kind==='rescue'&&t<contact&&c.dataset.sourceId&&c.dataset.sourceId!==c.dataset.targetId){
     const g=sgs161Geometry({source:c.dataset.sourceId,target:c.dataset.targetId});if(g)source={x:g.source.x,y:g.source.y};
    }
    pw20LifeArt(ctx,c,a,t,contact,kind,compact,source);
   }
  };
 }
 if(typeof sgs166Playback==='function'){
  const base=sgs166Playback;
  sgs166Playback=function(e,timing=sgs173WeaponTiming(e)){
   const p=base(e,timing);if(!p)return p;
   const melee=sgs170aMelee(e),hit=e.result==='hit'&&Number(e.amount)>0,heavy=hit&&Number(e.amount)>=2;
   let windup=false,dash=false,fired=false,returned=false;const groups=[];
   const add=q=>{if(q)groups.push(q);return q};
   return {tick(t,c){p.tick(t,c);
    if(melee&&!windup){windup=true;if(t<timing.launch)add(pw20CinematicFoley('windup',heavy))}
    if(melee&&!dash&&t>=timing.launch){dash=true;if(t<timing.contact)add(pw20CinematicFoley('dash',heavy))}
    if(!fired&&t>=timing.contact){fired=true;
     if(heavy){const q=add(pw20ImpactBass('heavy'));if(c)c.dataset.pw20Bass=q?'played':'unavailable'}
     if(melee&&hit){const q=add(pw20CinematicFoley('impact',heavy));if(c)c.dataset.pw20ImpactFoley=q?'played':'unavailable'}
    }
    if(melee&&!returned&&t>=timing.contact+.12){returned=true;add(pw20CinematicFoley('return',heavy))}
   },cancel(){p.cancel();for(const q of groups)sgs172Cancel(q)}};
  };
 }
 if(typeof sgs173ImpactPlayback==='function'){
  const base=sgs173ImpactPlayback;
  sgs173ImpactPlayback=function(kind,enabled=true,offset=0){
   const p=base(kind,enabled,offset);if(!p)return p;
   let fired=false,travel=false;const groups=[],life=pw20LifeCues[kind];
   const add=q=>{if(q)groups.push(q);return q};
   return {tick(t,contact,c){p.tick(t,contact,c);
    if(life==='rescue'&&!travel&&t>=.12&&t<contact){
     travel=true;
     if(c?.dataset.sourceId&&c.dataset.sourceId!==c.dataset.targetId)add(pw20LifeSound('rescue-travel'));
    }
    if(fired||t<contact)return;fired=true;
    if(kind==='life-death'||(['hit','thunder-hit'].includes(kind)&&Number(c?.dataset.damage)>=2)){
     const q=add(pw20ImpactBass(kind==='life-death'?'death':'heavy'));if(c)c.dataset.pw20Bass=q?'played':'unavailable';
    }
    if(life){const q=add(pw20LifeSound(life));if(c)c.dataset.pw20LifeAudio=q?'played':'unavailable'}
   },cancel(){p.cancel();for(const q of groups)sgs172Cancel(q)}};
  };
 }
 if(typeof sgs166CombatAudio==='function'){
  const base=sgs166CombatAudio;
  sgs166CombatAudio=function(e){
   const match=String(previousBattle?.code||'')+'|'+String(previousBattle?.matchId||'');
   const fresh=sgs166Match!==match||!sgs166Claims.has(e.seq),now=audio?.currentTime,delay=Math.max(0,sgs166FallbackTail-now);
   base(e);
   if(fresh&&sgs166WeaponEvent(e)&&e.result==='hit'&&Number(e.amount)>0&&delay<=1.2){
    if(e.amount>=2)pw20ImpactBass('heavy',delay+.32);
    if(sgs170aMelee(e))pw20CinematicFoley('impact',e.amount>=2,delay+.32);
   }
  };
 }
 if(typeof sgs178LifeFallback==='function'){
  const base=sgs178LifeFallback;
  sgs178LifeFallback=function(e){base(e);if(e.kind==='death'||e.kind==='damage'&&e.amount>=2)pw20ImpactBass(e.kind==='death'?'death':'heavy');if(pw20LifeKinds.has(e.kind))pw20LifeSound(e.kind)};
 }

/* PW20 Alpha4: approved presentation, no changes to server rules or timing. */
 const pw20A4=(()=>{
 const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)},tau=Math.PI*2;
 const rnd=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a)};
 const profiles={
 wei:{color:'#70baff',light:'#e0f8ff',dark:'#173c72',contact:.42,ms:1950},
 shu:{color:'#88d6a3',light:'#e7ffd9',dark:'#174a36',contact:.42,ms:1950},
 wu:{color:'#ff8155',light:'#fff0a4',dark:'#772b19',contact:.42,ms:1950},
 qun:{color:'#bb98fb',light:'#f8e6ff',dark:'#49276d',contact:.42,ms:1950},
 awaken:{color:'#ff984a',light:'#fff2ae',dark:'#852b15',contact:.52,ms:3400}};
 const faction={'魏':'wei','蜀':'shu','吳':'wu','群':'qun'};
 const sun=new Image();sun.src='/sgs/hero15/sunce-portrait.webp';
 const fgCache=new WeakMap();
 function alpha4Art(ctx,c,a,t,contact,key,p,compact){
 const {x,y,r}=a,awaken=key==='awaken',after=t>=contact,u=clamp((t-contact)/(1-contact)),charge=clamp(t/contact),fade=Math.pow(1-u,1.25),envelope=clamp(t/.10)*clamp((1-t)/.20);
 ctx.save();
 try{
  ctx.translate(x,y);
  const color=p.color,light=p.light,rad=r*(awaken?3.25:2.6);
  const halo=ctx.createRadialGradient(0,0,0,0,0,rad);halo.addColorStop(0,light+'b0');halo.addColorStop(.24,color+'77');halo.addColorStop(1,color+'00');
  ctx.globalAlpha=after?fade*(awaken?.45:.26):(.12+charge*.12)*envelope;ctx.fillStyle=halo;ctx.beginPath();ctx.arc(0,0,rad,0,tau);ctx.fill();
  // Gather energy inwards before the reveal.
  const count=compact?14:30;
  for(let i=0;i<count;i++){
   const angle=i*2.39996+t*(key==='shu'?-2.5:1.8),travel=after?(.70+u*(1.1+(i%6)*.20)):(2.25-charge*1.35),rr=r*travel;
   const xx=Math.cos(angle)*rr,yy=Math.sin(angle)*rr*.72-(key==='wu'||awaken?r*u*.36:0),z=Math.max(1.2,r*(.027+(i%4)*.015));
   ctx.save();ctx.translate(xx,yy);ctx.rotate(angle+(after?u*2:0));ctx.globalAlpha=envelope*(after?fade:.65+charge*.20);ctx.fillStyle=i%4?color:light;ctx.beginPath();ctx.moveTo(-z*1.9,-z*.3);ctx.lineTo(z*1.5,0);ctx.lineTo(0,z);ctx.closePath();ctx.fill();ctx.restore();
  }
  // Layered energy circles, only one continuous envelope (not a strobe).
  for(let i=0;i<(awaken?4:3);i++){
   const q=after?clamp((u-i*.055)/(1-i*.055)):charge;if(after&&u<i*.055)continue;
   const rr=r*(after?(.50+q*(awaken?2.40:1.80)):(1.55-i*.22-charge*.28));
   ctx.save();ctx.rotate(i*.14+t*.5);ctx.globalAlpha=after?Math.pow(1-q,1.45)*.86:envelope*(.28+i*.15);ctx.strokeStyle=color;ctx.lineWidth=compact?3:6;ctx.beginPath();ctx.ellipse(0,0,rr,rr*.64,0,0,tau);ctx.stroke();
   ctx.strokeStyle=light;ctx.lineWidth=compact?1.2:2.2;ctx.stroke();ctx.restore()
  }
  if(key==='wei'){
   // Metallic diagonal blade-lines and electric arcs.
   for(let i=0;i<(compact?6:10);i++){
    const a=i*tau/(compact?6:10)+t*.55,b=r*(.5+charge*.3),d=r*(after?1.1+u*.85:1.8);
    ctx.save();ctx.rotate(a);ctx.beginPath();ctx.moveTo(b,0);ctx.lineTo(d*.62,-r*.11);ctx.lineTo(d*.75,r*.15);ctx.lineTo(d,0);
    ctx.globalAlpha=envelope*(after?fade:.48);ctx.strokeStyle=color;ctx.lineWidth=compact?5:9;ctx.stroke();ctx.strokeStyle=light;ctx.lineWidth=compact?1.4:2.7;ctx.stroke();ctx.restore()
   }
  }else if(key==='shu'){
   // Curling green wind trails, like a sweeping spear formation.
   for(const sign of [-1,1])for(let j=0;j<4;j++){
    ctx.save();ctx.scale(sign,1);ctx.globalAlpha=envelope*(after?fade:charge)*(.82-j*.12);ctx.strokeStyle=j%2?light:color;ctx.lineWidth=(compact?3:5)-j*.55;ctx.beginPath();ctx.moveTo(-r*.12,r*.52);ctx.bezierCurveTo(r*(1.85+j*.12),r*(.9-j*.18),r*(1.45+j*.16),-r*(.8+j*.12),r*.58,-r*(1.34+j*.11));ctx.stroke();ctx.restore()
   }
  }else if(key==='wu'||awaken){
   // Orange-red flame silhouette and, on awakening, gold phoenix wing arcs.
   const f=after?fade:charge;
   for(const sign of [-1,1]){
    ctx.save();ctx.scale(sign,1);
    const layers=awaken?9:5;
    for(let j=0;j<layers;j++){
     const v=j/layers,spread=awaken?2.45:1.66;
     ctx.globalAlpha=envelope*f*(.89-v*.60);
     ctx.strokeStyle=j%3===0?light:color;ctx.lineWidth=Math.max(1.3,r*(awaken?.075:.065)*(1-v*.50));
     ctx.beginPath();ctx.moveTo(r*.1,r*.74);ctx.bezierCurveTo(r*(.57+v*.5),r*(.08-v*.22),r*(spread-v*.47),-r*(.18+v*.60),r*(spread*.87-v*.25),-r*(.82+v*.63));ctx.stroke();
    }
    ctx.restore();
   }
   if(awaken&&after){
    const ray=ctx.createLinearGradient(-r*.4,0,r*.4,0);ray.addColorStop(0,'#fff1a800');ray.addColorStop(.5,'#fff1a8');ray.addColorStop(1,'#fff1a800');
    ctx.globalAlpha=fade*.34*Math.min(1,u/.07+.20);ctx.fillStyle=ray;ctx.fillRect(-r*.4,-r*2.75,r*.8,r*4.0);
    // Two arcing fire coronas above the portrait.
    for(let j=0;j<2;j++){ctx.strokeStyle=j?light:color;ctx.globalAlpha=fade*.86;ctx.lineWidth=compact?2:4;ctx.beginPath();ctx.ellipse(0,-r*.85,r*(1.08+j*.14),r*.34,0,Math.PI*.08,Math.PI*.92,true);ctx.stroke()}
   }
  }else if(key==='qun'){
   // Purple dust, angular halberd-like shards and broken rings.
   for(let i=0;i<6;i++){
    const a=i*tau/6+t*.4,rr=r*(.88+(after?u*.64:charge*.20));
    ctx.save();ctx.rotate(a);ctx.globalAlpha=envelope*(after?fade:charge)*.8;ctx.fillStyle=i%2?light:color;ctx.beginPath();ctx.moveTo(rr,-r*.12);ctx.lineTo(rr+r*.6,-r*.35);ctx.lineTo(rr+r*.35,r*.08);ctx.closePath();ctx.fill();ctx.restore()
   }
  }
  c.dataset.alpha4=after?'impact':'gather';c.dataset.mode=key;
 }finally{ctx.restore()}
}
function deluxeArt(back,ctx,c,a,t,contact,key,p,compact,w,h){
 const {x,y,r}=a,awaken=key==='awaken',after=t>=contact,u=clamp((t-contact)/(1-contact)),charge=clamp(t/contact),open=after?smooth(u/.20):0,fade=after?Math.pow(1-u,.88):0;
 const color=p.color,light=p.light,spread=awaken?Math.min(w*.47,r*4.4):Math.min(w*.40,r*3.35);
 const darkAlpha=after?fade*.50:charge*.28;
 back.save();back.translate(x,y);
 try{
  // Broad atmospheric pools instead of a fullscreen color flash.
  const rad=Math.max(spread,r*2),fog=back.createRadialGradient(0,0,r*.12,0,0,rad);
  fog.addColorStop(0,light+'44');fog.addColorStop(.32,color+'68');fog.addColorStop(.65,p.dark+'55');fog.addColorStop(1,color+'00');
  back.globalAlpha=darkAlpha;back.fillStyle=fog;back.fillRect(-w,-h,w*2,h*2);
  // Rays from behind the hero open like a stage spotlight, local in alpha.
  const rays=compact?10:20;
  for(let i=0;i<rays;i++){const theta=i*Math.PI*2/rays+t*(key==='shu'?-.30:.18),leng=rad*(.62+rnd(i+5)*.40),half=.023+rnd(i+73)*.036;
   back.globalAlpha=(after?fade*.23:charge*.075)*(i%3?1:.7);back.fillStyle=i%4?color:light;back.beginPath();back.moveTo(0,0);back.lineTo(Math.cos(theta-half)*leng,Math.sin(theta-half)*leng);back.lineTo(Math.cos(theta+half)*leng,Math.sin(theta+half)*leng);back.closePath();back.fill();
  }
  if(awaken){
   // Tapered layered fire feathers, emerging from a true wing-shaped silhouette.
   const wing=(sign)=>{
    back.save();back.scale(sign,1);
    const n=compact?15:24,extent=spread*(.22+open*.78),strength=(after?fade:charge*.28),sweep=(after?open:charge*.20);
    for(let i=n-1;i>=0;i--){
     const v=i/(n-1),tx=extent*(.50+.48*Math.sin(v*Math.PI*.77)),ty=r*(.71-v*2.55)*(.45+sweep*.70),sx=r*(.12+.42*v),sy=r*(.58-v*.73),width=r*(.045+.12*(1-v));
     const g=back.createLinearGradient(sx,sy,tx,ty);g.addColorStop(0,'#fff5cf');g.addColorStop(.27,'#ffcc72');g.addColorStop(.62,'#fa702f');g.addColorStop(1,'#d7481200');
     back.globalAlpha=strength*(.70+v*.25);back.fillStyle=g;back.beginPath();back.moveTo(sx,sy);back.bezierCurveTo(extent*.38,sy-r*.24,tx*.74,ty-width,tx,ty);back.bezierCurveTo(tx*.77,ty+width*1.8,extent*.28,sy+width*2,sx,sy);back.fill();
     back.globalAlpha=strength*.60;back.strokeStyle=i%3===0?'#fff5c4':'#ffb05e';back.lineWidth=compact?1.1:1.9;back.beginPath();back.moveTo(sx,sy);back.quadraticCurveTo(extent*.46,sy-r*.38,tx,ty);back.stroke();
    }
    // The leading rim forms the two recognizable, rising phoenix wings.
    back.globalAlpha=strength*.88;back.strokeStyle='#ffdd8a';back.lineWidth=compact?2.6:5;back.beginPath();back.moveTo(r*.15,r*.56);back.bezierCurveTo(extent*.48,r*.34,extent*.79,-r*.42,extent*.96,-r*1.52);back.stroke();
    back.restore();
   };
   wing(-1);wing(1);
   // Monumental vertical flame column.
   const col=back.createLinearGradient(-r*.70,0,r*.70,0);col.addColorStop(0,'#f46f2200');col.addColorStop(.28,'#ff8f4055');col.addColorStop(.50,'#fff4bf');col.addColorStop(.72,'#ff99445a');col.addColorStop(1,'#f46f2200');
   back.globalAlpha=after?fade*.48*(.3+open*.7):charge*.13;back.fillStyle=col;back.fillRect(-r*.70,-h/2,r*1.4,h);
   // Rolling embers and long rising flame ribbons across the wings.
   const n=compact?25:54;
   for(let i=0;i<n;i++){
    const sign=i%2?1:-1,life=(t*(.65+rnd(i+41)*.6)+rnd(i+110))%1,px=sign*(r*.45+spread*rnd(i+71)*.72),py=r*(1.23-life*2.65),rr=1+rnd(i+28)*(compact?3.5:6);
    back.globalAlpha=(after?fade:.28*charge)*Math.sin(Math.PI*life)*(.45+rnd(i+20)*.5);back.fillStyle=i%5===0?light:color;back.beginPath();back.ellipse(px,py,rr*.55,rr*1.7,-sign*.35,0,tau);back.fill();
   }
  }else{
   // Distinct faction silhouettes expand far beyond the original ring.
   const n=compact?9:17;
   for(let i=0;i<n;i++){
    const z=i*tau/n+t*(key==='shu'?-1.05:.45),rr=r*(.5+(after?open:charge*.26)*1.6),end=spread*(.65+rnd(i+5)*.34),alpha=(after?fade:.25*charge)*(.60+rnd(i+10)*.4);
    back.save();back.rotate(z);back.globalAlpha=alpha;
    const g=back.createLinearGradient(rr,0,end,0);g.addColorStop(0,light+'00');g.addColorStop(.38,color+'bb');g.addColorStop(.76,light+'be');g.addColorStop(1,color+'00');back.fillStyle=g;back.strokeStyle=light;
    if(key==='wei'){
     back.beginPath();back.moveTo(rr,-r*.04);back.lineTo(end*.64,-r*.19);back.lineTo(end*.60,r*.08);back.lineTo(end,0);back.lineTo(end*.72,r*.16);back.lineTo(rr,r*.04);back.closePath();back.fill()
    }else if(key==='shu'){
     back.lineWidth=compact?3:5;back.beginPath();back.moveTo(rr,0);back.bezierCurveTo(end*.5,-r*.4,end*.83,-r*.78,end,-r*.20);back.stroke()
    }else if(key==='wu'){
     back.beginPath();back.moveTo(rr,0);back.bezierCurveTo(end*.6,-r*.26,end*.72,r*.14,end,-r*.30);back.bezierCurveTo(end*.76,r*.20,end*.4,r*.36,rr,0);back.fill()
    }else{
     back.beginPath();back.moveTo(rr,-r*.04);back.lineTo(end*.78,-r*.23);back.lineTo(end,0);back.lineTo(end*.67,r*.12);back.closePath();back.fill()
    }
    back.restore()
   }
  }
 }finally{back.restore()}
 if(!after)return;
 ctx.save();ctx.translate(x,y);
 try{
  // Shockwaves spread across the arena at distinct speeds and heights.
  for(let j=0;j<(awaken?4:3);j++){
   if(u<j*.055)continue;const v=clamp((u-j*.055)/(1-j*.055)),rr=r*.42+spread*v,alpha=Math.pow(1-v,1.4);
   ctx.globalAlpha=alpha*.67;ctx.strokeStyle=color;ctx.lineWidth=Math.max(1, (compact?7:13)*(1-v));ctx.beginPath();ctx.ellipse(0,r*.30,rr,rr*.61,0,0,tau);ctx.stroke();
   ctx.globalAlpha=alpha*.9;ctx.strokeStyle=light;ctx.lineWidth=compact?1.3:2.6;ctx.stroke()
  }
  const n=compact?18:42;
  for(let i=0;i<n;i++){
   const z=i*2.39996+u*.3,rr=r*.55+u*spread*(.65+rnd(i+4)*.55),xx=Math.cos(z)*rr,yy=Math.sin(z)*rr*.75-r*u*.4;
   ctx.globalAlpha=fade*(.5+rnd(i+38)*.5);ctx.strokeStyle=i%5?color:light;ctx.lineWidth=1+rnd(i+90)*(compact?1.6:2.4);ctx.lineCap='round';
   ctx.beginPath();ctx.moveTo(xx,yy);ctx.lineTo(xx-Math.cos(z)*(9+rnd(i+44)*r*.24),yy-Math.sin(z)*(9+rnd(i+44)*r*.24));ctx.stroke()
  }
 }finally{ctx.restore()}
 c.dataset.deluxe=key;
}

 function draw(ctx,w,h,key,t,name,img,compact){
  const c=ctx.canvas,p=profiles[key];if(!p)return;
  ctx.clearRect(0,0,w,h);if(t>=1)return;
  const x=w*.5,y=h*.48,r=Math.max(25,Math.min(compact?66:108,w*.16,h*.18));
  const a={x,y,r};
  let f=fgCache.get(c);if(!f){f=document.createElement('canvas');fgCache.set(c,f)}
  if(f.width!==Math.ceil(w)||f.height!==Math.ceil(h)){f.width=Math.ceil(w);f.height=Math.ceil(h)}
  const fx=f.getContext('2d');fx.clearRect(0,0,w,h);
  const fade=clamp((1-t)/.17)*clamp(t/.08);
  ctx.save();ctx.globalAlpha=fade*.67;ctx.fillStyle='#090e15';ctx.fillRect(0,0,w,h);ctx.restore();
  deluxeArt(ctx,fx,c,a,t,p.contact,key,p,compact,w,h);
  const u=clamp((t-p.contact)/(1-p.contact)),scale=t<p.contact?.86+.14*smooth(t/p.contact):1+.12*Math.exp(-u*6)*Math.sin(Math.PI*Math.min(1,u*6));
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
  ctx.globalAlpha=fade;
  const iw=r*1.55,ih=r*2.1;
  if(img?.complete&&img.naturalWidth){
   ctx.save();ctx.beginPath();ctx.rect(-iw/2,-ih/2,iw,ih);ctx.clip();
   const k=Math.max(iw/img.naturalWidth,ih/img.naturalHeight),sw=iw/k,sh=ih/k;
   ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)*.26,sw,sh,-iw/2,-ih/2,iw,ih);ctx.restore();
   ctx.strokeStyle=p.light;ctx.lineWidth=2;ctx.strokeRect(-iw/2,-ih/2,iw,ih);
  }
  ctx.textAlign='center';ctx.font='900 '+Math.round(r*.32)+'px system-ui';ctx.fillStyle=p.light;ctx.shadowColor='#000';ctx.shadowBlur=6;
  ctx.fillText(name||'孫策',0,ih/2+r*.36);ctx.restore();
  ctx.drawImage(f,0,0,w,h);alpha4Art(ctx,c,a,t,p.contact,key,p,compact);
  ctx.save();ctx.globalAlpha=fade;ctx.textAlign='center';ctx.font='900 '+Math.round(Math.min(38,r*.42))+'px system-ui';ctx.fillStyle=p.light;ctx.shadowColor=p.color;ctx.shadowBlur=12;
  ctx.fillText(key==='awaken'?(t<p.contact?'霸王之氣':'霸王覺醒'):'武將登場',x,Math.max(34,y-r*1.48));
  // No demo HP values: actual attributes are rendered by the existing game UI.
  ctx.restore();
 }
 function synth(key,audio,group){
  const start=audio.currentTime,p=profiles[key];
  function tone(at,from,to,level,len,type='sine',attack=.014){
 const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(from,at);o.frequency.exponentialRampToValueAtTime(to,at+len);
 g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(level,at+Math.min(attack,len*.3));g.gain.exponentialRampToValueAtTime(.0001,at+len);
 o.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[g])){o.start(at);o.stop(at+len+.01)}
}
function noiseBurst(at,duration,level,from,to){
 const rate=24000,b=audio.createBuffer(1,Math.ceil(rate*duration),rate),v=b.getChannelData(0);let seed=51783,low=0;
 for(let i=0;i<v.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const n=seed/2147483648-1,t=i/rate,u=t/duration;low+=.12*(n-low);v[i]=Math.tanh((n-low*.5)*Math.sin(Math.PI*u)**.9)}
 const o=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();o.buffer=b;f.type='bandpass';f.Q.value=.72;f.frequency.setValueAtTime(from,at);f.frequency.exponentialRampToValueAtTime(to,at+duration);g.gain.value=level;o.connect(f);f.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[f,g]))o.start(at)
}
// Original synth foley, independent of any soundtrack.
function alpha4Sound(key,phase,offset){
 const at=start+offset,awaken=key==='awaken';
 if(phase==='gather'){
  noiseBurst(at,awaken?.78:.43,.085,key==='wei'?1600:350,awaken?1850:850);
  tone(at,awaken?66:92,awaken?155:120,awaken?.10:.07,awaken?.75:.40,'sine',.075);
  if(awaken){tone(at+.18,110,220,.055,.55,'triangle',.065);tone(at+.33,220,440,.045,.38,'sine',.07)}
  return;
 }
 const voices={
  wei:[[0,110,49,.18,.33],[.015,860,420,.075,.31],[.08,1430,945,.046,.40]],
  shu:[[0,130,57,.14,.30],[.04,438,705,.075,.42],[.15,658,987,.045,.38]],
  wu:[[0,114,45,.19,.36],[.04,285,118,.085,.28],[.16,560,230,.045,.33]],
  qun:[[0,88,39,.19,.38],[.026,510,160,.07,.39],[.14,215,105,.07,.42]],
  awaken:[[0,130,40,.23,.43],[.035,245,72,.13,.31],[.15,100,43,.16,.37],[.04,392,392,.08,.72],[.13,588,589,.07,.68],[.23,785,790,.07,.65],[.32,1176,1180,.055,.52]]
 };
 for(const [o,f,to,l,d] of voices[key])tone(at+o,f,to,l,d,f>250?'triangle':'sine');
 noiseBurst(at+.002,awaken?.48:.25,awaken?.25:.14,key==='wei'?4900:1900,key==='qun'?250:490);
}
function deluxeSound(key,phase,offset){
 const at=start+offset,awaken=key==='awaken';
 if(phase==='gather'){
  noiseBurst(at,awaken?1.02:.51,.11,key==='wei'?430:260,awaken?2600:1200);
  tone(at,awaken?48:65,awaken?100:88,awaken?.12:.075,awaken?1:.45,'sine',.085);
  if(awaken){tone(at+.15,92,54,.11,.29);tone(at+.48,112,52,.13,.30);noiseBurst(at+.4,.46,.08,560,2200)}
  return;
 }
 // Large initial impact plus a delayed, lower shockwave and resonant tail.
 const level=awaken?1:.65;
 for(const [offset,from,to,vol,dur] of [[0,142,38,.21,.44],[.025,720,110,.08,.23],[.13,90,37,.15,.40],[.28,115,43,.11,.38]]){
  tone(at+offset,from,to,vol*level,dur,'sine',.008)
 }
 noiseBurst(at,.36,awaken?.24:.14,awaken?2700:1900,400);noiseBurst(at+.14,.43,awaken?.12:.075,440,200);
 if(awaken){tone(at+.10,392,390,.075,.90,'triangle',.025);tone(at+.20,588,586,.06,.80,'sine',.03);tone(at+.31,784,779,.048,.72,'sine',.04)}
}

  alpha4Sound(key,'gather',.06);deluxeSound(key,'gather',.06);
  alpha4Sound(key,'impact',p.contact*p.ms/1000);deluxeSound(key,'impact',p.contact*p.ms/1000);
 }
 let snapshot=null,active=null,played=0;
 const motion=()=>effectsEnabled&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 const allowed=()=>!document.hidden&&sgsRc1MayPresent()&&!sgsRc1Rebase&&!sgs177Focus()&&document.body.classList.contains('battle')&&previousBattle?.started&&!previousBattle?.winner&&(!window.PWSgs135?.compact()||!['chat','log'].includes(document.body.dataset.sgs135Tab));
 function cancel(stopAudio=true){if(!active)return;cancelAnimationFrame(active.raf);active.canvas?.remove();if(stopAudio&&active.group)sgs172Cancel(active.group);active=null}
 function play(key,player){
  if(!allowed())return false;cancel();const p=profiles[key];if(!p)return false;
  const im=document.getElementById('seat-'+player.id)?.querySelector('img.heroPortrait');
  let group=null;if(sgs172CanSound()){group=sgs172Begin('武將登場 '+player.hero,2,p.ms/1000);if(group)try{synth(key,audio,group);sgs172Seal(group)}catch(e){sgs172Cancel(group);group=null}}
  if(!motion()&&!group)return false;
  const canvas=motion()?document.createElement('canvas'):null,w=innerWidth,h=innerHeight,compact=w<820||h<540;
  let ctx=null;if(canvas){canvas.className='pw20A4Intro';canvas.dataset.faction=key;canvas.setAttribute('aria-hidden','true');canvas.width=w;canvas.height=h;document.body.append(canvas);ctx=canvas.getContext('2d')}
  const state={canvas,group,raf:0};active=state;played++;const start=performance.now();let last=-Infinity;
  const frame=now=>{if(active!==state)return;if(!allowed()||(!motion()&&canvas)||innerWidth!==w||innerHeight!==h){cancel();return}
   const t=clamp((now-start)/p.ms);if(ctx&&(now-last>=32||t>=1)){draw(ctx,w,h,key,t,player.hero,im,compact);last=now}if(t>=1)cancel(false);else state.raf=requestAnimationFrame(frame)};
  state.raf=requestAnimationFrame(frame);return true
 }
 function sync(v,silent){
  const player=v?.players?.find(q=>q.id===v.me),phase=v?.phase,ready=!!v?.started&&!v.winner&&!['lord','select','dealt'].includes(phase)&&!!player?.hero;
  const current=v?{code:v.code,matchId:v.matchId,ready,started:v.started}:null,old=snapshot;snapshot=current;
  if(!current||!v.started||v.winner||silent){cancel();return}
  if(!old||old.code!==current.code)return;
  // Only a witnessed transition into battle; reconnecting midgame never replays an intro.
  if(ready&&!old.ready&&(!old.started||old.matchId===current.matchId))play(faction[player.faction],player)
 }
 if(typeof PW15FX!=='undefined'){
  const p=PW15FX.profiles['霸王覺醒'];p.ms=3400;p.desc='巨大金焰光翼、火羽、光柱與全場震波';
  const oldRender=PW15FX.render,oldSynth=PW15FX.synth;
  PW15FX.render=function(c,w,h,e,t,A,targets,compact){
   if(e.name!=='霸王覺醒')return oldRender(c,w,h,e,t,A,targets,compact);
   return draw(c,w,h,'awaken',t,'孫策',sun,compact)
  };
  PW15FX.synth=function(e,ctx,group,...rest){if(e.name!=='霸王覺醒')return oldSynth(e,ctx,group,...rest);cancel();synth('awaken',ctx,group);sgs172Seal(group)};
 }
 window.addEventListener('resize',()=>cancel(),{passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
 return {sync,cancel,stats:()=>({played,active:!!active})};
 })();
 window.PW20A4=pw20A4;

/* PW20 Alpha 5: approved original presentation. Authoritative public state only. */
 const pw20A5=(()=>{
 const tau=Math.PI*2,clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)},ease=x=>1-(1-clamp(x))**3;
 const rnd=i=>{let x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)};
 const modes={
 death:{title:'武將陣亡',duration:2650,impact:.29,color:'#fd7964',light:'#ffe4af',desc:'碎卡、飛散灰燼、低沉落地'},
 lord:{title:'主公陣亡',duration:3800,impact:.36,color:'#ff9a4a',light:'#fff1bc',desc:'王印破裂、全場金焰震波、旗幟墜落'},
 final:{title:'最後一擊',duration:3750,impact:.50,color:'#ff935c',light:'#fff1c4',desc:'蓄力、疾衝、巨型斬擊、爆震、方向性擊飛'},
 win:{title:'勝利',duration:3700,impact:.40,color:'#e9b95d',light:'#fff4ba',desc:'金色光柱、戰旗升起、金粉迴旋'},
 lose:{title:'敗北',duration:3300,impact:.42,color:'#7a8ca7',light:'#d9e2ed',desc:'戰火熄滅、斷刃與殘兵、冷色暗幕、餘燼消散'}};

 let c=null,show={},players=new Map(),match='',active=null,played=0,cueCount=0;
 const cache=new Map(),groups=new Set();
 function portrait(name){
  if(show.source?.hero===name&&show.source.image?.naturalWidth)return show.source.image;
  if(show.target?.hero===name&&show.target.image?.naturalWidth)return show.target.image;
  return cache.get(name);
 }
 function remember(p){
  if(!p?.hero)return p;const im=document.getElementById('seat-'+p.id)?.querySelector('img.heroPortrait');
  if(im?.naturalWidth){cache.set(p.hero,im);return {...p,image:im}}
  // Existing platform artwork registry is available in lobby/result pages.
  let url=null;try{if(typeof portraits!=='undefined')url=portraits[p.hero]}catch{}
  if(url&&!cache.has(p.hero)){const img=new Image();img.src=url;cache.set(p.hero,img)}
  return {...p,image:cache.get(p.hero)};
 }
 function update(v){
  const k=JSON.stringify([v?.code,v?.matchId]);if(k!==match||!v?.started){cancel();cache.clear();match=k}
  players=new Map((v?.players||[]).map(p=>[p.id,remember(p)]));
  if(!v?.winner&&active)cancel();
 }
 function role(id){return players.get(id)?.role}
 function deathMode(id){return role(id)==='主公'?'lord':'death'}
 function grad(x,y,r,col){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');return g}
function background(w,h,p,energy=0,loss=false){let g=c.createRadialGradient(w*.5,h*.4,0,w*.5,h*.42,Math.max(w,h)*.72);g.addColorStop(0,loss?'#263244':'#253949');g.addColorStop(.56,'#111f2c');g.addColorStop(1,'#070b14');c.fillStyle=g;c.fillRect(0,0,w,h);c.save();c.strokeStyle='#b1aa8520';c.lineWidth=1;for(let i=-10;i<=10;i++){c.beginPath();c.moveTo(w*.5+i*20,h*.58);c.lineTo(w*.5+i*w*.13,h);c.stroke()}for(let i=0;i<6;i++){let y=h*.64+h*.36*(i/6)**1.6;c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke()}c.globalAlpha=.6;c.strokeStyle='#bcaa6640';c.beginPath();c.ellipse(w*.5,h*.79,w*.38,h*.125,0,0,tau);c.stroke();c.restore();if(energy){c.fillStyle=grad(w*.5,h*.45,w*.48,p.color+'55');c.globalAlpha=energy;c.fillRect(0,0,w,h);c.globalAlpha=1}}
function drawImageCover(im,x,y,w,h){if(!im?.complete||!im.naturalWidth){c.fillStyle='#283848';c.fillRect(x,y,w,h);return}let f=Math.max(w/im.naturalWidth,h/im.naturalHeight),sw=w/f,sh=h/f;c.drawImage(im,(im.naturalWidth-sw)*.5,(im.naturalHeight-sh)*.23,sw,sh,x,y,w,h)}
function card(name,x,y,w,h,alpha=1,angle=0,glow='#e3bb71',scale=1,dead=false){c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);c.globalAlpha=alpha;c.shadowColor=glow+'80';c.shadowBlur=17;c.fillStyle='#0a111c';c.fillRect(-w/2-3,-h/2-3,w+6,h+6);c.shadowBlur=0;c.save();c.beginPath();c.rect(-w/2,-h/2,w,h);c.clip();if(dead)c.filter='grayscale(1) brightness(.55)';drawImageCover(portrait(name),-w/2,-h/2,w,h);c.restore();c.strokeStyle=glow;c.lineWidth=2;c.strokeRect(-w/2,-h/2,w,h);c.fillStyle='#0b121fdd';c.fillRect(-w/2,h/2-28,w,28);c.fillStyle='#f3dfb4';c.textAlign='center';c.font='bold '+Math.max(14,w*.115)+'px system-ui';c.fillText(name,0,h/2-8);c.restore()}
function text(title,sub,w,h,p,alpha=1){c.save();c.globalAlpha=alpha;c.textAlign='center';c.shadowColor=p.color;c.shadowBlur=16;c.fillStyle=p.light;c.font='900 '+Math.min(48,Math.max(27,w*.065))+'px system-ui';c.fillText(title,w*.5,h*.16);c.shadowBlur=0;c.font='600 '+Math.min(15,Math.max(12,w*.032))+'px system-ui';c.fillStyle='#e1d5be';c.fillText(sub,w*.5,h*.22);c.restore()}
function rings(x,y,R,u,p,small,n=3){for(let j=0;j<n;j++){let v=clamp((u-j*.06)/(1-j*.06));if(u<j*.06)continue;let r=R*(.15+v*.9),a=(1-v)**1.8;c.save();c.globalAlpha=a*.8;c.strokeStyle=p.color;c.lineWidth=small?4:9;c.beginPath();c.ellipse(x,y,r,r*.58,0,0,tau);c.stroke();c.strokeStyle=p.light;c.lineWidth=1.6;c.stroke();c.restore()}}
function sparks(x,y,R,u,p,small,n=65,ash=false){let N=small?Math.floor(n*.48):n;for(let i=0;i<N;i++){let a=i*2.39996,spd=.25+rnd(i+45)*.8,rr=R*spd*ease(u),xx=x+Math.cos(a)*rr,yy=y+Math.sin(a)*rr*.62+(ash?u*u*R*.36: -u*R*.2),length=(5+rnd(i+14)*20)*(1-u);c.save();c.globalAlpha=(1-u)**1.05*(.4+rnd(i+11)*.6);c.strokeStyle=i%4===0?p.light:p.color;c.lineWidth=i%5?1.4:2.7;c.beginPath();c.moveTo(xx,yy);c.lineTo(xx-Math.cos(a)*length,yy-Math.sin(a)*length);c.stroke();c.restore()}}
function shards(name,x,y,w,h,u,p,small){let nx=small?4:6,ny=5;const N=nx*ny*2;for(let i=0;i<N;i++){let k=i>>1,col=k%nx,row=Math.floor(k/nx),a=-w/2+col*w/nx,b=-h/2+row*h/ny,d=w/nx,e=h/ny,px=a+d/2,py=b+e/2,ang=Math.atan2(py,px)+.15*(rnd(i+3)-.5),dist=(50+rnd(i+8)*140)*ease(u);c.save();c.translate(x+px+Math.cos(ang)*dist,y+py+Math.sin(ang)*dist+u*u*75);c.rotate((rnd(i+29)-.5)*u*5);c.globalAlpha=(1-u)**1.1;c.beginPath();if(i%2){c.moveTo(-d/2,-e/2);c.lineTo(d/2,e/2);c.lineTo(-d/2,e/2)}else{c.moveTo(-d/2,-e/2);c.lineTo(d/2,-e/2);c.lineTo(d/2,e/2)}c.closePath();c.save();c.clip();drawImageCover(portrait(name),-w/2-px,-h/2-py,w,h);c.restore();c.strokeStyle=p.color;c.lineWidth=1.2;c.stroke();c.restore()}}
function flag(x,y,w,h,p,raise,broken=false,u=0){c.save();c.translate(x,y+(1-raise)*h*.5);c.rotate(broken?u*.28:0);c.globalAlpha=broken?1-u*.75:raise;c.strokeStyle='#8c7144';c.lineWidth=5;c.beginPath();c.moveTo(-w*.5,-h*.6);c.lineTo(-w*.5,h*.65);c.stroke();c.fillStyle='#f1c66c';c.beginPath();c.moveTo(-w*.5,-h*.72);c.lineTo(-w*.5-7,-h*.58);c.lineTo(-w*.5+7,-h*.58);c.closePath();c.fill();let g=c.createLinearGradient(-w/2,0,w/2,h);g.addColorStop(0,broken?'#31404f':'#7a3e23');g.addColorStop(.5,broken?'#526173':'#a06b2a');g.addColorStop(1,broken?'#171c27':'#3f231f');c.fillStyle=g;c.strokeStyle=p.color;c.lineWidth=2;c.beginPath();c.moveTo(-w/2,-h*.54);c.bezierCurveTo(-w*.05,-h*.70,w*.10,-h*.38,w*.5,-h*.56);if(broken){c.lineTo(w*.35,-h*.05);c.lineTo(w*.11,-h*.25);c.lineTo(w*.02,h*.06);c.lineTo(-w*.20,-h*.05)}else{c.lineTo(w*.44,h*.43);c.quadraticCurveTo(0,h*.28,-w*.5,h*.46)}c.closePath();c.fill();c.stroke();c.fillStyle=p.light;c.textAlign='center';c.font='900 '+Math.min(w*.42,55)+'px serif';c.fillText(broken?'敗':'勝',-w*.03,0);c.restore()}
function beams(x,y,R,h,p,a,small){c.save();c.translate(x,y);for(let i=0;i<(small?12:24);i++){let z=i*tau/(small?12:24),rr=R*(.7+rnd(i)*.4),half=.025+rnd(i+40)*.05;c.globalAlpha=a*(.12+rnd(i+8)*.15);c.fillStyle=i%3?p.color:p.light;c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(z-half)*rr,Math.sin(z-half)*rr);c.lineTo(Math.cos(z+half)*rr,Math.sin(z+half)*rr);c.closePath();c.fill()}let g=c.createLinearGradient(-R*.15,0,R*.15,0);g.addColorStop(0,p.color+'00');g.addColorStop(.5,p.light);g.addColorStop(1,p.color+'00');c.globalAlpha=a*.4;c.fillStyle=g;c.fillRect(-R*.15,-h/2,R*.3,h);c.restore()}
function slash(x,y,R,u,p){let a=(1-u)**2;c.save();c.translate(x,y);c.rotate(-.53);for(let j=0;j<3;j++){c.globalAlpha=a*(1-j*.18);c.strokeStyle=j? p.color:p.light;c.lineWidth=(j===0?9:18+j*8)*(1-u)+1;c.shadowColor=p.color;c.shadowBlur=j?15:4;c.beginPath();c.moveTo(-R*.7,-R*.13+j*8);c.quadraticCurveTo(0,-R*.08,R*.8,R*.16+j*8);c.stroke()}c.restore()}
function seal(x,y,R,u,p){c.save();c.translate(x,y);c.globalAlpha=(1-u)**1.4;c.scale(1+u*.8,1+u*.8);c.strokeStyle=p.light;c.lineWidth=3;c.shadowColor=p.color;c.shadowBlur=18;c.strokeRect(-R/2,-R/2,R,R);c.strokeRect(-R*.42,-R*.42,R*.84,R*.84);c.font='900 '+R*.57+'px serif';c.textAlign='center';c.fillStyle=p.light;c.fillText('主',0,R*.22);c.strokeStyle='#17131a';c.lineWidth=2;c.beginPath();c.moveTo(-R*.21,-R*.5);c.lineTo(-R*.04,-R*.12);c.lineTo(R*.13,-R*.03);c.lineTo(R*.02,R*.21);c.lineTo(R*.23,R*.50);c.stroke();c.restore()}

// A defeat has its own battlefield image, no victory flag or victory typography.
function defeatScene(w,h,p,t,hit,u,small){
 const x=w*.5,y=h*.57,r=Math.min(w*.35,h*.46);
 c.save();c.translate(x,y);
 const fade=hit?Math.max(.16,(1-u)*.65):.65;
 c.fillStyle=grad(0,0,r*1.3,'#63778b33');c.globalAlpha=fade;c.fillRect(-r*1.6,-r*1.2,r*3.2,r*2.4);
 c.globalAlpha=1;
 // Original broken steel silhouettes with a rough fractured edge.
 function weapon(dx,dy,angle,scale,broken){
  c.save();c.translate(dx,dy);c.rotate(angle);c.scale(scale,scale);
  const g=c.createLinearGradient(-r*.075,0,r*.075,0);g.addColorStop(0,'#192431');g.addColorStop(.44,'#95a2ae');g.addColorStop(.54,'#c0c7cd');g.addColorStop(1,'#293543');
  c.globalAlpha=fade*.95;c.fillStyle=g;c.strokeStyle='#21313d';c.lineWidth=1.5;
  c.beginPath();c.moveTo(-r*.055,r*.23);c.lineTo(-r*.045,-r*.68);
  if(broken){c.lineTo(r*.035,-r*.49);c.lineTo(-r*.018,-r*.40);c.lineTo(r*.053,-r*.24)}else{c.lineTo(0,-r*.85);c.lineTo(r*.05,-r*.67)}
  c.lineTo(r*.05,r*.23);c.closePath();c.fill();c.stroke();
  c.strokeStyle='#736858';c.lineWidth=r*.055;c.beginPath();c.moveTo(-r*.16,r*.22);c.lineTo(r*.16,r*.22);c.stroke();c.strokeStyle='#353b44';c.lineWidth=r*.07;c.beginPath();c.moveTo(0,r*.23);c.lineTo(0,r*.49);c.stroke();c.restore()
 }
 weapon(-r*.35,r*.12,-.95,1.0,true);weapon(r*.34,r*.10,.85,.9,true);
 // Ash and a single dying brazier-like glow; no flag or gold triumph rays.
 let a=hit?(1-u)**1.8:.7; c.globalAlpha=a*.8;c.fillStyle=grad(0,r*.34,r*.8,'#b04e2b66');c.fillRect(-r,-r*.12,r*2,r*1.03);
 for(let i=0;i<(small?19:44);i++){let life=(t*.62+rnd(i+19))%1,px=(rnd(i+71)-.5)*r*1.7,py=r*.48-life*r*1.25;c.globalAlpha=a*Math.sin(life*Math.PI)*(.35+rnd(i+18)*.6);c.fillStyle=i%4?'#b76845':'#dcb4a0';c.fillRect(px,py,1+rnd(i+22)*2,1.5+rnd(i+12)*3)}
 c.restore();
 if(hit){c.save();c.fillStyle='#050910';c.globalAlpha=.30*u;c.fillRect(0,0,w,h);c.restore()}
}
// Impact flare is concentrated at contact instead of a fullscreen flash.
function finisherArt(x,y,w,h,R,u,p,small,gentle){
 const f=(1-u)**1.8,blast=ease(u/.26),rad=Math.min(w*.72,R*1.65);
 c.save();c.globalAlpha=f*.92;c.fillStyle=grad(x,y,rad*.70,'#ff6d254d');c.fillRect(Math.max(0,x-rad),0,rad*2,h);c.restore();
 if(!gentle){
  // White-hot diagonal blade, broad orange-red plasma edge, crossing follow-through.
  for(const [j,angle] of [-.51,.66].entries()){
   const t=clamp((u-j*.07)/(1-j*.07));if(u<j*.07)continue;
   const f2=(1-t)**2,len=rad*(.60+.42*ease(t/.22));
   c.save();c.translate(x,y);c.rotate(angle);
   const g=c.createLinearGradient(-len,0,len,0);g.addColorStop(0,'#ff3b1200');g.addColorStop(.3,'#ff6e36');g.addColorStop(.52,'#fff0b2');g.addColorStop(.67,'#ffffff');g.addColorStop(1,'#ff7d2b00');
   c.fillStyle=g;c.globalAlpha=f2*.92;c.shadowColor='#ff5937';c.shadowBlur=small?14:28;
   c.beginPath();c.moveTo(-len,-len*.065);c.bezierCurveTo(-len*.2,-len*.17,len*.35,-len*.16,len,0);c.bezierCurveTo(len*.4,len*.09,-len*.1,len*.11,-len,-len*.065);c.closePath();c.fill();
   c.shadowBlur=0;c.strokeStyle='#fff8de';c.lineWidth=(small?3:6)*(1-t)+1;c.beginPath();c.moveTo(-len*.68,-len*.035);c.quadraticCurveTo(0,-len*.04,len*.81,0);c.stroke();c.restore()
  }
  // Radial splinters, long traces and shockwave from the defender.
  for(let i=0;i<(small?22:54);i++){let a=i*2.39996,dist=rad*(.10+blast*(.35+rnd(i+11)*.72)),xx=x+Math.cos(a)*dist,yy=y+Math.sin(a)*dist*.8,length=rad*(.04+rnd(i+80)*.13)*(1-u);c.save();c.globalAlpha=f*(.4+rnd(i+3)*.5);c.strokeStyle=i%3?'#ff793d':'#fff5c8';c.lineWidth=i%4?2:4;c.beginPath();c.moveTo(xx,yy);c.lineTo(xx-Math.cos(a)*length,yy-Math.sin(a)*length);c.stroke();c.restore()}
 }
 rings(x,y,rad,u,p,small,gentle?2:5);
 sparks(x,y,rad,u,p,small,gentle?40:140,true);
 // Branching ground fissure, beneath the affected hero.
 c.save();c.globalAlpha=f*.85;c.strokeStyle='#ff9349';c.lineWidth=small?1.8:3;c.shadowColor='#ff6b2b';c.shadowBlur=9;
 const gy=y+h*.23;
 for(let i=0;i<5;i++){const a=(i-2)*.35;let px=x,py=gy;c.beginPath();c.moveTo(px,py);for(let j=1;j<=4;j++){px=x+(i-2)*rad*.08*j+Math.sin(j*2.8+i)*rad*.06;py=gy+rad*.05*j+Math.cos(j+i)*rad*.03;c.lineTo(px,py)}c.stroke()}
 c.restore()
}
function frame(key,t,w,h,small,gentle=false){const p=modes[key],a=p.impact,hit=t>=a,u=clamp((t-a)/(1-a)),q=clamp(t/a),power=hit?(1-u)**1.3:q*.35;const x=w*.5,y=h*.53,cw=Math.min(w*.22,h*.35,174),ch=cw*1.42,R=Math.min(w*.48,h*.70);
 background(w,h,p,power*.65,key==='lose');
 c.save();if(hit&&!gentle&&(key==='final'||key==='lord'||key==='death')){let k=key==='death'?6:key==='final'?(small?11:23):12;let z=Math.sin(u*48)*(1-clamp(u/.31))**2;c.translate(z*k,z*k*.35)}
 if(key==='death'||key==='lord'){let hero=show.target?.hero||'武將';if(!hit){card(hero,x,y,cw,ch,1,0,p.color,1+.025*q);if(key==='lord')seal(x,y-ch*.3,cw*.6,.1,p)}else{shards(hero,x,y,cw,ch,gentle?u*.25:u,p,small);rings(x,y,R,gentle?u*.5:u,p,small,key==='lord'?4:2);sparks(x,y,R,u,p,small,key==='lord'?110:55,true);if(key==='lord'){beams(x,y,R,h,p,power,small);seal(x,y,cw*.95,u,p);flag(w*.77,h*.57,cw*.60,ch*.56,p,1,true,u)}}text(hit?p.title:key==='lord'?'王者將殞':'致命一擊',hit?(key==='lord'?'王印崩裂':'灰燼消散'):'',w,h,p)}
 else if(key==='final'){
 let sx=w*(small?.23:.21),tx=w*(small?.69:.68),scl=small?.85:1;
 // Brief contact hold followed by a powerful recoil; keep the defender visible at both widths.
 let v=hit?clamp((u-.045)/.955):0,charge=clamp(q/.54),dash=q<.54?0:smooth((q-.54)/.46);
 let returnU=hit?smooth((v-.30)/.70):0,attackX=sx+(tx-sx-cw*.50)*dash*(1-returnU);
 let recoil=hit?Math.sin(v*23)*Math.exp(-v*6):0,shove=hit?ease(v/.17)*(1-smooth((v-.55)/.45))*Math.min(w*.19,180):0,air=hit?Math.sin(Math.PI*clamp(v/.40))*Math.min(h*.12,65):0;
 if(gentle){attackX=sx;shove*=.15;recoil=0;air=0}
 if(!hit){
  c.save();c.globalAlpha=charge*.60;c.fillStyle=grad(attackX,y,cw*2.1,'#f29a3766');c.fillRect(attackX-2*cw,y-2*cw,4*cw,4*cw);c.restore();
  if(q>.54&&!gentle)for(let j=6;j>0;j--)card((show.source?.hero||'武將'),attackX-(tx-sx)*.042*j,y,cw*scl,ch*scl,.042*(7-j),-.10,'#ffb87d');
 }
 card((show.source?.hero||'武將'),attackX,y,cw*scl,ch*scl,1,-.12*dash*(1-returnU),'#bcdcff',1+.045*charge);
 const dx=Math.min(w-cw*scl*.52-5,tx+shove);
 if(hit&&!gentle&&v<.45)for(let j=3;j>0;j--)card((show.target?.hero||'武將'),dx-shove*.11*j,y-air*.7,cw*scl,ch*scl,.055*(4-j),.10*j,'#fd794b',1,true);
 card((show.target?.hero||'武將'),dx,y-air+recoil*15,cw*scl,ch*scl,1,recoil*.12+Math.min(.18,shove/w*.9),p.color,1,hit&&v>.65);
 if(hit){finisherArt(tx,y,w,h,R,v,p,small,gentle)}else if(q>.72)slash(attackX,y,R*.65,.17,p);
 text(hit?'終結一擊':q>.54?'疾衝破陣':'凝聚戰意',hit?'爆震・方向性擊飛':q>.54?'慢動作瞬間':'',w,h,p)
 }
 else{const win=key==='win',reveal=hit?ease(u/.20):0,af=hit?Math.max(.2,(1-u)*.95):.10+q*.2;if(win)beams(x,y,R,h,p,af,small);if(win){flag(x,y,cw*1.23,ch*.9,p,hit?reveal:0.18*q);if(hit){rings(x,y,R,u,p,small,3);sparks(x,y,R,u,p,small,92);for(let i=0;i<(small?28:58);i++){let life=(t*.55+rnd(i+1))%1,xx=x+(rnd(i+33)-.5)*R*1.8,yy=h*(.98-life*.82);c.globalAlpha=.7*Math.sin(life*Math.PI);c.fillStyle=i%3?p.color:p.light;c.fillRect(xx,yy,2+rnd(i+8)*3,3+rnd(i+10)*5)}c.globalAlpha=1}}else{defeatScene(w,h,p,t,hit,u,small)}
 text(hit?(win?'勝利':'敗北'):(win?'戰旗將升':'戰火將熄'),hit?(win?'群英得勝':'戰火已熄'):'',w,h,p)}
 c.restore();
 c.canvas.dataset.mode=key;c.canvas.dataset.phase=hit?'impact':'gather';
}

 function sample(ctx,w,h,key,t,who={},compact=false){
  c=ctx;show=who;try{frame(key,t,w,h,compact,false)}finally{c=null;show={}}
 }
 function deathArt(ctx,canvas,a,t,contact,compact){
  if(t<contact)return;let p=players.get(canvas.dataset.targetId);if(!p?.hero||p.alive!==false)return;
  p=remember(p);const key=deathMode(p.id),prof=modes[key],u=clamp((t-contact)/(1-contact)),r=a.r;
  const w=canvas.clientWidth||canvas.width,h=canvas.clientHeight||canvas.height;
  c=ctx;show={target:p};
  try{
   const width=Math.max(24,r*1.35),height=width*1.42,R=Math.min(Math.max(r*2.8,85),Math.max(w,h)*.50);
   shards(p.hero,a.x,a.y,width,height,u,prof,compact);
   rings(a.x,a.y,R,u,prof,compact,key==='lord'?4:2);sparks(a.x,a.y,R,u,prof,compact,key==='lord'?100:55,true);
   if(key==='lord'){beams(a.x,a.y,R,h,prof,(1-u)*.7,compact);seal(a.x,a.y,r,u,prof)}
   canvas.dataset.pw20A5Death=key;
  }finally{c=null;show={}}
 }
 function cue(key,phase){
  if(!sgs172CanSound())return null;
  for(const q of groups)if(q.closed)groups.delete(q);
  const group=sgs172Begin('Alpha 5 '+key+' '+phase,3,phase==='impact'?1.45:phase==='gather'?1.30:.70);
  if(!group)return null;
  try{
   function tone(at,f,to,vol,len,shape='sine',atk=.008){if(!audio||audio.state!=='running')return;const o=audio.createOscillator(),g=audio.createGain();o.type=shape;o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(vol,at+Math.min(atk,len*.4));g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[g])){o.start(at);o.stop(at+len+.01)}}
function noise(at,len,vol,f,to){if(!audio||audio.state!=='running')return;const sampleRate=24000,b=audio.createBuffer(1,Math.ceil(len*sampleRate),sampleRate),data=b.getChannelData(0);let n=12345,low=0;for(let i=0;i<data.length;i++){n=Math.imul(n,1664525)+1013904223|0;let v=n/2147483648;low+=.12*(v-low);data[i]=(v-low*.6)*Math.sin(Math.PI*i/data.length)**.85}let o=audio.createBufferSource(),filter=audio.createBiquadFilter(),g=audio.createGain();o.buffer=b;filter.type='bandpass';filter.Q.value=.8;filter.frequency.setValueAtTime(f,at);filter.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.value=vol;o.connect(filter);filter.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[filter,g]))o.start(at)}
function audioCue(key,phase){if(!audio||audio.state!=='running')return;const at=audio.currentTime;
 if(phase==='gather'){noise(at,key==='final'?.9:.62,.10,200,1200);tone(at,58,98,.11,.7,'sine',.08);if(key==='final'){noise(at+.48,.75,.15,350,3100);tone(at+.45,68,136,.16,.72,'sine',.05);tone(at+.65,160,390,.08,.62,'triangle',.06);tone(at+.92,110,55,.15,.33,'sine',.012)}return}
 if(phase==='impact'){const heavy=key==='lord'||key==='final'; tone(at,heavy?165:115,34,heavy?.32:.22,.54);tone(at+.04,420,85,.10,.31,'triangle');noise(at,.33,heavy?.33:.20,4300,330);tone(at+.17,93,35,.15,.5);if(key==='final'){tone(at,195,28,.39,.72,'sine',.003);tone(at+.012,1450,460,.15,.47,'triangle');noise(at+.025,.27,.28,6200,1000);noise(at+.085,.70,.23,1900,160);tone(at+.14,98,31,.24,.68,'sine');tone(at+.28,114,36,.16,.55,'sine');tone(at+.031,680,250,.10,.32,'triangle')}
 if(key==='lord'){tone(at+.35,102,39,.18,.65);noise(at+.32,.65,.13,980,220)}
 if(key==='win'){for(const [i,f] of [196,293.66,392,587.33,783.99].entries())tone(at+i*.09,f,f*1.003,.08,1.15,'triangle',.06);noise(at+.1,.85,.10,480,2800)}
 if(key==='lose'){tone(at+.1,147,98,.10,.95,'triangle',.04);tone(at+.18,98,49,.10,1.1,'sine',.06);noise(at+.2,.88,.12,950,170)}
 return}
 if(phase==='tail'){noise(at,.52,.075,1200,180);if(key==='lord'||key==='final')tone(at,76,32,.10,.65)}
}

   audioCue(key,phase);sgs172Seal(group);groups.add(group);cueCount++;return group;
  }catch(e){sgs172Cancel(group);return null}
 }
 function cancelAudio(){for(const q of groups)sgs172Cancel(q);groups.clear()}
 function cancel(stopAudio=true){if(active){cancelAnimationFrame(active.raf);active.canvas.remove();active.panel.classList.remove('pw20A5Playing');active=null}if(stopAudio)cancelAudio()}
 const motion=()=>effectsEnabled&&fxQuality===2&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 function plan(v,old){
  if(!old?.started||!v?.started||old.code!==v.code||old.matchId!==v.matchId||old.winner||!v.winner)return [];
  const outcome=v.result?.find(p=>p.id===v.me);if(typeof outcome?.won!=='boolean')return [];
  const dead=(v.players||[]).filter(p=>p.alive===false&&old.players?.some(q=>q.id===p.id&&q.alive!==false));
  const deadIds=new Set(dead.map(p=>p.id)),byId=new Map(v.players.map(p=>[p.id,p]));
  // A final strike is presented only when a NEW authoritative melee hit and
  // the victim's confirmed death occur in the same public snapshot.
  const lethal=(v.combatFx||[]).filter(e=>Number.isSafeInteger(e.seq)&&e.seq>(old.fxSeq||0)&&e.result==='hit'&&Number(e.amount)>0&&deadIds.has(e.target)&&byId.has(e.source)&&e.source!==e.target&&sgs170aMelee(e)).at(-1);
  const target=dead.find(p=>p.role==='主公')||dead.find(p=>p.id===lethal?.target)||dead.at(-1),list=[];
  if(lethal&&byId.get(lethal.source)?.hero&&byId.get(lethal.target)?.hero)list.push({key:'final',source:byId.get(lethal.source),target:byId.get(lethal.target),ms:2550});
  if(target?.hero)list.push({key:target.role==='主公'?'lord':'death',target,ms:target.role==='主公'?1850:1450});
  list.push({key:outcome.won?'win':'lose',ms:2600});
  return list;
 }
 function result(v,old,quiet){
  const list=plan(v,old);if(quiet||document.hidden||!sgsRc1MayPresent()||!list.length)return;
  cancel();const panel=$('resultFx'),box=panel?.firstElementChild;
  if(!panel||panel.hidden||!box)return;
  const tail=list.at(-1);
  if(!motion()){cue(tail.key,'impact');return}
  // Leave the return and chat buttons available for the entire sequence.
  const remaining=Number(v.resultUntil)-Number(v.serverNow);
  let available=Number.isFinite(remaining)?Math.max(0,remaining-400):7000;
  if(available<900){cue(tail.key,'impact');return}
  let sequence=list,full=list.reduce((a,b)=>a+b.ms,0);
  if(available<full){sequence=available<4000?[tail]:list;const total=sequence.reduce((a,b)=>a+b.ms,0);sequence=sequence.map(x=>({...x,ms:x.ms*Math.min(1,available/total)}))}
  const canvas=document.createElement('canvas');canvas.className='pw20A5ResultCanvas';canvas.setAttribute('aria-hidden','true');canvas.dataset.match=match;
  const seal=box.querySelector('.warSeal');if(!seal)return;seal.before(canvas);panel.classList.add('pw20A5Playing');
  const ctx=canvas.getContext('2d');if(!ctx){canvas.remove();panel.classList.remove('pw20A5Playing');return}
  const a={canvas,panel,raf:0};active=a;played++;
  let index=0,start=performance.now(),fired=false,gathered=false,last=-Infinity;
  const step=now=>{
   if(active!==a)return;
   if(panel.hidden||!panel.isConnected||document.hidden||!sgsRc1MayPresent()||!motion()){cancel();return}
   if(now-last<32){a.raf=requestAnimationFrame(step);return}const p=sequence[index],box=canvas.getBoundingClientRect(),w=box.width,h=box.height;if(w<20||h<20){cancel();return}
   const d=Math.min(devicePixelRatio||1,w<500?1:1.5);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
   ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
   const t=clamp((now-start)/p.ms),contact=modes[p.key].impact;
   if(!gathered){gathered=true;if(p.ms>=1200)cue(p.key,'gather')}
   if(!fired&&t>=contact){fired=true;cue(p.key,'impact')}
   if(now-last>=32||t>=1){sample(ctx,w,h,p.key,t,{source:remember(p.source),target:remember(p.target)},w<500);last=now}
   if(t>=1){if(++index>=sequence.length){cancel(false);return}start=now;fired=gathered=false;last=-Infinity}
   a.raf=requestAnimationFrame(step)
  };
  a.raf=requestAnimationFrame(step)
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
 window.addEventListener('resize',()=>{if(active&&active.panel.hidden)cancel()},{passive:true});
 document.addEventListener('click',e=>{if(e.target.closest('#resultFx button')&&active)queueMicrotask(()=>{if(active?.panel.hidden||e.target.id==='resultReturn'||e.target.id==='resultLeave')cancel()})});
 return {update,deathArt,deathMode,cue,result,plan,cancel,stats:()=>({played,cueCount,active:!!active})}
 })();
 window.PW20A5=pw20A5;
 if(typeof sgs176Accent==='function'){
  const old=sgs176Accent;
  sgs176Accent=function(ctx,c,a,t,contact,kind,compact){old(ctx,c,a,t,contact,kind,compact);if(kind==='death'&&c.classList.contains('sgs167LifeCanvas'))pw20A5.deathArt(ctx,c,a,t,contact,compact)};
 }
 if(typeof sgs173ImpactPlayback==='function'){
  const old=sgs173ImpactPlayback;
  sgs173ImpactPlayback=function(kind,enabled=true,offset=0){
   if(kind!=='life-death'||!enabled)return old(kind,enabled,offset);
   let fired=false,g=null;return {tick(t,contact,c){if(fired||t<contact)return;fired=true;g=pw20A5.cue(pw20A5.deathMode(c?.dataset.targetId),'impact');if(c)c.dataset.contactAudio=g?'played':'unavailable'},cancel(){if(g)sgs172Cancel(g)}}
  }
 }
 if(typeof sgs178LifeFallback==='function'){
  const old=sgs178LifeFallback;
  sgs178LifeFallback=function(e){if(e.kind==='death'){if(!sgs177Focus())pw20A5.cue(pw20A5.deathMode(e.target),'impact');return}old(e)}
 }
 if(typeof syncResult==='function'){
  const old=syncResult;
  syncResult=function(v,quiet=false){
   const before=previousBattle,fresh=!!v?.winner&&resultKey!==v.matchId+':'+v.winner;
   old(v,true); // Always show real outcome/controls immediately, no duplicate legacy fanfare.
   if(fresh)pw20A5.result(v,before,quiet);
  }
 }

/* PW20 Alpha 5b: exact portrait fracture on a confirmed dead seat, independent
   of the masked life-effect canvas. No state mutation, game requests, or timer changes. */
 const pw20A5b=(()=>{
 const tau=Math.PI*2,clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)},ease=x=>1-(1-clamp(x))**3,rnd=i=>{let x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)};
 let key='',claimed=new Set(),pending=new Map(),entries=[],canvas=null,ctx=null,raf=0,serial=0,last=-Infinity,played=0,soundCount=0;
 const groups=new Set();
 const motion=()=>effectsEnabled&&fxQuality===2&&!motionPreference.matches&&!document.hidden&&!sgs177Focus()&&sgsRc1MayPresent()&&document.body.classList.contains('battle')&&(!active||tab==='battle');
 function glow(x,y,r,col){let g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');return g}
 function cover(im,x,y,w,h){if(im?.complete&&im.naturalWidth)ctx.drawImage(im,x,y,w,h)}
 function mesh(w,h,small){let cols=small?4:6,rows=5,points=[];for(let j=0;j<=rows;j++){let row=[];for(let i=0;i<=cols;i++){let k=j*(cols+1)+i,xx=i/cols*w-w/2,yy=j/rows*h-h/2;if(i>0&&i<cols)xx+=(rnd(k+13)-.5)*w/cols*.63;if(j>0&&j<rows)yy+=(rnd(k+87)-.5)*h/rows*.58;row.push([xx,yy])}points.push(row)}let tris=[];for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){let a=points[j][i],b=points[j][i+1],c=points[j+1][i],d=points[j+1][i+1];if((i+j)%2)tris.push([a,b,c],[b,d,c]);else tris.push([a,b,d],[a,d,c])}return tris}
function path(points){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath()}
function cracks(x,y,w,h,tri,level){ctx.save();ctx.translate(x,y);ctx.lineWidth=1.25;ctx.strokeStyle='#fff1c6';ctx.shadowColor='#ff5e34';ctx.shadowBlur=8;ctx.globalAlpha=level*.86;for(let i=0;i<tri.length;i++)if(rnd(i+34)<level+.17){path(tri[i]);ctx.stroke()}ctx.restore()}
function fragments(im,x,y,w,h,tri,u,small,heavy,gentle,dir){let push=ease(u/.67),fade=(1-clamp((u-.09)/.76))**1.1;tri.forEach((points,i)=>{let cx=points.reduce((a,p)=>a+p[0],0)/3,cy=points.reduce((a,p)=>a+p[1],0)/3,a=Math.atan2(cy,cx),vel=(.38+rnd(i+15)*.95)*w*(heavy?1.48:1.1),dx=Math.cos(a)*vel*push+(heavy?dir.x*w*.35:0)*push,dy=Math.sin(a)*vel*push+u*u*h*.55+(heavy?dir.y*w*.25:0)*push;if(gentle){dx*=.18;dy*=.18}
 ctx.save();ctx.translate(x+cx+dx,y+cy+dy);ctx.rotate((rnd(i+94)-.5)*push*(gentle?.2:3.8));ctx.globalAlpha=fade;const shape=points.map(p=>[p[0]-cx,p[1]-cy]);path(shape);ctx.save();ctx.clip();cover(im,-w/2-cx,-h/2-cy,w,h);ctx.restore();ctx.strokeStyle=i%4?'#f6a86c':'#fff2d0';ctx.lineWidth=1.3;ctx.stroke();ctx.restore()})
}
function impact(x,y,R,u,small,heavy,gentle){let f=(1-u)**1.65,q=ease(u/.42);
 ctx.save();ctx.globalAlpha=f*.9;ctx.fillStyle=glow(x,y,R*.82,'#ff753757');ctx.fillRect(x-R,y-R,R*2,R*2);ctx.restore();
 for(let j=0;j<(heavy?4:3);j++){let d=clamp((u-j*.05)/(1-j*.05));if(u<j*.05)continue;ctx.save();ctx.globalAlpha=(1-d)**1.8*.9;ctx.strokeStyle=j%2?'#ff7345':'#ffd18b';ctx.lineWidth=(small?4:8)*(1-d)+1;ctx.beginPath();ctx.ellipse(x,y,R*(.14+d*.9),R*(.10+d*.62),-.08,0,tau);ctx.stroke();ctx.strokeStyle='#fff2d0';ctx.lineWidth=1.25;ctx.stroke();ctx.restore()}
 let n=small?36:76;for(let j=0;j<n;j++){let a=j*2.39996,r=R*(.25+rnd(j+50)*.78)*q*(gentle?.35:1),px=x+Math.cos(a)*r,py=y+Math.sin(a)*r*.85+u*u*R*.38,len=(small?7:14)*(1-u)*(1+rnd(j+3));ctx.save();ctx.globalAlpha=f*(.35+rnd(j+12)*.6);ctx.strokeStyle=j%4?'#ff9360':'#fff1c4';ctx.lineWidth=j%5?1.3:2.8;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px-Math.cos(a)*len,py-Math.sin(a)*len);ctx.stroke();ctx.restore()}
}

 function cue(kind){
  if(!sgs172CanSound())return null;
  for(const g of groups)if(g.closed)groups.delete(g);
  const group=sgs172Begin('Alpha 5b death '+kind,3,kind==='break'?1.05:.72);if(!group)return null;
  try{
  function tone(at,f,to,amp,len,type='sine',atk=.006){if(audio?.state!=='running')return;let o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(amp,at+Math.min(atk,len*.3));g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[g])){o.start(at);o.stop(at+len+.01)}}
function noise(at,len,amp,f,to){if(audio?.state!=='running')return;let rate=24000,b=audio.createBuffer(1,Math.ceil(rate*len),rate),v=b.getChannelData(0),seed=61733;for(let i=0;i<v.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;v[i]=(seed/2147483648-1)*Math.sin(Math.PI*i/v.length)**.7}let o=audio.createBufferSource(),filter=audio.createBiquadFilter(),g=audio.createGain();o.buffer=b;filter.type='bandpass';filter.Q.value=.9;filter.frequency.setValueAtTime(f,at);filter.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.value=amp;o.connect(filter);filter.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[filter,g]))o.start(at)}
function synth(kind){if(audio?.state!=='running')return;const a=audio.currentTime;
 if(kind==='gather'){noise(a,.55,.10,250,1600);tone(a,64,95,.12,.54,'sine',.08)}
 if(kind==='hit'){tone(a,170,32,.35,.55);noise(a,.27,.30,5500,350);tone(a+.015,1250,300,.12,.26,'triangle');tone(a+.13,105,30,.17,.44)}
 if(kind==='crack'){for(let j=0;j<4;j++){noise(a+j*.045,.09,.11,6000-j*450,1200);tone(a+j*.047,1700+j*170,650,.045,.12,'triangle')}}
 if(kind==='break'){tone(a,190,29,.38,.54);noise(a,.30,.37,6700,1200);noise(a+.08,.44,.24,1800,200);for(let j=0;j<6;j++)tone(a+.022+j*.031,1800+j*330,570+j*75,.055,.18,'triangle');tone(a+.15,94,33,.19,.58)}
 if(kind==='ash'){noise(a,.58,.08,1000,180);tone(a,76,35,.075,.60)}
}

   synth(kind);sgs172Seal(group);groups.add(group);soundCount++;return group
  }catch(e){sgs172Cancel(group);return null}
 }
 function restore(e){if(e.hidden){e.hidden.classList.remove('pw20ShatterSource');e.hidden.style.removeProperty('--pw20ShatterOpacity');e.hidden=null}}
 function removeCanvas(){if(canvas){const c=canvas;canvas=null;ctx=null;c.remove();c.pw20ResolveLife?.();c.pw20ResolveLife=null}cancelAnimationFrame(raf);raf=0;last=-Infinity}
 function cancel(stopAudio=true){
  serial++;for(const e of entries)restore(e);entries=[];pending.clear();removeCanvas();
  if(stopAudio){for(const g of groups)sgs172Cancel(g);groups.clear()}
 }
 function geometry(id){
  const seat=$('seat-'+id),im=seat?.querySelector('img.heroPortrait');
  if(!seat?.isConnected||!im?.complete||!im.naturalWidth)return null;
  const board=$('players'),br=board?.getBoundingClientRect();if(!br||br.width<60||br.height<60)return null;
  const r=portraitRect29(im),sr=seat.getBoundingClientRect();
  // On very short mobile layouts the portrait is intentionally hidden. In
  // that case show a temporary compact copy on the same visible seat.
  const visible=!!(r.width>=16&&r.height>=20&&im.getClientRects().length&&getComputedStyle(im).visibility!=='hidden');
  let w,h,x,y;
  if(visible){w=r.width;h=r.height;x=r.left+w/2;y=r.top+h/2}
  else{if(sr.width<22||sr.height<22)return null;w=Math.min(64,sr.width*.60,sr.height*.58*im.naturalWidth/im.naturalHeight);h=w*im.naturalHeight/im.naturalWidth;x=sr.left+sr.width/2;y=sr.top+sr.height/2}
  const box={left:Math.max(0,br.left),top:Math.max(0,br.top),right:Math.min(innerWidth,br.right),bottom:Math.min(innerHeight,br.bottom)};
  if(!Number.isFinite(x+y+w+h)||w<10||h<12||x<box.left||x>box.right||y<box.top||y>box.bottom)return null;
  return {seat,im,visible,w,h,x,y,box}
 }
 function collect(v,old,silent){
  const k=JSON.stringify([v?.code,v?.matchId]);if(k!==key||!v?.started){cancel();claimed.clear();key=k}
  if(!v?.started||v.winner||silent||!motion()||!old?.started||old.code!==v.code||old.matchId!==v.matchId){if(v?.winner||silent||!v?.started)cancel();return []}
  const list=[];
  for(const p of v.players||[]){
   const q=old.players?.find(q=>q.id===p.id);if(!q||q.alive===false||p.alive!==false||claimed.has(p.id))continue;
   const g=geometry(p.id);if(!g)continue;
   const hit=(v.combatFx||[]).filter(e=>Number.isSafeInteger(e.seq)&&e.seq>(old.fxSeq||0)&&e.target===p.id&&e.result==='hit'&&Number(e.amount)>0).at(-1);
   // Do not invent an attack source on failed rescue, lightning or damage logs.
   const source=hit&&hit.source!==p.id?geometry(hit.source):null,dx=source?g.x-source.x:0,dy=source?g.y-source.y:0,len=Math.hypot(dx,dy)||1;
   claimed.add(p.id);const entry={id:p.id,heavy:!!hit,hitSeq:hit?.seq,dir:{x:dx/len,y:dy/len},delay:0,ms:hit?2050:1850,hidden:null,seen:new Set(),mesh:null,started:null,collectedAt:performance.now()};pending.set(p.id,entry);list.push(entry)
  }
  return list
 }
 function hide(e,g,opacity){
  if(e.hidden&&e.hidden!==g.im)restore(e);
  if(!g.visible){restore(e);return}
  e.hidden=g.im;g.im.classList.add('pw20ShatterSource');g.im.style.setProperty('--pw20ShatterOpacity',String(opacity))
 }
 function draw(e,g,t){
  const {x,y,w,h,im,visible}=g,small=innerWidth<820||innerHeight<540,burst=.38,u=clamp((t-burst)/(1-burst));
  if(!e.mesh||e.meshW!==w||e.meshH!==h){e.mesh=mesh(w,h,small);e.meshW=w;e.meshH=h}
  const tri=e.mesh,grey=t>=burst?smooth((u-.53)/.35):0;
  // The true grey portrait is the destination fade, not a replacement asset.
  hide(e,g,grey);
  ctx.save();ctx.beginPath();ctx.rect(g.box.left,g.box.top,g.box.right-g.box.left,g.box.bottom-g.box.top);ctx.clip();
  if(t<burst){
   const shake=Math.sin(t*68)*Math.min(7,w*.045)*clamp(t/.07)*(1-t/burst),recoil=e.heavy?ease(t/.12)*(1-smooth(t/burst))*Math.min(12,w*.12):0,xx=x+e.dir.x*recoil+shake,yy=y+e.dir.y*recoil+shake*.30;
   ctx.save();ctx.shadowColor='#ff7539';ctx.shadowBlur=9;cover(im,xx-w/2,yy-h/2,w,h);ctx.restore();
   cracks(xx,yy,w,h,tri,smooth(t/burst));
   if(t>.07){const a=clamp(t/burst);ctx.save();ctx.fillStyle=glow(xx,yy,w*1.15,'#ff6b2533');ctx.globalAlpha=a*.65;ctx.fillRect(xx-w*1.2,yy-w*1.2,w*2.4,w*2.4);ctx.restore()}
  }else{
   if(u<.99)fragments(im,x,y,w,h,tri,u,small,e.heavy,false,e.dir);
   if(u<.88)impact(x,y,Math.min(innerWidth*.35,w*2.4),u,small,e.heavy,false);
   if(!visible&&grey>0){ctx.save();ctx.globalAlpha=grey*.66;ctx.filter='grayscale(1) brightness(.55)';cover(im,x-w/2,y-h/2,w,h);ctx.restore()}
  }
  ctx.restore();
  canvas.dataset.targetId=e.id;canvas.dataset.phase=t<burst?'crack':u<.88?'shatter':'dead';canvas.dataset.fragments=t>=burst&&u<.99?String(tri.length):'0';
 }
 // Beta 2: run the shatter as an ordinary life-event queue item, never on
 // an independent timer ahead of the confirmed strike. Both schedulers wait
 // for this same canvas to finish; input/reconnect cancellation stays immediate.
 function start(list,{valid=()=>true,compact=innerWidth<820,withSound=true}={}){
  if(!list.length||!motion()||!valid()||canvas)return null;
  const now=performance.now();for(const e of list){pending.delete(e.id);e.queued=now;entries.push(e)}
  const c=document.createElement('canvas');canvas=c;c.className='pw20A5bShatterCanvas sgs167LifeCanvas';c.setAttribute('aria-hidden','true');
  Object.assign(c.dataset,{effect:'death',targetId:list[0].id,layout:compact?'mobile':'desktop',pw12ManagedAudio:'1',pw20Beta2:'queued-life',hitSeq:list[0].hitSeq??''});
  c.finishedLife=new Promise(resolve=>c.pw20ResolveLife=resolve);
  c.cancelCinema35=()=>{if(canvas===c)cancel()};
  document.body.append(c);ctx=c.getContext('2d');if(!ctx){cancel();return null}
  for(const e of entries)e.ms=sgs169Duration(e.ms,compact?1200:1450,c);
  const token=++serial,gate=sgs176FrameGate(compact,c),frameMs=Math.max(compact?40:28,Number(c.dataset.effectFrameMs)||0);
  c.dataset.effectFrameMs=String(frameMs);
  let viewportKey='';
  function step(now){
   if(token!==serial)return;
   if(!motion()||!canvas?.isConnected||!entries.length||sgsRc1Rebase||JSON.stringify([previousBattle?.code,previousBattle?.matchId])!==key){cancel();return}
   // Skip before resizing, measuring seats, or writing transforms. Canvas
   // backing pixels obey the same budget as the combat renderer.
   if(now-last<frameMs||!gate(now)){raf=requestAnimationFrame(step);return}last=now;if(!valid()){cancel();return}
   if(innerWidth<1||innerHeight<1){cancel();return}
   // Allocate only the visible debris region instead of a whole-screen layer.
   // Generous padding includes the furthest fragments, flash and shadow.
   const measured=entries.map(e=>[e,geometry(e.id)]).filter(([e,g])=>{if(g)return true;restore(e);return false});
   if(!measured.length){cancel();return}
   const rects=measured.map(([,g])=>({left:Math.max(g.box.left,g.x-g.w*3-18),right:Math.min(g.box.right,g.x+g.w*3+18),top:Math.max(g.box.top,g.y-g.h*.5-g.w*3-18),bottom:Math.min(g.box.bottom,g.y+g.h*.5+g.w*3+18)}));
   const x=Math.floor(Math.min(...rects.map(r=>r.left))),y=Math.floor(Math.min(...rects.map(r=>r.top))),w=Math.ceil(Math.max(...rects.map(r=>r.right)))-x,h=Math.ceil(Math.max(...rects.map(r=>r.bottom)))-y;
   if(w<1||h<1){cancel();return}
   const d=Math.min(compact?1:1.25,sgs176Dpr(w,h,compact,c)),vk=[x,y,w,h,d].join(':');
   if(viewportKey!==vk){viewportKey=vk;canvas.width=Math.max(1,Math.floor(w*d));canvas.height=Math.max(1,Math.floor(h*d));
    Object.assign(c.style,{left:x+'px',top:y+'px',right:'auto',bottom:'auto',width:w+'px',height:h+'px'});ctx.setTransform(canvas.width/w,0,0,canvas.height/h,-x*canvas.width/w,-y*canvas.height/h);c.dataset.pw20PixelArea=String(canvas.width*canvas.height)}
   ctx.clearRect(x,y,w,h);
   const keep=[];
   for(const [e,g] of measured){
    if(e.started===null){
     if(now-e.queued<e.delay){keep.push(e);continue}
     e.started=now;played++;
    }
    const t=clamp((now-e.started)/e.ms);
    if(t>=1){restore(e);continue}
    try{
     for(const [at,name] of [[.06,'crack'],[.38,'break'],[.69,'ash']])if(t>=at&&!e.seen.has(name)){e.seen.add(name);if(withSound)cue(name)}
     draw(e,g,t);keep.push(e)
    }catch(err){restore(e)}
   }
   entries=keep;if(!entries.length){removeCanvas();return}raf=requestAnimationFrame(step)
  }
  raf=requestAnimationFrame(step);return c
 }
 function play(id,valid,compact,withSound){
  const e=pending.get(id);if(!e)return null;pending.delete(id);
  if(performance.now()-e.collectedAt>12000||sgsRc1Rebase||!motion()||!valid()||JSON.stringify([previousBattle?.code,previousBattle?.matchId])!==key)return null;
  const player=previousBattle?.players?.find(p=>p.id===id);if(player?.alive!==false)return null;
  return start([e],{valid,compact,withSound});
 }
 function has(id){return claimed.has(id)}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
 motionPreference.addEventListener('change',()=>{if(motionPreference.matches)cancel()});
 document.addEventListener('click',e=>{if(e.target.closest('#effects,#sound'))queueMicrotask(()=>{if(!effectsEnabled)cancel();else if(!soundEnabled){for(const q of groups)sgs172Cancel(q);groups.clear()}})});
 return {collect,start,play,has,cancel,stats:()=>({played,soundCount,active:entries.length,claimed:claimed.size,pending:pending.size})}
 })();
 window.PW20A5b=pw20A5b;
 // Avoid double death animations/audio when the new independent layer has claimed the same death.
 if(typeof sgs167PlayLife==='function'){
  const old=sgs167PlayLife;
  sgs167PlayLife=function(e,valid,compact=false,withSound=false){if(e?.kind==='death'&&pw20A5b.has(e.target))return pw20A5b.play(e.target,valid,compact,withSound);return old(e,valid,compact,withSound)}
 }
 if(typeof sgs178LifeFallback==='function'){
  const old=sgs178LifeFallback;
  sgs178LifeFallback=function(e){if(e.kind==='death'&&pw20A5b.has(e.target))return;old(e)}
 }

/* Alpha 6 — approved combat presentation. The existing desktop/mobile notice
   schedulers supply confirmed events; never infer hits, alter HP or send actions. */
 const pw20A6=(()=>{
 const tau=Math.PI*2,clamp=x=>Math.min(1,Math.max(0,x)),ease=x=>1-(1-clamp(x))**3,sm=x=>{x=clamp(x);return x*x*(3-2*x)},rnd=i=>{const n=Math.sin(i*127.1+47.2)*43758.5453;return n-Math.floor(n)};
 const current=new Set(),feedback={plays:0,cues:0},groups=new Set();
 const allowed=()=>sgs16Allowed()&&!sgsRc1Rebase&&document.body.classList.contains('battle')&&previousBattle?.started&&!previousBattle?.winner;
 function cue(kind){
  if(!sgs172CanSound())return false;
  for(const g of groups)if(g.closed)groups.delete(g);
  const group=sgs172Begin('Alpha6 '+kind,3,kind==='heal'||kind==='heart'?1.12:.8);if(!group)return false;
  try {
   function osc(at,f,to,amp,len,type='sine'){if(!audio||!soundEnabled)return;const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(amp,at+Math.min(.02,len*.25));g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[g])){o.start(at);o.stop(at+len+.02)}}
function noise(at,len,amp,f,to){if(!audio||!soundEnabled)return;const n=Math.floor(audio.sampleRate*len),b=audio.createBuffer(1,n,audio.sampleRate),v=b.getChannelData(0);for(let i=0;i<n;i++)v[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/n)**.65;let o=audio.createBufferSource(),g=audio.createGain(),fl=audio.createBiquadFilter();o.buffer=b;fl.type='bandpass';fl.Q.value=.8;fl.frequency.setValueAtTime(f,at);fl.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.value=amp;o.connect(fl);fl.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[fl,g]))o.start(at)}
function synth(kind){if(!audio||audio.state!=='running'||!soundEnabled)return;const t=audio.currentTime+.01;
if(kind==='rush'||kind==='dodge'){noise(t,.36,.5,kind==='dodge'?8000:450,kind==='dodge'?900:4800);osc(t,150,52,.18,.32)}
if(kind==='slash'){noise(t,.25,.55,6200,1000);osc(t,110,35,.29,.32)}
if(kind==='metal'||kind==='heavy'){let h=kind==='heavy';noise(t,h?.47:.28,h?.75:.50,6800,800);osc(t,h?170:120,28,h?.66:.39,.52);[960,1480,2230,3490].forEach((f,i)=>osc(t+i*.025,f,f*.94,.10,.45+i*.06,'triangle'));if(h)noise(t+.08,.65,.5,1000,125)}
if(kind==='ring'){osc(t,1670,1530,.12,.66,'triangle');osc(t,940,860,.09,.60)}
if(kind==='heal'||kind==='heart'){[392,523,659,784,1047].forEach((f,i)=>{osc(t+i*.09,f,f*1.008,.11,.65,'sine');osc(t+i*.09,f*2,f*2.007,.025,.5,'triangle')})}
if(kind==='heartbeat'){[0,.21].forEach((d,i)=>{osc(t+d,85,35,i?.5:.68,.20);noise(t+d,.13,.10,160,55)})}}

   synth(kind);feedback.cues++;groups.add(group);sgs172Seal(group);return true;
  }catch(e){sgs172Cancel(group);return false}
 }
 function geometry(id){
  const seat=$('seat-'+id),board=$('players'),im=seat?.querySelector('img.heroPortrait');
  if(!seat?.isConnected||!board?.contains(seat))return null;
  const br=board.getBoundingClientRect(),sr=seat.getBoundingClientRect(),box={left:Math.max(0,br.left),top:Math.max(0,br.top),right:Math.min(innerWidth,br.right),bottom:Math.min(innerHeight,br.bottom)};
  if(sr.width<18||sr.height<18||box.right-box.left<60||box.bottom-box.top<60)return null;
  const r=im?.complete&&im.naturalWidth?portraitRect29(im):null;
  const visible=!!(r&&r.width>=16&&r.height>=20&&!im.hidden&&im.getClientRects().length&&getComputedStyle(im).visibility!=='hidden'&&!im.classList.contains('pw20ShatterSource'));
  const w=visible?r.width:Math.min(65,sr.width*.55,sr.height*.6*.72),h=visible?r.height:w/Math.max(.5,im?.naturalWidth/im?.naturalHeight||.72);
  const x=visible?r.left+w/2:sr.left+sr.width/2,y=visible?r.top+h/2:sr.top+sr.height/2;
  if(!Number.isFinite(x+y+w+h)||x<box.left||x>box.right||y<box.top||y>box.bottom)return null;
  return {id,seat,im,visible,w,h,x,y,box};
 }
 function play(kind,event,valid,compact,withSound=true){
  if(!allowed()||!valid()||!geometry(event.target))return null;
  const melee=['dodge','block'].includes(kind)&&sgs170aMelee(event),duel=kind==='duel',weapon=['dodge','block'].includes(kind);
  if((weapon||duel)&&(!event.source||event.source===event.target||!geometry(event.source)))return null;
  const key=[previousBattle.code,previousBattle.matchId],cls=weapon?'sgs163WeaponCanvas':duel?'sgs175ChainCanvas':'sgs167LifeCanvas';
  const c=document.createElement('canvas');c.className=cls+' pw20A6Canvas';c.setAttribute('aria-hidden','true');
  Object.assign(c.dataset,{alpha6:kind,effect:kind,targetId:event.target,sourceId:event.source||'',layout:compact?'mobile':'desktop',damage:weapon?'':String(event.amount||''),combatSeq:weapon?String(event.seq??''):'',chainKind:duel?'duel':'',chainSeq:duel?String(event.seq??''):'',pw12ManagedAudio:'1'});
  document.body.append(c);
  const ctx=c.getContext('2d');if(!ctx){c.remove();return null}
  let W=innerWidth,H=innerHeight,last=-Infinity,raf=0,closed=false,resolve,completed=false,hidden=new Set(),frameHidden=new Set(),ownGroups=new Set();
  const base={dodge:1580,block:1750,heal:1880,rescue:1900,revive:1000,duel:1720,danger:2230}[kind],dur=sgs169Duration(base,Math.min(base,compact?850:1080),c),start=performance.now(),seen=new Set();
  c.finishedWeapon=c.finishedLife=new Promise(r=>resolve=r);
  function restore(){for(const im of hidden)im.classList.remove('pw20A6Moved');hidden.clear()}
  c.cancelCinema35=()=>{if(closed)return;closed=true;cancelAnimationFrame(raf);restore();if(!completed)for(const g of ownGroups)sgs172Cancel(g);current.delete(c);c.remove();resolve()};
  current.add(c);feedback.plays++;
  function glow(x,y,r,col){let g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');return g}
function halo(x,y,r,col){ctx.fillStyle=glow(x,y,r,col);ctx.fillRect(x-r,y-r,r*2,r*2)}
function line(x1,y1,x2,y2,col,width=2){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
function ring(x,y,r,col,a=1,ratio=.55){ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.shadowColor=col;ctx.shadowBlur=15;ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(x,y,Math.max(0,r),Math.max(0,r*ratio),0,0,tau);ctx.stroke();ctx.restore()}
function sparks(x,y,t,col,count=70,power=1,up=false){if(t<0||t>1)return;ctx.save();ctx.globalCompositeOperation='lighter';for(let i=0;i<count;i++){let a=rnd(i)*tau,v=(.2+rnd(i+98)*.8)*Math.min(W,H)*.72*power,dx=Math.cos(a)*v*ease(t),dy=Math.sin(a)*v*ease(t)+(up?-t*H*.3:t*t*H*.13),op=(1-t)**1.7*(.35+rnd(i+11)*.65);ctx.globalAlpha=op;ctx.shadowColor=col;ctx.shadowBlur=8;line(x+dx,y+dy,x+dx-Math.cos(a)*v*.07*(1-t),y+dy-Math.sin(a)*v*.07*(1-t),col,1+rnd(i+37)*2.4)}ctx.restore()}
function slash(x,y,s,angle,t,col='#ffc77a'){if(t<0||t>1)return;ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalCompositeOperation='lighter';ctx.globalAlpha=Math.sin(Math.PI*clamp(t))**.65;let l=s*(.7+ease(t)*.6);let g=ctx.createLinearGradient(-l,0,l,0);g.addColorStop(0,'#ffb64c00');g.addColorStop(.45,col);g.addColorStop(.52,'#fffdf0');g.addColorStop(1,'#ffb64c00');ctx.fillStyle=g;ctx.shadowColor=col;ctx.shadowBlur=26;ctx.beginPath();ctx.moveTo(-l,-s*.12);ctx.quadraticCurveTo(0,-s*.23,l,0);ctx.quadraticCurveTo(0,s*.2,-l,s*.04);ctx.fill();ctx.restore()}
function heart(x,y,r,full=true,col='#ff627a',a=1){ctx.save();ctx.translate(x,y);ctx.scale(r/12,r/12);ctx.globalAlpha=a;ctx.fillStyle=col;ctx.strokeStyle=col;ctx.lineWidth=1.7;ctx.beginPath();ctx.moveTo(0,10);ctx.bezierCurveTo(-22,-2,-10,-17,0,-7);ctx.bezierCurveTo(10,-17,22,-2,0,10);full?ctx.fill():ctx.stroke();ctx.restore()}
function label(x,y,text,col,op=1,size=23){ctx.save();ctx.globalAlpha=op;ctx.font='700 '+size+'px system-ui';ctx.textAlign='center';ctx.fillStyle=col;ctx.shadowColor=col;ctx.shadowBlur=12;ctx.fillText(text,x,y);ctx.restore()}
function shield(x,y,r,t){ctx.save();ctx.translate(x,y);ctx.globalAlpha=sm(t*6)*(1-sm((t-.65)/.35));ctx.shadowColor='#f6bf6a';ctx.shadowBlur=23;let g=ctx.createLinearGradient(-r,-r,r,r);g.addColorStop(0,'#fff3bf');g.addColorStop(.24,'#b97b36');g.addColorStop(.5,'#e6cc88');g.addColorStop(.7,'#473c30');g.addColorStop(1,'#cba961');ctx.fillStyle=g;ctx.strokeStyle='#fff0b9';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-r);ctx.lineTo(r*.75,-r*.65);ctx.lineTo(r*.63,r*.38);ctx.quadraticCurveTo(0,r*1.16,0,r*1.16);ctx.quadraticCurveTo(-r*.62,r*.55,-r*.75,-r*.65);ctx.closePath();ctx.fill();ctx.stroke();ctx.shadowBlur=0;ctx.strokeStyle='#5d462b';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(0,-r*.75);ctx.lineTo(0,r*.75);ctx.moveTo(-r*.55,-r*.22);ctx.lineTo(r*.55,-r*.22);ctx.stroke();halo(0,-r*.1,r*.47,'#fff3c084');ctx.restore()}

  function portrait(g,x,y,rot=0,a=1,hide=false){
   if(!g?.visible||!g.im?.naturalWidth)return;
   if(hide){g.im.classList.add('pw20A6Moved');frameHidden.add(g.im)}
   ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.globalAlpha=a;ctx.shadowColor='#ffc27d';ctx.shadowBlur=10;ctx.drawImage(g.im,-g.w/2,-g.h/2,g.w,g.h);ctx.restore()
  }
  function soundAt(t,at,k){if(!withSound||t<at||seen.has(at))return;seen.add(at);let prior=new Set(groups);if(cue(k))for(const g of groups)if(!prior.has(g))ownGroups.add(g)}
  function frame(now){
   try{
    if(closed||!c.isConnected||!allowed()||!valid()||previousBattle.code!==key[0]||previousBattle.matchId!==key[1]){c.cancelCinema35();return}
    const t=clamp((now-start)/dur);if(t>=1){completed=true;c.cancelCinema35();return}
    if(now-last<(compact?30:20)){raf=requestAnimationFrame(frame);return}last=now;
    const g=geometry(event.target),a=(weapon||duel||event.source)?geometry(event.source):null;
    if(!g||((weapon||duel)&&!a)){c.cancelCinema35();return}
    if(kind==='danger'&&previousBattle.players?.find(p=>p.id===event.target)?.hp>0){c.cancelCinema35();return}
    if(!weapon&&!duel&&previousBattle.players?.find(p=>p.id===event.target)?.alive===false){c.cancelCinema35();return}
    W=innerWidth;H=innerHeight;const d=Math.min(devicePixelRatio||1,compact?1:1.5);
    if(c.width!==Math.round(W*d)||c.height!==Math.round(H*d)){c.width=Math.round(W*d);c.height=Math.round(H*d)}
    ctx.setTransform(c.width/W,0,0,c.height/H,0,0);ctx.clearRect(0,0,W,H);frameHidden=new Set();
    const {x,y,w,h,box}=g,uw=Math.max(w,compact?38:52),dx=a?x-a.x:0,dy=a?y-a.y:0,len=Math.hypot(dx,dy)||1,nx=dx/len,ny=dy/len,ang=Math.atan2(dy,dx);
    ctx.save();ctx.beginPath();ctx.rect(box.left,box.top,box.right-box.left,box.bottom-box.top);ctx.clip();
    const safe=(xx,yy,gg)=>({x:Math.max(box.left+gg.w/2,Math.min(box.right-gg.w/2,xx)),y:Math.max(box.top+gg.h/2,Math.min(box.bottom-gg.h/2,yy))});
    if(weapon){
     const rush=sm((t-.065)/.23)*(1-sm((t-.44)/.31)),travel=Math.max(0,Math.min(len*.84,len-(a.w+g.w)*.28));
     if(melee&&rush>.01){const p=safe(a.x+nx*travel*rush,a.y+ny*travel*rush,a);for(let j=3;j>=1;j--)portrait(a,a.x+(p.x-a.x)*(1-j*.15),a.y+(p.y-a.y)*(1-j*.15),.08*j/3,.12*rush);portrait(a,p.x,p.y,.055*rush,1,true)}
     if(!melee){let u=sm((t-.12)/.20)*(1-sm((t-.38)/.28));slash(a.x+dx*u,a.y+dy*u,uw*.6,ang,clamp((t-.12)/.42),'#f9c782')}
     soundAt(t,.12,'rush');
     if(kind==='dodge'){
      let q=sm((t-.25)/.14)*(1-sm((t-.61)/.27)),sign=(x<box.left+box.right-x?1:-1),p=safe(x-ny*uw*.55*q*sign,y+nx*h*.24*q*sign,g);
      if(g.visible&&q>.01){for(let j=3;j>=1;j--)portrait(g,x+(p.x-x)*(1-j*.22),y+(p.y-y)*(1-j*.22),.1*q,.14*q*(4-j));portrait(g,p.x,p.y,.12*q,1,true)}
      slash(x,y,uw*1.18,ang-.25,(t-.24)/.43,'#9ceaff');sparks(x,y,(t-.34)/.46,'#9edfff',compact?25:47,.55);soundAt(t,.29,'dodge');soundAt(t,.46,'slash');
      if(t>.31&&t<.88)label(p.x,p.y-h*.57,'閃避','#a5edff',1-sm((t-.68)/.2),Math.min(22,uw*.24))
     }else{
      const q=(t-.22)/.64,sx=x-nx*uw*.28,sy=y-ny*uw*.28;shield(sx,sy,uw*.46,q);
      let u=(t-.34)/.48;if(u>=0&&u<1){halo(sx,sy,uw*1.8,'#ffd28099');ring(sx,sy,uw*(.28+ease(u)*1.6),'#ffd790',(1-u)*.9,1);sparks(sx,sy,u,'#ffce78',compact?45:85,1.05);slash(sx,sy,uw*.75,ang+.66,u,'#fff5c3')}
      if(t>.34&&t<.90)label(x,y-h*.58,'格擋','#ffe7a4',1-sm((t-.71)/.19),Math.min(22,uw*.24));soundAt(t,.34,'metal');soundAt(t,.49,'ring')
     }
    }else if(duel){
     // A single confirmed duel response is one clash, never fictional rounds or damage.
     const f=sm((t-.08)/.27)*(1-sm((t-.51)/.36)),mx=(a.x+x)/2,my=(a.y+y)/2,shift=Math.max(0,len*.5-(a.w+g.w)*.18);
     if(f>.01){let p=safe(a.x+nx*shift*f,a.y+ny*shift*f,a),q=safe(x-nx*shift*f,y-ny*shift*f,g);portrait(a,p.x,p.y,.08*f,1,true);portrait(g,q.x,q.y,-.08*f,1,true)}
     const u=(t-.35)/.58;if(u>=0&&u<1){halo(mx,my,uw*2.2,'#ffaf5999');slash(mx,my,uw*1.48,ang-.67,u,'#ffd18a');slash(mx,my,uw*1.35,ang+.67,u,'#ff7651');ring(mx,my,uw*(.4+ease(u)*2.3),'#ffc57b',(1-u)*.9,1);sparks(mx,my,u,'#ffb26d',compact?50:95,1.25);label(mx,my-uw*.68,'決鬥交鋒','#ffce8a',1-u,Math.min(24,uw*.26))}soundAt(t,.13,'rush');soundAt(t,.35,'heavy')
    }else if(kind==='danger'){
     const pulse=.24+.15*Math.cos(t*2*tau);ctx.save();ctx.globalAlpha=pulse;let radial=ctx.createRadialGradient(x,y,uw*.35,x,y,uw*2.5);radial.addColorStop(0,'#ff385500');radial.addColorStop(.65,'#b4002e80');radial.addColorStop(1,'#b4002e00');ctx.fillStyle=radial;ctx.fillRect(x-uw*2.5,y-uw*2.5,uw*5,uw*5);ctx.restore();
     for(let j=0;j<(compact?16:32);j++){let v=(t*1.15+rnd(j))%1;halo(x+(rnd(j+18)-.5)*uw*1.6,y+h*.65-v*h*1.4,2+rnd(j+3)*4,'#ff405b88')}ring(x,y+h*.5,uw*(.65+(t*2%1)*.35),'#ff5268',1-t*2%1,.32);label(x,y-h*.56,'瀕死 · 等待救援','#ff8793',.65+.35*Math.abs(Math.sin(t*8)),Math.min(18,uw*.20));soundAt(t,.09,'heartbeat');soundAt(t,.54,'heartbeat')
    }else{
     let f=Math.sin(Math.PI*t)**.65;ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=f;let beam=ctx.createLinearGradient(x,y-h,x,y+h*.75);beam.addColorStop(0,'#79ffbe00');beam.addColorStop(.45,'#60ffb467');beam.addColorStop(1,'#baffdb11');ctx.fillStyle=beam;ctx.fillRect(x-uw*.62,y-h,uw*1.24,h*1.75);halo(x,y,uw*1.9,'#38ff975e');ring(x,y+h*.5,uw*(.91+Math.sin(t*6)*.13),'#80ffb6',f,.35);ring(x,y-h*.25,uw*.87,'#a7ffc9',f*.8,.25);for(let j=0;j<(compact?24:48);j++){let v=(t*1.5+rnd(j+9))%1,xx=x+Math.cos(j*2+v*tau)*uw*(.22+rnd(j)*.65),yy=y+h*.65-v*h*1.7;halo(xx,yy,2+rnd(j+1)*5,'#9cffc8b0')}ctx.restore();
     if(a&&a.id!==g.id&&kind==='rescue'){let q=sm(t/.38);halo(a.x+(x-a.x)*q,a.y+(y-a.y)*q,uw*.44,'#8effc8a0')}
     if(t>.3){let v=clamp((t-.3)/.66),amount=Number(event.amount)||0;if(amount>0){for(let j=0;j<Math.min(amount,5);j++){let offset=(j-(Math.min(amount,5)-1)/2)*uw*.23;heart(x+offset,y-h*.57-v*h*.25,uw*.095,true,'#82ffbd',1-v)}}
      const title=kind==='revive'?'救援成功':amount>0?'＋'+amount+' 體力':'救援';label(x,y-h*.63,title,'#a1ffca',1-sm((t-.7)/.3),Math.min(24,uw*.23))}
     soundAt(t,.10,'heal');if(kind!=='revive')soundAt(t,.53,'heart')
    }
    ctx.restore();for(const im of hidden)if(!frameHidden.has(im))im.classList.remove('pw20A6Moved');hidden=frameHidden;raf=requestAnimationFrame(frame)
   }catch(e){for(const im of frameHidden)im.classList.remove('pw20A6Moved');c.cancelCinema35()}
  }
  raf=requestAnimationFrame(frame);return c;
 }
 function cancel(){for(const c of [...current])c.cancelCinema35();for(const g of groups)sgs172Cancel(g);groups.clear()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
 return {play,cancel,stats:()=>({...feedback,active:current.size})}
 })();
 window.PW20A6=pw20A6;
 // Use identical scheduler lifecycle classes and cancellation handles. Preserve
 // every other weapon, skill, terminal, and death effect from Alpha 5b.
 if(typeof sgs163PlayWeapon==='function'){
 const old=sgs163PlayWeapon;
 sgs163PlayWeapon=function(e,valid,compact=false,withSound=false){
  if(['dodge','block'].includes(e?.result)){const c=pw20A6.play(e.result,e,valid,compact,withSound);if(c){sgs166Claim(e);return c}}
  return old(e,valid,compact,withSound)
 };
 }
 if(typeof sgs167PlayLife==='function'){
 const old=sgs167PlayLife;
 sgs167PlayLife=function(e,valid,compact=false,withSound=false){
  if(['heal','rescue','revive','danger'].includes(e?.kind)){const c=pw20A6.play(e.kind,e,valid,compact,withSound);if(c)return c}
  return old(e,valid,compact,withSound)
 };
 }
 if(typeof sgs175Play==='function'){
 const old=sgs175Play;
 sgs175Play=function(e,valid,compact=false){
  if(e?.kind==='duel'){const c=pw20A6.play('duel',e,valid,compact,true);if(c)return c}
  return old(e,valid,compact)
 };
 }

/* Alpha 7: original approved trick choreography, cast-only for pending effects;
   card acquisition/discard animation requires a separate exact public completion. */
 const pw20A7=(()=>{
 const tau=Math.PI*2,clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>1-(1-clamp(x))**3,sm=x=>{x=clamp(x);return x*x*(3-2*x)},rnd=i=>{let z=Math.sin(i*127.1+71.2)*43758.5453;return z-Math.floor(z)};
 const names=new Set(['萬箭齊發','南蠻入侵','五穀豐登','順手牽羊','過河拆橋','無懈可擊']);
 const groupNames=new Set(['萬箭齊發','南蠻入侵','五穀豐登']);
 const activeFx=new Set(),groups=new Set(),stats={plays:0,cues:0};
 const allowed=()=>sgs16Allowed()&&!sgsRc1Rebase&&document.body.classList.contains('battle')&&previousBattle?.started&&!previousBattle?.winner;
 function cue(kind){
  if(!sgs172CanSound())return null;
  for(const g of groups)if(g.closed)groups.delete(g);
  const group=sgs172Begin('Alpha7 '+kind,2,kind==='harvest'||kind==='spread'?1.2:.86);if(!group)return null;
  try{ function osc(at,f,to,amp,len,type='sine'){if(!audio||!soundEnabled)return;let o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(amp,at+Math.min(.018,len*.23));g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[g])){o.start(at);o.stop(at+len+.02)}}
function noise(at,len,amp,f,to,q=.8){if(!audio||!soundEnabled)return;let n=Math.floor(audio.sampleRate*len),b=audio.createBuffer(1,n,audio.sampleRate),v=b.getChannelData(0);for(let i=0;i<n;i++)v[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/n)**.65;let o=audio.createBufferSource(),g=audio.createGain(),fl=audio.createBiquadFilter();o.buffer=b;fl.type='bandpass';fl.Q.value=q;fl.frequency.setValueAtTime(f,at);fl.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.value=amp;o.connect(fl);fl.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[fl,g]))o.start(at)}
function synth(kind){if(!audio||audio.state!=='running'||!soundEnabled)return;let t=audio.currentTime+.015;
 if(kind==='bow'){noise(t,.44,.25,310,2900);osc(t,.0+220,310,.12,.43,'triangle');osc(t+.40,600,140,.21,.17,'triangle')}
 if(kind==='arrows'){for(let j=0;j<9;j++)noise(t+j*.05,.23,.12,7800,950,1.5);osc(t,180,75,.20,.54)}
 if(kind==='arrowhit'){noise(t,.13,.46,5600,700);osc(t,135,45,.44,.22);osc(t+.02,1750,740,.07,.16,'triangle')}
 if(kind==='drums'){for(let j=0;j<5;j++){let a=t+j*.16;osc(a,113,34,.39,.33);noise(a,.13,.17,540,105)}}
 if(kind==='gallop'){for(let j=0;j<9;j++){let a=t+j*.085;osc(a,90+(j%2)*22,38,.23,.16);noise(a,.10,.16,650,160)}}
 if(kind==='rumble'||kind==='charge'){osc(t,152,29,.49,.74);noise(t,.62,.50,1500,100);osc(t+.08,68,28,.32,.70)}
 if(kind==='harvest'||kind==='spread'){[392,523,659,784,1047].forEach((f,i)=>{osc(t+i*.10,f,f*1.008,.11,.67);osc(t+i*.10,f*2,f*2.007,.028,.5,'triangle')});if(kind==='spread')noise(t,.42,.14,4800,1900)}
 if(kind==='chime'||kind==='receive'){[660,990,1320].forEach((f,i)=>osc(t+i*.046,f,f*.992,.10,.48,'triangle'));noise(t,.13,.12,2700,900)}
 if(kind==='stealth'||kind==='swipe'){noise(t,.50,.43,kind==='stealth'?900:7000,kind==='stealth'?3700:450,1.5);osc(t,235,48,.16,.35,'triangle')}
 if(kind==='wood'){noise(t,.38,.18,480,1500);osc(t,105,46,.12,.4)}
 if(kind==='cut'){noise(t,.23,.48,6800,950);osc(t,174,35,.34,.28)}
 if(kind==='smash'){osc(t,155,25,.68,.67);noise(t,.48,.55,3400,180);for(let j=0;j<8;j++)noise(t+j*.03,.10,.16,2000+j*300,300)}
 if(kind==='debris'){noise(t,.42,.27,2400,380);osc(t,84,35,.17,.36)}
 if(kind==='barrier'||kind==='chargeup'){osc(t,145,410,.16,.68,'sine');osc(t,390,830,.09,.71,'triangle');noise(t,.57,.24,630,5200)}
 if(kind==='shieldhit'){osc(t,220,29,.57,.65);noise(t,.38,.57,7000,600);[880,1470,2230].forEach((f,i)=>osc(t+i*.025,f,f*.63,.11,.55,'triangle'))}
 if(kind==='shards'){[1160,1530,1930,2400,2910].forEach((f,i)=>osc(t+i*.033,f,f*.44,.07,.25,'triangle'));noise(t,.30,.24,7300,1600)}
}

   synth(kind);stats.cues++;groups.add(group);sgs172Seal(group);return group
  }catch(e){sgs172Cancel(group);return null}
 }
 function records(records,v,old){
  // Inspect only new public logs. Completion gives the chooser/caster but
  // not a private card identity. For targeted completion resolve the nearest
  // preceding exact cast in the same retained public log; never guess a seat.
  if(!sgs175LogMeta(v)||!Number.isSafeInteger(old.logSeq175))return records;
  const players=v.players||[],logs=v.logs,orders=v.logOrder175;
  const out=[...records],occupied=new Set(records.map(q=>q.order175));
  for(let i=0;i<logs.length&&orders[i]>old.logSeq175;i++){
   const line=logs[i];if(occupied.has(orders[i]))continue;
   let m=players.filter(p=>line===p.name+' 選取五穀豐登'||line===p.name+' 完成 順手牽羊'||line===p.name+' 完成 過河拆橋');
   if(m.length!==1||players.filter(p=>p.name===m[0].name).length!==1)continue;
   const actor=m[0],name=line.endsWith('五穀豐登')?'五穀豐登':line.endsWith('順手牽羊')?'順手牽羊':'過河拆橋';
   let direction=null;
   if(name==='五穀豐登')direction={name,source:actor.id,target:actor.id};
   else for(let j=i+1;j<logs.length;j++){
    // Stop at intervening completion or a new action from this player.
    if(logs[j]===actor.name+' 完成 '+name)break;
    if(!logs[j].startsWith(actor.name+' 使用 '))continue;
    const e=sgs161Direction(logs[j],players);
    if(e?.name===name&&e.source===actor.id&&e.target!==actor.id)direction=e;
    break;
   }
   if(direction){direction={...direction,pw20A7Resolved:true,order175:orders[i]};out.push({line,direction,heroSkill:null,chainFx:null,order175:orders[i],display175:line});occupied.add(orders[i])}
  }
  if(out.every(q=>q.order175>0))out.sort((a,b)=>b.order175-a.order175);
  return out;
 }
 function play(e,valid,compact=false,withSound=true,counter=false){
  const name=counter?'無懈可擊':e?.name;
  if(!names.has(name)||!e||e.heroSkill||!allowed()||!valid())return null;
  const resolved=e.pw20A7Resolved===true,group=!resolved&&!counter&&groupNames.has(name),plan=group?sgs174GroupPlan(e):null;
  if(group&&!plan||!group&&!counter&&!e.target||!e.source||counter&&e.kind!=='counter')return null;
  const ids=group?plan.ids:[counter?(e.target||e.affected):e.target];
  if(!ids.every(Boolean)||(!counter&&!group&&!resolved&&e.source===e.target))return null;
  const get=()=>{
   const paths=ids.map(id=>({id,g:sgs161Geometry({source:e.source,target:id})}));
   if(paths.some(p=>!p.g))return null;
   const g=paths[0].g,b=g.box,mid=sgs168Center(g);
   const map=q=>({x:q.x+b.left,y:q.y+b.top,size:Math.max(22,q.size||40)});
   return {box:b,center:{x:mid.x+b.left,y:mid.y+b.top},source:map(g.source),targets:paths.map(p=>({...map(p.g.target),id:p.id})),g};
  };
  if(!get())return null;
  const c=document.createElement('canvas');c.className=counter?'sgs175ChainCanvas pw20A7Canvas':'sgs163aGalleryCanvas sgs161DirectionCanvas pw20A7Canvas'+(group?' sgs162GroupCanvas':'');
  c.setAttribute('aria-hidden','true');Object.assign(c.dataset,{effect:name,alpha7:resolved?'resolved':counter?'counter':'cast',layout:compact?'mobile':'desktop',sourceId:e.source,pw12ManagedAudio:'1',targetId:counter?(e.target||'tableCenter'):ids[0],targetIds:ids.join(',')});
  if(group)Object.assign(c.dataset,{groupSync:'174',groupArrivalOrder:ids.join(','),groupRelease:String(plan.release),groupSchedule:JSON.stringify(Object.fromEntries(plan.times)),groupOutcome:'cast-only',castSeq:String(e.seq)});
  if(counter)Object.assign(c.dataset,{chainFx:'175',chainSeq:String(e.seq),chainId:String(e.chain),chainKind:'counter',count:String(e.count),outcome:'response-only'});
  document.body.append(c);const ctx=c.getContext('2d');if(!ctx){c.remove();return null}
  const base=resolved?1250:counter?1720:group?2320:1800,dur=sgs169Duration(base,compact?850:1050,c),clock=group?sgs174GroupClock(dur,plan):sgs169Clock(dur),key=[previousBattle.code,previousBattle.matchId],seen=new Set(),ownGroups=new Set();
  let W=innerWidth,H=innerHeight,raf=0,last=-Infinity,closed=false,completed=false;
  c.cancelCinema35=()=>{if(closed)return;closed=true;cancelAnimationFrame(raf);if(!completed)for(const g of ownGroups)sgs172Cancel(g);activeFx.delete(c);c.remove()};
  activeFx.add(c);stats.plays++;
  function glow(x,y,r,col){r=Math.max(1,r);let g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');return g}
function halo(x,y,r,col){ctx.fillStyle=glow(x,y,r,col);ctx.fillRect(x-r,y-r,r*2,r*2)}
function line(x1,y1,x2,y2,col,width=2){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
function ring(x,y,r,col,a=1,ratio=.45,width=2){if(a<=0||r<1)return;ctx.save();ctx.globalAlpha=clamp(a);ctx.strokeStyle=col;ctx.shadowColor=col;ctx.shadowBlur=12;ctx.lineWidth=width;ctx.beginPath();ctx.ellipse(x,y,r,r*ratio,0,0,tau);ctx.stroke();ctx.restore()}
function poly(points,fill,stroke=null){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}}
function spark(x,y,t,col,count=55,power=1,up=false){if(t<0||t>1)return;ctx.save();ctx.globalCompositeOperation='lighter';for(let i=0;i<count;i++){let a=rnd(i+19)*tau,v=(.18+rnd(i+98)*.8)*Math.min(W,H)*.54*power,dx=Math.cos(a)*v*ease(t),dy=Math.sin(a)*v*ease(t)+(up?-t*H*.27:t*t*H*.12);ctx.globalAlpha=(1-t)**1.55*(.3+rnd(i+11)*.7);ctx.shadowColor=col;ctx.shadowBlur=8;line(x+dx,y+dy,x+dx-Math.cos(a)*v*.075*(1-t),y+dy-Math.sin(a)*v*.075*(1-t),col,1+rnd(i+37)*2.4)}ctx.restore()}
function slash(x,y,s,angle,t,col='#ffc77a'){if(t<0||t>1)return;ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalCompositeOperation='lighter';ctx.globalAlpha=Math.sin(Math.PI*clamp(t))**.65;let l=s*(.7+ease(t)*.6),g=ctx.createLinearGradient(-l,0,l,0);g.addColorStop(0,col.slice(0,7)+'00');g.addColorStop(.45,col);g.addColorStop(.52,'#fffdf0');g.addColorStop(1,col.slice(0,7)+'00');ctx.fillStyle=g;ctx.shadowColor=col;ctx.shadowBlur=22;ctx.beginPath();ctx.moveTo(-l,-s*.12);ctx.quadraticCurveTo(0,-s*.23,l,0);ctx.quadraticCurveTo(0,s*.2,-l,s*.04);ctx.fill();ctx.restore()}
function label(x,y,txt,col,op=1,size=18){ctx.save();ctx.globalAlpha=clamp(op);ctx.font='700 '+size+'px system-ui';ctx.textAlign='center';ctx.fillStyle=col;ctx.shadowColor=col;ctx.shadowBlur=12;ctx.fillText(txt,x,y);ctx.restore()}
function token(x,y,w,h,col='#d8af70',rot=0,alpha=1,flip=1,mark=''){ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.scale(Math.max(.06,Math.abs(flip)),1);ctx.globalAlpha=clamp(alpha);ctx.shadowColor=col;ctx.shadowBlur=14;let g=ctx.createLinearGradient(-w/2,-h/2,w/2,h/2);g.addColorStop(0,'#15232c');g.addColorStop(.55,'#4d4432');g.addColorStop(1,'#101a20');ctx.fillStyle=g;ctx.fillRect(-w/2,-h/2,w,h);ctx.lineWidth=1.7;ctx.strokeStyle=col;ctx.strokeRect(-w/2,-h/2,w,h);ctx.strokeRect(-w/2+4,-h/2+4,w-8,h-8);ctx.shadowBlur=0;ctx.strokeStyle=col;ctx.beginPath();ctx.moveTo(0,-h*.32);ctx.lineTo(w*.3,0);ctx.lineTo(0,h*.32);ctx.lineTo(-w*.3,0);ctx.closePath();ctx.stroke();ring(0,0,w*.15,col,.8,1,1);if(mark){ctx.font='700 '+Math.min(w*.18,13)+'px system-ui';ctx.fillStyle=col;ctx.textAlign='center';ctx.fillText(mark,0,h*.39)}ctx.restore()}
function trail(x1,y1,x2,y2,col,alpha=1,width=3){ctx.save();ctx.globalAlpha=alpha;ctx.globalCompositeOperation='lighter';let g=ctx.createLinearGradient(x1,y1,x2,y2);g.addColorStop(0,col.slice(0,7)+'00');g.addColorStop(1,col);ctx.shadowColor=col;ctx.shadowBlur=10;line(x1,y1,x2,y2,g,width);ctx.restore()}
function arrow(x,y,angle,sz,alpha=1){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=alpha;trail(-sz*2.4,0,-sz*.1,0,'#ffba66',.75,2.5);line(-sz*.78,0,sz*.16,0,'#d2a268',2.8);poly([[sz*.42,0],[0,-sz*.12],[sz*.06,0],[0,sz*.12]],'#fff0c0','#f3d09b');line(-sz*.70,0,-sz*.94,-sz*.13,'#c09261',1.4);line(-sz*.70,0,-sz*.94,sz*.13,'#c09261',1.4);ctx.restore()}
function horse(x,y,s,phase,alpha=1){ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.globalAlpha=alpha;ctx.fillStyle='#251811';ctx.shadowColor='#ff8d51';ctx.shadowBlur=6;ctx.beginPath();ctx.ellipse(0,0,14,6,0,0,tau);ctx.fill();poly([[6,-3],[10,-13],[18,-16],[21,-10],[16,-6],[12,3]],'#251811','#e2a266');for(let j=0;j<4;j++){let o=Math.sin(phase+j*1.8)*8,xx=j<2?-8:8;line(xx,4,xx+o,14,'#251811',3);line(xx+o,14,xx-o*.5,20,'#251811',2)}ctx.fillStyle='#3c281b';ctx.fillRect(-4,-13,8,9);ctx.beginPath();ctx.arc(0,-17,4,0,tau);ctx.fill();line(1,-13,18,-26,'#ffe0a2',1.4);poly([[-12,-2],[-20,-10],[-17,0]],'#3e2a20');ctx.restore()}
function bridge(x,y,w,h,t){let crack=clamp((t-.98)/.42),u=(t-1.04)/1.1;ctx.save();ctx.translate(x,y);let fade=1-sm((t-2.0)/.5);ctx.globalAlpha=fade;for(let i=0;i<13;i++){let xx=(i-6)*w/13,yy=-Math.sin(i/12*Math.PI)*h*.22,dx=u>0?(rnd(i+30)-.5)*w*.8*ease(u):0,dy=u>0?h*(.8*ease(u)+u*u*.9)*(.4+rnd(i)*.6):0;ctx.save();ctx.translate(xx+dx,yy+dy);ctx.rotate(u>0?(rnd(i+81)-.5)*5*ease(u):0);let g=ctx.createLinearGradient(0,-h*.1,0,h*.12);g.addColorStop(0,'#f2b16e');g.addColorStop(.45,'#8c4e2d');g.addColorStop(1,'#332319');ctx.fillStyle=g;ctx.shadowColor='#ffb777';ctx.shadowBlur=4;ctx.fillRect(-w/26,-h*.1,w/13-1,h*.20);line(-w/27,0,w/27,0,'#59331d',1);ctx.restore()}
 if(u<=0){for(let j of [-1,1]){ctx.beginPath();ctx.moveTo(-w/2,j*h*.17);ctx.quadraticCurveTo(0,-h*.65+j*h*.17,w/2,j*h*.17);ctx.strokeStyle=j>0?'#8b502b':'#d9a06c';ctx.lineWidth=4;ctx.stroke()}}
 if(crack>0&&u<.85){ctx.globalAlpha=(1-clamp(u))*fade;line(0,-h*.6,-w*.04,h*.29,'#ffcf82',2.5)}ctx.restore()}
function shield(x,y,r,t){ctx.save();ctx.translate(x,y);ctx.globalAlpha=clamp(sm((t-.15)/.45)*(1-sm((t-2.4)/.65)));ctx.globalCompositeOperation='lighter';halo(0,0,r*1.35,'#735eff77');let vertices=[];for(let i=0;i<6;i++){let a=i*tau/6-Math.PI/2;vertices.push([Math.cos(a)*r,Math.sin(a)*r])}let g=ctx.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,'#382c8a35');g.addColorStop(.75,'#5148b459');g.addColorStop(1,'#a8a4ff7c');ctx.shadowColor='#aca7ff';ctx.shadowBlur=21;ctx.strokeStyle='#c7c5ff';ctx.lineWidth=2.8;poly(vertices,g,'#d7d8ff');ring(0,0,r*.79,'#aca7ff',.8,1,2);ring(0,0,r*.52,'#88e7ff',.7,1,1.4);for(let j=0;j<6;j++){let a=j*tau/6+t*.65;line(Math.cos(a)*r*.64,Math.sin(a)*r*.64,Math.cos(a+.2)*r*.87,Math.sin(a+.2)*r*.87,'#ceccff',1.7)}ctx.restore()}

  function fire(t,at,k,key=at){if(!withSound||t<at||seen.has(key))return;seen.add(key);let q=cue(k);if(q)ownGroups.add(q)}
  function frame(now){
   try{
    if(closed||!c.isConnected||!allowed()||!valid()||previousBattle.code!==key[0]||previousBattle.matchId!==key[1]){c.cancelCinema35();return}
    if(now-last<(compact?30:20)){raf=requestAnimationFrame(frame);return}last=now;
    const t=clock.step(now);if(t>=1){completed=true;c.cancelCinema35();return}
    const geo=get();if(!geo){c.cancelCinema35();return}
    W=innerWidth;H=innerHeight;let d=Math.min(devicePixelRatio||1,compact?1:1.5);if(c.width!==Math.round(W*d)||c.height!==Math.round(H*d)){c.width=Math.round(W*d);c.height=Math.round(H*d)}
    ctx.setTransform(c.width/W,0,0,c.height/H,0,0);ctx.clearRect(0,0,W,H);
    const {box,center:m,source:a,targets:p}=geo,b=p[0],r=Math.min(box.width,box.height),w=Math.max(compact?27:40,Math.min(r*.20,Math.max(a.size,b.size),110)),h=w*1.39,sz=compact?12:18;
    ctx.save();ctx.beginPath();ctx.rect(box.left,box.top,box.width,box.height);ctx.clip();
    if(resolved){
     const from=name==='五穀豐登'?m:b,to=name==='過河拆橋'?m:a,col=name==='順手牽羊'?'#8debc8':name==='過河拆橋'?'#ffad77':'#ffdc7b',v=sm((t-.12)/.57),x=from.x+(to.x-from.x)*v,y=from.y+(to.y-from.y)*v-Math.sin(v*Math.PI)*Math.min(r*.18,h*.7);
     if(v<.995){trail(from.x,from.y,x,y,col,.84,4);token(x,y,w*.54,h*.54,col,.20*Math.sin(v*tau),1,Math.cos(v*.5*Math.PI)+.1,'')}
     let u=(t-.68)/.31;if(u>=0&&u<1){halo(to.x,to.y,w*1.4,col+'85');ring(to.x,to.y,w*(.42+u*.85),col,1-u,1);spark(to.x,to.y,u,col,compact?18:37,.55,true);label(to.x,to.y-w*.6,name==='過河拆橋'?'棄置卡牌':'取得卡牌',col,1-u,sz)}
     fire(t,.1,name==='順手牽羊'?'swipe':name==='過河拆橋'?'debris':'spread');fire(t,.66,name==='過河拆橋'?'wood':'receive')
    }else if(name==='萬箭齊發'){
     const f=sm(t/.18)*(1-sm((t-.28)/.22));ctx.save();ctx.globalAlpha=f;halo(a.x,a.y,w*1.4,'#ffbb6666');ring(a.x,a.y,w*.85,'#ffdb96',f,.55);ctx.restore();
     for(let j=0;j<p.length;j++){const q=p[j],at=plan.times.get(q.id),flight=clamp((t-plan.release)/(at-plan.release));
      for(let i=0;i<(compact?8:15);i++){let v=clamp((flight-rnd(i+9)*.22)/.78);if(v<=0||v>=1)continue;let sx=a.x+(rnd(i+2)-.5)*w*.7,sy=a.y+(rnd(i+7)-.5)*w*.45,ex=q.x+(rnd(i+12)-.5)*q.size*.58,ey=q.y+(rnd(i+22)-.5)*q.size*.55,x=sx+(ex-sx)*v,y=sy+(ey-sy)*v-Math.sin(v*Math.PI)*r*.13;arrow(x,y,Math.atan2(ey-sy-r*.13*Math.PI*Math.cos(v*Math.PI),ex-sx),w*(.16+rnd(i)*.18),.9)}
      let u=(t-at)/.24;if(u>=0&&u<1){ring(q.x,q.y,w*(.23+ease(u)*.94),'#f9d6a2',1-u,1);spark(q.x,q.y,u,'#f8d7a5',compact?12:24,.48)}
      fire(t,at,'arrowhit','arrival-'+q.id)
     }fire(t,.06,'bow');fire(t,plan.release,'arrows');label(m.x,m.y+w*.8,'箭雨來襲','#f4d29c',1-sm((t-.78)/.22),sz)
    }else if(name==='南蠻入侵'){
     let v=sm((t-.06)/.25)*(1-sm((t-.8)/.2));halo(m.x,m.y,r*.23,'#f69a4a39');
     for(let j=0;j<p.length;j++){const q=p[j],at=plan.times.get(q.id),u=(t-plan.release)/(at-plan.release);for(let i=0;i<(compact?3:6);i++){let z=clamp((u-rnd(i+j*9)*.19)/.81);if(z<=0||z>=1)continue;let x=a.x+(q.x-a.x)*z+(rnd(i+4)-.5)*w*.6,y=a.y+(q.y-a.y)*z+(rnd(i+25)-.5)*w*.45,sc=w/43*(.55+z*.45);ctx.save();ctx.translate(x,y);if(q.x<a.x)ctx.scale(-1,1);horse(0,0,sc,t*50+i,.75*(1-sm((z-.86)/.14)));ctx.restore();halo(x,y+w*.19,w*.34,'#e7a66233')}
      let qv=(t-at)/.25;if(qv>=0&&qv<1){ring(q.x,q.y,w*(.25+ease(qv)*1.3),'#ffaf72',1-qv,.42,3);spark(q.x,q.y,qv,'#dca36e',compact?14:24,.45)}
      if(j===0||j===p.length-1)fire(t,at,'rumble','arrival-'+q.id)
     }for(let i=0;i<4;i++){let x=m.x+(i-1.5)*w*.42,y=m.y-w*.23,sc=w*.45;ctx.save();ctx.globalAlpha=v;line(x,y-sc,x,y+sc*.2,'#f5c385',2);poly([[x,y-sc],[x+sc*.65,y-sc*.85],[x+sc*.40,y-sc*.55],[x,y-sc*.60]],'#8c2e1d','#dd9d5f');ctx.restore()}fire(t,.05,'drums');fire(t,plan.release,'gallop');label(m.x,m.y+w*.8,'軍勢來襲','#ffab71',v,sz)
    }else if(name==='五穀豐登'){
     let f=sm(t/.22)*(1-sm((t-.8)/.2));ctx.save();ctx.globalAlpha=f;halo(m.x,m.y,r*.27,'#ffd26565');ring(m.x,m.y,w*1.5,'#ffdb7b',f,.42);ring(m.x,m.y,w*1.9,'#ffdb7b',f*.65,.42);
     for(let j=0;j<(compact?16:30);j++){let u=(t*1.5+rnd(j))%1,ang=j*2.4+t*3;halo(m.x+Math.cos(ang)*w*(.6+u),m.y+Math.sin(ang)*w*.28-u*w*.7,2+rnd(j+6)*4,'#ffdd8580')}ctx.restore();
     // Public shared spread only; individual picks are separate confirmed records.
     for(let i=0;i<p.length;i++){let spread=sm((t-.16-i*.015)/.30),x=m.x+(i-(p.length-1)/2)*Math.min(w*.42,box.width*.68/p.length)*spread,y=m.y-h*.1-Math.sin(i/Math.max(1,p.length-1)*Math.PI)*h*.16;
      if(spread>0)token(x,y,w*.39,h*.39,'#ffdc7b',(i-(p.length-1)/2)*.09,f,Math.cos((1-spread)*Math.PI*1.5),'');
      let u=(t-plan.times.get(p[i].id))/.24;if(u>=0&&u<1){ring(p[i].x,p[i].y,w*(.4+.7*u),'#ffdf92',(1-u)*.6,1);fire(t,plan.times.get(p[i].id),'chime','arrival-'+p[i].id)}}
     fire(t,.06,'harvest');fire(t,.3,'spread');label(m.x,m.y+h*.5,'公開選牌','#ffdf92',f,sz)
    }else if(name==='順手牽羊'){
     let f=sm(t/.2)*(1-sm((t-.7)/.3)),v=sm((t-.25)/.48),x=a.x+(b.x-a.x)*v,y=a.y+(b.y-a.y)*v-Math.sin(v*Math.PI)*r*.13;
     for(let i=0;i<15;i++){let z=clamp(v-i*.034);ctx.save();ctx.globalAlpha=f*(1-i/16);halo(a.x+(b.x-a.x)*z,a.y+(b.y-a.y)*z-Math.sin(z*Math.PI)*r*.13,4+rnd(i)*8,'#8dffc980');ctx.restore()}ring(b.x,b.y,w*.66,'#8debc8',f,1);if(t>.45)token(b.x,b.y,w*.46,h*.46,'#8debc8',.08*Math.sin(t*16),f);label(m.x,m.y+w*.7,'指定目標','#8debc8',f,sz);fire(t,.08,'stealth');fire(t,.38,'swipe')
    }else if(name==='過河拆橋'){
     const q=t*2.8,f=sm(t/.19);ctx.save();ctx.globalAlpha=f;bridge(m.x,m.y,w*2.8,h*.57,q);ctx.restore();slash(m.x,m.y,w*1.7,-.65,(q-.72)/.68,'#ffdaac');let u=(q-1.05)/1.10;if(u>=0&&u<1){halo(m.x,m.y,r*.27,'#ff945c7c');ring(m.x,m.y,w*(.4+ease(u)*2),'#ffb577',1-u,.52,3);spark(m.x,m.y,u,'#ffc080',compact?30:65,.9)}ring(b.x,b.y,w*.65,'#ffad77',f*(1-sm((t-.7)/.3)),1);fire(t,.1,'wood');fire(t,.32,'cut');fire(t,.4,'smash')
    }else if(counter){
     // Every counter response is an intervening link, not a final negation.
     // Preserve original settle event for confirmed cancelled/restored outcome.
     const q=t*3.1,col=e.count%2?'#b6b4ff':'#91eaff',sr=Math.max(34,Math.min(r*.19,w*1.12)),dest=e.target?b:m,v=sm((t-.2)/.26),x=a.x+(dest.x-a.x)*v,y=a.y+(dest.y-a.y)*v;
     shield(dest.x,dest.y,sr,q);if(v<1&&t>.14){trail(a.x,a.y,x,y,col,.8,4);token(x,y,w*.42,h*.42,col,.14,.9)}let u=(t-.48)/.44;if(u>=0&&u<1){halo(dest.x,dest.y,sr*2.3,col+'8c');ring(dest.x,dest.y,sr*(.7+u*1.6),col,1-u,1,3);spark(dest.x,dest.y,u,col,compact?30:65,.85)}
     label(dest.x,dest.y+sr+15,'第 '+e.count+' 次反制',col,1-sm((t-.8)/.2),sz);fire(t,.08,'barrier');fire(t,.35,'chargeup');fire(t,.48,'shieldhit');fire(t,.63,'shards')
    }
    ctx.restore();raf=requestAnimationFrame(frame)
   }catch(e){c.cancelCinema35()}
  }
  raf=requestAnimationFrame(frame);return c;
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden){for(const c of [...activeFx])c.cancelCinema35();for(const g of groups)sgs172Cancel(g);groups.clear()}});
 return {play,records,stats:()=>({...stats,active:activeFx.size})}
 })();
 window.PW20A7=pw20A7;
 if(typeof sgs175Notices==='function'){
  const base=sgs175Notices;sgs175Notices=function(lines,v,old){return pw20A7.records(base(lines,v,old),v,old)};
 }
 if(typeof sgs161PlayDirection==='function'){
  const base=sgs161PlayDirection;sgs161PlayDirection=function(e,valid,compact=false,withSound=false){
   return pw20A7.play(e,valid,compact,withSound)||base(e,valid,compact,withSound)
  };
 }
 if(typeof trickEffect25==='function'){
  const base=trickEffect25;trickEffect25=function(name,direction){
   if(direction?.name===name&&!window.PWSgs135?.compact()&&sgs16Allowed()){
    const b=previousBattle;sgs161ClearDesktop();sgs16ClearDesktop();
    const c=pw20A7.play(direction,()=>!window.PWSgs135?.compact()&&previousBattle?.started&&!previousBattle.winner&&previousBattle.code===b?.code&&previousBattle.matchId===b?.matchId,false,true);
    if(c){sgs161DesktopCanvas=c;return}
   }
   return base(name,direction)
  };
 }
 if(typeof sgs175Play==='function'){
  const base=sgs175Play;sgs175Play=function(e,valid,compact=false){
   if(e?.kind==='counter'){const c=pw20A7.play(e,valid,compact,true,true);if(c)return c}
   return base(e,valid,compact)
  };
 }

/* V2.0.1: use the approved Alpha 6 duel cinematic at the initial card cast.
    Response events retain their original queue path. The cast is cosmetic. */
 function pw201DuelCast(e,valid,compact=false,withSound=true){
  if(e?.name!=='決鬥'||e.group||e.heroSkill||!e.source||!e.target||e.source===e.target)return null;
  const c=pw20A6.play('duel',e,valid,compact,withSound);
  if(c){c.classList.add('sgs161DirectionCanvas');c.dataset.duelStage='cast'}
  return c;
 }
 if(typeof sgs161PlayDirection==='function'){
  const base=sgs161PlayDirection;
  sgs161PlayDirection=function(e,valid,compact=false,withSound=false){
   return pw201DuelCast(e,valid,compact,withSound)||base(e,valid,compact,withSound);
  };
 }
 if(typeof trickEffect25==='function'){
  const base=trickEffect25;
  trickEffect25=function(name,direction){
   if(name==='決鬥'&&direction?.name===name&&!window.PWSgs135?.compact()&&sgs16Allowed()){
    const b=previousBattle;
    sgs161ClearDesktop();sgs16ClearDesktop();
    const c=pw201DuelCast(direction,()=>!window.PWSgs135?.compact()&&previousBattle?.started&&!previousBattle.winner&&previousBattle.code===b?.code&&previousBattle.matchId===b?.matchId,false,true);
    if(c){sgs161DesktopCanvas=c;return}
   }
   return base(name,direction);
  };
 }

/* Alpha 8a: approved equipment art and audio on confirmed public combat events.
   No game actions, HP mutations, invented costs, or hidden-card reads. */
 const pw20A8=(()=>{
 const tau=Math.PI*2,clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>1-(1-clamp(x))**3,sm=x=>{x=clamp(x);return x*x*(3-2*x)},rnd=i=>{let z=Math.sin(i*127.1+71.2)*43758.5453;return z-Math.floor(z)};
 const modes=[
 {name:'青龍偃月刀',color:'#86ffbd',dur:3.25,desc:'翡翠金紋偃月刀蓄氣，披金角、龍鱗與鬚爪的青龍橫跨戰場，最後龍吟伴隨翡翠金色雙刃與強烈震波。',cues:[[.20,'chargeup'],[.45,'rush'],[.78,'dragon'],[1.47,'heavy'],[1.70,'shards']]},
{name:'丈八蛇矛',color:'#ff514e',dur:3.15,desc:'赤紅蛇矛吸收火色氣流，六重赤焰矛影高速穿刺，最後巨型紅光、火星與爆炸震波將武將震退。多重矛影為演出，不代表多次傷害。',cues:[[.18,'chargeup'],[.42,'rush'],[.69,'thrust'],[.87,'thrust'],[1.05,'thrust'],[1.23,'thrust'],[1.41,'thrust'],[1.71,'heavy'],[1.90,'debris']]},
{name:'方天畫戟',color:'#e7b5ff',dur:2.85,desc:'武將衝鋒，旋轉畫戟掀起紫金旋風，環形刃光交錯，最後斬擊震退對方。',cues:[[.30,'rush'],[.70,'vortex'],[1.48,'heavy']]},
{name:'麒麟弓',color:'#ffe09a',dur:2.88,desc:'弓弦凝聚金光，形成巨型箭矢，貫穿戰場後爆發金色衝擊波。',cues:[[.20,'bow'],[.90,'chargeup'],[1.30,'arrows'],[1.69,'heavy']]},
{name:'諸葛連弩',color:'#98eaff',dur:2.75,desc:'弩機高速發射，六重箭影及青藍尾焰，最後一組箭矢造成視覺衝擊。不額外增加傷害。',cues:[[.31,'bow'],[.70,'rapid'],[1.15,'rapid'],[1.68,'hit']]},
{name:'雷霆戰戟',color:'#a4bfff',dur:3.10,desc:'戰戟集結藍紫電弧，攻擊時多道雷電從上方劈落，引發雷光爆炸和低頻轟鳴。',cues:[[.24,'chargeup'],[.76,'electric'],[1.40,'electric'],[1.58,'thunder']]},
{name:'鎮岳槌',color:'#ffad61',dur:3.05,desc:'沉重武將舉槌蓄力，重砸後強烈擊退，地面出現裂痕、碎石與厚重震波。',cues:[[.26,'rumble'],[.74,'rush'],[1.67,'quake'],[1.91,'debris']]},
{name:'防具破壞',color:'#c6e5ff',dur:2.82,desc:'金屬盾浮現擋在武將身前，猛擊後盾面裂開，金屬碎片爆散、火花與破盾回音。',cues:[[.25,'barrier'],[.78,'rush'],[1.47,'shieldhit'],[1.67,'shards']]}];

 const contacts=[1.47,1.71,1.48,1.69,1.68,1.58,1.67,1.47],active=new Set(),stats={plays:0,cues:0};
 function cue(kind,priority){
  if(!sgs172CanSound())return null;
  const group=sgs172Begin('Alpha8 '+kind,priority,1.0);if(!group)return null;
  try{ function osc(at,f,to,amp,len,type='sine'){if(!audio||!soundEnabled)return;let o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(amp,at+Math.min(.018,len*.23));g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[g])){o.start(at);o.stop(at+len+.02)}}
function noise(at,len,amp,f,to,q=.8){if(!audio||!soundEnabled)return;let n=Math.floor(audio.sampleRate*len),b=audio.createBuffer(1,n,audio.sampleRate),v=b.getChannelData(0);for(let i=0;i<n;i++)v[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/n)**.65;let o=audio.createBufferSource(),g=audio.createGain(),fl=audio.createBiquadFilter();o.buffer=b;fl.type='bandpass';fl.Q.value=q;fl.frequency.setValueAtTime(f,at);fl.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.value=amp;o.connect(fl);fl.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[fl,g]))o.start(at)}
function synth(kind){if(!audio||audio.state!=='running'||!soundEnabled)return;let t=audio.currentTime+.015;
 if(kind==='bow'){noise(t,.44,.25,310,2900);osc(t,.0+220,310,.12,.43,'triangle');osc(t+.40,600,140,.21,.17,'triangle')}
 if(kind==='arrows'){for(let j=0;j<9;j++)noise(t+j*.05,.23,.12,7800,950,1.5);osc(t,180,75,.20,.54)}
 if(kind==='arrowhit'){noise(t,.13,.46,5600,700);osc(t,135,45,.44,.22);osc(t+.02,1750,740,.07,.16,'triangle')}
 if(kind==='drums'){for(let j=0;j<5;j++){let a=t+j*.16;osc(a,113,34,.39,.33);noise(a,.13,.17,540,105)}}
 if(kind==='gallop'){for(let j=0;j<9;j++){let a=t+j*.085;osc(a,90+(j%2)*22,38,.23,.16);noise(a,.10,.16,650,160)}}
 if(kind==='rumble'||kind==='charge'){osc(t,152,29,.49,.74);noise(t,.62,.50,1500,100);osc(t+.08,68,28,.32,.70)}
 if(kind==='harvest'||kind==='spread'){[392,523,659,784,1047].forEach((f,i)=>{osc(t+i*.10,f,f*1.008,.11,.67);osc(t+i*.10,f*2,f*2.007,.028,.5,'triangle')});if(kind==='spread')noise(t,.42,.14,4800,1900)}
 if(kind==='chime'||kind==='receive'){[660,990,1320].forEach((f,i)=>osc(t+i*.046,f,f*.992,.10,.48,'triangle'));noise(t,.13,.12,2700,900)}
 if(kind==='stealth'||kind==='swipe'){noise(t,.50,.43,kind==='stealth'?900:7000,kind==='stealth'?3700:450,1.5);osc(t,235,48,.16,.35,'triangle')}
 if(kind==='wood'){noise(t,.38,.18,480,1500);osc(t,105,46,.12,.4)}
 if(kind==='cut'){noise(t,.23,.48,6800,950);osc(t,174,35,.34,.28)}
 if(kind==='smash'){osc(t,155,25,.68,.67);noise(t,.48,.55,3400,180);for(let j=0;j<8;j++)noise(t+j*.03,.10,.16,2000+j*300,300)}
 if(kind==='debris'){noise(t,.42,.27,2400,380);osc(t,84,35,.17,.36)}
 if(kind==='barrier'||kind==='chargeup'){osc(t,145,410,.16,.68,'sine');osc(t,390,830,.09,.71,'triangle');noise(t,.57,.24,630,5200)}
 if(kind==='shieldhit'){osc(t,220,29,.57,.65);noise(t,.38,.57,7000,600);[880,1470,2230].forEach((f,i)=>osc(t+i*.025,f,f*.63,.11,.55,'triangle'))}
 if(kind==='rush'){noise(t,.31,.37,640,5900);osc(t,156,47,.18,.3)}
 if(kind==='dragon'){osc(t,75,145,.30,.72,'triangle');noise(t,.57,.42,380,2500);osc(t+.19,190,70,.25,.56)}
 if(kind==='thrust'){noise(t,.20,.45,6800,950);osc(t,1700,640,.085,.18,'triangle')}
 if(kind==='vortex'){for(let i=0;i<4;i++)noise(t+i*.10,.32,.19,1400+i*900,400);osc(t,78,42,.34,.6)}
 if(kind==='rapid'){for(let i=0;i<3;i++){noise(t+i*.105,.11,.36,6100,1300);osc(t+i*.105,800,280,.09,.13,'triangle')}}
 if(kind==='electric'){for(let i=0;i<5;i++)noise(t+i*.055,.13,.18,5900+i*300,900,2);osc(t,92,130,.18,.4,'sawtooth')}
 if(kind==='hit'||kind==='heavy'||kind==='thunder'||kind==='quake'){let big=kind!=='hit';osc(t,big?170:132,24,big?.67:.36,.63);noise(t,big?.52:.29,big?.52:.36,big?4800:3100,160);osc(t+.08,65,27,.28,.78);if(kind==='thunder')for(let i=0;i<5;i++)noise(t+.08+i*.07,.25,.24,8000,700);if(kind==='quake')for(let i=0;i<5;i++)noise(t+.11+i*.07,.16,.15,1500,250)}
 if(kind==='shards'){[1160,1530,1930,2400,2910].forEach((f,i)=>osc(t+i*.033,f,f*.44,.07,.25,'triangle'));noise(t,.30,.24,7300,1600)}
}

   synth(kind);sgs172Seal(group);stats.cues++;return group;
  }catch(err){sgs172Cancel(group);return null}
 }
 function play(e,valid,compact=false,withSound=false){
  const n=e?.result==='shieldBreak'?7:e?.result==='hit'?modes.slice(0,7).findIndex(m=>m.name===e.weapon):-1;
  if(n<0||!e.source||!e.target||e.source===e.target||n!==7&&!(Number.isFinite(Number(e.amount))&&Number(e.amount)>0)||!sgs16Allowed()||!valid()||sgsRc1Rebase)return null;
  const get=()=>sgs161Geometry(e);if(!get())return null;
  const c=document.createElement('canvas'),p=modes[n],col=p.color,profile={...sgs163WeaponProfile(e.weapon),color:col,accent:col};
  c.className='sgs163WeaponCanvas pw20A8Canvas';c.setAttribute('aria-hidden','true');
  Object.assign(c.dataset,{alpha8:p.name,effect:p.name,result:e.result,sourceId:e.source,targetId:e.target,combatSeq:String(e.seq??''),damage:n===7?'':String(e.amount),layout:compact?'mobile':'desktop',pw12ManagedAudio:'1'});
  Object.assign(c.style,{position:'fixed',pointerEvents:'none',zIndex:'26',display:'block',margin:'0',padding:'0',border:'0',background:'transparent'});
  document.body.append(c);const ctx=c.getContext('2d');if(!ctx){c.remove();return null}
  const timing=sgs173WeaponTiming(e),contact=timing.contact,hitAt=contacts[n],dur=sgs169Duration(p.dur*1000,compact?1200:1500,c),clock=sgs173ContactClock(dur,contact),gate=sgs176FrameGate(compact,c),impactArt=sgs167Art(ctx);
  const key=[previousBattle?.code,previousBattle?.matchId],seen=new Set(),ownGroups=new Set(),playAudio=withSound&&sgs166Claim(e);
  let raf=0,closed=false,completed=false,done,W=1,H=1,lastFrame=-Infinity;
  c.finishedWeapon=new Promise(r=>done=r);c.cancelCinema35=()=>{if(closed)return;closed=true;cancelAnimationFrame(raf);sgsRc2aClearLunge(c);pw20ClearRecoil(c);if(!completed)for(const q of ownGroups)sgs172Cancel(q);c.remove();active.delete(c);done()};
  active.add(c);stats.plays++;
  function glow(x,y,r,col){r=Math.max(1,r);let g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');return g}
function halo(x,y,r,col){ctx.fillStyle=glow(x,y,r,col);ctx.fillRect(x-r,y-r,r*2,r*2)}
function line(x1,y1,x2,y2,col,width=2){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
function ring(x,y,r,col,a=1,ratio=.45,width=2){if(a<=0||r<1)return;ctx.save();ctx.globalAlpha=clamp(a);ctx.strokeStyle=col;ctx.shadowColor=col;ctx.shadowBlur=12;ctx.lineWidth=width;ctx.beginPath();ctx.ellipse(x,y,r,r*ratio,0,0,tau);ctx.stroke();ctx.restore()}
function poly(points,fill,stroke=null){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}}
function spark(x,y,t,col,count=55,power=1,up=false){if(t<0||t>1)return;ctx.save();ctx.globalCompositeOperation='lighter';for(let i=0;i<Math.ceil(count*(compact?.30:.55));i++){let a=rnd(i+19)*tau,v=(.18+rnd(i+98)*.8)*Math.min(W,H)*.54*power,dx=Math.cos(a)*v*ease(t),dy=Math.sin(a)*v*ease(t)+(up?-t*H*.27:t*t*H*.12);ctx.globalAlpha=(1-t)**1.55*(.3+rnd(i+11)*.7);ctx.shadowColor=col;ctx.shadowBlur=0;line(x+dx,y+dy,x+dx-Math.cos(a)*v*.075*(1-t),y+dy-Math.sin(a)*v*.075*(1-t),col,1+rnd(i+37)*2.4)}ctx.restore()}
function slash(x,y,s,angle,t,col='#ffc77a'){if(t<0||t>1)return;ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalCompositeOperation='lighter';ctx.globalAlpha=Math.sin(Math.PI*clamp(t))**.65;let l=s*(.7+ease(t)*.6),g=ctx.createLinearGradient(-l,0,l,0);g.addColorStop(0,col.slice(0,7)+'00');g.addColorStop(.45,col);g.addColorStop(.52,'#fffdf0');g.addColorStop(1,col.slice(0,7)+'00');ctx.fillStyle=g;ctx.shadowColor=col;ctx.shadowBlur=22;ctx.beginPath();ctx.moveTo(-l,-s*.12);ctx.quadraticCurveTo(0,-s*.23,l,0);ctx.quadraticCurveTo(0,s*.2,-l,s*.04);ctx.fill();ctx.restore()}
function label(x,y,txt,col,op=1,size=18){ctx.save();ctx.globalAlpha=clamp(op);ctx.font='700 '+size+'px system-ui';ctx.textAlign='center';ctx.fillStyle=col;ctx.shadowColor=col;ctx.shadowBlur=12;ctx.fillText(txt,x,y);ctx.restore()}
function trail(x1,y1,x2,y2,col,alpha=1,width=3){ctx.save();ctx.globalAlpha=alpha;ctx.globalCompositeOperation='lighter';let g=ctx.createLinearGradient(x1,y1,x2,y2);g.addColorStop(0,col.slice(0,7)+'00');g.addColorStop(1,col);ctx.shadowColor=col;ctx.shadowBlur=10;line(x1,y1,x2,y2,g,width);ctx.restore()}
function arrow(x,y,angle,sz,alpha=1){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=alpha;trail(-sz*2.4,0,-sz*.1,0,'#ffba66',.75,2.5);line(-sz*.78,0,sz*.16,0,'#d2a268',2.8);poly([[sz*.42,0],[0,-sz*.12],[sz*.06,0],[0,sz*.12]],'#fff0c0','#f3d09b');line(-sz*.70,0,-sz*.94,-sz*.13,'#c09261',1.4);line(-sz*.70,0,-sz*.94,sz*.13,'#c09261',1.4);ctx.restore()}
function weapon(x,y,s,angle,type,col,alpha=1){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(s,s);ctx.globalAlpha=alpha;ctx.shadowColor=col;ctx.shadowBlur=10;let metal=ctx.createLinearGradient(-10,-14,15,16);metal.addColorStop(0,'#f9f7df');metal.addColorStop(.23,'#a0b5bb');metal.addColorStop(.55,'#45566a');metal.addColorStop(.82,'#e0dfcc');metal.addColorStop(1,'#717c88');
 line(-70,0,37,0,'#392e24',5);line(-70,-1,37,-1,'#bd8b51',1.5);
 if(type==='blade'){poly([[25,-3],[31,-14],[48,-20],[77,-15],[60,-7],[51,13],[32,16],[25,6]],metal,col);line(34,-12,65,-15,'#f0ffeb',1.5)}
 if(type==='spear'){poly([[30,-4],[40,-15],[46,-7],[63,-11],[77,0],[60,11],[44,5],[38,11],[30,3]],metal,col)}
 if(type==='halberd'||type==='thunder'){poly([[22,-4],[37,-8],[35,-21],[55,-15],[72,-2],[52,5],[53,21],[36,16],[36,5],[22,5]],metal,col);poly([[43,-5],[84,0],[43,6]],metal,col)}
 if(type==='hammer'){ctx.fillStyle=metal;ctx.fillRect(25,-22,37,44);ctx.strokeStyle=col;ctx.lineWidth=2;ctx.strokeRect(25,-22,37,44);line(31,-20,31,20,'#e9d1a3',4);line(55,-20,55,20,'#513d2b',4);poly([[40,-11],[50,0],[40,11],[32,0]],'#956d3b','#f9cc82')}
 ctx.restore()}
function dragon(x,y,r,t){if(t<=0||t>=1)return;ctx.save();ctx.globalCompositeOperation='source-over';let a=Math.sin(Math.PI*t)**.45;ctx.globalAlpha=a;const pts=[];for(let i=0;i<=38;i++){let u=i/38,ang=-2.4+u*4.5+t*2.1,rad=r*(.55+.55*u),xx=x+Math.cos(ang)*rad,yy=y+Math.sin(ang)*rad*.66;pts.push([xx,yy])}ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();pts.forEach(([xx,yy],i)=>i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy));ctx.shadowColor='#37ffb0';ctx.shadowBlur=20;ctx.strokeStyle='#1dc78bad';ctx.lineWidth=r*.22;ctx.stroke();ctx.shadowBlur=5;ctx.strokeStyle='#174b3e';ctx.lineWidth=r*.15;ctx.stroke();ctx.strokeStyle='#91efb7';ctx.lineWidth=r*.05;ctx.stroke();
 for(let i=2;i<pts.length-2;i+=2){let [xx,yy]=pts[i],ang=Math.atan2(pts[i+1][1]-yy,pts[i+1][0]-xx);ctx.save();ctx.translate(xx,yy);ctx.rotate(ang);ctx.shadowBlur=2;ctx.lineWidth=1.3;poly([[-r*.055,0],[-r*.07,-r*.12],[r*.055,-r*.06]],'#3f9270','#aff6c4');ctx.restore()}
 let [hx,hy]=pts.at(-1),[px,py]=pts.at(-2),ang=Math.atan2(hy-py,hx-px);ctx.translate(hx,hy);ctx.rotate(ang);ctx.scale(r/100,r/100);ctx.shadowBlur=4;ctx.lineWidth=1.15;poly([[-13,-5],[-5,-17],[12,-20],[25,-12],[43,-5],[28,1],[37,9],[19,13],[5,8],[-13,4]],'#347e5e','#c6f6cc');poly([[-1,-15],[-23,-33],[4,-22],[13,-17]],'#83ba75','#caffbb');poly([[7,-13],[0,-29],[18,-18]],'#a5cc82','#d7ffca');halo(17,-8,10,'#ffffb5aa');ctx.fillStyle='#fff8c5';ctx.fillRect(15,-10,6,3);ctx.fillStyle='#13372c';ctx.fillRect(18,-10,1.5,3);line(22,3,35,1,'#143a29',1.1);line(31,4,50,10,'#d9ffe9',2);line(28,-3,52,-11,'#d9ffe9',2);ctx.restore()}
function bolt(x1,y1,x2,y2,t,col='#a7c7ff',thick=3,seed=0){if(t<0||t>1)return;ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=(1-t)**.4;let dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1,px=-dy/len,py=dx/len,pts=[[x1,y1]],N=12;for(let j=1;j<N;j++){let u=j/N,o=(rnd(seed+j*4+Math.floor(t*20)*7)-.5)*len*.17*Math.sin(u*Math.PI);pts.push([x1+dx*u+px*o,y1+dy*u+py*o])}pts.push([x2,y2]);ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.shadowColor=col;ctx.shadowBlur=21;ctx.strokeStyle=col;ctx.lineWidth=thick*2.8;ctx.stroke();ctx.strokeStyle='#f4faff';ctx.lineWidth=thick*.65;ctx.stroke();for(let j=2;j<N-1;j+=3){let [x,y]=pts[j],s=(rnd(seed+j+37)-.5)*len*.2;line(x,y,x+px*s+dx*.08,y+py*s+dy*.08,col,thick*.38)}ctx.restore()}
function bow(x,y,s,angle,drawn,col,rapid=false){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(s,s);ctx.shadowColor=col;ctx.shadowBlur=9;ctx.lineWidth=4;ctx.strokeStyle='#e6b875';ctx.beginPath();ctx.moveTo(-10,-42);ctx.quadraticCurveTo(37,-21,23,0);ctx.quadraticCurveTo(37,21,-10,42);ctx.stroke();line(-10,-42,-10-24*drawn,0,'#ffe7be',1.4);line(-10-24*drawn,0,-10,42,'#ffe7be',1.4);if(rapid){line(-33,0,29,0,'#9c6b3b',8);line(-31,0,25,0,'#f4d394',1.5);poly([[-18,-8],[-4,-8],[0,8],[-16,8]],'#9c9f9c','#d0d9d9')}else line(-10-24*drawn,0,43,0,'#fff0bc',2);ctx.restore()}
function cracks(x,y,r,u,col){if(u<0||u>1)return;ctx.save();ctx.translate(x,y);ctx.scale(1,.5);ctx.globalAlpha=(1-u)*.9;ctx.shadowColor=col;ctx.shadowBlur=10;for(let j=0;j<12;j++){let ang=j*tau/12+rnd(j)*.3,rr=r*(.65+rnd(j+13)*.45)*ease(u*2),xx=0,yy=0;for(let i=1;i<5;i++){let k=rr*i/4,ax=Math.cos(ang)*k+(rnd(j*9+i)-.5)*r*.16,ay=Math.sin(ang)*k+(rnd(j*9+i+20)-.5)*r*.16;line(xx,yy,ax,ay,col,3-i*.42);xx=ax;yy=ay;if(i===2)line(ax,ay,ax+Math.cos(ang+.4)*rr*.22,ay+Math.sin(ang+.4)*rr*.22,col,1.3)}}ctx.restore()}
function shieldMetal(x,y,r,t){ctx.save();ctx.translate(x,y);ctx.globalAlpha=sm(t/.4)*(1-sm((t-1.25)/.22));ctx.shadowColor='#c3e7ff';ctx.shadowBlur=19;let g=ctx.createLinearGradient(-r,-r,r,r);g.addColorStop(0,'#dff9ff');g.addColorStop(.20,'#7696af');g.addColorStop(.4,'#394d60');g.addColorStop(.60,'#b3ceda');g.addColorStop(.87,'#576a77');g.addColorStop(1,'#dfedf1');poly([[0,-r],[r*.76,-r*.61],[r*.62,r*.38],[0,r],[-r*.62,r*.38],[-r*.76,-r*.61]],g,'#f1f8ff');ctx.shadowBlur=4;line(0,-r*.8,0,r*.8,'#5b7283',3.2);line(-r*.54,-r*.33,r*.54,-r*.33,'#a7c1cf',3);ring(0,-r*.11,r*.21,'#e9f7ff',.8,1,2);ctx.restore()}
function shieldFragments(x,y,r,t){if(t<0||t>1)return;ctx.save();for(let i=0;i<38;i++){let a=rnd(i+34)*tau,v=r*(.6+rnd(i+88)*1.5)*ease(t),xx=x+Math.cos(a)*v,yy=y+Math.sin(a)*v+t*t*r*.9,s=(r*.10+rnd(i+5)*r*.18)*(1-t*.37);ctx.save();ctx.translate(xx,yy);ctx.rotate(a+t*(rnd(i+9)-.5)*10);ctx.globalAlpha=(1-t)**1.4;let g=ctx.createLinearGradient(-s,-s,s,s);g.addColorStop(0,'#ecfaff');g.addColorStop(.42,'#93a8b4');g.addColorStop(1,'#293957');poly([[-s,-s*.30],[s*.68,-s*.8],[s,s*.52],[-s*.27,s]],g,'#d7f1ff');ctx.restore()}ctx.restore()}
function royalBlade(x,y,s,angle,alpha=1,charge=.8){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(s,s);ctx.globalAlpha=alpha;ctx.lineJoin='round';ctx.lineCap='round';
 // Jade inlaid dark lacquer shaft, gold collars, elongated crescent with carved relief.
 let shaft=ctx.createLinearGradient(0,-6,0,6);shaft.addColorStop(0,'#d9c18a');shaft.addColorStop(.22,'#25544c');shaft.addColorStop(.62,'#0c2f2d');shaft.addColorStop(1,'#9a7140');ctx.shadowColor='#1fff9e';ctx.shadowBlur=12;ctx.fillStyle=shaft;ctx.fillRect(-95,-4.5,130,9);
 for(let j=0;j<11;j++){let xx=-90+j*9;line(xx,-4,xx+4,4,'#c39d54',1.15)}
 ctx.shadowBlur=4;for(const xx of [-93,-79,12,25,32]){ctx.fillStyle='#e7bf70';ctx.fillRect(xx,-6,4,12);line(xx+2,-6,xx+2,6,'#fff2b6',.9)}
 const edge=ctx.createLinearGradient(30,-45,87,16);edge.addColorStop(0,'#faffeb');edge.addColorStop(.14,'#e9cc83');edge.addColorStop(.30,'#627f79');edge.addColorStop(.48,'#ecfdf0');edge.addColorStop(.66,'#72a896');edge.addColorStop(.86,'#204942');edge.addColorStop(1,'#e7fdeb');
 ctx.beginPath();ctx.moveTo(24,-7);ctx.bezierCurveTo(36,-12,35,-21,42,-31);ctx.bezierCurveTo(56,-52,82,-52,106,-43);ctx.bezierCurveTo(94,-32,87,-17,66,-10);ctx.bezierCurveTo(62,3,54,17,37,23);ctx.bezierCurveTo(38,12,28,7,24,6);ctx.closePath();ctx.shadowColor='#62ffc4';ctx.shadowBlur=13;ctx.fillStyle=edge;ctx.fill();ctx.strokeStyle='#ffe0a0';ctx.lineWidth=1.6;ctx.stroke();
 ctx.shadowBlur=0;ctx.strokeStyle='#e6fff0';ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(43,-31);ctx.bezierCurveTo(58,-48,79,-50,103,-43);ctx.bezierCurveTo(92,-34,83,-21,66,-15);ctx.stroke();
 ctx.lineWidth=1.5;ctx.strokeStyle='#9d6e35';ctx.beginPath();ctx.moveTo(33,-2);ctx.bezierCurveTo(61,-4,39,-36,79,-38);ctx.bezierCurveTo(65,-30,61,-21,68,-19);ctx.stroke();
 for(let i=0;i<5;i++){let xx=42+i*8,yy=-16-i*4;ctx.beginPath();ctx.arc(xx,yy,3.3,Math.PI*.1,Math.PI*1.2);ctx.strokeStyle='#8c6e42';ctx.stroke()}
 let collar=ctx.createLinearGradient(14,-12,34,13);collar.addColorStop(0,'#fff2c0');collar.addColorStop(.4,'#ad782c');collar.addColorStop(.65,'#ffe5a1');collar.addColorStop(1,'#875321');poly([[13,-6],[22,-15],[36,-12],[41,-5],[29,7],[38,12],[22,14],[13,5]],collar,'#ffe6a0');
 halo(26,-5,12,'#42ffbcaa');ctx.fillStyle='#0e986b';ctx.strokeStyle='#ffdc86';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(26,-4,6,4,-.3,0,tau);ctx.fill();ctx.stroke();ctx.fillStyle='#d7ffe9';ctx.fillRect(24,-6,2,2);
 for(let j=0;j<5;j++){ctx.beginPath();ctx.moveTo(16,5);ctx.bezierCurveTo(-2,18+j*2,-14,12+j*3,-20-j*3,28+j*2);ctx.strokeStyle=j%2?'#d4aa50':'#3be6ad';ctx.lineWidth=1.9;ctx.stroke()}
 if(charge>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=alpha*charge*.55;halo(76,-30,27,'#a3ffca77');ctx.beginPath();ctx.moveTo(44,-33);ctx.quadraticCurveTo(72,-53,107,-43);ctx.strokeStyle='#cffff1';ctx.shadowColor='#5bffbc';ctx.shadowBlur=21;ctx.lineWidth=2;ctx.stroke()}
 ctx.restore()}
function ornateDragon(x0,y0,x1,y1,r,t){if(t<=0||t>=1)return;ctx.save();ctx.lineJoin='round';ctx.lineCap='round';const fade=sm(t/.14)*(1-sm((t-.79)/.21)),travel=sm(t/.73),hx=x0+(x1-x0)*travel,hy=y0+(y1-y0)*travel-Math.sin(Math.PI*travel)*r*.75,L=Math.min(Math.abs(x1-x0)*.95+r*.70,r*3.45),pts=[],N=74;
 // Serpentine motion, tapered gold-spined body. A true curved path rather than a ring of triangles.
 for(let i=0;i<=N;i++){let u=i/N,back=1-u,xx=hx-L*back,yy=hy+Math.sin(back*Math.PI*2.7-t*4.5)*(r*.42)*Math.sin(back*Math.PI*.92)+Math.sin(back*Math.PI)*r*.13;pts.push({x:xx,y:yy,r:r*(.022+.085*u)*(1-.13*Math.cos(u*Math.PI*3))})}
 const path=(width,color,shadow)=>{ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.lineWidth=width;ctx.strokeStyle=color;ctx.shadowColor='#39ffc1';ctx.shadowBlur=shadow;ctx.stroke()};
 ctx.globalAlpha=fade*.8;path(r*.24,'#31ffb83a',24);
 // Tapered segments with a shaded jade underside and gold ridge.
 ctx.globalAlpha=fade;for(let i=1;i<pts.length;i++){let a=pts[i-1],b=pts[i],ang=Math.atan2(b.y-a.y,b.x-a.x);ctx.save();ctx.translate((a.x+b.x)/2,(a.y+b.y)/2);ctx.rotate(ang);let rr=b.r,len=Math.hypot(b.x-a.x,b.y-a.y)+2,g=ctx.createLinearGradient(0,-rr,0,rr);g.addColorStop(0,'#e2be69');g.addColorStop(.17,'#104d3b');g.addColorStop(.38,'#4abb89');g.addColorStop(.62,'#287958');g.addColorStop(.86,'#0c382e');g.addColorStop(1,'#d4b36f');ctx.shadowBlur=3;ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,0,len*.87,rr,0,0,tau);ctx.fill();if(i%2===0){ctx.shadowBlur=0;ctx.strokeStyle='#e4c480a8';ctx.lineWidth=.9;for(let j=-1;j<2;j++){ctx.beginPath();ctx.ellipse(-len*.15,j*rr*.49,rr*.40,rr*.27,-.1,-Math.PI*.65,Math.PI*.65);ctx.stroke()}ctx.lineWidth=.8;poly([[-rr*.4,-rr*.77],[-rr*.30,-rr*1.68],[rr*.6,-rr*.77]],'#bf9551','#f7dda1')}ctx.restore()}
 // Four curved claws, crown-shaped horns, mane, moustache and fierce eyes.
 for(const j of [39,55]){let p=pts[j];for(const side of [-1,1]){ctx.save();ctx.translate(p.x,p.y);ctx.scale(r/145,side*r/145);ctx.shadowBlur=3;ctx.strokeStyle='#e0bc73';ctx.lineWidth=2;ctx.fillStyle='#2d805b';ctx.beginPath();ctx.moveTo(-8,4);ctx.quadraticCurveTo(-26,22,-21,36);ctx.lineTo(-4,29);ctx.quadraticCurveTo(2,19,8,8);ctx.closePath();ctx.fill();ctx.stroke();for(let k=0;k<3;k++){ctx.beginPath();ctx.moveTo(-19+k*6,31);ctx.quadraticCurveTo(-26+k*7,41,-19+k*7,45);ctx.stroke()}ctx.restore()}}
 let head=pts.at(-1),prior=pts.at(-3),ang=Math.atan2(head.y-prior.y,head.x-prior.x);ctx.translate(head.x,head.y);ctx.rotate(ang*.42);ctx.scale(r/108,r/108);ctx.lineWidth=1.25;ctx.shadowColor='#48ffbc';ctx.shadowBlur=10;
 // Layered flowing mane, hooked gold antlers.
 for(let i=0;i<9;i++){let a=i*.31-1.4,x=-15+Math.cos(a)*7,y=Math.sin(a)*14;ctx.beginPath();ctx.moveTo(x+9,y);ctx.bezierCurveTo(-27-y*.4,y-11,-48-i*.5,y+2,-40-i,y+11);ctx.bezierCurveTo(-31,y+6,-13,y+19,1,y+5);ctx.closePath();ctx.fillStyle=i%2?'#20a976':'#165e49';ctx.fill();ctx.strokeStyle='#b0df9b';ctx.stroke()}
 ctx.shadowBlur=3;let gold=ctx.createLinearGradient(-18,-47,14,-10);gold.addColorStop(0,'#f9f3c4');gold.addColorStop(.35,'#d4a552');gold.addColorStop(.7,'#93662b');gold.addColorStop(1,'#ffdf89');
 for(let j=0;j<2;j++){ctx.save();ctx.translate(j*11,-j*2);ctx.beginPath();ctx.moveTo(-11,-13);ctx.bezierCurveTo(-18,-23,-19,-37,-29,-43);ctx.lineTo(-23,-42);ctx.lineTo(-20,-51);ctx.lineTo(-17,-35);ctx.bezierCurveTo(-10,-31,-9,-26,-3,-17);ctx.closePath();ctx.fillStyle=gold;ctx.fill();ctx.strokeStyle='#fff0a3';ctx.stroke();ctx.restore()}
 const skin=ctx.createLinearGradient(-14,-20,32,19);skin.addColorStop(0,'#98e3a2');skin.addColorStop(.22,'#338a59');skin.addColorStop(.50,'#1e6546');skin.addColorStop(.74,'#86c281');skin.addColorStop(1,'#dbc88a');
 ctx.beginPath();ctx.moveTo(-19,-5);ctx.quadraticCurveTo(-15,-23,4,-21);ctx.quadraticCurveTo(15,-20,23,-12);ctx.lineTo(36,-9);ctx.quadraticCurveTo(48,-8,45,-1);ctx.lineTo(33,2);ctx.lineTo(45,8);ctx.quadraticCurveTo(42,15,24,14);ctx.quadraticCurveTo(8,24,-5,11);ctx.lineTo(-17,7);ctx.closePath();ctx.fillStyle=skin;ctx.fill();ctx.strokeStyle='#d7edae';ctx.stroke();
 // Dark mouth, fine gold ridges, teeth and red-gold eyes.
 ctx.beginPath();ctx.moveTo(7,4);ctx.quadraticCurveTo(27,-1,42,1);ctx.lineTo(33,5);ctx.lineTo(42,8);ctx.quadraticCurveTo(22,11,7,4);ctx.fillStyle='#172a22';ctx.fill();for(let j=0;j<4;j++)poly([[17+j*5,3],[19+j*5,8],[21+j*5,3]],'#fff4cd');
 ctx.beginPath();ctx.moveTo(-4,-7);ctx.quadraticCurveTo(6,-17,16,-9);ctx.lineTo(5,-4);ctx.closePath();ctx.fillStyle='#f4d46b';ctx.fill();ctx.strokeStyle='#805e28';ctx.stroke();ctx.fillStyle='#142619';ctx.fillRect(7,-12,2.5,7);halo(7,-8,8,'#ffed8b65');line(-5,-12,13,-15,'#d2e6a4',1.8);
 ctx.beginPath();ctx.ellipse(36,-5,2.8,1.8,0,0,tau);ctx.fillStyle='#172b24';ctx.fill();for(let k=0;k<5;k++){ctx.beginPath();ctx.arc(-7+k*3,2+k*.6,3,0,Math.PI*.8);ctx.strokeStyle='#b0d18a';ctx.stroke()}
 for(const side of [-1,1]){ctx.beginPath();ctx.moveTo(38,side*4);ctx.bezierCurveTo(55,side*1,66,side*15,81,side*17);ctx.strokeStyle='#f9d992';ctx.shadowBlur=7;ctx.lineWidth=1.6;ctx.stroke()}
 ctx.restore()}
function crimsonSpear(x,y,s,ang,alpha=1){ctx.save();ctx.translate(x,y);ctx.rotate(ang);ctx.scale(s,s);ctx.globalAlpha=alpha;ctx.shadowBlur=16;ctx.shadowColor='#ff3b41';
 let shaft=ctx.createLinearGradient(0,-4,0,4);shaft.addColorStop(0,'#df9c68');shaft.addColorStop(.4,'#341416');shaft.addColorStop(1,'#ba5c3c');ctx.fillStyle=shaft;ctx.fillRect(-88,-4,130,8);
 for(let i=0;i<12;i++)line(-82+i*8,-4,-78+i*8,4,'#ac7755',.95);
 for(let xx of [-87,21,31]){ctx.fillStyle='#d7a565';ctx.fillRect(xx,-5.5,4,11)}
 let g=ctx.createLinearGradient(33,-17,85,11);g.addColorStop(0,'#fff0d5');g.addColorStop(.20,'#dea27e');g.addColorStop(.48,'#5c2b39');g.addColorStop(.7,'#e5a5aa');g.addColorStop(1,'#fff5d5');
 ctx.beginPath();ctx.moveTo(33,-4);ctx.quadraticCurveTo(43,-17,53,-12);ctx.quadraticCurveTo(66,-3,94,-1);ctx.quadraticCurveTo(68,7,58,14);ctx.quadraticCurveTo(47,18,33,4);ctx.closePath();ctx.fillStyle=g;ctx.fill();ctx.lineWidth=1.4;ctx.strokeStyle='#ffd5bb';ctx.stroke();line(41,0,92,-1,'#fff7d1',1.4);
 for(let j=0;j<5;j++){ctx.beginPath();ctx.moveTo(32,2);ctx.bezierCurveTo(15,14+j*2,-6,9+j*4,-19-j*4,21+j*3);ctx.strokeStyle=j%2?'#ffb16a':'#ff293b';ctx.lineWidth=2.5;ctx.stroke()}ctx.restore()}
function crimsonPierce(x,y,w,angle,t){if(t<0||t>1)return;ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalCompositeOperation='lighter';ctx.globalAlpha=Math.sin(Math.PI*t)**.5;let len=w*(.9+ease(t)*.46),g=ctx.createLinearGradient(-len,0,len*.55,0);g.addColorStop(0,'#ff193800');g.addColorStop(.47,'#ed16365e');g.addColorStop(.78,'#ff4b40');g.addColorStop(1,'#ffdf9a');ctx.shadowColor='#ff1835';ctx.shadowBlur=18;ctx.beginPath();ctx.moveTo(-len,-w*.12);ctx.bezierCurveTo(-w*.16,-w*.22,len*.1,-w*.08,len*.55,0);ctx.bezierCurveTo(len*.1,w*.08,-w*.16,w*.22,-len,w*.12);ctx.closePath();ctx.fillStyle=g;ctx.fill();line(-len*.74,0,len*.54,0,'#ffd0a0',2.3);ctx.restore()}

  function frame(now){
   try{
    if(closed||!c.isConnected||!sgs16Allowed()||sgsRc1Rebase||previousBattle?.code!==key[0]||previousBattle?.matchId!==key[1]){c.cancelCinema35();return}
    if(now-lastFrame<(compact?40:32)||!gate(now)){raf=requestAnimationFrame(frame);return}lastFrame=now;if(!valid()){c.cancelCinema35();return}
    const g=get();if(!g){c.cancelCinema35();return}
    const tn=clock.step(now);if(tn>=1){completed=true;c.cancelCinema35();return}
    const {box,source:src,target:dst}=g,D=Math.min(1,sgs176Dpr(box.width,box.height,compact,c));
    if(c.width!==Math.floor(box.width*D)||c.height!==Math.floor(box.height*D)){c.width=Math.max(1,Math.floor(box.width*D));c.height=Math.max(1,Math.floor(box.height*D))}
    const layoutKey=[box.left,box.top,box.width,box.height].join(':');if(c.dataset.pw20LayoutKey!==layoutKey){c.dataset.pw20LayoutKey=layoutKey;Object.assign(c.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px'})}
    ctx.setTransform(c.width/box.width,0,0,c.height/box.height,0,0);ctx.clearRect(0,0,box.width,box.height);
    const dx=dst.x-src.x,dy=dst.y-src.y,len=Math.hypot(dx,dy);if(len<10){c.cancelCinema35();return}
    const angle=Math.atan2(dy,dx),r=Math.max(compact?23:40,Math.min(compact?48:100,dst.size*.95,Math.min(box.width,box.height)*.20)),w=Math.max(compact?32:52,Math.min(r*1.45,len*.45,compact?64:130)),h=w*1.35,scale=w/100;
    W=w*3.5;H=w*3.5;
    const t=tn<contact?tn/contact*hitAt:hitAt+(tn-contact)/(1-contact)*(p.dur-hitAt),tail=t-hitAt;
    const melee=sgs170aMelee(e),route=u=>({x:src.x+dx*u,y:src.y+dy*u});
    if(melee)sgs170aDrawLunge(ctx,g,e,route,tn,r,compact,c,profile);
    const travel=sgs170aTravel(tn,Math.max(0,1-Math.min(len*.13,w*.25)/len)),ax=melee?len*travel.u:n===7?len*sm(tn/contact)*.78:0;
    const a={x:0,y:0},b={x:len,y:0};
    ctx.save();ctx.translate(src.x,src.y);ctx.rotate(angle);
     if(n===0){
  let f=sm((t-.10)/.83)*(1-sm((t-1.44)/.37)),gd=sm((t-.12)/.76);
  ctx.save();ctx.globalAlpha=f;halo(ax+w*.23,a.y,w*1.12,'#42d79744');ring(ax,a.y+h*.49,w*(.62+gd*.45),'#9cfec8',f,.36,2);ring(ax,a.y+h*.49,w*(.8+gd*.45),'#e5c175',f*.65,.36,1.3);ctx.restore();
  for(let j=0;j<25;j++){let z=j*tau/25+t*2.6,l=w*(.32+gd*.52)*(1-rnd(j)*.38);ctx.save();ctx.globalAlpha=f*.75;halo(ax+Math.cos(z)*l,a.y+Math.sin(z)*l*.62,3+rnd(j+4)*5,j%3?'#7bffc58a':'#ffe3a28c');ctx.restore()}
  ornateDragon(a.x+w*.1,a.y-w*.6,b.x-w*.12,b.y-w*.09,w*1.13,(t-.22)/2.25);
  let swing=sm((t-1.02)/.45),angle=-1.02+swing*1.8;
  royalBlade(ax+w*.32,a.y-w*.15,scale*1.10,angle,1-sm((t-2.12)/.48),f);
  slash(b.x,b.y,w*1.85,-.73,(t-1.24)/.69,'#a2ffe0');slash(b.x,b.y,w*1.33,.28,(t-1.45)/.73,'#ffdd89');
  let u=(t-1.47)/.98;if(u>=0&&u<1){ring(b.x,b.y,w*(.35+ease(u)*2.0),'#e3cb7e',1-u,1,2.7);spark(b.x,b.y,u,'#fbe5a0',72,1.12);spark(b.x,b.y,u,'#56ffb7',54,.9)}
 }
 if(n===1){
  let f=sm((t-.12)/.57)*(1-sm((t-1.6)/.28));ctx.save();ctx.globalAlpha=f;halo(ax+w*.22,a.y,w*1.08,'#f5233a69');ring(ax,a.y+h*.47,w*(.65+f*.30),'#ff634a',f,.38,2.5);ctx.restore();
  for(let j=0;j<17;j++){let q=(t*1.9+rnd(j))%1,xx=ax-(1-q)*w*1.12,yy=a.y+(rnd(j+7)-.5)*h*.76;trail(xx-w*.23,yy,xx,yy,'#ff3947',f*(1-q*.5),2+rnd(j)*2)}
  let bodyAlpha=1-sm((t-2.1)/.45);crimsonSpear(ax+w*.31,a.y-w*.04,scale*1.03,-.12+Math.sin(t*16)*.055,bodyAlpha);
  for(let j=0;j<6;j++){let at=.69+j*.174,u=(t-at)/.28;if(u>=0&&u<1){let yy=b.y+([-.24,.2,-.1,.13,-.19,0][j])*w,x=ax+w*.31+ease(u)*w*.35;crimsonSpear(x,yy,scale*(j===5?1.13:.86),[.11,-.14,.09,-.05,.15,0][j],1-u*.68);crimsonPierce(b.x,yy,w*(j===5?1.55:1.03),[.14,-.17,.10,-.07,.17,0][j],u);spark(b.x,yy,u,'#ff5f42',j===5?58:24,j===5?1.06:.52);if(j===5)ring(b.x,yy,w*(.35+ease(u)*1.72),'#ff4c4b',1-u,1,3)}}
  let u=(t-1.71)/.98;if(u>=0&&u<1){ctx.save();ctx.globalAlpha=1-u;halo(b.x,b.y,w*2.1,'#ff304b91');ctx.restore();ring(b.x,b.y,w*(.3+ease(u)*2.1),'#ff5a42',1-u,1,4);crimsonPierce(b.x,b.y,w*1.9,0,u);spark(b.x,b.y,u,'#ff342d',94,1.30);spark(b.x,b.y,u,'#ffb768',52,1.02)}
 }
 if(n===2){let u=clamp((t-.55)/1.14);if(t>.54&&t<1.97){let ang=t*8.0,xx=ax+Math.cos(ang)*w*.32,yy=a.y+Math.sin(ang)*w*.22;weapon(xx,yy,scale*.96,ang,'halberd',col);for(let j=0;j<4;j++){let v=(u+j*.17)%1;slash(ax+w*.28,a.y,w*(.8+v*.65),ang+j*.65,v,'#efb8ff')}ring(ax+w*.3,a.y,w*1.03,col,.75*Math.sin(Math.PI*u),.75,3)}}
 if(n===3){let load=sm((t-.16)/1.1),fly=sm((t-1.28)/.38);bow(a.x+w*.53,a.y,scale*1.0,0,load*(1-fly),col);halo(a.x+w*.66,a.y,w*(.34+load*.48),'#ffca6a80');ring(a.x+w*.68,a.y,w*(.44+load*.35),col,load*(1-fly),1);if(t>1.25&&t<1.78){let x=a.x+w*.7+(b.x-a.x-w*.7)*fly;trail(a.x,a.y,x,b.y,'#ffdf89',.98,9);arrow(x,b.y,0,w*.95,1);halo(x,b.y,w*.58,'#ffd88e90')}}
 if(n===4){bow(a.x+w*.5,a.y,scale*.95,0,.5+.5*Math.sin(t*18),col,true);for(let j=0;j<6;j++){let at=.70+j*.14,q=(t-at)/.35;if(q<0||q>1)continue;let x=a.x+w*.55+(b.x-a.x-w*.55)*q,yy=b.y+(j%3-1)*w*.21;trail(x-w*.8,yy,x,yy,'#80eaff',.8,3);arrow(x,yy,0,w*.39,1);if(q>.85)halo(b.x,yy,w*.29,'#9aeaff77')}}
 if(n===5){let u=sm((t-.2)/.92)*(1-sm((t-1.63)/.42));weapon(ax+w*.38,a.y-w*.24,scale,-.69,'thunder',col);if(t>.08&&t<2.15)for(let j=0;j<5;j++){let ang=j*tau/5+t*2,xx=ax+w*.5+Math.cos(ang)*w*.65,yy=a.y+Math.sin(ang)*w*.5;bolt(ax+w*.48,a.y-w*.25,xx,yy,(t*3+j*.14)%1,'#9ec7ff',1.5,j*15)}if(t>1.32&&t<2.16){let v=(t-1.32)/.84;for(let j=0;j<4;j++)bolt(b.x+(rnd(j)-.5)*w*.9,b.y-h*1.35,b.x,b.y,clamp(v+j*.06),'#8ebcff',3.5,j*13);halo(b.x,b.y,w*2.3,'#8ab4ff8b');ring(b.x,b.y,w*(.4+ease(v)*2.0),'#bed7ff',1-v,1,3)}}
 if(n===6){let gather=sm((t-.16)/.65),fall=sm((t-1.13)/.54);let ang=-1.85+fall*2.43;weapon(ax+w*.20,a.y-w*.36+fall*w*.66,scale*1.18,ang,'hammer',col);if(t<1.17)ring(ax,a.y+w*.58,w*(.45+gather*.37),col,gather*.9,.32,3);if(tail>=0&&tail<1){let u=tail/.9;cracks(b.x,b.y+h*.42,w*2.15,u,'#ffc487');ring(b.x,b.y+h*.42,w*(.3+ease(u)*2.35),col,1-u,.32,5);for(let j=0;j<22;j++){let q=tail/.85;if(q>=1)continue;let v=rnd(j+4)*w*1.7,ang=rnd(j)*tau,xx=b.x+Math.cos(ang)*v*ease(q),yy=b.y+h*.38+Math.sin(ang)*v*.40*ease(q)-Math.sin(q*Math.PI)*w*.8;ctx.save();ctx.globalAlpha=(1-q)**1.4;ctx.translate(xx,yy);ctx.rotate(j+q*6);let s=w*(.03+rnd(j+8)*.065);poly([[-s,-s*.5],[s*.68,-s],[s,s*.8],[-s*.7,s]],'#93623f','#e0ae77');ctx.restore()}}}
 if(n===7){shieldMetal(b.x-w*.26,b.y,w*.58,t);weapon(ax+w*.32,a.y+w*.04,scale,-.26,'blade','#f1d6bc',1-sm((t-1.9)/.3));if(t>1.18&&t<1.75)slash(b.x-w*.21,b.y,w*1.17,-.66,(t-1.18)/.57,'#ffd0a3');shieldFragments(b.x-w*.22,b.y,w*.65,(t-hitAt)/.98)}

    if(tn>=contact&&tail<.64){const u=clamp(tail/.64);ctx.save();ctx.globalAlpha=1-u;halo(b.x,b.y,w*1.55,col+'80');ring(b.x,b.y,w*(.3+ease(u)*1.65),col,1-u,1,2.5);spark(b.x,b.y,u,col,52,1);ctx.restore()}
    ctx.restore();
    let damageDrawn=false;
    if(n!==7&&tn>=contact){const anchor=sgs167Anchor(g,compact),tt=sgs173ArtTime(tn,contact);impactArt.damage(anchor.x,anchor.y,anchor.r,tt,Number(e.amount)>=2,compact);damageDrawn=sgs167Number(ctx,g,anchor,Number(e.amount),tt,false,compact);if(Number(e.amount)>=2)sgs176Accent(ctx,c,anchor,tn,contact,'heavy',compact)}
    if(n!==7&&!melee)pw20DrawRecoil(ctx,g,e,tn,compact,c);
    sgs169SeatPulse(ctx,g,src,[dst],tn,compact,col,contact);sgs168Protect(ctx,g,[src.seat,dst.seat]);
    sgs173Mark(c,tn,contact,damageDrawn);c.dataset.progress=tn.toFixed(3);c.dataset.layer='battlefield-content-mask';
    if(playAudio)for(const [at,kind] of p.cues)if(t+1e-6>=at&&!seen.has(at)){seen.add(at);const q=cue(kind,at>=hitAt?3:2);if(q)ownGroups.add(q)}
    raf=requestAnimationFrame(frame)
   }catch(err){c.dataset.alpha8Error=String(err);c.cancelCinema35()}
  }
  raf=requestAnimationFrame(frame);return c;
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)for(const c of [...active])c.cancelCinema35()});
 return {play,stats:()=>({...stats,active:active.size})};
 })();
 window.PW20A8=pw20A8;
 if(typeof sgs163PlayWeapon==='function'){
  const base=sgs163PlayWeapon;
  sgs163PlayWeapon=function(e,valid,compact=false,withSound=false){
   return pw20A8.play(e,valid,compact,withSound)||base(e,valid,compact,withSound)
  };
 }

/* Alpha 9: confirmed weapons and armor. Equipment possession alone is never
   proof of activation; direct defenses require server-authored defense9. */
 const pw20A9=(()=>{
 const tau=Math.PI*2,clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>1-(1-clamp(x))**3,sm=x=>{x=clamp(x);return x*x*(3-2*x)},rnd=i=>{let z=Math.sin(i*127.1+71.2)*43758.5453;return z-Math.floor(z)};
 const modes=[
{name:'雌雄雙股劍',color:'#fbd196',dur:3.0,contact:1.42,desc:'冷銀與赤金雙劍交錯衝鋒，雙色劍光交叉成巨型光刃。命中仍只代表一次傷害結算。',cues:[[.18,'twin-charge'],[.55,'rush'],[.91,'blade'],[1.18,'blade'],[1.42,'dual-hit'],[1.69,'shards']]},
{name:'貫石斧',color:'#ffad62',dur:3.1,contact:1.53,desc:'重斧舉過頭頂，赤金火星聚集，猛砸後岩層裂開與碎石飛散，武將被震退。',cues:[[.2,'rumble'],[.86,'axe-wind'],[1.53,'quake'],[1.77,'debris']]},
{name:'青釭劍',color:'#8ccfff',dur:2.9,contact:1.38,desc:'冷藍劍刃凝結星光，以高速劍氣穿透光幕。光幕為象徵性演出，不代表實際摧毀防具。',cues:[[.18,'steel-charge'],[.65,'rush'],[1.10,'blade'],[1.38,'steel-hit'],[1.64,'shards']]},
{name:'赤鳳弓',color:'#ff7845',dur:3.3,contact:1.76,desc:'火羽弓展開鳳凰形火翼，箭矢帶赤焰飛出，抵達目標後火羽爆發。',cues:[[.16,'bow'],[.62,'phoenix'],[1.29,'arrows'],[1.76,'fire-hit'],[2.0,'debris']]},
{name:'銀風刀',color:'#bcf4ff',dur:2.85,contact:1.40,desc:'銀白刀身捲起風流，螺旋刀光沿戰場疾行。展示武器命中演出，不表示技能一定發動。',cues:[[.25,'steel-charge'],[.55,'vortex'],[1.02,'blade'],[1.40,'steel-hit']]},
{name:'八卦陣',color:'#ffdf91',dur:3.1,contact:1.52,def:'dodge',desc:'成功防禦示意：金色八卦陣旋轉成形，攻擊被陣法偏轉；不播放受傷或扣血特效。',cues:[[.18,'seal'],[.71,'chime'],[1.08,'rush'],[1.52,'deflect'],[1.9,'chime']]},
{name:'仁王盾',color:'#d4c9ff',dur:2.95,contact:1.45,def:'block',desc:'厚重玄黑金盾現身，陰紫光幕吸收攻擊，盾面震動後仍保持完整。',cues:[[.22,'barrier'],[.75,'rush'],[1.45,'block-metal'],[1.72,'rumble-soft']]},
{name:'玄龍戰甲',color:'#97e7d4',dur:3.1,contact:1.48,def:'reduce',desc:'青金甲片在武將周圍組合成龍首護甲，受擊時分散部分衝擊。減傷不代表完全免傷。',cues:[[.18,'armor'],[.64,'dragon'],[1.48,'block-metal'],[1.78,'shards']]},
{name:'寒鐵護心',color:'#9fdfff',dur:3.1,contact:1.55,def:'reduce',desc:'冰藍護心鏡凝結六角冰晶屏障，將部分錦囊衝擊化為冰霜碎晶；減傷不代表完全免傷。',cues:[[.17,'frost'],[.76,'barrier'],[1.17,'electric'],[1.55,'ice-hit'],[1.88,'shards']]}
];

 const armorNames=new Set(['八卦陣','玄龍戰甲','寒鐵護心']),active=new Set(),stats={plays:0,cues:0};
 function validArmor(e,byId){return !!(e&&armorNames.has(e.name)&&Number.isSafeInteger(e.seq)&&e.seq>0&&byId.has(e.source)&&Array.isArray(e.targets)&&e.targets.length===1&&e.targets[0]===e.source&&e.line===byId.get(e.source)?.name+' 發動 '+e.name)}
 function cue(kind,priority){if(!sgs172CanSound())return null;const group=sgs172Begin('Alpha9 '+kind,priority,1.1);if(!group)return null;try{function osc(at,f,to,amp,len,type='sine'){if(!audio||!soundEnabled)return;let o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(amp,at+Math.min(.018,len*.23));g.gain.exponentialRampToValueAtTime(.0001,at+len);o.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[g])){o.start(at);o.stop(at+len+.02)}}
function noise(at,len,amp,f,to,q=.8){if(!audio||!soundEnabled)return;let n=Math.floor(audio.sampleRate*len),b=audio.createBuffer(1,n,audio.sampleRate),v=b.getChannelData(0);for(let i=0;i<n;i++)v[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/n)**.65;let o=audio.createBufferSource(),g=audio.createGain(),fl=audio.createBiquadFilter();o.buffer=b;fl.type='bandpass';fl.Q.value=q;fl.frequency.setValueAtTime(f,at);fl.frequency.exponentialRampToValueAtTime(to,at+len);g.gain.value=amp;o.connect(fl);fl.connect(g);g.connect(group.mix);if(sgs172Track(group,o,[fl,g]))o.start(at)}
function synth(kind){if(!audio||audio.state!=='running'||!soundEnabled)return;let t=audio.currentTime+.015;
 if(kind==='bow'){noise(t,.44,.25,310,2900);osc(t,.0+220,310,.12,.43,'triangle');osc(t+.40,600,140,.21,.17,'triangle')}
 if(kind==='arrows'){for(let j=0;j<9;j++)noise(t+j*.05,.23,.12,7800,950,1.5);osc(t,180,75,.20,.54)}
 if(kind==='arrowhit'){noise(t,.13,.46,5600,700);osc(t,135,45,.44,.22);osc(t+.02,1750,740,.07,.16,'triangle')}
 if(kind==='drums'){for(let j=0;j<5;j++){let a=t+j*.16;osc(a,113,34,.39,.33);noise(a,.13,.17,540,105)}}
 if(kind==='gallop'){for(let j=0;j<9;j++){let a=t+j*.085;osc(a,90+(j%2)*22,38,.23,.16);noise(a,.10,.16,650,160)}}
 if(kind==='rumble'||kind==='charge'){osc(t,152,29,.49,.74);noise(t,.62,.50,1500,100);osc(t+.08,68,28,.32,.70)}
 if(kind==='harvest'||kind==='spread'){[392,523,659,784,1047].forEach((f,i)=>{osc(t+i*.10,f,f*1.008,.11,.67);osc(t+i*.10,f*2,f*2.007,.028,.5,'triangle')});if(kind==='spread')noise(t,.42,.14,4800,1900)}
 if(kind==='chime'||kind==='receive'){[660,990,1320].forEach((f,i)=>osc(t+i*.046,f,f*.992,.10,.48,'triangle'));noise(t,.13,.12,2700,900)}
 if(kind==='stealth'||kind==='swipe'){noise(t,.50,.43,kind==='stealth'?900:7000,kind==='stealth'?3700:450,1.5);osc(t,235,48,.16,.35,'triangle')}
 if(kind==='wood'){noise(t,.38,.18,480,1500);osc(t,105,46,.12,.4)}
 if(kind==='cut'){noise(t,.23,.48,6800,950);osc(t,174,35,.34,.28)}
 if(kind==='smash'){osc(t,155,25,.68,.67);noise(t,.48,.55,3400,180);for(let j=0;j<8;j++)noise(t+j*.03,.10,.16,2000+j*300,300)}
 if(kind==='debris'){noise(t,.42,.27,2400,380);osc(t,84,35,.17,.36)}
 if(kind==='barrier'||kind==='chargeup'){osc(t,145,410,.16,.68,'sine');osc(t,390,830,.09,.71,'triangle');noise(t,.57,.24,630,5200)}
 if(kind==='shieldhit'){osc(t,220,29,.57,.65);noise(t,.38,.57,7000,600);[880,1470,2230].forEach((f,i)=>osc(t+i*.025,f,f*.63,.11,.55,'triangle'))}
 if(kind==='rush'){noise(t,.31,.37,640,5900);osc(t,156,47,.18,.3)}
 if(kind==='dragon'){osc(t,75,145,.30,.72,'triangle');noise(t,.57,.42,380,2500);osc(t+.19,190,70,.25,.56)}
 if(kind==='thrust'){noise(t,.20,.45,6800,950);osc(t,1700,640,.085,.18,'triangle')}
 if(kind==='vortex'){for(let i=0;i<4;i++)noise(t+i*.10,.32,.19,1400+i*900,400);osc(t,78,42,.34,.6)}
 if(kind==='rapid'){for(let i=0;i<3;i++){noise(t+i*.105,.11,.36,6100,1300);osc(t+i*.105,800,280,.09,.13,'triangle')}}
 if(kind==='electric'){for(let i=0;i<5;i++)noise(t+i*.055,.13,.18,5900+i*300,900,2);osc(t,92,130,.18,.4,'sawtooth')}
 if(kind==='hit'||kind==='heavy'||kind==='thunder'||kind==='quake'){let big=kind!=='hit';osc(t,big?170:132,24,big?.67:.36,.63);noise(t,big?.52:.29,big?.52:.36,big?4800:3100,160);osc(t+.08,65,27,.28,.78);if(kind==='thunder')for(let i=0;i<5;i++)noise(t+.08+i*.07,.25,.24,8000,700);if(kind==='quake')for(let i=0;i<5;i++)noise(t+.11+i*.07,.16,.15,1500,250)}
 if(kind==='shards'){[1160,1530,1930,2400,2910].forEach((f,i)=>osc(t+i*.033,f,f*.44,.07,.25,'triangle'));noise(t,.30,.24,7300,1600)}
 if(kind==='twin-charge'){osc(t,390,780,.13,.65,'triangle');osc(t+.08,262,524,.14,.55,'sine');noise(t,.43,.19,1800,6500)}
 if(kind==='blade'){noise(t,.24,.35,7100,780,1.4);osc(t,1900,560,.08,.19,'triangle')}
 if(kind==='dual-hit'){osc(t,155,30,.55,.56);noise(t,.40,.46,6300,300);osc(t+.055,1000,450,.15,.4,'triangle');osc(t+.11,1350,530,.08,.32,'triangle')}
 if(kind==='axe-wind'){noise(t,.58,.35,380,3600);osc(t,92,180,.25,.45,'triangle')}
 if(kind==='steel-charge'){osc(t,330,830,.13,.64,'triangle');noise(t,.58,.18,2300,7100,1.3)}
 if(kind==='steel-hit'){noise(t,.31,.44,7100,800);osc(t,138,28,.45,.47);osc(t+.03,2150,720,.11,.32,'triangle')}
 if(kind==='phoenix'){osc(t,300,620,.13,.68,'triangle');noise(t,.72,.29,650,3200);osc(t+.31,780,370,.12,.45,'triangle')}
 if(kind==='fire-hit'){noise(t,.66,.40,2600,140);osc(t,153,27,.58,.7);for(let j=0;j<5;j++)noise(t+.09+j*.075,.14,.10,1700+j*300,480)}
 if(kind==='seal'){[330,440,660,880].forEach((f,j)=>osc(t+j*.1,f,f*1.01,.11,.6,'triangle'));noise(t,.58,.12,600,2900)}
 if(kind==='deflect'){noise(t,.25,.37,3600,7500);osc(t,670,1400,.13,.28,'triangle');osc(t+.10,1320,680,.12,.3,'triangle')}
 if(kind==='block-metal'){osc(t,125,32,.53,.52);noise(t,.32,.34,4900,550);osc(t+.03,820,420,.17,.46,'triangle');osc(t+.06,1390,690,.08,.33,'triangle')}
 if(kind==='rumble-soft'){osc(t,83,35,.17,.46);noise(t,.35,.14,500,130)}
 if(kind==='armor'){for(let j=0;j<4;j++){osc(t+j*.1,550+j*180,280+j*75,.12,.30,'triangle');noise(t+j*.1,.12,.12,3000,700)}}
 if(kind==='frost'){[620,930,1240,1860].forEach((f,j)=>osc(t+j*.06,f,f*.98,.09,.7,'triangle'));noise(t,.61,.13,3800,7800)}
 if(kind==='ice-hit'){noise(t,.24,.39,8500,1300,1.1);osc(t,115,36,.32,.4);for(let j=0;j<6;j++)osc(t+j*.03,1200+j*380,460+j*180,.065,.22,'triangle')}

}

  synth(kind);sgs172Seal(group);stats.cues++;return group
 }catch(err){sgs172Cancel(group);return null}}
 function play(e,valid,compact=false,withSound=false,self=false){
  if(!e||!sgs16Allowed()||!valid()||sgsRc1Rebase)return null;
  let n=-1;
  if(self){if(!validArmor(e,new Map((previousBattle?.players||[]).map(p=>[p.id,p]))))return null;n=modes.findIndex(m=>m.name===e.name)}
  else if(e.result==='hit'&&Number.isFinite(Number(e.amount))&&Number(e.amount)>0)n=modes.slice(0,5).findIndex(m=>m.name===e.weapon);
  else if(['block','dodge'].includes(e.result)&&e.defense9==='八卦陣')n=5;
  else if(e.result==='block'&&e.defense9==='仁王盾')n=6;
  if(n<0||!e.source||(!self&&(!e.target||e.source===e.target)))return null;
  const target=self?e.source:e.target,get=()=>sgs161Geometry({source:e.source,target});if(!get())return null;
  const p=modes[n],col=p.color,profile={...sgs163WeaponProfile(e.weapon),color:col,accent:col},c=document.createElement('canvas');
  c.className=self?'sgs163aGalleryCanvas sgs164HeroCanvas sgs161DirectionCanvas pw20A9Canvas':'sgs163WeaponCanvas pw20A9Canvas';
  c.setAttribute('aria-hidden','true');Object.assign(c.dataset,{alpha9:p.name,effect:p.name,result:p.def||e.result,sourceId:e.source,targetId:target,targetIds:target,combatSeq:self?'':String(e.seq??''),damage:p.def?'':String(e.amount),layout:compact?'mobile':'desktop',pw12ManagedAudio:'1'});
  Object.assign(c.style,{position:'fixed',pointerEvents:'none',zIndex:'26',display:'block',margin:'0',padding:'0',border:'0',background:'transparent'});
  document.body.append(c);const ctx=c.getContext('2d');if(!ctx){c.remove();return null}
  const timing=self?{contact:.49}:sgs173WeaponTiming(e),contact=timing.contact,hitAt=p.contact,dur=sgs169Duration(p.dur*1000,compact?1200:1500,c),clock=sgs173ContactClock(dur,contact),gate=sgs176FrameGate(compact,c),impactArt=sgs167Art(ctx);
  const key=[previousBattle?.code,previousBattle?.matchId],seen=new Set(),ownGroups=new Set(),playAudio=self?withSound:(withSound&&sgs166Claim(e));
  let raf=0,closed=false,completed=false,done,W=1,H=1,lastFrame=-Infinity;
  c.finishedWeapon=new Promise(r=>done=r);c.cancelCinema35=()=>{if(closed)return;closed=true;cancelAnimationFrame(raf);sgsRc2aClearLunge(c);pw20ClearRecoil(c);if(!completed)for(const q of ownGroups)sgs172Cancel(q);c.remove();active.delete(c);done()};
  active.add(c);stats.plays++;
  function glow(x,y,r,col){r=Math.max(1,r);let g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');return g}
function halo(x,y,r,col){ctx.fillStyle=glow(x,y,r,col);ctx.fillRect(x-r,y-r,r*2,r*2)}
function line(x1,y1,x2,y2,col,width=2){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
function ring(x,y,r,col,a=1,ratio=.45,width=2){if(a<=0||r<1)return;ctx.save();ctx.globalAlpha=clamp(a);ctx.strokeStyle=col;ctx.shadowColor=col;ctx.shadowBlur=12;ctx.lineWidth=width;ctx.beginPath();ctx.ellipse(x,y,r,r*ratio,0,0,tau);ctx.stroke();ctx.restore()}
function poly(points,fill,stroke=null){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}}
function spark(x,y,t,col,count=55,power=1,up=false){if(t<0||t>1)return;ctx.save();ctx.globalCompositeOperation='lighter';for(let i=0;i<Math.ceil(count*(compact?.30:.55));i++){let a=rnd(i+19)*tau,v=(.18+rnd(i+98)*.8)*Math.min(W,H)*.54*power,dx=Math.cos(a)*v*ease(t),dy=Math.sin(a)*v*ease(t)+(up?-t*H*.27:t*t*H*.12);ctx.globalAlpha=(1-t)**1.55*(.3+rnd(i+11)*.7);ctx.shadowColor=col;ctx.shadowBlur=0;line(x+dx,y+dy,x+dx-Math.cos(a)*v*.075*(1-t),y+dy-Math.sin(a)*v*.075*(1-t),col,1+rnd(i+37)*2.4)}ctx.restore()}
function slash(x,y,s,angle,t,col='#ffc77a'){if(t<0||t>1)return;ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalCompositeOperation='lighter';ctx.globalAlpha=Math.sin(Math.PI*clamp(t))**.65;let l=s*(.7+ease(t)*.6),g=ctx.createLinearGradient(-l,0,l,0);g.addColorStop(0,col.slice(0,7)+'00');g.addColorStop(.45,col);g.addColorStop(.52,'#fffdf0');g.addColorStop(1,col.slice(0,7)+'00');ctx.fillStyle=g;ctx.shadowColor=col;ctx.shadowBlur=22;ctx.beginPath();ctx.moveTo(-l,-s*.12);ctx.quadraticCurveTo(0,-s*.23,l,0);ctx.quadraticCurveTo(0,s*.2,-l,s*.04);ctx.fill();ctx.restore()}
function label(x,y,txt,col,op=1,size=18){ctx.save();ctx.globalAlpha=clamp(op);ctx.font='700 '+size+'px system-ui';ctx.textAlign='center';ctx.fillStyle=col;ctx.shadowColor=col;ctx.shadowBlur=12;ctx.fillText(txt,x,y);ctx.restore()}
function trail(x1,y1,x2,y2,col,alpha=1,width=3){ctx.save();ctx.globalAlpha=alpha;ctx.globalCompositeOperation='lighter';let g=ctx.createLinearGradient(x1,y1,x2,y2);g.addColorStop(0,col.slice(0,7)+'00');g.addColorStop(1,col);ctx.shadowColor=col;ctx.shadowBlur=10;line(x1,y1,x2,y2,g,width);ctx.restore()}
function arrow(x,y,angle,sz,alpha=1){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha=alpha;trail(-sz*2.4,0,-sz*.1,0,'#ffba66',.75,2.5);line(-sz*.78,0,sz*.16,0,'#d2a268',2.8);poly([[sz*.42,0],[0,-sz*.12],[sz*.06,0],[0,sz*.12]],'#fff0c0','#f3d09b');line(-sz*.70,0,-sz*.94,-sz*.13,'#c09261',1.4);line(-sz*.70,0,-sz*.94,sz*.13,'#c09261',1.4);ctx.restore()}
function weapon(x,y,s,angle,type,col,alpha=1){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(s,s);ctx.globalAlpha=alpha;ctx.shadowColor=col;ctx.shadowBlur=10;let metal=ctx.createLinearGradient(-10,-14,15,16);metal.addColorStop(0,'#f9f7df');metal.addColorStop(.23,'#a0b5bb');metal.addColorStop(.55,'#45566a');metal.addColorStop(.82,'#e0dfcc');metal.addColorStop(1,'#717c88');
 line(-70,0,37,0,'#392e24',5);line(-70,-1,37,-1,'#bd8b51',1.5);
 if(type==='blade'){poly([[25,-3],[31,-14],[48,-20],[77,-15],[60,-7],[51,13],[32,16],[25,6]],metal,col);line(34,-12,65,-15,'#f0ffeb',1.5)}
 if(type==='spear'){poly([[30,-4],[40,-15],[46,-7],[63,-11],[77,0],[60,11],[44,5],[38,11],[30,3]],metal,col)}
 if(type==='halberd'||type==='thunder'){poly([[22,-4],[37,-8],[35,-21],[55,-15],[72,-2],[52,5],[53,21],[36,16],[36,5],[22,5]],metal,col);poly([[43,-5],[84,0],[43,6]],metal,col)}
 if(type==='hammer'){ctx.fillStyle=metal;ctx.fillRect(25,-22,37,44);ctx.strokeStyle=col;ctx.lineWidth=2;ctx.strokeRect(25,-22,37,44);line(31,-20,31,20,'#e9d1a3',4);line(55,-20,55,20,'#513d2b',4);poly([[40,-11],[50,0],[40,11],[32,0]],'#956d3b','#f9cc82')}
 ctx.restore()}
function bow(x,y,s,angle,drawn,col,rapid=false){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(s,s);ctx.shadowColor=col;ctx.shadowBlur=9;ctx.lineWidth=4;ctx.strokeStyle='#e6b875';ctx.beginPath();ctx.moveTo(-10,-42);ctx.quadraticCurveTo(37,-21,23,0);ctx.quadraticCurveTo(37,21,-10,42);ctx.stroke();line(-10,-42,-10-24*drawn,0,'#ffe7be',1.4);line(-10-24*drawn,0,-10,42,'#ffe7be',1.4);if(rapid){line(-33,0,29,0,'#9c6b3b',8);line(-31,0,25,0,'#f4d394',1.5);poly([[-18,-8],[-4,-8],[0,8],[-16,8]],'#9c9f9c','#d0d9d9')}else line(-10-24*drawn,0,43,0,'#fff0bc',2);ctx.restore()}
function cracks(x,y,r,u,col){if(u<0||u>1)return;ctx.save();ctx.translate(x,y);ctx.scale(1,.5);ctx.globalAlpha=(1-u)*.9;ctx.shadowColor=col;ctx.shadowBlur=10;for(let j=0;j<12;j++){let ang=j*tau/12+rnd(j)*.3,rr=r*(.65+rnd(j+13)*.45)*ease(u*2),xx=0,yy=0;for(let i=1;i<5;i++){let k=rr*i/4,ax=Math.cos(ang)*k+(rnd(j*9+i)-.5)*r*.16,ay=Math.sin(ang)*k+(rnd(j*9+i+20)-.5)*r*.16;line(xx,yy,ax,ay,col,3-i*.42);xx=ax;yy=ay;if(i===2)line(ax,ay,ax+Math.cos(ang+.4)*rr*.22,ay+Math.sin(ang+.4)*rr*.22,col,1.3)}}ctx.restore()}
function sword(x,y,s,angle,col,kind='sword',alpha=1){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(s,s);ctx.globalAlpha=alpha;ctx.lineJoin='round';ctx.shadowColor=col;ctx.shadowBlur=12;let g=ctx.createLinearGradient(0,-18,0,18);g.addColorStop(0,'#ffffff');g.addColorStop(.20,col);g.addColorStop(.48,'#344957');g.addColorStop(.53,'#eafeff');g.addColorStop(1,col);let shape=kind==='saber'?[[-28,-4],[-12,-14],[35,-21],[71,-15],[93,-2],[67,9],[12,12],[-28,6]]:[[-28,-8],[50,-11],[92,0],[50,11],[-28,8]];poly(shape,g,col);line(-19,0,80,0,'#e8ffff',1.2);let guard=ctx.createLinearGradient(0,-19,0,19);guard.addColorStop(0,'#fff0ad');guard.addColorStop(.45,'#88612d');guard.addColorStop(.8,'#f2cf87');guard.addColorStop(1,'#76502c');poly([[-37,-20],[-21,-14],[-26,0],[-21,14],[-37,20],[-33,0]],guard,'#ffdc8f');line(-65,0,-31,0,'#302c30',9);for(let j=0;j<5;j++)line(-62+j*6,-4,-59+j*6,4,'#e0b46a',1.1);halo(-30,0,10,col+'77');ctx.restore()}
function axe(x,y,s,angle,alpha=1){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(s,s);ctx.globalAlpha=alpha;ctx.shadowColor='#ffb361';ctx.shadowBlur=15;line(-72,0,45,0,'#3b281c',10);line(-68,-2,45,-2,'#bd9354',3);for(let i=0;i<7;i++)line(-65+i*10,-5,-60+i*10,5,'#b77f42',1.4);let g=ctx.createLinearGradient(8,-42,71,40);g.addColorStop(0,'#fff7db');g.addColorStop(.23,'#ab997d');g.addColorStop(.48,'#3b363b');g.addColorStop(.8,'#bb9566');g.addColorStop(1,'#ffe8b6');ctx.beginPath();ctx.moveTo(23,-5);ctx.lineTo(9,-39);ctx.quadraticCurveTo(48,-52,82,-31);ctx.quadraticCurveTo(60,-14,72,3);ctx.quadraticCurveTo(60,16,82,32);ctx.quadraticCurveTo(48,52,9,39);ctx.lineTo(23,5);ctx.closePath();ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='#ffe0a1';ctx.lineWidth=2;ctx.stroke();ctx.beginPath();ctx.ellipse(39,0,14,12,0,0,tau);ctx.strokeStyle='#e1ba79';ctx.stroke();halo(39,0,17,'#ff6a2990');ctx.restore()}
function feather(x,y,s,angle,col,alpha){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(s,s);ctx.globalAlpha=alpha;let g=ctx.createLinearGradient(-10,0,18,0);g.addColorStop(0,'#ffb02b00');g.addColorStop(.5,col);g.addColorStop(1,'#fff6be');ctx.beginPath();ctx.moveTo(-24,0);ctx.quadraticCurveTo(2,-15,23,-1);ctx.quadraticCurveTo(9,12,-24,0);ctx.fillStyle=g;ctx.fill();line(-15,0,18,-1,'#ffdd9d',.9);ctx.restore()}
function phoenix(x,y,r,t){if(t<=0||t>=1)return;ctx.save();ctx.translate(x,y);let f=sm(t/.18)*(1-sm((t-.75)/.25));ctx.globalAlpha=f;halo(0,0,r*1.3,'#f95c3266');for(const sign of [-1,1]){for(let j=0;j<15;j++){let u=j/14,x=sign*(.16+u*.9)*r,y=-Math.sin(u*Math.PI*.82)*r*.75+Math.sin(t*8+u*2)*r*.12;feather(x,y,r/55*(1-u*.42),sign*(.35+u*.6)+(sign<0?Math.PI:0),j%3?'#ff8134':'#ffe19b',f)}}for(let j=0;j<7;j++){let ang=Math.PI/2+(j-3)*.22;feather(Math.cos(ang)*r*.34,Math.sin(ang)*r*.7,r/50,ang,'#ff442a',f)}poly([[-r*.13,0],[-r*.06,-r*.42],[r*.14,-r*.47],[r*.28,-r*.34],[r*.1,-r*.31],[r*.10,r*.25],[0,r*.59]],'#ffe2a0','#ffad49');halo(0,-r*.27,r*.24,'#fff0bd99');ctx.restore()}
function bagua(x,y,r,t){ctx.save();ctx.translate(x,y);const f=sm(t/.30)*(1-sm((t-2.30)/.60));ctx.globalAlpha=f;halo(0,0,r*1.42,'#dab75655');ring(0,0,r,'#ffe3a8',1,1,4);ring(0,0,r*.91,'#b9934f',1,1,1.3);ring(0,0,r*.70,'#ffe3a8',1,1,2);ctx.rotate(t*.48);for(let j=0;j<8;j++){ctx.save();ctx.rotate(j*tau/8);for(let k=0;k<3;k++){let yy=-r*(.76+k*.055),ww=r*.14;ctx.lineCap='butt';if((j>>k)&1){line(-ww,yy,-ww*.20,yy,'#ffdf8b',3);line(ww*.20,yy,ww,yy,'#ffdf8b',3)}else line(-ww,yy,ww,yy,'#ffdf8b',3)}ctx.restore()}ctx.beginPath();ctx.arc(0,0,r*.51,0,tau);ctx.fillStyle='#fbe7ba';ctx.fill();ctx.beginPath();ctx.arc(0,0,r*.51,-Math.PI/2,Math.PI/2);ctx.arc(0,r*.255,r*.255,Math.PI/2,-Math.PI/2,true);ctx.arc(0,-r*.255,r*.255,Math.PI/2,-Math.PI/2,false);ctx.closePath();ctx.fillStyle='#213339';ctx.fill();for(const [y,col] of [[-r*.255,'#fbe7ba'],[r*.255,'#213339']]){ctx.beginPath();ctx.arc(0,y,r*.075,0,tau);ctx.fillStyle=col;ctx.fill()}ctx.restore()}
function guardianShield(x,y,r,kind,alpha=1){ctx.save();ctx.translate(x,y);ctx.globalAlpha=alpha;const col=kind==='black'?'#cfb6ff':kind==='dragon'?'#8affda':'#b7edff';ctx.shadowColor=col;ctx.shadowBlur=18;const g=ctx.createLinearGradient(-r,-r,r,r);g.addColorStop(0,kind==='black'?'#757285':kind==='dragon'?'#b4d3bc':'#f4fdff');g.addColorStop(.22,kind==='black'?'#191827':kind==='dragon'?'#315c55':'#517fa2');g.addColorStop(.5,kind==='black'?'#403d52':kind==='dragon'?'#1b343e':'#9dd5f2');g.addColorStop(.82,kind==='black'?'#14131c':kind==='dragon'?'#436f62':'#437dab');g.addColorStop(1,col);let pts=[[-r*.74,-r*.57],[0,-r*.87],[r*.74,-r*.57],[r*.65,r*.30],[0,r*.95],[-r*.65,r*.30]];if(kind==='ice')pts=Array.from({length:6},(_,j)=>[Math.cos(j*tau/6)*r*.84,Math.sin(j*tau/6)*r*.84]);poly(pts,g,kind==='ice'?col:'#e7c982');poly(pts.map(([x,y])=>[x*.86,y*.86]),'#111e2c50',col);for(let i=0;i<pts.length;i++){let [xx,yy]=pts[i];halo(xx*.87,yy*.87,r*.07,col+'99')}
if(kind==='black'){for(let j=0;j<3;j++){let r0=r*(.23+j*.13);ring(0,0,r0,'#b7a0eb',.6,1,1.5)}poly([[0,-r*.46],[r*.15,-r*.08],[r*.40,0],[r*.15,r*.08],[0,r*.46],[-r*.15,r*.08],[-r*.40,0],[-r*.15,-r*.08]],'#b4a086','#fce6bd')}
if(kind==='dragon'){for(let j=0;j<5;j++)for(let i=0;i<5;i++){let xx=(i-2)*r*.20+(j%2)*r*.05,yy=(j-2)*r*.19;if(Math.abs(xx)>r*(.55-Math.max(0,j-2)*.09))continue;ctx.beginPath();ctx.arc(xx,yy,r*.1,0,Math.PI);ctx.strokeStyle='#a3d2b5';ctx.lineWidth=1.5;ctx.stroke()}poly([[-r*.38,-r*.38],[-r*.20,-r*.16],[0,-r*.32],[r*.20,-r*.16],[r*.38,-r*.38],[r*.25,r*.15],[0,r*.45],[-r*.25,r*.15]],'#326b56','#e2c784');line(-r*.23,-r*.01,-r*.07,r*.05,'#f4e2a0',3);line(r*.23,-r*.01,r*.07,r*.05,'#f4e2a0',3)}
if(kind==='ice'){for(let j=0;j<6;j++){let a=j*tau/6,xx=Math.cos(a)*r*.61,yy=Math.sin(a)*r*.61;line(0,0,xx,yy,col,2);for(let k of [-1,1])line(xx*.63,yy*.63,xx*.75+Math.cos(a+k*1.2)*r*.18,yy*.75+Math.sin(a+k*1.2)*r*.18,'#f0fbff',2)}halo(0,0,r*.29,'#c1f7ffa0')}ctx.restore()}
function wind(x,y,r,t,col){if(t<=0||t>=1)return;ctx.save();ctx.translate(x,y);ctx.globalAlpha=Math.sin(t*Math.PI);ctx.rotate(t*6);for(let j=0;j<4;j++){ctx.beginPath();for(let i=0;i<46;i++){let z=i/45,a=z*tau*1.13+j*tau/4,rr=r*(.18+z*.82);let px=Math.cos(a)*rr,py=Math.sin(a)*rr*.65;i?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.shadowColor=col;ctx.shadowBlur=10;ctx.strokeStyle=j%2?'#fbffff':col;ctx.lineWidth=2.4;ctx.stroke()}ctx.restore()}

  function frame(now){
   try{
    if(closed||!c.isConnected||!sgs16Allowed()||sgsRc1Rebase||previousBattle?.code!==key[0]||previousBattle?.matchId!==key[1]){c.cancelCinema35();return}
    if(now-lastFrame<(compact?40:32)||!gate(now)){raf=requestAnimationFrame(frame);return}lastFrame=now;if(!valid()){c.cancelCinema35();return}
    const g=get();if(!g){c.cancelCinema35();return}
    const tn=clock.step(now);if(tn>=1){completed=true;c.cancelCinema35();return}
    const {box,source:src,target:dst}=g,D=Math.min(1,sgs176Dpr(box.width,box.height,compact,c));
    if(c.width!==Math.floor(box.width*D)||c.height!==Math.floor(box.height*D)){c.width=Math.max(1,Math.floor(box.width*D));c.height=Math.max(1,Math.floor(box.height*D))}
    const layoutKey=[box.left,box.top,box.width,box.height].join(':');if(c.dataset.pw20LayoutKey!==layoutKey){c.dataset.pw20LayoutKey=layoutKey;Object.assign(c.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px'})}
    ctx.setTransform(c.width/box.width,0,0,c.height/box.height,0,0);ctx.clearRect(0,0,box.width,box.height);
    const dx=dst.x-src.x,dy=dst.y-src.y,len=self?Math.min(box.width,box.height)*.45:Math.hypot(dx,dy);if(len<10){c.cancelCinema35();return}
    const angle=self?0:Math.atan2(dy,dx),r=Math.max(compact?23:40,Math.min(compact?48:100,dst.size*.95,Math.min(box.width,box.height)*.20)),w=Math.max(compact?32:52,Math.min(r*1.45,len*.45,compact?64:130)),h=w*1.35,scale=w/100;
    W=w*3.5;H=w*3.5;const t=tn<contact?tn/contact*hitAt:hitAt+(tn-contact)/(1-contact)*(p.dur-hitAt),tail=t-hitAt,hit=tail>=0&&tail<.66;
    // Only actual melee sources lunge. Armor skill triggers are anchored to their owner.
    const melee=!self&&n!==3&&sgs170aMelee(e),route=u=>({x:src.x+dx*u,y:src.y+dy*u});
    if(melee)sgs170aDrawLunge(ctx,g,e,route,tn,r,compact,c,profile);
    const travel=sgs170aTravel(tn,Math.max(0,1-Math.min(len*.13,w*.25)/len)),ax=melee?len*travel.u:0;
    const a={x:0,y:0},b={x:len,y:0},f=sm(t/.20)*(1-sm((t-p.dur+.37)/.37)),phase=sm(t/hitAt),u=tail/.85;
    ctx.save();ctx.translate(self?dst.x-len+w*.27:src.x,self?dst.y:src.y);ctx.rotate(angle);ctx.globalAlpha=f;
     if(n===0){let v=sm((t-.30)/(hitAt-.3));sword(ax+w*.12,a.y-w*.22,scale*.95,-.8+v*1.1,'#f7ca78');sword(ax+w*.24,a.y+w*.20,scale*.95,.8-v*1.1,'#99e7ff');ring(ax,a.y,w*.98,'#f9c278',.7*phase,.45);slash(b.x,b.y,w*1.55,-.72,(t-1.13)/.65,'#ffcf79');slash(b.x,b.y,w*1.55,.72,(t-1.27)/.68,'#9ceaff');if(hit){spark(b.x,b.y,u,'#ffcc7a',45);spark(b.x,b.y,u,'#a2dfff',42)}}
 if(n===1){let v=sm((t-1.05)/.48);axe(ax+w*.19,a.y-w*.28+v*w*.38,scale*1.2,-1.65+2.12*v);if(t<1.05){ring(a.x,a.y+h*.48,w*(.45+phase*.6),'#ffaa6d',phase,.36,3);for(let j=0;j<15;j++){let a0=j*tau/15+t*3;halo(ax+Math.cos(a0)*w*.74,a.y+Math.sin(a0)*w*.7,3,'#ffb05a80')}}if(u>=0&&u<1){cracks(b.x,b.y+h*.34,w*2.2,u,'#ffdb9d');ring(b.x,b.y+h*.34,w*(.2+ease(u)*2.25),'#ffad61',1-u,.43,4);for(let j=0;j<24;j++){let angle=rnd(j)*tau,m=w*(.3+rnd(j+3)*1.5)*ease(u),x=b.x+Math.cos(angle)*m,y=b.y+Math.sin(angle)*m*.45-Math.sin(u*Math.PI)*w*.83;ctx.save();ctx.translate(x,y);ctx.rotate(j+u*6);ctx.globalAlpha=1-u;let s=w*(.025+rnd(j+12)*.052);poly([[-s,-s*.5],[s*.7,-s],[s,s*.6],[-s*.6,s]],'#9e7654','#f2c68e');ctx.restore()}}}
 if(n===2){let travel=sm((t-.55)/.83);sword(ax+w*.18,a.y,scale*1.12,-.18,'#8bd7ff');if(t>.45&&t<1.65){let x=a.x+(b.x-a.x)*travel;trail(a.x,a.y,x,b.y,'#7ddcff',.95,7);sword(x,a.y,scale*.65,0,'#a4e7ff','sword',.65);for(let i=0;i<3;i++)line(x-w*.5-i*9,a.y+(i-1)*w*.14,x+w*.15,a.y+(i-1)*w*.14,'#d0f7ff',2)}let q=(t-1.20)/.7;if(q>0&&q<1){ring(b.x,b.y,w*(.38+q*.9),'#c5f4ff',1-q,1,3);slash(b.x,b.y,w*1.65,-.18,q,'#c3f3ff')}}
 if(n===3){let p0=sm((t-.2)/1.03);bow(a.x+w*.48,a.y,scale*1.10,0,p0*(1-sm((t-1.28)/.3)),col);phoenix(a.x+w*.25,a.y-w*.36,w*1.18,(t-.18)/1.66);if(t>1.25&&t<1.86){let q=sm((t-1.25)/.51),x=a.x+w*.65+(b.x-a.x-w*.65)*q;trail(a.x,a.y,x,a.y,'#ff6434',.95,9);arrow(x,a.y,0,w*.92,1);for(let j=0;j<10;j++)feather(x-w*rnd(j),a.y+(rnd(j+16)-.5)*w*.65,scale*.5,0,'#ff8140',.7)}if(u>=0&&u<1){phoenix(b.x,b.y,w*1.25,u);spark(b.x,b.y,u,'#ff5e31',80,1.2);ring(b.x,b.y,w*(.3+u*2.0),'#ffbe6a',1-u,1,3)}}
 if(n===4){let q=sm((t-.42)/.98),x=a.x+(b.x-a.x)*q;wind(x,a.y,w*1.20,(t-.2)/1.72,'#b8efff');sword(ax+w*.19,a.y,scale*1.11,-.6+q*1.03,'#ddf7ff','saber');trail(a.x,a.y,x,a.y,'#b7f6ff',q*.87,5);slash(b.x,b.y,w*1.7,-.52,(t-1.14)/.72,'#e9ffff');if(u>=0&&u<1)wind(b.x,b.y,w*(1.0+u*.7),u,'#a8edff')}
 if(n>=5){let x=b.x-w*.27,y=b.y,fade=sm(t/.4)*(1-sm((t-2.30)/.6)),q=sm((t-.55)/(hitAt-.55));if(n===5){bagua(x,y,w*.69,t);let d=sm((t-hitAt)/.48);if(!self&&t>.65&&t<hitAt+.48){let xx=a.x+(x-a.x)*q+d*w*.35,yy=y-d*w*1.24;trail(a.x,a.y,xx,yy,'#ffb47d',.88*(1-d),5);sword(xx,yy,scale*.52,-d*.9,'#e8c18c','sword',1-d)}}
 else {let kind=n===6?'black':n===7?'dragon':'ice';ctx.save();ctx.translate(x,y);ctx.rotate(hit&&n===6?Math.sin(tail*48)*.025*(1-tail/.66):0);guardianShield(0,0,w*.72,kind,fade);ctx.restore();
 if(n===7){for(let j=0;j<6;j++){let a0=j*tau/6+t*.65,l=w*(1.0-phase*.24);let px=b.x+Math.cos(a0)*l,py=b.y+Math.sin(a0)*l*.65;ctx.save();ctx.translate(px,py);ctx.rotate(a0);poly([[-w*.10,-w*.06],[0,-w*.12],[w*.11,-w*.05],[w*.05,w*.09],[-w*.08,w*.09]],'#397f72','#f2d896');ctx.restore()}}
 if(n===8){for(let i=0;i<6;i++){let a0=i*tau/6+t*.4,xx=x+Math.cos(a0)*w*.83,yy=y+Math.sin(a0)*w*.83;ring(xx,yy,w*.14,'#ddfaff',fade*.68,1,1.8)}}if(!self&&t>.65&&t<hitAt+.12){let xx=a.x+(x-a.x)*q;trail(a.x,a.y,xx,y,'#eab77c',.75*(1-sm((t-hitAt)/.12)),4);sword(xx,y,scale*.52,0,'#ffe0a4','sword',1-sm((t-hitAt)/.12))}}
 if(u>=0&&u<1){ring(x,y,w*(.5+ease(u)*1.5),col,1-u,1,3);spark(x,y,u,col,n===8?60:35,.65);halo(x,y,w*(1.1+u*.3),col+'50')}}

    if(hit){let q=tail/.66;ctx.save();ctx.globalAlpha=1-q;halo(b.x,b.y,w*(p.def?1.05:1.55),col+'80');ring(b.x,b.y,w*(.3+ease(q)*1.55),col,1-q,1,2.5);if(!p.def)spark(b.x,b.y,q,col,40,1.05);ctx.restore()}
    ctx.restore();
    let damageDrawn=false;
    if(!p.def&&tn>=contact){const anchor=sgs167Anchor(g,compact),tt=sgs173ArtTime(tn,contact);impactArt.damage(anchor.x,anchor.y,anchor.r,tt,Number(e.amount)>=2,compact);damageDrawn=sgs167Number(ctx,g,anchor,Number(e.amount),tt,false,compact);if(Number(e.amount)>=2)sgs176Accent(ctx,c,anchor,tn,contact,'heavy',compact)}
    if(!self&&!p.def&&!melee)pw20DrawRecoil(ctx,g,e,tn,compact,c);
    sgs169SeatPulse(ctx,g,src,[dst],tn,compact,col,contact);sgs168Protect(ctx,g,[src.seat,dst.seat]);
    sgs173Mark(c,tn,contact,damageDrawn);c.dataset.progress=tn.toFixed(3);c.dataset.layer='battlefield-content-mask';
    if(playAudio)for(const [at,kind] of p.cues)if(t+1e-6>=at&&!seen.has(at)){seen.add(at);if(self&&kind==='rush')continue;const q=cue(kind,at>=hitAt?3:2);if(q)ownGroups.add(q)}
    raf=requestAnimationFrame(frame)
   }catch(err){c.dataset.alpha9Error=String(err);c.cancelCinema35()}
  }
  raf=requestAnimationFrame(frame);return c;
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)for(const c of [...active])c.cancelCinema35()});
 return {play,validArmor,stats:()=>({...stats,active:active.size})}
 })();
 window.PW20A9=pw20A9;
 // The two expansion armor activations already emit authoritative skillFx164.
 // Suppress only their older parallel trigger overlays, keeping equip/cast effects.
 if(typeof pw14Fx!=='undefined'&&typeof pw14Fx.sync==='function'){
  const base=pw14Fx.sync;pw14Fx.sync=function(v){
   if(!Array.isArray(v?.cards14Fx)||!Array.isArray(v?.skillFx164))return base(v);
   return base({...v,cards14Fx:v.cards14Fx.filter(e=>!(e?.kind==='trigger'&&['玄龍戰甲','寒鐵護心'].includes(e.name)))})
  };
 }

 if(typeof sgs164Valid==='function'){
  const base=sgs164Valid;sgs164Valid=(e,ids)=>pw20A9.validArmor(e,ids)||base(e,ids)
 }
 if(typeof sgs164Play==='function'){
  const base=sgs164Play;sgs164Play=function(e,valid,compact=false){return pw20A9.play(e,valid,compact,true,true)||base(e,valid,compact)}
 }
 if(typeof sgs163PlayWeapon==='function'){
  const base=sgs163PlayWeapon;sgs163PlayWeapon=function(e,valid,compact=false,withSound=false){return pw20A9.play(e,valid,compact,withSound)||base(e,valid,compact,withSound)}
 }
 if(typeof battleEffects==='function'){
  const baseBattleEffects=battleEffects;
  battleEffects=function(v){const silent=!sgsRc1MayPresent()||sgsRc1Rebase;pw20A5b.collect(v,previousBattle,silent);pw20A5.update(v);baseBattleEffects(v);windSync(v);queueMicrotask(()=>{syncVitality(v,silent);pw20SyncLife(v,silent);pw20A4.sync(v,silent)})};
 }
 if(typeof pw17State!=='undefined'&&pw17State){windSync(pw17State);sync(pw17State);syncVitality(pw17State);pw20SyncLife(pw17State,true);pw20A4.sync(pw17State,true);pw20A5.update(pw17State)}
 window.addEventListener('resize',clearVitality,{passive:true});
 $('players')?.addEventListener('scroll',clearVitality,{passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearVitality()});
 motionPreference.addEventListener('change',clearVitality);
 document.addEventListener('click',e=>{if(e.target.closest('#effects,#sound'))queueMicrotask(()=>{if(!effectsEnabled||!soundEnabled)clearVitality()})});
 setInterval(()=>{if(vitalityNodes.length&&(!vitalityAllowed()||!effectsEnabled||motionPreference.matches))clearVitality()},100);

 // V2.0.2: use the existing hand-card visual language for resolution artwork only.
 // The public log does not identify the physical card's suit/rank: do not invent it.
 if(typeof showResolution==='function'){
  const baseResolution=showResolution;
  const cardStyle=document.createElement('style');
  cardStyle.textContent=`
body.battle #tableCenter #resolution:has(.pw20CenterCard){display:flex!important;align-items:center!important;justify-content:center!important;gap:8px!important;flex-wrap:nowrap!important;min-height:0!important;height:100%!important;max-height:100%!important;overflow:hidden!important}
body.battle #tableCenter #resolution .pw20CenterCard{box-sizing:border-box;flex:0 0 auto;width:clamp(70px,6.5vw,112px);aspect-ratio:93/130;max-height:100%;margin:0;padding:3px;display:flex;flex-direction:column;align-items:stretch;justify-content:space-between;gap:2px;border:1px solid #a98b53;border-radius:6px;background:#e9d7ae;color:#39291b;overflow:hidden;box-shadow:0 2px 6px #0006}
body.battle #tableCenter #resolution .pw20CenterArt{display:flex;align-items:center;justify-content:center;flex:1 1 0;min-height:0;min-width:0;overflow:hidden;border:1px solid #a98b53;background:#d9c7a2}
body.battle #players #tableCenter #resolution .pw20CenterCard img{display:block!important;width:100%!important;height:100%!important;max-width:100%!important;max-height:100%!important;object-fit:contain!important;object-position:center!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;background:transparent!important;flex:0 1 auto!important}
body.battle #tableCenter #resolution .pw20CenterLabel{flex:none;text-align:center;background:#efe0bd;color:#39291b;line-height:1.1;padding:2px 0}
body.battle #tableCenter #resolution .pw20CenterLabel b{display:block;font:bold clamp(10px,1vw,15px) serif;overflow-wrap:anywhere}
body.battle #tableCenter #resolution .pw20CenterLabel small{display:block;font:clamp(7px,.6vw,10px) system-ui;color:#39291b;line-height:1.15;overflow-wrap:anywhere}
body.battle #tableCenter #resolution:has(.pw20CenterCard)>span{min-width:0;max-width:65%;white-space:normal!important;overflow-wrap:anywhere}
body.sgs135.pw17.battle #tableCenter #resolution .pw20CenterCard{width:42px;padding:1px;gap:1px;border-radius:3px}
body.sgs135.pw17.battle #tableCenter #resolution .pw20CenterLabel{padding:0}
body.sgs135.pw17.battle #tableCenter #resolution .pw20CenterLabel b{font-size:8px}
body.sgs135.pw17.battle #tableCenter #resolution .pw20CenterLabel small{font-size:6px;line-height:1}
body.sgs135.pw17.battle #players.sgs1381Ring #tableCenter #resolution .pw20CenterCard{width:32px}
body.sgs135.pw17.battle #players.sgs1381Ring #tableCenter #resolution .pw20CenterLabel b{font-size:7px}
body.sgs135.pw17.battle #players.sgs1381Ring #tableCenter #resolution .pw20CenterLabel small{display:none}
body.sgs135.pw17.battle #players.sgs1381Ring.sgs1381Short #tableCenter #resolution .pw20CenterCard{width:26px}
`;
  document.head.append(cardStyle);
  function frameResolutionCard(){
   const area=$('resolution'),img=area?.querySelector('img');
   if(!img||img.closest('.pw20CenterCard'))return;
   const name=img.alt;if(!name)return;
   const figure=document.createElement('figure');figure.className='pw20CenterCard';
   const art=document.createElement('div');art.className='pw20CenterArt';
   const label=document.createElement('figcaption');label.className='pw20CenterLabel';
   const title=document.createElement('b');title.textContent=name;label.append(title);
   const detail=typeof shortEffects!=='undefined'?shortEffects[name]:null;
   if(detail){const small=document.createElement('small');small.textContent=detail;label.append(small)}
   figure.append(art,label);img.replaceWith(figure);art.append(img);
  }
  showResolution=function(...args){const result=baseResolution.apply(this,args);frameResolutionCard();return result};
  frameResolutionCard();
 }
 document.title=document.title.replace('V1.5 Final','V2.0.2 Final');
 for(const el of document.querySelectorAll('small'))if(el.textContent.trim()==='V1.5 Final｜多人連線')el.textContent=el.textContent.replace('V1.5 Final','V2.0.2 Final');
})();

// Public harvest P0 — P1a: render the public snapshot using the existing hand-card artwork.
(function(){
 const style=document.createElement('style');
 style.textContent=`
 #pwHarvestPublic[hidden]{display:none!important}
 /* Keep the public board below the official battle-effect canvases (26+),
    and out of the native-dialog top layer. Only the panel accepts input. */
 #pwHarvestPublic{position:fixed;inset:0;z-index:24;display:flex;align-items:center;justify-content:center;padding:12px;background:transparent;box-sizing:border-box;pointer-events:none;font:inherit;color:#f5ead0}
 #pwHarvestPublic *{box-sizing:border-box}
 #pwHarvestPublic.phObserve .phPanel{pointer-events:none}
 #pwHarvestPublic .phPanel{pointer-events:auto;width:min(880px,100%);max-height:calc(100% - 24px);overflow:auto;overscroll-behavior:contain;border:1px solid #bd9958;border-radius:12px;background:linear-gradient(155deg,#20354aee,#101b2bf5 62%);padding:clamp(10px,1.6vw,18px);box-shadow:0 8px 28px #0009}
 #pwHarvestPublic .phHead{display:flex;align-items:center;justify-content:space-between;gap:10px}
 #pwHarvestPublic .phTitle{font-size:clamp(20px,2.2vw,28px);font-weight:800;color:#ffe3a0}
 #pwHarvestPublic .phClock{font-size:15px;font-variant-numeric:tabular-nums;color:#ffe3a0}
 #pwHarvestPublic .phStatus{margin:5px 0 8px;font-size:14px;line-height:1.4;color:#e5eff7}
 #pwHarvestPublic .phOrder{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px}
 #pwHarvestPublic .phOrder span{padding:3px 7px;border-radius:6px;background:#ffffff12;color:#c7d7e7;font-size:12px}
 #pwHarvestPublic .phOrder .current{border:1px solid #f1c770;background:#7d5a2a;color:#fff}
 #pwHarvestPublic .phOrder .done{color:#a6e2bd}
 #pwHarvestPublic .phGrid{display:grid;grid-template-columns:repeat(var(--ph-cols,4),minmax(0,1fr));gap:9px;align-items:start}
 #pwHarvestPublic .phCard{display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:5px;min-width:0;width:100%;padding:3px;margin:0;background:transparent;border:1px solid transparent;border-radius:7px;color:#f5ead0;font:inherit;white-space:normal;box-shadow:none;transform:none}
 #pwHarvestPublic .phCard:disabled{opacity:1;cursor:default;background:transparent}
 #pwHarvestPublic .phCard:not(:disabled){cursor:pointer;border-color:#c6aa75;background:#263548;outline:1px solid #d8ac68}
 #pwHarvestPublic .phCard:not(:disabled):hover,#pwHarvestPublic .phCard:focus-visible{outline:2px solid #fff2a9;background:#4b3b26;transform:translateY(-2px)}
 /* Same picture source and proportions as official hand cards. No new art files. */
 #pwHarvestPublic .phFace{position:relative;width:100%;max-width:112px;aspect-ratio:93/130;margin:0;background:#e9d7ae;color:#39291b;border:1px solid #a98b53;border-radius:6px;overflow:hidden;box-shadow:0 2px 5px #0005}
 #pwHarvestPublic .phFace img{position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none}
 #pwHarvestPublic .phFace.painted img{inset:17% 3% 26%;width:94%;height:57%;object-fit:cover;border:1px solid #a98b53}
 #pwHarvestPublic .phSuit{position:absolute;top:3%;left:5%;z-index:2;font:bold clamp(12px,1.1vw,16px) Georgia,serif;color:#191919;background:#efe0bded;border-radius:2px;padding:0 2px;line-height:1.15}
 #pwHarvestPublic .phRed{color:#a31e25}
 #pwHarvestPublic .phLabel{position:absolute;bottom:2%;left:3%;right:3%;z-index:2;text-align:center;background:#efe0bd;color:#39291b;font:bold clamp(11px,1.3vw,16px) serif;line-height:1.2;overflow-wrap:anywhere}
 #pwHarvestPublic .phLabel small{display:block;font:clamp(8px,.8vw,10px) system-ui;color:#594737;line-height:1.1}
 #pwHarvestPublic .phOwner{font-size:11px;line-height:1.2;max-width:100%;min-height:24px;overflow-wrap:anywhere;text-align:center;color:#f5ead0}
 #pwHarvestPublic .phTaken .phFace{filter:brightness(.53) saturate(.7)}
 #pwHarvestPublic .phTaken .phOwner{color:#b8e6c7}
 #pwHarvestPublic .phWaiting .phFace{filter:brightness(.85)}
 #pwHarvestPublic .phCard.phTaken{outline:none;border-color:#526b73}
 #pwHarvestPublic .phCard.phNewlyTaken .phFace{animation:phClaim .45s ease-out}
 @keyframes phClaim{0%{filter:brightness(1.15);box-shadow:0 0 15px #ffe4a0;transform:scale(1.05)}100%{filter:brightness(.53) saturate(.7);transform:scale(1)}}
 /* Original counter and skill prompts retain their native dialog and controls. */
 #pwHarvestPublic.phDock{align-items:flex-start;padding-top:8px}
 #pwHarvestPublic.phDock .phPanel{pointer-events:none;width:min(660px,100%);max-height:34vh;padding:6px 10px;background:#152639eb;box-shadow:0 3px 14px #0006}
 #pwHarvestPublic.phDock .phFace{max-width:57px}
 #pwHarvestPublic.phDock .phLabel small{display:none}
 #pwHarvestPublic.phDock .phLabel{font-size:9px}
 #pwHarvestPublic.phDock .phSuit{font-size:10px}
 #pwHarvestPublic.phDock .phCard{padding:1px;gap:2px}
 #pwHarvestPublic.phDock .phOwner{font-size:9px;min-height:0}
 #pwHarvestPublic.phDock .phOrder,#pwHarvestPublic.phDock .phClock{display:none}
 #pwHarvestPublic.phDock .phTitle{font-size:16px}
 #pwHarvestPublic.phDock .phStatus{font-size:11px;margin:2px 0 4px}
 #actions .phLegacyPick{display:none!important}
 @media(max-width:640px) and (orientation:portrait){#pwHarvestPublic{padding:8px}#pwHarvestPublic .phPanel{padding:9px;max-height:calc(100% - 16px)}#pwHarvestPublic .phGrid{grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}#pwHarvestPublic .phCard{padding:2px;gap:3px}#pwHarvestPublic .phFace{max-width:88px}#pwHarvestPublic .phOrder{margin-bottom:6px}#pwHarvestPublic .phOrder span{font-size:10px;padding:3px 4px}#pwHarvestPublic .phOwner{font-size:10px;min-height:22px}#pwHarvestPublic.phDock .phFace{max-width:46px}}
 @media(max-height:480px) and (orientation:landscape){#pwHarvestPublic{padding:5px}#pwHarvestPublic .phPanel{padding:6px 10px;max-height:calc(100% - 10px)}#pwHarvestPublic .phFace{max-width:78px}#pwHarvestPublic .phGrid{gap:5px}#pwHarvestPublic .phTitle{font-size:18px}#pwHarvestPublic .phStatus{font-size:12px;margin:2px 0 4px}#pwHarvestPublic .phOrder{margin-bottom:4px}#pwHarvestPublic .phOrder span{font-size:10px;padding:2px 4px}#pwHarvestPublic .phLabel small{font-size:8px}#pwHarvestPublic .phOwner{font-size:10px;min-height:20px}#pwHarvestPublic.phDock .phFace{max-width:42px}}
 @media(prefers-reduced-motion:reduce){#pwHarvestPublic .phCard.phNewlyTaken .phFace{animation:none}#pwHarvestPublic .phCard:hover{transform:none}}
 `;
 document.head.append(style);
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 const root=el('section');root.id='pwHarvestPublic';root.hidden=true;root.dataset.version='P1a';root.setAttribute('role','region');root.setAttribute('aria-label','五穀豐登公開選牌');
 const panel=el('div','phPanel'),head=el('div','phHead'),title=el('strong','phTitle','五穀豐登'),clock=el('span','phClock'),status=el('div','phStatus'),order=el('div','phOrder'),grid=el('div','phGrid');
 status.setAttribute('aria-live','polite');head.append(title,clock);panel.append(head,status,order,grid);root.append(panel);document.body.append(root);
 const publicPhase=v=>!!(v?.started&&!v.winner&&v.harvestPublic&&!v.harvestPublic.complete&&v.phase==='harvest');
 // Suppress only the previous harvest picker. Restore the original counter/skill UI,
 // including special legal response skills, instead of replacing it with a duplicate modal.
 if(typeof syncChoice==='function'){
  const baseChoice=syncChoice;
  syncChoice=function(v){
   const active=publicPhase(v),result=baseChoice.call(this,active?{...v,pending:{...v.pending,actor:null}}:v);
   const actions=document.getElementById?.('actions');
   if(actions){const labels=new Set((active?v.pool||[]:[]).map(c=>c.suit+c.rank+' '+c.name));for(const b of actions.querySelectorAll('button'))b.classList.toggle('phLegacyPick',active&&labels.has(b.textContent.trim()))}
   return result;
  };
 }
 let latest=null,signature='',locked=false,ends=0,completionUntil=0,completedKey='',previousKey='',previousPicked=new Map();
 const label=(v,id)=>{const p=v.players.find(q=>q.id===id);return p?(p.hero||p.name)+' · '+p.name+(id===v.me?'（你）':''):'未知玩家'};
 const rank=c=>({1:'A',11:'J',12:'Q',13:'K'}[c.rank]||c.rank);
 const hide=()=>{root.hidden=true;signature='';latest=null;clock.textContent='';previousKey='';previousPicked.clear()};
 function timer(){
  if(root.hidden)return;
  if(!document.body.classList.contains('battle'))return hide();
  if(completionUntil&&performance.now()>=completionUntil)return hide();
  clock.textContent=ends?Math.max(0,Math.ceil((ends-performance.now())/1000))+' 秒':'';
 }
 function cardFace(c){
  const src=typeof sourceCards!=='undefined'?sourceCards[c.name]:null;
  const detail=(typeof shortEffects!=='undefined'&&shortEffects[c.name])||(typeof descriptions!=='undefined'&&descriptions[c.name])||'';
  const painted=!!((typeof newArt!=='undefined'&&newArt[c.name])||detail||!src);
  const f=el('figure','phFace'+(painted?' painted':''));
  if(src){const img=el('img');img.src=src;img.alt=c.name;img.draggable=false;f.append(img)}
  f.append(el('figcaption','phSuit'+(['♥','♦'].includes(c.suit)?' phRed':''),c.suit+rank(c)));
  if(painted){const name=el('div','phLabel',c.name);if(detail)name.append(el('small','',detail));f.append(name)}
  return f;
 }
 async function send(id){
  if(locked||!latest)return;
  const v=latest,me=v.players.find(p=>p.id===v.me);
  if(!publicPhase(v)||v.pending?.actor!==v.me||!me?.alive||me.autoPlay||!v.harvestPublic.cards.some(c=>c.id===id&&c.pickedBy===null))return;
  locked=true;signature='';paint(v,false);
  try{await call('respond',{cardId:id})}finally{locked=false;signature='';if(latest)paint(latest,false)}
 }
 function paint(v,fresh=true){
  const h=v?.harvestPublic;
  if(!v?.started||v.winner||!h||!document.body.classList.contains('battle'))return hide();
  const key=v.code+'|'+v.matchId+'|'+h.id;
  if(h.complete){
   if(completedKey!==key){completedKey=key;completionUntil=performance.now()+2300}
   if(!h.completedAt||v.serverNow-h.completedAt>3500||performance.now()>=completionUntil)return hide();
  }else completionUntil=0;
  latest=v;
  if(fresh)ends=!h.complete&&v.deadline&&Number.isFinite(v.serverNow)?performance.now()+Math.max(0,v.deadline-v.serverNow):0;
  const pick=publicPhase(v),negate=!h.complete&&v.phase==='counter'&&v.pending?.cardName==='五穀豐登';
  const me=v.players.find(p=>p.id===v.me),own=v.pending?.actor===v.me&&me?.alive&&!me.autoPlay;
  const dock=h.complete||(!pick&&own);
  root.classList.toggle('phDock',dock);root.classList.toggle('phObserve',!own||!pick);root.hidden=false;
  const picked=h.cards.filter(c=>c.pickedBy!==null);
  const sig=JSON.stringify([key,h.cards,h.current,h.skipped,h.complete,v.phase,v.pending?.actor,v.pending?.counterCount,own,locked]);
  if(signature===sig){timer();return}signature=sig;
  title.textContent=h.complete?'五穀豐登 · 結算完成':'五穀豐登';
  status.textContent=h.complete?'已選取 '+picked.length+'/'+h.cards.length+' 張 · 剩餘公開牌進入棄牌堆':negate?'等待無懈可擊：'+label(v,v.pending.actor)+'（目標 '+label(v,h.current)+'）':pick?(own?'輪到你選牌':'輪到 '+label(v,h.current)+' 選牌')+' · '+picked.length+'/'+h.cards.length+' 已選':'等待其他技能響應 · 公開牌保留';
  order.replaceChildren(...h.order.map((id,i)=>{const selected=picked.some(c=>c.pickedBy===id),skipped=h.skipped.find(q=>q.id===id);return el('span',id===h.current?'current':selected||skipped?'done':'',(i+1)+'. '+label(v,id)+(selected?' ✓':skipped?(skipped.reason==='counter'?' · 被抵消':' · 略過'):''))}));
  const animate=previousKey===key&&typeof effectsEnabled!=='undefined'&&effectsEnabled&&!(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
  grid.style.setProperty('--ph-cols',String(Math.max(1,Math.min(8,h.cards.length))));
  grid.replaceChildren(...h.cards.map(c=>{
   const taken=c.pickedBy!==null,newly=taken&&animate&&previousPicked.get(c.id)===null;
   const b=el('button','phCard'+(taken?' phTaken':!own?' phWaiting':'')+(newly?' phNewlyTaken':''));b.type='button';b.disabled=taken||!pick||!own||locked;b.dataset.cardId=String(c.id);
   const owner=taken?'✓ '+label(v,c.pickedBy):h.complete?'未選取':own&&pick?'可選取':'等待選取';
   b.append(cardFace(c),el('span','phOwner',owner));b.setAttribute('aria-label',c.suit+rank(c)+' '+c.name+'，'+owner);
   if(!b.disabled)b.onclick=()=>send(c.id);return b;
  }));
  previousKey=key;previousPicked=new Map(h.cards.map(c=>[c.id,c.pickedBy]));
  timer();
 }
 // Keep the official effect pipeline untouched and render only from its authoritative snapshots.
 const previous=typeof battleEffects==='function'?battleEffects:null;
 if(previous)battleEffects=function(v){const result=previous.apply(this,arguments);paint(v);const bar=document.getElementById?.('pw17Name');if(bar&&v?.started&&!bar.textContent.includes('V2.0.3 Final')){bar.textContent=bar.textContent.replace('V2.0.2 Final','V2.0.3 Final');bar.title=bar.textContent}return result};
 if(typeof document.title==='string')document.title=document.title.replace('V2.0.2 Final','V2.0.3 Final');
 for(const el of (document.querySelectorAll?.('small')||[]))if(el.textContent.trim()==='V2.0.2 Final｜多人連線')el.textContent='V2.0.3 Final｜多人連線';
 setInterval(timer,250);
 new MutationObserver(()=>{if(!document.body.classList.contains('battle'))hide()}).observe(document.body,{attributes:true,attributeFilter:['class']});
})();

// SGS P1: warn before a voluntary black Slash against an active shield; retain the rules
// for intentionally played attacks, forced attacks, redirected attacks and armor bypass.
(function(){
 function blockedTargets(v,a){
  if(!v?.started||v.winner||v.phase!=='play'||v.turn!==v.me)return [];
  const me=v.players.find(p=>p.id===v.me);
  if(!me?.alive||me.autoPlay||me.equip?.weapon?.name==='青釭劍')return [];
  const hand=v.hand||[],black=c=>['♠','♣'].includes(c?.suit);
  let isBlackSlash=false;
  if(Array.isArray(a.cardIds)){
   const cards=a.cardIds.map(id=>hand.find(c=>c.id===id));
   isBlackSlash=me.equip?.weapon?.name==='丈八蛇矛'&&cards.length===2&&new Set(a.cardIds).size===2&&cards.every(black);
  }else{
   const c=hand.find(c=>c.id===a.cardId);
   isBlackSlash=black(c)&&(c.name==='殺'&&(!a.as||a.as==='殺')||a.as==='殺'&&me.hero==='趙雲'&&c.name==='閃');
  }
  if(!isBlackSlash)return [];
  return (a.targets||[a.target]).map(id=>v.players.find(p=>p.id===id)).filter(p=>p?.alive&&p.equip?.armor?.name==='仁王盾'&&!v.cards14?.armorOff?.includes(p.id));
 }
 if(typeof call!=='function')return;
 const original=call;
 const snapshot=()=>typeof roomFlowState123!=='undefined'&&roomFlowState123?roomFlowState123:typeof pw17State!=='undefined'?pw17State:null;
 const sameContext=(a,b)=>!!(a&&b&&a.code===b.code&&a.matchId===b.matchId&&a.revision===b.revision&&b.phase==='play'&&b.turn===b.me);
 let open=null,openingView=null;
 if(typeof battleEffects==='function'){
  const previous= battleEffects;
  battleEffects=function(v){
   if(open&&!sameContext(openingView,v)&&open.open)open.close();
   return previous.apply(this,arguments);
  };
 }
 call=async function(action,a={}){
  const v=snapshot();
  const targets=action==='play'?blockedTargets(v,a):[];
  if(!targets.length)return original.apply(this,arguments);
  if(open)return;
  const targetNames=targets.map(q=>q.hero||q.name).join('、');
  const message='黑色殺對 '+targetNames+' 的仁王盾無效。這次攻擊會被抵消，仍可能消耗殺及出牌次數。';
  let yes=false;
  // Reuse the existing accessible game dialog and button styling.
  if(typeof skillDialog==='function'&&typeof skillBtn==='function'){
   const d=skillDialog('sgsShieldConfirm','仁王盾・攻擊提醒');open=d;openingView=v;
   const msg=document.createElement('p');msg.textContent=message;d.append(msg);
   const footer=document.createElement('footer');d.append(footer);
   yes=await new Promise(resolve=>{
    let done=false;const finish=answer=>{if(done)return;done=true;resolve(answer);if(d.open)d.close()};
    d.addEventListener('cancel',e=>{e.preventDefault();finish(false)});
    d.addEventListener('close',()=>finish(false));
    skillBtn(footer,'取消攻擊',()=>finish(false)).autofocus=true;
    skillBtn(footer,'仍要使用殺',()=>finish(true));
    if(typeof d.showModal==='function')d.showModal();else finish(false);
   });
   open=null;openingView=null;
  }else yes=window.confirm(message+'\n仍要使用殺嗎？');
  if(!yes)return;
  const fresh=snapshot();
  if(!sameContext(v,fresh)){
   if(typeof sgsRc2Warn==='function')sgsRc2Warn('遊戲狀態已更新，請重新選擇攻擊目標。');return;
  }
  return original.call(this,action,a);
 };
})();

// P2 Alpha 2: balance-only UI adapter. Preserve the complete P1a presentation,
// original game dialogs, public harvest, artwork and sound/animation paths.
(()=>{
 'use strict';
 const rules={
  曹仁:'鎮關：每輪限一次，成為殺的目標時，可以棄置一張手牌，取消該次攻擊。；整軍：回合結束時，若沒有手牌，摸一張牌。',
  張角:'天兆：出牌階段限一次，棄置一張黑色手牌，指定一名其他武將判定。黑色且其有手牌，令其棄置一張手牌；紅色則你摸兩張牌。；雷引：每輪限一次，其他武將最終判定為黑桃時，可以指定一名其他武將造成1點雷電傷害。',
  龐統:'鳳策：每個自己的回合限一次，使用紅色非延時錦囊並完成結算後，可以摸一張牌。；浴火：每局限一次，進入瀕死時，可以棄置全部手牌，恢復至1點體力並摸三張牌。',
  賈詡:'亂策：出牌階段限一次，棄置一至兩張手牌，指定等量的其他武將。各目標棄置一張手牌；沒有手牌者改為受到1點傷害。；避禍：每輪限一次，成為其他武將非延時單體錦囊的目標時，可以棄置一張手牌，使該錦囊對你無效。',
  太史慈:'雙戟：每回合限一次，你的殺被閃抵消後，可以棄置一張手牌，對另一名合法目標額外使用一張殺。；破兵：你的殺即將命中且目標有裝備時，可以改為棄置其一件裝備，不造成傷害；每回合首次成功破兵時，你摸一張牌。',
  袁紹:'號軍：出牌階段限一次，棄置一至兩張手牌，指定等量的其他武將。各目標交給你一張手牌，或受到1點傷害。；雄據：棄牌階段若你的手牌數為全場最多（含並列），手牌上限＋1。',
  馬騰:'鐵騎令：出牌階段限一次，棄置一張手牌，使指定的其他武將下個回合攻擊範圍＋1；該武將於該回合首次以殺造成傷害時，若你存活，你摸一張牌。不可疊加。；西涼奔襲：若你裝備坐騎，每回合首次使用殺造成傷害後，摸一張牌。',
  馬岱:'突騎：每個自己的回合，第一張殺的攻擊範圍＋1。；封路：出牌階段限一次，棄置一張黑色手牌，指定一名其他武將。該武將計算與你的距離＋1，你對其距離不變，直到你的下個回合開始。'
 };
 if(typeof descriptions!=='undefined')Object.assign(descriptions,rules);
 if(typeof pw15Help!=='undefined')pw15Help.鐵騎令='棄一張手牌，令指定的其他武將下個回合攻擊範圍＋1；其首次以殺造成傷害時，存活的馬騰摸一張牌。';
 if(typeof pw15PublicLabels!=='undefined'){
  pw15PublicLabels.order[1]='下個回合攻擊範圍＋1；首次殺命中造成傷害，存活的馬騰摸一張牌';
  pw15PublicLabels.orderActive[1]='本回合攻擊範圍＋1；首次殺造成傷害，存活的馬騰摸一張牌';
 }
 if(typeof seatDistance==='function')seatDistance=function(v,a,b){
  if(a.id===b.id)return 0;
  const live=v.players.filter(q=>q.alive),d=Math.abs(live.indexOf(a)-live.indexOf(b));
  return Math.max(1,Math.min(d,live.length-d)+(b.equip?.plus?1:0)-(a.equip?.minus?1:0)-(a.hero==='馬超'?1:0)+(v.exp13?.roads||[]).filter(x=>x.owner===b.id&&x.target===a.id).length);
 };
 if(typeof skillButtons!=='function')return;
 const prior=skillButtons;
 function openVariable(v,n,cards,others){
  if(!pw13Guard(v))return;
  pw13ClearIntent();pw13Intent=v;
  const max=Math.min(2,cards.length,others.length);
  if(max<1)return;
  pickCards28(n+'・選擇手牌（每名目標一張）',cards,1,max,ids=>{
   if(!pw13Guard(v))return;
   chooseSeats(v,others,n+'・選擇'+(ids.length===2?'第一名':'')+'目標',([target])=>{
    if(!pw13Guard(v))return;
    if(ids.length===1){pw13ClearIntent();return call('skill',{skill:n,cardIds:ids,targets:[target]})}
    chooseSeats(v,others.filter(q=>q.id!==target),n+'・選擇第二名目標',([second])=>{
     if(!pw13Guard(v))return;
     pw13ClearIntent();call('skill',{skill:n,cardIds:ids,targets:[target,second]})
    });pw13Tag('targetDialog');
   });pw13Tag('targetDialog');
  });pw13Tag('cardsDialog28');
 }
 skillButtons=function(v,a){
  const result=prior.apply(this,arguments);
  if(v.phase==='exp12'&&v.pending?.actor===v.me&&v.pending.skillName==='浴火'){
   for(const el of a.querySelectorAll('strong'))if(el.textContent.startsWith('浴火・'))el.textContent='浴火・棄置全部手牌，恢復至1點體力並摸三張牌（每局一次）';
  }
  if(v.phase!=='play'||v.turn!==v.me||v.pending)return result;
  const me=v.players.find(q=>q.id===v.me),n=me?.hero==='賈詡'?'亂策':me?.hero==='袁紹'?'號軍':null;
  if(!n)return result;
  for(const button of a.querySelectorAll('button'))if(button.dataset.exp13Active===n||button.textContent.trim()==='發動 '+n)button.remove();
  const ready=n==='亂策'?v.exp13?.active?.includes(n):v.exp12&&!v.exp12.used?.includes(n);
  const others=v.players.filter(q=>q.alive&&q.id!==v.me),cards=v.hand||[];
  if(ready&&others.length&&cards.length){
   const b=skillBtn(a,'發動 '+n,()=>openVariable(v,n,cards,others));
   if(n==='亂策')b.dataset.exp13Active=n;
   b.dataset.p2Variable=n;
  }
  return result;
 };
})();

// RC 2: bind the existing auto-play command to the visible match and this
// seat's control generation. Other players' actions do not invalidate it.
(()=>{
 if(typeof call!=='function')return;
 const original=call;
 call=function(action,a={}){
  if(action==='autoPlay'){
   const v=typeof roomFlowState123!=='undefined'&&roomFlowState123?roomFlowState123:typeof pw17State!=='undefined'?pw17State:null;
   if(v?.matchId&&Number.isInteger(v.autoControlRevision))return original.call(this,action,{...a,matchId:v.matchId,autoControlRevision:v.autoControlRevision});
  }
  return original.apply(this,arguments);
 };
})();

// P2 RC 2: read-only aggregate balance report; no effect, audio, or room changes.
(()=>{
 if(typeof document==='undefined'||typeof fetch!=='function')return;
 const label=[...document.querySelectorAll('small')].find(el=>el.textContent.trim()==='V2.0.3 Final｜多人連線');
 if(!label||document.getElementById('p2StatsButton'))return;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 const open=el('button','武將統計');open.id='p2StatsButton';open.type='button';open.setAttribute('aria-haspopup','dialog');label.after(open);
 const d=el('dialog');d.id='p2StatsDialog';d.setAttribute('aria-labelledby','p2StatsTitle');
 const head=el('div',undefined,'p2StatsHead'),title=el('h2','武將平衡統計');title.id='p2StatsTitle';
 const close=el('button','關閉');close.type='button';close.onclick=()=>d.close();head.append(title,close);
 const controls=el('div',undefined,'p2StatsControls'),mode=el('select'),role=el('select'),capacity=el('select');
 mode.setAttribute('aria-label','統計分類');role.setAttribute('aria-label','身分');capacity.setAttribute('aria-label','對局人數');
 for(const n of [0,4,5,6,7,8]){const o=el('option',n?n+' 人局':'全部人數');o.value=String(n);capacity.append(o)}
 for(const [v,t] of [['pureHuman','純真人全員自主'],['human','真人自主（含與電腦同局）'],['assisted','真人曾代打／超時／離房'],['bot','開局即為電腦'],['manual','手動選將（不限後續操作）'],['automatic','自動選將（含超時）']]){const o=el('option',t);o.value=v;mode.append(o)}
 for(const t of ['全部身分','主公','忠臣','反賊','內奸']){const o=el('option',t);o.value=t;role.append(o)}
 const sort=el('select');sort.setAttribute('aria-label','統計排序');
 for(const [v,t] of [['picked','選中次數'],['pickRate','選用率（候選≥30）'],['winRate','勝率（選中≥30）'],['delta','身分校正（樣本充分）']]){const o=el('option',t);o.value=v;sort.append(o)}
 const refresh=el('button','重新整理');refresh.type='button';controls.append(mode,capacity,role,sort,refresh);
 const status=el('p','載入中…');status.setAttribute('role','status');
 const composition=el('p',''),lengths=el('p','');
 const noteText='僅統計本伺服器已結束的對局，不記錄玩家名稱，伺服器重啟時歸零。純真人全員自主僅含所有座位皆為真人且無代打、超時、自動選將或開始後離房的已結算對局。其他真人自主樣本可能與電腦同局。選用率＝選中／候選，勝率＝勝場／選中；身分校正＝勝率減去同分類、相同身分組合的基準勝率（百分點）。至少30次選中且各相關身分基準至少30次才顯示校正值；不代表正式強度排名。* 為選中不足30次；比率排序將樣本不足項目置後。';
 const note=el('p',noteText);
 const wrap=el('div',undefined,'p2StatsTable'),table=el('table');wrap.append(table);
 d.append(head,controls,status,composition,lengths,note,wrap);document.body.append(d);
 let data=null,generation=0,controller=null;
 const pct=(n,k)=>k?(100*n/k).toFixed(1)+'%':'—';
 function paint(){
  if(!data)return;
  const m=mode.value,keys=role.value==='全部身分'?Object.keys(data.baselines[m]):[role.value];
  const samples=keys.reduce((n,k)=>n+data.baselines[m][k].picked,0);
  const since=Number.isFinite(data.since)?new Date(data.since):null;
  note.textContent=noteText+(since&&!Number.isNaN(since.getTime())?' 統計起算（本機時間）：'+since.toLocaleString('zh-TW',{hour12:false})+'。':'');
  const c=data.composition;composition.textContent='對局組成：純真人全員自主 '+c.pureHuman+'｜全真人開局（曾代打或資料不足） '+c.assistedHuman+'｜含開局電腦 '+c.mixed;
  const t=data.duration;lengths.textContent=t?'所選人數的結算時長（含選將）：15分內 '+t.under15+'｜15至30分 '+t.from15to30+'｜30至60分 '+t.from30to60+'｜60分以上 '+t.over60:'';
  status.textContent='已完成 '+data.completedMatches+' 場｜'+mode.options[mode.selectedIndex].textContent+' '+samples+' 個座位樣本'+(samples===0?'｜尚無樣本':'');
  const rows=data.heroes.map(h=>{
   const all=h[m],row=keys.reduce((t,k)=>({name:t.name,offered:t.offered+all[k].offered,picked:t.picked+all[k].picked,wins:t.wins+all[k].wins}),{name:h.name,offered:0,picked:0,wins:0});
   let expected=0,valid=row.picked>=30;
   for(const k of keys){const n=all[k].picked,b=data.baselines[m][k];if(n){if(b.picked<30)valid=false;else expected+=n*b.wins/b.picked}}
   const delta=valid?100*(row.wins-expected)/row.picked:null;
   return {...row,delta,pickRate:row.offered>=30?row.picked/row.offered:null,winRate:row.picked>=30?row.wins/row.picked:null};
  }).sort((a,b)=>{
   const x=a[sort.value],y=b[sort.value];
   if(x===null&&y!==null)return 1;if(x!==null&&y===null)return -1;
   return (y??0)-(x??0)||b.picked-a.picked||b.offered-a.offered||a.name.localeCompare(b.name,'zh-Hant');
  });
  const thead=el('thead'),tr=el('tr');for(const n of ['武將','候選','選中','選用率','勝率','身分校正'])tr.append(el('th',n));thead.append(tr);
  const tbody=el('tbody');for(const h of rows){const row=el('tr');for(const val of [h.name,h.offered,h.picked,pct(h.picked,h.offered),pct(h.wins,h.picked)+(h.picked>0&&h.picked<30?'*':''),h.delta===null?'—':(h.delta>=0?'+':'')+h.delta.toFixed(1)])row.append(el('td',String(val)));tbody.append(row)}
  table.replaceChildren(thead,tbody);
 }
 async function load(){
  const request=++generation,n=Number(capacity.value);controller?.abort();const own=new AbortController();controller=own;const timer=setTimeout(()=>own.abort(),10000);data=null;status.textContent='載入中…';composition.textContent='';lengths.textContent='';note.textContent=noteText;table.replaceChildren();refresh.disabled=true;
  try{const response=await fetch('/sgs/api',{method:'POST',headers:{'Content-Type':'application/json'},signal:own.signal,body:JSON.stringify({action:'balanceStats',capacity:n})});
   const result=await response.json();if(request!==generation)return;if(!response.ok||!Array.isArray(result.heroes)||!result.baselines||!result.gameplay||!result.duration||!result.composition||!result.baselines.pureHuman||result.capacity!==n||result.version!=='V2.0.3 Final')throw Error('unavailable');
   data=result;paint();
  }catch(e){if(request===generation)status.textContent='暫時無法取得統計，請稍後重新整理。'}finally{clearTimeout(timer);if(request===generation){refresh.disabled=false;controller=null}}
 }
 open.onclick=()=>{if(!d.open)d.showModal();load()};refresh.onclick=load;capacity.onchange=load;mode.onchange=paint;role.onchange=paint;sort.onchange=paint;d.addEventListener('close',()=>{generation++;controller?.abort();controller=null;refresh.disabled=false});
})();

// P2 Beta 1: clear only the prior match's phase/status when the battle view
// disappears. Keep ordinary lobby status/errors and all active-match effects.
(()=>{
 if(typeof document==='undefined'||typeof MutationObserver!=='function'||!document.body)return;
 const status=document.getElementById('status');
 if(!status)return;
 const cleanup=()=>{
  if(document.body.classList.contains('battle'))return;
  if(status.querySelector('.sgs11Track[aria-label="回合階段"]')){
   status.replaceChildren();status.removeAttribute('data-sgs15-attention');
  }
 };
 const observer=new MutationObserver(cleanup);
 observer.observe(document.body,{attributes:true,attributeFilter:['class']});
 observer.observe(status,{childList:true,subtree:true});
 cleanup();
})();

// V2.0.4 Final — opt-in additional original battlefield presentation.
// Base animation, card art, requests, rules, state and audio are not replaced.
(()=>{
 if(typeof document==='undefined'||typeof battleEffects!=='function'||!document.body)return;
 const V='V2.0.4 Final',KEY='pw204-ultimate',TAU=Math.PI*2,own=(a,b)=>Object.hasOwn(a,b);
 const names=new Set(['萬箭齊發','南蠻入侵','桃園結義','五穀豐登']);
 const $=id=>document.getElementById(id),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)},ease=x=>1-(1-clamp(x))**3,rnd=i=>{let z=Math.sin(i*127.1+403.5)*43758.5453;return z-Math.floor(z)};
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let enabled=true;try{enabled=localStorage.getItem(KEY)!=='off'}catch(_){}
 const audit={cast:0,heal:0,claim:0,lightning:0,reveal:0,skipped:0,frames:0,duelCast:0,duelClash:0,fireCast:0,counter:0,settle:0,delayed:0,judgment:0};
 const snap=v=>{
  const groups=Array.isArray(v?.groupCastFx)?v.groupCastFx:[],combat=Array.isArray(v?.combatFx)?v.combatFx:[],orders=Array.isArray(v?.logOrder175)?v.logOrder175:[],h=v?.harvestPublic;
  return {key:JSON.stringify([v?.code??'',v?.matchId??'']),gs:Math.max(0,...groups.map(e=>Number.isSafeInteger(e?.seq)?e.seq:0)),cs:Math.max(0,...combat.map(e=>Number.isSafeInteger(e?.seq)?e.seq:0)),ls:Math.max(0,...orders.filter(Number.isSafeInteger)),qs:Math.max(0,...(Array.isArray(v?.chainFx175)?v.chainFx175:[]).map(e=>Number.isSafeInteger(e?.seq)?e.seq:0)),fs:Math.max(0,...(Array.isArray(v?.cards14Fx)?v.cards14Fx:[]).map(e=>Number.isSafeInteger(e?.seq)?e.seq:0)),h:h&&Array.isArray(h.cards)?{id:h.id,cards:new Map(h.cards.map(c=>[String(c.id),c.pickedBy??null]))}:null}
 };
 // Pure presentation collector: only authoritative public events and IDs.
 // No private hand, role, draw pile, guesses about outcome or game mutations.
 function events(v,prev,quiet=false){
  const next=snap(v),out=[];
  if(!prev||prev.key!==next.key||!v?.started||!v.matchId||v.winner||quiet||next.gs<prev.gs||next.cs<prev.cs||next.ls<prev.ls||next.qs<prev.qs||next.fs<prev.fs)return {next,out};
  const players=Array.isArray(v.players)?v.players:[],ids=new Set(players.map(p=>p.id)),events=[];
  for(const e of v.groupCastFx||[])if(Number.isSafeInteger(e.seq)&&e.seq>prev.gs&&names.has(e.name)&&ids.has(e.source)&&Array.isArray(e.targets)&&e.targets.every(id=>ids.has(id))){
   events.push({kind:'cast',name:e.name,source:e.source,targets:[...new Set(e.targets)],seq:e.seq,order:e.order175||0});
  }
  for(let i=0;i<(v.logs||[]).length;i++){const order=v.logOrder175?.[i];if(!Number.isSafeInteger(order)||order<=prev.ls)continue;const line=v.logs[i];const ps=players.filter(p=>line===p.name+' 桃園結義恢復1點體力');
   if(ps.length===1)events.push({kind:'heal',name:'桃園結義',targets:[ps[0].id],order,seq:order});
  }
  for(const e of v.combatFx||[])if(Number.isSafeInteger(e.seq)&&e.seq>prev.cs&&e.result==='lightning'&&ids.has(e.target)&&Number.isFinite(e.amount)&&e.amount>0){
   events.push({kind:'lightning',name:'閃電',targets:[e.target],seq:e.seq,order:e.order175||0});
  }
  // Alpha 2: existing authoritative streams only. A cast is never damage,
  // a response is never victory, and nullification outcome comes from the settled chain.
  const add2=(e)=>events.push({...e,alpha2:true});
  const unique=players.filter(p=>players.filter(q=>q.name===p.name).length===1);
  for(let i=0;i<(v.logs||[]).length;i++){
   const order=v.logOrder175?.[i],line=v.logs[i];if(!Number.isSafeInteger(order)||order<=prev.ls||typeof line!=='string')continue;
   const casts=[],judges=[];
   for(const a of unique){
    for(const b of unique)if(a.id!==b.id){
     if(line===a.name+' 使用 決鬥 對 '+b.name)casts.push({kind:'duelCast',name:'決鬥',source:a.id,targets:[b.id]});
     if(line===a.name+' 放置 樂不思蜀 至 '+b.name)casts.push({kind:'delayed',name:'樂不思蜀',source:a.id,targets:[b.id]});
    }
    const prefix=a.name+' 樂不思蜀 判定 ';
    if(line.startsWith(prefix)){const m=/^([♠♥♣♦])(1[0-3]|[1-9])$/.exec(line.slice(prefix.length));if(m)judges.push({kind:'judgment',name:'樂不思蜀',targets:[a.id],suit:m[1],rank:Number(m[2])})}
   }
   const exact=casts.concat(judges);if(exact.length===1)add2({...exact[0],order,seq:order});
  }
  for(const e of v.chainFx175||[]){
   if(!Number.isSafeInteger(e.seq)||e.seq<=prev.qs||!Number.isSafeInteger(e.chain)||!ids.has(e.source))continue;
   if(e.kind==='duel'&&ids.has(e.target)&&e.source!==e.target&&ids.has(e.actor))add2({kind:'duelClash',name:'決鬥',source:e.source,targets:[e.target],chain:e.chain,seq:e.seq,order:e.seq});
   if(e.kind==='counter'&&Number.isSafeInteger(e.count)&&e.count>0){
    const target=ids.has(e.target)&&e.target!==e.source?e.target:ids.has(e.affected)?e.affected:null;
    if(target!==null)add2({kind:'counter',name:'無懈可擊',source:e.source,targets:[target],chain:e.chain,count:e.count,seq:e.seq,order:e.seq});
   }
   if(e.kind==='settle'&&ids.has(e.target)&&Number.isSafeInteger(e.count)&&e.count>0&&['cancelled','restored'].includes(e.outcome)&&e.outcome===(e.count%2?'cancelled':'restored'))
    add2({kind:'settle',name:'無懈可擊',source:e.source,targets:[e.target],chain:e.chain,count:e.count,outcome:e.outcome,seq:e.seq,order:e.seq});
  }
  for(const e of v.cards14Fx||[])if(Number.isSafeInteger(e.seq)&&e.seq>prev.fs&&e.kind==='cast'&&e.name==='烈焰箭雨'&&ids.has(e.source)&&Array.isArray(e.targets)&&e.targets.length>=1&&e.targets.length<=2&&new Set(e.targets).size===e.targets.length&&e.targets.every(id=>ids.has(id)&&id!==e.source)){
   // Expansion events have no global visual-order field; preserve their own order only.
   add2({kind:'fireCast',name:e.name,source:e.source,targets:[...e.targets],seq:e.seq,order:0});
  }
  const h=v.harvestPublic;
  if(next.h&&h&&Array.isArray(h.cards)){
   const fresh=prev.h?.id!==next.h.id;
   // The server uses groupCastSeq as harvestPublic.id. A newly observed cast
   // establishes that already-picked public cards in this packet are NEW claims.
   // First snapshot, rejoin and quiet rebases still never replay history.
   const newCast=fresh&&events.some(e=>e.kind==='cast'&&e.name==='五穀豐登'&&e.seq===h.id);
   if(fresh&&(!h.complete||newCast))events.push({kind:'reveal',name:'五穀豐登',seq:h.id,order:0,targets:[]});
   const order=Array.isArray(h.order)?h.order:[];
   const claims=h.cards.filter(c=>c.pickedBy!=null&&ids.has(c.pickedBy)&&(newCast||(!fresh&&prev.h.cards.has(String(c.id))&&prev.h.cards.get(String(c.id))===null)));
   const seatOrder=id=>{const i=order.indexOf(id);return i<0?order.length:i};
   claims.sort((a,b)=>seatOrder(a.pickedBy)-seatOrder(b.pickedBy));
   for(const c of claims)events.push({kind:'claim',name:'五穀豐登',cardId:String(c.id),targets:[c.pickedBy],seq:h.id,order:Number.MAX_SAFE_INTEGER});
  }
  // Polling may deliver several confirmed heals together. Coalesce only same
  // presentation kind; every seat in this group is a verified recipient.
  const heal=events.filter(e=>e.kind==='heal');
  if(heal.length>1){const merged={...heal[0],targets:[...new Set(heal.flatMap(e=>e.targets))]};out.push(...events.filter(e=>e.kind!=='heal'),merged)}
  else out.push(...events);
  out.sort((a,b)=>a.order-b.order);
  return {next,out};
 }
 const stageAllowed=()=>enabled&&typeof effectsEnabled!=='undefined'&&!!effectsEnabled;
 const motionAllowed=()=>stageAllowed()&&!reduce.matches&&!document.hidden;
 const present=()=>motionAllowed()&&document.body.classList.contains('battle')&&document.body.dataset.sgs135Select!=='true'&&(!window.PWSgs135?.compact?.()||document.body.dataset.sgs135Tab==='battle')&&(typeof sgsRc1MayPresent!=='function'||sgsRc1MayPresent())&&(typeof sgsRc1Rebase==='undefined'||!sgsRc1Rebase);
 function point(id,box){const seat=$('seat-'+id);if(!seat)return null;const r=seat.getBoundingClientRect();if(r.width<12||r.height<12||r.right<=box.left||r.left>=box.right||r.bottom<=box.top||r.top>=box.bottom)return null;return {x:clamp((r.left+r.right)/2-box.left,8,box.width-8),y:clamp((r.top+r.bottom)/2-box.top,8,box.height-8),size:Math.max(20,Math.min(r.width,r.height)),id}}
 function boardRect(){const b=$('players');if(!b)return null;const q=b.getBoundingClientRect(),left=Math.max(0,q.left),top=Math.max(0,q.top),right=Math.min(innerWidth,q.right),bottom=Math.min(innerHeight,q.bottom);return right-left>=180&&bottom-top>=90?{left,top,right,bottom,width:right-left,height:bottom-top}:null}
 function poly(ctx,pts,fill,stroke,w=1){ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke()}}
 function line(ctx,pts,col,w,a=1,blur=0){ctx.save();ctx.globalAlpha=clamp(a);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowColor=col;ctx.shadowBlur=blur;poly(ctx,pts,null,col,w);ctx.restore()}
 function halo(ctx,x,y,r,col,a=1){if(r<=0||a<=0)return;ctx.save();ctx.globalAlpha=clamp(a);const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.restore()}
 function ring(ctx,x,y,r,ratio,col,a=1,w=2){if(r<=0||a<=0)return;ctx.save();ctx.globalAlpha=clamp(a);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.shadowColor=col;ctx.shadowBlur=6;ctx.beginPath();ctx.ellipse(x,y,r,Math.max(1,r*ratio),0,0,TAU);ctx.stroke();ctx.restore()}
 function label(ctx,s,x,y,sz,col,a=1){ctx.save();ctx.globalAlpha=clamp(a);ctx.font='700 '+sz+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=col;ctx.shadowColor='#070b15';ctx.shadowBlur=7;ctx.fillText(s,x,y);ctx.restore()}
 function bolt(x0,y0,x1,y1,seed,n=17,j=60){const ps=[[x0,y0]],dx=x1-x0,dy=y1-y0,m=Math.hypot(dx,dy)||1;for(let i=1;i<n;i++){let u=i/n,offset=(rnd(seed+i*11)-.5)*j;ps.push([x0+dx*u-dy/m*offset,y0+dy*u+dx/m*offset])}ps.push([x1,y1]);return ps}
 function sparks(ctx,x,y,age,R,colour,count,seed=0){if(age<0||age>=1)return;for(let i=0;i<count;i++){const a=rnd(i+15+seed)*TAU,v=(.25+rnd(i+40+seed)*.75)*R,dx=Math.cos(a)*v*ease(age),dy=Math.sin(a)*v*ease(age)*.60+age*age*R*.15;line(ctx,[[x+dx*.86,y+dy*.86],[x+dx,y+dy]],colour,.8+rnd(i+2)*2,(1-age)*.8,5)}}
 function horse(ctx,x,y,s,dir,phase,a){ctx.save();ctx.translate(x,y);ctx.scale(dir*s,s);ctx.globalAlpha=clamp(a);ctx.strokeStyle='#20140f';ctx.fillStyle='#1a1311';ctx.beginPath();ctx.ellipse(0,-12,26,10,0,0,TAU);ctx.fill();poly(ctx,[[12,-18],[23,-43],[30,-43],[37,-30],[23,-25],[18,-10]],'#20140f','#d99c62',.9);ctx.lineWidth=4;for(let j=0;j<4;j++){const v=Math.sin(phase+j*1.8)*15,xx=j<2?-16:14;line(ctx,[[xx,-9],[xx+v,5],[xx-v*.35,22]],'#241612',4,a)}ctx.fillStyle='#241512';ctx.fillRect(-8,-44,15,23);ctx.beginPath();ctx.arc(-1,-49,6,0,TAU);ctx.fill();poly(ctx,[[-8,-42],[-33,-27],[-6,-19]],'#8d3424');line(ctx,[[1,-35],[42,-69]],'#ccaa72',2,a);ctx.restore()}
 function petal(ctx,x,y,r,rot,alpha){ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.globalAlpha=clamp(alpha);ctx.beginPath();ctx.moveTo(0,r);ctx.bezierCurveTo(-r,-r*.15,-r*.9,-r,0,-r*.67);ctx.bezierCurveTo(r*.9,-r,r,-r*.15,0,r);ctx.fillStyle=rot%2>.7?'#f9bcc9':'#da82a3';ctx.fill();ctx.restore()}
 // Alpha 2 original cosmetic effects. Only public source/target coordinates and confirmed events.
 const alpha2Names=new Set(['決鬥','烈焰箭雨','無懈可擊','樂不思蜀']);
 function arcGlow(g,x,y,r,a,b,col,th,op=1){
  if(r<=0||op<=0)return;g.save();g.globalAlpha=clamp(op);g.strokeStyle=col;g.lineWidth=th;g.shadowColor=col;g.shadowBlur=10;g.lineCap='round';g.beginPath();g.arc(x,y,r,a,b);g.stroke();g.restore()
 }
 function blade(g,x,y,ang,len,col,op){
  g.save();g.translate(x,y);g.rotate(ang);g.globalAlpha=op;g.shadowColor=col;g.shadowBlur=14;
  poly(g,[[len*.53,0],[len*.33,-len*.057],[-len*.22,-len*.036],[-len*.22,len*.036],[len*.33,len*.057]],'#f5f3d8',col,1.5);
  line(g,[[-len*.22,0],[len*.42,0]],col,Math.max(1,len*.02),.9,4);
  g.shadowBlur=0;poly(g,[[-len*.22,-len*.11],[-len*.29,-len*.08],[-len*.29,len*.08],[-len*.22,len*.11]],'#b78c4a','#fff1cb',1);
  line(g,[[-len*.28,0],[-len*.45,0]],'#7e553b',len*.065,1);g.restore()
 }
 function segmented(g,x,y,r,u,col,opacity,count=10){
  for(let i=0;i<count;i++){
   const a=i*TAU/count+u*1.25;arcGlow(g,x,y,r,a,a+TAU/count*.63,col,1.8,opacity);
   const q=a+.16;line(g,[[x+Math.cos(q)*r*.84,y+Math.sin(q)*r*.84],[x+Math.cos(q)*r*.95,y+Math.sin(q)*r*.95]],col,1,opacity,5)
  }
 }
 function tag2(g,text,x,y,w,h,colour,opacity=1){
  if(opacity<=0)return;const s=clamp(Math.min(w,h)*.036,12,23);g.save();g.font='700 '+s+'px system-ui,sans-serif';const tw=Math.min(w*.9,g.measureText(text).width+24);g.globalAlpha=clamp(opacity);x=clamp(x,tw/2+4,w-tw/2-4);y=clamp(y,s+4,h-s-4);
  g.fillStyle='rgba(13,19,27,.88)';g.fillRect(x-tw/2,y-s*.75,tw,s*1.5);g.strokeStyle=colour;g.lineWidth=1;g.strokeRect(x-tw/2,y-s*.75,tw,s*1.5);g.restore();label(g,text,x,y,s,colour,opacity)
 }
// Approved original cinematic duel staging. Actual events remain separate.
function cinematicSword(g,x,y,angle,L,col,alpha){
  if(alpha<=0)return;g.save();g.translate(x,y);g.rotate(angle);g.globalAlpha=alpha;
  const p=[[-.39,-.045],[-.26,-.054],[-.21,-.105],[.23,-.084],[.52,0],[.23,.084],[-.21,.105],[-.26,.054],[-.39,.045]].map(([a,b])=>[a*L,b*L]);
  g.shadowColor=col;g.shadowBlur=Math.min(26,L*.11);poly(g,p,'#f4f0dc',col,Math.max(1,L*.012));g.shadowBlur=0;
  poly(g,[[-.21*L,0],[.52*L,0],[.23*L,.084*L],[-.21*L,.105*L]],'#768a96');
  poly(g,[[-.21*L,0],[.52*L,0],[.23*L,-.084*L],[-.21*L,-.105*L]],'#fffcf1');
  line(g,[[-.20*L,0],[.49*L,0]],'#fff8e3',Math.max(1,L*.012),.95,9);
  poly(g,[[-.24*L,-.19*L],[-.31*L,-.135*L],[-.33*L,-.04*L],[-.33*L,.04*L],[-.31*L,.135*L],[-.24*L,.19*L],[-.255*L,0]],'#a57a3f','#f5d59a',1.5);
  const grip=g.createLinearGradient(-.5*L,-.065*L,-.5*L,.065*L);grip.addColorStop(0,'#291e1b');grip.addColorStop(.48,'#75604b');grip.addColorStop(1,'#211915');g.fillStyle=grip;g.fillRect(-.52*L,-.056*L,.195*L,.112*L);
  for(let i=0;i<6;i++){line(g,[[(-.51+i*.032)*L,-.052*L],[(-.492+i*.032)*L,.052*L]],'#c8a670',Math.max(1,L*.012),.85);}
  poly(g,[[-.57*L,0],[-.53*L,-.085*L],[-.49*L,0],[-.53*L,.085*L]],'#b98a4c','#ffe6af',1.4);
  g.restore();
}
function duelEnergyArc(g,x,y,R,rot,col,alpha,stretch){
  if(alpha<=0)return;g.save();g.translate(x,y);g.rotate(rot);g.scale(1,stretch);
  g.shadowColor=col;g.shadowBlur=19;g.globalAlpha=clamp(alpha*.72);
  const n=38,pts=[];for(let i=0;i<=n;i++){const t=i/n,a=-1.35+t*2.45,r=R*(.78+.22*t);pts.push([Math.cos(a)*r,Math.sin(a)*r]);}
  for(let i=n;i>=0;i--){const t=i/n,a=-1.35+t*2.45,r=R*(.78+.22*t-.14*Math.sin(t*Math.PI));pts.push([Math.cos(a)*r,Math.sin(a)*r]);}
  poly(g,pts,col);g.shadowBlur=7;g.globalAlpha=clamp(alpha);arcGlow(g,0,0,R*.93,-.15,1.13,'#fff4d4',2.2,alpha);g.restore();
}
function drawDuelCinematic(g,w,h,e,u,targets,source=null,mini=false){
  if(!source||!targets?.length||source.id===targets[0].id)return;
  const q=targets[0],R=Math.min(w,h),small=mini||w<650,clash=e.kind==='duelClash';
  u=clamp(u);const fade=smooth(u/.12)*(1-smooth((u-.78)/.22)),cx=w*.5,cy=h*.50;
  g.save();
  // A dialogue-free dramatic focus; energetic lighting overlays rather than covering controls.
  g.fillStyle='rgba(2,7,15,'+(.67*fade)+')';g.fillRect(0,0,w,h);
  const wash=g.createLinearGradient(0,0,w,h);wash.addColorStop(0,'rgba(118,48,12,.56)');wash.addColorStop(.48,'rgba(0,0,0,0)');wash.addColorStop(1,'rgba(10,75,126,.57)');
  g.globalAlpha=fade;g.fillStyle=wash;g.fillRect(0,0,w,h);g.globalAlpha=1;
  // Gold and cold blue trails connect the publicly known two seats to the centre.
  for(const [seat,color,dir] of [[source,'#ffc46a',-1],[q,'#91dcff',1]]){
    halo(g,seat.x,seat.y,R*.26,color,fade*.5);
    ring(g,seat.x,seat.y,R*(.09+.12*ease(u)),.46,color,fade*.92,3);
    const p=ease(u/.38),xx=seat.x+(cx-seat.x)*p,yy=seat.y+(cy-seat.y)*p;
    line(g,[[seat.x,seat.y],[(seat.x+xx)*.5,(seat.y+yy)*.5-dir*R*.055],[xx,yy]],color,Math.max(2,R*.014),fade*.62,15);
  }
  // Widescreen dark bands are limited to the top and bottom, no UI translation.
  const band=R*.065*fade;g.fillStyle='rgba(0,0,0,.58)';g.fillRect(0,0,w,band);g.fillRect(0,h-band,w,band);
  const hit=clash?.45:.51,age=(u-hit)/(.95-hit),shock=age>=0?Math.exp(-age*4):0;
  const hold=clamp(u/hit),thrust=hold**2.4,drift=age>=0?ease(age)*R*.11:0;
  const offset=Math.min(w*.3,R*.53),scale=Math.min(R*.60,w*.43),shake=clash&&age>=0?Math.sin(age*35)*shock*R*.011:0;
  const ax=cx-offset*(1-thrust)*.87-drift,ay=cy+R*.095*(1-thrust),bx=cx+offset*(1-thrust)*.87+drift,by=cy-R*.095*(1-thrust);
  const colA='#ffba56',colB='#6cd0ff',alpha=fade*(age>.38?1-smooth((age-.38)/.51):1);
  const swing=1.12*(1-thrust),a1=-.72-swing,a2=Math.PI+.68+swing;
  // Multi-layer broad sword arcs and speed ribbons provide a clear wind-up.
  for(let i=0;i<3;i++){
   duelEnergyArc(g,ax,ay,R*(.32+i*.074),a1+i*.19,colA,alpha*(.40-i*.09),.66);
   duelEnergyArc(g,bx,by,R*(.32+i*.074),a2+i*.19,colB,alpha*(.40-i*.09),.66);
  }
  for(let i=0;i<(small?18:44);i++){
   const d=i%2?-1:1,spread=rnd(i+310),x=cx+d*(w*.11+w*.48*rnd(i+90))*(1-.45*thrust),y=cy+(spread-.5)*h*.85;
   const xx=cx+(x-cx)*.69,yy=cy+(y-cy)*.70;
   line(g,[[x,y],[xx,yy]],d<0?colA:colB,1+rnd(i+18)*2.6,fade*thrust*(.16+rnd(i+44)*.46),6);
  }
  if(u<.86){cinematicSword(g,ax+shake,ay,a1,scale,colA,alpha);cinematicSword(g,bx-shake,by,a2,scale,colB,alpha);}
  if(age>=0){
    // One bounded impact pulse, no full-white flash or false damage indication.
    halo(g,cx+shake,cy,R*.55,'#ffac55',shock*.62*fade);
    halo(g,cx,cy,R*.31,'#b4dbff',shock*.7*fade);
    halo(g,cx,cy,R*.12,'#fff6dc',shock*.9*fade);
    for(let k=0;k<3;k++){
      const t=age-k*.075;if(t<0||t>=1)continue;const power=(1-t)**1.7*fade;
      ring(g,cx,cy,R*(.06+.82*ease(t)),.62,k%2?colB:'#ffd696',power*.9,Math.max(1,R*.009*(1-t)));
    }
    for(let i=0;i<(small?29:72);i++){
      const a=rnd(i+1460)*TAU,spd=.20+.72*rnd(i+640),dist=R*spd*ease(age),x=cx+Math.cos(a)*dist,y=cy+Math.sin(a)*dist*.72+R*.16*age**2;
      const color=i%3===0?'#b8e9ff':i%3===1?'#ff9c43':'#fff1bc';
      const op=(1-clamp(age))**1.45*fade,tail=R*(.018+rnd(i+295)*.084)*(1-age*.8);
      line(g,[[x-Math.cos(a)*tail,y-Math.sin(a)*tail],[x,y]],color,1+rnd(i+370)*2.4,op,8);
      if(i%7===0){g.save();g.globalAlpha=op*.85;g.translate(x,y);g.rotate(a+age*2);poly(g,[[0,-R*.013],[R*.026,0],[0,R*.010]],color);g.restore()}
    }
    if(clash){const streak=R*(.21+.38*ease(age));line(g,[[cx-streak*.8,cy+streak*.58],[cx,cy],[cx+streak*.8,cy-streak*.58]],'#fff1ce',Math.max(1,R*.014*shock),shock*.94*fade,15);}
  }
  const title=clash?'兵刃交鋒':'決 鬥';
  label(g,title,cx,Math.max(R*.13,h*.17),Math.min(w*.095,R*.11),clash?'#ffe1a0':'#ffefd0',fade);
  const sub=clash?'正面交鋒 · 衝擊爆發':'戰意對峙 · 雙方蓄勢';
  tag2(g,sub,cx,h*.84,w,h,'#edce8c',fade*.94);
  g.restore();
}

 function drawAlpha2(g,w,h,e,u,targets,source=null,mini=false){
  if(!targets.length)return;const R=Math.min(w,h),f=Math.sin(Math.PI*clamp(u)),small=mini||w<650||h<330,q=targets[0];
  if(e.kind==='duelCast'||e.kind==='duelClash'){
   drawDuelCinematic(g,w,h,e,u,targets,source,mini);return
  }
  if(e.kind==='fireCast'){
   // Cast only: trajectories stop on the public target zones, no invented injury.
   g.fillStyle='rgba(85,31,12,'+(.16*f)+')';g.fillRect(0,0,w,h);
   const from=source||{x:w*.5,y:h*.1};halo(g,from.x,from.y,R*.45,'#bd4a19',f*.50);
   for(let i=0;i<(small?13:28);i++){
    const t=targets[i%targets.length],start=.10+rnd(i+210)*.25,age=(u-start)/.60;if(age<=0||age>=1)continue;
    const ox=from.x+(rnd(i+10)-.5)*R*.36,oy=from.y-R*.22+(rnd(i+40)-.5)*R*.16;
    const tx=t.x+(rnd(i+78)-.5)*Math.min(R*.22,t.size),ty=t.y-R*.05+(rnd(i+99)-.5)*Math.min(R*.13,t.size*.65);
    const z=ease(age),x=ox+(tx-ox)*z,y=oy+(ty-oy)*z-Math.sin(z*Math.PI)*R*.30;
    const dx=tx-ox,dy=ty-oy-Math.cos(z*Math.PI)*Math.PI*R*.3,mag=Math.hypot(dx,dy)||1,ux=dx/mag,uy=dy/mag,a=Math.sin(Math.PI*age),tail=R*(.09+.09*rnd(i+55));
    line(g,[[x-ux*tail,y-uy*tail],[x-ux*tail*.45,y-uy*tail*.45],[x,y]],'#ff5422',small?5:9,a*.52,17);
    line(g,[[x-ux*tail*.71,y-uy*tail*.71],[x,y]],'#ffd66d',small?2.2:3.5,a,10);
    poly(g,[[x+ux*7,y+uy*7],[x-ux*9-uy*5,y-uy*9+ux*5],[x-ux*5,y-uy*5],[x-ux*9+uy*5,y-uy*9-ux*5]],'#fff0a9');
    halo(g,x,y,R*.045,'#ffbb52',a*.65)
   }
   for(const t of targets){const a=clamp((u-.22)/.78),z=Math.sin(Math.PI*a);ring(g,t.x,t.y,R*(.08+.16*a),.48,'#ffb05c',z*.88,3);halo(g,t.x,t.y,R*.15,'#ff7d26',z*.26)}
   for(let i=0;i<(small?20:54);i++){const x=w*rnd(i+700),y=h*(.20+rnd(i+730)*.77)-u*R*.20;halo(g,x,y,1+rnd(i+111)*4,'#ffd28d',f*.72)}
   tag2(g,'烈焰箭雨 · 施放',w*.5,h*.22,w,h,'#ffd29b',f);return
  }
  if(e.kind==='counter'||e.kind==='settle'){
   const a=source||q,mid=e.kind==='counter'&&source?{x:(a.x+q.x)/2,y:(a.y+q.y)/2}:{x:q.x,y:q.y};
   const col=e.kind==='settle'&&e.outcome==='restored'?'#a4f7ed':e.kind==='settle'?'#ffd5b2':'#bba4ff';
   const r=R*(.11+.17*ease(u)),pulse=Math.sin(Math.PI*u);
   if(e.kind==='counter'&&source){const z=ease(u/.48),x=a.x+(mid.x-a.x)*z,y=a.y+(mid.y-a.y)*z;halo(g,x,y,R*.23,'#ab81ff',pulse*.55);line(g,[[a.x,a.y],[x,y]],'#bfa2ff',3,pulse*.85,11)}
   halo(g,mid.x,mid.y,R*.39,col,pulse*.45);segmented(g,mid.x,mid.y,r,u*1.9,col,pulse,10);segmented(g,mid.x,mid.y,r*.77,-u*1.7,'#e1dafd',pulse*.8,8);
   g.save();g.translate(mid.x,mid.y);g.rotate(u*.75);g.globalAlpha=pulse*.72;poly(g,[[0,-r*.65],[r*.65,0],[0,r*.65],[-r*.65,0]],'rgba(112,85,177,.18)',col,2);
   line(g,[[-r*.35,0],[r*.35,0]],'#fff0db',2.5,pulse,8);line(g,[[0,-r*.35],[0,r*.35]],'#fff0db',2.5,pulse,8);g.restore();
   if(u>.42){const age=(u-.42)/.58;ring(g,mid.x,mid.y,r*(1+age*.7),.70,col,(1-age)*.85,2.8);sparks(g,mid.x,mid.y,age,R*.44,col,small?14:30,91)}
   const text=e.kind==='counter'?'無懈可擊 · 第 '+e.count+' 次反制':e.outcome==='cancelled'?'反制結算 · 錦囊抵消':'反制結算 · 錦囊恢復';
   tag2(g,text,mid.x,mid.y-R*.24,w,h,col,pulse);return
  }
  if(e.kind==='delayed'||e.kind==='judgment'){
   const judge=e.kind==='judgment',heart=judge&&e.suit==='♥',col=judge?(heart?'#b8ffe3':'#d0b0ff'):'#ffe7a3',r=R*(.11+.1*ease(u));
   halo(g,q.x,q.y,R*.39,col,f*.38);segmented(g,q.x,q.y,r,u*1.1,col,f,12);
   for(let j=0;j<3;j++)ring(g,q.x,q.y+R*.045,R*(.10+u*.14+j*.04),.43,col,f*(.75-j*.16),2);
   if(judge&&heart){const a=clamp((u-.34)/.66);sparks(g,q.x,q.y,a,R*.43,'#b9ffe1',small?16:33,37);ring(g,q.x,q.y,R*(.10+.34*a),.62,'#c5f6dc',(1-a)*f,2.5)}
   else {for(let i=0;i<8;i++){let x=q.x+Math.cos(i*TAU/8+u*.4)*r*.83,y=q.y+Math.sin(i*TAU/8+u*.4)*r*.42;line(g,[[x,y],[x,y-R*(.09+.08*f)]],col,1.8,f*.82,8);halo(g,x,y-R*.12,R*.022,col,f*.78)}}
   g.save();g.translate(q.x,q.y-R*.065);g.globalAlpha=f;g.shadowColor=col;g.shadowBlur=14;const size=Math.min(58,R*.13);poly(g,[[0,-size],[size*.7,0],[0,size],[-size*.7,0]],'rgba(18,22,34,.92)',col,2.8);g.restore();
   label(g,judge?e.suit+e.rank:'封',q.x,q.y-R*.065,Math.min(28,R*.066),col,f);
   const text=judge?(heart?'樂不思蜀 · 紅桃判定':'樂不思蜀 · 非紅桃判定'):'樂不思蜀 · 放置判定區';
   tag2(g,text,q.x,q.y+R*.22,w,h,col,f);return
  }
 }
 // The demo uses the very same renderer, with synthetic public seats and labeled sample outcomes.
 const alpha2Demos={
  '決鬥':(x,s)=>({e:{kind:x<.52?'duelCast':'duelClash',name:'決鬥'},source:x<.52?s[0]:s[3],targets:[x<.52?s[3]:s[0]],u:x<.52?x/.52:(x-.52)/.48}),
  '烈焰箭雨':(x,s)=>({e:{kind:'fireCast',name:'烈焰箭雨'},source:s[1],targets:[s[3],s[5]],u:x}),
  '無懈可擊 · 抵消':(x,s)=>({e:x<.55?{kind:'counter',name:'無懈可擊',count:1}:{kind:'settle',name:'無懈可擊',count:1,outcome:'cancelled'},source:s[4],targets:[s[2]],u:x<.55?x/.55:(x-.55)/.45}),
  '無懈可擊 · 恢復':(x,s)=>({e:x<.55?{kind:'counter',name:'無懈可擊',count:2}:{kind:'settle',name:'無懈可擊',count:2,outcome:'restored'},source:s[5],targets:[s[2]],u:x<.55?x/.55:(x-.55)/.45}),
  '樂不思蜀 · 非紅桃':(x,s)=>({e:x<.48?{kind:'delayed',name:'樂不思蜀'}:{kind:'judgment',name:'樂不思蜀',suit:'♣',rank:7},source:s[0],targets:[s[3]],u:x<.48?x/.48:(x-.48)/.52}),
  '樂不思蜀 · 紅桃':(x,s)=>({e:x<.48?{kind:'delayed',name:'樂不思蜀'}:{kind:'judgment',name:'樂不思蜀',suit:'♥',rank:7},source:s[0],targets:[s[3]],u:x<.48?x/.48:(x-.48)/.52})
 };

 function draw(ctx,w,h,e,u,targets,mini=false,source=null){
  const small=mini||w<720||h<330,R=Math.min(w,h),cx=w*.5,cy=h*.5,n=small?34:82,f=Math.sin(Math.PI*clamp(u));
  if(e.kind==='lightning'){
   const s=targets[0];if(!s)return;const lead=.34,age=(u-lead)/.66,a=clamp(1-age),skyX=clamp(s.x*.65+cx*.35,w*.16,w*.84),skyY=Math.max(6,h*.09),charge=smooth(u/lead)*(1-smooth((u-.75)/.25));
   ctx.fillStyle='rgba(9,18,46,'+(.08+.30*charge)+')';ctx.fillRect(0,0,w,h);
   halo(ctx,skyX,skyY,R*.67,'#5267b9',.35*charge);
   for(let i=0;i<(small?9:20);i++){const ang=i*TAU/20+u*.9,r=R*(.14+rnd(i)*.65),x=skyX+Math.cos(ang)*r,y=skyY+Math.sin(ang)*r*.23;ctx.save();ctx.translate(x,y);ctx.scale(2.1,.45);halo(ctx,0,0,R*.22,'#0a1129',.65*charge);ctx.restore()}
   ring(ctx,skyX,skyY,R*.32,.26,'#8aa5ff',charge*.65,2);
   if(u<lead){const z=u/lead;ring(ctx,s.x,s.y,Math.max(15,s.size*.66+R*.17*z),.40,'#9cb8ff',Math.sin(z*Math.PI)*.8,2);
    for(let i=0;i<(small?3:6);i++){const x=w*(.12+rnd(130+i)*.76),y=h*(.08+rnd(75+i)*.16);line(ctx,bolt(skyX,skyY,x,y,500+i,8,R*.15),'#91aaff',small?1.2:2.5,Math.sin(z*Math.PI)*.45,9)}
   }else{
    // One local impact wash and static, branching corona: no repeated full-screen strobe.
    const a2=Math.pow(clamp(1-age*2.05),1.25),onset=Math.max(0,1-age*12);if(onset>0){ctx.fillStyle='rgba(174,197,255,'+onset*.12+')';ctx.fillRect(0,0,w,h)}
    const topX=skyX,main=bolt(topX,0,s.x,s.y,202704,18,R*(small?.15:.20)),core=Math.max(3,R*.014);
    if(a2>0){
     line(ctx,main,'#6269f2',core*5.4,.34*a2,small?18:34);line(ctx,main,'#95afff',core*2.8,.67*a2,small?12:23);line(ctx,main,'#dbebff',core*1.2,a2,9);line(ctx,main,'#fffcf2',core*.45,a2,3);
     for(let i=0;i<(small?5:10);i++){let q=main[2+(i*3)%13],dir=i%2?-1:1,x=clamp(q[0]+dir*w*(.14+rnd(i+98)*.25),6,w-6),y=clamp(q[1]+h*(rnd(i+5)-.19)*.29,3,h-4),ps=bolt(...q,x,y,301+i*37,9,R*.12);line(ctx,ps,'#667cff',core*.9,.5*a2,15);line(ctx,ps,'#c7d8ff',core*.23,.82*a2,6)}
     halo(ctx,s.x,s.y,R*.42,'#8ba9ff',a2*.60);halo(ctx,s.x,s.y,R*.15,'#ffffed',a2*.76)
    }
    const shock=clamp(age*1.7);for(let j=0;j<(small?2:4);j++){const p=shock-j*.10;if(p<0||p>=1)continue;ring(ctx,s.x,s.y+Math.min(12,s.size*.12),R*(.05+p*.7),.38,'#bfceff',(1-p)*.85,small?2:3.2)}
    for(let i=0;i<(small?4:9);i++){let theta=i*TAU/9;const endX=s.x+Math.cos(theta)*R*(.16+rnd(i+8)*.55),endY=s.y+Math.sin(theta)*R*.28,ps=bolt(s.x,s.y,endX,endY,901+i,7,R*.08);line(ctx,ps,'#87a9ff',small?1.3:2.1,(1-age)*.65,8)}
    sparks(ctx,s.x,s.y,age,R*.70,'#bed5ff',small?26:68,65);
    // Actual hit only. No invented damage number, no fake game shake/click offset.
    ring(ctx,s.x,s.y,Math.max(14,s.size*.65),.61,'#f0f3ff',a*.8,2);
   }
   return
  }
  if(e.name==='萬箭齊發'){
   ctx.fillStyle='rgba(31,62,85,'+.24*f+')';ctx.fillRect(0,0,w,h);halo(ctx,cx,h*.12,R*.78,'#5a859d',f*.24);
   for(let i=0;i<n;i++){let q=targets[i%Math.max(1,targets.length)],v=(u-.08-rnd(i+21)*.39)/.50;if(v<=0||v>=1)continue;const ex=(q?q.x:w*rnd(i+7))+(rnd(i+13)-.5)*R*.17,ey=(q?q.y:h*(.40+rnd(i+19)*.58)),sx=ex-w*(.19+rnd(i+38)*.25),sy=-R*.12,x=sx+(ex-sx)*v,y=sy+(ey-sy)*v,len=R*(.075+rnd(i+7)*.13),an=Math.atan2(ey-sy,ex-sx),dx=Math.cos(an),dy=Math.sin(an);line(ctx,[[x-dx*len,y-dy*len],[x,y]],'#c4e9f2',small?1.4:2.3,.9*Math.sin(v*Math.PI),7);poly(ctx,[[x+dx*6,y+dy*6],[x-dx*6-dy*3,y-dy*6+dx*3],[x-dx*6+dy*3,y-dy*6-dx*3]],'#efd9a5')}
   return
  }
  if(e.name==='南蠻入侵'){
   ctx.fillStyle='rgba(125,53,23,'+.22*f+')';ctx.fillRect(0,0,w,h);
   for(let i=0;i<(small?5:10);i++){let z=(u-.08-rnd(i+100)*.28)/.61;if(z<=0||z>=1)continue;let dir=i%2?-1:1,x=dir===1?w*(z*1.25-.12):w*(1.12-z*1.25),y=h*(.32+rnd(i+110)*.51),s=R/330*(.6+rnd(i+7)*.48),fade=Math.sin(z*Math.PI);ctx.save();ctx.translate(x,y+R*.07);ctx.scale(2.6,.40);halo(ctx,0,0,R*.16,'#eb8d4a',fade*.32);ctx.restore();horse(ctx,x,y,s,dir,u*35+i,fade*.79)}
   return
  }
  if(e.name==='桃園結義'){
   const healing=e.kind==='heal';halo(ctx,cx,cy,R*.64,'#eea5b8',f*.26);
   for(let i=0;i<(small?25:58);i++){let a=rnd(i+15)*TAU,r=R*(.12+rnd(i+27)*.75)*ease(u),x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r*.64+u*u*R*.05;petal(ctx,x,y,Math.max(2,R*(.009+rnd(i+34)*.013)),u*5+i,f*.84)}
   ring(ctx,cx,cy,R*(.12+u*.58),.38,'#ecc0b3',f*.73,2);
   if(healing)for(const q of targets){const g=ctx.createLinearGradient(q.x-12,q.y,q.x+12,q.y);g.addColorStop(0,'transparent');g.addColorStop(.5,'#ffe4ac');g.addColorStop(1,'transparent');ctx.save();ctx.globalAlpha=f*.42;ctx.fillStyle=g;ctx.fillRect(q.x-12,q.y-R*.36,24,R*.39);ctx.restore();halo(ctx,q.x,q.y,q.size*.95,'#ffde9c',.48*f);ring(ctx,q.x,q.y,q.size*(.35+u*.43),.39,'#fff0c7',f,2);sparks(ctx,q.x,q.y,u,q.size*.7,'#ffe4ac',small?10:22)}
   return
  }
  if(e.name==='五穀豐登'){
   // Only light, no synthetic cards or card identities. Real DOM faces fly separately.
   halo(ctx,cx,cy,R*.66,'#f3c664',f*.35);
   for(let j=0;j<3;j++)ring(ctx,cx,cy,R*(.12+u*.53+j*.05),.38,'#ffe6a5',f*(.8-j*.16),2);
   for(let i=0;i<(small?32:62);i++){let ang=i*2.4+u*3,r=R*(.10+rnd(i+9)*.55),x=cx+Math.cos(ang)*r,y=cy+Math.sin(ang)*r*.48-u*R*.1;halo(ctx,x,y,2+rnd(i+98)*6,'#ffe7a0',f*.80)}
  }
 }
 let current=null,raf=0,st=null,queue=[],previous=null,lastGroup=null,flights=new Set(),revealTimer=0,thunderSound=null;
 function soundStop(){if(thunderSound){try{if(typeof sgs172Cancel==='function')sgs172Cancel(thunderSound)}catch(_){}thunderSound=null}}
 function thunder(){if(typeof sgs172CanSound!=='function'||!sgs172CanSound()||typeof sgs172Begin!=='function'||typeof audio==='undefined'||!audio||!soundEnabled)return;try{
   soundStop();let g=sgs172Begin('Alpha1 ultimate thunder',2,1.12);if(!g)return;thunderSound=g;
   let now=audio.currentTime+.01,sec=.82,sr=audio.sampleRate,b=audio.createBuffer(1,Math.floor(sec*sr),sr),d=b.getChannelData(0),s=0;
   for(let i=0;i<d.length;i++){s=.91*s+.09*(Math.random()*2-1);d[i]=(s*.8+(Math.random()*2-1)*.13)*Math.exp(-i/(sr*.30))}
   let src=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain(),osc=audio.createOscillator(),low=audio.createGain();src.buffer=b;filter.type='lowpass';filter.frequency.value=1300;gain.gain.value=.14;src.connect(filter);filter.connect(gain);gain.connect(g.mix);osc.frequency.setValueAtTime(98,now);osc.frequency.exponentialRampToValueAtTime(29,now+.63);low.gain.setValueAtTime(.0001,now);low.gain.linearRampToValueAtTime(.11,now+.04);low.gain.exponentialRampToValueAtTime(.0001,now+.70);osc.connect(low);low.connect(g.mix);
   if(sgs172Track(g,src,[filter,gain]))src.start(now);if(sgs172Track(g,osc,[low])){osc.start(now);osc.stop(now+.72)}sgs172Seal(g);
  }catch(_){soundStop()}}
 function clearCurrent(){if(raf)cancelAnimationFrame(raf);raf=0;if(st)st.remove();st=null;current=null;soundStop()}
 function stop(){clearCurrent();queue=[];for(const f of [...flights]){f.anim?.cancel?.();f.node.remove()}flights.clear();if(revealTimer)clearTimeout(revealTimer);revealTimer=0;const root=$('pwHarvestPublic');root?.classList.remove('pw204Reveal');for(const f of root?.querySelectorAll('.pw204RevealFace')||[])f.classList.remove('pw204RevealFace')}
 function canvasFor(rect){const c=document.createElement('canvas');c.className='pw204UltimateCanvas';c.setAttribute('aria-hidden','true');c.dataset.effect=current.e.name;c.dataset.kind=current.e.kind;document.body.append(c);return c}
 function frame(now){try{
  if(!current||!present()){stop();return}const rect=boardRect();if(!rect){complete();return}
  const job=current,u=clamp((now-job.start)/job.duration);
  if(u>=1){complete();return}
  if(now-job.last<34){raf=requestAnimationFrame(frame);return}job.last=now;
  const pts=job.e.targets.map(id=>point(id,rect)).filter(Boolean);if(job.e.kind==='lightning'&&!pts.length){complete();return}
  if(!st)st=canvasFor(rect);
  let dpr=Math.min(devicePixelRatio||1,1.25,Math.sqrt(950000/(rect.width*rect.height))),cw=Math.max(1,Math.round(rect.width*dpr)),ch=Math.max(1,Math.round(rect.height*dpr));if(st.width!==cw||st.height!==ch){st.width=cw;st.height=ch}
  Object.assign(st.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});let ctx=st.getContext('2d');if(!ctx){complete();return}
  ctx.setTransform(cw/rect.width,0,0,ch/rect.height,0,0);ctx.clearRect(0,0,rect.width,rect.height);
  // Shake only the cosmetic canvas. Real seat/hand/click coordinates stay fixed.
  if(job.e.kind==='lightning'&&u>=.34&&!job.hit){job.hit=true;thunder()}
  ctx.save();if(job.e.kind==='lightning'&&u>=.34&&u<.50){const q=(u-.34)/.16,k=(1-q)**2;ctx.translate(Math.sin(q*27)*3*k,Math.cos(q*20)*2*k)}
  const src=job.e.source?point(job.e.source,rect):null;
  if(job.e.alpha2)drawAlpha2(ctx,rect.width,rect.height,job.e,u,pts,src,rect.width<720);
  else draw(ctx,rect.width,rect.height,job.e,u,pts,rect.width<720,src);
  ctx.restore();audit.frames++;
  raf=requestAnimationFrame(frame)
 }catch(_){stop()}}
 function complete(){clearCurrent();if(queue.length&&present()){let e=queue.shift();if(performance.now()-e.at<(e.alpha2?3600:1800))start(e);else complete()}}
 function start(e){if(!present())return;current={e,start:performance.now(),last:-Infinity,duration:e.alpha2?({duelCast:2000,duelClash:1700,fireCast:1850,counter:960,settle:1160,delayed:1250,judgment:1250}[e.kind]||1250):e.kind==='lightning'?2350:e.kind==='heal'?1450:e.name==='五穀豐登'?1550:1750,hit:false};raf=requestAnimationFrame(frame)}
 function add(e){
  e={...e,at:performance.now()};if(e.kind==='lightning'){clearCurrent();queue=[];start(e);return}
  if(current){
   if(e.alpha2){
    // Only compress repeated queued chain responses, never invent a response or
    // discard a confirmed settlement to make a newer animation look stronger.
    const replace=queue.findIndex(q=>q.alpha2&&q.kind===e.kind&&q.chain!==undefined&&q.chain===e.chain&&['duelClash','counter'].includes(e.kind));
    if(replace>=0){queue[replace]=e;audit.skipped++;return}
    if(queue.length<4){queue.push(e);return}
    if(['settle','judgment'].includes(e.kind)){const i=queue.findIndex(q=>q.alpha2&&['counter','duelClash','duelCast','delayed'].includes(q.kind));if(i>=0){queue.splice(i,1);queue.push(e);audit.skipped++;return}}
    audit.skipped++;return
   }
   if(queue.length<2)queue.push(e);else audit.skipped++;return
  }start(e)
 }
 // Upgrade the existing server-authoritative picker, not a second choice system.
 // Its actual buttons, art, deadlines, ownership and response handlers are untouched.
 function updateHarvestStage(v){
  const root=$('pwHarvestPublic');if(!root)return;
  const on=stageAllowed()&&!root.hidden&&!!(v?.started&&!v.winner&&v.harvestPublic);
  if(on)root.classList.add('pw204HarvestStage');else root.classList.remove('pw204HarvestStage');
  if(!on)return;
  const cards=new Map(v.harvestPublic.cards.map(c=>[String(c.id),c]));
  for(const b of root.querySelectorAll('.phCard')){const c=cards.get(b.dataset.cardId);if(c)b.dataset.pw204CardName=c.name||''}
 }
 function reveal(){
  const root=$('pwHarvestPublic');if(!root||root.hidden)return;
  root.classList.remove('pw204Reveal');void root.offsetWidth;root.classList.add('pw204Reveal');
  let i=0;for(const b of root.querySelectorAll('.phCard')){const face=b.querySelector('.phFace');if(!face||b.classList.contains('phTaken'))continue;face.style.setProperty('--pw204-reveal-delay',Math.min(i++,7)*.055+'s');face.classList.add('pw204RevealFace')}
  if(revealTimer)clearTimeout(revealTimer);revealTimer=setTimeout(()=>{root.classList.remove('pw204Reveal');for(const f of root.querySelectorAll('.pw204RevealFace'))f.classList.remove('pw204RevealFace');revealTimer=0},1180)
 }
 // Capture the old PUBLIC face before the base picker changes rows or docks on completion.
 // The clone contains the exact existing art, suit, rank and label.
 function publicFace(root,id){
  if(!root||root.hidden)return null;const btn=[...root.querySelectorAll('.phCard')].find(x=>x.dataset.cardId===id),face=btn?.querySelector('.phFace');
  if(!face||typeof face.animate!=='function')return null;const r=face.getBoundingClientRect();if(r.width<10||r.height<10)return null;
  // Read the pre-animation layout box where possible (including during card flip).
  const pr=btn.getBoundingClientRect(),w=face.offsetWidth||r.width,h=face.offsetHeight||r.height;
  const rect={left:pr.width>0?pr.left+(pr.width-w)/2:r.left,top:r.top,width:w,height:h};
  const node=face.cloneNode(true);node.classList.remove('pw204RevealFace');node.classList.add('pw204PublicFly');node.removeAttribute('id');node.setAttribute('aria-hidden','true');
  return {node,rect,name:btn.dataset.pw204CardName||''}
 }
 function rememberFlight(node,anim,arrive){
  const f={node,anim};flights.add(f);const clean=()=>{flights.delete(f);node.remove()};anim.oncancel=clean;anim.onfinish=()=>{clean();if(arrive)arrive()};
 }
 function arrival(x,y,name,key){
  if(!present()||previous?.key!==key)return;
  const node=document.createElement('div');node.className='pw204HarvestArrival';node.setAttribute('aria-hidden','true');
  const mark=document.createElement('span');mark.textContent=name?'獲得 '+name:'獲得公開牌';node.append(mark);
  Object.assign(node.style,{left:x+'px',top:y+'px'});document.body.append(node);
  if(typeof node.animate!=='function'){node.remove();return}
  const anim=node.animate([{opacity:0,transform:'translate(-50%,-50%) scale(.45)'},{offset:.23,opacity:1,transform:'translate(-50%,-50%) scale(1)'},{opacity:0,transform:'translate(-50%,-62%) scale(1.30)'}],{duration:710,easing:'ease-out'});
  rememberFlight(node,anim);
 }
 function claim(e,saved,delay=0){
  const box=boardRect(),s=box&&point(e.targets[0],box);
  if(!s)return;
  const face=saved||publicFace($('pwHarvestPublic'),e.cardId);if(!face)return;
  const {node,rect:r,name}=face,key=previous?.key,tx=s.x+box.left,ty=s.y+box.top;
  while(flights.size>=16){const f=flights.values().next().value;f.anim?.cancel?.();f.node.remove();flights.delete(f)}
  Object.assign(node.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
  document.body.append(node);
  const x=tx-r.left-r.width/2,y=ty-r.top-r.height/2,lift=Math.min(125,Math.max(34,Math.hypot(x,y)*.23));
  const anim=node.animate([
   {transform:'translate(0,0) scale(1) rotate(0deg)',opacity:1,filter:'brightness(1.14)'},
   {offset:.22,transform:'translate('+x*.16+'px,'+(y*.16-lift*.62)+'px) scale(1.10) rotate(-4deg)',opacity:1,filter:'brightness(1.23)'},
   {offset:.55,transform:'translate('+x*.57+'px,'+(y*.57-lift)+'px) scale(.88) rotate(7deg)',opacity:1,filter:'brightness(1.11)'},
   {offset:.88,transform:'translate('+x*.94+'px,'+(y*.94-lift*.22)+'px) scale(.55) rotate(2deg)',opacity:1},
   {transform:'translate('+x+'px,'+y+'px) scale(.42)',opacity:0}
  ],{delay,duration:820,easing:'cubic-bezier(.22,.55,.22,1)',fill:'forwards'});
  rememberFlight(node,anim,()=>arrival(tx,ty,name,key));
 }
 let latestView=null;
 function sync(v,quietBefore=false,prepared=null,saved=new Map()){
  const quiet=quietBefore||!present(),old=previous,res=quiet?events(v,old,true):prepared||events(v,old,false);previous=res.next;latestView=v;
  updateHarvestStage(v);
  if(quiet||!v?.started||v.winner||old?.key!==res.next.key||old&&res.next.gs<old.gs||old&&res.next.cs<old.cs||old&&res.next.ls<old.ls||old&&res.next.qs<old.qs||old&&res.next.fs<old.fs){stop();return}
  const fresh=res.out.some(e=>e.kind==='reveal');let ci=0;
  for(const e of res.out){
   audit[e.kind]++;
   if(e.kind==='claim')claim(e,saved.get(e.cardId),(fresh?520:0)+ci++*105);
   else if(e.kind==='reveal')reveal();
   else add(e)
  }
 }
 const prior=battleEffects;
 battleEffects=function(v){
  const quietBefore=typeof sgsRc1Rebase!=='undefined'&&sgsRc1Rebase;let saved=new Map(),prepared=null;
  try{
   if(!quietBefore&&present()){
    prepared=events(v,previous,false);const root=$('pwHarvestPublic'),same=previous?.h?.id===v?.harvestPublic?.id;
    if(same)for(const e of prepared.out)if(e.kind==='claim'){const f=publicFace(root,e.cardId);if(f)saved.set(e.cardId,f)}
   }
  }catch(_){prepared=null;saved.clear()}
  const out=prior.apply(this,arguments);try{sync(v,quietBefore,prepared,saved);const bar=$('pw17Name');if(bar&&v?.started){bar.textContent=bar.textContent.replace('V2.0.3 Final',V);bar.title=bar.textContent}}catch(_){stop()}return out
 };
 // Keep the existing effects toggle and quality values unchanged.
 const toolbar=$('effects');if(toolbar&&!$('pw204UltimateToggle')){
  let b=document.createElement('button');b.id='pw204UltimateToggle';b.type='button';
  const paint=()=>{b.textContent='究極演出：'+(enabled?'開啟':'關閉');b.setAttribute('aria-pressed',String(enabled));b.title='額外錦囊電影演出，不影響原版特效；主特效關閉或減少動態效果時不播放'};
  b.addEventListener('click',()=>{enabled=!enabled;try{localStorage.setItem(KEY,enabled?'on':'off')}catch(_){}if(!enabled)stop();updateHarvestStage(latestView);paint()});toolbar.after(b);paint();
 }
 document.title=document.title.replace('V2.0.3 Final',V);
 for(const n of document.querySelectorAll('small'))if(n.textContent.trim()==='V2.0.3 Final｜多人連線')n.textContent=V+'｜多人連線';
 document.addEventListener('visibilitychange',()=>{previous=null;if(document.hidden)stop()});
 document.addEventListener('click',e=>{if(e.target.closest?.('#effects,#sound'))queueMicrotask(()=>{updateHarvestStage(latestView);if(!motionAllowed())stop();else if(typeof soundEnabled!=='undefined'&&!soundEnabled)soundStop()})});
 reduce.addEventListener?.('change',()=>{if(reduce.matches)stop()});
 window.addEventListener('pagehide',stop);
 new MutationObserver(()=>{if(!document.body.classList.contains('battle')){previous=null;stop()}else if(!present())stop()}).observe(document.body,{attributes:true,attributeFilter:['class','data-sgs135-tab','data-sgs135-select']});
 // Preview is purely synthetic, isolated from all room/state/network operations.
 const previewBtn=document.createElement('button');previewBtn.id='pw204PreviewButton';previewBtn.type='button';previewBtn.textContent='究極錦囊試看';
 if(toolbar)($('pw204UltimateToggle')||toolbar).after(previewBtn);
 const dg=document.createElement('dialog');dg.id='pw204Preview';dg.setAttribute('aria-labelledby','pw204PreviewTitle');dg.innerHTML='<div class="pw204PreviewHead"><h2 id="pw204PreviewTitle">究極錦囊特效試看</h2><button type="button" data-close>關閉</button></div><canvas aria-label="原創錦囊演出試看"></canvas><div class="pw204PreviewActions"></div><p>試看不會出牌、不會改變房間、沒有實際傷害。正式對局使用原有牌圖及公開結果。</p>';document.body.append(dg);
 const pv=dg.querySelector('canvas'),acts=dg.querySelector('.pw204PreviewActions'),close=dg.querySelector('[data-close]');let praf=0;
 const cancelPreview=()=>{if(praf)cancelAnimationFrame(praf);praf=0;soundStop()};
 close.onclick=()=>dg.close();dg.addEventListener('close',cancelPreview);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelPreview()});
 // Full harvest storyboard in the gallery: gold circles, individually revealed
 // physical example cards, arcing flights and receipt glows. Use existing art
 // when present; these explicit sample identities never touch real rooms.
 const demoCards=[
  {name:'殺',suit:'♠',rank:'7',col:'#8d5845'},
  {name:'閃',suit:'♦',rank:'8',col:'#56798d'},
  {name:'桃',suit:'♥',rank:'3',col:'#b67a70'},
  {name:'無中生有',suit:'♥',rank:'J',col:'#8a7450'},
  {name:'過河拆橋',suit:'♣',rank:'Q',col:'#58877d'}
 ];
 let sampleArt=null;
 function getSampleArt(){
  if(sampleArt)return sampleArt;sampleArt=demoCards.map(c=>{
   try{if(typeof Image==='undefined'||typeof sourceCards==='undefined'||!sourceCards[c.name])return null;const im=new Image();im.src=sourceCards[c.name];return im}catch(_){return null}
  });return sampleArt
 }
 function sampleFace(g,c,i,x,y,w,h,tilt,flip,opacity){
  g.save();g.translate(x,y);g.rotate(tilt);g.scale(Math.max(.14,flip),1);g.globalAlpha=clamp(opacity);g.shadowColor='#ffdf8d';g.shadowBlur=20;g.fillStyle='#a98d53';g.fillRect(-w/2,-h/2,w,h);g.shadowBlur=0;
  const bg=g.createLinearGradient(0,-h/2,0,h/2);bg.addColorStop(0,'#fff0ce');bg.addColorStop(1,'#d7bd89');g.fillStyle=bg;g.fillRect(-w/2+2,-h/2+2,w-4,h-4);
  const im=getSampleArt()[i];
  if(im?.complete&&im.naturalWidth>0){g.drawImage(im,-w/2+3,-h/2+3,w-6,h-6)}
  else {g.fillStyle=c.col;g.fillRect(-w*.42,-h*.30,w*.84,h*.56);label(g,c.name,0,-h*.03,Math.max(10,w*.22),'#fff1c8')}
  // Visible physical suit/rank and card name even for sample art with no printed text.
  g.fillStyle='#f8e9be';g.fillRect(-w*.45,-h*.45,w*.37,h*.15);g.font='700 '+Math.max(9,w*.15)+'px Georgia,serif';g.textAlign='left';g.textBaseline='middle';g.fillStyle=['♥','♦'].includes(c.suit)?'#a02932':'#212528';g.fillText(c.suit+c.rank,-w*.43,-h*.371);
  g.fillStyle='#e9d4a5';g.fillRect(-w*.44,h*.29,w*.88,h*.16);g.font='bold '+Math.max(9,w*.146)+'px system-ui,sans-serif';g.textAlign='center';g.fillStyle='#30241b';g.fillText(c.name,0,h*.37,w*.83);
  g.restore()
 }
 function demoHarvest(g,w,h,t,all,staticMode=false){
  const R=Math.min(w,h),cx=w*.5,cy=h*.49,sc=Math.min(w/780,h/440),cw=Math.min(w*.165,100*sc),ch=cw*1.40,spread=cw*1.15,small=w<630;
  const fade=staticMode?.85:Math.sin(Math.PI*clamp(t/4.95));
  halo(g,cx,cy,R*.78,'#eac36e',.38*fade);
  for(let j=0;j<3;j++){const age=clamp((t-.12-j*.19)/2.4);if(t>.12+j*.19||staticMode)ring(g,cx,cy+ch*.22,R*(.19+.37*age+j*.045),.4,'#ffe2a5',fade*(1-age*.42),1.4+j*.65)}
  for(let i=0;i<(small?42:96);i++){const ang=i*2.399+t*.48,r=R*(.12+.49*rnd(i+34)),px=cx+Math.cos(ang)*r,py=cy+Math.sin(ang)*r*.54-(t*.1%1)*R*.09;halo(g,px,py,1.1+rnd(i+59)*4,'#fff1b6',fade*(.4+.55*rnd(i+28)))}
  const recipients=[0,2,3,4,5];
  for(let i=0;i<demoCards.length;i++){
   const c=demoCards[i],reveal=.54+i*.13,fly=2.26+i*.31,p=all[recipients[i]],fromX=cx+(i-2)*spread,fromY=cy-Math.cos((i-2)*.70)*8*sc;
   if(t<reveal&&!staticMode)continue;
   const f=staticMode?1:ease((t-reveal)/.52);
   if(!staticMode&&t>=fly){
    const age=(t-fly)/.68,travel=ease(age);
    if(age>=1){const a=(t-fly-.68)/.65;if(a>=0&&a<1){halo(g,p.x,p.y,R*.16,'#ffdf90',.7*(1-a));ring(g,p.x,p.y,R*(.036+.16*a),.53,'#ffe8af',1-a,2);sparks(g,p.x,p.y,a,R*.25,'#ffe4a0',small?9:18,i*30);label(g,'獲得卡牌',p.x,p.y-24*sc,Math.max(10,14*sc),'#fff1c3',1-a)}continue}
    const x=fromX+(p.x-fromX)*travel,y=fromY+(p.y-fromY)*travel-Math.sin(travel*Math.PI)*R*.15;
    line(g,[[fromX,fromY],[x,y]],'#f8d282',2.4,.45*(1-travel),12);
    sampleFace(g,c,i,x,y,cw*(1-.55*travel),ch*(1-.55*travel),(i%2?1:-1)*travel*.22,1,1);
   }else sampleFace(g,c,i,fromX,fromY,cw*(.78+.22*f),ch*(.78+.22*f),(i-2)*.035,Math.max(.14,f),f)
  }
  if(staticMode||t>1.1&&t<2.26)label(g,'公開卡牌 · 依序選取',cx,cy+ch*.77,Math.max(11,16*sc),'#ffe7b4',staticMode?1:Math.min(1,(t-1.1)*5));
 }
 function demo(name){
  cancelPreview();if(!dg.open)return;const start=performance.now(),e={name,kind:name==='閃電'?'lightning':name==='桃園結義'?'heal':'cast',targets:[]};let played=false;
  const run=now=>{if(!dg.open||document.hidden)return;let w=Math.max(280,pv.clientWidth||720),h=Math.max(150,pv.clientHeight||405),d=Math.min(1.25,Math.sqrt(950000/(w*h)),devicePixelRatio||1);if(pv.width!==Math.round(w*d)||pv.height!==Math.round(h*d)){pv.width=Math.round(w*d);pv.height=Math.round(h*d)}let g=pv.getContext('2d');if(!g)return;g.setTransform(pv.width/w,0,0,pv.height/h,0,0);
   let bg=g.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#1a2f3d');bg.addColorStop(1,'#0b1520');g.fillStyle=bg;g.fillRect(0,0,w,h);ring(g,w*.5,h*.5,Math.min(w,h)*.40,.46,'#857655',.45,1.4);
   let all=[[.16,.23],[.50,.16],[.84,.23],[.82,.76],[.50,.83],[.18,.76]].map(([x,y],i)=>({x:x*w,y:y*h,size:Math.min(w,h)*.16,id:i}));
   for(const q of all){g.fillStyle='#293f4e';g.fillRect(q.x-22,q.y-15,44,30);g.strokeStyle='#b5a47a';g.strokeRect(q.x-22,q.y-15,44,30);label(g,'席 '+(q.id+1),q.x,q.y,11,'#e4d5b2')}
   const harvest=name==='五穀豐登',newDemo=alpha2Demos[name],duration=harvest?4950:newDemo?4200:3100,u=reduce.matches?.65:clamp((now-start)/duration),targets=e.kind==='lightning'?[all[3]]:e.kind==='heal'?[all[0],all[3],all[4]]:all;
   if(harvest)demoHarvest(g,w,h,reduce.matches?1.8:u*4.95,all,reduce.matches);else if(newDemo){const s=newDemo(u,all);drawAlpha2(g,w,h,s.e,s.u,s.targets,s.source,w<720)}else draw(g,w,h,e,u,targets,w<720);
   label(g,name,w*.5,h*.07,Math.max(16,Math.min(28,w*.038)),'#ffedc1');
   if(e.kind==='lightning'&&u>=.34&&!played&&!reduce.matches){played=true;if(motionAllowed())thunder()}
   if(u<1&&!reduce.matches)praf=requestAnimationFrame(run)
  };praf=requestAnimationFrame(run)
 }
 for(const name of [...names,'閃電',...Object.keys(alpha2Demos)]){const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=()=>demo(name);acts.append(b)}
 previewBtn.onclick=()=>{if(!dg.open)dg.showModal();demo('閃電')};
 // Read-only diagnostics and pure event collector for bounded regression tests.
 window.PW204Ultimate=Object.freeze({version:V,snapshot:snap,collect:events,diagnostics:()=>({...audit,enabled,active:!!current,queued:queue.length,flights:flights.size})});
})();
