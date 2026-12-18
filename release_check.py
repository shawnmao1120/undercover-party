"""V3.7.7a local pre-deployment check. No publication or production database writes."""
from pathlib import Path
import argparse
import gzip
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import threading
import urllib.request
import urllib.error
import uuid
import time
import re
from concurrent.futures import ThreadPoolExecutor

ROOT=Path(__file__).resolve().parent
VERSION='V3.7.7a'
GAMES={'sgs':4,'avalon':5,'whitechapel':2,'undercover':3,'soup':2,'cats':2,'mine':3,'ra':3,'timebomb':4,'gomoku':2,'go':2,'xiangqi':2,'chess':2,'reversi':2}
PYTHON_FILES='server career avatars377a static125 sgs_bridge check_sgs ra_bridge ra_room timebomb_room whitechapel cardgames cardgames_legacy ranked chessnet avalon chat soup bots localbots social notice119 profile120 lifecycle121 storage121 mine_ai'.split()
DATA_FILES='questions.json alleys.json clues.json edges.json nodes.json whitechapel_maps.json announcements122.json'.split()
NODE_FILES='avatar377a_test.js sgs/bridge.js sgs/server.js sgs/core.js sgs/art.js ra_bridge.js ra_server.js ra.js'.split()

def check(require_data=False):
    os.chdir(ROOT)
    if sys.version_info<(3,11):raise RuntimeError('Python 3.11 or later required')
    import static125,check_sgs,career,ranked,storage121
    files=set(static125.PATHS.values())|{name+'.py' for name in PYTHON_FILES}|set(DATA_FILES)|set(NODE_FILES)
    missing=[n for n in sorted(files) if not (ROOT/n).is_file() or (ROOT/n).stat().st_size==0]
    if missing:raise RuntimeError('Missing/empty files: '+', '.join(missing))
    for n in PYTHON_FILES:compile((ROOT/(n+'.py')).read_bytes(),n+'.py','exec')
    for n in DATA_FILES:json.loads((ROOT/n).read_text(encoding='utf-8'))
    port=int(os.environ.get('PORT','8000'))
    if not 1<=port<=65535:raise RuntimeError('Invalid PORT (must be 1-65535)')
    node=check_sgs.check()
    for n in sorted(set(NODE_FILES)|{f for f in files if f.endswith('.js')}):
        subprocess.run([node,'--check',str(ROOT/n)],check=True,timeout=25)
    with tempfile.TemporaryDirectory(prefix='party-js-check-') as td:
        inline=Path(td)/'inline.js'
        for name in sorted(f for f in files if f.endswith('.html')):
            for script in re.findall(r'<script\b[^>]*>(.*?)</script\s*>',(ROOT/name).read_text(encoding='utf-8'),re.S|re.I):
                if not script.strip():continue
                inline.write_text(script,encoding='utf-8')
                subprocess.run([node,'--check',str(inline)],check=True,timeout=25)
    subprocess.run([node,str(ROOT/'avatar377a_test.js')],check=True,stdout=sys.stdout)
    print('PASS static JavaScript and inline scripts',flush=True)
    print(f'PASS Python / Node / PORT / {len(files)} runtime files and JSON',flush=True)
    for label,raw in [('career',career.DB),('ranked',ranked.DB)]:
        path=Path(raw)
        if path.exists():
            storage121.verify(path)
            if not os.access(path,os.W_OK) or not os.access(path.resolve().parent,os.W_OK):
                raise RuntimeError(label+' DB or its directory is not writable by this process')
            print('PASS',label,'database integrity (read-only)',flush=True)
        else:
            if require_data:raise RuntimeError(label+' database not found; check deployment path before replacing service')
            parent=path.resolve().parent
            while not parent.exists() and parent!=parent.parent:parent=parent.parent
            if not parent.is_dir() or not os.access(parent,os.W_OK):raise RuntimeError(label+' database parent is not writable')
            print('WARN',label,'database absent; new installation may initialize it; verify existing server data separately',flush=True)
    if not os.environ.get('PARTY_CAREER_DB') or not os.environ.get('RANK_DB'):
        print('WARN SQLite defaults may be on an ephemeral filesystem. Verify persistent storage/backup on your deployment.',flush=True)

