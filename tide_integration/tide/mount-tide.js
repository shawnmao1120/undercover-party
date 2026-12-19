'use strict'
const http=require('node:http'),manifest=require('./party-world.json')
// Attach only the game endpoints to a Node HTTP request handler.
// Return false without touching the response for all unrelated routes.
module.exports=function mountTide(req,res,target=Number(process.env.TIDE_PORT||3090)){
 const path=req.url.split('?')[0]
 if(!((req.method==='GET'&&([manifest.entry,manifest.hub,manifest.status,manifest.rooms,manifest.entry.slice(0,-1)].includes(path)||(path.startsWith(manifest.faces)&&/^\d{1,3}\.webp$/.test(path.slice(manifest.faces.length)))))||(req.method==='POST'&&path===manifest.api)))return false
 const headers={}
 for(const key of ['accept-encoding','content-type','if-none-match'])if(req.headers[key])headers[key]=req.headers[key]
 const proxy=http.request({host:'127.0.0.1',port:target,path:req.url,method:req.method,headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)})
 proxy.on('error',()=>{if(!res.headersSent)res.writeHead(503);res.end()})
 proxy.setTimeout(10000,()=>proxy.destroy())
 req.pipe(proxy)
 return true
}
