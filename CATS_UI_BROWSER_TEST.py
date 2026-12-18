"""Local browser and HTTP verification of existing card-room interface changes."""
import json, threading, time, uuid, urllib.request, os, re
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
import server
http=ThreadingHTTPServer(('127.0.0.1',0),server.H)
threading.Thread(target=http.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(http.server_port)
def post(action,**data):
    req=urllib.request.Request(url+'/api',data=json.dumps(dict(action=action,**data)).encode(),headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=5) as resp:return json.load(resp)

def create():
    a=post('create',game='cats',name='Local A',capacity=2,visitor=str(uuid.uuid4()),roomName='Card UI QA')
    code=a['code'];b=post('join',game='cats',code=code,name='Local B',visitor=str(uuid.uuid4()))
    post('ready',code=code,token=b['token'],ready=True)
    st=post('start',code=code,token=a['token'])
    C=server.rooms[code]
    me=st['me'];other=next(q['id'] for q in st['players'] if q['id']!=me)
    C['cg'].update(hands={me:['shuffle','defuse','favor','cat','cat','skip'],other:['skip','cat','defuse']},turn=me,deck=['attack','cat','skip','peek','shuffle','cat','bomb'],discard=['cat'],pending=None,extra=1,log=[],peek={},dead=[],winner=[])
    return a,b,C,me,other

def sync_page(page):
    page.evaluate("()=>window.pw139Retry?.()")
def wait_pred(page,pred,timeout=11):
    limit=time.monotonic()+timeout
    while time.monotonic()<limit:
        if pred():return
        page.wait_for_timeout(75)
    assert pred(),'server state did not update'
def open_page(browser,a,w,h,mobile,base=None):
    page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=mobile,has_touch=mobile)
    page.set_default_timeout(16000)
    page.add_init_script("localStorage.setItem('partyV2',"+json.dumps(json.dumps(dict(code=a['code'],token=a['token'])))+");")
    native=[]
    page.on('dialog',lambda d:(native.append(d.type),d.dismiss()))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    if base:
        def route_index(route):route.fulfill(status=200,content_type='text/html',body=(base/'index.html').read_bytes())
        page.route(re.compile(r'^'+re.escape(url)+r'/(?:\?.*)?$'),route_index)
        def static_handler(f,ctype):
            def handle(route):route.fulfill(status=200,content_type=ctype,body=(base/f).read_bytes())
            return handle
        for f,ctype in [('card132.js','application/javascript'),('card132.css','text/css')]:
            page.route(re.compile(re.escape('/'+f)+'(?:\\?.*)?$'),static_handler(f,ctype))
    page.goto(url+'/',wait_until='domcontentloaded')
    expect(page.locator('#cgCenter[data-card-game=cats][data-phase=playing] button[data-cat-index="0"]')).to_be_visible()
    return page,native,errors
