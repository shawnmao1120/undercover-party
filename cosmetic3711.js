/* Server-authorized card themes and badges. No polling, game effects, or local unlocks. */
(()=>{
'use strict';
const el=id=>document.getElementById(id),root=el('profileDialog'),
 ids=['ocean','pearl','coral','voyage','jade','mystic','royal','legend'],
 tiers={bronze:'青銅',silver:'白銀',gold:'黃金'},modes=['private','friends','all'];
let snapshot=null,draft=null,busy=false,saving=false,conflict=false,seq=0;
const elem=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
const copy=s=>({...s,badges:[...s.badges]});
const same=(a,b)=>a.theme===b.theme&&a.visibility===b.visibility&&JSON.stringify(a.badges)===JSON.stringify(b.badges);
const dirty=()=>!!snapshot&&!!draft&&!same(draft,snapshot.settings);
const enabled=()=>!!snapshot&&!busy&&!conflict;
const known=(list,id)=>list.some(x=>x.id===id&&x.unlocked);
const goodBadge=b=>b&&typeof b.id==='string'&&/^[a-z_]{1,30}$/.test(b.id)&&typeof b.label==='string'&&Object.hasOwn(tiers,b.tier);
function valid(r){
 const s=r?.settings,t=r?.themes,b=r?.badges;
 return typeof r?.publicId==='string'&&/^[a-f0-9]{24}$/.test(r.publicId)&&
 Array.isArray(t)&&t.length===ids.length&&new Set(t.map(x=>x?.id)).size===ids.length&&
 t.every(x=>x&&ids.includes(x.id)&&typeof x.label==='string'&&typeof x.requirement==='string'&&typeof x.unlocked==='boolean')&&
 Array.isArray(b)&&b.length<=100&&new Set(b.map(x=>x?.id)).size===b.length&&b.every(x=>goodBadge(x)&&typeof x.unlocked==='boolean'&&typeof x.requirement==='string')&&
 s&&known(t,s.theme)&&modes.includes(s.visibility)&&Number.isSafeInteger(s.revision)&&s.revision>=0&&
 Array.isArray(s.badges)&&s.badges.length<=3&&new Set(s.badges).size===s.badges.length&&s.badges.every(id=>known(b,id));
}
function status(msg,kind=''){el('pcCosStatus3711').textContent=msg;el('pcCosStatus3711').dataset.kind=kind}
function skin(id,theme){el(id).dataset.pwskin3711=ids.includes(theme)?theme:'ocean'}
function paintBadges(id,badges){
 const n=el(id);n.replaceChildren();
 for(const b of badges.filter(goodBadge).slice(0,3)){
  const x=elem('span',b.label,'pcCosBadge3711');x.dataset.tier=b.tier;x.title=tiers[b.tier]+'成就徽章';n.append(x)
 }
 n.hidden=!n.children.length
}
const selected=s=>s?.badges.map(id=>snapshot?.badges.find(b=>b.id===id&&b.unlocked)).filter(Boolean)||[];
function saved(){
 for(const [surface,box] of [['pcCosOverview3711','pcCosOverviewBadges3711'],['pcCosCard3711','pcCosCardBadges3711']]){
  skin(surface,snapshot?.settings.theme);paintBadges(box,selected(snapshot?.settings))
 }
}
function preview(){
 skin('pcCosPreview3711',draft?.theme);
 el('pcCosThemeName3711').textContent=snapshot?.themes.find(t=>t.id===draft?.theme)?.label||'海洋王國';
 el('pcCosName3711').textContent=el('name').value.trim()||'尚未設定暱稱';
 const avatar=el('pcCosAvatar3711'),value=el('avatar').value;
 if(avatar.dataset.value!==value){avatar.replaceChildren(avatarNode(value));avatar.dataset.value=value}
 paintBadges('pcCosDraftBadges3711',selected(draft))
}
function choices(){
 const themeList=el('pcCosThemes3711'),badgeList=el('pcCosBadgeChoices3711');
 themeList.replaceChildren();badgeList.replaceChildren();
 for(const t of snapshot?.themes||[]){
  const b=elem('button',undefined,'pcCosTheme3711');b.type='button';b.dataset.pwskin3711=t.id;b.setAttribute('aria-pressed',String(draft.theme===t.id));b.disabled=!enabled()||!t.unlocked;
  b.append(elem('strong',t.label),elem('small',(t.unlocked?'✓ ':'🔒 ')+t.requirement));
  b.onclick=()=>{if(!enabled()||!t.unlocked)return;draft.theme=t.id;changed();focusChoice(themeList,t.id,'pwskin3711')};themeList.append(b)
 }
 for(const a of snapshot?.badges||[]){
  const picked=draft.badges.includes(a.id),b=elem('button',undefined,'pcCosChoice3711');b.type='button';b.dataset.badge3711=a.id;b.dataset.tier=a.tier;b.setAttribute('aria-pressed',String(picked));b.disabled=!enabled()||!a.unlocked||!picked&&draft.badges.length>=3;
  b.append(elem('strong',(picked?'✓ ':a.unlocked?'＋ ':'🔒 ')+a.label),elem('small',a.unlocked?tiers[a.tier]:a.requirement));
  b.onclick=()=>{if(!enabled()||!a.unlocked)return;const i=draft.badges.indexOf(a.id);if(i>=0)draft.badges.splice(i,1);else if(draft.badges.length<3)draft.badges.push(a.id);else return;changed();focusChoice(badgeList,a.id,'badge3711')};badgeList.append(b)
 }
 el('pcCosVisibility3711').value=draft?.visibility||'private';el('pcCosVisibility3711').disabled=!enabled();
 el('pcCosCount3711').textContent=(draft?.badges.length||0)+' / 3';
 el('pcCosSave3711').disabled=!enabled()||!dirty();el('pcCosReset3711').disabled=busy||!snapshot||!dirty()&&!conflict;el('pcCosReload3711').disabled=busy;
 preview()
}
function focusChoice(list,id,key){[...list.children].find(b=>b.dataset[key]===id)?.focus()}
function changed(){choices();status(dirty()?'名片裝飾尚未儲存。':'與已儲存裝飾相同。')}
function apply(r){if(!valid(r))throw Error('名片裝飾資料格式異常');snapshot=r;draft=copy(r.settings);saved();choices()}
async function load(force=false){
 if(busy||!force&&snapshot)return;
 if(dirty()&&!conflict){status('請先儲存或取消裝飾變更。','error');return}
 if(!el('name').value.trim()){status('請先設定暱稱並連線。','error');return}
 const ticket=++seq;busy=true;choices();status('讀取名片裝飾中…');
 try{
  const r=await PW112.post('/api',{action:'profile_cosmetics',visitor});
  if(ticket!==seq||!root.open)return;apply(r);conflict=false;status('名片裝飾已同步。','ok')
 }catch(e){if(ticket===seq&&root.open)status(e.message||'讀取裝飾失敗，請重新整理。','error')}
 finally{if(ticket===seq){busy=false;choices()}}
}
async function save(){
 if(!enabled()||!dirty())return;
 const ticket=++seq,settings=copy(draft);busy=true;saving=true;choices();status('儲存裝飾中…');
 try{
  const r=await PW112.post('/api',{action:'profile_cosmetics_save',visitor,settings});
  if(ticket!==seq||!root.open)return;
  if(r.status==='saved'){apply(r);status('名片裝飾已儲存。','ok')}
  else if(r.status==='conflict'){
   apply(r);conflict=true;
   status('另一分頁已更新裝飾，已載入最新設定。請按取消變更或重新整理，再重新選擇。','error')
  }else throw Error('儲存結果未確認')
 }catch(e){if(ticket===seq&&root.open)status(e.transport?'儲存結果未確認，請重試相同設定。':e.message||'儲存失敗，請重試。','error')}
 finally{if(ticket===seq){busy=false;saving=false;choices()}}
}
function reset(){if(busy||!snapshot)return;draft=copy(snapshot.settings);conflict=false;choices();status('已還原已儲存裝飾。','ok')}
function clear(){seq++;snapshot=null;draft=null;busy=false;saving=false;conflict=false;saved();choices();status('尚未讀取')}
function open(){clear();load()}
function tab(){if(!snapshot&&!busy)load();else choices()}
function go(){pcTab('edit');requestAnimationFrame(()=>{if(root.open)el('pcCosPanel3711').scrollIntoView({block:'start',behavior:'auto'})})}
function canClose(){
 if(!saving&&!conflict&&!dirty())return true;
 go();status(saving?'裝飾儲存中，請稍候。':'請先儲存或取消裝飾變更。','error');return false
}
function peer(r){const c=r?.cosmetics;skin('peerWho120',c?.theme);paintBadges('pcCosPeerBadges3711',Array.isArray(c?.badges)?c.badges:[])}
el('pcCosVisibility3711').addEventListener('change',()=>{if(enabled()&&modes.includes(el('pcCosVisibility3711').value)){draft.visibility=el('pcCosVisibility3711').value;changed()}});
el('avatar').addEventListener('change',preview);el('name').addEventListener('change',preview);
el('pcCosSave3711').onclick=save;el('pcCosReset3711').onclick=reset;el('pcCosReload3711').onclick=()=>load(true);
root.addEventListener('cancel',e=>{if(!e.defaultPrevented&&!canClose())e.preventDefault()});
root.addEventListener('close',clear);
window.pcCosmetic3711={open,tab,go,load,save,reset,canClose,peer};
clear()
})();
