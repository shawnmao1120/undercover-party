/* Responsive controls around the existing server-authorized game state. */
(()=>{
 if(!document.body.classList.contains('wcEmbedded')||new URLSearchParams(location.search).get('platform')!=='110')return;
 const $=id=>document.getElementById(id);
 const body=document.body,header=document.querySelector('header'),footer=document.querySelector('footer'),mapView=$('view');
 let enabled=false,tab='game',latest=null,request=null,legal=[],commit=null,ctx='',draft=null,selectionSig='',waiting=false;
 const anchors=new Map(),dock=document.createElement('section'),summary=document.createElement('div'),notice=document.createElement('div'),bar=document.createElement('div'),role=document.createElement('section');
 dock.id='wc134Dock';summary.id='wc134Summary';summary.setAttribute('role','status');summary.textContent='正在同步遊戲資料…';notice.id='wc134Notice';notice.setAttribute('role','status');notice.hidden=true;bar.id='wc134Actions';role.id='wc134Role';dock.hidden=summary.hidden=role.hidden=true;
 const chooser=document.createElement('button');chooser.type='button';chooser.id='wc134Choose';chooser.textContent='可選位置';chooser.disabled=true;chooser.onclick=openList;
 bar.append(chooser);dock.append(notice,bar);header.before(summary);footer.after(dock,role);
 const dlg=document.createElement('dialog');dlg.id='wc134Dialog';dlg.setAttribute('aria-labelledby','wc134Title');dlg.innerHTML='<h2 id="wc134Title"></h2><p id="wc134Message"></p><input id="wc134Filter" type="search" inputmode="text" placeholder="搜尋編號" aria-label="搜尋可選位置"><div id="wc134Choices"></div><div id="wc134DialogActions"><button type="button" id="wc134Cancel">取消</button><button type="button" id="wc134Confirm">確認</button></div>';body.append(dlg);
 const filter=$('wc134Filter'),choices=$('wc134Choices'),confirm=$('wc134Confirm');
 function tell(s){notice.textContent=s;notice.hidden=!s}
 function close(){draft=null;if(dlg.open)dlg.close();$('wc134Confirm').disabled=false}
 dlg.addEventListener('cancel',close);$('wc134Cancel').onclick=close;
 function current(){return enabled&&latest?.g&&request&&request.i===+$('who').value&&request.mode===latestMode()}
 function latestMode(){return window.wc134Mode?.()||''}
 function signature(d,q){return JSON.stringify([q?.code,d.role,d.g,d.p,d.owned,d.legal,q?.i,q?.mode])}
 function move(n,dest){if(!n)return;if(!anchors.has(n)){let mark=document.createComment('wc134');n.before(mark);anchors.set(n,mark)}dest.append(n)}
 function rearrange(on){
  if(on){move($('wcTravelStatus'),bar);move($('who').closest('label'),bar);for(const k of ['walk','coach','alley','search','arrest','pass','nextNight'])move($(k),bar);bar.append(chooser)}
  else{for(const [n,mark] of anchors){mark.after(n);mark.remove()}anchors.clear();for(const opt of $('who').options){opt.disabled=false;opt.textContent=opt.dataset.original||opt.textContent}for(const k of ['walk','coach','alley','search','arrest','pass','nextNight']){$(k).hidden=false;if(!['walk','coach','alley'].includes(k))$(k).removeAttribute('aria-pressed')}$('who').closest('label').hidden=false;close()}
 }
 function apply(){
  body.classList.toggle('wc134',enabled);body.dataset.wc134Tab=enabled&&tab==='role'?'role':'game';
  dock.hidden=summary.hidden=role.hidden=!enabled;rearrange(enabled);
  if(enabled){refresh();if(tab==='game'&&mapView.clientWidth>10&&mapView.clientHeight>10&&(!Number.isFinite(scale)||scale<=0))fit()}
 }
 function labels(d){
  const g=d.g,ph=g.phase,names={setup:'設定階段',deploy:'部署階段',crime:'準備階段',jack:'移動階段',move:'移動階段',action:'調查階段',nightEnd:'本夜結束',end:'遊戲結束'},pending=(d.owned||[]).filter(i=>!g.done.includes(i)),own=!!d.turnInfo?.active&&(!['move','action'].includes(ph)||pending.length>0);
  summary.textContent='身分：'+(d.role===0?'傑克':'警探')+' · 第 '+g.night+' 夜 · 第 '+g.turn+' 回合 · '+(names[ph]||'')+' · '+(ph==='end'?'遊戲結束':own?'輪到你':'等待其他玩家');
  const crime=wcPublicCrimeId(g);if(crime)summary.textContent+=' · 案發點 '+crime;const ownPosition=wcPrivateJackId({...g,wcOnlineRole:d.role});if(ownPosition)summary.textContent+=' · 我的位置 '+ownPosition;const special=wcSpecialMoveNotice(g),reveal=wcFinalRevealText(g);if(special&&ph!=='end')summary.textContent+=' · '+special;if(reveal)summary.textContent+=' · '+reveal;summary.classList.toggle('wc134Special',!!special&&ph!=='end');summary.classList.toggle('wc134Active',own&&ph!=='end');const outcome=wcHomeOutcome(g,d.role);summary.dataset.wcHomeOutcome=outcome?.kind||'';if(outcome)summary.textContent=outcome.text+' · '+summary.textContent;return {ph,own,pending}
 }
 function renderRole(d){
  const key=JSON.stringify([d.role,d.g,d.owned,$('wc134Guide')?.textContent,$('status').textContent]);if(key===selectionSig)return;selectionSig=key;role.replaceChildren();const h=document.createElement('h2');h.textContent='我的身分：'+(d.role===0?'傑克':'警方');role.append(h);
  const desc=document.createElement('p');desc.textContent=$('wc134Guide')?.textContent||'';role.append(desc);
  const stat=document.createElement('p');stat.id='wc134PrivateStatus';stat.textContent=d.turnInfo?.active?$('status').textContent:(d.g.result||d.g.note||'等待其他玩家操作');if(stat.textContent.includes('undefined'))stat.textContent='等待最新狀態';role.append(stat);
  if(d.role!==0){let head=document.createElement('h3');head.textContent='你的警探';role.append(head);for(const i of d.owned||[]){const line=document.createElement('p');line.textContent='警探 '+(i+1)+' · '+(d.g.done.includes(i)?'已完成':'待行動');role.append(line)}}
  const attr=document.createElement('small');attr.textContent=footer.querySelector('small')?.textContent||'';role.append(attr);
 }
 function refresh(){
  if(!enabled||!latest?.g){chooser.disabled=true;if(enabled){summary.textContent='正在同步遊戲身分，請稍候…';summary.classList.remove('wc134Active');delete summary.dataset.wcHomeOutcome;$('wcTravelStatus').hidden=true;$('who').closest('label').hidden=true;for(const k of ['walk','coach','alley','search','arrest','pass','nextNight'])$(k).hidden=true}return}
  const d=latest,{ph,own,pending}=labels(d),police=['move','action'].includes(ph);
  for(const opt of $('who').options){opt.dataset.original ||= opt.textContent;const n=+opt.value;opt.disabled=!d.owned?.includes(n)||d.g.done.includes(n);opt.textContent='警探 '+opt.dataset.original+(d.g.done.includes(n)?'（已完成）':'')}
  // Select an actually owned unfinished piece when entering a new turn.
  if(own&&police&&pending.length&&!pending.includes(+$('who').value)){
   $('who').value=String(pending[0]);$('who').dispatchEvent(new Event('change'));
  }
  const controls=ph==='jack'?(d.role===0?['walk','coach','alley']:[]):ph==='move'?['who','pass']:ph==='action'?['who','search','arrest','pass']:ph==='nightEnd'?['nextNight']:[];
  $('who').closest('label').hidden=!controls.includes('who');
  for(const k of ['walk','coach','alley','search','arrest','pass','nextNight']){
   const b=$(k);b.hidden=!controls.includes(k);
   if(!['walk','coach','alley'].includes(k)){b.classList.toggle('active',k===latestMode());if(['search','arrest'].includes(k))b.setAttribute('aria-pressed',String(k===latestMode()))}
  }
  const ok=current()&&own;legal=ok?(d.legal||[]):[];if(!ok)document.querySelectorAll('#nodes .legal').forEach(n=>n.classList.remove('legal'));chooser.disabled=!ok||!legal.length;chooser.textContent=ok?'可選位置（'+legal.length+'）':'可選位置';
  renderRole(d);
  if(draft&&(!current()||draft.ctx!==ctx)){close();tell('狀態已更新，請重新選擇。')}
 }
 function openList(){
  if(!current()||!legal.length)return;
  draft={ctx,kind:'list'};$('wc134Title').textContent='選擇地圖位置';$('wc134Message').textContent='只列出目前可選取的位置。';filter.hidden=false;filter.value='';choices.hidden=false;confirm.hidden=true;fillList();dlg.showModal();
 }
 function fillList(){
  choices.replaceChildren();const val=filter.value.trim().toUpperCase();
  for(const id of legal.filter(x=>String(x).toUpperCase().includes(val))){const b=document.createElement('button');b.type='button';b.textContent=id;b.dataset.node=id;b.onclick=()=>select(id);choices.append(b)}
  if(!choices.children.length){const p=document.createElement('p');p.textContent='沒有符合的編號';choices.append(p)}
 }
 filter.oninput=fillList;
 function select(id){
  if(!enabled)return false;
  if(!current()||!legal.includes(id)){tell('目前無法選擇此位置，請等待同步或選擇可用位置。');return true}
  draft={ctx,kind:'click',id};$('wc134Title').textContent='確認地圖操作';$('wc134Message').textContent='已選擇位置 '+id+'，確認才會送出。';filter.hidden=choices.hidden=true;confirm.hidden=false;confirm.disabled=false;
  if(!dlg.open)dlg.showModal();return true
 }
 function ask(a){
  if(!enabled)return false;
  if(!current()||!latest?.turnInfo?.active){tell('請等待最新狀態。');return true}
  draft={ctx,kind:a};$('wc134Title').textContent=a==='pass'?'確認完成／跳過':'確認繼續';$('wc134Message').textContent='確認後送出目前操作。';filter.hidden=choices.hidden=true;confirm.hidden=false;confirm.disabled=false;if(!dlg.open)dlg.showModal();return true
 }
 confirm.onclick=()=>{
  if(!draft||!current()||draft.ctx!==ctx||(draft.kind==='click'&&!legal.includes(draft.id))){close();tell('狀態已更新，請重新選擇。');return}
  if(waiting){tell('正在同步，請稍候再確認。');$('wc134Message').textContent='正在同步，請稍候再確認。';return}
  const d=draft;if(!commit?.(d.kind,d.kind==='click'?{id:d.id}:{})){tell('正在同步，請稍候再確認。');return}
  close();tell('');
 };
 window.PWWc134={
  render(d,q,send){latest=d;request=q;commit=send;ctx=signature(d,q);if(enabled)refresh()},
  select,ask,
  pending(on){waiting=on},
  invalidate(){if(enabled){request=null;legal=[];chooser.disabled=true;close();tell('同步可用位置中…')}},
  status(msg){if(enabled&&!String(msg).startsWith('房間 ')){tell(msg)}else if(enabled&&notice.textContent==='同步可用位置中…'){tell('')}}
 };
 window.wcMobile134=(on,t)=>{
  const newTab=t||'game',change=enabled!==!!on;
  if(!change&&newTab===tab)return;
  enabled=!!on;tab=newTab;if(tab!=='game')close();apply();if(change&&enabled&&mapView.clientWidth>0)requestAnimationFrame(()=>{if(enabled&&mapView.clientHeight>0)fit()});
 };
 // The existing map has its own drag/pinch/zoom handlers. Only constrain the
 // mobile viewport transform so zooming or panning cannot lose the whole map.
 const original=transform;transform=function(){
  if(enabled&&mapView.clientWidth>0&&mapView.clientHeight>0&&Number.isFinite(scale)&&scale>0){
   const w=mapView.clientWidth,h=mapView.clientHeight,mw=1024*scale,mh=686*scale,margin=48;
   tx=mw<=w?(w-mw)/2:Math.max(w-mw-margin,Math.min(margin,tx));
   ty=mh<=h?(h-mh)/2:Math.max(h-mh-margin,Math.min(margin,ty));
  }
  original();
 };
 try{parent.PWWcShell134?.tab(parent.document.body.dataset.pw129Tab||'game')}catch{}
})();
