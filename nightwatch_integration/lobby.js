/* NightWatch adapter: native PARTY WORLD game catalogue, rooms and creation form. */
(()=>{
'use strict'
const key='nightwatch', label='無間警局', entry='/party-world/nightwatch/', seatKey='nw17:'+entry
keys.push(key);data.push({name:label,cat:'推理',art:'/pwmedia376/e43cbf8749532073d30009bb802c65f2c3ee7779d1f2436d911a521c59fcd50f.webp',desc:'6 人｜秘密陣營推理'});capacities.push(6);aliases116[key]='nightwatch 無間 變節 探長 主謀';ranges7[key]=[1,6,6]
$('pickGame').add(new Option(label,key));$('roomGame115').add(new Option(label,key))
const baseChess=chess117;chess117=r=>r.game!==key&&baseChess(r)
const oldConfig=configure7
const extra=document.createElement('div');extra.id='nwNativeConfig';extra.hidden=true
extra.innerHTML='<label>AI 候補<select id="nwAuto"><option value="yes">空位由 AI 補上</option><option value="no">等真人到齊</option></select></label><label>AI 難度<select id="nwRank"><option value="0">簡單</option><option value="1" selected>普通</option><option value="2">困難</option></select></label><label>行動時間<select id="nwTurn"><option>30</option><option>45</option><option selected>60</option><option>90</option><option>120</option></select></label><label>回應時間<select id="nwReply"><option>10</option><option>15</option><option selected>20</option><option>30</option></select></label><label>特殊能力<select id="nwSpecial"><option value="yes">啟用刀與炸彈</option><option value="no">普通局</option></select></label>'
$('config7').append(extra)
configure7=function(){oldConfig();const is=$('pickGame').value===key;extra.hidden=!is;if(is){$('capLabel').hidden=false;$('extras7').hidden=true}}
let nativeRows=null, nwRows=[],fresh=0,busy=false,platformAPI=null
async function post(body){
 const res=await fetch(entry+'api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)})
 const s=await res.json();if(!res.ok||s?.error)throw Error(s?.error||'無間警局連線失敗');return s
}
function merge(list){return list===null?null:[...list.filter(r=>r.game!==key),...nwRows]}
async function poll(){
 if(busy||document.hidden)return;busy=true
 try{const s=await post({a:'platformRooms'});if(!Array.isArray(s.rooms))throw Error();nwRows=s.rooms;fresh=Date.now()}
 catch{fresh=0;nwRows=[]}
 finally{busy=false;rows=merge(nativeRows);side();if(hall.open&&!action){roomListSig115='';listRooms()}}
}
const origStats=roomStats116;roomStats116=k=>k===key&&!fresh?null:origStats(k)
const origConnect=window.connectLobby
window.connectLobby=api=>{
 platformAPI=api
 const oldFresh=api.roomListFresh?.bind(api), oldRefresh=api.refresh?.bind(api)
 api.roomListFresh=k=>k===key?fresh>0&&Date.now()-fresh<15000:oldFresh?oldFresh(k):true
 api.refresh=(...a)=>{poll();return oldRefresh?.(...a)}
 const result=origConnect(api),update=result.update;result.nwRefresh389=poll
 result.update=(list,...rest)=>{nativeRows=list;return update(merge(list),...rest)}
 document.querySelector('.left footer').textContent='V3.8.1 Alpha 2 · 整合測試'
 return result
}
function profile(){
 if(!platformAPI||platformAPI.entryStatus?.()!=='idle')throw Error('請先離開目前平台房間。')
 const name=parent.document.getElementById('name')?.value?.trim()||'',avatar=platformAPI.face?.()||'pw0f0'
 if(!/^[\p{L}\p{N}_ -]{1,20}$/u.test(name))throw Error('請先設定有效暱稱（1–20 字）。')
 if(!/^pw([0-9]|[1-5][0-9])f[0-7]$/.test(avatar))throw Error('請先設定平台頭像。')
 return {name,avatar}
}
function go(p,seat){
 sessionStorage.setItem(seatKey,JSON.stringify({code:seat.code,token:seat.token,remember:true}))
 sessionStorage.setItem('nw-platform21','1');sessionStorage.setItem('nw-launch21',JSON.stringify(p))
 if(!platformAPI?.nwWait389?.())throw Error('座位已保留，請重新整理大廳後再試。')
}
async function enter(body){
 const p=profile()
 const old=JSON.parse(sessionStorage.getItem(seatKey)||'null')
 if(old?.token){
   let existing
   try{existing=await post({a:'poll',code:old.code,token:old.token})}catch(e){if(e.message!=='連線已失效')throw e}
   if(existing?.token){go(p,existing);return}
   sessionStorage.removeItem(seatKey)
 }
 // Verify session storage before making a room.
 sessionStorage.setItem('nw-platform21','1')
 const seat=await post({...body,...p});if(!seat?.token||!seat?.code)throw Error('尚未取得房間座位。')
 go(p,seat)
}
const origCreate=submitCreate371
submitCreate371=async function(k,name,priv,pw,opts){
 if(k!==key)return origCreate(k,name,priv,pw,opts)
 if(joinBusy117)return
 const config={cap:opts.capacity,auto:$('nwAuto').value==='yes',rank:Number($('nwRank').value),turn:Number($('nwTurn').value),reply:Number($('nwReply').value),special:$('nwSpecial').value==='yes'}
 lockCreate371('sending')
 try{await enter({a:'create',title:name,public:!priv,password:priv?pw:'',config,platform:true})}
 catch(e){finishCreate371();info(e.message||'建立房間失敗')}
}
const origRequest=request
request=async function(k,code,password,name,guard){
 if(k!==key)return origRequest(k,code,password,name,guard)
 if(joinBusy117)return
 joinBusy117=true;for(const id of ['confirmRoom','dismiss','returnList','addRoom','byNumber'])$(id).disabled=true
 info('正在加入房間…')
 try{await enter({a:'join',code,password,roomId:guard?.roomId117,publicOnly:!!guard&&!password});for(const id of ['confirmRoom','dismiss','returnList','addRoom','byNumber'])$(id).disabled=false}
 catch(e){info(e.message||'加入房間失敗');joinBusy117=false;for(const id of ['confirmRoom','dismiss','returnList','addRoom','byNumber'])$(id).disabled=false;poll()}
}
for(const b of $('filters').querySelectorAll('[data-view]')){const n=b.dataset.view;if(n==='全部'||n==='推理')b.textContent=n+' '+(n==='全部'?data.length:data.filter(x=>x.cat===n).length)}
fav=readFavorites116();recent=readRecent116()
try{if(localStorage.getItem('pw:nightwatch:favorite')==='1'&&!fav.includes(key))fav.push(key);if(localStorage.getItem('pw:nightwatch:recent')==='1'&&!recent.some(r=>r.game===key))recent.unshift({game:key,ts:Date.now()})}catch{}
$('recentClearYes116').addEventListener('click',()=>{try{localStorage.removeItem('pw:nightwatch:recent')}catch{}})
librarySignature116='';render();poll()
let timer=setInterval(poll,5000);window.addEventListener('pagehide',()=>clearInterval(timer));window.addEventListener('pageshow',e=>{if(e.persisted){clearInterval(timer);poll();timer=setInterval(poll,5000)}})
})();
