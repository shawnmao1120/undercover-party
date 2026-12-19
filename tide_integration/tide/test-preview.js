'use strict'
const assert=require('node:assert/strict'),m=require('./party-world.json')
const base='http://127.0.0.1:'+(process.env.PREVIEW_PORT||3091)
async function run(){
 assert.equal(m.version,require('./package.json').version)
 const page=await (await fetch(base)).text()
 assert(page.includes('本機測試')&&page.includes(m.entry))
 const status=await (await fetch(base+m.status)).json()
 for(const k of ['id','version','entry'])assert.equal(status[k],m[k])
 assert.deepEqual(Object.keys(status).sort(),['entry','id','joinable','playing','version','waiting'])
 const response=await fetch(base+m.entry.slice(0,-1)+'?room=ABC123')
 assert.equal(response.url,base+m.entry+'?room=ABC123')
 assert((await response.text()).includes('V1.1 Final'))
 for(const path of ['/server.js','/index.html','/api','/status',m.entry+'README.txt']){
  assert.equal((await fetch(base+path)).status,404)
 }
 console.log('Preview routing, status and version OK')
}
run().catch(e=>{console.error(e);process.exitCode=1})
