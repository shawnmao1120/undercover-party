"""Run from project root after applying the two-file patch."""
import json, re, threading, urllib.request, urllib.error, uuid
from http.server import ThreadingHTTPServer
from pathlib import Path
import server

http=ThreadingHTTPServer(('127.0.0.1',0),server.H)
threading.Thread(target=http.serve_forever,daemon=True).start()
base='http://127.0.0.1:'+str(http.server_address[1])
def get(route):
    with urllib.request.urlopen(base+route,timeout=5) as response:
        return response.read().decode()
def post(route,action,**data):
    req=urllib.request.Request(base+route,data=json.dumps(dict(action=action,**data)).encode(),headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=5) as response:
        return json.load(response)
def rejects(route,action,**data):
    try: post(route,action,**data)
    except urllib.error.HTTPError as e:
        assert e.code==400
        return
    raise AssertionError('Unexpected success')

try:
    html=get('/whitechapel.html')
    script=re.search(r'src="(/whitechapel\.js\?v=[^"]+)"',html).group(1)
    assert 'wc-api1' in script
    js=get(script)
    route=re.search(r"PW112\.post\('([^']+)',\{action:'wc_'\+a",js).group(1)
    assert route=='/api',route
    assert '正在同步遊戲身分' in js and '你的身分：' in js
    mobile=get(re.search(r'src="(/wc134\.js\?v=[^"]+)"',html).group(1))
    assert '正在同步遊戲身分' in mobile and '身分：' in mobile
    for n in (2,3,6):
        a=post('/api','create',game='whitechapel',name='Host',capacity=6,visitor=str(uuid.uuid4()),roomName='Local test',gameMode='one',assignment='random')
        code=a['code'];tokens=[a['token']]
        rejects('/api','start',code=code,token=tokens[0])
        for i in range(n-1):
            t=post('/api','join',game='whitechapel',code=code,name='Guest '+str(i),visitor=str(uuid.uuid4()))['token']
            tokens.append(t)
        rejects('/api','start',code=code,token=tokens[0])
        for t in tokens[1:]:post('/api','ready',code=code,token=t,ready=True)
        result=post('/api','start',code=code,token=tokens[0])
        assert result['phase']=='playing' and result['wcCode']
        key=result['wcCode']
        views=[post(route,'wc_state',code=key,token=t,i=0,mode='walk') for t in tokens]
        assert all(v['g']['phase']=='setup' for v in views)
        assert sorted(v['role'] for v in views)==list(range(n))
        assert sum(v['role']==0 for v in views)==1
        assert all(sum(x['role']=='傑克' for x in v['roster'])==1 for v in views)
        secret_idx=next(i for i,v in enumerate(views) if v['role']==0)
        assert len(views[secret_idx]['legal'])>0
        assert all('hide' not in v['g'] for i,v in enumerate(views) if i!=secret_idx)
        # First legal in-game interaction and refreshed peer states.
        action=post(route,'wc_click',code=key,token=tokens[secret_idx],id=views[secret_idx]['legal'][0],i=0,mode='walk')
        assert action['g']['hide'] is not None
        for t in tokens:
            parent=post('/api','state',code=code,token=t)
            assert parent['wcCode']==key and parent['phase']=='playing'
            frame=post(route,'wc_state',code=key,token=t,i=0,mode='walk')
            assert frame['g']['phase']=='setup'
        post('/api','restart_game',code=code,token=tokens[0])
        state=post('/api','state',code=code,token=tokens[0])
        assert state['phase']=='lobby' and not state['wcCode']
        for t in tokens[1:]:post('/api','ready',code=code,token=t,ready=True)
        result=post('/api','start',code=code,token=tokens[0])
        assert result['phase']=='playing'
        assert post(route,'wc_state',code=result['wcCode'],token=tokens[0],i=0,mode='walk')['g']['phase']=='setup'
        post('/api','close_room',code=code,token=tokens[0])
        print('PASS integrated room start, frame API, first operation, peer state and restart:',n,'players')
    # Legacy standalone uses identical frontend API route.
    room=post(route,'wc_create',name='Host',capacity=2)
    guest=post(route,'wc_join',code=room['code'],name='Guest')
    post(route,'wc_ready',code=room['code'],token=guest['token'],ready=True)
    state=post(route,'wc_start',code=room['code'],token=room['token'])
    assert state['g']['phase']=='setup'
    print('PASS standalone create, join, ready and start')
finally:
    http.shutdown()
