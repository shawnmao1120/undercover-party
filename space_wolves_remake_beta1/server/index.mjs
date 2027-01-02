import http from 'node:http';
import {createHash,timingSafeEqual} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import worker from '../dist/server/index.js';
import {openDatabase} from './sqlite.mjs';

const MIGRATIONS=fileURLToPath(new URL('../drizzle/',import.meta.url));
const BODY_LIMIT=16384;
const digest=s=>createHash('sha256').update(s).digest();
const loopback=host=>['127.0.0.1','::1','localhost'].includes(host);
const reply=(res,status,message,extra={})=>{if(res.writableEnded)return;res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra});res.end(message)};
function validatedOrigin(publicOrigin,host){
 if(!publicOrigin){
  if(!loopback(host))throw Error('PUBLIC_ORIGIN (HTTPS) required for non-loopback hosting.');
  return null;
 }
 const parsed=new URL(publicOrigin);
 if(parsed.username||parsed.password||parsed.pathname!=='/'||parsed.search||parsed.hash||!['http:','https:'].includes(parsed.protocol))throw Error('PUBLIC_ORIGIN must be an origin without path, query, or credentials.');
 if(!loopback(host)&&parsed.protocol!=='https:')throw Error('Remote hosting requires HTTPS termination and PUBLIC_ORIGIN=https://...');
 return parsed.origin;
}
function bodyOf(req){
 return new Promise((resolve,reject)=>{
  let size=0,ended=false;const chunks=[];
  req.on('data',c=>{if(ended)return;size+=c.length;if(size>BODY_LIMIT){ended=true;reject(Object.assign(Error('Request too large'),{status:413}));return}chunks.push(c)});
  req.on('end',()=>{if(!ended){ended=true;resolve(Buffer.concat(chunks))}});
  req.on('aborted',()=>{if(!ended){ended=true;reject(Object.assign(Error('Request aborted'),{status:400}))}});
  req.on('error',err=>{if(!ended){ended=true;reject(err)}});
 });
}
export async function startServer({host='127.0.0.1',port=8080,accessKey='',publicOrigin='',dbPath=fileURLToPath(new URL('../data/space-wolves-remake-beta1.sqlite',import.meta.url))}={}){
 if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid PORT');
 if(typeof accessKey!=='string')throw Error('Invalid PLAYTEST_ACCESS_KEY');
 if(!loopback(host)&&accessKey.length<16)throw Error('Public-facing host requires a private PLAYTEST_ACCESS_KEY of at least 16 characters.');
 if(accessKey&&accessKey.length<16)throw Error('PLAYTEST_ACCESS_KEY must contain at least 16 characters.');
 const origin=validatedOrigin(publicOrigin,host);
 const secret=accessKey?digest(Buffer.from('tester:'+accessKey,'utf8').toString('base64')):null;
 const db=openDatabase(dbPath,MIGRATIONS);
 const server=http.createServer(async(req,res)=>{
  try{
   if(secret){
    const value=req.headers.authorization||'',match=/^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(value);
    if(!match||!timingSafeEqual(digest(match[1]),secret)){req.resume();return reply(res,401,'需要封測帳號與密碼。',{'WWW-Authenticate':'Basic realm="Space Wolves Playtest", charset="UTF-8"'})}
   }
   const localAddress=server.address();
   let base=origin;
   if(!base){
    const hostname=String(req.headers.host||'');
    const valid=['127.0.0.1','localhost','[::1]'].map(x=>x+(localAddress.port===80?'':':'+localAddress.port));
    if(!valid.includes(hostname)&&!valid.map(x=>localAddress.port===80?x+':80':x).includes(hostname)){req.resume();return reply(res,400,'Invalid local host')}
    base=new URL('http://'+hostname).origin;
   }
   if(typeof req.url!=='string'||!req.url.startsWith('/')||req.url.startsWith('//')){req.resume();return reply(res,400,'Invalid request path')}
   const url=new URL(req.url,base);
   if(url.origin!==base){req.resume();return reply(res,400,'Invalid request origin')}
   if(req.method==='POST'&&(req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!==base))){req.resume();return reply(res,403,'Cross-site request denied')}
   if(Number(req.headers['content-length']||0)>BODY_LIMIT){req.resume();return reply(res,413,'Request too large',{'Connection':'close'})}
   const headers=new Headers();
   // Do not propagate the shared access credential or proxy headers to the game Worker.
   for(const h of ['content-type','x-player-token','origin','sec-fetch-site'])if(req.headers[h])headers.set(h,String(req.headers[h]));
   const body=req.method==='GET'||req.method==='HEAD'?undefined:await bodyOf(req);
   if(body===undefined)req.resume();
   const response=await worker.fetch(new Request(url,{method:req.method,headers,body}),{DB:db.DB});
   const out=Object.fromEntries(response.headers);
   if(secret&&out['cache-control']?.startsWith('public'))out['cache-control']='private,max-age=120';
   out['Referrer-Policy']='no-referrer';
   res.writeHead(response.status,out);
   res.end(req.method==='HEAD'?undefined:Buffer.from(await response.arrayBuffer()));
  }catch(e){
   if(res.headersSent){res.destroy();return}
   reply(res,e.status||500,e.status===413?'Request too large':'Request failed',{'Connection':'close'});
  }
 });
 server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;
 try{await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,host,()=>{server.off('error',fail);ok()})})}
 catch(e){db.close();throw e}
 return {server,url:'http://'+(host==='::1'?'[::1]':host)+':'+server.address().port,async close(){await new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));db.close()}};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const app=await startServer({
  host:process.env.HOST||'127.0.0.1',port:Number(process.env.PORT||8080),accessKey:process.env.PLAYTEST_ACCESS_KEY||'',publicOrigin:process.env.PUBLIC_ORIGIN||'',dbPath:process.env.REMAKE_DB_PATH||undefined
 });
 console.log('Space Wolves V1.1.0 REMAKE Final server listening at '+app.url);
 let stopping=false;
 const stop=async()=>{if(stopping)return;stopping=true;await app.close();process.exit(0)};
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
