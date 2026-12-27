const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const storage=new Map(),draws={ellipse:0,fill:0},events={tones:[],gain:[],stops:0};
const no=()=>{},gradient={addColorStop:no};
const g=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,measureText:t=>({width:String(t).length*7}),ellipse(){draws.ellipse++},fill(){draws.fill++}}, {get(o,k){return k in o?o[k]:no}});
class Param {constructor(){this.value=0}setTargetAtTime(v){this.value=v;events.gain.push(v)}setValueAtTime(v){this.value=v}linearRampToValueAtTime(v){this.value=v}exponentialRampToValueAtTime(v){this.value=v}}
class AudioContext{constructor(){this.state='running';this.currentTime=0;this.destination={}}createGain(){return {gain:new Param(),connect:no}}createOscillator(){return {frequency:new Param(),type:'sine',connect:no,start(when){events.tones.push({when,freq:this.frequency.value,type:this.type})},stop(){events.stops++}}}resume(){return Promise.resolve()}}
function browser(width=390,height=844){
 const elements=new Map(),listeners=new Map(),docListeners=new Map();function get(id){if(!elements.has(id)){const classes=new Set(),el={id,value:'',width:id==='bigmap'?800:264,height:id==='bigmap'?575:172,clientWidth:width,clientHeight:height,hidden:true,disabled:false,style:{},classList:{add(...a){a.forEach(x=>classes.add(x))},remove(...a){a.forEach(x=>classes.delete(x))},toggle(k,v){if(v===undefined)v=!classes.has(k);v?classes.add(k):classes.delete(k);return v},contains:k=>classes.has(k)},setAttribute(k,v){this[k]=v},addEventListener:no,getContext:()=>g,getBoundingClientRect:()=>id==='bigmap'?{left:0,top:0,width:380,height:273.125}:id==='joy'?{left:10,top:700,width:108,height:108}:{left:0,top:0,width,height},setPointerCapture:no};elements.set(id,el)}return elements.get(id)}
 const document={hidden:false,getElementById:get,querySelectorAll:()=>[],querySelector:()=>get('dialog'),createElement:()=>get('cache'),addEventListener:(k,v)=>docListeners.set(k,v),activeElement:null,documentElement:get('html')},sandbox={document,window:{AudioContext,addEventListener:(k,v)=>{const old=listeners.get(k);listeners.set(k,old?(...args)=>{old(...args);v(...args)}:v)}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},innerWidth:width,innerHeight:height,devicePixelRatio:3,requestAnimationFrame:no,setTimeout:()=>0,clearTimeout:no,console,matchMedia:()=>({matches:false})};
 vm.createContext(sandbox);vm.runInContext(fs.readFileSync('dist/game.js','utf8'),sandbox);
 return {get,document,run:s=>vm.runInContext(s,sandbox),listeners,docListeners};
}
let b=browser();assert(b.get('game').classList.contains('compactHUD'));assert.equal(b.run('dpr'),1.25);
b.get('hudToggle').onclick();assert(!b.get('game').classList.contains('compactHUD'));assert.equal(b.get('hudToggle')['aria-expanded'],'true');
b.get('wardrobe').onclick();assert.match(b.get('modalBody').innerHTML,/月兔耳朵/);for(const key of ['classic','bunny','bear','cat','star','crown','sprout','comet'])assert.equal(typeof b.get('outfit-'+key).onclick,'function');
const before=draws.ellipse;b.get('outfit-bunny').onclick();b.get('outfitColor-2').onclick();assert(draws.ellipse>before+10);assert.equal(b.run('player.outfit'),'bunny');assert.equal(b.run('player.color'),b.run('colors[2]'));assert.equal(b.get('outfit-bunny')['aria-pressed'],'true');b.get('wardrobeDone').onclick();assert(b.get('modal').hidden);
b.get('settings').onclick();b.get('musicVolume').value='30';b.get('musicVolume').oninput();b.get('sfxVolume').value='37';b.get('sfxVolume').oninput();b.get('quality').value='high';b.get('quality').onchange();assert.equal(b.run('dpr'),2);
b.run('unlockAudio();musicUpdate()');const tones=events.tones.length;assert(tones>0);b.run("cue('win');");assert(events.tones.length>=tones+4);
b.get('soundToggle').onclick();const after=events.tones.length;b.run("cue('kill');beep(400)");assert.equal(events.tones.length,after);
b.get('musicToggle').onclick();b.run('musicUpdate()');assert.equal(events.tones.length,after);assert.equal(b.run('musicVoices.size'),0);
const values=JSON.parse(storage.get('party-space-prefs-beta1'));assert.equal(values.sfxVolume,37);assert.equal(values.musicVolume,30);assert.equal(values.color,b.run('colors[2]'));assert.equal(values.music,false);assert.equal(values.sound,false);
const reload=browser();assert.equal(reload.run('player.outfit'),'bunny');assert.equal(reload.run('prefs.musicVolume'),30);assert.equal(reload.run('prefs.quality'),'high');assert(!reload.get('game').classList.contains('compactHUD'));assert.equal(reload.run('dpr'),2);
reload.get('wardrobe').onclick();reload.get('outfit-crown').onclick();reload.get('wardrobeDone').onclick();reload.run('showMap()');const px=(29.5*((800-20)/64)+(800-64*((800-20)/64))/2)*380/800;const py=(24.5*((575-18)/46)+(575-46*((575-18)/46))/2)*273.125/575;
// Exact displayed map scale is min of both axes.
const size=Math.min(780/64,557/46),tx=((800-64*size)/2+29.5*size)*380/800,ty=((575-46*size)/2+24.5*size)*273.125/575;
reload.get('bigmap').onpointerdown({pointerId:9,clientX:tx,clientY:ty});reload.get('bigmap').onpointerup({pointerId:9,clientX:tx,clientY:ty});assert(reload.get('modal').hidden);assert(reload.run('autoRoute.length')>0);
const ev={preventDefault:no,pointerId:7,clientX:110,clientY:754};reload.get('joy').onpointerdown(ev);assert.equal(reload.run('joy.id'),7);assert(reload.run('joy.x')>0);reload.get('joy').onpointercancel(ev);assert.equal(reload.run('joy.id'),null);assert.equal(reload.run('joy.x'),0);
reload.run("flashImpact('lost')");assert(reload.get('impactFlash').classList.contains('lost'));reload.get('impactFlash').onanimationend();assert(!reload.get('impactFlash').classList.contains('lost'));
reload.run('frame(16);frame(32)');assert(draws.fill>0);
console.log('PASS Beta 1.0: eight canvas outfits, live preview, saved color/cosmetics, independent audio toggles and levels, original synthesized score, quality/DPR, compact HUD, map click route, joystick cancellation, animation and rendering');
// Rendering is throttled, simulation/control still run on every animation callback.
reload.run("savePreferences({quality:'low'});resize();let frames=0;const realRender=render;render=()=>{frames++};let beforeClock=clock;frame(100);frame(116);frame(132);frame(148);frame(164)");
assert.equal(reload.run('frames'),3);assert(reload.run('clock-beforeClock')>.10);
reload.run("render=realRender;mapCache.clear();drawMap(mini.getContext('2d'),264,172,false)");assert.equal(reload.run('mapCache.size'),1);
reload.run("drawMap(mini.getContext('2d'),264,172,false)");assert.equal(reload.run('mapCache.size'),1);
console.log('PASS Beta 1.5 low-quality render cadence, uninterrupted simulation, cached minimap');
reload.get('settings').onclick();assert.match(reload.get('modalBody').innerHTML,/id="guide"/);
reload.get('guide').onclick();assert.match(reload.get('modalTitle').textContent,/遊戲指南 · V1\.0/);
for(const phrase of ['18 個艙室','六碼房號','私人站需先有存取權','WASD','幽靈船員','秘密投票'])assert(reload.get('modalBody').innerHTML.includes(phrase));
reload.get('guideBack').onclick();assert.equal(reload.get('modalTitle').textContent,'遊戲設定');
reload.get('close').onclick();assert(reload.get('modal').hidden);
console.log('PASS V1.0 guide opens, describes real game controls and modes, returns to settings, closes on simulated mobile');

