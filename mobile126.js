/* RC1: mobile navigation delegates to the existing lobby and parent bridge. */
(()=>{
 'use strict';
 const by=id=>document.getElementById(id), shell=document.querySelector('.shell'), main=shell.querySelector('.main');
 const mode=matchMedia('(max-width:820px), (max-width:1000px) and (max-height:540px) and (pointer:coarse)');
 const icons={home:'<path d="M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',rooms:'<path d="M4 5h16v14H4zM4 10h16M9 15h6"/>',star:'<path d="m12 3 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9z"/>',players:'<circle cx="9" cy="8" r="3"/><path d="M2.5 20v-3a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v3M17 5a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3.5 4v2"/>',more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',notice:'<path d="M18 8a6 6 0 0 0-12 0v5l-2 3h16l-2-3zM10 20h4"/>',chat:'<path d="M21 11.5a8 8 0 0 1-8 8H7l-4 2v-5a8 8 0 0 1-1-4.5 9.5 9.5 0 0 1 19-0.5zM7 12h.01M12 12h.01M17 12h.01"/>'};
 function button(id,label,icon,fn){
  const b=document.createElement('button');b.type='button';b.id=id;
  if(icon)b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[icon]+'</svg>';
  const t=document.createElement('span');t.textContent=label;b.append(t);b.onclick=fn;return b;
 }
 const header=document.createElement('header');header.id='mobileHeader126';
 const brand=document.createElement('div');brand.className='mobileBrand126';brand.innerHTML='♛ PARTY WORLD<span>海龜桌遊王國</span>';
 const actions=document.createElement('div');actions.className='mobileHeaderActions126';
 const profile=button('mobileProfile126','個人','profile',()=>by('profile').click());
 const notice=button('mobileNotice126','通知','notice',()=>by('noticeCenterButton119').click());
 notice.setAttribute('aria-haspopup','dialog');
 const badge=document.createElement('span');badge.id='mobileNoticeBadge126';badge.hidden=true;notice.append(badge);
 const chat=button('mobileChat126','聊天','chat',()=>bridge?.otherChat?.());
 actions.append(profile,notice,chat);header.append(brand,actions);shell.prepend(header);
 const nav=document.createElement('nav');nav.id='mobileNav126';nav.setAttribute('aria-label','手機版主要導覽');
 const more=document.createElement('dialog');more.id='mobileMore126';more.setAttribute('aria-labelledby','mobileMoreTitle126');
 const mh=document.createElement('header'),mt=document.createElement('h2');mt.id='mobileMoreTitle126';mt.textContent='更多功能';
 const close=button('mobileMoreClose126','關閉',null,()=>more.close());
 mh.append(mt,close);const menu=document.createElement('div');menu.className='mobileMenu126';more.append(mh,menu);
 const footer=document.createElement('footer');footer.textContent='V3.8.0 RC2.2';more.append(footer);document.body.append(more);
 let isPeople=false,gameScroll=0;
 function setPeople(on,restore=true){
  if(on===isPeople)return;
  if(on)gameScroll=window.scrollY;
  isPeople=on;document.body.classList.toggle('mobile126-people',on);
  if(mode.matches)window.scrollTo(0,on?0:restore?gameScroll:0);
  paint();
 }
 const originalView=v=>shell.querySelector('.left [data-view="'+v+'"]');
 function showGames(v){setPeople(false,false);originalView(v)?.click();window.scrollTo(0,0);paint()}
 function openRooms(){by('quick').click()}
 const home=button('mobileHome126','大廳','home',()=>showGames('全部'));
 const rooms=button('mobileRooms126','房間','rooms',openRooms);rooms.setAttribute('aria-haspopup','dialog');
 const fav=button('mobileFav126','收藏','star',()=>showGames('收藏'));
 const players=button('mobilePlayers126','玩家','players',()=>setPeople(true));
 const extra=button('mobileExtra126','更多','more',()=>{more.showModal();paint()});extra.setAttribute('aria-haspopup','dialog');extra.setAttribute('aria-controls',more.id);
 nav.append(home,rooms,fav,players,extra);document.body.append(nav);
 function menuProxy(id,orig,action){
  const b=button(id,orig.textContent.trim(),null,()=>{more.close();action?action():orig.click()});menu.append(b);
  return {b,orig};
 }
 const proxies=[
  menuProxy('mobileRecent126',originalView('最近'),()=>showGames('最近')),
  menuProxy('mobileCenter126',by('profile')),menuProxy('mobileSettings126',by('settings')),
  menuProxy('mobileBulletin126',by('bulletinOpen122')),menuProxy('mobileHealth126',by('health121')),
  menuProxy('mobileMotion126',by('motion')),menuProxy('mobileSound126',by('sound7'))
 ];
 function paint(){
  // Use current library state, not a parallel collection or search state.
  const selected=isPeople?players:view==='收藏'?fav:view==='最近'?extra:home;
  for(const b of [home,fav,players,extra]){if(b===selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
  extra.setAttribute('aria-expanded',String(more.open));
  for(const {b,orig} of proxies){
   const text=orig.textContent.trim().replace(/　+/g,' ');
   if(b.firstElementChild.textContent!==text)b.firstElementChild.textContent=text;
  }
  const nb=by('noticeBadge119');
  if(nb){badge.hidden=nb.hidden||!nb.textContent.trim();if(badge.textContent!==nb.textContent)badge.textContent=nb.textContent}
 }
 const obs=new MutationObserver(paint);
 for(const n of [originalView('全部'),originalView('收藏'),originalView('最近'),by('noticeBadge119'),...proxies.map(x=>x.orig)]){
  if(n)obs.observe(n,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-pressed','hidden','class']});
 }
 // Category buttons can change the library view without navigation.
 main.addEventListener('click',e=>{if(e.target.closest('[data-view]'))paint()});
 more.addEventListener('close',paint);
 mode.addEventListener('change',e=>{
  if(!e.matches){if(more.open)more.close();setPeople(false);window.scrollTo(0,0)}
  paint();
 });
 paint();
})();
