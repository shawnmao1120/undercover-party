/* Moonshadow waiting-room adapter. Loaded by lobby; no media or DOM changes for other games. */
(()=>{
 let latest=null,panel=null,loading=null,moderationKey='',act=null;
 function mount(){
  if(panel)return;
  panel=document.createElement('section');panel.id='wolfLobbyVoiceJ';panel.className='wolf-lobby-voice-j';panel.hidden=true;
  panel.innerHTML='<details open><summary>狼人殺語音</summary><p id="voiceStatusH" role="status">語音未啟用</p><div class="wolf-lobby-controls-j"><button type="button" id="voiceEnableH" disabled>啟用語音</button><button type="button" id="voiceMicH" disabled>麥克風關</button><button type="button" id="voiceListenH">恢復聆聽</button></div><label>發話模式 <select id="voiceModeJ"><option value="toggle">點擊開關</option><option value="hold">按住發話（V 鍵）</option></select></label><label>語音總音量 <input id="voiceMasterJ" type="range" min="0" max="1" step=".05" value="1"></label><button type="button" id="voiceTestI">測試麥克風（僅自己）</button><div class="voice-i-meter"><span id="voiceMeterI"></span></div><small id="voiceTestStatusI">測試不會傳送聲音</small><div id="voicePeerListH"></div><div id="wolfModerationJ"></div><small>預設關麥；開局會中斷等待房語音，進入遊戲後需重新啟用。使用直連與 Google STUN，可能向連線玩家揭露網路位址。</small><div hidden><button id="voiceEnableModalH"></button><button id="voiceMicModalH"></button><button id="voiceListenModalH"></button><button id="voiceNarratorH"></button><span id="voiceStatusModalH"></span></div><div id="voiceAudioH" aria-hidden="true"></div></details>';
  document.getElementById('ready8').before(panel);
  const st=document.createElement('style');st.textContent='.wolf-lobby-voice-j{margin:8px 0;padding:10px;border:1px solid #a3c6b978;border-radius:10px;background:#071e30;color:#e9f6ff}.wolf-lobby-voice-j[hidden]{display:none!important}.wolf-lobby-voice-j summary{cursor:pointer;font-weight:bold;color:#c7f5dc}.wolf-lobby-voice-j label,.wolf-lobby-controls-j{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:5px 0}.wolf-lobby-voice-j label input,.wolf-lobby-voice-j label select{flex:1;min-width:0;accent-color:#53d7a0}.wolf-lobby-voice-j button{min-height:38px}#wolfLobbyVoiceJ #voiceMicH{touch-action:none;user-select:none;-webkit-user-select:none}.wolf-lobby-voice-j small{font-size:12px;color:#c0d6de}.wolf-lobby-voice-j .voice-i-meter{height:7px;background:#183a4b;border-radius:5px;overflow:hidden;margin:5px 0}.wolf-lobby-voice-j .voice-i-meter span{display:block;width:0;height:100%;background:#52e0a3}.wolf-lobby-voice-j .voice-peer-h{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px;padding:6px 0;border-bottom:1px solid #426474}.wolf-lobby-voice-j .voice-peer-h input{min-width:0;width:100%}.voice-i-speaking{outline:3px solid #52e0a3!important;outline-offset:1px}.wolf-lobby-voice-j #wolfModerationJ{display:flex;gap:5px;flex-wrap:wrap;margin-top:5px}.wolf-lobby-voice-j #wolfModerationJ:empty{display:none}@media(max-width:820px){.wolf-lobby-voice-j button{min-height:44px}.wolf-lobby-voice-j .wolf-lobby-controls-j button{flex:1;white-space:normal}}';document.head.append(st);
 }
 function sync(){
  if(!latest||!window.WolfVoice)return;
  const r=latest;window.WolfVoice.observe(r,{code:r.code,token:r.token});
 }
 function moderation(){
  if(!panel||!latest)return;let r=latest,v=r.voiceLobby,area=document.getElementById('wolfModerationJ');
  const key=JSON.stringify([r.host,v.match_id,v.muteAll,v.muted,r.players.map(p=>[p.id,p.name,p.bot])]);
  if(key===moderationKey)return;moderationKey=key;area.replaceChildren();if(!r.host)return;
  let title=document.createElement('strong');title.textContent='房主語音管理';title.style.flexBasis='100%';area.append(title);
  function button(target,muted,label){let b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=async()=>{if(!latest||latest.voiceLobby.match_id!==v.match_id||!latest.host)return;b.disabled=true;try{await act?.('werewolf#'+latest.code,'wolf_voice_moderate',{match_id:v.match_id,target,muted})}finally{b.disabled=false}};area.append(b)}
  button('all',!v.muteAll,v.muteAll?'解除全房靜音':'靜音所有其他人');
  for(let p of r.players)if(!p.bot&&p.id!==r.me){let muted=v.muted.includes(p.id);button(p.id,!muted,(muted?'解除 ':'靜音 ')+p.name)}
 }
 function update(r,send){
  if(!r||r.game!=='werewolf'||r.phase!=='lobby'||!r.voiceLobby||!r.token){close();return}
  latest=r;act=send;mount();panel.hidden=false;moderation();
  if(window.WolfVoice){sync();return}
  if(!loading){let script=document.createElement('script');script.src='/werewolf/voice.js?v=1112final';loading=script;script.onload=()=>{loading=null;if(latest)sync();else window.WolfVoice?.forget()};script.onerror=()=>{loading=null;script.remove();if(latest)document.getElementById('voiceStatusH').textContent='語音載入失敗，等待重新同步'};document.head.append(script)}
 }
 function close(){if(!latest)return;latest=null;act=null;moderationKey='';window.WolfVoice?.forget();if(panel)panel.hidden=true}
 window.WolfLobbyVoice={update,close};
})();
