'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8'),html=read('whitechapel.html'),desktop=read('whitechapel.js'),mobile=read('wc134.js');
const source=html.split('/* WC380_POLICE_ORDER_START */')[1].split('/* WC380_POLICE_ORDER_END */')[0];
const ctx=vm.createContext({});vm.runInContext(source+';this.info=wcPoliceTurnInfo',ctx);
for(const phase of ['deploy','move','action'])for(let i=0;i<5;i++)for(const active of [true,false]){
 const r=ctx.info({g:{phase},turnInfo:{currentDetective:i,active,actors:['測試玩家']}});
 assert.equal(r.index,i);assert.equal(r.own,active);assert.match(r.text,new RegExp('警探 '+(i+1)+'/5'));assert.match(r.text,active?/輪到你/:/等待操作/);
}
for(const phase of ['setup','crime','jack','nightEnd','end'])assert.equal(ctx.info({g:{phase},turnInfo:{currentDetective:0}}),null);
assert.match(desktop,/\$\('who'\)\.value=String\(next.index\);q.i=next.index/);
assert.match(desktop,/state\?\.turnInfo\?\.policeTurn/);
assert.match(mobile,/move\(\$\('wcPoliceTurn'\),bar\)/);
assert.match(html,/wcCurrentDetectiveRing/);
console.log('PASS current piece and owner label, auto index selection, public ring and mobile order');