def smoke(stability=False,soak_seconds=0):
    # Both databases are redirected before importing the HTTP server. No real credentials or external network.
    with tempfile.TemporaryDirectory(prefix='party-rc1-') as td:
        import career,ranked
        career.DB=str(Path(td)/'career.sqlite3')
        ranked.DB=str(Path(td)/'ranked.sqlite3')
        import server
        # Test-only fault injection on a loopback listener, never on the deployed handler.
        stalled=threading.Event();release=threading.Event();aborted=threading.Event()
        class StabilityHandler(server.H):
            def end_headers(self):
                fault=self.headers.get('X-RC13-Test-Fault')
                if fault=='stall':
                    stalled.set()
                    if not release.wait(8):raise TimeoutError('test stalled response')
                elif fault=='disconnect':
                    aborted.set()
                    raise BrokenPipeError('test lost response')
                return super().end_headers()
            def log_message(self,*args):
                if not stability:super().log_message(*args)
        httpd=server.ThreadingHTTPServer(('127.0.0.1',0),StabilityHandler if stability else server.H)
        t=threading.Thread(target=httpd.serve_forever,daemon=True);t.start()
        tick_stop=threading.Event()
        ticker=threading.Thread(target=server.tick,args=(tick_stop,),daemon=True);ticker.start()
        base='http://127.0.0.1:'+str(httpd.server_address[1])
        def get(route,method='GET',headers=None):
            return urllib.request.urlopen(urllib.request.Request(base+route,method=method,headers=headers or {}),timeout=25)
        def post(route,**d):
            with urllib.request.urlopen(base+route,json.dumps(d).encode(),timeout=25) as response:out=json.load(response)
            if 'error' in out:raise RuntimeError('HTTP smoke failed: '+str(d.get('game'))+' / '+str(d.get('action')))
            return out
        try:
            with get('/healthz') as r:
                if json.load(r)['version']!=VERSION or r.headers['Cache-Control']!='no-store':raise RuntimeError('Unexpected health version')
            with get('/healthz','HEAD') as r:
                if r.status!=200 or r.read() or int(r.headers['Content-Length'])<=0:raise RuntimeError('HEAD health check failed')
            with get('/',headers={'Accept-Encoding':'gzip'}) as r:
                if r.headers.get('Content-Encoding')!='gzip' or VERSION.encode() not in gzip.decompress(r.read()):raise RuntimeError('Home page version / gzip failed')
                etag=r.headers['ETag']
            try:
                with get('/',headers={'Accept-Encoding':'gzip','If-None-Match':etag}):raise RuntimeError('ETag cache revalidation failed')
            except urllib.error.HTTPError as e:
                if e.code!=304:raise
            # Content-addressed images use original bytes with immutable cache.
            import static125
            media_names=sorted(n for n in static125.PATHS if n.startswith('/pwmedia376/'))
            if len(media_names)!=28:raise RuntimeError('Missing V3.7.6 image assets')
            for name in media_names:
                with get(name) as response:
                    raw=response.read()
                    if hashlib.sha256(raw).hexdigest()!=Path(name).stem or 'immutable' not in response.headers.get('Cache-Control',''):
                        raise RuntimeError('Incorrect hashed asset or cache header: '+name)
            art_digest=hashlib.sha256((ROOT/'sgs/art.js').read_bytes()).hexdigest()
            with get('/sgs/art.js?asset='+art_digest,'HEAD') as response:
                if 'immutable' not in response.headers.get('Cache-Control',''):raise RuntimeError('Art cache header failed')
            with get('/sgs/art.js?asset=incorrect','HEAD') as response:
                if response.headers.get('Cache-Control')!='public, no-cache':raise RuntimeError('Unversioned art must revalidate')
            print('PASS 28 content-addressed images and validated art cache',flush=True)
            # Generate a sufficiently large public roster and check negotiation.
            for i in range(6):post('/api',action='list',visitor=str(uuid.uuid4()),name='Local test visitor '+str(i))
            req=json.dumps({'action':'list'}).encode()
            with urllib.request.urlopen(urllib.request.Request(base+'/api',data=req,headers={'Accept-Encoding':'gzip'}),timeout=25) as response:
                if response.headers.get('Content-Encoding')!='gzip' or response.headers.get('Cache-Control')!='no-store' or response.headers.get('Vary')!='Accept-Encoding':
                    raise RuntimeError('Public list gzip negotiation failed')
                decoded=json.loads(gzip.decompress(response.read()))
            with urllib.request.urlopen(urllib.request.Request(base+'/api',data=req,headers={'Accept-Encoding':'gzip;q=0'}),timeout=25) as response:
                if response.headers.get('Content-Encoding') or json.load(response)!=decoded:raise RuntimeError('Public list identity mismatch')
            print('PASS public list gzip / identity and no-store',flush=True)
            # Validate the exact official-facing assets served through HTTP, not
            # just version text on disk; older beta compatibility keys remain.
            for name in ['/lobby.html','/mobile126.js']:
                with get(name) as response:
                    asset=response.read()
                    if VERSION.encode() not in asset or b'V3.7.0 RC1.4' in asset:raise RuntimeError('Incorrect formal version in '+name)
            with get('/announcements122.json') as response:
                bulletin=json.load(response)
            if bulletin['announcements'][0]['id']!='v377a-release' or bulletin['announcements'][0]['version']!=VERSION or not bulletin['announcements'][0]['pinned'] or bulletin['releases'][0]['version']!=VERSION:raise RuntimeError('Incorrect official bulletin')
            print('PASS official desktop/mobile version and release bulletin',flush=True)
            for name in ['/career.sqlite3','/ranked.sqlite3','/server.py','/sgs/server.js','/release_check.py','/RELEASE_README.txt']:
                try:
                    with get(name):raise RuntimeError('Non-public file served: '+name)
                except urllib.error.HTTPError as e:
                    if e.code!=404:raise
            check_avatars377a(server,post,get)
            for g,n in GAMES.items():
                route='/sgs/api' if g=='sgs' else '/api'
                v=str(uuid.uuid4());rec=post(route,action='create',game=g,name='RC1 local check',visitor=v,roomName='RC1 local check',capacity=n,entryId=uuid.uuid4().hex,avatar='pw59f7')
                key='secret' if g=='sgs' else 'token'
                auth=dict(code=rec['code'],visitor=v,**{key:rec[key]})
                state=post(route,action='state',**auth)
                assert next(q for q in state['players'] if q['id']==state['me'])['avatar']=='pw59f7',g+' avatar mismatch'
                post(route,action='close_room',actionContext123=state['actionContext123'],**auth)
                print('PASS local create/state/close:',g,flush=True)
            out=post('/ra-api',op='list')
            if not isinstance(out,dict):raise RuntimeError('RA Node bridge failed')
            print('PASS both Node bridges, health, gzip, cache revalidation, blocked non-public paths',flush=True)
            if stability:
                # Deliberately block one response after its state is serialized.
                # The other request and the game-state lock must remain available.
                def faulted(data,fault):
                    r=urllib.request.Request(base+'/api',data=json.dumps(data).encode(),headers={'X-RC13-Test-Fault':fault})
                    with urllib.request.urlopen(r,timeout=12) as response:return json.load(response)
                with ThreadPoolExecutor(max_workers=2) as pool:
                    slow=pool.submit(faulted,{'action':'list'},'stall')
                    try:
                        if not stalled.wait(3):raise RuntimeError('Stall injection failed')
                        if not server.lock.acquire(timeout=1):raise RuntimeError('Slow response is still holding room lock')
                        server.lock.release()
                        other=pool.submit(post,'/api',action='list')
                        other.result(timeout=2)
                    finally:release.set()
                    slow.result(timeout=3)
                print('PASS stalled response does not block other rooms or the room lock',flush=True)
                request=dict(action='create',game='soup',name='RC1.4 recovery',visitor=str(uuid.uuid4()),entryId=uuid.uuid4().hex)
                try:faulted(request,'disconnect')
                except (OSError,urllib.error.URLError):pass
                else:raise RuntimeError('Expected connection to close')
                if not aborted.wait(2):raise RuntimeError('Disconnect injection failed')
                restored=post('/api',action='resume_entry',visitor=request['visitor'],entryId=request['entryId'])
                again=post('/api',**request)
                if restored['code']!=again['code'] or restored['token']!=again['token'] or len(again['players'])!=1:raise RuntimeError('Lost response duplicated a seat')
                post('/api',action='close_room',code=restored['code'],token=restored['token'],visitor=request['visitor'],actionContext123=restored['actionContext123'])
                print('PASS lost create response recovers original room and credential without duplicate',flush=True)
                check_private_rooms(post,base)
                check_housekeeping(server)
                check_resource377(server,post,base)
                stability_rooms(post,base,soak_seconds)

        finally:
            release.set();tick_stop.set();ticker.join(timeout=5);httpd.shutdown();httpd.server_close();t.join(timeout=5);server.sgs_bridge.close();server.ra_bridge.close()

