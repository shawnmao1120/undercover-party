/* Mobile board workspace for existing online chess-family rooms. */
(()=>{
const $=id=>document.getElementById(id), api=()=>window.PWChessBoard131;
let root=null,key='',zoom=1,ro=null,saved=null,tools=false,raf=0,active=false,room=null;
let promoDraft=null;
function el(tag,id,cls){const e=document.createElement(tag);if(id)e.id=id;if(cls)e.className=cls;return e}
function button(id,label,fn){const e=el('button',id);e.type='button';e.textContent=label;e.onclick=fn;return e}
function closeTools(){tools=false;$('ch131Tools')?.setAttribute('aria-expanded','false');root?.classList.remove('ch131ToolsOpen')}
function boardTab(){$('pw129Tab_game')?.click();closeTools()}
function schedule(){cancelAnimationFrame(raf);raf=requestAnimationFrame(fit)}
function fit(){
 const scroll=$('ch131Scroll'),board=$('chessBoard'),a=api()?.state();
 if(!active||!scroll||!a?.w||!a.h||!scroll.clientWidth||!scroll.clientHeight)return;
 const cw=scroll.clientWidth,ch=scroll.clientHeight;
 const fitWidth=Math.max(48,Math.floor(Math.min(cw-10,(ch-10)*a.w/a.h,800)));
 const width=Math.floor(fitWidth*zoom),height=Math.round(width*a.h/a.w);
 const prevW=board.offsetWidth,prevH=board.offsetHeight,oldX=scroll.scrollLeft,oldY=scroll.scrollTop;
 const oldZoom=board.dataset.zoom131;
 if(board.style.getPropertyValue('--board131-w')!==width+'px'){
  board.style.setProperty('--board131-w',width+'px');board.style.setProperty('--board131-h',height+'px');
  if(oldZoom!==String(zoom)){
   const cx=prevW>cw?(oldX+cw/2)/prevW:.5,cy=prevH>ch?(oldY+ch/2)/prevH:.5;
   scroll.scrollLeft=Math.max(0,cx*width-cw/2);scroll.scrollTop=Math.max(0,cy*height-ch/2);
  }
 }
 board.dataset.zoom131=String(zoom);$('ch131ZoomFit').textContent=zoom===1?'適合畫面':Math.round(zoom*100)+'%';
 $('ch131ZoomOut').disabled=zoom<=1;$('ch131ZoomIn').disabled=zoom>=4;
}
function setZoom(v){zoom=Math.min(4,Math.max(1,v));fit()}
function paint(){
 if(!active||!root||!root.isConnected)return;
 const a=api()?.state();if(!a?.room)return;
 const q=a.pending,playing=a.playing,turn=playing&&a.side===a.turn;
 const msg=q?(q.move.length===0?'停一手':q.move.map(a.coord).join(' → ')):playing?(turn?'輪到你：選擇位置':a.side?'等待對手':'觀戰模式'):'本局已結束';
 $('ch131Selection').textContent=a.sending?'送出中…':msg;
 $('ch131Confirm').textContent=q?.move.length===0?'確認停手':'確認落子';
 $('ch131Confirm').disabled=!a.valid;$('ch131Cancel').disabled=!q||a.sending;
 const promotion=$('ch131Promotion');if(q!==promoDraft){promoDraft=q;promotion.value='5'}
 promotion.hidden=!q?.promote;promotion.disabled=a.sending;
 root.dataset.turn131=turn?'self':'other';
 root.dataset.request131=String(!!a.room.request&&a.room.request.by!==a.room.me&&!!a.side&&playing);
 $('chPass').disabled=!turn||a.sending||a.kind!=='go';
}
function restore(){
 closeTools();if(ro){ro.disconnect();ro=null}cancelAnimationFrame(raf);
 if(saved){
  const {board,stage,aside,layout}=saved;
  if(stage.isConnected&&layout.isConnected){stage.before(board);stage.remove();aside.classList.remove('ch131ActionMenu');aside.removeAttribute('id')}
  board.style.removeProperty('--board131-w');board.style.removeProperty('--board131-h');delete board.dataset.zoom131;
  saved=null;
 }
 const was=active;active=false;root=null;room=null;key='';zoom=1;promoDraft=null;document.body.classList.remove('chess131');if(was)api()?.leave();
}
function mount(layout,board,aside){
 const stage=el('div','ch131Stage'),scroll=el('div','ch131Scroll'),canvas=el('div','ch131Canvas');
 scroll.tabIndex=0;scroll.setAttribute('aria-label','可放大及滑動的棋盤');
 const controls=el('div','ch131Controls'),zooms=el('div','ch131Zooms');
 const dock=el('div','ch131Dock'),selection=el('div','ch131Selection');selection.setAttribute('role','status');
 const promo=el('select','ch131Promotion');promo.hidden=true;promo.setAttribute('aria-label','西洋棋兵升變');
 for(const [n,label] of [[5,'升變：皇后'],[4,'升變：城堡'],[3,'升變：主教'],[2,'升變：騎士']])promo.add(new Option(label,n));
 const confirm=button('ch131Confirm','確認落子',()=>api()?.confirm(+promo.value)),cancel=button('ch131Cancel','取消',()=>api()?.cancel());
 const toggle=button('ch131Tools','對局操作',()=>{tools=!tools;root.classList.toggle('ch131ToolsOpen',tools);toggle.setAttribute('aria-expanded',String(tools))});
 toggle.setAttribute('aria-controls','ch131ActionMenu');toggle.setAttribute('aria-expanded','false');
 aside.id='ch131ActionMenu';aside.classList.add('ch131ActionMenu');
 zooms.append(button('ch131ZoomOut','−',()=>setZoom(zoom-.5)),button('ch131ZoomFit','適合畫面',()=>setZoom(1)),button('ch131ZoomIn','＋',()=>setZoom(zoom+.5)));
 controls.append(zooms,toggle);dock.append(selection,promo,cancel,confirm);stage.append(scroll,controls,dock);scroll.append(canvas);board.before(stage);canvas.append(board);
 $('ch131ZoomOut').setAttribute('aria-label','縮小棋盤');$('ch131ZoomIn').setAttribute('aria-label','放大棋盤');
 saved={board,stage,aside,layout};
 let down=null,suppress=false;
 scroll.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};suppress=false},true);
 scroll.addEventListener('pointermove',e=>{if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>9)suppress=true},true);
 scroll.addEventListener('pointercancel',()=>{down=null;suppress=true},true);
 scroll.addEventListener('click',e=>{if(suppress&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation();suppress=false}down=null},true);
 if(window.ResizeObserver){ro=new ResizeObserver(schedule);ro.observe(scroll)}
 aside.addEventListener('click',e=>{if(e.target.closest('button:not(:disabled)'))closeTools()});
}
function sync(r){
 if(!r){restore();return}const hall=$('chessHall'),layout=hall?.querySelector('.chessLayout'),board=$('chessBoard'),aside=layout?.querySelector(':scope>aside');
 if(!layout||!board||!aside){restore();return}
 const k=r.game+'#'+r.code+':'+r.w+'x'+r.h;
 if(!active||root!==hall||key!==k||saved?.board!==board){restore();root=hall;active=true;key=k;document.body.classList.add('chess131');mount(layout,board,aside)}
 room=r;document.body.classList.add('chess131');paint();schedule()
}
window.PWChess131={sync,paint,fit,boardTab,tab(next){if(next!=='game')closeTools();schedule()}};
document.addEventListener('pointerdown',e=>{if(tools&&!e.target.closest('#ch131Tools,#ch131ActionMenu'))closeTools()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&tools){closeTools();$('ch131Tools')?.focus()}});
window.addEventListener('resize',schedule);window.visualViewport?.addEventListener('resize',schedule);
})();
