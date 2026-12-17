/* Platform shell for the existing Whitechapel iframe. */
(()=>{
 const frame=document.getElementById('pwWcFrame');let state=null,tab='game';
 function apply(){
  try{frame.contentWindow?.wcMobile134?.(!!state&&document.body.classList.contains('pw129'),tab)}catch{}
 }
 frame.addEventListener('load',apply);
 window.PWWcShell134={sync(r){state=r;document.body.classList.toggle('wc134Shell',!!r);apply()},tab(t){tab=t;apply()}};
})();
