"""Local browser regression for the real SGS desktop/mobile presentation queues.
Install playwright + Chromium. Optional environment variables:
SGS_INDEX, SGS_CSS, SGS_ASSET_ROOT, SGS_CHROMIUM. No live game requests.
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from os import environ
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parent
INDEX=Path(environ.get('SGS_INDEX', ROOT/'index.html'))
CSS=Path(environ.get('SGS_CSS', ROOT/'mobile135.css'))
ASSETS=Path(environ.get('SGS_ASSET_ROOT', ROOT.parent))
source=(ROOT/'mobile135.js').read_text()
marker=' window.PWSgs135={sync,targets,compact:()=>active'
assert source.count(marker)==1
# Expose only the closure's actual mobile queue to this local fixture.
# This hook is not present in the deployed production script.
hook=""" window.beta21MobileTest={
  seed(v){active=true;tab='battle';state=v;eventPrev=null;syncEvents(v,true)},
  update(v){state=v;syncEvents(v,true);playMobileMotion(motionBatch);motionBatch=[]},
  stop(){clearMotion();active=false}
 };\n"""
source=source.replace(marker,hook+marker)
class H(SimpleHTTPRequestHandler):
    def translate_path(self,path):
        path=path.split('?')[0]
        if path in ('/sgs','/sgs/','/sgs/index.html'):return str(INDEX)
        if path=='/sgs/mobile135.css':return str(CSS)
        return str(ASSETS/path.lstrip('/'))
    def do_GET(self):
        if self.path.split('?')[0]=='/sgs/mobile135.js':
            data=source.encode();self.send_response(200);self.send_header('Content-Type','text/javascript; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
        super().do_GET()
    def log_message(self,*args):pass

SETUP="""()=>{document.body.classList.add('battle');let old=document.getElementById('players');if(old)old.id='playersReal';let fixture=document.createElement('div');fixture.innerHTML='<div id="players" style="position:fixed;display:block;inset:20px 10px 90px;width:auto;height:auto"><div id="seat-A" style="position:absolute;left:8%;top:40%;width:20%;height:20%;display:block"></div><div id="seat-B" style="position:absolute;right:8%;top:40%;width:20%;height:20%;display:block"></div></div><button id="audioGo">audio</button>';document.body.append(fixture);session=null;sgs169Pace=1;fxQuality=2;effectsEnabled=true;soundEnabled=true;sgsRc1Rebase=false;document.getElementById('volume').value=80;document.getElementById('audioGo').onclick=()=>{audio=new AudioContext();audio.resume()};
 for(const [id,name] of [['A','關羽'],['B','趙雲']]){const im=document.createElement('img');im.className='heroPortrait';im.style.cssText='width:85%;height:85%;object-fit:contain';im.src=portraits[name];document.getElementById('seat-'+id).append(im)}
 window.fixtureState=(matchId=1)=>({code:'test',matchId,started:true,turn:'A',phase:'play',me:'A',logs:[],logOrder175:[],combatFx:[],fxSeq:0,players:[{id:'A',name:'甲',hero:'關羽',alive:true,hp:4,maxHp:4,equip:{}},{id:'B',name:'乙',hero:'趙雲',alive:true,hp:1,maxHp:4,equip:{}}]});
 window.killFixture=(v)=>({...v,players:[v.players[0],{...v.players[1],hp:0,alive:false}],combatFx:[{source:'A',target:'B',weapon:'青釭劍',result:'hit',amount:2,seq:1,order175:1}]});
}"""
def run():
    srv=ThreadingHTTPServer(('127.0.0.1',0),H);Thread(target=srv.serve_forever,daemon=True).start()
    try:
      with sync_playwright() as p:
        opts=dict(args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
        if environ.get('SGS_CHROMIUM'):opts['executable_path']=environ['SGS_CHROMIUM']
        b=p.chromium.launch(**opts)
        for width,height in [(1440,900),(390,844)]:
          pg=b.new_page(viewport={'width':width,'height':height});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
          pg.goto(f'http://127.0.0.1:{srv.server_port}/sgs/',wait_until='domcontentloaded');pg.wait_for_function('window.PW20A5b && window.PW20A9')
          assert pg.title() in ('三國群英 V2.0 Beta 2','三國群英 V2.0 RC 1','三國群英 V2.0 Final')
          assert pg.get_by_text(pg.title().removeprefix('三國群英 ')+'｜多人連線',exact=True).count()==1
          pg.evaluate(SETUP);pg.evaluate("document.getElementById('audioGo').click()");pg.wait_for_function("audio.state==='running'&&[...document.querySelectorAll('#players img')].every(i=>i.complete&&i.naturalWidth)")
          compact=width<800
          pg.evaluate("""compact=>{const v=fixtureState();previousBattle=v;if(compact)beta21MobileTest.seed(v);const d=killFixture(v);window.deathState=d;
           window.watchBeta2={attack:false,contact:false,finished:false,shatter:false,overlap:false,early:false};
           const tick=()=>{const a=document.querySelector('.pw20A9Canvas'),sh=document.querySelector('.pw20A5bShatterCanvas'),w=watchBeta2;if(a){w.attack=true;if(a.dataset.contactFrame)w.contact=true}else if(w.attack)w.finished=true;if(sh){w.shatter=true;if(a)w.overlap=true;if(!w.contact||!w.finished)w.early=true}if(!w.stop)requestAnimationFrame(tick)};requestAnimationFrame(tick);
           battleEffects(d);if(compact)beta21MobileTest.update(d);
          }""",compact)
          pg.wait_for_function("watchBeta2.attack",timeout=10000)
          assert pg.evaluate("!document.querySelector('.pw20A5bShatterCanvas')")
          pg.wait_for_function("document.querySelector('.pw20A5bShatterCanvas')?.dataset.phase==='shatter'",timeout=15000)
          actual=pg.evaluate("""()=>{const c=document.querySelector('.pw20A5bShatterCanvas');return {pixel:c.width*c.height,budget:+c.dataset.effectPixelBudget,frame:+c.dataset.effectFrameMs,fragments:+c.dataset.fragments,owner:c.dataset.targetId,canvas:c.dataset.pw20Beta2,hit:c.dataset.hitSeq}}""")
          assert actual['pixel']<=actual['budget'] and actual['fragments']>20 and actual['owner']=='B' and actual['hit']=='1' and actual['canvas']=='queued-life',actual
          assert actual['frame']>= (40 if compact else 28),actual
          if environ.get('SGS_SCREENSHOTS'):pg.screenshot(path=str(Path(environ['SGS_SCREENSHOTS'])/f'beta21-{width}.jpg'),type='jpeg',quality=80)
          pg.wait_for_function("!document.querySelector('.pw20A5bShatterCanvas')",timeout=10000)
          assert pg.evaluate("watchBeta2.stop=true;watchBeta2.attack&&watchBeta2.contact&&watchBeta2.finished&&watchBeta2.shatter&&!watchBeta2.overlap&&!watchBeta2.early&&!document.querySelector('.pw20ShatterSource')&&PW20A5b.stats().soundCount===3"),pg.evaluate('watchBeta2')
          assert pg.evaluate("sgs167PlayLife({kind:'death',target:'B'},()=>true,false,true)===null")
          print(width,'queued attack, impact, shatter, no overlap',actual,flush=True)
          # A disappearance of the canvas, mute, reconnect or input must resolve
          # the queue and restore artwork; an old death cannot replay.
          pg.evaluate("""compact=>{if(compact)beta21MobileTest.stop();clearNotices(true);let v=fixtureState(2),d=killFixture(v);previousBattle=v;PW20A5b.collect(d,v,false);previousBattle=d;soundEnabled=false;window.beforeCue=PW20A5b.stats().soundCount;window.testLife=sgs167PlayLife({kind:'death',target:'B'},()=>true,compact,true);window.resolvedLife=false;testLife.finishedLife.then(()=>resolvedLife=true)}""",compact)
          pg.wait_for_function("testLife.dataset.phase==='crack'")
          pg.evaluate('sgsRc1Rebase=true')
          pg.wait_for_function("resolvedLife&&!document.querySelector('.pw20A5bShatterCanvas')&&!document.querySelector('.pw20ShatterSource')")
          assert pg.evaluate("PW20A5b.stats().soundCount===beforeCue&&sgs167PlayLife({kind:'death',target:'B'},()=>true,false,true)===null")
          assert not errs,errs
          print(width,'cancel, mute, rebase, no replay PASS',flush=True);pg.close()
        b.close()
    finally:srv.shutdown()
if __name__=='__main__':run()
