'use strict'
const http=require('node:http'), manifest=require('./party-world.json')
const mountTide=require('./mount-tide')
const page=require('node:fs').readFileSync(__dirname+'/lobby.html','utf8').replace('__MANIFEST__',JSON.stringify(manifest))
const target=Number(process.env.PORT||3090),port=Number(process.env.PREVIEW_PORT||3091)
if(port===target)throw Error('測試大廳與遊戲需使用不同連接埠')
http.createServer((req,res)=>{
 const path=req.url.split('?')[0]
 res.setHeader('Cache-Control','no-store')
 if(req.method==='GET'&&path==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(page)}
 if(!mountTide(req,res,target)){res.writeHead(404);res.end()}
}).listen(port,process.env.TIDE_LAN==='1'?'0.0.0.0':'127.0.0.1',()=>console.log('本機測試大廳 http://127.0.0.1:'+port))
