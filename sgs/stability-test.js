const assert=require('node:assert/strict');
const {act}=require('./server');
const real=Date.now;let now=real();Date.now=()=>now;
try {
 const h=act({action:'create',name:'Host',capacity:4});
 const p=act({action:'join',code:h.code,name:'Guest'});
 const go=(u,action,extra={})=>act({action,code:u.code,secret:u.secret,...extra});
 let v=go(p,'state');
 const ready={revision:v.revision,requestId:'ready-once'};
 go(p,'ready',ready); const after=go(p,'state');
 assert.equal(go(p,'ready',ready).revision,after.revision);
 assert.equal(go(p,'state').players.find(x=>x.id===p.me).ready,true);
 assert.throws(()=>go(p,'ready',{revision:v.revision,requestId:'late'}),/過期/);
 assert.throws(()=>go(p,'state',{secret:'invalid'}),/憑證/);
 now+=16000;v=go(p,'state');assert.equal(v.players.find(x=>x.id===h.me).online,false);
 now+=45000;v=go(p,'state');assert.equal(v.host,p.me);
 v=go(h,'state');assert.equal(v.me,h.me);assert.equal(v.host,p.me);assert.equal(v.players.find(x=>x.id===h.me).online,true);
 console.log('PASS duplicate, stale, invalid credential, offline, host migration, reconnect');
}finally{Date.now=real}