def check_avatars377a(server,post,get):
    from contextlib import closing
    import avatars377a,static125,social
    names=[p for p in static125.PATHS if p.startswith('/avatars377a/')]
    assert len(names)==60 and len(avatars377a.VALUES)==480
    for name in names:
        with get(name) as r:
            assert hashlib.sha256(r.read()).hexdigest()==Path(name).stem
            assert 'immutable' in r.headers.get('Cache-Control','') and r.headers.get('Content-Type')=='image/webp'
    print('PASS all 60 new portrait HTTP assets, content hashes and immutable cache',flush=True)
    v1,v2=str(uuid.uuid4()),str(uuid.uuid4())
    def update(v,n,a):
        result=post('/api',action='list',visitor=v,name=n,avatar=a)
        return next(q for q in result['roster'] if q['self'])
    a=update(v1,'Old Player','a119f7');b=update(v2,'Friend Player','pw59f7')
    assert a['avatar']=='pw0f0' and b['avatar']=='pw59f7'
    a_id,b_id=a['id'],b['id']
    post('/api',action='social_request',visitor=v1,target=b_id)
    post('/api',action='social_accept',visitor=v2,target=a_id)
    changed=update(v1,'Old Player','pw14f3')
    assert changed['id']==a_id and changed['name']==a['name'] and changed['avatar']=='pw14f3'
    friends=post('/api',action='social_list',visitor=v2)['friends']
    assert any(q['id']==a_id and q['avatar']=='pw14f3' for q in friends)
    card=post('/api',action='profile_card',visitor=v2,target=a_id)
    assert card['avatar']=='pw14f3' and card['friend']
    # A dormant profile may still contain a retired ID; normalize at read without deleting rows.
    with server.lock:
        with closing(social.connect()) as conn,conn:
            conn.execute('UPDATE social_profiles SET avatar=? WHERE id=?',('a119f7',a_id))
        server.visitors.pop(v1,None)
    assert post('/api',action='profile_card',visitor=v2,target=a_id)['avatar']=='pw0f0'
    assert any(q['id']==a_id and q['avatar']=='pw0f0' for q in post('/api',action='social_list',visitor=v2)['friends'])
    again=update(v1,'Old Player','pw14f3')
    assert again['id']==a_id and post('/api',action='profile_card',visitor=v2,target=a_id)['avatar']=='pw14f3'
    print('PASS legacy profile migration, new selection, preserved player ID/name/friends and offline fallback',flush=True)
    # Validate old IDs and arbitrary values sent by an outdated direct client.
    for g,route,n in [('sgs','/sgs/api',4),('avalon','/api',5)]:
        visitor=str(uuid.uuid4());rec=post(route,action='create',game=g,capacity=n,name='Legacy avatar',visitor=visitor,avatar='a119f7',entryId=uuid.uuid4().hex)
        key='secret' if g=='sgs' else 'token'
        auth=dict(code=rec['code'],visitor=visitor,**{key:rec[key]})
        state=post(route,action='state',**auth)
        assert next(q for q in state['players'] if q['id']==state['me'])['avatar']=='pw0f0'
        post(route,action='close_room',actionContext123=state['actionContext123'],**auth)
    print('PASS legacy room avatar fallback in both Python and SGS Node engines',flush=True)

