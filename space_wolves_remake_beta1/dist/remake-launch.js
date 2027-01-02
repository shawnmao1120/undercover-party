'use strict';
(()=>{
 const panel=$('launchPanel');
 function open(){if(globalThis.SpaceNet?.active()||!$('netPanel').hidden)return;panel.hidden=false;paused=true;cancelPlayerInput()}
 function hide(){panel.hidden=true;paused=false;cancelPlayerInput();try{sessionStorage.setItem('space-wolves-remake-beta1-menu-seen','1')}catch{}}
 function action(fn){hide();fn?.()}
 $('launchExplore').onclick=()=>{globalThis.RemakeDamage?.clearPreview();hide()};
 $('launchAI').onclick=()=>action(()=>globalThis.SpaceAI?.open());
 $('launchNet').onclick=()=>action(()=>{if(location.protocol==='file:'){toast('離線版可使用單人 AI；多人需使用獨立伺服器。');return}$('netButton').click()});
 $('launchWardrobe').onclick=()=>action(wardrobe);
 $('launchTour').onclick=()=>action(()=>globalThis.RemakeImmersion?.openTour());
 $('launchPresentation').onclick=()=>action(()=>globalThis.RemakePresentation?.openPreview());
 $('launchDamage').onclick=()=>action(()=>globalThis.RemakeDamage?.openPreview());
 globalThis.RemakeMenu={open,hide};
 let entered=false;try{entered=sessionStorage.getItem('space-wolves-remake-beta1-menu-seen')==='1'}catch{}
 if(!entered&&!location.hash&&!globalThis.SpaceNet?.active()&&$('netPanel').hidden)open();
})();
