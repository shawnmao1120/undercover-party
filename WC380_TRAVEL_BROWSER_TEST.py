"""Local browser UI checks of private movement selection; no game locations logged."""
import json,threading,time
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import server,whitechapel as wc
http=ThreadingHTTPServer(('127.0.0.1',0),server.H)
threading.Thread(target=http.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(http.server_port)
code='UITEST';jack='privatetest';police='publictest'
# Use existing renderable game identifiers internally solely to mount the UI.
nodes=[n['id'] for n in wc.N if n['id'].isdigit()]
r={'members':{jack:'測試甲',police:'測試乙'},'g':dict(phase='jack',night=1,turn=1,hide=nodes[0],jack=nodes[1],targets=[],used=[],trail=[nodes[1]],done=[],checked={},coaches=3,alleys=2,mid=None,crime=None,clues=[],note='',result='',lastSpecialMove=None),'p':[],'last':time.time(),'host':jack,'name':'local fixture','capacity':2,'privacy':'private','password':'','mode':'four','assignment':'random','ready':{jack:True,police:True},'choice':{},'chat':[],'order':[jack,police],'events':[]}
wc.R[code]=r
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox'])
  def page(token,mobile,width,height):
   a=browser.new_page(viewport=dict(width=width,height=height),is_mobile=mobile,has_touch=mobile)
   a.set_default_timeout(10000)
   a.add_init_script("sessionStorage.setItem('wc',"+json.dumps(json.dumps(dict(code=code,token=token)))+");")
   a.goto(url+'/whitechapel.html?embedded=1&platform=110',wait_until='domcontentloaded')
   a.wait_for_function("typeof window.wcMobile134==='function'")
   if mobile:a.evaluate("window.wcMobile134(true,'game')")
   return a
  for mobile,w,h in [(False,1440,900),(True,390,700),(True,320,568)]:
   a=page(jack,mobile,w,h)
   status=a.locator('#wcTravelStatus')
   expect(status).to_be_visible();expect(status).to_contain_text('目前選擇：步行')
   expect(a.locator('#walk')).to_have_attribute('aria-pressed','true')
   for key,label in [('coach','馬車'),('alley','小巷'),('walk','步行')]:
    a.locator('#'+key).click()
    expect(status).to_contain_text('目前選擇：'+label)
    expect(a.locator('#'+key)).to_have_attribute('aria-pressed','true')
    expect(a.locator('#'+key)).to_have_class(__import__('re').compile('wcTravelSelected'))
    a.wait_for_function("!document.querySelector('#wcTravelStatus').textContent.includes('同步中')")
    assert a.locator('#'+key).evaluate("e=>getComputedStyle(e).color")=='rgb(24, 34, 45)'
    bounds=status.bounding_box()
    assert bounds and bounds['x']>=-1 and bounds['x']+bounds['width']<=w+1
    if mobile:assert bounds['y']+bounds['height']<=h+1
   if mobile:assert status.evaluate("e=>e.parentElement.id")=='wc134Actions'
   a.close()
   print('PASS visible selection, computed gold styling, synchronized text and no horizontal clipping',w,h,flush=True)
  a=page(police,True,390,700)
  expect(a.locator('#wc134Summary')).to_contain_text('身分：警探')
  expect(a.locator('#wcTravelStatus')).to_be_hidden()
  expect(a.locator('#coach')).to_be_hidden()
  assert a.locator('#wcTravelStatus').text_content()==''
  print('PASS other role cannot see the private selection controls',flush=True)
  a.close()
  # An unfinished selection is recovered after reconnect.
  r['g']['mid']=nodes[2]
  a=page(jack,True,390,700)
  expect(a.locator('#wcTravelStatus')).to_contain_text('目前選擇：馬車')
  a.wait_for_function("document.querySelector('#wcTravelStatus').textContent.includes('已選定')")
  expect(a.locator('#coach')).to_have_attribute('aria-pressed','true')
  for key in ('walk','coach','alley'):expect(a.locator('#'+key)).to_be_disabled()
  a.close();browser.close()
  print('PASS unfinished selection restores after reconnect',flush=True)
finally:
 http.shutdown();wc.R.pop(code,None)
