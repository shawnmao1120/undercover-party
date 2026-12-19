'use strict'
const command=require('./server'),readline=require('node:readline')
readline.createInterface({input:process.stdin}).on('line',line=>{
 let result
 try{const q=JSON.parse(line);if(!q||typeof q!=='object'||Array.isArray(q))throw Error('請求格式錯誤');result=command(q)}
 catch(e){result={error:/^[\u4e00-\u9fff]/.test(e.message)?e.message:'無效操作'}}
 process.stdout.write(JSON.stringify(result)+'\n')
})
