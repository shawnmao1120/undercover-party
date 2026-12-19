'use strict';
const heroes=Object.freeze({典韋:[4,'魏','狂戟、死守'],荀彧:[3,'魏','獻策、籌謀'],龐統:[3,'蜀','鳳策、浴火'],馬岱:[4,'蜀','突騎、封路'],凌統:[4,'吳','旋鋒、疾刃'],徐盛:[4,'吳','威陣、築城'],賈詡:[3,'群','亂策、避禍'],董卓:[5,'群','暴威、奢宴']});
const prompts=new Set(['狂戟','死守','死守第二張','籌謀','鳳策','浴火','旋鋒','疾刃','威陣','威陣棄牌','亂策棄牌','避禍','暴威','奢宴']);
function state(r){return r.expansion13??={used:{},roads:[],queue:[]}}
const k=(p,s)=>p.id+':'+s;
function used(r,p,s,scope='turn'){let v=state(r).used[k(p,s)];return scope==='game'?v===1:scope==='round'?v===(r.expansion12?.round||1):v===(r.expansion12?.turn||0)}
function mark(r,p,s,scope='turn'){state(r).used[k(p,s)]=scope==='game'?1:scope==='round'?(r.expansion12?.round||1):(r.expansion12?.turn||0)}
function clearRoads(r,p){state(r).roads=state(r).roads.filter(x=>x.owner!==p.id)}
function roads(r){return state(r).roads.filter(x=>r.players.some(p=>p.id===x.owner&&p.alive)&&r.players.some(p=>p.id===x.target&&p.alive))}
function distance(r,a,b){return roads(r).filter(x=>x.owner===a.id&&x.target===b.id||x.owner===b.id&&x.target===a.id).length}
function range(r,p,base){return base+(p.hero==='馬岱'&&r.turn===p.id&&!(r.expansion12?.attackCount?.[p.id])?1:0)}
function limit(p,base){return base+(p.hero==='徐盛'&&p.equip?.armor?1:0)}
function queue(r,p,s){if(p?.alive&&!state(r).queue.some(q=>q.id===p.id&&q.skill===s))state(r).queue.push({id:p.id,skill:s})}
function available(r,p){if(r.phase!=='play'||r.turn!==p.id||r.pending||!p.alive)return [];return ({荀彧:['獻策'],馬岱:['封路'],賈詡:['亂策']}[p.hero]||[]).filter(s=>!used(r,p,s))}
module.exports={heroes,prompts,state,used,mark,clearRoads,roads,distance,range,limit,queue,available};
