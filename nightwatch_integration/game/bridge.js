const readline=require('node:readline')
const {api}=require('./server')
const rl=readline.createInterface({input:process.stdin,crlfDelay:Infinity})
rl.on('line',line=>{
 try{if(Buffer.byteLength(line)>8192)throw '請求過長';const b=JSON.parse(line);if(!b||typeof b!=='object'||Array.isArray(b))throw '請求格式無效';process.stdout.write(JSON.stringify(api(b)??null)+'\n')}
 catch(e){if(typeof e!=='string')console.error(e);process.stdout.write(JSON.stringify({error:typeof e==='string'?e:'請求失敗'})+'\n')}
})
rl.on('close',()=>process.exit(0))
