/* Activated only by the existing same-origin platform iframe. */
(()=>{
 const root=document.documentElement;
 if(!root.classList.contains('raPlatform19'))return;
 let mobile=false,tab='game';
 function update(){
  if(!mobile)return;
  // Disasters require the current player's private collection choices.
  const forced=typeof g!=='undefined'&&g?.phase==='disaster'&&g.turn===me;
  root.dataset.ra133View=forced?'role':tab;
  root.classList.toggle('ra133Forced',!!forced);
 }
 window.raMobile133=(enabled,t)=>{
  mobile=!!enabled;tab=t==='role'?'role':'game';root.classList.toggle('ra133',mobile);
  if(mobile)update();else{delete root.dataset.ra133View;root.classList.remove('ra133Forced')}
 };
 // Existing engine renders on every revision and when selecting a collection.
 const original=render;
 render=function(...args){const ret=original.apply(this,args);update();return ret};
 // On selecting a player, show their existing public collection without changing the turn.
 document.getElementById('players').addEventListener('click',e=>{
  if(mobile&&e.target.closest('.player')){try{parent.PWGame129?.go('role')}catch{}}
 });
 try{parent.PWBoard133?.tab(parent.document.body.dataset.pw129Tab||'game')}catch{}
})();
