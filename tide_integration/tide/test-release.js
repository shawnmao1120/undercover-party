'use strict'
// All server tests use disposable storage and dedicated local ports.
const {spawn,fork}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {once}=require('node:events')
const delay=n=>new Promise(r=>setTimeout(r,n))
if(process.argv[2]==='--service'&&process.send){
 require('./server')
 process.on('message',()=>process.send({rssMiB:+(process.resourceUsage().maxRSS/1024).toFixed(1),cpu:process.cpuUsage()}))
}else main().catch(e=>{console.error(e);process.exitCode=1})
async function main(){
 const base=Number(process.env.TIDE_TEST_PORT||27440)
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'tide-release-'))
 const env={...process.env,PORT:String(base),PREVIEW_PORT:String(base+1),TIDE_RESTART_TEST_PORT:String(base+2),TIDE_DATA_DIR:folder}
 const opts={cwd:__dirname,env,stdio:'inherit'}
 const children=[]
 async function launch(load){
  const child=load?fork(__filename,['--service'],opts):spawn(process.execPath,['preview.js'],opts)
  children.push(child)
  for(let i=0;i<100;i++){
   await delay(60)
   if(child.exitCode!==null)throw Error('Test port unavailable')
   try{
    const r=await fetch('http://127.0.0.1:'+(load?base:base+1)+'/party-world/tide/status')
    if((await r.json()).version===require('./package.json').version)return child
   }catch{}
  }
  throw Error('Service did not start')
 }
 async function test(name){
  const child=spawn(process.execPath,[name+'.js'],opts)
  const [code]=await once(child,'exit')
  if(code!==0)throw Error(name+' failed')
 }
 try{
  const srv=await launch(true)
  if(process.argv.includes('--soak')){await launch(false);await test('test-soak')}else if(process.argv.includes('--load')){
   async function usage(){const msg=once(srv,'message');srv.send('stats');return (await msg)[0]}
   const start=await usage()
   await test('test-load')
   const end=await usage()
   console.log({serverPeakMiB:end.rssMiB,serverCpuSeconds:((end.cpu.user+end.cpu.system-start.cpu.user-start.cpu.system)/1e6).toFixed(3)})
  }else{
   await launch(false)
   const tests=['hub','directory','auto','away','restart','network','watch','return','room','seats','preview','edge','endgame','strategy','counts'].map(n=>'test-'+n).concat('test')
   const results=await Promise.allSettled(tests.map(test))
   for(const x of results)if(x.status==='rejected')throw x.reason
   console.log(tests.length+' suites passed')
  }
 }finally{
  for(const child of children.reverse())if(child.exitCode===null&&child.signalCode===null){
   const stopped=once(child,'exit');child.kill();await stopped
  }
  fs.rmSync(folder,{recursive:true,force:true})
 }
}
