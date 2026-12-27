// One isolated game engine for PARTY WORLD's Python parent process.
import readline from 'node:readline';
import {fileURLToPath} from 'node:url';
import worker from '../dist/server/index.js';
import {openDatabase} from './sqlite.mjs';
if(Number(process.versions.node.split('.')[0])<24)throw Error('Space Wolves needs Node.js 24+');
const db=openDatabase(process.env.SPACE_WOLVES_DB_PATH||fileURLToPath(new URL('../data/space-wolves.sqlite',import.meta.url)),fileURLToPath(new URL('../drizzle/',import.meta.url)));
const input=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
for await(const line of input){
 let id=null;
 try{
  const p=JSON.parse(line);id=p.id;
  if(!Number.isSafeInteger(id)||!['/api/room','/api/health'].includes(p.path)||!['GET','HEAD','POST'].includes(p.method))throw Error('Invalid RPC');
  const headers=new Headers();
  if(typeof p.token==='string')headers.set('x-player-token',p.token);
  if(typeof p.contentType==='string')headers.set('content-type',p.contentType);
  const body=p.method==='POST'?Buffer.from(p.body||'','base64'):undefined;
  if(body&&body.length>16384)throw Error('Request too large');
  const response=await worker.fetch(new Request('http://space-wolves.internal'+p.path,{method:p.method,headers,body}),{DB:db.DB,PUBLIC_MODE:p.publicMode===true});
  process.stdout.write(JSON.stringify({id,status:response.status,type:response.headers.get('content-type')||'application/json; charset=utf-8',body:Buffer.from(await response.arrayBuffer()).toString('base64')})+'\n');
 }catch(e){process.stdout.write(JSON.stringify({id,status:500,type:'application/json; charset=utf-8',body:Buffer.from(JSON.stringify({ok:false,error:'太空狼人殺引擎錯誤'})).toString('base64')})+'\n')}
}
db.close();
