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
    assert 'wc-api7' in script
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
        # Advance through the existing fictional game setup, without logging private or board locations.
        def advance_public_phase(state,token,phase,limit):
            for _ in range(limit):
                if state['g']['phase']!=phase:break
                assert state['legal']
                state=post(route,'wc_click',code=key,token=token,id=state['legal'][0],i=0,mode='walk')
            assert state['g']['phase']!=phase
            return state
        jack_token=tokens[secret_idx]
        police_token=next(t for i,t in enumerate(tokens) if i!=secret_idx)
        state=post(route,'wc_state',code=key,token=jack_token,i=0,mode='walk')
        assert not state['g']['crime']
        state=advance_public_phase(state,jack_token,'setup',3)
        for t in tokens:
            assert not post(route,'wc_state',code=key,token=t,i=0,mode='walk')['g']['crime']
        def ordered_views(i,phase,mode='walk'):
            vv=[post(route,'wc_state',code=key,token=t,i=4,mode=mode) for t in tokens]
            assert all(v['g']['phase']==phase and v['turnInfo']['currentDetective']==i for v in vv)
            indexes=[j for j,v in enumerate(vv) if v['turnInfo']['active']]
            assert len(indexes)==1
            owner=indexes[0]
            assert vv[owner]['role']==1+i%(n-1)
            assert all(sum(q['active'] for q in v['roster'])==1 for v in vv)
            assert all(not v['legal'] for j,v in enumerate(vv) if j!=owner)
            assert all(v['turnInfo']['detectives'][i]['active'] for v in vv)
            return tokens[owner],vv[owner]
        for i in range(5):
            owner,v=ordered_views(i,'deploy')
            assert v['legal']
            rejects(route,'wc_click',code=key,token=owner,i=(i+1)%5,mode='walk',id=v['legal'][0])
            rejects(route,'wc_click',code=key,token=jack_token,i=i,mode='walk',id=v['legal'][0])
            post(route,'wc_click',code=key,token=owner,i=i,mode='walk',id=v['legal'][0],policeTurn=v['turnInfo']['policeTurn'])
        print('PASS ordered deployment and wrong-seat rejection',n)

        state=post(route,'wc_state',code=key,token=jack_token,i=0,mode='walk')
        state=advance_public_phase(state,jack_token,'crime',1)
        assert state['g']['crime'] is not None
        for i,t in enumerate(tokens):
            view=post(route,'wc_state',code=key,token=t,i=0,mode='walk')
            assert view['g']['crime']==state['g']['crime']
            if i!=secret_idx:assert 'jack' not in view['g'] and 'hide' not in view['g']
        print('PASS public marker state synchronized for every role; private state remains hidden:',n,'players')
        options=[x for x in state['legal'] if x!=state['g']['hide']]
        assert options
        old_position=state['g']['jack']
        state=post(route,'wc_click',code=key,token=jack_token,id=options[0],i=0,mode='walk')
        assert state['g']['phase']=='move' and state['g']['jack']!=old_position
        for i,t in enumerate(tokens):
            view=post(route,'wc_state',code=key,token=t,i=0,mode='walk')
            assert view['g']['phase']=='move'
            if i==secret_idx:assert view['role']==0 and view['g']['jack']==state['g']['jack']
            else:assert view['role']!=0 and 'jack' not in view['g'] and 'trail' not in view['g']
        print('PASS own location remains available to the authorized role during the other side’s turn only:',n,'players')
        last_key=None
        for phase in ('move','action'):
            for i in range(5):
                owner,v=ordered_views(i,phase)
                key_now=v['turnInfo']['policeTurn']
                if last_key:rejects(route,'wc_pass',code=key,token=owner,i=i,mode='walk',policeTurn=last_key)
                rejects(route,'wc_pass',code=key,token=owner,i=(i+1)%5,mode='walk')
                rejects(route,'wc_pass',code=key,token=jack_token,i=i,mode='walk')
                if phase=='move' and i==0 and v['legal']:
                    post(route,'wc_click',code=key,token=owner,i=i,mode='walk',id=v['legal'][0],policeTurn=key_now)
                else:post(route,'wc_pass',code=key,token=owner,i=i,mode='walk',policeTurn=key_now)
                last_key=key_now
        assert post(route,'wc_state',code=key,token=jack_token,i=0,mode='walk')['g']['phase']=='jack'
        print('PASS ordered movement and investigation, rejected stale/out-of-order operations',n)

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
