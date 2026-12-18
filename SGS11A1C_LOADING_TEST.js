'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'sgs/index.html'),'utf8');
const script=id=>html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1];
function fixture({embedded=true}={}){
 const attrs=new Set(),listeners={},frames=[],timers=new Map(),nodes={sgsBootText:{textContent:'正在進入戰場，請稍候…'},sgsBootActions:{hidden:true},sgsBootRetry:{},sgsBootHome:{}};
 const root={setAttribute:k=>attrs.add(k),removeAttribute:k=>attrs.delete(k)};
 let ready=false,reloads=0,returns=0,n=0;
 const doc={documentElement:root,readyState:'loading',body:{classList:{contains:()=>ready}},getElementById:id=>nodes[id],addEventListener:(name,cb)=>listeners[name]=cb};
 const c={document:doc,location:{reload:()=>reloads++},confirm:()=>true,requestAnimationFrame:cb=>frames.push(cb),setTimeout:cb=>{timers.set(++n,cb);return n},clearTimeout:id=>timers.delete(id)};
 c.window=c;c.parent=embedded?{goPartyHome:async()=>{returns++;return true}}:c;
 vm.createContext(c);vm.runInContext(script('sgsBootSetup'),c);vm.runInContext(script('sgsBootControls'),c);
 return {attrs,nodes,c,timers,frames,ready(){ready=true;c.PWSgs135={};doc.readyState='interactive';listeners.DOMContentLoaded?.()},paint(){frames.shift()?.()},timeout(){for(const cb of timers.values())cb()},reloads:()=>reloads,returns:()=>returns};
}
(async()=>{
 const x=fixture();assert(x.attrs.has('data-sgs-loading'));x.c.sgsBootReady({started:false});x.ready();assert.equal(x.frames.length,0);assert(x.attrs.has('data-sgs-loading'));x.timeout();assert(!x.nodes.sgsBootActions.hidden);assert(x.attrs.has('data-sgs-loading'));x.c.sgsBootReady({started:true});x.paint();assert(x.attrs.has('data-sgs-loading'));x.paint();assert(!x.attrs.has('data-sgs-loading'));assert.equal(x.timers.size,0);const old=x.nodes.sgsBootText.textContent;x.c.sgsBootFail('late');assert.equal(x.nodes.sgsBootText.textContent,old);
 const y=fixture();y.c.sgsBootReady({started:true});assert.equal(y.frames.length,0);y.ready();assert.equal(y.frames.length,1);y.paint();y.paint();assert(!y.attrs.has('data-sgs-loading'));
 const z=fixture();z.c.sgsBootFail('連線失敗');assert.equal(z.nodes.sgsBootText.textContent,'連線失敗');assert(!z.nodes.sgsBootActions.hidden);z.nodes.sgsBootRetry.onclick();assert.equal(z.reloads(),1);await z.nodes.sgsBootHome.onclick();assert.equal(z.returns(),1);
 const s=fixture({embedded:false});assert(!s.attrs.has('data-sgs-loading'));assert.equal(s.timers.size,0);s.c.sgsBootReady({started:true});assert.equal(s.frames.length,0);
 assert(html.indexOf('id="sgsBootSetup"')<html.indexOf('src="/roomflow123.js'));assert(html.indexOf('id="sgsBoot"')<html.indexOf('<main'));assert(html.includes('pw17Sync(v);sgs11PaintStatus(v);sgs13PaintHand(v);window.sgsBootReady(v)'));assert(html.includes('html[data-sgs-loading] body>:not(#sgsBoot){opacity:0!important;visibility:hidden!important;pointer-events:none!important}'));assert(html.includes('html:not([data-sgs-loading]) #sgsBoot{display:none!important}'));assert(html.includes('找不到目前房間資料'));console.log('PASS: initial embedded mask, standalone compatibility, render/DOM/paint gate, timeout without unmask, retry and existing leave route, late failures ignored, old markup hidden');
})().catch(e=>{console.error(e);process.exitCode=1});
