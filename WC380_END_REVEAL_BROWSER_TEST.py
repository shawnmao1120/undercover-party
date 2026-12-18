"""Local integrated result UI checks, including reload and mobile layout."""
import json, threading, uuid, urllib.request, re, os
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
import server, whitechapel as wc

http=ThreadingHTTPServer(('127.0.0.1',0),server.H)
threading.Thread(target=http.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(http.server_port)
def post(action,**data):
    req=urllib.request.Request(url+'/api',data=json.dumps(dict(action=action,**data)).encode(),headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=5) as resp:return json.load(resp)
a=post('create',game='whitechapel',name='Host',capacity=4,visitor=str(uuid.uuid4()),roomName='Local QA',gameMode='four',assignment='random')
code=a['code']; tokens=[a['token']]
for i in range(3):
    tokens.append(post('join',game='whitechapel',code=code,name='Guest '+str(i),visitor=str(uuid.uuid4()))['token'])
for t in tokens[1:]:post('ready',code=code,token=t,ready=True)
key=post('start',code=code,token=tokens[0])['wcCode']
r=wc.R[key]
# Select non-specific game cell IDs for synthetic UI fixtures; no real-world data is exposed or logged.
cells=[n['id'] for n in wc.N if str(n['id']).isdigit()]
hide,position=cells[0],cells[len(cells)//2]
def game_state(phase,match_position):
    r['g'].update(phase=phase,night=1,turn=1,hide=hide,jack=match_position,trail=[match_position],result='警方勝利：測試結算' if phase=='end' else '傑克勝利' if phase=='nightEnd' else '')
def view(t):return post('wc_state',code=key,token=t,i=0,mode='walk')['g']
try:
    game_state('nightEnd',position)
    other=next(t for t in tokens if t!=r['order'][0])
    assert all('resultReveal' not in view(t) for t in tokens)
    with sync_playwright() as pp:
        browser=pp.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
        def open_page(t,w,h,mobile):
            page=browser.new_page(viewport=dict(width=w,height=h),is_mobile=mobile,has_touch=mobile)
            page.set_default_timeout(18000)
            page.add_init_script("localStorage.setItem('partyV2',"+json.dumps(json.dumps(dict(code=code,token=t)))+");")
            page.goto(url+'/',wait_until='domcontentloaded')
            frame=page.frame_locator('#pwWcFrame')
            summary=frame.locator('#wc134Summary' if mobile else '#wc134Guide')
            expect(summary).to_be_visible()
            return page,frame,summary
        for w,h,mobile,t in [(1440,900,False,other),(390,844,True,r['order'][0]),(320,568,True,other)]:
            game_state('nightEnd',position)
            # Parent phase is server-generated; reset via isolated fixture for each viewport.
            for t0 in tokens:assert 'resultReveal' not in view(t0)
            page,frame,summary=open_page(t,w,h,mobile)
            expect(summary).to_contain_text('本夜' if mobile else '夜完成')
            expect(frame.locator('#wcFinalRevealMarker [data-final-node]')).to_have_count(0)
            expect(summary.locator('.wcFinalLocations')).to_have_count(0)
            game_state('end',position)
            for t0 in tokens:assert view(t0)['resultReveal']=={'hide':hide,'position':position}
            expect(summary.locator('.wcFinalLocations')).to_be_visible()
            expect(summary.locator('[data-kind=position] strong')).to_have_text('第 '+position+' 格')
            expect(summary.locator('[data-kind=hide] strong')).to_have_text('第 '+hide+' 格')
            expect(page.locator('#pw111Result')).to_be_visible(timeout=18000)
            expect(page.locator('#pw111Detail')).to_contain_text('最終位置：'+position)
            expect(page.locator('#pw111Detail')).to_contain_text('藏身處：'+hide)
            page.locator('#pw111View').click()
            expect(frame.locator('#wcFinalRevealMarker [data-final-node]')).to_have_count(2)
            for loc in frame.locator('#wcFinalRevealMarker [data-final-node]').all():
                expect(loc).to_be_visible()
                assert loc.evaluate("x=>getComputedStyle(x).display!=='none'")
            mapbox=frame.locator('#view').bounding_box()
            assert mapbox and mapbox['height']>80, (w,mapbox)
            # Same cell must render one combined marker while both result fields stay visible.
            game_state('end',hide)
            expect(summary.locator('[data-kind=position] strong')).to_have_text('第 '+hide+' 格')
            expect(frame.locator('#wcFinalRevealMarker [data-final-node]')).to_have_count(1)
            # Refresh the result page and verify restored data via a full real shell reload.
            page.reload(wait_until='domcontentloaded')
            expect(summary.locator('[data-kind=position] strong')).to_have_text('第 '+hide+' 格')
            expect(page.locator('#pw111Result')).to_be_visible(timeout=18000)
            expect(page.locator('#pw111Detail')).to_contain_text('最終位置：'+hide)
            page.close()
            # Parent may have persisted end phase; restore parent matchmaking phase for the next fixture.
            if hasattr(server,'rooms') and code in server.rooms:server.rooms[code]['phase']='playing'
            print('PASS result dialog, both public cards, complete board, combined marker and refresh',w,h,flush=True)
        browser.close()
finally:
    http.shutdown();wc.R.pop(key,None)