def check_private_rooms(post,base):
    def rejected(route,**data):
        try:post(route,**data)
        except urllib.error.HTTPError as e:
            out=json.load(e)
            if e.code!=400 or not out.get('error'):raise
            return out
        raise RuntimeError('Invalid action unexpectedly accepted: '+data['action'])
    for g,n in GAMES.items():
        route='/sgs/api' if g=='sgs' else '/api'
        key='secret' if g=='sgs' else 'token'
        owner=str(uuid.uuid4());guest=str(uuid.uuid4())
        create=dict(action='create',game=g,name='RC14 host',visitor=owner,entryId=uuid.uuid4().hex,roomName='RC14 private',capacity=n,private=True,password='local-check-only')
        first=post(route,**create)
        auth=dict(code=first['code'],visitor=owner,**{key:first[key]})
        again=post(route,**create)
        if again['code']!=first['code'] or again[key]!=first[key]:raise RuntimeError(g+' duplicate create')
        j=dict(action='join',game=g,code=first['code'],name='RC14 guest',visitor=guest,entryId=uuid.uuid4().hex)
        rejected(route,**j,password='wrong')
        q=post(route,**j,password=create['password'])
        ga=dict(code=first['code'],visitor=guest,**{key:q[key]})
        rejected(route,**dict(j,entryId=uuid.uuid4().hex),password=create['password'])
        rejected(route,action='state',**(ga|{key:'invalid'}))
        state=post(route,action='state',**auth)
        if len(state['players'])!=2:raise RuntimeError(g+' duplicate entry seat')
        rejected(route,action='close_room',**auth,actionContext123=first['actionContext123'])
        rejected(route,action='close_room',**ga,actionContext123=state['actionContext123'])
        post(route,action='close_room',**auth,actionContext123=state['actionContext123'])
        gone=rejected(route,action='state',**ga)
        if gone.get('roomStatus121')!='room_dissolved':raise RuntimeError(g+' wrong lost-room reason')
        print('PASS private room, valid entry, duplicate/invalid/stale action protection:',g,flush=True)

