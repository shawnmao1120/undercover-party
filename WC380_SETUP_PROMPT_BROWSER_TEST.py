"""Render larger setup prompts using the existing local game UI, without logging board data."""
import json,threading,time
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import server,whitechapel as wc
http=ThreadingHTTPServer(('127.0.0.1',0),server.H)
threading.Thread(target=http.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(http.server_port)
code='SETUPTEST';j='first';p='second'
nodes=[n['id'] for n in wc.N if n['id'].isdigit()]
r={'members':{j:'測試甲',p:'測試乙'},'g':dict(phase='setup',night=1,turn=0,hide=None,jack=None,targets=[],used=[],trail=[],done=[],checked={},coaches=3,alleys=2,mid=None,crime=None,clues=[],note='',result='',lastSpecialMove=None),'p':[],'last':time.time(),'host':j,'name':'local fixture','capacity':2,'privacy':'private','password':'','mode':'four','assignment':'random','ready':{j:True,p:True},'choice':{},'chat':[],'order':[j,p],'events':[]}
wc.R[code]=r
try:
 with sync_playwright() as pp:
  browser=pp.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox'])
  errors=[]
  def page(token,mobile,w,h):
   a=browser.new_page(viewport=dict(width=w,height=h),is_mobile=mobile,has_touch=mobile)
   a.set_default_timeout(10000)
   a.on('pageerror',lambda e:errors.append(str(e)))
   a.add_init_script("sessionStorage.setItem('wc',"+json.dumps(json.dumps(dict(code=code,token=token)))+");")
   a.goto(url+'/whitechapel.html?embedded=1&platform=110',wait_until='domcontentloaded')
   a.wait_for_function("typeof window.wcMobile134==='function'")
   if mobile:a.evaluate("window.wcMobile134(true,'game')")
   return a
  for w,h,mobile in [(1440,900,False),(390,700,True),(320,568,True)]:
   r['g'].update(phase='setup',hide=None,targets=[])
   a=page(j,mobile,w,h);b=page(p,mobile,w,h)
   selector=('#wc134Summary' if mobile else '#wc134Guide')+' .wcSetupHeadline'
   own=a.locator(selector);other=b.locator(selector)
   expect(own).to_have_text('秘密設定：選擇秘密據點')
   expect(other).to_have_text('傑克：秘密據點及目標設定中')
   for v,n in [(a,own),(b,other)]:
    expect(n).to_be_visible()
    size=n.evaluate("e=>parseFloat(getComputedStyle(e).fontSize)")
    assert size>=(18 if mobile else 22),(w,size)
    bounds=n.bounding_box();assert bounds and bounds['x']>=-1 and bounds['x']+bounds['width']<=w+1 and bounds['y']+bounds['height']<=h+1
    board=v.locator('#view').bounding_box();assert board and board['height']>150
   # Secret stage mutation must change only the authorized player's label.
   r['g']['hide']=nodes[0]
   expect(own).to_have_text('秘密設定：選擇目標')
   expect(other).to_have_text('傑克：秘密據點及目標設定中')
   r['g']['phase']='deploy'
   expect(own).to_have_count(0);expect(other).to_have_count(0)
   a.close();b.close()
   print('PASS enlarged readable setup heading, role isolation, stage cleanup and layout',w,h,flush=True)
  browser.close()
  assert not errors,errors
finally:
 http.shutdown();wc.R.pop(code,None)
