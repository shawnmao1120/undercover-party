/* Mobile presentation only: existing Mine actions and RA iframe remain authoritative. */
(()=>{
 const $=id=>document.getElementById(id);
 let state=null,tab='game',mine=null,sel=-1,initial='',prevRevision=null,mobileZoom=100,zoomRoom='';
 const toolNames={pickaxe:'十字鎬',cart:'礦車',lamp:'礦燈'},zoomProps=['--mine-cell','grid-template-columns','grid-template-rows','width','height','min-width','min-height'];
 const active=()=>document.body.classList.contains('pw129')&&state?.game==='mine'&&mine?.phase==='playing';
 function go(t){if(t==='info'&&document.body.classList.contains('chat18'))$('pw18InfoTab')?.click();window.PWGame129?.go(t)}
 function button(id,label,fn){let b=document.createElement('button');b.id=id;b.type='button';b.textContent=label;b.onclick=fn;return b}
 function entrance(){
  const wrap=$('cgCenter')?.querySelector('.mineBoardWrap'),start=$('mineBoard')?.querySelector('[title="0,0"]');
  if(wrap&&start){const a=wrap.getBoundingClientRect(),b=start.getBoundingClientRect();wrap.scrollLeft+=b.left+b.width/2-a.left-a.width/2;wrap.scrollTop+=b.top+b.height/2-a.top-a.height/2}
 }
 // Use integer pixel tracks, not CSS calc() multiplication or container units,
 // so mobile browsers can resize every tile consistently. Only decorate mobile.
 function paintBoard(wrap){
  const grid=wrap?.querySelector('#mineBoard');if(!grid)return;
  if(!active()){if(grid.dataset.mine1341Zoom){for(const k of zoomProps)grid.style.removeProperty(k);delete grid.dataset.mine1341Zoom}return}
  const px=Math.round(40*mobileZoom/100),cols=Number(grid.style.getPropertyValue('--mine-cols'))||15;
  const props={'--mine-cell':px+'px','grid-template-columns':'repeat('+cols+','+px+'px)','grid-template-rows':'repeat(11,'+px+'px)',width:(cols*px+(cols-1)*2)+'px',height:(11*px+20)+'px','min-width':(cols*px+(cols-1)*2)+'px','min-height':(11*px+20)+'px'};
  for(const [k,v] of Object.entries(props))grid.style.setProperty(k,v,'important');grid.dataset.mine1341Zoom=String(mobileZoom);
 }
 function zoomControls(center){
  const bar=center.querySelector('.mineAlpha3Controls');if(!bar)return;
  const buttons=bar.querySelectorAll('button');if(buttons.length<4)return;
  const minus=buttons[1],plus=buttons[2],middle=buttons[3];
  if(!minus.dataset.mine1341Zoom){
   for(const [b,delta,label] of [[minus,-25,'縮小地圖'],[plus,25,'放大地圖'],[middle,0,'地圖置中']]){
    b.dataset.mine1341Zoom=String(delta);b.setAttribute('aria-label',label);b.onclick=()=>zoomMobile(delta)
   }
  }
  minus.disabled=mobileZoom<=50;plus.disabled=mobileZoom>=200;
  let label=bar.querySelector('#mine1341ZoomPct');if(!label){label=document.createElement('span');label.id='mine1341ZoomPct';label.dataset.board133='';label.setAttribute('aria-label','目前地圖縮放');bar.append(label)}
  label.textContent=mobileZoom+'%';
 }
 function zoomMobile(delta){
  if(!active())return;
  const wrap=$('cgCenter')?.querySelector('.mineBoardWrap'),grid=wrap?.querySelector('#mineBoard');if(!grid)return;
  if(!delta){wrap.scrollLeft=Math.max(0,(wrap.scrollWidth-wrap.clientWidth)/2);wrap.scrollTop=Math.max(0,(wrap.scrollHeight-wrap.clientHeight)/2);return}
  const oldStep=40*mobileZoom/100+2,oldX=(wrap.scrollLeft+wrap.clientWidth/2)/oldStep,oldY=(wrap.scrollTop+wrap.clientHeight/2)/oldStep;
  mobileZoom=Math.max(50,Math.min(200,mobileZoom+delta));paintBoard(wrap);zoomControls($('cgCenter'));
  const step=40*mobileZoom/100+2;wrap.scrollLeft=Math.max(0,oldX*step-wrap.clientWidth/2);wrap.scrollTop=Math.max(0,oldY*step-wrap.clientHeight/2);
 }
 function tools(center,side){
  const current=mine.players.find(p=>p.id===mine.me),damaged=current?.tools||[];
  let row=$('mine1341SelfTools');
  if(!row){row=document.createElement('div');row.id='mine1341SelfTools';row.dataset.board133='';row.setAttribute('aria-label','我的工具狀態');center.querySelector('.mineFitHeader')?.append(row)}
  row.replaceChildren();
  for(const [k,label] of Object.entries(toolNames)){
   const item=document.createElement('span'),bad=damaged.includes(k);item.className='mine1341Tool '+(bad?'damaged':'normal');item.dataset.tool=k;item.dataset.status=bad?'damaged':'normal';item.textContent=label+' '+(bad?'損壞':'正常');row.append(item)
  }
  row.classList.toggle('mine1341HasDamage',damaged.length>0);
  for(const player of side.querySelectorAll('.minePlayer')){
   const data=mine.players.find(p=>String(p.id)===player.dataset.mineId);if(!data)continue;
   player.classList.toggle('mine1341Self',data.id===mine.me);
   for(const el of player.querySelectorAll('[data-mine-tool]')){
    const k=el.dataset.mineTool,bad=(data.tools||[]).includes(k);el.classList.toggle('damaged',bad);
    let label=el.querySelector('[data-board133]');if(!label){label=document.createElement('span');label.dataset.board133='';label.className='mine1341ToolText';el.append(label)}label.textContent=bad?'損壞':'正常';
   }
  }
 }
 function mineDecorate(){
  const center=$('cgCenter'),actions=center?.querySelector('.mineFitActions'),side=$('cgSide');
  if(!actions||!side)return;
  if(!active()){
   actions.querySelectorAll('button').forEach(b=>{if(b.textContent==='棄牌')b.disabled=false});paintBoard(center.querySelector('.mineBoardWrap'));for(const b of center.querySelectorAll('[data-mine1341-zoom]')){const delta=Number(b.dataset.mine1341Zoom);b.onclick=()=>partyMineGame.mineZoom(delta);b.disabled=false;delete b.dataset.mine1341Zoom;b.removeAttribute('aria-label')}center.querySelectorAll('[data-board133]').forEach(n=>n.remove());side.querySelectorAll('[data-board133]').forEach(n=>n.remove());side.querySelectorAll('.mine1341Self').forEach(n=>n.classList.remove('mine1341Self'));return
  }
  const key=mine.code+'#'+mine.round;if(zoomRoom!==key){mobileZoom=100;zoomRoom=key}paintBoard(center.querySelector('.mineBoardWrap'));zoomControls(center);tools(center,side);
  const c=mine.hand?.[sel]||'',road=/^[NESW]+!?$/.test(c),tool=/^(break|repair)_/.test(c),takeover=mine.players.find(p=>p.id===mine.me)?.manual_takeover,turn=mine.turn===mine.me&&!takeover;
  let controls=$('mine133Controls');
  if(!controls){
   controls=document.createElement('div');controls.id='mine133Controls';controls.dataset.board133='';actions.prepend(controls);
   controls.append(button('mine133Rotate','旋轉道路',()=>partyMineGame.rotate()),button('mine133Target','選擇玩家',()=>go('info')),button('mine133Entrance','回到入口',entrance));
  }
  $('mine133Rotate').disabled=!turn||!road;
  $('mine133Target').hidden=!tool||!turn;
  $('mine133Target').disabled=!side.querySelector('.minePlayer[role="button"]');
  const hint=center.querySelector('.mineQuickHint');if(hint&&turn&&road)hint.textContent='選擇綠框放置道路，可先旋轉';
  actions.querySelectorAll('button').forEach(b=>{if(b.textContent==='棄牌')b.disabled=!turn||sel<0});
  let log=$('mine133Log');if(!log){log=document.createElement('section');log.id='mine133Log';log.dataset.board133='';side.append(log)}
  const logKey=JSON.stringify(mine.log||[]);if(log.dataset.mine1341Key!==logKey){log.dataset.mine1341Key=logKey;const h=document.createElement('h3');h.textContent='行動紀錄';log.replaceChildren(h);
  for(const v of (mine.log||[]).slice().reverse()){let p=document.createElement('p');p.textContent=v;log.append(p)}
  if(!(mine.log||[]).length){let p=document.createElement('p');p.textContent='尚無行動紀錄';log.append(p)}}
  const k=mine.code+'#'+mine.round;
  if(initial!==k){initial=k;requestAnimationFrame(()=>{if(active())entrance()})}
 }
 // A hidden roster has a zero-sized DOM rectangle on the map tab.
 // Tool feedback must not be positioned relative to that rectangle.
 let toolNoticeTimer=null;
 function clearToolNotices(){
  clearTimeout(toolNoticeTimer);toolNoticeTimer=null;$('mine1342Notices')?.remove();
 }
 function layoutToolNotices(){
  const list=$('mine1342Notices');if(!list)return;
  const v=window.visualViewport,w=v?.width||innerWidth,h=v?.height||innerHeight,x=v?.offsetLeft||0,y=v?.offsetTop||0;
  const width=Math.min(360,Math.max(0,w-24)),header=$('pw18Bar')?.getBoundingClientRect();
  const top=Math.max(y+12,Math.min(header?.bottom+8||y+12,y+h*.28));
  list.style.width=width+'px';list.style.left=(x+(w-width)/2)+'px';list.style.top=top+'px';
 }
 function mineToolNotices(events,r,animate=true){
  if(!document.body.classList.contains('pw129')||r?.game!=='mine'||!events.length)return false;
  clearToolNotices();
  const list=document.createElement('div');list.id='mine1342Notices';list.classList.toggle('noMotion',!animate);list.setAttribute('role','status');list.setAttribute('aria-live','polite');list.setAttribute('aria-atomic','true');
  // Prioritize the current player's damage/repair when several updates arrive at once.
  const ordered=[...events].sort((a,b)=>Number(b.id===r.me)-Number(a.id===r.me));
  for(const event of ordered.slice(0,3)){
   const self=event.id===r.me,raw=r.players.find(p=>p.id===event.id)?.name||'玩家',chars=Array.from(raw),name=chars.length>24?chars.slice(0,24).join('')+'…':raw;
   const label=toolNames[event.tool]||'工具',broken=event.kind==='break';
   const notice=document.createElement('div');notice.className='mine1342Notice '+(broken?'break':'repair');notice.dataset.tool=event.tool;notice.dataset.target=String(event.id);
   const icon=document.createElement('span');icon.className='mine1342NoticeIcon';icon.setAttribute('aria-hidden','true');icon.textContent=broken?'⚒':'✚';
   const message=document.createElement('span');message.textContent=(self?'你的':name+' 的')+label+(broken?'遭到破壞':'已修復');
   notice.append(icon,message);list.append(notice);
  }
  if(ordered.length>3){const summary=document.createElement('div');summary.className='mine1342Notice mine1342Summary';summary.textContent='另有 '+(ordered.length-3)+' 則工具異動，請查看紀錄';list.append(summary)}
  document.body.append(list);layoutToolNotices();
  toolNoticeTimer=setTimeout(clearToolNotices,ordered.length>1?3400:2800);
  return true;
 }
 window.addEventListener('resize',layoutToolNotices);
 window.visualViewport?.addEventListener('resize',layoutToolNotices);
 window.visualViewport?.addEventListener('scroll',layoutToolNotices);
 function iframe(){try{$('raFrame')?.contentWindow?.raMobile133?.(state?.game==='ra'&&document.body.classList.contains('pw129'),tab)}catch{}}
 $('raFrame')?.addEventListener('load',iframe);
 window.PWBoard133={
  mineToolNotices,clearToolNotices,
  minePaintBoard(wrap){paintBoard(wrap)},
  mineRendered(r,i){mine=r.game==='mine'?r:null;sel=i;if(active()&&prevRevision!==null&&r.revision!==prevRevision&&tab==='info'&&r.phase==='playing'&&document.querySelector('#cgSide .minePlayer[role="button"]')===null&&document.body.dataset.mine133Target==='yes'){delete document.body.dataset.mine133Target;go('game')}prevRevision=r.game==='mine'?r.revision:null;mineDecorate()},
  sync(r){state=r;document.body.classList.toggle('board133',!!r);if(r?.game!=='mine'||r.phase==='lobby'){clearToolNotices();initial='';prevRevision=null;zoomRoom='';mobileZoom=100}if(r?.game==='mine')mineDecorate();else if(!r)mineDecorate();iframe()},
  tab(t){tab=t;if(t==='info'&&mine&&/^(break|repair)_/.test(mine.hand?.[sel]||''))document.body.dataset.mine133Target='yes';else delete document.body.dataset.mine133Target;iframe();if(t==='game'&&active()&&!initial)requestAnimationFrame(entrance)}
 };
})();