def check_housekeeping(server):
    # Explicitly aged test-only cache entries, no real user records.
    now=time.time()
    with server.lock:
        old=('rc14-old','old');fresh=('rc14-fresh','fresh')
        server.entry_receipts112[old]=('old-room','old-token',now-601)
        server.entry_receipts112[fresh]=('fresh-room','fresh-token',now-599)
        gone=('rc14-gone','hash');kept=('rc14-kept','hash')
        # Insert the older fixture at the chronological beginning of the ordered cache.
        retired=server.lifecycle121.REMOVED
        retired[gone]=('waiting_expired',now-901);retired.move_to_end(gone,last=False)
        retired[kept]=('waiting_expired',now)
        server.visitors['rc14-old-visitor']=dict(name='Expired',avatar='😀',seen=now-31,public_id='rc14-old-id')
        server.recent_offline115['rc14-stale-visitor']=dict(name='Expired',avatar='😀',seen=now-151,public_id='rc14-stale-id')
        server.housekeep_rc14(now)
        if old in server.entry_receipts112 or fresh not in server.entry_receipts112 or gone in retired or kept not in retired:raise RuntimeError('Incorrect receipt expiry')
        if 'rc14-old-visitor' in server.visitors or 'rc14-old-visitor' not in server.recent_offline115 or 'rc14-stale-visitor' in server.recent_offline115:raise RuntimeError('Incorrect presence expiry')
        server.entry_receipts112.pop(fresh,None);retired.pop(kept,None);server.recent_offline115.pop('rc14-old-visitor',None)
    print('PASS expired transient receipts/presence cleaned; valid recovery receipts kept',flush=True)

