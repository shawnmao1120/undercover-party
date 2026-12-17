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
 const grace=v.waiting121.grace*1000;
 now+=Math.floor(grace*.4);v=go(p,'state');assert.equal(v.players.find(x=>x.id===h.me).online,grace*.4<15000);assert.equal(v.host,h.me);
 v=go(h,'state');assert.equal(v.me,h.me);assert.equal(v.host,h.me);assert.equal(v.players.find(x=>x.id===h.me).online,true);
 now+=Math.floor(grace*.7);go(p,'state');now+=Math.floor(grace*.3)+100;v=go(p,'state');assert.equal(v.host,p.me);assert.equal(v.players.length,1);assert.throws(()=>go(h,'state'),e=>e.roomStatus121==='seat_expired');
 console.log('PASS duplicate, stale, invalid credential, offline, host migration, reconnect');
}finally{Date.now=real}