try:
    with sync_playwright() as pp:
        browser=pp.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox'])
        # Baseline from the supplied unmodified official package (optional).
        for w,h,mobile in [(1536,864,False),(390,844,True),(320,568,True),(568,320,True)]:
            a,b,C,me,other=create();G=C['cg']
            old_size=None
            if not mobile and Path('../catsui/base/index.html').exists():
                old,_,_=open_page(browser,a,w,h,mobile,Path('../catsui/base'))
                old_size=(old.locator('#cgCenter button[data-cat-index="0"] img').bounding_box()['height'],old.locator('#cgCenter .catBack').bounding_box()['height'])
                old.close()
            page,native,errors=open_page(browser,a,w,h,mobile)
            first=page.locator('#cgCenter button[data-cat-index="0"]')
            img=first.locator('img');card_box=first.bounding_box();img_box=img.bounding_box();pile_box=page.locator('#cgCenter .catBack').bounding_box()
            assert card_box and img_box and pile_box
            if old_size:
                assert img_box['height']>old_size[0]*1.12,(img_box['height'],old_size[0])
                assert pile_box['height']>old_size[1]*1.25 and pile_box['height']>=120,(pile_box['height'],old_size[1])
                table=page.locator('#cgCenter .catTable').bounding_box();assert table['y']<=pile_box['y'] and pile_box['y']+pile_box['height']<=table['y']+table['height']+1
                print('desktop artwork height before/after, pile before/after',old_size[0],img_box['height'],old_size[1],pile_box['height'],flush=True)
            # Single selection does not submit; double click/tap must submit only once.
            first.click()
            assert len(G['hands'][me])==6
            page.wait_for_timeout(600)
            if mobile:
                first.tap();first.tap()
            else:first.dblclick(delay=80)
            wait_pred(page,lambda:len(G['hands'][me])==5)
            assert G['discard'].count('shuffle')==1 and G['turn']==me
            # Ensure card with restricted use cannot be double-clicked out.
            expect(page.locator('#cgCenter button[data-cat-index="0"] strong')).to_have_text('拆除')
            page.wait_for_timeout(600)
            page.locator('#cgCenter button[data-cat-index="0"]').dblclick(delay=80)
            page.wait_for_timeout(400)
            assert G['hands'][me][0]=='defuse'
            # Targeted card cannot be played without an explicit target.
            page.locator('#cgCenter button[data-cat-index="1"]').dblclick(delay=80)
            page.wait_for_timeout(400)
            assert G['hands'][me][1]=='favor' and G['pending'] is None
            # Force a deterministic draw through the real UI/API path.
            G['deck']=['attack','cat','skip','peek','cat','bomb']
            # State must be synced before the next action.
            expect(page.locator('#cgCenter .catTable').get_by_text('抽牌堆 · 6 張')).to_be_visible()
            page.locator('#cgCenter .catBack').click()
            if mobile:page.locator('#card132Yes').click()
            expect(page.locator('#catInsertDialog')).to_be_visible()
            assert G['pending']=={'type':'insert','id':me}
            assert 'defuse' not in G['hands'][me]
            expect(page.locator('#catInsertConfirm')).to_be_disabled()
            expect(page.locator('#catInsertDialog')).to_contain_text('牌頂')
            expect(page.locator('#catInsertDialog')).to_contain_text('牌底')
            expect(page.locator('#catInsertDialog')).to_contain_text('牌堆中間')
            # A second player must not see this choice.
            if not mobile:
                peer,pnative,perrors=open_page(browser,b,w,h,mobile)
                expect(peer.locator('#catInsertDialog')).not_to_be_visible()
                assert 'hand' in post('state',code=b['code'],token=b['token']) and not pnative
                peer.close()
            # Cancel/reopen; no action on cancel.
            page.locator('#catInsertCancel').click()
            expect(page.locator('#catInsertDialog')).not_to_be_visible()
            assert G['pending'] is not None
            page.get_by_role('button',name='放回炸彈',exact=True).click()
            expect(page.locator('#catInsertDialog')).to_be_visible()
            count=len(G['deck'])
            desired='牌頂' if not mobile else '牌底' if w==390 else '牌堆中間'
            page.locator('#catInsertChoices button').filter(has=page.get_by_text(desired,exact=True)).click()
            target=int(page.locator('#catInsertChoices button.chosen').get_attribute('data-position'))
            assert target==(count if desired=='牌頂' else 0 if desired=='牌底' else (count+1)//2)
            expect(page.locator('#catInsertConfirm')).to_be_enabled()
            bounds=page.locator('#catInsertDialog').bounding_box()
            assert bounds and bounds['x']>=-1 and bounds['x']+bounds['width']<=w+1 and bounds['y']>=-1 and bounds['y']+bounds['height']<=h+1,bounds
            page.locator('#catInsertConfirm').click()
            wait_pred(page,lambda:G['pending'] is None)
            assert G['deck'][target]=='bomb' and len(G['deck'])==count+1 and G['turn']==other
            if not mobile:
                G.update(turn=me,pending=None,hands={me:['cat','cat','defuse'],other:['skip','defuse']},log=['QA target case'],extra=1)
                expect(page.locator('#cgCenter button[data-cat-index="0"] strong')).to_have_text('普通貓咪')
                page.locator('#cgCenter button[data-cat-index="0"]').click()
                target_choice=page.locator('#cgCenter .catSeats .catTargetable').filter(has_text='Local B')
                target_choice.click()
                page.locator('#cgCenter button[data-cat-index="0"]').dblclick(delay=80)
                wait_pred(page,lambda:len(G['hands'][me])==2)
                assert G['discard'].count('cat')>=3
                G.update(turn=me,pending={'type':'insert','id':me},log=['QA stale placement'],extra=1)
                expect(page.locator('#catInsertDialog')).to_be_visible()
                page.locator('#catInsertChoices button').first.click()
                G.update(turn=other,pending=None,log=['QA stale pending cleared'])
                expect(page.locator('#catInsertDialog')).not_to_be_visible()
            assert not native,native
            assert not errors,errors
            print('PASS layout, double-click, restrictions, automatic custom placement, cancel/reopen, selected position and one submission',w,h,flush=True)
            page.close();server.rooms.pop(a['code'],None)
        browser.close()
finally:http.shutdown()
