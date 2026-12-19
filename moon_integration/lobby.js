/* Moon uses the same room list > room form > waiting room sequence as PARTY WORLD. */
(()=>{
 const entry='/games/moon/',title='狼人真言',favKey='pw:moon:favorite',recentKey='pw:moon:recent';
 const local=(k,v)=>{try{if(v!==undefined)localStorage.setItem(k,v);return localStorage.getItem(k)}catch{return null}};
 const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e};
 const btn=(txt,call,cls='',disabled=false)=>{const b=el('button',txt,cls);b.type='button';b.disabled=disabled;b.onclick=call;return b};
 const key=sessionStorage.keyMoon||[...crypto.getRandomValues(new Uint8Array(20))].map(n=>n.toString(16).padStart(2,'0')).join('');sessionStorage.keyMoon=key;
 const rings=['#e7bf65','#41b4ed','#9f77f8','#65e6ae','#ff929d','#f7b956','#bccada','#f8d65e'];
 let rooms=[],online=false,busy=false,last=0,timer,seatTimer,s=null,room=sessionStorage.moonRoom||'',screen='list',acting=false,sig='',joinTarget=null,formState=null,connected=true,failures=0;
 const profile=()=>({name:String(parent.document.getElementById('name')?.value||local('partyName')||'').trim().slice(0,12),avatar:bridge?.face?.()||local('partyAvatar')||''});
 const dialog=el('dialog');dialog.id='moonEntry';dialog.setAttribute('aria-labelledby','moonEntryTitle');document.body.append(dialog);
 const css=el('style');css.textContent=`
 #moonEntry{width:min(760px,95vw);max-height:90dvh;overflow:auto;border:1px solid #4da9b9;border-radius:20px;background:linear-gradient(145deg,#123c62,#031c39);color:#fff4d3;padding:0;box-shadow:0 12px 60px #000a,0 0 24px #00b6e644}
 #moonEntry [hidden]{display:none!important}#moonEntry::backdrop{background:#00141ec9}#moonEntry[open]{animation:arrive7 .2s ease-out}
 #moonEntry .top{display:flex;gap:12px;align-items:center;padding:18px 20px;border-bottom:1px solid #62b3c751}
 #moonEntry .top img{width:100px;aspect-ratio:16/9;object-fit:cover;border-radius:10px}#moonEntry .top>div{flex:1;min-width:0}#moonEntry h2{margin:0;font-size:22px}#moonEntry small{color:#acdce3;display:block}
 #moonEntry button,#moonEntry input,#moonEntry select,#moonEntry textarea{font:inherit;color:inherit;border:1px solid #4c879a;border-radius:10px;background:#0a3956;padding:9px 12px;min-height:42px}
 #moonEntry button{cursor:pointer}#moonEntry button:disabled{background:#11334b;color:#96b3c7;cursor:default;opacity:.65}
 #moonEntry .gold{background:linear-gradient(#ffe595,#d99b37);color:#132b45;border-color:#ffde86;font-weight:700}
 #moonEntry .danger{color:#ffc2bd;border-color:#b86666;background:#652d40}
 #moonEntry .join{background:linear-gradient(#9effe7,#39c5b7);color:#063645;font-weight:bold}
 #moonEntry .tools,#moonEntry .bottom{display:flex;flex-wrap:wrap;gap:8px;padding:14px 20px;align-items:center}
 #moonEntry .bottom{border-top:1px solid #62b3c751;justify-content:space-between}
 #moonEntry .rrow{display:flex;align-items:center;gap:10px;justify-content:space-between;padding:12px 14px;border:1px solid #39728c77;border-left:3px solid #47deb1;background:#082a46;border-radius:10px;margin:0 20px 8px}
 #moonEntry form,#moonEntry .moonWaiting{margin:16px 20px;border-radius:14px;border:1px solid #4397ac;background:#031a32a6;padding:16px}
 #moonEntry form{display:grid;grid-template-columns:1fr 1fr;gap:12px}#moonEntry label{display:grid;gap:6px;min-width:0;color:#ffe19a;font-weight:600}
 #moonEntry input,#moonEntry select,#moonEntry textarea{width:100%;min-width:0}
 #moonEntry input[type=checkbox]{width:auto;min-height:0}#moonEntry .wide{grid-column:1/-1}#moonEntry details{grid-column:1/-1;border:1px solid #39728c77;border-radius:10px;padding:10px}#moonEntry summary{cursor:pointer;color:#acdce3}
 #moonEntry .moonopts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:10px 0}
 #moonEntry .moonopts label:has(input[type=checkbox]){display:flex;align-items:center;font-weight:400}
 #moonEntry .moonError{padding:0 20px 10px;color:#ffd390;min-height:0;overflow-wrap:anywhere}#moonEntry .moonError:empty{display:none}
 #moonEntry .room-head{display:flex;justify-content:space-between;gap:8px;overflow-wrap:anywhere;color:#ffdf94}
 #moonEntry .room-head span{white-space:nowrap;color:#89edda}
 #moonEntry .hostControls{margin:10px 0;padding:8px 0;border-block:1px solid #459aa477}
 #moonEntry .sgsLine{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0}#moonEntry .sgsLine b{min-width:88px;color:#c0e9f6;font-size:14px}
 #moonEntry .sgsLine button{min-height:36px;padding:7px 10px}#moonEntry .sgsLine button[aria-pressed=true]{background:linear-gradient(#ffe595,#d99b37);color:#132b45;font-weight:bold}
 #moonEntry .seatsGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;margin-top:12px}
 #moonEntry .member{display:flex;flex-wrap:wrap;align-items:center;gap:6px;background:#0a3956;border:1px solid #3d869a;border-radius:11px;padding:9px;min-width:0;overflow-wrap:anywhere}
 #moonEntry .member strong{flex:1;min-width:55px;font-size:14px}#moonEntry .member small{width:100%;color:#78efcc}#moonEntry .member .pending{color:#ffbb94}
 #moonEntry .member.bot{background:#0c4053;border-color:#42a9a4}#moonEntry .member button{min-height:30px;padding:4px 8px;font-size:12px}
 #moonEntry .member img,#moonEntry .member i{width:36px;height:36px;border:2px solid #e7bf65;object-fit:cover;border-radius:50%;display:block;font-style:normal;text-align:center;line-height:32px}
 #moonEntry .emptySeat{border:1px dashed #4d8099;color:#a8cbdd;text-align:center;border-radius:10px;padding:12px 2px;font-size:14px}
 #moonEntry .readybar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;padding:12px;border:1px solid #d9a94c;border-radius:12px}#moonEntry .readybar button{flex:1;min-height:46px}
 #moonEntry .voiceNote{margin:12px 0 0;color:#acdce3;font-size:13px}
 @media(max-width:560px){#moonEntry .top,#moonEntry .tools,#moonEntry .bottom{padding:12px}#moonEntry .top img{width:74px}#moonEntry form,#moonEntry .moonWaiting{margin:10px;padding:12px}#moonEntry form{grid-template-columns:1fr}#moonEntry .seatsGrid{grid-template-columns:1fr 1fr}#moonEntry .sgsLine b{width:100%}#moonEntry .rrow{margin-inline:10px}#moonEntry .moonopts{grid-template-columns:1fr 1fr}}
 @media(prefers-reduced-motion:reduce){#moonEntry[open]{animation:none}}
 `;document.head.append(css);
 const header=el('div',null,'top'),cover=el('img');cover.src='/pwmedia376/bc063cf5aa87bff3079eaaee591173215fd72fe3685e734e17321edc06f92c16.webp';cover.alt='';
 const headText=el('div'),heading=el('h2','狼人真言');heading.id='moonEntryTitle';const sub=el('small','4–10 人 · 語音推理');headText.append(heading,sub);header.append(cover,headText,btn('×',close,'quiet'));dialog.append(header);
 const body=el('div'),err=el('div',null,'moonError');err.setAttribute('role','status');dialog.append(body,err);
 function message(x=''){err.textContent=x}
 function activate(name,titleText,detail='狼人真言 · 4–10 人'){screen=name;heading.textContent=titleText;sub.textContent=detail;body.replaceChildren();message();sig='';dialog.scrollTop=0}
 function close(){if(acting)return;if(room&&s?.phase==='lobby'){if(!confirm('要離開目前的狼人真言房間嗎？'))return;act('leave');return}dialog.close()}
 dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
 const openRooms=()=>rooms.filter(r=>r.status==='open');
 const line=()=>online?'可加入 '+openRooms().length+' 間 · 共 '+rooms.length+' 間':'房間數待同步';
 function paintCount(){
  const count=$('moonRoomLine');if(count)count.textContent=online?openRooms().length+' 間':'—';
  const card=document.querySelector('#moonGameCard .gameAvailability116');if(card){card.textContent=line();card.dataset.state=online?(openRooms().length?'open':'idle'):'unknown'}
  const stat=$('moonStatus');if(stat)stat.textContent=line();
  const list=$('moonTables');if(!list)return;
  list.replaceChildren();if(!online){list.append(el('div','房間服務暫不可用，請重新整理。','rrow'));return}
  const needle=String($('moonSearch')?.value||'').trim().toLowerCase();
  const filtered=rooms.filter(r=>r.status==='open'&&(!needle||String(r.name||r.code).toLowerCase().includes(needle)||r.code.includes(needle)));
  if(!filtered.length){list.append(el('div','目前沒有符合條件的公開房間','rrow'));return}
  for(const r of filtered){
   const row=el('div',null,'rrow'),box=el('div');box.append(el('b',r.name||'房號 '+r.code),el('small','#'+r.code+' · '+r.count+'/'+r.capacity+' 人 · '+r.bots+' 電腦 · '+r.wolves+' 狼'));
   row.append(box,btn('加入房間',()=>joinForm(r),'join'));list.append(row)
  }
 }
 async function poll(force=false){
  if(busy||document.hidden&&!dialog.open||!force&&Date.now()-last<9000)return;busy=true;last=Date.now();
  try{const r=await fetch(entry+'api/rooms',{signal:AbortSignal.timeout(5000),cache:'no-store'});if(!r.ok)throw Error();const d=await r.json();if(!Array.isArray(d))throw Error();rooms=d;online=true}catch{online=false}
  finally{busy=false;if(availableOnly116)render();paintCount()}
 }
 function listScreen(){
  activate('list','狼人真言 · 房間列表');
  const tools=el('div',null,'tools'),search=el('input');search.id='moonSearch';search.placeholder='搜尋現有房間';search.setAttribute('aria-label','搜尋狼人真言房間');search.oninput=paintCount;
  tools.append(btn('＋ 建立房間',()=>createForm(),'gold'),btn('輸入房號加入',()=>joinForm()),btn('重新整理',()=>poll(true)),search);
  const status=el('small');status.id='moonStatus';status.style.padding='0 20px 8px';
  const list=el('div');list.id='moonTables';const foot=el('div',null,'bottom');foot.append(btn('單人練習',()=>{if(bridge?.entryStatus?.()!=='idle')return message('請先離開其他平台房間');sessionStorage.removeItem('moonIntegrated');parent.location.assign(entry)}),btn('返回大廳',()=>dialog.close()));
  body.append(tools,status,list,foot);paintCount();poll(true)
 }
 const topics=['動物','美食','物品','場所','現象','職業','運動','交通','植物','音樂'];
 function label(f,titleText,node,wide=false){const l=el('label',titleText,wide?'wide':'');l.append(node);f.append(l);return node}
 function input(id,value='',type='text',max=40){const x=el('input');x.id=id;x.type=type;x.value=value;x.maxLength=max;return x}
 function select(id,options,value){const x=el('select');x.id=id;for(const [v,t] of options){const o=el('option',t);o.value=v;x.append(o)}x.value=String(value);return x}
 const nums=(a,suffix='')=>a.map(n=>[n,n+suffix]);
 function settingsFields(f,c={}){
  label(f,'猜詞時間',select('moonSeconds',nums([120,180,240,300],' 秒'),c.seconds??240));
  label(f,'遊戲局數',select('moonLimit',[[1,'單局'],...nums([3,5,7],' 局積分賽')],c.limit??1));
  label(f,'狼人數',select('moonWolves',[[1,'單狼'],[2,'雙狼（至少 6 人）']],c.double?2:1));
  label(f,'電腦難度',select('moonLevel',[[0,'簡單'],[1,'普通'],[2,'困難']],c.level??1));
  const more=el('details');more.append(el('summary','進階規則與題庫'));
  const box=el('div',null,'moonopts');
  label(box,'電腦提問',select('moonPace',nums([6,12,20],' 秒'),c.pace??12));
  label(box,'投票時間',select('moonVote',nums([30,45,60],' 秒'),c.voteSec??45));
  label(box,'指認時間',select('moonHunt',nums([15,30,45],' 秒'),c.huntSec??30));
  for(const [i,n] of ['司鐘人','觀星者'].entries()){const x=input('moonExtra'+i,'','checkbox');x.checked=!!c.extras?.includes(n);label(box,n,x)}
  for(const [i,n] of topics.entries()){const x=input('moonTopic'+i,'','checkbox');x.checked=!!c.topics?.includes(n);label(box,n,x)}
  const custom=el('textarea');custom.id='moonCustom';custom.rows=3;custom.placeholder=c.customCount?'留空沿用 '+c.customCount+' 題（勾選下方可清除）':'每行一題（8–100 題，每題 16 字內）';label(box,'自訂題庫',custom,true);
  if(c.customCount)label(box,'清除原自訂題庫',input('moonClearCustom','','checkbox'),true);
  more.append(box);f.append(more)
 }
 function readSettings(){
  const custom=[...new Set($('moonCustom').value.split(/[，,、;；\n\r]+/).map(x=>x.trim().normalize('NFC')).filter(Boolean))];
  if(custom.length&&(custom.length<8||custom.length>100||custom.some(x=>Array.from(x).length>16||/[<>\u0000-\u001f]/.test(x))))throw Error('自訂題庫須 8–100 題，每題不超過 16 字');
  const xs=topics.filter((_,i)=>$('moonTopic'+i).checked);const extras=['司鐘人','觀星者'].filter((_,i)=>$('moonExtra'+i).checked);
  return {level:+$('moonLevel').value,seconds:+$('moonSeconds').value,limit:+$('moonLimit').value,double:$('moonWolves').value==='2',pace:+$('moonPace').value,voteSec:+$('moonVote').value,huntSec:+$('moonHunt').value,topics:xs,topic:xs.length===1?xs[0]:'綜合',extras,advanced:!!extras.length,custom:custom.length||$('moonClearCustom')?.checked?custom:undefined}
 }
 function createForm(){
  activate('create','建立房間','狼人真言 · 房間設定');const f=el('form');f.id='moonRoomForm';
  label(f,'房間名稱',input('moonName',(profile().name||'玩家')+' 的房間'),true);
  const kind=label(f,'房間類型',select('moonKind',[['public','公開房'],['private','私人邀請房'],['password','私人密碼房']],'public'));
  const pass=label(f,'房間密碼',input('moonPass','','password',32));pass.parentElement.hidden=true;kind.onchange=()=>pass.parentElement.hidden=kind.value!=='password';
  const cap=label(f,'人數上限',select('moonCapacity',nums([4,5,6,7,8,9,10],' 人'),10));
  const bots=label(f,'加入電腦',select('moonBots',nums([0,1,2,3,4,5,6,7,8,9],' 位'),0));
  settingsFields(f);function sync(){const min=$('moonWolves').value==='2'?6:4;for(const o of cap.options)o.disabled=+o.value<min;if(+cap.value<min)cap.value=String(min);for(const o of bots.options)o.disabled=+o.value>=+cap.value;if(+bots.value>=+cap.value)bots.value=String(+cap.value-1)}
  const submit=btn('確認並進入房間',()=>{},'gold wide');submit.type='submit';f.append(submit);
  f.onsubmit=async(e)=>{e.preventDefault();if(acting)return;try{const cfg=readSettings(),p=profile(),name=$('moonName').value.trim();if(!p.name)throw Error('請先在大廳設定暱稱');if(!name||name.length>40||/[<>]/.test(name))throw Error('請輸入有效房間名稱');if(kind.value==='password'&&pass.value.length<4)throw Error('密碼至少 4 字');await act('create',undefined,{...cfg,...p,roomName:name,capacity:+cap.value,initialBots:+bots.value,listed:kind.value==='public',pass:kind.value==='password'?pass.value:''})}catch(e){message(e.message)}};
  body.append(f);cap.onchange=sync;$('moonWolves').onchange=sync;sync();const foot=el('div',null,'bottom');foot.append(btn('‹ 返回列表',listScreen));body.append(foot)
 }
 function joinForm(target=null,invite=null){
  activate('join','輸入房號加入',target?.name||'狼人真言');joinTarget={target,invite};
  const f=el('form');const codeField=label(f,'房號',input('moonJoinCode',target?.code||'','text',6),true);codeField.setAttribute('inputmode','numeric');
  label(f,'私人房密碼（公開房留空）',input('moonJoinPass','','password',32),true);
  const submit=btn('加入房間',()=>{},'gold wide');submit.type='submit';f.append(submit);f.onsubmit=async e=>{e.preventDefault();const code=$('moonJoinCode').value.trim(),p=profile();if(!p.name)return message('請先在大廳設定暱稱');if(!/^\d{6}$/.test(code))return message('請輸入六位房號');await act('join',undefined,{...p,code,pass:$('moonJoinPass').value,listingId:target?.code===code?target.id:undefined,inviteId:target?.code===code?invite:undefined})};
  body.append(f);const foot=el('div',null,'bottom');foot.append(btn('‹ 返回列表',listScreen));body.append(foot)
 }
 async function request(op,value,extra={}){
  const p=profile(),r=await fetch(entry+'api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,code:room,op,value,round:s?.round,roster:s?.roster,gateRev:s?.gateRev,partyAvatar:p.avatar,...extra}),signal:AbortSignal.timeout(9000)});
  if(!r.ok)throw Error('房間服務暫不可用');const v=await r.json();if(v.error)throw Error(v.error);return v
 }
 function launch(){
  local(recentKey,'1');sessionStorage.moonIntegrated='1';sessionStorage.moonRoom=room;sessionStorage.removeItem('moonOpen');clearInterval(seatTimer);parent.location.assign(entry)
 }
 function accept(v){
  if(v.left){room='';s=null;sessionStorage.removeItem('moonRoom');sessionStorage.removeItem('moonIntegrated');listScreen();return}
  s=v;room=v.code;sessionStorage.moonRoom=room;sessionStorage.moonIntegrated='1';connected=true;failures=0;
  if(v.phase!=='lobby'){launch();return}
  if(screen!=='edit')waiting()
  else if(v.host!==v.me)waiting()
 }
 async function act(op,value,extra={}){
  if(acting)return;
  if(!connected&&op!=='poll'){message('重新連線中，請等候房間同步');return}
  if(['create','join'].includes(op)&&bridge?.entryStatus?.()!=='idle'){message('請先離開其他平台房間');return}
  acting=true;const submit=body.querySelector('button[type=submit]');if(submit)submit.disabled=true;if(op!=='poll')message();
  try{const v=await request(op,value,extra);if(op==='settings')screen='waiting';accept(v)}catch(e){message(e.message);if(op==='poll'&&/找不到|已離開/.test(e.message)){room='';s=null;sessionStorage.removeItem('moonRoom');sessionStorage.removeItem('moonIntegrated');listScreen()}else if(op==='poll'){connected=false;failures++;message('連線中斷，正在重新同步…');waiting(true)}}
  finally{acting=false;if(submit)submit.disabled=false}
 }
 function waiting(force=false){
  if(!s)return;
  const next=JSON.stringify([s.roomName,s.host,s.names,s.capacity,s.ready,s.bots,s.icons,s.rims,s.presence,s.roster,s.closed,s.listed,s.level,s.seconds,s.limit,s.double,s.extras,s.topics,s.customCount,connected]);
  if(screen==='waiting'&&next===sig&&!force)return;
  activate('waiting','遊戲等待室',title+' · '+(s.closed?'暫停入座':s.locked?'私人密碼房':s.listed?'公開房':'私人邀請房'));sig=next;
  const wrap=el('section',null,'moonWaiting'),head=el('div',null,'room-head');head.append(el('b',s.roomName||'狼人真言房間'),el('span',s.names.length+' / '+s.capacity+' 人'));wrap.append(head);
  wrap.append(el('small','房號 #'+s.code+' · 房主 '+s.names[s.host]));
  const host=s.host===s.me,need=s.double?6:4,n=s.names.length;
  function group(t,ops){const row=el('div',null,'sgsLine');row.append(el('b',t),...ops);return row}
  function choice(t,fn,selected,off=false){const b=btn(t,fn,'',off||!connected);b.setAttribute('aria-pressed',String(selected));return b}
  const control=el('div',null,'hostControls');
  if(host){
   control.append(group('人數上限',[4,5,6,7,8,9,10].map(i=>choice(i+' 人',()=>act('capacity',i),i===s.capacity,i<Math.max(need,n)||i===s.capacity))));
   control.append(group('電腦難度',['簡單','普通','困難'].map((t,i)=>choice(t,()=>act('settings',undefined,{limit:s.limit,seconds:s.seconds,topic:s.topic,topics:s.topics,level:i}),i===s.level,i===s.level))));
   control.append(group('電腦玩家',[btn('＋ 加入電腦',()=>act('bot',1),'',n>=s.capacity||!connected),btn('一鍵補滿',()=>act('bot',s.capacity-n),'',n>=s.capacity||!connected)]));
   control.append(group('房間設定',[btn('修改玩法',editSettings,'',!connected),...(!s.locked?[choice('公開房',()=>act('access','public'),s.listed&&!s.closed,s.listed&&!s.closed)]:[]),choice(s.locked?'密碼房':'私人房',()=>act('access','private'),!s.listed&&!s.closed,!s.listed&&!s.closed),btn('暫停入座',()=>act('access','closed'),'quiet',s.closed||!connected)]));
  }
  control.append(el('small',(s.double?'雙狼':'單狼')+' · '+s.seconds/60+' 分鐘 · '+(s.limit===1?'單局':s.limit+' 局積分')+' · '+['簡單','普通','困難'][s.level]));wrap.append(control)
  const grid=el('div',null,'seatsGrid');
  for(let i=0;i<s.capacity;i++){
   if(i>=n){const x=host?btn('＋ 空位',()=>act('bot',1),'emptySeat',!connected):el('div','空位','emptySeat');grid.append(x);continue}
   const cpu=s.bots.includes(i),row=el('div',null,'member'+(cpu?' bot':''));
   let portrait;
   if(s.icons[i]>=10){portrait=el('img');portrait.src=entry+'pw/'+(s.icons[i]-10)+'.webp';portrait.alt='';portrait.style.borderColor=rings[s.rims[i]]||rings[0]}
   else portrait=el('i',cpu?'AI':String(i+1));
   row.append(portrait,el('strong',s.names[i]+(i===s.me?'（你）':'')+(i===s.host?' ♛':'')));
   const ready=cpu||i===s.host||s.ready.includes(i);row.append(el('small',(s.presence[i]==='online'?'● 在線':s.presence[i]==='slow'?'● 重連中':'● 離線')+' · '+(cpu?'電腦':i===s.host?'房主':ready?'已準備':'未準備'),ready?'':'pending'));
   if(host&&i!==s.me){
    if(!cpu)row.append(btn('移交房主',()=>{if(confirm('移交給 '+s.names[i]+'？'))act('transfer',i)},'quiet',!connected));
    row.append(btn(cpu?'移除電腦':'移除',()=>{if(cpu||confirm('移除 '+s.names[i]+'？'))act('remove',i)},'danger',!connected))
   }
   grid.append(row)
  }
  wrap.append(grid);
  const wait=n-1-s.ready.length,can=n>=need&&wait===0&&s.presence.every(p=>p==='online')&&connected;
  const readybar=el('div',null,'readybar');
  if(host){readybar.append(el('small',n<need?'還差 '+(need-n)+' 人':wait?'等待 '+wait+' 位玩家準備':can?'全員準備完成':'等待連線'),btn('開始遊戲',()=>act('start'),'gold',!can))}
  else readybar.append(btn(s.ready.includes(s.me)?'取消準備':'準備好了',()=>act('ready'),'gold',!connected));
  wrap.append(readybar);
  const bottom=el('div',null,'sgsLine');
  bottom.append(btn('邀請朋友',copyInvite,'quiet',s.closed||!connected),btn('離開房間',close,'danger',!connected));wrap.append(bottom);
  wrap.append(el('p','語音由玩家自行通話；點開始後會直接進入狼人真言圓桌。','voiceNote'));
  body.append(wrap);if(!connected)message('連線中斷，正在重新同步…')
 }
 function editSettings(){
  activate('edit','房主設定',title);const f=el('form');settingsFields(f,s);
  const submit=btn('套用設定',()=>{},'gold wide');submit.type='submit';f.append(submit);f.onsubmit=async e=>{e.preventDefault();try{const cfg=readSettings();if(cfg.double&&s.capacity<6)throw Error('請先將人數上限調到 6 人以上');await act('settings',undefined,cfg)}catch(e){message(e.message)}};body.append(f);
  const foot=el('div',null,'bottom');foot.append(btn('‹ 返回等待室',()=>waiting(true)));body.append(foot)
 }
 async function copyInvite(){
  const u=new URL('/',location.origin);u.searchParams.set('moonLobby','1');u.searchParams.set('moonCode',s.code);if(s.inviteId)u.searchParams.set('moonInvite',s.inviteId);
  try{await navigator.clipboard.writeText(u.href);message('已複製邀請連結'+(s.locked?'，請另行提供房間密碼':''))}catch{prompt('複製邀請連結',u.href)}
 }
 function open(){
  if(bridge?.entryStatus?.()!=='idle'){alert('請先離開目前的平台房間');return}
  if(!dialog.open)dialog.showModal();
  if(room){activate('waiting','正在同步房間');act('poll')}else listScreen()
 }
 function seatPoll(){if(dialog.open&&room&&!acting&&['waiting','edit'].includes(screen))act('poll')}
 const prev=render;
 render=function(){
  prev();const shown=(view==='全部'||view==='推理'||view==='收藏'&&local(favKey)==='1'||view==='最近'&&local(recentKey)==='1')&&(!query.trim()||norm116(title+' 推理 狼人 猜詞').includes(norm116(query)))&&(!availableOnly116||online&&openRooms().length);
  const grid=$('games'),old=$('moonGameCard');if(!shown){old?.remove();return}
  if(old){const star=old.querySelector('.star');star.textContent=local(favKey)==='1'?'★':'☆';star.setAttribute('aria-pressed',String(local(favKey)==='1'));return}
  if(grid.querySelector('.empty'))grid.replaceChildren();
  const card=el('article',null,'game');card.id='moonGameCard';const img=el('img');img.src='/pwmedia376/bc063cf5aa87bff3079eaaee591173215fd72fe3685e734e17321edc06f92c16.webp';img.alt='狼人真言月夜村莊';img.loading='lazy';
  const action=btn('',open,'open');action.append(el('b',title),el('small','4–10 人｜語音推理'),el('span',line(),'gameAvailability116'));action.setAttribute('aria-haspopup','dialog');
  const star=btn(local(favKey)==='1'?'★':'☆',()=>{local(favKey,local(favKey)==='1'?'0':'1');librarySignature116='';render()},'star');star.setAttribute('aria-label','收藏 '+title);star.setAttribute('aria-pressed',String(local(favKey)==='1'));card.append(img,action,star);grid.append(card)
 };
 const quick=btn('狼人真言 · 公開房間',()=>{hall.close();open()},'gold');quick.id='moonAllRooms';quick.hidden=true;$('hallList').before(quick);
 const side=btn(title,open,'line');side.id='moonSide';const count=el('span','—','muted');count.id='moonRoomLine';side.append(count);$('allrooms').after(side);
 const beforeList=listRooms;listRooms=function(){beforeList();quick.hidden=!!selected||!!action};
 const beforeMode=switchMode;switchMode=function(mode){beforeMode(mode);quick.hidden=!!mode||!!selected};
 for(const b of $('filters').querySelectorAll('[data-view]'))if(['全部','推理'].includes(b.dataset.view)){const n=Number(b.textContent.match(/\d+$/)?.[0]);if(Number.isFinite(n))b.textContent=b.dataset.view+' '+(n+1)}
 $('recentClearYes116').addEventListener('click',()=>{local(recentKey,'0');librarySignature116='';render()});
 function timers(){clearInterval(timer);clearInterval(seatTimer);timer=setInterval(poll,10000);seatTimer=setInterval(seatPoll,1600)}
 render();poll(true);timers();
 window.addEventListener('pagehide',()=>{clearInterval(timer);clearInterval(seatTimer)});window.addEventListener('pageshow',e=>{if(e.persisted){poll(true);timers()}});
 const params=new URL(parent.location.href).searchParams;
 if(params.get('moonLobby')==='1'||sessionStorage.moonOpen==='1'){
  sessionStorage.removeItem('moonOpen');
  const handoff=setInterval(()=>{if(!bridge)return;clearInterval(handoff);open();const code=params.get('moonCode');if(!room&&/^\d{6}$/.test(code||''))joinForm({code,id:params.get('moonListing')||undefined},params.get('moonInvite')||null)},100)
 }
})();
