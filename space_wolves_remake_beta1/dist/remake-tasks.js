/* Alpha 9 – station-specific interactive consoles. Task rewards remain on the existing
   authoritative task/repair path; these controls do not modify shared station masks. */
'use strict';
globalThis.RemakeTasks=(()=>{
 const defs={
  nav:{kind:'sequence',panel:'星圖導航',tone:'#75cdf9',labels:['起航點','星環','中繼站','目的地'],order:[1,2,3,4],layout:[3,1,4,2],instruction:'依航線順序連接四個導航座標。'},
  power:{kind:'switch',panel:'配電控制台',tone:'#ffd47f',labels:['主電源','艦首','醫療','生態','貨艙','備援'],instruction:'啟用六組獨立電路，全部接通才恢復供電。'},
  reactor:{kind:'gauge',panel:'核心能量調節',tone:'#ffac73',metric:'核心輸出',min:65,max:75,initial:15,instruction:'將能量輸出調到安全區間，再確認穩定。'},
  comms:{kind:'sequence',panel:'頻道訊號解碼',tone:'#bfb0ff',labels:['低頻','中頻','脈衝','高頻'],order:[3,1,4,2],layout:[3,1,4,2],instruction:'依解碼序列接通四個訊號頻段。'},
  med:{kind:'gauge',panel:'生命掃描儀',tone:'#8df5d7',metric:'掃描強度',min:45,max:55,initial:15,instruction:'讓掃描強度位於安全區間，完成生命訊號校準。'},
  oxygen:{kind:'switch',panel:'循環過濾器',tone:'#a7eac0',labels:['進氣濾芯','循環濾芯','排氣濾芯','備援濾芯'],confirm:'執行循環測試',toggle:true,instruction:'接通四組濾芯。可切換任一濾芯；全部就緒後執行循環測試。'},
  cargo:{kind:'match',panel:'貨艙標籤掃描',tone:'#f6bd93',symbols:['A','C','B','D','A','B','D','C'],names:{A:'燃料',B:'零件',C:'補給',D:'樣本'},instruction:'翻開貨物標籤，配對相同貨物類別。'},
  coolant:{kind:'gauge',panel:'冷卻液壓力',tone:'#85dcff',metric:'流體壓力',min:25,max:35,initial:80,instruction:'將冷卻管路壓力降低到安全區間，再確認。'},
  engine:{kind:'sequence',panel:'推進器啟動程序',tone:'#8ae5f6',labels:['點火','燃料','增壓','磁場'],order:[2,4,1,3],layout:[3,1,4,2],confirm:'啟動推進器',instruction:'按燃料、磁場、點火、增壓的順序完成檢查，再啟動引擎。'},
  storage:{kind:'match',panel:'補給分類終端',tone:'#cff0a5',symbols:['★','◆','●','✚','●','★','✚','◆'],names:{'★':'工具','◆':'電池','●':'食物','✚':'醫材'},instruction:'翻開補給模組，將同性質的物資分組。'}
 };
 const repairs={
  breaker:{panel:'緊急配電盤',tone:'#ffb576',labels:['主匯流排','斷路器','備援電源'],order:[2,1,3]},
  pump:{panel:'氧氣循環泵',tone:'#98f6dd',labels:['進氣閥','循環閥','洩壓閥'],order:[3,2,1]},
  core:{panel:'核心穩定器',tone:'#ffb380',labels:['安全鎖','熱交換','能量閥'],order:[1,3,2]},
  coolant:{panel:'冷卻調節器',tone:'#93dfff',labels:['流量閥','旁通閥','壓力閥'],order:[2,3,1]}
 };
 let active=null,paintAt=-Infinity;const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function end(){if(active?.timer)clearTimeout(active.timer);active=null;paintAt=-Infinity;$('modal').classList.remove('stationTask')}
 function live(s){return active===s&&s.version===modalVersion&&!$('modal').hidden}
 function escapeText(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
 function control(id,n,label){return '<button type="button" class="taskBtn stationKey" id="'+id+'" aria-pressed="false"><strong>'+n+'</strong><small>'+escapeText(label)+'</small></button>'}
 const header=(t,d,repair=false)=>'<div class="stationPanel" data-kind="'+d.kind+'"><div class="stationHead"><div><small>'+escapeText(t.room)+'</small><strong>'+escapeText(d.panel)+'</strong></div><span id="stationClock" '+(repair?'':'hidden')+' aria-live="off"></span></div><canvas id="taskConsole" width="480" height="150" aria-label="設備即時操作示意"></canvas><p class="stationInstruction">'+escapeText(d.instruction)+'</p>';
 const footer=()=>'<button type="button" id="taskCommitRetry" class="netPrimary" hidden>重新確認</button><p id="stationStatus" class="stationStatus" role="status" aria-live="polite"></p></div>';
 function updateInput(s,value,total,mode='ok'){if(!live(s))return;RemakeImmersion.progress(value,total,mode);s.value=value;s.mode=mode;paint(true)}
 function setKey(id,on,disabled=false){const el=$(id);el.classList.toggle('lit',on);el.setAttribute('aria-pressed',String(on));el.disabled=disabled}
 function status(s,msg,kind=''){if(!live(s))return;const el=$('stationStatus');el.textContent=msg;el.classList.toggle('stationWarn',kind==='warn')}
 function submit(s){
  if(!live(s)||s.pending||s.confirmed||!s.ready)return;
  s.pending=true;$('taskCommitRetry').hidden=true;if(s.confirmId)$(s.confirmId).disabled=true;status(s,'等待系統確認…');paint(true);
  const settle=ok=>{if(!live(s))return;s.pending=false;
   if(ok){s.confirmed=true;status(s,'系統確認完成');paint(true)}
   else{$('taskCommitRetry').hidden=false;status(s,'尚未確認完成，請重新確認或關閉後再試。','warn');paint(true)}
  };
  try{const result=s.commit();if(result&&typeof result.then==='function')return result.then(settle,()=>settle(false));settle(result===true)}catch{settle(false)}
 }
 function checkReady(s,ready){s.ready=ready;if(s.confirmId)$(s.confirmId).disabled=!ready;if(ready&&!s.confirmId)submit(s);else paint(true)}
 function open(t,d,commit,repair=false){
  const total=d.kind==='gauge'?100:d.kind==='match'?4:d.labels.length, ID=repair?'repairKey':'taskKey', feedback=repair?'repairFeedback':'feedback';
  const confirmId=repair?'repairConfirm':d.kind==='gauge'?'confirmPower':d.confirm?'stationConfirm':null;
  let body=header(t,d,repair);
  if(d.kind==='sequence'){
   body+='<div class="stationTarget">操作序列 <b>'+d.order.map(n=>n+' '+escapeText(d.labels[n-1])).join(' → ')+'</b></div><div class="taskGrid stationKeys">'+(d.layout||d.order.slice().sort()).map(n=>control(ID+n,n,d.labels[n-1])).join('')+'</div>';
  }else if(d.kind==='switch'){
   body+='<div class="taskGrid stationKeys">'+d.labels.map((n,i)=>control(ID+i, i+1,n)).join('')+'</div>';
  }else if(d.kind==='gauge'){
   const {min,max,initial}=d;
   body+='<div class="stationGauge"><div class="stationGaugeRead"><span>'+escapeText(d.metric)+'</span><strong id="powerValue">'+initial+'%</strong><small>安全 '+min+'–'+max+'%</small></div><div class="stationGaugeInput"><button type="button" id="stationMinus" aria-label="指標減少百分之一">−</button><input type="range" id="powerRange" min="0" max="100" value="'+initial+'" aria-label="'+escapeText(d.metric)+'"><button type="button" id="stationPlus" aria-label="指標增加百分之一">+</button></div></div>';
  }else{
   body+='<div class="taskGrid matchGrid stationMatch">'+d.symbols.map((_,i)=>'<button type="button" class="taskBtn stationKey" id="matchKey'+i+'" aria-label="翻開模組 '+(i+1)+'" aria-pressed="false"><strong>?</strong></button>').join('')+'</div>';
  }
  body+='<p id="'+feedback+'" class="stationFeedback" aria-live="polite"></p>';
  if(confirmId)body+='<button id="'+confirmId+'" type="button" class="netPrimary stationConfirm" disabled>'+escapeText(repair?'確認修復':d.confirm||'確認校準')+'</button>';
  showTask(t,body+footer(),total);$('modal').classList.add('stationTask');
  const s=active={t,d,repair,commit,confirmId,version:modalVersion,value:d.initial||0,mode:'idle',pending:false,ready:false,selected:new Set(),first:-1,flipped:new Set(),locked:false,step:0,timer:0,feedback,ID};
  $('taskCommitRetry').onclick=()=>submit(s);
  if(confirmId)$(confirmId).onclick=()=>submit(s);
  if(d.kind==='sequence'){
   const refresh=()=>{$(feedback).textContent=s.step===total?'程序就緒'+(confirmId?'，請確認':''):'已接通 '+s.step+' / '+total+' · 下一項 '+d.labels[d.order[s.step]-1]};
   for(const n of d.order)$(ID+n).onclick=()=>{if(!live(s)||s.pending||s.ready||s.selected.has(n))return;
    if(n===d.order[s.step]){s.step++;s.selected.add(n);setKey(ID+n,true,true);updateInput(s,s.step,total);beep(440+s.step*70);refresh();checkReady(s,s.step===total)}
    else{s.step=0;s.selected.clear();for(const k of d.order)setKey(ID+k,false);updateInput(s,0,total,'retry');$(feedback).textContent='順序錯誤，重新從 '+d.labels[d.order[0]-1]+' 開始';beep(180)}
   };refresh();
  }else if(d.kind==='switch'){
   const refresh=()=>{$(feedback).textContent='已接通 '+s.selected.size+' / '+total+(s.selected.size===total&&confirmId?' · 可測試':'')};
   d.labels.forEach((_,i)=>$(ID+i).onclick=()=>{if(!live(s)||s.pending||(!d.toggle&&s.selected.has(i)))return;
    if(s.selected.has(i))s.selected.delete(i);else s.selected.add(i);setKey(ID+i,s.selected.has(i),!d.toggle&&s.selected.has(i));updateInput(s,s.selected.size,total);beep(400+s.selected.size*65);refresh();checkReady(s,s.selected.size===total);
   });refresh();
  }else if(d.kind==='gauge'){
   const adjust=()=>{if(!live(s)||s.pending)return;const v=clamp(Number($('powerRange').value)||0,0,100),good=v>=d.min&&v<=d.max;$('powerRange').value=String(v);$('powerValue').textContent=v+'%';$(feedback).textContent=v<d.min?'過低：請提高':v>d.max?'過高：請降低':'已進入安全區間';updateInput(s,v,100,good?'ok':'adjust');checkReady(s,good)};
   $('powerRange').value=String(d.initial);$('powerRange').oninput=adjust;
   for(const [id,delta] of [['stationMinus',-1],['stationPlus',1]])$(id).onclick=()=>{if(!live(s)||s.pending)return;$('powerRange').value=String(clamp(Number($('powerRange').value)+delta,0,100));adjust()};
   $(feedback).textContent='請調整至 '+d.min+'–'+d.max+'%';
  }else{
   const sym=d.symbols;const refresh=()=>{$(feedback).textContent='已配對 '+(s.selected.size/2)+' / 4'};
   const flip=(i,on)=>{const el=$('matchKey'+i);el.textContent=on?sym[i]+' '+d.names[sym[i]]:'?';el.setAttribute('aria-label',on?d.names[sym[i]]:'翻開模組 '+(i+1));el.classList.toggle('lit',on);el.setAttribute('aria-pressed',String(on))};
   for(let i=0;i<sym.length;i++)$('matchKey'+i).onclick=()=>{if(!live(s)||s.pending||s.locked||s.selected.has(i)||s.first===i||s.ready)return;
    s.flipped.add(i);flip(i,true);
    if(s.first<0){s.first=i;paint(true);return}
    const j=s.first;s.first=-1;
    if(sym[i]===sym[j]){s.selected.add(i);s.selected.add(j);$('matchKey'+i).disabled=$('matchKey'+j).disabled=true;updateInput(s,s.selected.size/2,4);refresh();beep(560+s.selected.size*25);checkReady(s,s.selected.size===8)}
    else{s.locked=true;updateInput(s,s.selected.size/2,4,'retry');$(feedback).textContent='類別不同，請重新配對';beep(180);s.timer=setTimeout(()=>{if(!live(s))return;for(const k of [i,j]){s.flipped.delete(k);flip(k,false)}s.locked=false;s.timer=0;refresh();paint(true)},600)}
   };refresh();
  }
  paint(true);return s;
 }
 function openTask(t){if(t.done||!assignedTasks().includes(t)||RemakeDamage.state().preview||!defs[t.type])return;return open(t,defs[t.type],()=>complete(t))}
 function openRepair(n,commit){const d=repairs[n.id];if(!d)return;return open(n,{...d,kind:'sequence',confirm:'確認修復',instruction:'依安全序列接通三個模組，確認後才提交維修。'},commit,true)}
 function line(g,points,color,width=2){g.beginPath();for(const [i,p] of points.entries())i?g.lineTo(...p):g.moveTo(...p);g.strokeStyle=color;g.lineWidth=width;g.lineJoin='round';g.lineCap='round';g.stroke()}
 function text(g,t,x,y,size=13,color='#d8f0f9',bold=false,align='left'){g.font=(bold?'bold ':'')+size+'px system-ui';g.fillStyle=color;g.textAlign=align;g.fillText(t,x,y)}
 function dot(g,x,y,r,c,edge){ell(g,x,y,r,r,c,edge,1.5)}
 function paint(force=false){
  const s=active;if(!s||!live(s)||!force&&clock-paintAt<.14)return;paintAt=clock;
  const d=s.d,c=$('taskConsole');if(!c?.getContext)return;const g=c.getContext('2d'),W=c.width||480,H=c.height||150,tone=d.tone,good='#9af5d1',dim='#345463',bad='#ff9d75';
  let timerLabel=null,timerUrgent=false;
  if(s.repair){const raw=RemakeDamage.context(),seconds=raw.remaining;const val=raw.paused?'倒數暫停':seconds==null?'同步中':Math.ceil(Math.max(0,seconds))+' 秒';if($('stationClock').textContent!==val)$('stationClock').textContent=val;timerLabel=val;timerUrgent=seconds!=null&&seconds<=12&&!raw.paused;$('stationClock').classList.toggle('urgent',timerUrgent)}
  g.clearRect(0,0,W,H);const bg=g.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#112b3d');bg.addColorStop(1,'#091b29');g.fillStyle=bg;g.fillRect(0,0,W,H);
  g.save();g.strokeStyle='#3b68782d';g.lineWidth=1;for(let x=16;x<W;x+=24){g.beginPath();g.moveTo(x,26);g.lineTo(x,H-12);g.stroke()}for(let y=26;y<H;y+=24){g.beginPath();g.moveTo(13,y);g.lineTo(W-13,y);g.stroke()}g.restore();
  text(g,d.panel,17,20,12,tone,true);text(g,s.pending?'同步確認':s.ready?'已就緒':s.mode==='retry'?'輸入錯誤':'操作中',W-17,20,12,s.pending?tone:s.ready?good:s.mode==='retry'?bad:'#9ab6c4',true,'right');if(timerLabel!==null)text(g,timerLabel,W/2,20,13,timerUrgent?'#ffb09d':'#ffe1ad',true,'center');
  if(d.kind==='sequence'){
   const n=d.order.length,positions=Object.fromEntries(d.order.map((k,i)=>[k,[54+i*(W-108)/Math.max(1,n-1),s.t.type==='nav'?(i%2===0?68:94):76]]));
   for(let i=1;i<n;i++){const a=positions[d.order[i-1]],b=positions[d.order[i]];line(g,[a,b],s.step>i?good:dim,4)}
   if(s.t.type==='engine'){for(let i=0;i<n;i++){const [x,y]=positions[d.order[i]];ell(g,x,y,33,33,null,tone+'60',2);for(let a=0;a<6;a++){const ang=a*Math.PI/3;line(g,[[x+Math.cos(ang)*25,y+Math.sin(ang)*25],[x+Math.cos(ang)*29,y+Math.sin(ang)*29]],tone,2)}}}
   if(s.t.type==='comms'){for(let i=0;i<n;i++){const [x,y]=positions[d.order[i]],ps=[];for(let k=0;k<=30;k++)ps.push([x-34+k*2.2,y-28+Math.sin(k*(i+1)*.45)*8]);line(g,ps,s.selected.has(d.order[i])?good:tone+'90',1.5)}}
   for(let i=0;i<n;i++){const k=d.order[i],[x,y]=positions[k],on=s.selected.has(k),next=s.step===i;
    dot(g,x,y,18,on?'#25554e':'#132c3d',on?good:next?tone:dim);text(g,on?'✓':String(k),x,y+5,16,on?good:tone,true,'center');text(g,d.labels[k-1],x,y+32,11,on?good:'#c0d5df',false,'center')
   }
  }else if(d.kind==='switch'){
   const n=d.labels.length,oxy=s.t.type==='oxygen';line(g,[[35,113],[W-35,113]],s.ready?good:dim,3);
   for(let i=0;i<n;i++){const x=40+i*(W-80)/Math.max(1,n-1),on=s.selected.has(i);line(g,[[x,113],[x,66]],on?good:dim,3);
    rr(g,x-24,39,48,51,oxy?20:8,'#112c3e',on?good:dim,1.5);if(oxy){rr(g,x-17,on?46:69,34,on?33:10,9,on?'#74dbbb':'#516a70');line(g,[[x-14,52],[x+14,52]],'#dae9df',1.5)}
    else{rr(g,x-12,on?45:66,24,14,4,on?good:'#567584');dot(g,x,83,3.4,on?good:'#866b52','#203645')}
    text(g,d.labels[i],x,132,10,on?good:'#b2c6d1',false,'center');
   }
  }else if(d.kind==='gauge'){
   const x=36,w=W-72,y=66,ok=s.value>=d.min&&s.value<=d.max;
   rr(g,x,y,w,22,8,'#12222e','#527382',1.2);rr(g,x+w*d.min/100,y+2,w*(d.max-d.min)/100,18,4,'#367d67','#9cf6cc',1);
   const px=x+w*s.value/100;line(g,[[px,y-10],[px,y+30]],ok?good:bad,3);poly(g,[[px-6,y-13],[px+6,y-13],[px,y-3]],ok?good:bad);
   for(const v of [0,25,50,75,100]){line(g,[[x+w*v/100,y+23],[x+w*v/100,y+29]],dim,1.5);text(g,String(v),x+w*v/100,y+43,10,'#b0c9d3',false,'center')}
   text(g,s.value+'%',W/2,51,24,ok?good:tone,true,'center');text(g,'安全 '+d.min+'–'+d.max+'%',W/2,139,11,good,false,'center');
  }else{
   for(let i=0;i<8;i++){const x=27+(i%4)*109,y=39+Math.floor(i/4)*47,matched=s.selected.has(i),shown=matched||s.flipped.has(i);rr(g,x,y,102,41,8,matched?'#234d49':'#173344',matched?good:shown?tone:dim,1.5);text(g,shown?d.symbols[i]+' '+d.names[d.symbols[i]]:'?  未掃描',x+51,y+25,12,matched?good:shown?tone:'#9db4c2',true,'center')}
  }
 }
 // Registered equipment indicator reflects only aggregated station condition, never a private task.
 let registered=null;
 function device(g,p,fault,damage){
  if(!registered)registered=new Set([...RemakeDamage.taskLinks.flat(),...[...RemakeDamage.crisisLinks.values()].flat()]);
  if(!registered.has(p))return;
  const [x,y]=iso(p.x,p.y),critical=!!fault&&fault.kind!=='task',color=critical?'#ff9677':fault?'#f2c27a':damage?.blackout?'#8299ae':'#8ef5d3';
  const x2=x+26,y2=y-20;g.save();rr(g,x2-11,y2-9,22,15,5,'#0a2030ee',color,1.2);text(g,critical?'!':fault?'!':damage?.blackout?'–':'✓',x2,y2+2,11,color,true,'center');g.restore()
 }
 return {openTask,openRepair,end,paint,device,snapshot:()=>active?{type:active.t.type,id:active.t.id||null,ready:active.ready,pending:active.pending,step:active.step,value:active.value,mode:active.mode,selected:[...active.selected]}:null};
})();
