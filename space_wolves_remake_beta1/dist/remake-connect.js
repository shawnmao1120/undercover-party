'use strict';
// Bounded, per-session transport diagnostics. No player identifiers or game state.
(() => {
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 class ConnectionPace {
  constructor(){this.reset()}
  reset(){this.samples=[];this.mean=0;this.jitter=0}
  record(rtt){if(!Number.isFinite(rtt)||rtt<0)return;const n=clamp(rtt,0,15000);if(!this.samples.length)this.mean=n;else{const d=Math.abs(n-this.mean);this.mean+=.2*(n-this.mean);this.jitter+=.2*(d-this.jitter)}this.samples.push(n);if(this.samples.length>32)this.samples.shift()}
  timeout(){return Math.round(clamp(3500+4*this.mean+6*this.jitter,6500,11000))}
  delay({moving=false,meeting=false,quiet=false,hidden=false,lobby=false,failures=0,connected=false,resumePending=false,offline=false,backlog=0}={},random=Math.random()){
   const j=clamp(random,0,1);
   if(offline)return 4000;
   if(resumePending&&!hidden&&(!failures||connected))return 1;
   if(!connected)return Math.min(5000,700*2**Math.min(failures,3)+Math.round(j*320));
   const base=hidden?2400:lobby?1450:meeting?480:moving?Math.max(80,290-Math.min(210,this.mean)-Math.min(30,backlog)):quiet?750:550;
   return Math.round(base+j*(hidden?180:40));
  }
  metrics(){const sorted=[...this.samples].sort((a,b)=>a-b);return {rttAverage:sorted.length?Math.round(this.mean):null,rttP95:sorted.length?Math.round(sorted[Math.ceil(sorted.length*.95)-1]):null,jitter:sorted.length?Math.round(this.jitter):null,sampleCount:sorted.length}}
 }
 class ServerClock {
  constructor(){this.reset()}
  reset(){this.anchor=null;this.mono=0;this.last=null}
  observe(serverMs,rtt,mono){if(!Number.isFinite(serverMs)||!Number.isFinite(mono))return;
   const target=serverMs+clamp(Number.isFinite(rtt)?rtt/2:0,0,2500);
   if(this.anchor===null){this.anchor=target;this.mono=mono;this.last=target;return}
   const current=this.now(mono,target),error=target-current;
   // Do not run a visible countdown backwards between snapshots.
   this.anchor=current+(error>3000?error:clamp(error*.3,-120,120));this.mono=mono;
  }
  now(mono,fallback=Date.now()){if(this.anchor===null)return fallback;const value=this.anchor+Math.max(0,mono-this.mono);this.last=Math.max(this.last,value);return this.last}
 }
 globalThis.RemakeConnection={ConnectionPace,ServerClock};
})();
