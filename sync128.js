/* Public room sharing. Room identity is already part of the public list;
   never put a seat credential, visitor ID or private-room password in a link. */
(()=>{
 'use strict';
 const allowed=new Set(['sgs','avalon','whitechapel','undercover','soup','cats','mine','ra','timebomb','gomoku','go','xiangqi','chess','reversi','volcano','werewolf']);
 const valid=(game,code,id)=>allowed.has(game)&&typeof code==='string'&&(game==='sgs'?/^[a-f0-9]{6}$/i:/^\d{6}$/).test(code)&&typeof id==='string'&&/^[a-f0-9]{24}$/.test(id);
 function parse(href){
  try{
   const url=new URL(href),game=url.searchParams.get('game'),raw=url.searchParams.get('pwJoin'),id=url.searchParams.get('roomId');
   if(!url.searchParams.has('pwJoin'))return null;
   if(!valid(game,raw,id))return {invalid:true};
   return {game,code:game==='sgs'?raw.toUpperCase():raw,id};
  }catch{return null}
 }
 function urlFor(game,code,id){
  if(!valid(game,code,id))return '';
  const url=new URL('/',location.origin);url.searchParams.set('pwJoin',game==='sgs'?code.toUpperCase():code);url.searchParams.set('game',game);url.searchParams.set('roomId',id);return url.href;
 }
 function show(game,code,id,priv,feedback=()=>{}){
  const url=urlFor(game,code,id);
  if(!url){feedback('尚未取得房間識別資料，請同步房間後再試。');return}
  document.getElementById('shareRoom128')?.remove();
  const d=document.createElement('dialog');d.id='shareRoom128';d.className='pwRoomModal123';d.setAttribute('aria-labelledby','shareRoomTitle128');
  const h=document.createElement('h2');h.id='shareRoomTitle128';h.textContent='分享房間';
  const p=document.createElement('p');p.textContent=(priv?'私人房：對方仍須自行輸入密碼。':'對方開啟連結後，可確認房間並加入。')+' 連結不會包含你的座位憑證。';
  const label=document.createElement('label');label.htmlFor='shareRoomLink128';label.textContent='房間連結';
  const input=document.createElement('input');input.id='shareRoomLink128';input.type='url';input.readOnly=true;input.value=url;input.setAttribute('aria-label','房間連結');
  const status=document.createElement('p');status.id='shareRoomStatus128';status.setAttribute('role','status');
  const group=document.createElement('div');group.className='pwRoomActions123';
  const button=(text,callback)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=callback;return b};
  const copy=button('複製連結',async()=>{
   try{await navigator.clipboard.writeText(url);status.textContent='已複製房間連結'}
   catch{input.focus();input.select();status.textContent='無法自動複製，請長按或選取連結後手動複製。'}
  });group.append(copy);
  if(typeof navigator.share==='function'){
   group.append(button('分享',async()=>{
    try{await navigator.share({title:'PARTY WORLD 房間邀請',url});status.textContent='已開啟分享'}
    catch(e){if(e.name!=='AbortError')status.textContent='無法開啟分享功能，請使用複製連結。'}
   }));
  }
  group.append(button('關閉',()=>d.close()));d.append(h,p,label,input,status,group);document.body.append(d);
  d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
 }
 window.PWShare128={parse,urlFor,show};
})();
