/* Profile card draft lifecycle, scoped to the current guest and dialog. */
(() => {
'use strict';
const el=id=>document.getElementById(id), root=el('profileDialog');
const keys=['bio','favorite','visibility'];
const labels={private:'只有自己',friends:'僅好友',all:'可查看名片的玩家'};
const EMPTY={bio:'',favorite:'',visibility:'private',revision:0};
const validId=id=>typeof id==='string'&&/^[a-f0-9]{24}$/.test(id);
const validCard=c=>!!c&&typeof c.bio==='string'&&Array.from(c.bio).length<=80&&typeof c.favorite==='string'&&(!c.favorite||Object.hasOwn(PW_GAMES,c.favorite))&&Object.hasOwn(labels,c.visibility)&&Number.isSafeInteger(c.revision)&&c.revision>=0;
let saved=null,publicId='',seq=0,busy=false,saving=false,conflict=false;
const inputIds=['pcBio378','pcFavorite378','pcVisibility378'];
const same=(a,b)=>!!a&&!!b&&keys.every(k=>a[k]===b[k]);
function values(){return {bio:el(inputIds[0]).value.trim(),favorite:el(inputIds[1]).value,visibility:el(inputIds[2]).value,revision:saved?.revision??0}}
function dirty(){return !!saved&&!same(values(),saved)}
function msg(text,kind=''){el('pcCardStatus378').textContent=text;el('pcCardStatus378').dataset.kind=kind}
function setFields(c){el(inputIds[0]).value=c.bio;el(inputIds[1]).value=c.favorite;el(inputIds[2]).value=c.visibility}
function controls(){
 const enabled=!!saved&&!busy&&!conflict;
 inputIds.forEach(id=>el(id).disabled=!enabled);
 el('pcCardSave378').disabled=!enabled||!dirty()||!validCard(values());
 el('pcCardReset378').disabled=busy||!saved||(!dirty()&&!conflict);
 el('pcCardReload378').disabled=busy;
 el('pcCardCopy378').disabled=!publicId;
 el('pcOverviewCopy378').disabled=!publicId;
}
function overview(){
 el('pcOverviewBio378').textContent=saved?.bio||(!saved?'尚未讀取名片':'尚未填寫自我介紹');
 el('pcOverviewFavorite378').textContent=saved?.favorite?PW_GAMES[saved.favorite]:'尚未設定';
 el('pcOverviewVisibility378').textContent=saved?labels[saved.visibility]:'—';
 el('pcOverviewId378').value=publicId;
 el('pcCardId378').value=publicId;
}
function preview(){
 const card=values(),face=el('avatar').value;
 el('pcCardCount378').textContent=Array.from(el(inputIds[0]).value).length+' / 80';
 el('pcCardPreviewName378').textContent=el('name').value||'尚未設定暱稱';
 if(el('pcCardPreviewAvatar378').dataset.avatar!==face){el('pcCardPreviewAvatar378').replaceChildren(avatarNode(face));el('pcCardPreviewAvatar378').dataset.avatar=face}
 el('pcCardPreviewBio378').textContent=card.bio||'尚未填寫自我介紹';
 el('pcCardPreviewGame378').textContent=card.favorite?PW_GAMES[card.favorite]:'尚未設定';
 el('pcCardPreviewVisibility378').textContent=labels[card.visibility]||'—';controls();
}
function apply(r,keepDraft=false){
 if(!validId(r?.publicId)||!validCard(r?.card))throw Error('名片資料格式異常');
 publicId=r.publicId;saved={...r.card};
 if(!keepDraft)setFields(saved);
 overview();preview();
}
async function load(force=false){
 if(busy||(!force&&saved))return;
 if(dirty()&&!conflict){msg('尚有未儲存的內容，請先儲存或取消變更。','error');return}
 const n=el('name').value.trim();
 if(!n){msg('請先設定暱稱，才能編輯名片。');controls();return}
 const ticket=++seq;busy=true;controls();msg('讀取玩家名片中…');
 try{
   const result=await PW112.post('/api',{action:'profile_card_settings',visitor});
   if(ticket!==seq||!root.open)return;
   conflict=false;apply(result);msg('名片已同步。','ok');
 }catch(e){if(ticket===seq&&root.open){msg(e.message||'無法讀取名片，請重新讀取。','error')}}
 finally{if(ticket===seq){busy=false;controls()}}
}
async function save(){
 if(busy||conflict||!saved||!dirty()||!validCard(values()))return;
 const ticket=++seq,card=values();busy=true;saving=true;controls();msg('儲存名片中…');
 try{
   const r=await PW112.post('/api',{action:'profile_card_save',visitor,card});
   if(ticket!==seq||!root.open)return;
   if(r.status==='conflict'){conflict=true;apply(r,true);msg('名片已在另一分頁更新。請重新讀取或取消變更，再編輯。','error')}
   else if(r.status==='saved'){apply(r);msg('名片已儲存。','ok')}
   else throw Error('儲存結果未確認');
 }catch(e){if(ticket===seq&&root.open)msg(e.transport?'儲存結果未確認，請重試相同內容。':e.message||'儲存失敗，請重試。','error')}
 finally{if(ticket===seq){busy=false;saving=false;controls()}}
}
function reset(){if(busy||!saved)return;conflict=false;setFields(saved);preview();msg('已還原為伺服器上的名片。','ok')}
function copy(id){
 const field=el(id),value=field.value;
 if(!validId(value))return;
 // Plain public ID only. The private guest credential is never in the DOM.
 field.focus();field.select();field.setSelectionRange(0,value.length);
 const note=el(id==='pcOverviewId378'?'pcOverviewCopyStatus378':'pcCardCopyStatus378');
 if(navigator.clipboard?.writeText){navigator.clipboard.writeText(value).then(()=>note.textContent='已複製公開玩家 ID。',()=>note.textContent='已選取，請使用複製功能。')}
 else{try{note.textContent=document.execCommand('copy')?'已複製公開玩家 ID。':'已選取，請使用複製功能。'}catch{note.textContent='已選取，請使用複製功能。'}}
}
function open(){
 seq++;saved=null;publicId='';busy=false;saving=false;conflict=false;el('pcOverviewCopyStatus378').textContent='';el('pcCardCopyStatus378').textContent='';
 setFields(EMPTY);overview();preview();msg('尚未讀取');load();
}
function tab(){preview();if(!saved&&!busy)load()}
function canClose(){
 if(!saving&&!dirty()&&!conflict)return true;
 pcTab('card');msg(saving?'名片資料處理中，請稍候。':'名片尚未儲存，請儲存或取消變更。','error');return false;
}
function peer(r){
 const box=el('peerCardExtra378');box.hidden=true;el('peerBio378').textContent='';el('peerFavorite378').textContent='';
 if(r&&r.card&&typeof r.card.bio==='string'&&typeof r.card.favorite==='string'){
    if(r.card.bio||Object.hasOwn(PW_GAMES,r.card.favorite)){
      box.hidden=false;el('peerBio378').textContent=r.card.bio||'尚未填寫自我介紹';
      el('peerFavorite378').textContent=PW_GAMES[r.card.favorite]||'尚未設定';
    }
 }
}
el(inputIds[1]).replaceChildren(new Option('尚未設定',''),...Object.entries(PW_GAMES).map(([k,v])=>new Option(v,k)));
inputIds.forEach(id=>el(id).addEventListener(id===inputIds[0]?'input':'change',()=>{
 if(id===inputIds[0]&&Array.from(el(id).value).length>80)el(id).value=Array.from(el(id).value).slice(0,80).join('');
 preview();msg(dirty()?'尚未儲存的名片變更。':'與已儲存名片相同。');
}));
el('pcCardSave378').onclick=save;el('pcCardReset378').onclick=reset;el('pcCardReload378').onclick=()=>load(true);
el('pcCardCopy378').onclick=()=>copy('pcCardId378');el('pcOverviewCopy378').onclick=()=>copy('pcOverviewId378');
el('avatar').addEventListener('change',()=>{if(root.open)preview()});
el('name').addEventListener('change',()=>{if(root.open){preview();if(!saved&&!busy)msg('暱稱已變更；若尚未同步請按重新讀取。')}});
root.addEventListener('cancel',e=>{if(!canClose())e.preventDefault()});
root.addEventListener('close',()=>{seq++;busy=false;saving=false;conflict=false;saved=null;publicId='';setFields(EMPTY);overview();controls()});
window.pcCard378={open,tab,canClose,peer,load,save,reset};
controls();overview();
})();