def check_resource377(server,post,base):
    # All fixtures are test-only, independent of real users and databases.
    import chat, whitechapel, ra_bridge, sgs_bridge
    now=time.time()
    with server.lock:
        chat.rates.update({'old377':now-61,'fresh377':now-0.5})
        chat.muted.update({'old377':now-1,'fresh377':now+20})
        chat.blocks.update({'empty377':set(),'keep377':{'blocked377'}})
        chat.invites.update({'expire377':dict(status='pending',expires=now-1,updated=now-120),
                             'live377':dict(status='pending',expires=now+60,updated=now),
                             'history377':dict(status='declined',updated=now-601)})
        whitechapel.R.update({'OLD377':dict(last=now-7201),'FRESH377':dict(last=now-7199),
                              'PW999377':dict(last=now)})
        before=len(chat.messages)
        server.housekeep377(now)
        assert 'old377' not in chat.rates and 'fresh377' in chat.rates
        assert 'old377' not in chat.muted and 'fresh377' in chat.muted
        assert 'empty377' not in chat.blocks and chat.blocks['keep377']=={'blocked377'}
        assert chat.invites['expire377']['status']=='expired' and chat.invites['live377']['status']=='pending' and 'history377' not in chat.invites
        assert len(chat.messages)==before and 'OLD377' not in whitechapel.R and 'FRESH377' in whitechapel.R and 'PW999377' not in whitechapel.R
        for cache,keys in [(chat.rates,['fresh377']),(chat.muted,['fresh377']),(chat.blocks,['keep377']),
                           (chat.invites,['expire377','live377']),(whitechapel.R,['FRESH377'])]:
            for k in keys:cache.pop(k,None)
    # Create REAL independent active games via HTTP.
    def new_game(g,count):
        auth=[]
        for i in range(count):
            v=str(uuid.uuid4());route='/sgs/api' if g=='sgs' else '/api'
            args=dict(action='create' if i==0 else 'join',game=g,name='Resource check '+str(i),visitor=v,
                      entryId=uuid.uuid4().hex,capacity=4 if g=='sgs' else count,roomName='Resource check '+g)
            if auth:args['code']=auth[0]['code']
            out=post(route,**args)
            auth.append(dict(code=out['code'],visitor=v,**{('secret' if g=='sgs' else 'token'):out['secret' if g=='sgs' else 'token']}))
        return auth
    def core(a,action,**more):return post('/api',action=action,**a,**more)
    wc=new_game('whitechapel',2)
    core(wc[0],'room_settings',capacity=2,gameMode='one',assignment='host',roomName='Resource check whitechapel',privacy='public')
    core(wc[0],'choose',target=core(wc[0],'state')['me'],choice=True)
    core(wc[1],'ready',ready=True);core(wc[0],'start')
    with server.lock:
        key='PW'+wc[0]['code']
        assert key in whitechapel.R
        whitechapel.R[key]['last']=now-7201
        server.housekeep377(now)
        assert key in whitechapel.R
        # Invalid standalone room token cannot extend retained lifetime.
        old_stamp=whitechapel.R[key]['last']
        try:whitechapel.act({'action':'wc_state','code':key,'token':'bad-resource-test'})
        except ValueError:pass
        else:raise AssertionError('invalid WC token accepted')
        assert whitechapel.R[key]['last']==old_stamp
    assert core(wc[0],'state')['phase']=='playing'
    core(wc[0],'close_room')
    assert key not in whitechapel.R
    print('PASS expired chat caches / invitations, no history or block loss, standalone WC cleanup and integrated active-room protection',flush=True)
    ra1=new_game('ra',2);ra2=new_game('ra',2)
    for auth in [ra1,ra2]:
        core(auth[1],'ra_ready');core(auth[0],'start')
    with server.lock:
        inner1=server.rooms[ra1[0]['code']]['ra_sessions'].copy()
        inner2=server.rooms[ra2[0]['code']]['ra_sessions'].copy()
    cred1=next(iter(inner1.values()));cred2=next(iter(inner2.values()))
    # Even knowing a test credential, public port cannot send private retirement.
    assert 'error' in ra_bridge.act({'retire':[cred2]})
    state2=core(ra2[0],'ra_state')
    assert not state2.get('error')
    assert cred1['code'] in {r['code'] for r in ra_bridge.act({'op':'list'})['rooms']}
    core(ra1[0],'restart_game');ra_bridge.maintenance377()
    assert cred1['code'] not in {r['code'] for r in ra_bridge.act({'op':'list'})['rooms']}
    assert cred2['code'] in {r['code'] for r in ra_bridge.act({'op':'list'})['rooms']}
    state2after=core(ra2[0],'ra_state')
    assert state2after['rev']==state2['rev'] and state2after['me']==state2['me'] and state2after['state']==state2['state']
    # Repeat 8 actual reset/start cycles to verify no accumulation.
    for i in range(8):
        core(ra1[1],'ra_ready');core(ra1[0],'start')
        with server.lock:creds=next(iter(server.rooms[ra1[0]['code']]['ra_sessions'].values())).copy()
        core(ra1[0],'restart_game');ra_bridge.maintenance377()
        ids={r['code'] for r in ra_bridge.act({'op':'list'})['rooms']}
        assert creds['code'] not in ids and cred2['code'] in ids
    core(ra1[0],'close_room');core(ra2[0],'close_room');ra_bridge.maintenance377()
    assert cred2['code'] not in {r['code'] for r in ra_bridge.act({'op':'list'})['rooms']}
    print('PASS RA private retirement inaccessible from public API; 10 abandoned engine rooms reclaimed; parallel active game identical',flush=True)
    # Test simulated monotonic time, not real elapsed minutes.
    if sgs_bridge.proc is not None:
        assert not sgs_bridge.presence and not sgs_bridge.pending377
        sgs_bridge.idle_since377=time.monotonic()-sgs_bridge.IDLE_ENGINE377-1
        sgs_bridge.maintenance377()
    assert sgs_bridge.proc is None
    for _ in range(30):assert post('/sgs/api',action='list')=={'rooms':[]}
    assert sgs_bridge.proc is None
    sgs=new_game('sgs',1)
    # A live waiting room is protected even with a forged aged idle clock.
    child=sgs_bridge.proc;assert child is not None and child.poll() is None
    sgs_bridge.idle_since377=time.monotonic()-sgs_bridge.IDLE_ENGINE377-1
    sgs_bridge.maintenance377();assert sgs_bridge.proc is child
    view=post('/sgs/api',action='state',**sgs[0])
    post('/sgs/api',action='close_room',**sgs[0],actionContext123=view['actionContext123'])
    assert not sgs_bridge.presence
    # Force pending-settlement guard, then restore real observed state.
    sgs_bridge.pending377=1;sgs_bridge.idle_since377=time.monotonic()-sgs_bridge.IDLE_ENGINE377-1
    sgs_bridge.maintenance377();assert sgs_bridge.proc is child
    sgs_bridge.pending377=0;sgs_bridge.idle_since377=time.monotonic()-sgs_bridge.IDLE_ENGINE377-1
    sgs_bridge.maintenance377();assert sgs_bridge.proc is None
    assert post('/sgs/api',action='list')=={'rooms':[]}
    new=new_game('sgs',1);assert sgs_bridge.proc is not None and sgs_bridge.proc is not child
    v=post('/sgs/api',action='state',**new[0])
    post('/sgs/api',action='close_room',**new[0],actionContext123=v['actionContext123'])
    print('PASS 30 cold empty SGS lists, lazy start, live-room and unsettled-result guards, idle shutdown and restart',flush=True)

