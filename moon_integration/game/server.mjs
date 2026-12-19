import {directory} from './listing.mjs'
import {networkInterfaces} from 'node:os'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import http from 'node:http'
import {readFileSync} from 'node:fs'
import {requestGame,syncView} from './room.mjs'
const base=(process.env.BASE_PATH||'').replace(/\/+$/,'')
const files={'/':readFileSync(new URL('./moon.html',import.meta.url)),'/night.webp':readFileSync(new URL('./night.webp',import.meta.url))}
for(const n of ['dawn.webp','roles.webp','moon.mp3','dawn.mp3','redmoon.mp3','faces.webp','table.webp','camps.webp'])files['/'+n]=readFileSync(new URL('./'+n,import.meta.url))
if(!base||process.env.MOON_LOCAL!=='1')for(let i=0;i<60;i++)files['/pw/'+i+'.webp']=readFileSync(new URL('./pw/'+i+'.webp',import.meta.url))
if(base&&!/^([/][a-zA-Z0-9_-]+)+$/.test(base))throw Error('Invalid BASE_PATH')
const etags=Object.fromEntries(Object.entries(files).map(([path,data])=>[path,'"'+createHash('sha256').update(data).digest('hex')+'"']))
const homeGzip=gzipSync(files['/'])
const hall=new Map()
if(process.env.MOON_HALL==='1'){
 const {readdirSync}=await import('node:fs')
 const root=new URL('../hall/',import.meta.url)
 for(const name of readdirSync(root,{recursive:true})){
  const file=name.replaceAll('\\','/')
  const kind={html:'text/html',css:'text/css',js:'text/javascript',webp:'image/webp',jpg:'image/jpeg',png:'image/png'}[file.split('.').pop()]
  if(kind)hall.set('/'+file,{kind,data:readFileSync(new URL(file,root))})
 }
 hall.set('/',hall.get('/index.html'))
}
const rooms=new Map()
setInterval(()=>{for(const [k,r] of rooms)if(r.exp<Date.now())rooms.delete(k)},60000).unref()
http.createServer(async(req,res)=>{
const path=req.url.split('?')[0]
if(hall.has(path)&&['GET','HEAD'].includes(req.method)){
 const {kind,data}=hall.get(path)
 res.writeHead(200,{'Content-Type':kind,'Cache-Control':'no-cache'})
 return res.end(data)
}
if(base&&path===base)return res.writeHead(308,{Location:base+'/'+req.url.slice(path.length)}).end()
if(!path.startsWith(base+'/'))return res.writeHead(404).end()
const url=path.slice(base.length)
if(url==='/api/rooms'&&req.method==='GET'){
 const now=Date.now()
 const visible=directory([...rooms.values()].filter(r=>r.exp>now).map(r=>r.s),now)
 res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
 return res.end(JSON.stringify(visible))
}
if(Object.hasOwn(files,url)){
res.setHeader('ETag',etags[url])
res.setHeader('Cache-Control',url==='/'?'no-cache':'public, max-age=86400')
if(url==='/')res.setHeader('Vary','Accept-Encoding')
if(req.headers['if-none-match']===etags[url])return res.writeHead(304).end()
if(url==='/'&&/(?:^|,)[ ]*gzip[ ]*(?:,|$)/.test(req.headers['accept-encoding']||'')){
res.setHeader('Content-Encoding','gzip');res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(homeGzip)}
res.setHeader('Content-Type',url==='/'?'text/html; charset=utf-8':url.endsWith('.mp3')?'audio/mpeg':'image/webp');return res.end(files[url])}
if(url!=='/api/game'||req.method!=='POST'||!req.headers['content-type']?.includes('application/json'))return res.writeHead(404).end()
res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store')
try{let buf='';req.setEncoding('utf8');for await(const c of req){buf+=c;if(buf.length>16384)throw Error('資料過長')}
const a=JSON.parse(buf);let r
for(let retry=0;retry<16;retry++){
const row=a.op==='create'?undefined:rooms.get(a.code)
r=await requestGame(structuredClone(row?.s),a)
if(a.op==='create'?rooms.has(r.state.code):rooms.get(a.code)!==row)continue
rooms.set(r.state.code,{s:r.state,exp:Date.now()+21600000});return res.end(JSON.stringify(await syncView(r.view,a)))}
throw Error('房間忙碌，請重試')
}catch(e){res.end(JSON.stringify({error:e.message}))}
 }).on('error',err=>{
 console.error(err.code==='EADDRINUSE'?'連接埠已使用，請關閉先前開啟的遊戲伺服器，或使用其他 PORT。':err.message)
 process.exitCode=1
}).listen(Number(process.env.PORT||3000),process.env.MOON_LOCAL==='1'?'127.0.0.1':'0.0.0.0',function(){
 const port=this.address().port
 console.log('狼人真言 V1.1 RC3 · 本機 http://localhost:'+port+base+'/')
 let interfaces={}
 try{interfaces=networkInterfaces()}catch{console.log("無法列出網卡，服務仍會運行。請使用主機的區網 IP 或部署網址。")}
 for(const card of Object.values(interfaces).flat()){
  if(card?.family==='IPv4'&&!card.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(card.address))
    console.log('同一區網的朋友可嘗試 http://'+card.address+':'+port+base+'/')
 }
})
