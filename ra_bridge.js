const {api,prune377,retire377}=require('./ra_server');
const rl=require('readline').createInterface({input:process.stdin});
setInterval(prune377,30000).unref();
rl.on('line',line=>{
 let msg;try{msg=JSON.parse(line)}catch(e){console.log(JSON.stringify({error:e.message}));return}
 // Public HTTP always arrives wrapped in "public". Private asynchronous
 // retirement never writes to stdout, so it cannot disrupt the RPC stream.
 if(!Object.hasOwn(msg,'public')&&Array.isArray(msg.retire)){
  try{retire377(msg.retire)}catch(e){console.error('[RA retirement]',e.message)}
  return;
 }
 try{console.log(JSON.stringify(api(msg.public)))}catch(e){console.log(JSON.stringify({error:e.message}))}
});
