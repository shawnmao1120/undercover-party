/* Responsive in-game shell for the existing social games. No new game actions. */
(()=>{
 const chessGames=['gomoku','go','xiangqi','chess','reversi'];
 const $=id=>document.getElementById(id),media=matchMedia('(max-width:820px), (max-width:1000px) and (max-height:540px) and (pointer:coarse)');
 const nav=document.createElement('nav');nav.id='pw129Tabs';nav.hidden=true;nav.setAttribute('aria-label','遊戲頁面');
 const menu=document.createElement('button');menu.id='pw129Menu';menu.type='button';menu.textContent='更多';menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-controls','pw18Tools');menu.hidden=true;
 $('pw18Tools').before(menu);document.querySelector('main').append(nav);
 let state=null,key='',phase='',tab='game',menuOpen=false;
 // Avalon owns one browser-local audio preference and one sound engine.
 // Use only public phase/result changes, never secret roles or mission votes.
 const avSound372=(()=>{
  const storageKey='party372.avSound';let on=true,ctx=null,prior=null;const voices=new Set();
  try{on=localStorage.getItem(storageKey)!=='0'}catch{}
  function stop(){for(const voice of voices){try{voice.stop()}catch{}}voices.clear()}
  async function unlock(){
   if(!on||!prior||document.hidden)return;
   try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;ctx ||= new Audio();if(ctx.state==='suspended')await ctx.resume()}catch{}
  }
  function play(kind){
   if(!on||!prior||document.hidden||ctx?.state!=='running')return;
   const pitches={cue:[440,554],phase:[392,523],success:[392,523,659],failure:[330,262,196],end:[392,494,587,659]};
   const notes=pitches[kind]||pitches.phase;
   try{const now=ctx.currentTime;notes.forEach((hz,i)=>{
    const o=ctx.createOscillator(),g=ctx.createGain(),t=now+i*.12;
    o.type='triangle';o.frequency.value=hz;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.055,t+.025);g.gain.exponentialRampToValueAtTime(.001,t+.18);
    o.connect(g);g.connect(ctx.destination);voices.add(o);o.onended=()=>{voices.delete(o);o.disconnect();g.disconnect()};o.start(t);o.stop(t+.2)
   })}catch{}
  }
  function paint(){document.dispatchEvent(new Event('pwAvalonSound372'))}
  function toggle(){
   on=!on;try{localStorage.setItem(storageKey,on?'1':'0')}catch{}
   if(!on)stop();else void unlock().then(()=>play('cue'));paint()
  }
  function sync(r){
   if(!r){if(prior)stop();prior=null;return}
   const n={code:r.code,round:r.roundId,phase:r.phase,length:r.results?.length||0,last:r.results?.at(-1)?.success};
   const old=prior;prior=n;
   if(!old||old.code!==n.code||old.round!==n.round)return;
   if(n.phase==='end'&&old.phase!=='end')play('end');
   else if(n.length>old.length)play(n.last?'success':'failure');
   else if(n.phase!==old.phase)play('phase')
  }
  document.addEventListener('pointerdown',unlock,{passive:true});document.addEventListener('keydown',unlock);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  window.addEventListener('storage',e=>{if(e.key===storageKey){on=e.newValue!=='0';if(!on)stop();paint()}});
  return {enabled:()=>on,toggle,sync}
 })();
 window.PWAvalonSound372=avSound372;
 function button(id,label){let b=document.createElement('button');b.type='button';b.id='pw129Tab_'+id;b.textContent=label;b.dataset.tab=id;b.onclick=()=>select(id);nav.append(b);return b}
 const game=button('game','遊戲'),role=button('role','身分'),log=button('log','紀錄'),info=button('info','玩家資訊');role.hidden=true;
 const avQuick=document.createElement('div');avQuick.id='av372Quick';avQuick.hidden=true;avQuick.setAttribute('role','group');avQuick.setAttribute('aria-label','房間操作');
 const avSound=document.createElement('button');avSound.type='button';avSound.id='av372Sound';avSound.onclick=()=>avSound372.toggle();
 const avLeave=document.createElement('button');avLeave.type='button';avLeave.id='av372Leave';avLeave.textContent='離開房間';avLeave.onclick=()=>{if(state?.game==='avalon')$('pw18Leave').click()};
 avQuick.append(avSound,avLeave);nav.append(avQuick);
 function paintAvSound(){const on=avSound372.enabled();avSound.textContent=on?'音效：開啟':'音效：關閉';avSound.setAttribute('aria-pressed',String(on))}
 document.addEventListener('pwAvalonSound372',paintAvSound);paintAvSound();
 function select(next){if(['cats','timebomb','mine','ra','whitechapel'].includes(state?.game)&&next==='log'&&document.body.classList.contains('chat18'))$('pw18InfoTab').click();if(chessGames.includes(state?.game)&&next==='log'&&document.body.classList.contains('chat18'))$('pw18InfoTab').click();if(state?.game==='avalon'&&['role','log'].includes(next)&&document.body.classList.contains('chat18'))$('pw18InfoTab').click();tab=next;document.body.dataset.pw129Tab=next;window.PWChess131?.tab(next);window.PWCard132?.tab(next);window.PWBoard133?.tab(next);window.PWWcShell134?.tab(next);for(const b of nav.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===next));if(next==='info'&&$('pw18Chat').hidden)$('rankDetails').open=true;if(state?.game==='avalon'&&next==='log'){const side=$('avSideExtra');if(side&&!side.querySelector('details[data-av-panel130=log][open]'))side.querySelector('details[data-av-panel130=log]')?.setAttribute('open','')}}
 function closeMenu(){menuOpen=false;menu.setAttribute('aria-expanded','false');document.body.classList.remove('pw129MenuOpen')}
 menu.onclick=()=>{menuOpen=!menuOpen;menu.setAttribute('aria-expanded',String(menuOpen));document.body.classList.toggle('pw129MenuOpen',menuOpen)};
 $('pw18Tools').addEventListener('click',e=>{if(e.target.closest('button:not(:disabled)'))closeMenu()});
 document.addEventListener('pointerdown',e=>{if(menuOpen&&!e.target.closest('#pw129Menu,#pw18Tools'))closeMenu()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menuOpen){closeMenu();menu.focus()}});
 function viewport(){
  if(!document.body.classList.contains('pw129'))return;
  const v=window.visualViewport;
  const h=v&&v.scale===1?Math.min(innerHeight,v.height):innerHeight;
  document.body.style.setProperty('--pw129-vh',Math.round(h)+'px');
  if(state?.game==='avalon'&&v&&Math.abs(v.scale-1)<.02)document.body.style.setProperty('--av372Top',Math.max(0,Math.round(v.offsetTop))+'px');else document.body.style.removeProperty('--av372Top');
 }
 function headHeight(){if(document.body.classList.contains('pw129')){const h=$('ucHeader').getBoundingClientRect().height;document.body.style.setProperty('--pw129-uc-head',Math.ceil(h+6)+'px')}}
 if(window.ResizeObserver)new ResizeObserver(headHeight).observe($('ucHeader'));
 let avSavedTop=0,avSavedPhase='',avConfirmKey='',avConfirmSend=null;
 function avContext(r){return r?JSON.stringify([r.code,r.roundId,r.phase,r.leader,r.results?.length,r.rejects,r.lakeHolder,r.me]):''}
 const confirm=document.createElement('dialog');confirm.id='avConfirm130';confirm.setAttribute('aria-labelledby','avConfirmTitle130');
 confirm.innerHTML='<h2 id="avConfirmTitle130">確認操作</h2><p id="avConfirmText130"></p><div class="av130ConfirmBtns"><button id="avConfirmCancel130" type="button">取消</button><button id="avConfirmYes130" type="button">確認</button></div>';document.body.append(confirm);
 function closeAvConfirm(){avConfirmKey='';avConfirmSend=null;if(confirm.open)confirm.close()}
 $('avConfirmCancel130').onclick=closeAvConfirm;
 $('avConfirmYes130').onclick=()=>{const send=avConfirmSend,k=avConfirmKey;closeAvConfirm();if(k&&k===avContext(state))send?.();else window.pwInvalid?.('遊戲狀態已變更，請重新確認操作')};
 confirm.addEventListener('cancel',closeAvConfirm);
 function stageAvalon(on){
  const root=$('avalon');if(!root)return;
  let scroll=root.querySelector(':scope>.av130Scroll');
  if(!on){if(scroll){const panel=scroll.querySelector(':scope>.av-team-panel'),table=scroll.querySelector(':scope>.av-table');if(panel&&table)table.after(panel);scroll.replaceWith(...scroll.childNodes)}return}
  if(!scroll){
   const children=[...root.children].filter(n=>!n.classList.contains('av-actions'));
   if(!children.length)return;
   scroll=document.createElement('div');scroll.className='av130Scroll';root.prepend(scroll);scroll.append(...children);
   const panel=scroll.querySelector(':scope>.av-team-panel'),table=scroll.querySelector(':scope>.av-table');if(panel&&table)table.before(panel);
   scroll.scrollTop=avSavedPhase===state.phase?avSavedTop:0;
  }
  if(avSavedPhase!==state.phase){scroll.scrollTop=0;avSavedPhase=state.phase;avSavedTop=0}
 }
 function apply(){
  const on=!!state&&media.matches,avMobile=on&&state.game==='avalon';
  document.body.classList.toggle('pw129',on);document.documentElement.classList.toggle('av372Mobile',!!avMobile);
  avQuick.hidden=!avMobile;nav.hidden=menu.hidden=!on;
  if(!on){window.PWCard132?.sync(null);window.PWBoard133?.sync(null);window.PWWcShell134?.sync(null);window.PWChess131?.sync(null);stageAvalon(false);closeAvConfirm();delete document.body.dataset.pw129Tab;document.body.style.removeProperty('--pw129-vh');document.body.style.removeProperty('--av372Top');document.body.style.removeProperty('--pw129-uc-head');closeMenu();return}
  const soup=state.game==='soup',av=state.game==='avalon',chess=chessGames.includes(state.game),cats=state.game==='cats',tb=state.game==='timebomb',mine=state.game==='mine',ra=state.game==='ra',wc=state.game==='whitechapel';game.textContent=wc?'地圖':mine?'礦坑':ra?'拍賣':chess?'棋盤':soup?'推理':av?'任務':cats?'手牌':tb?'牌桌':'遊戲';log.hidden=soup;log.textContent=chess?'棋譜':'紀錄';role.hidden=!(av||tb||mine||ra||wc);role.textContent=ra?'收藏':mine?'身分':'身分';info.textContent=chess?'玩家與聊天':av||cats||tb||mine||ra||wc?'玩家':'玩家資訊';stageAvalon(av);window.PWChess131?.sync(chess?state:null);window.PWCard132?.sync(cats||tb?state:null);window.PWBoard133?.sync(mine||ra?state:null);window.PWWcShell134?.sync(wc?state:null);
  if(tab==='log'&&soup||tab==='role'&&!av&&!tb&&!mine&&!ra&&!wc)tab='game';
  if(document.body.dataset.pw129Tab!==tab)select(tab);
  viewport();headHeight();
 }
 window.PWGame129={
 go(t){if(state&&media.matches&&['game','role','log','info'].includes(t))select(t)},
 beforeAvalonRender(r){const scroll=$('avalon').querySelector('.av130Scroll');if(scroll){avSavedTop=scroll.scrollTop;avSavedPhase=state?.phase||r.phase}},
 confirmAvalon(r,label,fn){if(!media.matches)return false;if(state?.game!=='avalon'||avContext(r)!==avContext(state)){window.pwInvalid?.('遊戲狀態已變更，請重新確認操作');return true}if(confirm.open)return true;avConfirmKey=avContext(r);avConfirmSend=fn;$('avConfirmText130').textContent=label;confirm.showModal();$('avConfirmCancel130').focus();return true},
 sync(r,live){
  const next=live&&r&&['undercover','soup','avalon','cats','timebomb','mine','ra','whitechapel',...chessGames].includes(r.game)&&r.phase!=='lobby'?r:null;
  const nextKey=next?next.game+'#'+next.code:'';
  if(nextKey!==key){key=nextKey;tab='game';phase='';avSavedTop=0;avSavedPhase='';closeMenu();closeAvConfirm()}
  if(next&&phase!==next.phase&&['vote','team','approve','mission','lake','assassin','end'].includes(next.phase)){tab='game';closeMenu()}if(avConfirmKey&&avConfirmKey!==avContext(next))closeAvConfirm();
  phase=next?.phase||'';state=next;avSound372.sync(next?.game==='avalon'?next:null);apply();
 }};
 if(media.addEventListener)media.addEventListener('change',apply);else media.addListener(apply);
 window.addEventListener('resize',viewport);window.visualViewport?.addEventListener('resize',viewport);window.visualViewport?.addEventListener('scroll',viewport,{passive:true});
})();
