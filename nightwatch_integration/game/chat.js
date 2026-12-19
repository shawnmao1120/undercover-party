const {randomUUID}=require('node:crypto')
function init(r){
 r.chat={id:randomUUID(),seq:0,items:[]}
}
function delta(r,i,b){
 const c=r.chat
 const since=b.channel===c.id&&Number.isSafeInteger(b.cursor)&&b.cursor>=0&&b.cursor<=c.seq?b.cursor:0
 if(b.channel===c.id&&b.cursor===c.seq)return null
 return {id:c.id,seq:c.seq,items:c.items.filter(m=>m.n>since).map(({sender,...m})=>({...m,mine:sender===r.list[i].chatId}))}
}
function write(r,i,b){
 const p=r.list[i],c=r.chat,now=Date.now()
 if(b.channel!==c.id)throw '房間已換局，請重新發言'
 if(r.g&&!r.g.ended()&&r.g.view(i).seats[i].out)throw '淘汰後可閱讀，結案後可再發言'
 if(typeof b.text!=='string'||!b.text.trim()||Array.from(b.text).length>120)throw '請輸入 1～120 個字'
 let text=b.text.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,' ').trim()
 if(!text)throw '請輸入文字'
 if(p.sentAt&&now-p.sentAt<800)throw '請稍等一下再送出'
 p.sentAt=now;p.chatId??=randomUUID()
 c.items.push({n:++c.seq,name:p.name,sender:p.chatId,text,time:now,round:r.g?.view(i).R||0})
 if(c.items.length>60)c.items.shift()
}
module.exports={init,delta,write}
