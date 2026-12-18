/* Achievement progress and title editor. No local unlocks or background polling. */
(()=>{
'use strict';
const el=id=>document.getElementById(id),root=el('profileDialog');
const modes={private:'只有自己',friends:'僅好友',all:'可查看名片的玩家'};
const categories={voyage:'王國旅程',victory:'競技勝利',explore:'遊戲探索',puzzle:'解謎',social:'真人同桌'};
const tiers={bronze:'青銅',silver:'白銀',gold:'黃金'};
let snapshot=null,seq=0,busy=false,saving=false,conflict=false,filter='all';
const element=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
const titleId='pcTitleSelect3710',visId='pcTitleVisibility3710';
const setting=()=>({title:el(titleId).value,visibility:el(visId).value,revision:snapshot?.settings.revision??0});
const dirty=()=>!!snapshot&&(setting().title!==snapshot.settings.title||setting().visibility!==snapshot.settings.visibility);
function valid(r){
 const a=r?.achievements,s=r?.settings;
 if(typeof r?.publicId!=='string'||!/^[0-9a-f]{24}$/.test(r.publicId)||!Array.isArray(a)||a.length!==r.total||a.length>100||
    !s||typeof s.title!=='string'||!Object.hasOwn(modes,s.visibility)||!Number.isSafeInteger(s.revision)||s.revision<0)return false;
 if(a.some(x=>!x||typeof x.id!=='string'||typeof x.title!=='string'||typeof x.description!=='string'||!Object.hasOwn(categories,x.category)||!Object.hasOwn(tiers,x.tier)||!Number.isSafeInteger(x.progress)||!Number.isSafeInteger(x.goal)||x.goal<=0||x.progress<0||x.progress>x.goal||x.unlocked!==(x.progress===x.goal)))return false;
 return new Set(a.map(x=>x.id)).size===a.length&&a.filter(x=>x.unlocked).length===r.unlocked&&(!s.title||a.some(x=>x.id===s.title&&x.unlocked));
}
const titleOf=id=>snapshot?.achievements.find(a=>a.id===id&&a.unlocked)?.title||'';
function status(text,kind=''){el('pcAchStatus3710').textContent=text;el('pcAchStatus3710').dataset.kind=kind}
function paintOverview(){
 const label=titleOf(snapshot?.settings.title);
 el('pcAchOverviewCount3710').textContent=snapshot?snapshot.unlocked+' / '+snapshot.total+' 已解鎖':'尚未讀取成就';
 el('pcAchOverviewTitle3710').textContent=label||'未配戴稱號';
 el('pcAchCardTitle3710').textContent=label||'未配戴稱號';
 el('pcAchCardTitle3710').hidden=!label;
}
function controls(){
 const enabled=!!snapshot&&!busy&&!conflict;
 el(titleId).disabled=el(visId).disabled=!enabled;
 el('pcAchSave3710').disabled=!enabled||!dirty();
 el('pcAchReset3710').disabled=busy||!snapshot||!dirty()&&!conflict;
 el('pcAchReload3710').disabled=busy;
 el('pcAchPreview3710').textContent=titleOf(el(titleId).value)||'未配戴稱號';
 el('pcAchPreviewVisibility3710').textContent=modes[el(visId).value]||'—';
}
function syncChoices(keep=false){
 const draft=setting();
 el(titleId).replaceChildren(new Option('不配戴稱號',''),...(snapshot?.achievements||[]).filter(x=>x.unlocked).map(x=>new Option(x.title,x.id)));
 el(titleId).value=keep&&(!draft.title||titleOf(draft.title))?draft.title:snapshot?.settings.title||'';
 el(visId).value=keep?draft.visibility:snapshot?.settings.visibility||'private';
}
function render(){
 const list=el('pcAchList3710');
 list.replaceChildren();el('pcAchCount3710').textContent=snapshot?snapshot.unlocked+' / '+snapshot.total:'—';
 const overall=el('pcAchProgress3710');overall.max=snapshot?.total||1;overall.value=snapshot?.unlocked||0;
 for(const b of root.querySelectorAll('[data-achfilter3710]'))b.setAttribute('aria-pressed',String(b.dataset.achfilter3710===filter));
 if(!snapshot){list.append(element('p','尚未讀取成就資料。','pcNote'));controls();return}
 const records=snapshot.achievements.filter(x=>filter==='all'||(filter==='unlocked'?x.unlocked:!x.unlocked));
 for(const a of records){
  const card=element('article',undefined,'pcAchCard3710');card.dataset.tier=a.tier;card.dataset.unlocked=String(a.unlocked);
  const top=element('div',undefined,'pcAchTop3710'),badge=element('span',a.unlocked?'✓':'◇','pcAchIcon3710');badge.setAttribute('aria-hidden','true');
  const title=element('div',undefined,'pcAchLabel3710');title.append(element('strong',a.title),element('small',categories[a.category]+' · '+tiers[a.tier]));
  const tag=element('span',a.unlocked?'已解鎖':'未解鎖','pcAchTag3710');top.append(badge,title,tag);
  const bar=element('progress');bar.max=a.goal;bar.value=a.progress;bar.setAttribute('aria-label',a.description);
  const count=element('span',a.progress+' / '+a.goal,'pcAchFraction3710');
  const progress=element('div',undefined,'pcAchTrack3710');progress.append(bar,count);
  card.append(top,element('p',a.description),progress);
  if(a.unlocked){
   const b=element('button',snapshot.settings.title===a.id?'目前配戴':el(titleId).value===a.id?'已選擇':'選擇稱號');
   b.type='button';b.disabled=busy||conflict||el(titleId).value===a.id;
   b.onclick=()=>{if(busy||conflict)return;el(titleId).value=a.id;changed();el(titleId).focus()};card.append(b)
  }
  list.append(card)
 }
 if(!records.length)list.append(element('p',filter==='unlocked'?'完成第一場對局，就能解鎖首個稱號。':'此分類的成就已全部解鎖。','pcNote'));
 controls()
}
function changed(){render();status(dirty()?'尚未儲存稱號設定。':'與已儲存設定相同。')}
function apply(r,keep=false){
 if(!valid(r))throw Error('成就資料格式異常');
 snapshot=r;syncChoices(keep);paintOverview();render()
}
async function load(force=false){
 if(busy||!force&&snapshot)return;
 if(dirty()&&!conflict){status('有未儲存變更，請先儲存或取消。','error');return}
 if(!el('name').value.trim()){status('請先設定暱稱並連線，再重新整理。');return}
 const ticket=++seq;busy=true;render();status('正在讀取已結算的對局成就…');
 try{
  const r=await PW112.post('/api',{action:'profile_achievements',visitor});
  if(ticket!==seq||!root.open)return;
  conflict=false;apply(r);status('成就已同步。','ok')
 }catch(e){if(ticket===seq&&root.open)status(e.message||'讀取成就失敗，請重新整理。','error')}
 finally{if(ticket===seq){busy=false;render()}}
}
async function save(){
 if(!snapshot||busy||conflict||!dirty())return;
 const ticket=++seq,settings=setting();busy=true;saving=true;render();status('儲存稱號中…');
 try{
  const r=await PW112.post('/api',{action:'profile_title_save',visitor,settings});
  if(ticket!==seq||!root.open)return;
  if(r.status==='conflict'){conflict=true;apply(r,true);status('另一分頁已更新稱號；請重新整理或取消變更。','error')}
  else if(r.status==='saved'){apply(r);status('稱號設定已儲存。','ok')}
  else throw Error('儲存結果未確認')
 }catch(e){if(ticket===seq&&root.open)status(e.transport?'儲存結果未確認，請重試相同設定。':e.message||'儲存失敗，請重試。','error')}
 finally{if(ticket===seq){busy=false;saving=false;render()}}
}
function reset(){if(busy||!snapshot)return;conflict=false;syncChoices();render();status('已還原伺服器上的稱號設定。','ok')}
function clear(){seq++;snapshot=null;busy=false;saving=false;conflict=false;filter='all';syncChoices();paintOverview();render();status('尚未讀取')}
function open(){clear();load()}
function tab(){if(!snapshot&&!busy)load();else render()}
function canClose(){
 if(!saving&&!conflict&&!dirty())return true;
 pcTab('achievement');status(saving?'稱號設定處理中，請稍候。':'稱號設定尚未儲存，請儲存或取消。','error');return false
}
function peer(r){
 const b=el('peerTitle3710');b.textContent=typeof r?.title==='string'?r.title:'';b.hidden=!b.textContent
}
el(titleId).addEventListener('change',changed);el(visId).addEventListener('change',changed);
el('pcAchSave3710').onclick=save;el('pcAchReset3710').onclick=reset;el('pcAchReload3710').onclick=()=>load(true);
for(const b of root.querySelectorAll('[data-achfilter3710]'))b.onclick=()=>{filter=b.dataset.achfilter3710;render()};
root.addEventListener('cancel',e=>{if(!e.defaultPrevented&&!canClose())e.preventDefault()});
root.addEventListener('close',clear);
window.pcAchievement3710={open,tab,load,save,reset,canClose,peer};
clear();
})();
