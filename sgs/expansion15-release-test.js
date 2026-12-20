'use strict';
// A later teammate/bot confirmation must not invalidate an unchanged hero offer.
// Unrelated revisions, invalid heroes, duplicate selections and stale gameplay remain guarded.
const assert=require('node:assert/strict'), {act,sweep}=require('./server');
const real=Date.now;let now=real();Date.now=()=>now;
try{
 const h=act({action:'create',name:'Release host',capacity:4});
 const j=act({action:'join',name:'Release guest',code:h.code});
 const go=(p,action,extra={})=>act({action,code:h.code,secret:p.secret,...extra});
 go(h,'fillBots');go(h,'ready');go(j,'ready');
 const before=go(h,'state').revision;go(h,'start');
 let hv,jv;
 for(let i=0;i<20;i++){
  hv=go(h,'state');jv=go(j,'state');
  if(hv.phase==='select')break;
  for(const [p,v] of [[h,hv],[j,jv]])if(v.offers.length)go(p,'select',{hero:v.offers[0].name,revision:v.revision});
  now+=1000;sweep();
 }
 hv=go(h,'state');jv=go(j,'state');
 const [p,v]=hv.offers.length?[h,hv]:[j,jv];assert(v.offers.length&&v.phase==='select');
 const hero=v.offers[0].name, rev=v.revision;
 // A bot/peer chooses after the human receives the offer.
 for(let i=0;i<8&&go(p,'state').revision===rev;i++){now+=1000;sweep();}
 const later=go(p,'state');assert(later.revision>rev);assert.deepEqual(later.offers,v.offers);
 assert.throws(()=>go(p,'select',{hero,revision:before}),/過期/);
 assert.throws(()=>go(p,'select',{hero,revision:later.revision+1}),/過期/);
 assert.throws(()=>go(p,'select',{hero:'不在選項內',revision:rev}),/過期/);
 const selected=go(p,'select',{hero,revision:rev});assert.equal(selected.players.find(q=>q.id===selected.me).hero,hero);
 assert.throws(()=>go(p,'select',{hero,revision:rev}),/過期/);
 assert.throws(()=>go(p,'end',{revision:rev}),/過期/);
 console.log('PASS unchanged hero offers survive peer/bot revision; pre-offer/future/invalid/duplicate and stale gameplay rejected');
}finally{Date.now=real}
