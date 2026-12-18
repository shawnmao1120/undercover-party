/* PARTY WORLD Beta 1.22 — public, read-only, deployment-managed bulletin. */
(()=>{
 'use strict';
 const $=id=>document.getElementById(id), dialog=$('bulletinDialog122');
 if(!dialog)return;
 const cacheKey='party122.bulletin.cache.v377',readKey='party122.bulletin.read';
 const maxAge=7*86400000, labels={important:'重要提醒',update:'版本更新',general:'平台公告'};
 let data=null,synced=0,status='loading',tab='announcements',filter='all',search='',selected='',busy=false,origin=null;
 function get(key){try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}}
 function put(key,val){try{localStorage.setItem(key,JSON.stringify(val))}catch{}}
 function str(x,max){return typeof x==='string'&&x.trim().length>0&&x.length<=max}
 function lines(x,max=12){return Array.isArray(x)&&x.length>0&&x.length<=max&&x.every(y=>str(y,1500))}
 function validate(x){
  if(!x||x.schema!==1||!Array.isArray(x.announcements)||x.announcements.length>60||!Array.isArray(x.releases)||x.releases.length>120)throw Error('格式錯誤');
  const ids=new Set(),versions=new Set();
  for(const a of x.announcements){
   if(!a||typeof a.id!=='string'||!/^[a-z0-9-]{1,80}$/.test(a.id)||ids.has(a.id)||!Number.isInteger(a.revision)||a.revision<1||a.revision>999999||!Object.hasOwn(labels,a.kind)||!str(a.title,120)||!str(a.summary,300)||!str(a.version,80)||typeof a.pinned!=='boolean'||!lines(a.body))throw Error('公告格式錯誤');
   ids.add(a.id);
  }
  for(const r of x.releases){
   if(!r||!str(r.version,80)||versions.has(r.version)||!str(r.title,120)||!lines(r.changes,15))throw Error('版本格式錯誤');versions.add(r.version);
  }
  // Only explicitly published public fields are retained in the UI/cache.
  return {schema:1,announcements:x.announcements.map(({id,revision,kind,version,pinned,title,summary,body})=>({id,revision,kind,version,pinned,title,summary,body})),releases:x.releases.map(({version,title,changes})=>({version,title,changes}))};
 }
 function readMap(){
  const value=get(readKey),out=Object.create(null);
  if(value&&typeof value==='object'&&!Array.isArray(value))for(const [k,v] of Object.entries(value).slice(0,180))if(/^[a-z0-9-]{1,80}$/.test(k)&&Number.isInteger(v)&&v>0)out[k]=v;
  return out;
 }
 let seen=readMap();
 const isRead=a=>(seen[a.id]||0)>=a.revision;
 function mark(items){
  // Merge other tabs first. No server/player identifiers or game data are saved here.
  const current=readMap();
  for(const [k,v] of Object.entries(seen))current[k]=Math.max(v,current[k]||0);
  for(const a of items)current[a.id]=Math.max(current[a.id]||0,a.revision);
  const keep=new Set(data?.announcements.map(a=>a.id)||[]);
  seen=Object.create(null);
  for(const k of keep)if(current[k])seen[k]=current[k];
  put(readKey,seen);renderSummary();
 }
 function elem(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}
 function sorted(){return [...(data?.announcements||[])].sort((a,b)=>Number(b.pinned)-Number(a.pinned))}
 function count(){return (data?.announcements||[]).filter(a=>!isRead(a)).length}
 function renderSummary(){
  const n=count(),b=$('bulletinBadge122'),rb=$('roomBulletin122');
  b.hidden=n===0;b.textContent=n>99?'99+':String(n);
  $('bulletinOpen122').setAttribute('aria-label','平台公告'+(n?'，'+n+' 則未讀':''));
  rb.textContent='公告與更新'+(n?'（'+n+'）':'');
  const a=sorted()[0],t=$('bulletinPreviewTitle122'),s=$('bulletinPreviewText122');
  t.textContent=a?.title||(status==='loading'?'正在同步公告…':status==='error'?'公告暫時無法取得':'目前沒有公告');
  s.textContent=a?((status==='error'?'上次同步 · ':'')+a.summary):'';
  $('bulletinPreview122').disabled=false;
 }
 function syncLabel(){const el=$('bulletinSync122');el.dataset.offline=String(status==='error');
  if(status==='loading')el.textContent='正在同步平台公告…';
  else if(status==='error')el.textContent=data?'公告同步失敗，顯示上次同步內容。':'公告暫時無法取得，請重新同步。';
  else el.textContent='已同步'+(synced?' · '+new Date(synced).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit'}):'');
  $('bulletinRefresh122').disabled=busy;
 }
 function matching(items,build){const kw=search.trim().toLocaleLowerCase();return kw?items.filter(a=>build(a).toLocaleLowerCase().includes(kw)):items}
 function detail(a){
  $('bulletinControls122').hidden=true;$('bulletinList122').hidden=true;const el=$('bulletinDetail122');el.hidden=false;el.replaceChildren();
  const back=elem('button','bulletinBack122','‹ 返回列表');back.type='button';back.onclick=()=>{selected='';render();$('bulletinList122').querySelector('button')?.focus()};
  el.append(back,elem('div','bulletinMeta122',(a.pinned?'置頂 · ':'')+labels[a.kind]+' · '+a.version),elem('h3','bulletinDetailTitle122',a.title));
  for(const p of a.body)el.append(elem('p','',p));
  el.scrollTop=0;
 }
 function render(){
  renderSummary();syncLabel();if(!dialog.open)return;
  for(const b of dialog.querySelectorAll('[data-bulletin-tab]'))b.setAttribute('aria-pressed',String(b.dataset.bulletinTab===tab));
  $('bulletinFilter122').hidden=tab!=='announcements';
  $('bulletinReadAll122').hidden=tab!=='announcements';$('bulletinReadAll122').disabled=!count();
  const chosen=data?.announcements.find(a=>a.id===selected);
  if(tab==='announcements'&&chosen){detail(chosen);return}
  selected='';$('bulletinControls122').hidden=false;$('bulletinDetail122').hidden=true;
  const list=$('bulletinList122');list.hidden=false;list.replaceChildren();
  if(!data){list.append(elem('p','bulletinEmpty122',status==='loading'?'正在讀取…':'暫無可顯示內容'));return}
  if(tab==='announcements'){
   let items=sorted().filter(a=>filter==='all'||filter==='unread'&&!isRead(a)||filter===a.kind);
   items=matching(items,a=>[a.title,a.summary,a.version,labels[a.kind],...a.body].join(' '));
   for(const a of items){
    const b=elem('button','bulletinCard122');b.type='button';b.dataset.id=a.id;b.dataset.unread=String(!isRead(a));
    const top=elem('span','bulletinRow122');top.append(elem('span','bulletinMeta122',(a.pinned?'置頂 · ':'')+labels[a.kind]+' · '+a.version));
    if(!isRead(a))top.append(elem('span','bulletinUnread122','未讀'));
    b.append(top,elem('strong','bulletinTitle122',a.title),elem('span','bulletinSummary122',a.summary));
    b.onclick=()=>{selected=a.id;mark([a]);render();$('bulletinDetail122').querySelector('button')?.focus()};list.append(b);
   }
   if(!items.length)list.append(elem('p','bulletinEmpty122',filter==='unread'&&!search?'沒有未讀公告':'沒有符合條件的公告'));
  }else{
   const items=matching(data.releases,r=>[r.version,r.title,...r.changes].join(' '));
   for(const r of items){
    const d=elem('details','bulletinRelease122');d.dataset.version=r.version;
    const s=elem('summary','bulletinReleaseSummary122');s.append(elem('strong','bulletinVersion122',r.version),elem('span','',r.title));d.append(s);
    const ul=elem('ul','');for(const c of r.changes)ul.append(elem('li','',c));d.append(ul);list.append(d);
   }
   if(!items.length)list.append(elem('p','bulletinEmpty122','沒有符合條件的版本紀錄'));
  }
 }
 async function refresh(){
  if(busy)return;
  busy=true;syncLabel();if(!data){status='loading';render()}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6500);
  try{
   const r=await fetch('/announcements122.json',{cache:'no-store',signal:controller.signal});
   if(!r.ok)throw Error('讀取失敗');const raw=await r.text();if(raw.length>180000)throw Error('公告資料過大');
   const next=validate(JSON.parse(raw)),unchanged=JSON.stringify(next)===JSON.stringify(data);
   data=next;synced=Date.now();status='ok';put(cacheKey,{synced,data});
   // Avoid collapsing open release details or stealing focus on identical polling responses.
   if(!unchanged){if(tab==='announcements'&&selected&&!data.announcements.some(a=>a.id===selected))selected='';render()}
  }catch{status='error';if(!data)render()}
  finally{clearTimeout(timer);busy=false;renderSummary();syncLabel()}
 }
 function open(which='announcements',source=null){
  if(dialog.open)return;
  origin=source;tab=which;filter='all';search='';selected='';$('bulletinSearch122').value='';$('bulletinFilter122').value='all';
  dialog.showModal();render();refresh();
 }
 function close(){if(dialog.open)dialog.close()}
 window.pwBulletin122={open,close};
 $('bulletinOpen122').onclick=e=>open('announcements',e.currentTarget);
 $('bulletinPreview122').onclick=e=>open('announcements',e.currentTarget);
 $('roomBulletin122').onclick=e=>open('announcements',e.currentTarget);
 $('bulletinClose122').onclick=close;
 $('bulletinRefresh122').onclick=refresh;
 $('bulletinReadAll122').onclick=()=>{if(data){mark(data.announcements);render()}};
 $('bulletinFilter122').onchange=e=>{filter=e.target.value;selected='';render()};
 $('bulletinSearch122').oninput=e=>{search=e.target.value;selected='';render()};
 for(const b of dialog.querySelectorAll('[data-bulletin-tab]'))b.onclick=()=>{tab=b.dataset.bulletinTab;filter='all';search='';selected='';$('bulletinFilter122').value='all';$('bulletinSearch122').value='';render()};
 dialog.addEventListener('close',()=>{if(origin?.isConnected&&!origin.hidden)origin.focus();origin=null});
 window.addEventListener('storage',e=>{if(e.key===readKey){seen=readMap();if(dialog.open&&tab==='announcements'&&!selected)render();else renderSummary()}});
 window.addEventListener('online',refresh);
 try{const saved=get(cacheKey);if(saved&&Number.isFinite(saved.synced)&&Date.now()-saved.synced<maxAge&&Date.now()>=saved.synced){data=validate(saved.data);synced=saved.synced;status='error'}}catch{}
 renderSummary();refresh();
 setInterval(()=>{if(!document.hidden&&!window.frameElement?.hidden)refresh()},60000);
})();