def stability_rooms(post,base,soak_seconds=0):
    # Independent guest credentials for each seat. All active game transitions
    # use the HTTP API, not fabricated server room state.
    chess={'gomoku','go','xiangqi','chess','reversi'}
    active=[]
    for g,n in GAMES.items():
        route='/sgs/api' if g=='sgs' else '/api'
        key='secret' if g=='sgs' else 'token'
        seats=[]
        def call(auth,action,**kw):return post(route,action=action,**auth,**kw)
        for i in range(n):
            visitor=str(uuid.uuid4());entry=uuid.uuid4().hex
            data=dict(action='create' if i==0 else 'join',game=g,name=f'RC13 {g} {i+1}',visitor=visitor,entryId=entry,roomName='RC13 check',capacity=n,**({'code':seats[0][0]['code']} if i else {}))
            v=post(route,**data)
            auth=dict(code=v['code'],visitor=visitor,**{key:v[key]})
            recovered=post(route,action='resume_entry',visitor=visitor,entryId=entry)
            if recovered[key]!=auth[key] or recovered['me']!=v['me']:raise RuntimeError(g+' entry recovery failed')
            seats.append((auth,v['me']))
        host,host_id=seats[0]
        if g=='sgs':
            for auth,_ in seats:call(auth,'ready')
            call(host,'start')
            lord=next(auth for auth,_ in seats if call(auth,'state')['role']=='主公')
            for auth in [lord]+[a for a,_ in seats if a!=lord]:
                v=call(auth,'state');call(auth,'select',hero=v['offers'][0]['name'])
        else:
            if g=='whitechapel':
                call(host,'room_settings',capacity=2,gameMode='one',assignment='host',roomName='RC13 check',privacy='public')
                call(host,'choose',target=host_id,choice=True)
            if g=='mine':call(host,'settings',turn_seconds=0)
            if g not in {'undercover','avalon','soup'}:
                for auth,uid in seats if g in chess else seats[1:]:
                    v=call(auth,'state')
                    if not next(x for x in v['players'] if x['id']==uid)['ready']:
                        call(auth,{'timebomb':'tb_ready','ra':'ra_ready',**{k:'ch_ready' for k in chess}}.get(g,'ready'),**({'ready':True} if g in {'whitechapel','cats','mine'} else {}))
            opts={'undercover':dict(undercover=1,white=False,seconds=120,matches=1,mode='fixed',vote_seconds=90),'soup':dict(mode='pick',master=host_id,question='測試題目',answer='測試答案',seconds=600),'avalon':dict(lancelot=False,lake=False,basic=True),**{k:dict(size={'go':19,'gomoku':15,'xiangqi':9}.get(k,8),minutes=10) for k in chess}}
            call(host,'start',**opts.get(g,{}))
        for auth,uid in seats:
            v=call(auth,'state')
            if v.get('me')!=uid or v.get('phase')=='lobby' or len(v['players'])!=n:raise RuntimeError(g+' active session recovery failed')
            active.append((g,route,auth,uid,n))
        print('PASS active round and independent-seat recovery:',g,flush=True)
    def poll(item):
        g,route,auth,uid,n=item
        state=post(route,action='state',**auth)
        if state['me']!=uid or len(state['players'])!=n:raise RuntimeError(g+' concurrent poll changed seat')
    with ThreadPoolExecutor(max_workers=8) as pool:
        for _ in range(6):list(pool.map(poll,active))
    print('PASS',len(active)*6,'concurrent authenticated state reads across all 14 active games',flush=True)
    if soak_seconds:
        begin=time.monotonic();rounds=0
        deadline=begin+soak_seconds
        with ThreadPoolExecutor(max_workers=8) as pool:
            while time.monotonic()<deadline:
                list(pool.map(poll,active));rounds+=1
                if rounds%10==0:print('SOAK',round(time.monotonic()-begin,1),'seconds;',rounds*len(active),'successful reads',flush=True)
                time.sleep(min(1.5,max(0,deadline-time.monotonic())))
        print('PASS',round(time.monotonic()-begin,1),'second active-room soak;',rounds*len(active),'state reads; all seats unchanged',flush=True)

    # Validate HTTP failure classes and response length.
    for route in ['/api','/sgs/api','/ra-api']:
        try:
            req=urllib.request.Request(base+route,data=b'{invalid')
            with urllib.request.urlopen(req,timeout=5):raise RuntimeError('Malformed request accepted')
        except urllib.error.HTTPError as error:
            body=error.read()
            if error.code!=400 or int(error.headers['Content-Length'])!=len(body) or not json.loads(body).get('error'):raise
    print('PASS malformed requests produce a single complete JSON response',flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--require-existing-db',action='store_true',help='Fail if either configured database is missing (use for established service with both DBs)')
    parser.add_argument('--smoke',action='store_true',help='Start a loopback test server using two temporary databases')
    parser.add_argument('--stability',action='store_true',help='Extended isolated HTTP test: stalled response, lost response, active games and concurrent session recovery')
    parser.add_argument('--soak-seconds',type=int,default=0,help='With --stability, run real timed background polling for 10–600 seconds')

    args=parser.parse_args()
    if args.soak_seconds and (not args.stability or not 10<=args.soak_seconds<=600):parser.error('--soak-seconds needs --stability and 10–600 seconds')
    try:
        check(args.require_existing_db)
        if args.smoke or args.stability:smoke(args.stability,args.soak_seconds)
    except Exception as e:
        import traceback;traceback.print_exc();print('FAIL',str(e),file=sys.stderr);sys.exit(1)
    print('V3.7.7a local pre-deployment check passed; live Render and physical devices still require verification.',flush=True)