reload.get('settings').onclick();reload.get('playtestReport').onclick();assert.match(reload.get('playtestText').value,/V1.0.13 Final 封測回報/);assert.match(reload.get('playtestText').value,/390 × 844/);assert.match(reload.get('playtestText').value,/連線：不適用/);reload.get('playtestBack').onclick();assert.equal(reload.get('modalTitle').textContent,'遊戲設定');reload.get('close').onclick();
console.log('PASS V1.0.6 local diagnostic modal and navigation');

// V1.0.6 presentation: only visible props animate; local accessibility setting
// persists and disables motion without altering the current match state.
const v103=browser(1280,800);
v103.run("savePreferences({quality:'high'});clock=1.25");
const beforeProp=draws.ellipse;v103.run("propMotion(props.find(p=>p.type==='reactor'))");assert(draws.ellipse>beforeProp);
v103.get('settings').onclick();v103.get('motionToggle').onclick();
assert(v103.run('motionReduced()'));assert(v103.get('game').classList.contains('reduceMotion'));assert.equal(v103.get('motionToggle')['aria-pressed'],'true');
const beforeQuiet=draws.ellipse;v103.run("propMotion(props.find(p=>p.type==='reactor'));flashImpact('meeting')");assert.equal(draws.ellipse,beforeQuiet);assert(!v103.get('impactFlash').classList.contains('meeting'));
const v103Reload=browser(1280,800);assert(v103Reload.run('motionReduced()'));v103Reload.get('settings').onclick();v103Reload.get('motionToggle').onclick();v103Reload.get('close').onclick();
v103Reload.run("flashImpact('meeting')");assert(v103Reload.get('impactFlash').classList.contains('meeting'));v103Reload.run("flashImpact('win')");assert(!v103Reload.get('impactFlash').classList.contains('meeting'));assert(v103Reload.get('impactFlash').classList.contains('win'));v103Reload.get('impactFlash').onanimationend();assert(!v103Reload.get('impactFlash').classList.contains('win'));
v103Reload.run("savePreferences({quality:'low'});");const beforeLow=draws.ellipse;v103Reload.run("propMotion(props.find(p=>p.type==='reactor'))");assert.equal(draws.ellipse,beforeLow);
assert(v103Reload.run("(()=>{const real=visible,draw=propMotion,seen=[];visible=(p,ignore)=>p===allowed;const allowed=props.find(p=>inBounds(p.x,p.y,{left:camera.x-sw/2/1.02,top:camera.y-(sh/2+26)/1.02,w:sw/1.02,h:sh/1.02},125));if(!allowed){visible=real;return false}propMotion=p=>seen.push(p);render();visible=real;propMotion=draw;return seen.length===1&&seen[0]===allowed})()"));
v103Reload.run("savePreferences({sound:true,music:true,musicVolume:20,sfxVolume:20});unlockAudio();musicUpdate()");const nAudio=events.tones.length;v103Reload.document.hidden=true;v103Reload.docListeners.get('visibilitychange')();v103Reload.run("cue('meeting');beep();musicUpdate()");assert.equal(events.tones.length,nAudio);
console.log('PASS V1.0.6 visible equipment only, reduced-motion persistence and event suppression, low-quality effects, hidden-tab audio silence');

