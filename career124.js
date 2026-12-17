/* PARTY WORLD Beta 1.24: private career analysis, independent from game state. */
(() => {
  'use strict';
  const el=id=>document.getElementById(id);
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
  const empty=()=>({games:0,wins:0,losses:0,draws:0,solved:0,unsolved:0});
  const fields=Object.keys(empty());
  const modeLabels={human:'純真人',mixed:'真人＋電腦',legacy:'舊紀錄（未分類）'};
  const outcomeFields=[['wins','勝利'],['losses','敗北'],['draws','和局'],['solved','解謎成功'],['unsolved','未解出']];
  const validStats=x=>x&&fields.every(k=>Number.isInteger(x[k])&&x[k]>=0)&&x.games===fields.slice(1).reduce((a,k)=>a+x[k],0);
  const sum=(x,keys)=>keys.reduce((a,k)=>a+x[k],0);
  const percent=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—';
  const competitive=s=>sum(s,['wins','losses','draws']);
  const puzzles=s=>sum(s,['solved','unsolved']);
  const shortDate=s=>s.slice(5).replace('-','/');
  let seq=0,latest=null;
  const selectors=['pcAnalysisPeriod124','pcAnalysisGame124','pcAnalysisMode124'];
  function filters(){return {period:el(selectors[0]).value,game:el(selectors[1]).value,mode:el(selectors[2]).value}}
  function same(a,b){return selectors.every((_,i)=>a[['period','game','mode'][i]]===b[['period','game','mode'][i]])}
  function showHistory(game,mode,period){
    pcPrepareFilters();
    el('pwHistoryFilter').value=game;el('pwOutcomeFilter').value='all';el('pwPeriodFilter').value=period;el('pwModeFilter124').value=mode;
    pcTab('history');
  }
  function readyData(d,q){
    if(!d||!same(d,q)||d.timezone!=='Asia/Taipei'||![d.total,d.competitive,d.puzzle].every(validStats)||!Number.isInteger(d.activeDays)||d.activeDays<0||d.activeDays>Number(q.period)||!d.games||!d.modes||!Array.isArray(d.buckets))return false;
    const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
    return date(d.start)&&date(d.end)&&d.buckets.length===(q.period==='90'?13:Number(q.period))&&d.buckets.every(b=>date(b.start)&&date(b.end)&&validStats(b.stats))&&Object.values(d.games).every(validStats)&&Object.values(d.modes).every(validStats)&&Object.keys(modeLabels).every(m=>validStats(d.modes[m]))&&d.buckets.reduce((n,b)=>n+b.stats.games,0)===d.total.games;
  }
  function status(msg,kind=''){el('pcAnalysisStatus124').textContent=msg;el('pcAnalysisStatus124').dataset.kind=kind}
  function summaryText(s){return outcomeFields.filter(([k])=>s[k]>0).map(([k,l])=>l+' '+s[k]).join('・')||'尚無已完成對局'}
  function metric(parent,label,val,detail){
    const c=node('div',undefined,'caMetric124');c.append(node('small',label),node('strong',val),node('span',detail));parent.append(c)
  }
  function row(parent,label,stats,game,mode,period,isGame){
    const tr=node('tr');const first=node('td');first.append(node('strong',label));tr.append(first);
    tr.append(node('td',String(stats.games)),node('td',competitive(stats)?percent(stats.wins,competitive(stats)):'—'),node('td',puzzles(stats)?percent(stats.solved,puzzles(stats)):'—'));
    const last=node('td'),b=node('button','紀錄');b.type='button';b.disabled=!stats.games;b.setAttribute('aria-label','查看'+label+'對局紀錄');b.onclick=()=>showHistory(game,mode,period);last.append(b);tr.append(last);
    tr.dataset.game=isGame?game:'';tr.dataset.mode=isGame?'':mode;parent.append(tr)
  }
  function bars(d){
    const root=el('pcActivityChart124'),detail=el('pcActivityDetail124');root.replaceChildren();
    const maxCount=Math.max(0,...d.buckets.map(x=>x.stats.games)),max=Math.max(1,maxCount);
    root.style.setProperty('--count',String(d.buckets.length));
    function select(b,btn){
      root.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===btn)));
      const range=b.start===b.end?b.start:b.start+' ～ '+b.end;
      detail.textContent=range+'：'+b.stats.games+' 場 · '+summaryText(b.stats);
    }
    d.buckets.forEach((bucket,i)=>{
      const col=node('div',undefined,'caColumn124'),btn=node('button',undefined,'caBar124');btn.type='button';
      const count=bucket.stats.games,range=bucket.start===bucket.end?bucket.start:bucket.start+' ～ '+bucket.end;
      btn.setAttribute('aria-label',range+' 完成 '+count+' 場，'+summaryText(bucket.stats));btn.title=range+' · '+count+' 場';btn.setAttribute('aria-pressed','false');
      const stack=node('span',undefined,'caStack124');stack.style.height=count?(100*count/max)+'%':'3px';if(!count)stack.dataset.empty='true';
      for(const [key] of outcomeFields){if(bucket.stats[key]){const seg=node('span');seg.dataset.outcome=key;seg.style.flexGrow=String(bucket.stats[key]);stack.append(seg)}}
      btn.append(stack);btn.onclick=()=>select(bucket,btn);btn.onfocus=()=>select(bucket,btn);
      if(d.buckets.length<=13||i===0||i===d.buckets.length-1||i%5===0)col.append(node('span',shortDate(bucket.start),'caDate124'));
      else col.append(node('span','　','caDate124'));
      col.prepend(btn);root.append(col)
    });
    el('pcActivityScale124').textContent='最多 '+maxCount+' 場／'+(d.period==='90'?'7 日區間':'日');
    const selected=d.buckets.map((b,i)=>[b,i]).reverse().find(([b])=>b.stats.games)||[d.buckets.at(-1),d.buckets.length-1];select(selected[0],root.querySelectorAll('button')[selected[1]]);
  }
  function render(d){
    const q={game:d.game,period:d.period,mode:d.mode};latest=d;
    const m=el('pcAnalysisMetrics124');m.replaceChildren();
    metric(m,'完成對局',String(d.total.games),'活躍 '+d.activeDays+' 天');
    metric(m,'競技勝率',percent(d.competitive.wins,competitive(d.competitive)),d.competitive.wins+' 勝 · '+d.competitive.losses+' 敗 · '+d.competitive.draws+' 和');
    metric(m,'解謎成功率',percent(d.puzzle.solved,puzzles(d.puzzle)),d.puzzle.solved+' 成功 · '+d.puzzle.unsolved+' 未解出');
    metric(m,'遊玩種類',String(Object.keys(d.games).filter(k=>d.games[k].games).length),'所選條件內的遊戲');
    el('pcAnalysisRange124').textContent=d.start+' ～ '+d.end+'（台灣時間）';
    el('pcAnalysisEmpty124').hidden=!!d.total.games;
    bars(d);
    const gr=el('pcAnalysisGames124'),mr=el('pcAnalysisModes124');gr.replaceChildren();mr.replaceChildren();
    for(const [key,v] of Object.entries(d.games).sort((a,b)=>b[1].games-a[1].games||String(a[0]).localeCompare(String(b[0]))))if(v.games&&PW_GAMES[key])row(gr,PW_GAMES[key],v,key,q.mode,q.period,true);
    if(!gr.children.length){const t=node('tr'),td=node('td','沒有符合條件的遊戲戰績');td.colSpan=5;t.append(td);gr.append(t)}
    for(const [key,label] of Object.entries(modeLabels))if(q.mode==='all'||q.mode===key)row(mr,label,d.modes[key],q.game,key,q.period,false);
    el('pcAnalysisResult124').hidden=false;el('pcAnalysisHistory124').disabled=!d.total.games;
    status(d.total.games?'已同步戰績':'尚無符合條件的已完成對局','ok')
  }
  async function refresh(){
    const ticket=++seq,q=filters();latest=null;el('pcAnalysisResult124').hidden=true;el('pcAnalysisHistory124').disabled=true;
    status('讀取戰績分析中…');el('pcAnalysisRetry124').disabled=true;
    try{
      const d=await PW112.post('/api',{action:'career_analysis',visitor,...q});
      if(ticket!==seq||!same(q,filters()))return;
      if(!readyData(d,q))throw Error('資料格式異常');
      render(d)
    }catch(e){if(ticket===seq)status('無法取得戰績分析，請確認連線後按重新整理。','error')}
    finally{if(ticket===seq)el('pcAnalysisRetry124').disabled=false}
  }
  function init(){
    const game=el('pcAnalysisGame124');game.replaceChildren(new Option('全部遊戲','all'),...Object.entries(PW_GAMES).map(([k,v])=>new Option(v,k)));
    selectors.forEach(id=>el(id).addEventListener('change',refresh));
    el('pcAnalysisRetry124').onclick=refresh;
    el('pcAnalysisHistory124').onclick=()=>{if(latest&&same(latest,filters()))showHistory(latest.game,latest.mode,latest.period)};
    el('profileDialog').addEventListener('close',()=>{seq++;latest=null;el('pcAnalysisResult124').hidden=true;el('pcAnalysisHistory124').disabled=true;el('pcAnalysisRetry124').disabled=false});
  }
  init();window.pcAnalysis124={refresh};if(!el('pcAnalysis124').hidden)refresh();
})();
