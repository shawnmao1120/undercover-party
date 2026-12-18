'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const html=read('whitechapel.html'),desktop=read('whitechapel.js'),mobile=read('wc134.js');
const source=html.split('/* WC380_HOME_RESULT_START */')[1].split('/* WC380_HOME_RESULT_END */')[0];
const context=vm.createContext({});vm.runInContext(source+';this.outcome=wcHomeOutcome',context);
const outcome=context.outcome;
for(const role of [0,1,2,5]){
 const n=outcome({phase:'nightEnd',night:1,result:'傑克勝利'},role);
 assert.equal(n.kind,'night');assert.match(n.text,/第 1 夜完成：傑克勝利/);
 assert.match(n.text,role===0?/開始下一夜/:/等待傑克/);
 const e=outcome({phase:'end',result:'傑克勝利'},role);
 assert.equal(e.kind,'end');assert.match(e.text,/本局結束：傑克勝利/);
 for(const mode of ['coach','alley'])for(const phase of ['jack','move','action']){
  const a=outcome({phase,jack:'TEST_A',hide:'TEST_A',lastSpecialMove:mode},role);
  if(role===0){assert.equal(a.kind,'private');assert.match(a.text,/本夜尚未結束/)}else assert.equal(a,null);
 }
 assert.equal(outcome({phase:'move',jack:'TEST_A',hide:'TEST_B',lastSpecialMove:'coach'},role),null);
 assert.equal(outcome({phase:'setup',jack:null,hide:null,lastSpecialMove:'coach'},role),null);
}
assert.match(desktop,/wcHomeOutcome\(g,d\.role\)/);assert.match(mobile,/wcHomeOutcome\(g,d\.role\)/);
assert.match(desktop,/d\.role===0&&d\.g&&d\.g\.phase!=='jack'\)\{mode='walk';q\.mode=mode\}/);
assert.match(html,/wc-api6/);
console.log('PASS desktop/mobile home outcome, next-night text, private role guard, completed-turn mode reset and cache version');
