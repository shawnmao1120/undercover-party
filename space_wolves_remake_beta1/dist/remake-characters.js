/* Original fixed-character picker used by BOTH PARTY WORLD and direct-game waiting rooms. */
'use strict';
globalThis.SWCharacterPicker=(()=>{
 const styles='.swCharBox{margin:4px 0;padding:10px;border:1px solid #5998ad;border-radius:14px;background:#09263e;color:#e9f5fb;min-width:0}.swCharBox>.swCharHeader{display:flex;align-items:center;gap:10px;font-weight:700}.swCharToggle:focus-visible{outline:2px solid #9be7e5;outline-offset:3px}.swCharSummary{display:grid;gap:4px;flex:1;min-width:0}.swCharSummary small{color:#b1c9d6;font-weight:400;overflow-wrap:anywhere}.swCharToggle{border:1px solid #68acbc;border-radius:8px;background:#153d52;padding:8px;color:#c5f9ef;font-size:13px;white-space:nowrap}.swCharBox[data-expanded="true"] .swCharToggle{background:#103344}.swCharBox[data-expanded="false"] .swCharContents{display:none}.swCharGrid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px;margin-top:12px}.swCharBox .swCharCard{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:4px;padding:5px 2px 7px;min-width:0;border:1px solid #48677c;border-top:3px solid var(--charColor);border-radius:9px;background:#123249;color:#e8f6ff;overflow:hidden;min-height:120px;box-shadow:none;line-height:1.15;text-align:center}.swCharBox .swCharCard:not(:disabled):hover,.swCharBox .swCharCard:not(:disabled):focus-visible{background:#214b61;color:#fff;border-color:var(--charColor)}.swCharBox .swCharCard[data-state="mine"]{border:2px solid #e9cd83;background:#235049;color:#fff2c5;opacity:1}.swCharBox .swCharCard[data-state="taken"]{opacity:.58;cursor:not-allowed}.swCharBox .swCharCard[data-state="bot"]{border-style:dashed;border-top-style:solid}.swCharBox .swCharCard strong{font-size:13px;max-width:100%;overflow-wrap:anywhere}.swCharBox .swCharCard small{font-size:11px;color:#b4d5e2;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.swCharBox .swCharCard[data-state="mine"] small{color:#f7e1a3}.swCharPortrait{display:inline-block;width:69px;aspect-ratio:152/180;background-repeat:no-repeat;background-size:500% 300%;flex:none;vertical-align:middle}.swCharSummaryPortrait{width:53px}.swCharRosterPortrait{width:39px}.swCharHelp{margin:8px 0 2px;color:#b5d1df;font-size:12px;line-height:1.5}@media(max-width:700px){.swCharGrid{grid-template-columns:repeat(3,minmax(0,1fr))}.swCharBox .swCharCard{min-height:114px}.swCharPortrait{width:59px}.swCharSummaryPortrait{width:48px}.swCharRosterPortrait{width:36px}}@media(min-width:1024px){.swCharBox{margin:0;padding:12px}.swCharBox .swCharToggle{display:none}.swCharBox .swCharContents{display:block}.swCharBox[data-expanded="false"] .swCharContents{display:block}.swCharBox .swCharCard{min-height:114px}.swCharBox .swCharGrid{gap:8px}.swCharBox .swCharSummaryPortrait{width:46px}#netDialog:has(.netWaitingSplit){width:min(1400px,100%)}.netWaitingSplit{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start;gap:16px}.netWaitingSplit #netCharacterPicker{min-width:0}.netWaitingSplit .netRoster{grid-template-columns:repeat(2,minmax(0,1fr));max-height:none;overflow:visible;margin-top:0}.netWaitingSplit .crewText{min-width:0;overflow-wrap:anywhere}}@media(min-width:1400px){.netWaitingSplit .netRoster{grid-template-columns:repeat(3,minmax(0,1fr))}}';
 function ensureStyles(doc){if(doc.getElementById('swCharacterPickerStyle'))return;const el=doc.createElement('style');el.id='swCharacterPickerStyle';el.textContent=styles;doc.head.append(el)}
 function element(doc,tag,cls,txt){const e=doc.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=String(txt);return e}
 function valid(id){return Number.isInteger(id)&&id>=0&&id<15}
 function portrait(id,{base='',kind='',doc=document}={}){
  ensureStyles(doc);const e=element(doc,'span','swCharPortrait '+kind);e.setAttribute('aria-hidden','true');
  if(valid(id)){e.style.backgroundImage='url("'+base+'/assets/characters-beta2.webp?v=beta2")';e.style.backgroundPosition=(id%5*25)+'% '+(Math.floor(id/5)*50)+'%'}
  return e
 }
 function render(root,room,me,onChoose,{base='',disabled=false,open=false,onToggle=()=>{}}={}){
  const doc=root.ownerDocument||document;ensureStyles(doc);
  if(!room?.characterMode||!Array.isArray(room.characters)||room.characters.length!==15||!valid(me?.characterId)){return null}
  const choices=room.characters,own=choices.find(c=>c.id===me.characterId);
  if(!own)return null;
  const seats=new Map(room.roster.map(p=>[p.characterId,p])),box=element(doc,'section','swCharBox');box.id='swCharacterBox';box.setAttribute('aria-label','選擇角色');box.dataset.expanded=String(!!open);
  const summary=element(doc,'div','swCharHeader'),info=element(doc,'span','swCharSummary');info.append(element(doc,'strong','', '選擇角色 · '+own.name),element(doc,'small','',own.title+'｜專屬配色'));
  const toggle=element(doc,'button','swCharToggle',open?'收合選角':'展開 15 名角色');toggle.type='button';toggle.setAttribute('aria-controls','swCharacterContents');toggle.setAttribute('aria-expanded',String(!!open));
  summary.append(portrait(own.id,{base,kind:'swCharSummaryPortrait',doc}),info,toggle);box.append(summary);
  const grid=element(doc,'div','swCharGrid'),help=element(doc,'p','swCharHelp','每個角色的顏色與服裝固定。已被真人選擇的角色不能重複；AI 使用的角色可優先交換。');
  for(const c of choices){
   if(!valid(c.id)||typeof c.color!=='string'||!/^#[0-9a-f]{6}$/i.test(c.color))continue;
   const holder=seats.get(c.id),mine=holder?.id===me.id,bot=!!holder?.bot,taken=!!holder&&!mine&&!bot;
   const label=mine?'目前角色':taken?'已選擇：'+holder.name:bot?'AI 使用 · 可交換':'可選擇';
   const button=element(doc,'button','swCharCard');button.type='button';button.id='swCharPick-'+c.id;button.dataset.state=mine?'mine':taken?'taken':bot?'bot':'free';button.style.setProperty('--charColor',c.color);button.disabled=disabled||mine||taken;
   button.setAttribute('aria-label',c.name+'，'+c.title+'，'+label);button.setAttribute('aria-pressed',String(mine));
   const sub=element(doc,'small','',label);sub.title=label;
   button.append(portrait(c.id,{base,doc}),element(doc,'strong','',c.name),sub);
   button.onclick=()=>{if(!button.disabled)onChoose(c.id,me.characterId)};grid.append(button);
  }
  const body=element(doc,'div','swCharContents');body.id='swCharacterContents';body.append(help,grid);box.append(body);toggle.onclick=()=>{const expanded=box.dataset.expanded!=='true';box.dataset.expanded=String(expanded);toggle.textContent=expanded?'收合選角':'展開 15 名角色';toggle.setAttribute('aria-expanded',String(expanded));onToggle(expanded)};root.append(box);return box
 }
 return {render,portrait};
})();
