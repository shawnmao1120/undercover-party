'use strict';
// Run the actual pure UI helpers in a minimal DOM environment.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync(__dirname+'/lobby.html','utf8');
const section=html.slice(html.indexOf('const friendID379='),html.indexOf('function ensureFriends118(){'));
const clock=html.slice(html.indexOf('let inviteClock379='),html.indexOf('function ensureInviteCenter114(){')).replace('setInterval(paintInviteCountdown379,1000);','');
let now=100,resolveLookup;const ids={};
function node(tag,text='',className=''){return {tag,textContent:text,className,children:[],dataset:{},value:'',disabled:false,append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a},setAttribute(){},hidden:false}}
for(const id of ['friendIDInput379','friendIDResult379','friendIDFind379','friendIDStatus379','friendCenter118','friendNotice118'])ids[id]=node('div');
ids.friendCenter118.open=true;
const calls=[];
const context=vm.createContext({node,$:id=>ids[id],friend118:{available:true,data:{self:'3'.repeat(24)},busy:new Set()},friendBlocked118:()=>false,friendRelation118:()=>'',avatar7:()=>node('img'),bridge:{friendFind:()=>new Promise(r=>resolveLookup=r),friendAction:async(a,id)=>{calls.push([a,id]);return ''}},openFriends118:(...a)=>calls.push(a),performance:{now:()=>now},Date,Number,String,Math});
vm.runInContext(section+'\n'+clock+'\nglobalThis.api={normalizeFriendID379,lookupFriend379,requestFriendID379,resetFriendID379,drawFriendID379,updateInviteClock379,inviteRemaining379}',context);
const api=context.api,id='ab'.repeat(12),u={id,name:'<b>友人</b>',avatar:'pw0f0'};
(async()=>{
 assert.equal(api.normalizeFriendID379(' '+id.toUpperCase()+' '),id);assert.equal(api.normalizeFriendID379('x'), '');
 api.updateInviteClock379(200);now+=1500;assert.equal(api.inviteRemaining379(202),1);now+=1000;assert.equal(api.inviteRemaining379(202),0);
 // Ignore repeated server timestamps: local elapsed time must not rewind.
 api.updateInviteClock379(200);assert.equal(api.inviteRemaining379(202),0);
 ids.friendIDInput379.value=id;
 let pending=api.lookupFriend379();api.resetFriendID379();resolveLookup({player:u,relationship:''});await pending;assert.equal(ids.friendIDResult379.children.length,0);
 ids.friendIDInput379.value=id;pending=api.lookupFriend379();resolveLookup({player:u,relationship:''});await pending;
 assert.equal(ids.friendIDResult379.children[0].children[0].children[1].children[0].textContent,u.name);
 await api.requestFriendID379(u);assert.deepEqual(calls[0],['social_request_id',id]);assert.equal(calls[1][0],'outgoing');
 console.log('PASS ID validation, stale lookup, explicit request, text rendering, server-clock invitation countdown');
})().catch(e=>{console.error(e);process.exit(1)});
