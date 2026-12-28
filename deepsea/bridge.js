'use strict';
const {dispatch}=require('./rooms');
const readline=require('node:readline').createInterface({input:process.stdin,crlfDelay:Infinity});
readline.on('line',line=>{
 try{process.stdout.write(JSON.stringify(dispatch(JSON.parse(line)))+'\n');}
 catch(err){console.error('[deepsea]',err.name);process.stdout.write(JSON.stringify({error:'深海尋寶服務暫時異常',code:'server'})+'\n');}
});
