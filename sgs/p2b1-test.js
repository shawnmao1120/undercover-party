'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {create,VERSION}=require('./p2-stats');
let n=0;function test(name,fn){fn();console.log('PASS',name);n++}
const player=(role,bot=false)=>({role,bot,offers:['甲','乙']});
test('initial bot, manual full, assisted by action or prior departure remain distinct; no live data',()=>{
 const b=create(()=>123),a=player('主公'),c=player('忠臣'),d=player('反賊',true),e=player('內奸');
 const r={matchId:'hidden',players:[a,c,d,e]};b.begin(r);
 b.select(r,a,'甲',true);b.select(r,c,'乙',true);b.assist(r,c);b.select(r,d,'乙',false);
 b.assist(r,e);e.bot=true;b.select(r,e,'甲',false);
 assert.equal(b.snapshot(['甲','乙']).completedMatches,0);
 r.winner='主公與忠臣';assert(b.finish(r));assert(!b.finish(r));
 const s=b.snapshot(['甲','乙']);assert.equal(s.version,VERSION);assert.deepEqual(s.selected,{manual:2,automatic:2});assert.deepEqual(s.gameplay,{human:1,assisted:2,bot:1});
 assert.deepEqual(s.baselines.human.主公,{picked:1,wins:1});assert.deepEqual(s.baselines.assisted.忠臣,{picked:1,wins:1});
 assert.equal(s.heroes[0].assisted.內奸.picked,1);assert.equal(s.heroes[1].bot.反賊.picked,1);assert.equal(s.heroes[0].bot.內奸.picked,0);
 assert(!JSON.stringify(s).includes('hidden'));
});
test('new match resets assistance; timeout selection counted assisted; abandoned unfinished excluded',()=>{
 const b=create(),a=player('主公'),r={matchId:'1',players:[a]};b.begin(r);b.select(r,a,'甲',true);b.assist(r,a);r.winner='反賊';b.finish(r);
 r.matchId='2';r.winner=null;b.begin(r);b.select(r,a,'乙',true);r.winner='主公與忠臣';b.finish(r);
 r.matchId='3';r.winner=null;b.begin(r);b.select(r,a,'甲',false);r.winner='反賊';b.finish(r);
 r.matchId='4';r.winner=null;b.begin(r);b.select(r,a,'乙',true);
 const s=b.snapshot(['甲','乙']);assert.equal(s.completedMatches,3);assert.deepEqual(s.gameplay,{human:1,assisted:2,bot:0});assert.equal(s.heroes[1].human.主公.wins,1);
});
test('battle status not removed in battle, stale removed after leave, genuine waiting/error preserved',()=>{
 const src=fs.readFileSync(require.resolve('./mobile135.js'),'utf8').split('// P2 Beta 1: clear only')[1].split('(()=>{')[1];
 let battle=true,phase=true,cleared=0,attention=true,cb;
 const status={querySelector:s=>phase?{}:null,replaceChildren(){cleared++;phase=false},removeAttribute(){attention=false}};
 const body={classList:{contains:()=>battle}},document={body,getElementById:()=>status};
 class MutationObserver{constructor(f){cb=f}observe(){}}
 vm.runInNewContext('(()=>{'+src,{document,MutationObserver});
 assert.equal(cleared,0);battle=false;cb();assert.equal(cleared,1);assert(!attention);
 cb();assert.equal(cleared,1);phase=true;cb();assert.equal(cleared,2);
 battle=true;phase=true;cb();assert.equal(cleared,2);
});
console.log(n+' Beta 1 scenarios passed');
