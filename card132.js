/* Mobile UI only: work with the existing authorized per-player game responses. */
(()=>{
const $=id=>document.getElementById(id),el=(tag,id,cls)=>{const e=document.createElement(tag);if(id)e.id=id;if(cls)e.className=cls;return e};
const button=(id,label,fn)=>{const e=el('button',id);e.type='button';e.textContent=label;e.onclick=fn;return e};
const dialog=el('dialog','card132Dialog');dialog.setAttribute('aria-labelledby','card132Title');
const title=el('h2','card132Title'),message=el('p','card132Message'),content=el('div','card132Content'),buttons=el('div','card132Buttons');
const cancel=button('card132Cancel','取消',()=>close()),yes=button('card132Yes','確認',()=>commit());
buttons.append(cancel,yes);dialog.append(title,message,content,buttons);document.body.append(dialog);
let modal=null,game='',room=null,key='',tbDraft=null,tbSending=false,savedTop=0,savedStage='',tbPhase='';
function close(){modal=null;if(dialog.open)dialog.close();content.replaceChildren()}
dialog.addEventListener('cancel',e=>{e.preventDefault();close()});dialog.addEventListener('close',()=>{if(!dialog.open){modal=null;content.replaceChildren()}});
function validate(){if(modal&&!modal.guard()){close();window.pwInvalid?.('狀態已更新，請重新選擇')}}
function open(opts){
 if(!opts.guard())return;if(dialog.open)close();modal=opts;title.textContent=opts.title;message.textContent=opts.message||'';message.hidden=!opts.message;content.replaceChildren();
 cancel.textContent=opts.send?'取消':'關閉';yes.hidden=!opts.send;yes.disabled=false;yes.textContent=opts.label||'確認';
 opts.build?.(content);dialog.showModal();cancel.focus();
}
function commit(){const q=modal;if(!q||!q.send)return;if(!q.guard()){close();window.pwInvalid?.('狀態已更新，請重新選擇');return}const v=q.value?.();if(q.value&&v===undefined)return;close();q.send(v)}
function ask(o){open(o)}
// Shared placement dialog, independent of the mobile-only game shell.
const insertDialog=el('dialog','catInsertDialog');
insertDialog.setAttribute('aria-labelledby','catInsertTitle');
const insertTitle=el('h2','catInsertTitle');insertTitle.textContent='拆除成功 · 放回炸彈';
const insertMsg=el('p','catInsertMessage');
const insertChoices=el('div','catInsertChoices'),insertRange=el('input','catInsertRange');
const insertCaption=el('div','catInsertCaption'),insertBounds=el('div','catInsertBounds');
const insertActions=el('div','catInsertActions');
const insertCancel=button('catInsertCancel','稍後選擇',()=>closeInsert());
const insertYes=button('catInsertConfirm','確認放回',commitInsert);
insertActions.append(insertCancel,insertYes);insertRange.type='range';insertRange.min='0';insertRange.step='1';insertRange.setAttribute('aria-label','自訂放回位置');
insertCaption.setAttribute('aria-live','polite');
insertDialog.append(insertTitle,insertMsg,insertChoices,insertRange,insertBounds,insertCaption,insertActions);
document.body.append(insertDialog);
let insertState=null;
function closeInsert(){insertState=null;if(insertDialog.open)insertDialog.close()}
insertDialog.addEventListener('cancel',e=>{e.preventDefault();closeInsert()});
function validateInsert(){if(insertState&&!insertState.guard())closeInsert()}
function pickInsert(position){
 const q=insertState;if(!q)return;
 const n=Number(position);
 if(!Number.isInteger(n)||n<0||n>q.max)return;
 q.position=n;insertRange.value=String(n);
 for(const item of insertChoices.querySelectorAll('button')){const chosen=Number(item.dataset.position)===n;item.setAttribute('aria-pressed',String(chosen));item.classList.toggle('chosen',chosen)}
 const gap=q.max-n;
 insertCaption.textContent=q.max===0?'目前是空牌堆，將放回唯一位置。':n===q.max?'牌頂 · 下一張就是這張牌':n===0?'牌底 · 最下方':('自訂位置 · 前方有 '+gap+' 張牌');
 insertYes.disabled=false;
}
insertRange.oninput=()=>pickInsert(insertRange.value);
function commitInsert(){
 const q=insertState;if(!q||q.position===null)return;
 if(!q.guard()){closeInsert();window.pwInvalid?.('遊戲狀態已變更，請重新同步');return}
 const n=q.position;closeInsert();q.send(n);
}
function insert(o){
 if(!o.guard()||!Number.isSafeInteger(o.max)||o.max<0)return;
 if(insertDialog.open){if(insertState?.guard())return;closeInsert()}
 insertState={...o,position:null};
 insertMsg.textContent='選擇放回牌堆的位置，只有你看得到這個選擇。目前牌堆有 '+o.max+' 張牌。';
 insertChoices.replaceChildren();
 const add=(title,description,position)=>{
  const b=button(null,'',()=>pickInsert(position));b.dataset.position=String(position);b.setAttribute('aria-pressed','false');
  const heading=el('strong');heading.textContent=title;const info=el('span');info.textContent=description;b.append(heading,info);insertChoices.append(b);
 };
 if(o.max===0)add('空牌堆','唯一位置',0);
 else{add('牌頂','下一張抽取',o.max);if(o.max>1)add('牌堆中間','大約一半深度',Math.round(o.max/2));add('牌底','最下方',0)}
 insertRange.max=String(o.max);insertRange.value=String(Math.round(o.max/2));insertRange.hidden=o.max<=1;
 insertBounds.hidden=o.max<=1;insertBounds.replaceChildren();
 for(const label of ['牌底','牌頂']){const span=el('span');span.textContent=label;insertBounds.append(span)}
 insertCaption.textContent='請選擇位置，再按確認。';insertYes.disabled=true;
 if(o.max===0)pickInsert(0);
 insertDialog.showModal();insertChoices.querySelector('button')?.focus();
}
const catState=()=>window.partyCatsGame?.mobileState132?.();
function catPreview(){
 const a=catState();if(!a?.card||a.selected<0)return;const i=a.selected,c=a.card,stamp=a.context;
 open({title:a.name||'手牌',message:a.description,guard:()=>game==='cats'&&catState()?.context===stamp&&catState()?.selected===i,build(root){
  const card=$('cgCenter')?.querySelector('[data-cat-index="'+i+'"] img');if(card){const img=el('img','cat132Preview');img.src=card.getAttribute('src');img.alt=card.alt;root.append(img)}
 }})
}
function catTargets(){
 const a=catState();if(!a?.needsTarget||!a.targets.length)return;const stamp=a.context,i=a.selected;
 open({title:'選擇目標玩家',message:'只顯示仍存活且有手牌的其他玩家。',guard:()=>game==='cats'&&catState()?.context===stamp&&catState()?.selected===i,build(root){
  const list=el('div',null,'card132TargetList');for(const p of a.targets){const b=button(null,p.name+' · '+p.count+' 張',()=>{if(!modal?.guard())return;close();window.partyCatsGame.pick(a.room.players.findIndex(q=>q.id===p.id))});b.dataset.targetId=p.id;list.append(b)}root.append(list)
 }})
}
function decorateCats(){
 if(game!=='cats'||!document.body.classList.contains('card132'))return;
 const a=catState(),center=$('cgCenter'),dock=center?.querySelector('.catDockR');if(!a?.room||!dock)return;
 let ctl=$('cat132Controls');if(!ctl){ctl=el('div','cat132Controls');ctl.append(button('cat132View','查看卡牌',catPreview),button('cat132Target','選擇目標',catTargets),button('cat132Clear','取消選取',()=>window.partyCatsGame.clear132()));dock.querySelector('.pwCardHand').after(ctl)}
 const hint=dock.querySelector('.catTargetHint'),r=a.room,me=r.players.find(p=>p.id===r.me),mine=r.pending?.id===r.me;
 if(hint){
  hint.textContent=a.sending?'送出中…':me?.dead?'已淘汰 · 你仍可觀戰':mine?(r.pending.type==='insert'?'請放回炸彈':a.selected>=0?'交出：'+a.name:'選擇要交出的手牌'):r.pending?'等待其他玩家指定操作':a.selected>=0?(a.name+(a.needsTarget?' · '+(r.players.find(p=>p.id===a.target)?.name||'請選目標'):'')):(r.turn===r.me?'輪到你 · 點選或連點兩下出牌':'等待其他玩家 · 可查看手牌');
  hint.setAttribute('role','status')
 }
 $('cat132View').disabled=a.selected<0||a.sending;$('cat132Clear').disabled=a.selected<0||a.sending;$('cat132Target').hidden=!a.needsTarget||!!r.pending;$('cat132Target').disabled=!a.targets.length||a.sending;
 for(const b of dock.querySelectorAll('.catActionsR button')){
  if(b.textContent==='使用選取卡牌'){b.hidden=!!mine;b.disabled=!!a.blockedPlay||a.sending}
  else if(b.textContent==='抽牌'){b.hidden=!!mine;b.disabled=!!a.blockedDraw||a.sending}
  else if(b.textContent==='交出選取手牌'){b.disabled=a.selected<0||a.sending}
  else if(b.textContent==='放回炸彈'){b.disabled=a.sending}
  else if(b.textContent==='提前結束')b.hidden=true;
 }
 for(const b of center.querySelectorAll('.catPile.catBack'))b.disabled=!!a.blockedDraw||a.sending;
 center.dataset.cat132Pending=mine?r.pending.type:'';
}
function clearCats(){const center=$('cgCenter');$('cat132Controls')?.remove();if(!center)return;delete center.dataset.cat132Pending;for(const b of center.querySelectorAll('.catActionsR button,.catPile.catBack')){b.hidden=false;b.disabled=false}}
const tbState=()=>window.tbState132?.();
function tbCtx(r){const g=r?.tb;return g?JSON.stringify([r.code,r.me,r.phase,g.round,g.rev,g.phase,g.turn,g.counts,g.winner]):''}
function inspectCtx(r){const g=r?.tb;return g?JSON.stringify([r.code,r.me,r.phase,g.round,g.phase,g.seen,g.private,g.winner]):''}
function inspect(r){
 const k=inspectCtx(r);if(tbSending||r.tb?.seen||r.tb?.phase!=='inspect')return;
 ask({title:'確認並洗混',message:'確認後，你將無法再次查看本輪線路內容。',guard:()=>game==='timebomb'&&inspectCtx(tbState())===k,label:'確認洗混',send:async()=>{
  const now=tbState();if(inspectCtx(now)!==k)return;const ctx=tbCtx(now);tbSending=true;paintTB();
  try{await window.submit132('tb_inspect',{rev:now.tb.rev},()=>game==='timebomb'&&tbCtx(tbState())===ctx)}finally{tbSending=false;paintTB()}
 }})
}
function validCut(q,r){const g=r?.tb;return !!(q&&g&&r.phase==='playing'&&g.phase==='cut'&&g.turn===g.me&&q.target!==g.me&&q.target>=0&&q.target<g.counts.length&&q.index>=0&&q.index<g.counts[q.target]&&q.key===tbCtx(r))}
function cut(r,j,k){if(game!=='timebomb'||tbSending)return;const q={key:tbCtx(r),target:j,index:k};if(!validCut(q,tbState()))return;tbDraft=q;paintTB()}
async function commitCut(){
 const q=tbDraft,r=tbState();if(tbSending||!validCut(q,r)){tbDraft=null;paintTB();return}
 tbSending=true;paintTB();try{const ok=await window.submit132('tb_cut',{rev:r.tb.rev,target:q.target,index:q.index},()=>game==='timebomb'&&validCut(q,tbState()));if(ok)tbDraft=null}finally{tbSending=false;paintTB()}
}
function paintTB(){
 const r=tbState(),g=r?.tb,root=$('tbRoom');if(game!=='timebomb'||!g||!root||!$('tb132Dock'))return;
 if(tbDraft&&!validCut(tbDraft,r))tbDraft=null;
 root.dataset.tb132Phase=g.phase;root.dataset.tb132Seen=String(g.seen);const ins=g.phase==='inspect'&&!g.seen,turn=g.phase==='cut'&&g.turn===g.me;
 let msg=g.winner?'本局已結束':ins?'確認你本輪的線路':g.phase==='inspect'?'等待其他人確認線路':tbDraft?r.players[tbDraft.target].name+' · 第 '+(tbDraft.index+1)+' 張線路':turn?'輪到你 · 選擇他人線路':'等待持鉗玩家';
 $('tb132Selection').textContent=tbSending?'送出中…':msg;
 $('tb132InspectBtn').hidden=!ins;$('tb132InspectBtn').disabled=tbSending;
 $('tb132Confirm').hidden=g.phase!=='cut';$('tb132Confirm').disabled=tbSending||!validCut(tbDraft,r);$('tb132Cancel').hidden=g.phase!=='cut';$('tb132Cancel').disabled=tbSending||!tbDraft;
 for(const b of root.querySelectorAll('[data-tb-target]')){const selected=tbDraft&&+b.dataset.tbTarget===tbDraft.target&&+b.dataset.tbIndex===tbDraft.index;b.classList.toggle('tb132Selected',!!selected);b.setAttribute('aria-pressed',String(!!selected));b.disabled=tbSending||!turn||+b.dataset.tbTarget===g.me}
}
function beforeTBRender(r){const stage=$('tb132Stage');if(stage){savedTop=stage.scrollTop;savedStage=tbPhase}}
function privatePreview(face,r){
 const k=inspectCtx(r),name=face.textContent;
 open({title:name,message:'本輪私人線路 · 尚未洗混',guard:()=>game==='timebomb'&&inspectCtx(tbState())===k,build(c){const img=el('div','tb132Preview');img.style.backgroundImage=getComputedStyle(face).backgroundImage;img.setAttribute('role','img');img.setAttribute('aria-label',name);c.append(img)}})
}
function mountTB(r){
 const root=$('tbRoom');if(!root?.querySelector('.tbGrid'))return;
 const g=r.tb,phase=r.code+':'+g.round+':'+g.phase;
 if(!$('tb132Stage')){
  const stage=el('div','tb132Stage'),dock=el('div','tb132Dock'),sel=el('div','tb132Selection');sel.setAttribute('role','status');
  const heads=Array.from(root.children).filter(e=>e.tagName==='H3'||e.classList.contains('tbPrivate')||e.classList.contains('tbGrid'));
  const marker=heads[0];marker.before(stage);stage.append(...heads);
  const confirm=button('tb132Confirm','確認剪線',commitCut),cancel=button('tb132Cancel','取消選取',()=>{tbDraft=null;paintTB()}),inspectBtn=button('tb132InspectBtn','確認並洗混',()=>inspect(tbState()));
  dock.append(sel,cancel,confirm,inspectBtn);stage.after(dock);
  const roster=el('div','tb132Roster');root.append(roster);
  for(const face of stage.querySelectorAll('.tbPrivate .tbFace')){face.setAttribute('role','button');face.tabIndex=0;face.setAttribute('aria-label','查看 '+face.textContent);face.onclick=()=>privatePreview(face,r);face.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();face.click()}}}
  if(savedStage===phase)stage.scrollTop=savedTop;
 }
 const roster=$('tb132Roster'),sig=JSON.stringify([r.players.map(p=>[p.id,p.name,p.online]),g.turn,g.counts,g.roles,g.winner]);
 if(roster.dataset.sig!==sig){roster.dataset.sig=sig;roster.replaceChildren();for(const [j,p] of r.players.entries()){const row=el('div',null,'tb132RosterRow');row.classList.toggle('active',j===g.turn&&!g.winner);const b=el('strong');b.textContent=p.name+(p.id===r.me?'（你）':'');const small=el('span');small.textContent=(p.online?'在線上':'離線')+' · '+g.counts[j]+' 張'+(j===g.turn&&!g.winner?' · 持鉗':'');row.append(b,small);roster.append(row)}}
 if(tbPhase&&phase!==tbPhase){tbDraft=null;if(g.phase==='inspect'&&!g.seen)$('pw129Tab_game')?.click()}
 tbPhase=phase;paintTB()
}
function clearTB(){
 const root=$('tbRoom'),stage=$('tb132Stage');if(stage){stage.before(...stage.childNodes);stage.remove();const identity=root?.querySelector('.tbIdentityDock'),priv=root?.querySelector('.tbPrivate');if(identity&&priv)priv.before(identity)}
 $('tb132Dock')?.remove();$('tb132Roster')?.remove();if(root){delete root.dataset.tb132Phase;delete root.dataset.tb132Seen;for(const b of root.querySelectorAll('.tb132Selected')){b.classList.remove('tb132Selected');b.removeAttribute('aria-pressed')}for(const b of root.querySelectorAll('.tbPrivate .tbFace')){b.onclick=null;b.onkeydown=null;b.removeAttribute('tabindex');b.removeAttribute('role');b.removeAttribute('aria-label')}}
 tbDraft=null;tbPhase='';savedTop=0;savedStage=''
}
function sync(r){
 validateInsert();
 const k=r?r.game+'#'+r.code:'';
 if(!r||key!==k){close();if(game==='cats')clearCats();if(game==='timebomb')clearTB();game='';room=null;key='';document.body.classList.remove('card132')}
 if(!r)return;key=k;game=r.game;room=r;document.body.classList.add('card132');validate();
 if(game==='cats')decorateCats();else if(r.tb)mountTB(r)
}
window.PWCard132={sync,tab(){},ask,insert,validateInsert,decorateCats,beforeTBRender,inspect,cut};
})();
