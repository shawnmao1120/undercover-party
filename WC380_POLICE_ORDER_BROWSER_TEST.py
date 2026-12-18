"""Browser tests of sequence UI and turn ownership using existing game assets."""
import json,threading,time
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import server,whitechapel as wc
http=ThreadingHTTPServer(('127.0.0.1',0),server.H)
threading.Thread(target=http.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(http.server_port)
code='ORDERTEST';j='first';p='second';q='third'
nodes=[n['id'] for n in wc.N if n['id'].isdigit()]
r={'members':{j:'測試甲',p:'測試乙',q:'測試丙'},'g':dict(phase='move',night=1,turn=1,hide=nodes[0],jack=nodes[1],targets=[],used=[],trail=[nodes[1]],done=[],checked={},coaches=3,alleys=2,mid=None,crime=None,clues=[],note='',result='',lastSpecialMove=None),'p':list(wc.Y[:5]),'last':time.time(),'host':j,'name':'local fixture','capacity':3,'privacy':'private','password':'','mode':'four','assignment':'random','ready':{j:True,p:True,q:True},'choice':{},'chat':[],'order':[j,p,q],'events':[]}
wc.R[code]=r
try:
 with sync_playwright() as pp:
  browser=pp.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox'])
  errors=[]
  def page(token,mobile,w,h):
   a=browser.new_page(viewport=dict(width=w,height=h),is_mobile=mobile,has_touch=mobile)
   a.set_default_timeout(12000)
   a.on('pageerror',lambda e:errors.append(str(e)))
   a.add_init_script("sessionStorage.setItem('wc',"+json.dumps(json.dumps(dict(code=code,token=token)))+");")
   a.goto(url+'/whitechapel.html?embedded=1&platform=110',wait_until='domcontentloaded')
   a.wait_for_function("typeof window.wcMobile134==='function'")
   if mobile:a.evaluate("window.wcMobile134(true,'game')")
   return a
  for mobile_w,mobile_h in [(390,700),(320,568)]:
   r['g'].update(phase='move',done=[],checked={},turn=1)
   a=page(p,False,1440,900);b=page(q,True,mobile_w,mobile_h)
   pages=[a,b]
   def state_ui(index,phase):
    owner=index%2
    for n,v in enumerate(pages):
     label=v.locator('#wcPoliceTurn')
     expect(label).to_contain_text(f'警探 {index+1}/5')
     expect(label).to_contain_text(phase)
     expect(label).to_have_attribute('data-own',str(n==owner).lower())
     expect(v.locator('#who')).to_be_hidden()
     expect(v.locator('#who')).to_have_value(str(index))
     expect(v.locator('.wcCurrentDetectiveRing')).to_have_count(1)
     if n==owner:expect(v.locator('#pass')).to_be_enabled()
     else:expect(v.locator('#pass')).to_be_disabled()
     bounds=label.bounding_box();assert bounds and bounds['width']>0 and bounds['x']>=-1 and bounds['x']+bounds['width']<=v.viewport_size['width']+1
    return pages[owner]
   def skip(curr):
    curr.locator('#pass').click()
    if curr is b:
     expect(curr.locator('#wc134Dialog')).to_be_visible()
     for _ in range(5):
      curr.locator('#wc134Confirm').click()
      try:expect(curr.locator('#wc134Dialog')).to_be_hidden(timeout=500);break
      except AssertionError:time.sleep(.2)
     else:raise AssertionError('skip confirmation failed')
   for phase in ('移動','調查'):
    for i in range(5):skip(state_ui(i,phase))
   for v in pages:expect(v.locator('#wcPoliceTurn')).to_be_hidden()
   for v in pages:v.close()
   print('PASS desktop/mobile sequential turn handoff and confirmed pass across both phases',mobile_w,mobile_h,flush=True)
  browser.close()
  assert not errors,errors
finally:
 http.shutdown();wc.R.pop(code,None)
