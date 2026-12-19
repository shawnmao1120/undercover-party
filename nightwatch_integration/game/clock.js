// A free action keeps the original deadline. A supply crate borrows a separate reply clock.
function plan(r,now=Date.now()){
 if(!r.g||r.g.ended()){r.clock=null;return 0}
 const old=r.clock,i=r.g.actor(),kind=r.g.pending(),bot=!!r.list[i].bot
 const same=old&&old.match===r.match&&old.i===i&&old.bot===bot
 let delay=bot?1800:1000*(kind?r.config.reply:r.config.turn),bank=null
 if(same&&!bot){
  const left=old.frozen?old.left:Math.max(0,r.until-now)
  if(old.kind===kind){delay=left;bank=old.bank}
  else if(kind==='pick'&&!old.kind)bank=left
  else if(!kind&&old.kind==='pick'&&old.bank!=null)delay=old.bank
 }
 r.clock={match:r.match,i,kind,bot,bank,frozen:!!r.hold,left:delay}
 return r.hold?0:delay
}
module.exports=plan
