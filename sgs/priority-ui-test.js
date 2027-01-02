'use strict';
// Runs the actual two UI enhancement blocks in Chromium with a minimal host
// fixture standing in for the existing game's independent rendering/network functions.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const code=fs.readFileSync(path.join(__dirname,'mobile135.js'),'utf8').split('// Public harvest P0 —')[1];
if(!code)throw Error('No public harvest UI');
const script='// Public harvest P0 —'+code;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{for(const viewport of [{width:1280,height:800},{width:844,height:390},{width:390,height:844}]){
 const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<!doctype html><html><head></head><body class="battle"><dialog id="choiceDialog">原有響應視窗</dialog><div id="actions"><button>♥3 桃</button><button>其他技能</button></div><div id="status"></div></body></html>');
 await page.addScriptTag({content:`
 let pw17State=null,requests=[],baseViews=[],fxViews=[];
 const fixture='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
 const sourceCards={桃:fixture,殺:fixture},newArt={桃:true,殺:true},shortEffects={桃:'回復1點體力',殺:'造成1點傷害'},descriptions={};let effectsEnabled=true;
 function syncChoice(v){baseViews.push(v.pending?.actor);let d=document.querySelector('#choiceDialog');if(v.pending?.actor===v.me){if(!d.open)d.showModal()}else if(d.open)d.close()}
 function battleEffects(v){fxViews.push(v.phase)}
 async function call(action,a){requests.push({action,a})}
 function skillDialog(id,title){const d=document.createElement('dialog');d.id=id;const h=document.createElement('h2');h.textContent=title;d.append(h);document.body.append(d);d.addEventListener('close',()=>d.remove());return d}
 function skillBtn(p,t,f){const b=document.createElement('button');b.textContent=t;b.onclick=f;p.append(b);return b}
 function sgsRc2Warn(msg){document.getElementById('status').textContent=msg}
 function snapshot(v){pw17State=v;syncChoice(v);battleEffects(v)}
 const players=[{id:'a',name:'A',hero:'張飛',alive:true,equip:{}},{id:'b',name:'B',hero:'陸遜',alive:true,equip:{armor:{name:'仁王盾'}}}];
 const v={started:true,code:'TEST',matchId:'one',revision:1,serverNow:Date.now(),deadline:Date.now()+60000,turn:'a',me:'a',players,hand:[{id:11,name:'殺',suit:'♠'},{id:12,name:'殺',suit:'♥'},{id:13,name:'閃',suit:'♣'},{id:14,name:'無懈可擊',suit:'♠',rank:5}],phase:'harvest',pool:[{id:20,name:'桃',suit:'♥',rank:3},{id:21,name:'殺',suit:'♣',rank:8}],pending:{actor:'a',cardName:'五穀豐登'},harvestPublic:{id:1,source:'a',order:['a','b'],current:'a',cards:[{id:20,name:'桃',suit:'♥',rank:3,pickedBy:null},{id:21,name:'殺',suit:'♣',rank:8,pickedBy:null}],skipped:[],complete:false}};
 `});
 await page.addScriptTag({content:script});
 await page.evaluate(()=>snapshot(v));
 assert.equal(await page.locator('#pwHarvestModal').count(),0);assert.equal(await page.locator('#choiceDialog').evaluate(d=>d.open),false);assert.equal(await page.locator('#pwHarvestPublic').evaluate(d=>getComputedStyle(d).zIndex),'24');assert.equal(await page.locator('#pwHarvestPublic .phFace img').count(),2);assert.equal(await page.locator('#pwHarvestPublic .phFace img').first().evaluate(i=>i.complete&&i.naturalWidth>0),true);assert(await page.getByText('回復1點體力',{exact:true}).isVisible());assert.equal(await page.locator('#actions .phLegacyPick').count(),1);
 assert(await page.getByText('輪到你選牌',{exact:false}).isVisible());
 await page.locator('[data-card-id="20"]').click();assert.deepEqual(await page.evaluate(()=>requests.at(-1)),{action:'respond',a:{cardId:20}});
 await page.evaluate(()=>snapshot({...v,revision:2,pending:{actor:'b',cardName:'五穀豐登'},harvestPublic:{...v.harvestPublic,current:'b',cards:[{...v.harvestPublic.cards[0],pickedBy:'a'},v.harvestPublic.cards[1]]}}));
 assert(await page.locator('[data-card-id="20"]').isDisabled());assert(await page.locator('[data-card-id="21"]').isDisabled());assert(await page.getByText('✓ 張飛 · A（你）',{exact:true}).isVisible());
 await page.evaluate(()=>snapshot({...v,revision:3,phase:'counter',pending:{actor:'a',cardName:'五穀豐登',counterCount:0}}));
 assert(await page.locator('#choiceDialog').evaluate(d=>d.matches(':modal')));assert(await page.locator('#pwHarvestPublic').evaluate(d=>d.classList.contains('phDock')));assert(await page.locator('#pwHarvestPublic [data-card-id="20"]').isDisabled());assert.equal(await page.evaluate(()=>baseViews.at(-1)),'a');assert.deepEqual(await page.evaluate(()=>requests.at(-1)),{action:'respond',a:{cardId:20}});
 await page.evaluate(()=>snapshot({...v,phase:'lianying',pending:{actor:'a',skillName:'連營'}}));
 assert.equal(await page.locator('#pwHarvestModal').count(),0);assert(await page.locator('#choiceDialog').evaluate(d=>d.matches(':modal')));assert(await page.locator('#pwHarvestPublic').isVisible());
 await page.evaluate(()=>snapshot({...v,phase:'play',pending:null,harvestPublic:null}));
 assert.equal(await page.locator('#pwHarvestPublic').isVisible(),false);
 await page.evaluate(()=>{void call('play',{cardId:11,target:'b'})});
 assert(await page.getByText('仁王盾・攻擊提醒').isVisible());
 await page.getByRole('button',{name:'取消攻擊'}).click();assert.deepEqual(await page.evaluate(()=>requests.at(-1)),{action:'respond',a:{cardId:20}});
 await page.evaluate(()=>{void call('play',{cardId:11,target:'b'})});
 await page.getByRole('button',{name:'仍要使用殺'}).click();assert.deepEqual(await page.evaluate(()=>requests.at(-1)),{action:'play',a:{cardId:11,target:'b'}});
 await page.evaluate(()=>call('play',{cardId:12,target:'b'}));assert.deepEqual(await page.evaluate(()=>requests.at(-1)),{action:'play',a:{cardId:12,target:'b'}});
 await page.evaluate(()=>{snapshot({...v,phase:'play',pending:null,harvestPublic:null,cards14:{armorOff:['b']}});return call('play',{cardId:11,target:'b'})});assert.equal(await page.locator('#sgsShieldConfirm').count(),0);
 await page.evaluate(()=>{snapshot({...v,phase:'play',pending:null,harvestPublic:null,players:[{...players[0],equip:{weapon:{name:'青釭劍'}}},players[1]]});return call('play',{cardId:11,target:'b'})});assert.equal(await page.locator('#sgsShieldConfirm').count(),0);
 await page.evaluate(()=>{snapshot({...v,phase:'play',pending:null,harvestPublic:null,players:[{...players[0],equip:{weapon:{name:'丈八蛇矛'}}},players[1]]});void call('play',{cardIds:[11,13],target:'b'})});
 assert(await page.getByText('仁王盾・攻擊提醒').isVisible());await page.getByRole('button',{name:'取消攻擊'}).click();
 await page.evaluate(()=>call('play',{cardIds:[11,12],target:'b'}));assert.equal(await page.locator('#sgsShieldConfirm').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS Chromium',viewport.width+'x'+viewport.height,'existing public-card art / official counter and skill dialogs / FX layer / shield / cancel / bypass');await page.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
