'use strict';
const assert=require('node:assert/strict'),crypto=require('crypto');
const {act,sweep,audit}=require('./server');
const names=new Set(['徐晃','馬騰','姜維','左慈','張郃']);
const normalInt=crypto.randomInt, realNow=Date.now;let seed=1,now=realNow();
crypto.randomInt=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
Date.now=()=>now;
let worked={active:false,prompt:false};
try{
 for(let run=0;run<120&&!(worked.active&&worked.prompt);run++){
  seed=(0x124580+Math.imul(run+1,2654435761))>>>0;
  const h=act({action:'create',name:'Host '+run,capacity:4}),j=act({action:'join',code:h.code,name:'Guest '+run});
  const go=(who,action,extra={})=>act({code:h.code,secret:who.secret,action,...extra});
  go(h,'fillBots');go(h,'ready');go(j,'ready');go(h,'start');
  let hChosen=false, jAuto=false;
  for(let step=0;step<1000;step++){
   let v=go(h,'state'),w=go(j,'state');if(v.winner)break;
   if(w.offers?.length&& !jAuto){go(j,'select',{hero:w.offers[0].name});go(j,'autoPlay',{enabled:true});jAuto=true;continue}
   if(v.offers?.length&&!hChosen){let offer=v.offers.find(o=>names.has(o.name));if(!offer)break;go(h,'select',{hero:offer.name});hChosen=true;continue}
   const isPrompt=v.phase==='exp12'&&v.pending?.actor===v.me&&require('./expansion15').prompts.has(v.pending.skillName)&&v.pending.expOptions12?.length;
   const active=v.exp15?.active?.length;
   if(isPrompt&&!worked.prompt||active&&!worked.active){
    const action=isPrompt?'respond':'skill',extra=isPrompt?v.pending.expOptions12[0]:{skill:v.exp15.active[0],...v.exp15.options[0]};
    if(isPrompt)assert.equal(w.pending.expOptions12,undefined);
    assert.deepEqual(w.exp15.options,[]);
    assert.throws(()=>go(h,action,extra),/最新狀態/);
    assert.throws(()=>go(h,action,{...extra,revision:v.revision-1,requestId:'stale_123456'}),/過期/);
    const req={...extra,revision:v.revision,requestId:'guard_'+run+'_'+step};
    const out=go(h,action,req);assert(out.revision>v.revision);audit(h.code);
    const repeat=go(h,action,req);assert.equal(repeat.revision,out.revision);audit(h.code);
    assert.throws(()=>go(h,action,{...req,cardId:9999}),/重複請求內容不同/);
    worked[isPrompt?'prompt':'active']=true;
    console.log('PASS authenticated',action,isPrompt?v.pending.skillName:extra.skill,'private options, stale rejection, exact replay, altered replay');
    break;
   }
   if(v.started&&v.phase==='play'&&v.turn===v.me&&!v.pending&&!active){go(h,'end');continue}
   if(v.phase==='discard'&&v.turn===v.me){go(h,'discard',{cardIds:v.hand.slice(0,Math.max(0,v.hand.length-v.exp12.handLimit)).map(c=>c.id)});continue}
   if(v.pending?.actor===v.me){const extra={cardId:null,revision:v.revision,requestId:'auto_'+run+'_'+step};try{go(h,'respond',extra)}catch(e){break}continue}
   now+=1300;sweep();
  }
  try{go(h,'leave');go(j,'leave')}catch(e){}
 }
 assert.deepEqual(worked,{active:true,prompt:true});
}finally{Date.now=realNow;crypto.randomInt=normalInt}
