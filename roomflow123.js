/* Shared room actions for the lobby, platform match view, and embedded game service. */
(()=>{
 'use strict';
 if(window.PWRoom123)return;
 const board=new Set(['gomoku','go','xiangqi','chess','reversi']);
 function leaveText(game,phase,{ranked=false,spectator=false}={}){
  if(spectator)return '你將結束觀戰並返回大廳，不影響兩位玩家的對局。';
  if(phase==='lobby'||phase==='end'||phase==='finished')return '你將離開此房間並返回大廳。';
  if(game==='sgs')return '你將離開房間，進行中的對局由電腦接管你的座位。';
  if(game==='timebomb')return '離開後保留席位，可用原瀏覽器及房號重新加入。';
  if(board.has(game)&&ranked)return '排位對局中離開將判負。';
  if(game==='ra'||game==='whitechapel')return '離開將中止目前對局，其他玩家也會受到影響。';
  if(game==='mine'||game==='cats')return '此遊戲進行中不能直接離開，請等待結算或由房主提前結束。';
  return '離開將取消目前對局，其他玩家也會受到影響。';
 }
 function label(game,players,me,host){
  const i=players.findIndex(p=>p.id===me);
  return board.has(game)&&i>=2?'觀戰者':host?'房主':'玩家';
 }
 function manual(code){
  document.getElementById('pw123CopyDialog')?.remove();
  const d=document.createElement('dialog');d.id='pw123CopyDialog';d.className='pwRoomModal123';d.setAttribute('aria-labelledby','pw123CopyTitle');
  const h=document.createElement('h2');h.id='pw123CopyTitle';h.textContent='複製房號';
  const p=document.createElement('p');p.textContent='自動複製未成功，請選取下方房號並手動複製。';
  const input=document.createElement('input');input.value=String(code);input.readOnly=true;input.setAttribute('aria-label','房號');input.autofocus=true;
  const b=document.createElement('button');b.type='button';b.textContent='完成';b.onclick=()=>d.close();d.append(h,p,input,b);document.body.append(d);
  d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();input.focus();input.select();
 }
 async function copy(code,feedback=()=>{}){
  const v=String(code||'');if(!/^[a-f0-9]{6}$/i.test(v))return false;
  try{await navigator.clipboard.writeText(v);feedback('已複製房號');return true}catch{manual(v);return false}
 }
 const css=document.createElement('style');
 css.textContent='.pwRoomModal123{position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(470px,92vw);max-height:88dvh;overflow:auto;padding:22px;background:linear-gradient(145deg,#103e59,#092338);border:1px solid #e6c575;border-radius:15px;color:#e6f4ff;box-shadow:0 18px 60px #000b}.pwRoomModal123::backdrop{background:#001020c9;backdrop-filter:blur(3px)}.pwRoomModal123 h2{font-size:22px;color:#ffe1a0;margin:0 0 12px}.pwRoomModal123 p{font-size:15px;line-height:1.65;margin:0 0 15px;color:#e2eff7}.pwRoomModal123 input{box-sizing:border-box;width:100%;display:block;background:#061e32;color:#fff1c3;border:1px solid #52778c;border-radius:8px;font-size:22px;letter-spacing:.12em;text-align:center;padding:13px;margin:0 0 12px}.pwRoomModal123 button{margin:0;box-sizing:border-box;min-height:42px;padding:9px 12px;font:inherit;font-weight:700;border:1px solid #52778c;border-radius:8px;background:#143d56;color:#e8f4ff}.pwRoomModal123 .pwRoomActions123{display:flex;gap:9px;margin-top:12px}.pwRoomModal123 .pwRoomActions123 button{flex:1}.pwRoomModal123 .pwRisk123{background:#542e38!important;border-color:#bd7a80!important;color:#ffdcdf!important}#pw123CopyDialog>button{width:100%}.pwRoomModal123 :focus-visible{outline:2px solid #9dddff;outline-offset:3px}';
 document.head.append(css);
 window.PWRoom123={leaveText,label,copy};
})();
