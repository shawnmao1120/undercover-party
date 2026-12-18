'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict');
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
const html=read('whitechapel.html'),desktop=read('whitechapel.js'),mobile=read('wc134.js');
const context=vm.createContext({});vm.runInContext(html.split('/* WC380_SETUP_PROMPT_START */')[1].split('/* WC380_SETUP_PROMPT_END */')[0]+';this.prompt=wcSetupPrompt',context);
const setup=context.prompt;
const first=setup({role:0,g:{phase:'setup',hide:null}});assert.match(first.title,/選擇秘密據點/);
const second=setup({role:0,g:{phase:'setup',hide:'TEST_PRIVATE'}});assert.match(second.title,/選擇目標/);assert.doesNotMatch(second.title,/TEST_PRIVATE/);
for(let role=1;role<6;role++){
 const a=setup({role,g:{phase:'setup'}}),b=setup({role,g:{phase:'setup',hide:'TEST_PRIVATE',targets:['TEST_SECRET']}});
 assert.equal(a.title,b.title);assert.equal(a.own,false);assert.match(a.title,/設定中/);assert.doesNotMatch(a.title,/TEST_/);
}
for(const phase of ['jack','move','action','deploy','nightEnd','end'])assert.equal(setup({role:0,g:{phase}}),null);
assert.match(desktop,/wcPaintSetupPrompt\(guide,d\)/);assert.match(mobile,/wcPaintSetupPrompt\(summary,d\)/);
assert.match(html,/font-size:clamp\(22px,1\.65vw,28px\)/);
console.log('PASS setup titles, private-state guard, phase cleanup and shared desktop/mobile rendering');
