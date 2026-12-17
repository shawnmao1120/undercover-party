/* Beta 1.27: small-screen waiting room. Reuse the real seats, settings,
   start/ready controls and chat DOM. No duplicate room state or API requests. */
(()=>{
 'use strict';
 const $=id=>document.getElementById(id);
 const hall=$('hall'),inside=$('inside7'),table=$('table14'),ready=$('ready8'),seats=$('seats7'),controls=$('sgsHost7'),log=$('messages14');
 const mq=matchMedia('(max-width:820px), (max-width:1000px) and (max-height:540px) and (pointer:coarse)');
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n};
 const root=el('section');root.id='roomMobile127';root.hidden=true;
 const header=el('div','roomMobileHead127'),tabs=el('div','roomTabs127');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','房間分頁');
 const content=el('div','roomContent127'),footer=el('div','roomFooter127');
 const panes={},buttons={},scrolls={};
 const names={seats:'座位',settings:'設定',chat:'聊天',more:'更多'};
 for(const [key,name] of Object.entries(names)){
  const pane=el('section','roomPane127');pane.id='roomPane127-'+key;pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby','roomTab127-'+key);pane.hidden=true;
  const btn=el('button','roomTab127',name);btn.type='button';btn.id='roomTab127-'+key;btn.setAttribute('role','tab');btn.setAttribute('aria-controls',pane.id);btn.onclick=()=>choose(key);tabs.append(btn);
  buttons[key]=btn;panes[key]=pane;content.append(pane);
 }
 const unreadBadge=el('span','roomUnread127');unreadBadge.hidden=true;buttons.chat.append(unreadBadge);
 const settingsEmpty=el('p','roomEmpty127','此房間沒有可調整的設定。');panes.settings.append(settingsEmpty);
 const moreTools=el('div','roomMoreTools127');panes.more.append(moreTools);
 const moreSocial=el('div','roomMoreSocial127');panes.more.append(moreSocial);
 root.append(header,tabs,content,footer);inside.append(root);
 const records=[];
 const points=[
  [table.querySelector('.room-head'),header],[seats,panes.seats],
  [controls,panes.settings],[$('roomChat14'),panes.chat],
  [$('roomTools9'),moreTools],[$('roomInviteCenter114'),moreSocial],
  [$('roomFriends118'),moreSocial],[$('roomNotice119'),moreSocial],
  [$('roomBulletin122'),moreSocial],[$('sampleInvite'),panes.more],[ready,footer]
 ];
 // Placeholders preserve original desktop order and DOM identity, including
 // pending text, event handlers and in-progress settings/chat.
 for(const [node,dest] of points){const anchor=document.createComment('mobile127:'+node.id);node.before(anchor);records.push({node,dest,anchor})}
 let mounted=false,tab='seats',room='',unread=0,seen=new Set(),baseline=false;
 function paintBadge(){
  unreadBadge.hidden=unread===0;unreadBadge.textContent=unread>99?'99+':String(unread);
  buttons.chat.setAttribute('aria-label',unread?'聊天，'+unread+' 則新訊息':'聊天');
 }
 function choose(key,focus=false){
  if(!panes[key])return;
  if(mounted)scrolls[tab]=panes[tab].scrollTop;
  tab=key;
  root.dataset.tab=key;
  for(const k of Object.keys(panes)){
   const active=k===key;
   panes[k].hidden=!active;buttons[k].setAttribute('aria-selected',String(active));buttons[k].tabIndex=active?0:-1;
  }
  if(mounted){
   panes[key].scrollTop=scrolls[key]||0;
   if(key==='chat'){
    unread=0;paintBadge();
    requestAnimationFrame(()=>{if(mounted&&tab==='chat'){log.scrollTop=log.scrollHeight;$('latest14').hidden=true}});
   }
   if(focus)buttons[key].focus({preventScroll:true});
  }
 }
 tabs.addEventListener('keydown',e=>{
  const all=Object.keys(panes),i=all.indexOf(tab);let next;
  if(e.key==='ArrowRight')next=all[(i+1)%all.length];
  else if(e.key==='ArrowLeft')next=all[(i+all.length-1)%all.length];
  else if(e.key==='Home')next=all[0];else if(e.key==='End')next=all.at(-1);
  if(next){e.preventDefault();choose(next,true)}
 });
 function reset(id){
  room=id;seen=new Set();baseline=false;unread=0;
  for(const k of Object.keys(scrolls))delete scrolls[k];
  choose('seats');for(const k of Object.keys(scrolls))delete scrolls[k];
  panes.seats.scrollTop=0;paintBadge();
 }
 function reconcile(){
  const active=mq.matches&&hall.open&&!inside.hidden;
  if(active&&!mounted){
   mounted=true;for(const {node,dest} of records)dest.append(node);
   settingsEmpty.hidden=!controls.hidden;
   root.hidden=false;hall.classList.add('mobileRoom127');choose(tab);
  }else if(!active&&mounted){
   mounted=false;hall.classList.remove('mobileRoom127');root.hidden=true;
   for(const {node,anchor} of records)anchor.after(node);
   // A desktop view displays chat in its original sidebar.
   if(!mq.matches){unread=0;paintBadge()}
  }
  settingsEmpty.hidden=!controls.hidden;
 }
 const observer=new MutationObserver(reconcile);
 observer.observe(hall,{attributes:true,attributeFilter:['open']});
 observer.observe(inside,{attributes:true,attributeFilter:['hidden']});
 observer.observe(controls,{attributes:true,attributeFilter:['hidden']});
 mq.addEventListener('change',reconcile);
 // Hooks use the same filtered room messages as the existing room-chat renderer.
 // First snapshot is history, not unread; seen IDs survive list truncation.
 window.pwMobileRoom127={
  reset,
  chat(id,list,self){
   if(id!==room)reset(id);
   if(!baseline){for(const m of list)seen.add(String(m.id));baseline=true;return}
   for(const m of list){
    const mid=String(m.id);if(seen.has(mid))continue;seen.add(mid);
    if(mounted&&tab!=='chat'&&m.sender!==self)unread++;
   }
   // Bound book-keeping for unusually long rooms while retaining current window.
   if(seen.size>4096)seen=new Set(list.map(m=>String(m.id)));
   paintBadge();
  }
 };
 choose('seats');reconcile();
})();
