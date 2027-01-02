import {startServer} from '../server/index.mjs';
import assert from 'node:assert/strict';
const app=await startServer({port:0,dbPath:':memory:'});
try{
 const health=await (await fetch(app.url+'/api/health')).json();assert.equal(health.release,'1.1.0-remake-final');
 const doc=await (await fetch(app.url+'/')).text();assert(doc.includes('remake-characters.js?v=v110remakebeta2a'));assert(doc.includes('REMAKE 正式版'));
 const js=await fetch(app.url+'/remake-characters.js?v=v110remakebeta2a');assert.equal(js.status,200);assert.match(await js.text(),/SWCharacterPicker/);
 const img=await fetch(app.url+'/assets/characters-beta2.webp?v=beta2');assert.equal(img.status,200);assert.equal(img.headers.get('content-type'),'image/webp');const bytes=Buffer.from(await img.arrayBuffer());assert.equal(bytes.subarray(0,4).toString(),'RIFF');
 const token=crypto.randomUUID();
 const api=async(action,data)=>{const r=await fetch(app.url+'/api/room',{method:'POST',headers:{'content-type':'application/json','x-player-token':token,origin:app.url},body:JSON.stringify({action,mapVersion:'remake-beta1',...data})});assert.equal(r.status,200,await r.clone().text());return r.json()};
 let h=await api('create',{name:'HTTP test',capacity:8});assert.equal(h.room.characters.length,15);
 h=await api('selectCharacter',{epoch:h.room.epoch,expectedCharacterId:h.me.characterId,characterId:12});assert.equal(h.me.characterId,12);assert.equal(h.me.color,'#78429f');
 h=await api('fillBots',{epoch:h.room.epoch,requestId:crypto.randomUUID()});assert.equal(h.room.roster.length,8);assert.equal(new Set(h.room.roster.map(p=>p.characterId)).size,8);
 const old=h.me.characterId,target=h.room.roster.find(p=>p.bot);h=await api('selectCharacter',{epoch:0,expectedCharacterId:old,characterId:target.characterId});assert.equal(h.room.roster.find(p=>p.id===target.id).characterId,old);
 h=await api('start',{epoch:h.room.epoch});assert.equal(h.room.phase,'playing');await api('leave',{});
 console.log('PASS HTTP HTML, picker JS, real WebP, create, select, fill, AI swap, start, leave');
}finally{await app.close()}
