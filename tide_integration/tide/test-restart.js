'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const folder=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tide18-'))
let child
const restartPort=process.env.TIDE_RESTART_TEST_PORT||'39482'
const url='http://127.0.0.1:'+restartPort
async function boot(){
 child=spawn(process.execPath,[path.join(__dirname,'server.js')],{env:{...process.env,TIDE_DATA_DIR:folder,PORT:restartPort}})
 child.stderr.pipe(process.stderr)
 for(let n=0;n<100;n++){
  if(child.exitCode!==null)throw Error('server unavailable')
  try{const page=await fetch(url,{headers:{connection:'close'}});await page.text();if(page.ok)return}catch{}
  await new Promise(done=>setTimeout(done,60))
 }
 throw Error('server timeout')
}
async function stop(){
 if(!child||child.exitCode!=null||child.signalCode)return
 const exited=once(child,'exit');child.kill('SIGKILL');await exited
}
async function api(u,op='sync',b={}){
 const x=await fetch(url+'/api',{method:'POST',headers:{connection:'close','Content-Type':'application/json'},body:JSON.stringify({op,code:u?.code,token:u?.token,...b})})
 return x.json()
}
async function test(){
 await boot()
 const h=await api(null,'create',{size:2,name:'海',limit:0,rounds:3,cuts:0,time:30,fill:false})
 const u=await api(h,'join',{name:'星'})
 await api(u,'ready',{ready:true})
 const start=await api(h,'start')
 assert(start.launch>0&&start.launch<=3000)
 assert((await api(h,'play',{k:3,i:0,rev:start.g.rev})).error)
 await new Promise(resolve=>setTimeout(resolve,3100))
 let g=start.g
 for(const k of [3,3,2,2,1,1,0,0,0,0]){
  g=(await api([h,u][g.turn],'play',{k,i:k===3?0:k+1,rev:g.rev})).g
 }
 assert(g.revealed)
 g=(await api(h,'next',{rev:g.rev})).g
 await api(u,'play',{k:3,i:0,rev:g.rev})
 const old=[await api(h),await api(u)]
 assert.equal(old[0].g.scores.length,1)
 await stop();await boot()
 for(const [i,m] of [h,u].entries()){
  const x=await api(m)
  assert.deepEqual(x.g,old[i].g)
  assert.equal(x.g.goals[1-i],null)
  assert(!JSON.stringify(x).includes([u,h][i].key))
 }
 assert.equal((await fetch(url+'/.tide-private/'+h.code+'.json')).status,404)
 const next=await api(h,'play',{k:0,i:1,rev:old[0].g.rev})
 assert.equal(next.g.journal[1].length,2)
 const taken=await api(u,'recover',{key:u.key})
 await stop();await boot()
 assert((await api(u)).error)
 assert((await api(u,'recover',{key:u.key})).error)
 assert.deepEqual((await api(taken)).g,taken.g)
 await api(h,'leave');await api(taken,'leave')
 assert(!fs.existsSync(path.join(folder,h.code+'.json')))
 console.log('Countdown, two restarts, seat isolation, key rotation and cleanup OK')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await stop();fs.rmSync(folder,{recursive:true,force:true})})
