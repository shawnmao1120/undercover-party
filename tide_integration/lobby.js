/* V3.8.0 isolated Tide entry. Does not add keys to the legacy game API. */
(()=>{
 const entry='/party-world/tide/', title='潮汐圖騰', pref='pw:tide:favorite', rec='pw:tide:recent';
 let hub=null, online=false, pending=false, etag='', timer, nav;
 const local=(k,v)=>{try{if(v!==undefined)localStorage.setItem(k,v);return localStorage.getItem(k)}catch{return null}};
 const el=(tag,txt,cl)=>{const e=document.createElement(tag);if(txt)e.textContent=txt;if(cl)e.className=cl;return e};
 const btn=(txt,call,cl)=>{const b=el('button',txt,cl);b.type='button';b.onclick=call;return b};
 const style=document.createElement('style');style.textContent='#tideDialog{width:min(620px,94vw);max-height:85dvh;overflow:auto;border:1px solid #50c7cf;background:#092b42;color:#ffefcc;border-radius:19px;padding:20px}#tideDialog::backdrop{background:#00141ec9}#tideDialog h2{margin:0}#tideDialog .tidebar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}#tideDialog button,#tideDialog input{padding:9px 12px;border-radius:10px;border:1px solid #4c879a;background:#14465a;color:inherit;font:inherit}#tideDialog button:disabled{opacity:.45;cursor:default}#tideDialog .tidejoin{background:#f5ca71;color:#153344;font-weight:800}#tideDialog .tidetable{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:12px 0;border-top:1px solid #ffffff24}#tideDialog small{color:#acced7;display:block}#tideDialog input{max-width:100%;min-width:0}#tideDialog label{display:block;margin:10px 0}#tideDialog .tideerr{color:#ffd1a3}';
 document.head.append(style);
 const dialog=el('dialog');dialog.id='tideDialog';document.body.append(dialog);
 const heading=el('div',null,'tidebar');heading.append(el('h2',title),btn('關閉',()=>dialog.close()));dialog.append(heading);
 const help=el('small','2–4 人 · 直立圖騰 · 隱藏目標 · 每輪結算');dialog.append(help);
 const profileLabel=el('label','遊戲暱稱（1–5 字） '), name=el('input');name.maxLength=5;name.autocomplete='off';name.setAttribute('aria-label','遊戲暱稱');name.oninput=()=>{err.textContent=''};profileLabel.append(name);dialog.append(profileLabel);
 const err=el('p','','tideerr');err.setAttribute('role','status');dialog.append(err);
 const status=el('p','連線中…');status.id='tideStatus';status.setAttribute('aria-live','polite');dialog.append(status);
 const bar=el('div',null,'tidebar');bar.append(btn('建立房間',()=>go('create','1'),'tidejoin'),btn('單機練習／返回遊戲',()=>go()),btn('重新整理',()=>poll()));dialog.append(bar);
 const code=el('input');code.placeholder='六碼邀請房號';code.maxLength=6;code.setAttribute('aria-label','六碼邀請房號');
 const joinbar=el('div',null,'tidebar');joinbar.append(code,btn('邀請加入',()=>{const v=code.value.trim().toUpperCase();if(!/^[A-F0-9]{6}$/.test(v))return err.textContent='請輸入六碼邀請房號';go('room',v)}));dialog.append(joinbar);
 const rooms=el('div');rooms.id='tideTables';dialog.append(rooms);
 function valid(n){return /^[\p{L}\p{N}_]{1,5}$/u.test(n)}
 function go(k,v){
  const p=nav?.profile();if(!p)return err.textContent='大廳尚未完成載入';
  if(bridge?.entryStatus?.()!=='idle')return err.textContent='請先離開目前的平台房間，再進入潮汐圖騰。';
  if(!valid(name.value.trim())){err.textContent='請輸入 1–5 字暱稱（中文、英文、數字或底線）';name.focus();return}
  const url=new URL(entry,document.baseURI);url.searchParams.set('preview','1');if(k)url.searchParams.set(k,v);
  // The unchanged game restores existing seats before applying a new route.
  const hasSeat=!!sessionStorage.getItem('tideSeat:'+entry);
  if(hasSeat&&k&&!confirm('你仍有潮汐圖騰座位。將先返回原房間；離席後可重新選擇房間。'))return;
  local(rec,'1');nav.open(url.pathname+url.search,name.value.trim());
 }
 function open(){
  const p=nav?.profile();if(!dialog.open){name.value=valid(p?.name||'')?p.name:'';err.textContent=p?.name&&!name.value?'大廳暱稱不符合遊戲長度，請輸入本局暱稱。':'';dialog.showModal()}
  paint();poll()
 }
 function paint(){
  const line=document.getElementById('tideRoomLine');if(line)line.textContent=online?hub.joinable+' 間':'—';
  const card=document.querySelector('#tideGameCard .gameAvailability116');if(card){card.textContent=online?'可加入 '+hub.joinable+' 間 · 遊玩中 '+hub.playing+' 間':'房間數待同步';card.dataset.state=online?(hub.joinable?'open':'idle'):'unknown'}
  if(availableOnly116)render();
  status.textContent=online?'可加入 '+hub.joinable+' 間 · 遊玩中 '+hub.playing+' 間':'房間服務暫不可用，請重新整理';
  rooms.replaceChildren();
  if(!online)return;
  if(!hub.tables.length){rooms.append(el('p','目前沒有可加入的公開房間'));return}
  for(const t of hub.tables){
   const row=el('div',null,'tidetable'),info=el('div');info.append(el('b',t.host+' 的房間'),el('small',t.count+'/'+t.size+' 人 · '+(t.limit?t.limit+' 分':t.rounds+' 輪')+' · '+(t.time?t.time+' 秒':'不限時')));
   row.append(info,btn('加入房間',()=>go('table',t.id),'tidejoin'));rooms.append(row)
  }
 }
 async function poll(){
  if(pending||document.hidden&&!dialog.open)return;pending=true;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),5000);
  try{
   const r=await fetch(entry+'hub',{headers:etag&&hub?{'If-None-Match':etag}:{},signal:controller.signal,cache:'no-cache'});
   if(r.status!==304){if(!r.ok)throw Error('offline');const d=await r.json();if(d.id!=='tide-totems'||!Array.isArray(d.tables))throw Error('bad response');hub=d;etag=r.headers.get('ETag')||''}
   online=!!hub;
  }catch{online=false}finally{clearTimeout(timeout);pending=false;paint()}
 }
 const originalRender=render;
 render=function(){
  originalRender();const yes=(view==='全部'||view==='策略'||view==='收藏'&&local(pref)==='1'||view==='最近'&&local(rec)==='1')&&(!query.trim()||norm116(title+' 策略 tide totems').includes(norm116(query)))&&(!availableOnly116||online&&hub.joinable>0);
  const grid=$('games'),old=$('tideGameCard');if(!yes){old?.remove();return}
  if(old){old.querySelector('.star').textContent=local(pref)==='1'?'★':'☆';return}
  if(grid.querySelector('.empty')){librarySignature116='';grid.replaceChildren()}
  const card=el('article',null,'game');card.id='tideGameCard';const img=el('img');img.src='/pw-tide-cover.webp';img.alt='潮汐圖騰遊戲畫面';img.loading='lazy';
  const action=btn('',open,'open');action.append(el('b',title),el('small','2–4 人｜圖騰策略'));
  const availability=el('span',online?'可加入 '+hub.joinable+' 間 · 遊玩中 '+hub.playing+' 間':'房間數待同步','gameAvailability116');availability.dataset.state=online?(hub.joinable?'open':'idle'):'unknown';action.append(availability);action.setAttribute('aria-haspopup','dialog');
  const star=btn(local(pref)==='1'?'★':'☆',()=>{local(pref,local(pref)==='1'?'0':'1');librarySignature116='';render()},'star');star.setAttribute('aria-label','收藏 '+title);star.setAttribute('aria-pressed',String(local(pref)==='1'));
  card.append(img,action,star);grid.append(card)
 };
 // Keep original quick-room filters & counts unchanged. Dedicated Tide entry and counts.
 const quick=btn('潮汐圖騰 · 公開房間',()=>{hall.close();open()},'gold');quick.id='tideAllRooms';quick.hidden=true;$('hallList').before(quick);
 const sideButton=btn(title,open,'line');sideButton.id='tideSide';const count=el('span','—','muted');count.id='tideRoomLine';sideButton.append(count);$('allrooms').after(sideButton);
 const oldList=listRooms;
 listRooms=function(){oldList();quick.hidden=!!selected||!!action};
 const oldSwitch=switchMode;
 switchMode=function(mode){oldSwitch(mode);quick.hidden=!!mode||!!selected};
 const connect=window.connectLobby;
 window.connectLobby=api=>{
  nav={
   profile:()=>({name:parent.document.getElementById('name')?.value||'',avatar:api.face?.()||'pw0f0'}),
   open:(path,name)=>{
    const p=nav.profile();sessionStorage.setItem('tide:preview:profile',JSON.stringify({name,avatar:p.avatar}));parent.location.assign(path)
   }
  };
  const r=connect(api);
  document.querySelector('.left footer').textContent='V3.8.0 · Tide 整合測試';
  return r
 };
 for(const b of $('filters').querySelectorAll('[data-view]'))if(['全部','策略'].includes(b.dataset.view)){const n=b.dataset.view;b.textContent=n+' '+(1+(n==='全部'?data.length:data.filter(x=>x.cat===n).length))}
 // Native list and game cards remain independent of Tide's API.
 $('recentClearYes116').addEventListener('click',()=>{local(rec,'0');librarySignature116='';render()});
 render();poll();timer=setInterval(poll,5000);window.addEventListener('pagehide',()=>clearInterval(timer));window.addEventListener('pageshow',e=>{if(e.persisted){clearInterval(timer);poll();timer=setInterval(poll,5000)}});
})();