// V1.0.7: static art caches avoid repeating Canvas path/gradient work.
const perf=browser(1280,800);perf.run("savePreferences({quality:'high',reducedMotion:false});resize();");
let beforeSky=draws.ellipse;perf.run('backdrop()');const coldSky=draws.ellipse-beforeSky;beforeSky=draws.ellipse;perf.run('backdrop()');const warmSky=draws.ellipse-beforeSky;
assert(coldSky>=200);assert(warmSky<=16);assert(perf.run('skyCache.width*skyCache.height')<=1200000);
perf.run("savePreferences({reducedMotion:true});");beforeSky=draws.ellipse;perf.run('backdrop()');assert.equal(draws.ellipse-beforeSky,0);
const beforeStatic=draws.fill;perf.run("cachedPropDraw(props.find(p=>p.type==='reactor'))");assert(draws.fill>beforeStatic);const warmProp=draws.fill;perf.run("cachedPropDraw(props.find(p=>p.type==='reactor'))");assert.equal(draws.fill,warmProp);
perf.run("for(let i=0;i<30;i++)cachedPropDraw({x:29,y:22,type:'table',color:'#'+i.toString(16).padStart(6,'0')})");assert.equal(perf.run('propSprites.size'),24);
perf.run("resize()");assert.equal(perf.run('skyCache'),null);assert.equal(perf.run('propSprites.size'),0);assert.equal(perf.run('floorCache'),null);
perf.run("const testBounds={left:camera.x-650,top:camera.y-400,w:1300,h:800};let frontPaints=0;const realWall=wall;wall=(w,f,g)=>{if(f)frontPaints++;return realWall(w,f,g)};cachedFloor(testBounds)");const front=perf.run('frontPaints');assert(front>0);perf.run('cachedFloor(testBounds)');assert.equal(perf.run('frontPaints'),front);
perf.run("noteDraw(0,2);for(let i=1;i<=60;i++)noteDraw(i*34,2)");assert.match(perf.run('playtestReport()'),/約 29 FPS/);assert.match(perf.run('playtestReport()'),/約 2 ms/);
// Touch motion: dead zone, quarter stick, full stick and keyboard retain expected speed.
const touch=browser();touch.run("savePreferences({quality:'low'});resize();let originalMove=move,travel=0;move=(p,dx,dy)=>{if(p===player)travel+=Math.hypot(dx,dy)};render=()=>{};last=100");
const poke=x=>touch.get('joy').onpointerdown({preventDefault:no,pointerId:7,clientX:x,clientY:754});
const endTouch=()=>touch.get('joy').onpointercancel({pointerId:7});
poke(66);assert.equal(touch.run('joy.x'),0);touch.run('frame(150)');assert.equal(touch.run('travel'),0);endTouch();
poke(75);touch.run('frame(200)');const partial=touch.run('travel');assert(partial>0);endTouch();
poke(110);touch.run('travel=0;frame(250)');const full=touch.run('travel');assert(partial/full>.15&&partial/full<.35);endTouch();
touch.run("travel=0;pressed.add('d');frame(300);pressed.clear()");assert(Math.abs(touch.run('travel')-full)<1e-9);
poke(110);touch.get('settings').onclick();assert.equal(touch.run('joy.id'),null);assert.equal(touch.run('joy.x'),0);
touch.get('guide').onclick();assert.match(touch.get('modalBody').innerHTML,/guidePractice/);touch.get('guidePractice').onclick();assert(touch.run('autoRoute.length>0'));assert(touch.get('modal').hidden);
touch.document.hidden=true;const frozen=touch.run('clock');touch.run('frame(5000)');assert.equal(touch.run('clock'),frozen);
touch.document.hidden=false;touch.docListeners.get('visibilitychange')();assert.equal(touch.run('frameSample'),null);
console.log('PASS V1.0.7 sky cold/warm ellipse counts '+coldSky+'/'+warmSky+', bounded prop and sky caches, front-wall reuse, anonymous FPS sample, analog travel, modal interruption, tutorial route and hidden frame');
// RC1: mobile pointer cancellation and viewport changes, not a rendered-device test.
const rc=browser(390,844);
const stick=rc.get('joy'),world=rc.get('world');
let released=0;stick.setPointerCapture=()=>{throw Error('capture unavailable')};stick.releasePointerCapture=()=>{released++};
const pe=(id,x,y,extra={})=>({pointerId:id,clientX:x,clientY:y,isPrimary:true,button:0,preventDefault:no,...extra});
stick.onpointerdown(pe(20,110,754));assert.equal(rc.run('joy.id'),20);assert(rc.run('joy.x')>0);
rc.listeners.get('pointerup')(pe(99,110,754));assert.equal(rc.run('joy.id'),20);
rc.listeners.get('pointerup')(pe(20,110,754));assert.equal(rc.run('joy.id'),null);assert.equal(rc.run('joy.x'),0);
stick.onpointerdown(pe(21,110,754));rc.run("pressed.add('w');autoRoute=[[20,20]];player.moving=true");
rc.listeners.get('orientationchange')();assert(rc.run('joy.id===null&&pressed.size===0&&autoRoute.length===0&&!player.moving'));
assert(released>=2);
stick.onpointerdown(pe(22,110,754));rc.run("autoRoute=[[20,20]];pressed.add('a')");world.clientWidth=844;world.clientHeight=390;rc.run('window.onresize()');
assert(rc.run('sw===844&&sh===390&&joy.id===null&&pressed.size===0&&autoRoute.length===0'));
rc.run("noteDraw(0,1);noteDraw(3000,1)");const sample=rc.run('frameSample.fps');rc.run('window.onresize()');assert.equal(rc.run('frameSample.fps'),sample);
// A bare pointerup, drag, canceled touch or wrong pointer must never create a world route.
rc.run('let rcRoutes=0;const oldSetRoute=setRoute;setRoute=(x,y)=>{rcRoutes++;oldSetRoute(x,y)};camera={x:iso(player.x,player.y)[0],y:iso(player.x,player.y)[1]-25}');
const coords=rc.run('(()=>{const [x,y]=iso(player.x,player.y),scale=(sw<740?.78:1.02)*zoom;return [sw/2+(x-camera.x)*scale,sh/2+26+(y-camera.y)*scale]})()');
const [tx2,ty2]=coords;
world.onpointerup(pe(31,tx2,ty2));assert.equal(rc.run('rcRoutes'),0);
world.onpointerdown(pe(32,tx2,ty2));world.onpointermove(pe(32,tx2+50,ty2));world.onpointerup(pe(32,tx2,ty2));assert.equal(rc.run('rcRoutes'),0);
world.onpointerdown(pe(33,tx2,ty2));world.onpointercancel(pe(33,tx2,ty2));world.onpointerup(pe(33,tx2,ty2));assert.equal(rc.run('rcRoutes'),0);
world.onpointerdown(pe(34,tx2,ty2));world.onpointerup(pe(35,tx2,ty2));assert.equal(rc.run('rcRoutes'),0);world.onpointerup(pe(34,tx2,ty2));assert.equal(rc.run('rcRoutes'),1);
// Full-map drag preserves the map window, while a deliberate tap retains existing navigation.
rc.get('overview').onclick();const fullMap=rc.get('bigmap');fullMap.onpointerdown(pe(36,180,140));fullMap.onpointermove(pe(36,250,140));fullMap.onpointerup(pe(36,180,140));assert.equal(rc.get('modal').hidden,false);assert.equal(rc.run('rcRoutes'),1);
rc.get('close').onclick();rc.run("pressed.clear()");rc.listeners.get('keydown')({key:'w',isComposing:true,preventDefault:no});assert.equal(rc.run('pressed.size'),0);
rc.get('settings').onclick();rc.get('guide').onclick();assert.match(rc.get('modalTitle').textContent,/V1\.0\.13 Final/);
console.log('PASS V1.0.13 RC1 pointer capture fallback, global release, rotation/viewport input cancellation, unchanged viewport sample retention, world tap and map drag guards, IME shortcut protection and matching guide version');
