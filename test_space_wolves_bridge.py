import base64,concurrent.futures,http.client,json,os,socket,tempfile,threading,time,unittest,uuid
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from unittest.mock import patch
from pathlib import Path
import space_wolves_bridge as sw

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def end_headers(self):
        self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');super().end_headers()
    def handle_route(self):
        path=self.path.split('?')[0]
        if sw.proxy(self,path):return
        self.send_response(200);self.send_header('Content-Length','4');self.end_headers()
        if self.command!='HEAD':self.wfile.write(b'core')
    do_GET=do_HEAD=do_POST=handle_route

class Integration(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.secret='local-test-only-not-production-password'
        self.auth='Basic '+base64.b64encode(('tester:'+self.secret).encode()).decode()
        self.patcher=patch.dict(os.environ,{'SPACE_WOLVES_ENABLED':'1','SPACE_WOLVES_ACCESS_KEY':self.secret,'SPACE_WOLVES_PUBLIC_ORIGIN':'http://127.0.0.1','SPACE_WOLVES_DB_PATH':str(Path(self.tmp.name)/'test.sqlite')})
        self.patcher.start();sw._retry_at=0
        self.srv=sw.listener_class(ThreadingHTTPServer)(('127.0.0.1',0),Handler)
        self.port=self.srv.server_port
        self.origin=f'http://127.0.0.1:{self.port}'
        os.environ['SPACE_WOLVES_PUBLIC_ORIGIN']=self.origin
        self.thread=threading.Thread(target=self.srv.serve_forever,daemon=True);self.thread.start()
    def tearDown(self):
        self.srv.shutdown();self.srv.server_close();self.thread.join();sw.close();self.patcher.stop();self.tmp.cleanup()
    def req(self,method,path,body=None,auth=True,headers=None):
        conn=http.client.HTTPConnection('127.0.0.1',self.port,timeout=20)
        h=dict(headers or {})
        if auth:h['Authorization']=self.auth
        if body is not None:h.setdefault('Content-Type','application/json')
        try:
            conn.request(method,path,body=body,headers=h);r=conn.getresponse();b=r.read();return r.status,dict(r.getheaders()),b
        finally:conn.close()
    def api(self,action,data=None,token=None,want=200):
        h={'Origin':self.origin}
        if token:h['X-Player-Token']=token
        r,_,b=self.req('POST','/space-wolves/api/room',json.dumps({'action':action,**(data or {})}),headers=h)
        self.assertEqual(r,want,b);return json.loads(b)
    def test_disabled_and_core_routes(self):
        self.assertGreaterEqual(self.srv.request_queue_size,64)
        with patch.dict(os.environ,{'SPACE_WOLVES_ENABLED':'0'}):
            self.assertIs(sw.listener_class(ThreadingHTTPServer),ThreadingHTTPServer)
            r,_,b=self.req('GET','/space-wolves/availability',auth=False)
            self.assertEqual((r,json.loads(b)),(200,{'enabled':False}))
            self.assertEqual(self.req('GET','/space-wolves/')[0],404)
            self.assertIsNone(sw._proc)
        for path in ('/','/healthz','/werewolf/','/api','/volcano/','/space-wolves-other'):
            self.assertEqual(self.req('GET',path,auth=False)[2],b'core')
        with patch.dict(os.environ,{'SPACE_WOLVES_ACCESS_KEY':''}):self.assertEqual(self.req('GET','/space-wolves/')[0],404)
        self.assertIsNone(sw._proc)
    def test_real_http_bridge_room_and_restart(self):
        self.assertEqual(self.req('GET','/space-wolves/availability',auth=False)[2],b'{"enabled":true}')
        self.assertEqual(self.req('GET','/space-wolves/',auth=False)[0],401)
        self.assertEqual(self.req('GET','/space-wolves/api/health',auth=False)[0],401)
        status,headers,_=self.req('GET','/space-wolves/')
        self.assertEqual(status,200)
        self.assertEqual(headers['X-Content-Type-Options'],'nosniff')
        self.assertEqual(headers['Referrer-Policy'],'no-referrer')
        self.assertEqual(headers['Cache-Control'],'no-store')
        _,headers,_=self.req('GET','/space-wolves/',auth=False)
        self.assertEqual(headers['Referrer-Policy'],'no-referrer')
        self.assertIn(b'v113finalpublic',self.req('GET','/space-wolves/')[2])
        self.assertEqual(self.req('GET','/space-wolves/network.js?v=v113finalpublic')[0],200)
        self.assertEqual(self.req('HEAD','/space-wolves/style.css')[2],b'')
        self.assertEqual(self.req('GET','/space-wolves/../server.py')[0],404)
        self.assertEqual(self.req('GET','/space-wolves/server/pw-rpc.mjs')[0],404)
        self.assertIsNone(sw._proc)
        self.assertEqual(json.loads(self.req('GET','/space-wolves/api/health')[2]),{'version':'1.0.13','status':'ready'})
        self.assertEqual(self.req('POST','/space-wolves/api/room','{}',headers={'Origin':'https://other.example'})[0],403)
        self.assertEqual(self.req('POST','/space-wolves/api/room','x'*17000)[0],413)
        self.assertEqual(self.req('POST','/space-wolves/api/room','{')[0],400)
        host=self.api('create',{'name':'房主','capacity':4});code=host['room']['code']
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            guests=list(pool.map(lambda i:self.api('join',{'name':f'船員{i}','code':code}),range(3)))
        for g in guests:self.api('ready',{'ready':True},g['token'])
        started=self.api('start',token=host['token']);epoch=started['room']['epoch']
        views=[self.api('sync',{'epoch':epoch,'trail':[]},p['token']) for p in [host,*guests]]
        self.assertEqual(sum(v['me']['role']=='wolf' for v in views),1)
        for v in views:
            if v['me']['role']=='crew':self.assertTrue(all('role' not in p for p in v['room']['roster']))
        sw.close()
        restored=self.api('sync',{'epoch':epoch,'trail':[]},host['token'])
        self.assertEqual(restored['room']['code'],code);self.assertEqual(restored['me']['id'],host['me']['id'])
        for p in guests+[host]:self.api('leave',token=p['token'])
        self.api('sync',token=host['token'],want=401)
        self.assertEqual(self.req('GET','/werewolf/')[2],b'core')

    def test_v113rc2_invalid_http_frames_never_dispatch(self):
        host=self.api('create',{'name':'RC2封包測試','capacity':4})
        engine=sw._proc;seq=sw._seq
        def raw(headers,body,half_close=True):
            with socket.create_connection(('127.0.0.1',self.port),timeout=6) as sock:
                sock.sendall(('POST /space-wolves/api/room HTTP/1.0\r\nHost: 127.0.0.1\r\nAuthorization: '+self.auth+'\r\nContent-Type: application/json\r\n'+headers+'\r\n\r\n').encode()+body)
                if half_close:sock.shutdown(socket.SHUT_WR)
                data=b''
                while True:
                    chunk=sock.recv(4096)
                    if not chunk:break
                    data+=chunk
                return data.split(b'\r\n',1)[0]
        for headers,body in [('Content-Length: 2\r\nContent-Length: 2',b'{}'),('Content-Length: +2',b'{}'),('Content-Length: 10',b'{}'),('Transfer-Encoding: chunked\r\nContent-Length: 2',b'{}')]:
            self.assertIn(b' 400 ',raw(headers,body))
            self.assertEqual(sw._seq,seq);self.assertIs(sw._proc,engine)
        started=time.monotonic()
        self.assertIn(b' 400 ',raw('Content-Length: 10',b'{}',half_close=False))
        self.assertLess(time.monotonic()-started,5.5)
        self.assertEqual(sw._seq,seq);self.assertIs(sw._proc,engine)
        restored=self.api('sync',{'epoch':0,'trail':[]},host['token'])
        self.assertEqual(restored['me']['id'],host['me']['id'])
        print('PASS V1.0.13 Final invalid, duplicate, truncated and stalled HTTP frames rejected before RPC; existing engine and seat preserved')

    def test_v102_fifteen_concurrent_bridge_seats(self):
        host=self.api('create',{'name':'房主15','capacity':15});code=host['room']['code']
        with concurrent.futures.ThreadPoolExecutor(max_workers=15) as pool:
            guests=list(pool.map(lambda i:self.api('join',{'name':f'測試{i}','code':code}),range(1,15)))
            list(pool.map(lambda p:self.api('ready',{'ready':True},p['token']),guests))
            started=self.api('start',token=host['token']);epoch=started['room']['epoch']
            all_players=[host,*guests];samples=[]
            def sync(p):
                t=time.monotonic()
                view=self.api('sync',{'epoch':epoch,'trail':[]},p['token'])
                self.assertEqual(view['me']['sightRadius'],5.4)
                self.assertEqual(view['room']['normalSight'],5.4)
                if view['me']['role']=='crew':
                    self.assertFalse(any('role' in x for x in view['room']['roster']))
                return (time.monotonic()-t)*1000,view['me']['id']
            for _ in range(4):
                result=list(pool.map(sync,all_players))
                self.assertEqual(len({x[1] for x in result}),15)
                samples.extend(x[0] for x in result)
        print('PASS V1.0.8 Python bridge',len(samples),'syncs, 15 seats; local p95 ms',round(sorted(samples)[int((len(samples)-1)*.95)]))

    def test_v108_queue_timeout_does_not_dispatch_or_restart_engine(self):
        host=self.api('create',{'name':'壅塞測試','capacity':4})
        code=host['room']['code'];engine=sw._proc;request_id=str(uuid.uuid4())
        with patch.object(sw,'QUEUE_WAIT',0.075):
            # Simulate one occupied engine slot. A rejected request must never enter RPC.
            sw._lock.acquire()
            try:
                seq=sw._seq
                response=self.api('addBot',{'epoch':0,'requestId':request_id},host['token'],want=503)
                self.assertEqual(response['key'],'engine_busy')
                self.assertEqual(sw._seq,seq)
            finally:sw._lock.release()
        self.assertIs(sw._proc,engine)
        self.assertEqual(len(self.api('sync',{'epoch':0,'trail':[]},host['token'])['room']['roster']),1)
        first=self.api('addBot',{'epoch':0,'requestId':request_id},host['token'])
        self.assertEqual(first['confirmedRequest'],request_id)
        sw.close()
        again=self.api('addBot',{'epoch':0,'requestId':request_id},host['token'])
        self.assertEqual(again['confirmedRequest'],request_id)
        self.assertEqual(len(again['room']['roster']),2)
        print('PASS V1.0.8 admission deadline; zero rejected dispatches, same healthy engine, persistent idempotency after restart')

    def test_v108_three_full_rooms_45_concurrent_http_clients(self):
        rooms=[]
        # Real local HTTP + Python bridge + Node child + on-disk SQLite, not a mocked transport.
        with concurrent.futures.ThreadPoolExecutor(max_workers=45) as pool:
            for r in range(3):
                host=self.api('create',{'name':f'房主{r}','capacity':15});code=host['room']['code']
                guests=list(pool.map(lambda i:self.api('join',{'name':f'船員{r}-{i}','code':code}),range(1,15)))
                list(pool.map(lambda p:self.api('ready',{'ready':True,'epoch':0},p['token']),guests))
                rooms.append((host,[host,*guests],code))
            epochs=list(pool.map(lambda r:self.api('start',{'epoch':0},r[0]['token'])['room']['epoch'],rooms))
            clients=[(u,r[2],e) for r,e in zip(rooms,epochs) for u in r[1]]
            samples=[]
            def fetch(c):
                u,code,epoch=c;t=time.monotonic()
                view=self.api('sync',{'epoch':epoch,'trail':[]},u['token'])
                elapsed=(time.monotonic()-t)*1000
                self.assertEqual((view['room']['code'],view['room']['epoch'],view['me']['id']),(code,epoch,u['me']['id']))
                self.assertEqual(len(view['room']['roster']),15)
                self.assertTrue(all('role' not in p and 'token_hash' not in p for p in view['room']['roster']))
                return elapsed,view['me']['role']
            for _ in range(5):
                results=list(pool.map(fetch,clients));samples.extend(x[0] for x in results)
                for i in range(0,45,15):self.assertEqual(sum(role=='wolf' for _,role in results[i:i+15]),3)
            # Engine restart and simultaneous round return: credentials and room epochs stay isolated.
            sw.close()
            list(pool.map(fetch,clients))
            returned=list(pool.map(lambda pair:self.api('return',{'epoch':pair[1]},pair[0][0]['token']),zip(rooms,epochs)))
            for view,e in zip(returned,epochs):
                self.assertEqual(view['room']['phase'],'lobby');self.assertEqual(view['room']['epoch'],e+1)
            list(pool.map(lambda c:self.api('leave',token=c[0]['token']),clients))
        samples.sort()
        print('PASS V1.0.8 HTTP bridge 3 rooms, 45 concurrent clients,',len(samples),'timed syncs; local p95 ms',round(samples[int((len(samples)-1)*.95)]),'; restart and simultaneous room reset')

class PublicIntegration(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.patcher=patch.dict(os.environ,{'SPACE_WOLVES_ENABLED':'1','SPACE_WOLVES_ACCESS_MODE':'public','SPACE_WOLVES_ACCESS_KEY':'','SPACE_WOLVES_PUBLIC_ORIGIN':'http://127.0.0.1','SPACE_WOLVES_DB_PATH':str(Path(self.tmp.name)/'public.sqlite')})
        self.patcher.start();sw._retry_at=0
        self.clock=[1000.]
        self.guard=sw.PublicGuard(clock=lambda:self.clock[0])
        self.guard_patch=patch.object(sw,'_public_guard',self.guard);self.guard_patch.start()
        self.srv=sw.listener_class(ThreadingHTTPServer)(('127.0.0.1',0),Handler)
        self.port=self.srv.server_port;self.origin=f'http://127.0.0.1:{self.port}'
        os.environ['SPACE_WOLVES_PUBLIC_ORIGIN']=self.origin
        self.thread=threading.Thread(target=self.srv.serve_forever,daemon=True);self.thread.start()
    def tearDown(self):
        self.srv.shutdown();self.srv.server_close();self.thread.join();sw.close();self.guard_patch.stop();self.patcher.stop();self.tmp.cleanup()
    def req(self,method,path,body=None,headers=None):
        c=http.client.HTTPConnection('127.0.0.1',self.port,timeout=10)
        h=dict(headers or {})
        if body is not None:h.setdefault('Content-Type','application/json')
        try:
            c.request(method,path,body=body,headers=h);r=c.getresponse();return r.status,dict(r.getheaders()),r.read()
        finally:c.close()
    def api(self,action,data=None,token=None,want=200,headers=None):
        h={'Origin':self.origin}
        if token:h['X-Player-Token']=token
        h.update(headers or {})
        status,_,b=self.req('POST','/space-wolves/api/room',json.dumps({'action':action,**(data or {})}),h)
        self.assertEqual(status,want,b)
        return json.loads(b)
    def test_public_mode_explicit_gate_assets_and_isolation(self):
        for changes in [{'SPACE_WOLVES_ENABLED':'0'},{'SPACE_WOLVES_ACCESS_MODE':'typo'},{'SPACE_WOLVES_ACCESS_MODE':'private'},{'SPACE_WOLVES_PUBLIC_ORIGIN':'https://example.test:bad'}]:
            with patch.dict(os.environ,changes):
                self.assertEqual(json.loads(self.req('GET','/space-wolves/availability')[2]),{'enabled':False})
                self.assertEqual(self.req('GET','/space-wolves/')[0],404)
        with patch.dict(os.environ,{'SPACE_WOLVES_ACCESS_MODE':'private','SPACE_WOLVES_ACCESS_KEY':'local-test-private-password'}):
            self.assertEqual(self.req('GET','/space-wolves/')[0],401)
        self.assertEqual(json.loads(self.req('GET','/space-wolves/availability')[2]),{'enabled':True,'mode':'public'})
        for path in ('','game.js','network.js','solo-ai.js','style.css'):
            status,headers,b=self.req('GET','/space-wolves/'+path)
            self.assertEqual(status,200);self.assertTrue(b)
            self.assertNotIn('WWW-Authenticate',headers)
            self.assertEqual(headers['Cache-Control'],'no-store')
            if not path:
                self.assertIn("script-src 'self'",headers['Content-Security-Policy'])
                self.assertIn("frame-ancestors 'none'",headers['Content-Security-Policy'])
            self.assertEqual(self.req('HEAD','/space-wolves/'+path)[2],b'')
        self.assertEqual(self.req('GET','/space-wolves/server/pw-rpc.mjs')[0],404)
        self.assertEqual(self.req('GET','/space-wolves/../server.py')[0],404)
        self.assertEqual(self.req('GET','/werewolf/')[2],b'core')
        self.assertIsNone(sw._proc)
        self.assertEqual(json.loads(self.req('GET','/space-wolves/api/health')[2]),{'version':'1.0.13','status':'ready'})
    def test_public_reject_before_engine(self):
        token=str(uuid.uuid4());body=json.dumps({'action':'create','name':'Host','capacity':4})
        h={'Origin':self.origin,'X-Player-Token':token}
        cases=[(body,{'X-Player-Token':token},403),(body,{**h,'Origin':'https://other.test'},403),(body,{**h,'Sec-Fetch-Site':'cross-site'},403),(body,{**h,'Content-Type':'text/plain'},415),('x'*17000,h,413),('{',h,400),('[]',h,400),(body,{'Origin':self.origin},400),(body,{**h,'X-Player-Token':'garbage'},400)]
        seq=sw._seq
        for b,heads,want in cases:self.assertEqual(self.req('POST','/space-wolves/api/room',b,heads)[0],want)
        # Duplicated security headers via raw HTTP client.
        for duplicate in ('Origin','X-Player-Token','Content-Type'):
            c=http.client.HTTPConnection('127.0.0.1',self.port,timeout=5)
            c.putrequest('POST','/space-wolves/api/room')
            values={**h,'Content-Type':'application/json','Content-Length':str(len(body))}
            for name,value in values.items():c.putheader(name,value)
            c.putheader(duplicate,values[duplicate]);c.endheaders(body.encode())
            response=c.getresponse();response.read();self.assertIn(response.status,(400,403,415));c.close()
        self.assertIsNone(sw._proc);self.assertEqual(sw._seq,seq)
    def test_public_four_players_roles_permissions_restart(self):
        host=self.api('create',{'name':'Host','capacity':4},str(uuid.uuid4()));code=host['room']['code']
        guests=[self.api('join',{'name':f'Guest{i}','code':code},str(uuid.uuid4())) for i in range(3)]
        self.api('start',token=guests[0]['token'],want=403)
        for g in guests:self.api('ready',{'ready':True},g['token'])
        started=self.api('start',token=host['token']);epoch=started['room']['epoch']
        views=[self.api('sync',{'epoch':epoch,'trail':[]},p['token']) for p in [host,*guests]]
        self.assertEqual(sum(v['me']['role']=='wolf' for v in views),1)
        self.assertEqual(len({v['me']['id'] for v in views}),4)
        for v in views:
            if v['me']['role']=='crew':self.assertTrue(all('role' not in p for p in v['room']['roster']))
        self.api('sync',{'epoch':epoch},str(uuid.uuid4()),want=401)
        sw.close()
        restored=self.api('sync',{'epoch':epoch,'trail':[]},host['token'])
        self.assertEqual(restored['room']['code'],code);self.assertEqual(restored['me']['id'],host['me']['id'])
        for x in guests+[host]:self.api('leave',token=x['token'])
        self.api('sync',token=host['token'],want=401)
    def test_public_join_guess_and_forwarded_header_rotation(self):
        host=self.api('create',{'name':'Host','capacity':4},str(uuid.uuid4()))
        code='AAAAAA' if host['room']['code']!='AAAAAA' else 'BBBBBB'
        for i in range(31):
            status,_,_=self.req('POST','/space-wolves/api/room',json.dumps({'action':'join','name':'Trial','code':code}),{'Origin':self.origin,'X-Player-Token':str(uuid.uuid4()),'X-Forwarded-For':f'192.0.2.{i+1}'})
            self.assertEqual(status,404)
        seq=sw._seq
        status,headers,b=self.req('POST','/space-wolves/api/room',json.dumps({'action':'join','name':'Trial','code':code}),{'Origin':self.origin,'X-Player-Token':str(uuid.uuid4()),'X-Forwarded-For':'198.51.100.7'})
        self.assertEqual(status,429);self.assertEqual(headers['Retry-After'],'2');self.assertEqual(json.loads(b)['key'],'rate_limited');self.assertEqual(sw._seq,seq)
        self.assertEqual(self.api('sync',{'epoch':0},host['token'])['room']['code'],host['room']['code'])
        self.clock[0]+=4
        self.api('join',{'name':'Guest','code':host['room']['code']},str(uuid.uuid4()))
    def test_public_create_budget(self):
        for i in range(4):
            self.api('create',{'name':f'Room{i}','capacity':4},str(uuid.uuid4()))
        seq=sw._seq
        self.api('create',{'name':'Blocked','capacity':4},str(uuid.uuid4()),want=429,headers={'X-Forwarded-For':'198.51.100.1'})
        self.assertEqual(sw._seq,seq)
        self.clock[0]+=10
        self.api('create',{'name':'Allowed','capacity':4},str(uuid.uuid4()))
    def test_public_token_capacity_and_concurrency(self):
        host=self.api('create',{'name':'Host','capacity':4},str(uuid.uuid4()))
        token=host['token']
        for _ in range(17):self.api('sync',{'epoch':0},token)
        seq=sw._seq
        self.api('sync',{'epoch':0},token,want=429)
        self.assertEqual(sw._seq,seq)
        self.clock[0]+=2
        self.api('sync',{'epoch':0},token)
        for _ in range(48):self.assertTrue(self.guard.inflight.acquire(timeout=1))
        try:
            seq=sw._seq
            self.api('create',{'name':'Blocked','capacity':4},str(uuid.uuid4()),want=429)
            self.assertEqual(sw._seq,seq);self.assertEqual(self.req('GET','/werewolf/')[2],b'core')
        finally:
            for _ in range(48):self.guard.inflight.release()
        self.api('create',{'name':'Allowed','capacity':4},str(uuid.uuid4()))
    def test_public_slow_trickle_absolute_deadline(self):
        seq=sw._seq
        with socket.create_connection(('127.0.0.1',self.port),timeout=6) as sock:
            sock.settimeout(5)
            body=b'{"action":"create","name":"Slow","capacity":4}'
            headers=('POST /space-wolves/api/room HTTP/1.0\r\nHost: 127.0.0.1\r\nOrigin: '+self.origin+'\r\nX-Player-Token: '+str(uuid.uuid4())+'\r\nContent-Type: application/json\r\nContent-Length: '+str(len(body))+'\r\n\r\n').encode()
            sock.sendall(headers+body[:1])
            stop=threading.Event()
            def trickle():
                for byte in body[1:]:
                    if stop.wait(.40):return
                    try:sock.sendall(bytes([byte]))
                    except OSError:return
            sender=threading.Thread(target=trickle,daemon=True);sender.start()
            started=time.monotonic()
            try:
                response=sock.recv(4096)
                elapsed=time.monotonic()-started
                self.assertIn(b' 400 ',response.split(b'\r\n',1)[0]);self.assertLess(elapsed,4.25)
            finally:stop.set();sender.join()
        self.assertEqual(sw._seq,seq);self.assertIsNone(sw._proc)
    def test_fixed_memory_and_admission_budgets(self):
        guard=sw.PublicGuard(clock=lambda:self.clock[0])
        for _ in range(240):self.assertTrue(guard.take(('api','')))
        self.assertFalse(guard.take(('api','')))
        self.assertTrue(guard.take(('health','')))
        for i in range(10000):guard.take(('token',str(i)))
        self.assertEqual(len(guard.slots['token']),4096)
        self.assertEqual(sum(map(len,guard.slots.values())),4613)
        self.clock[0]+=1
        self.assertTrue(guard.take(('api','')))

if __name__=='__main__':unittest.main(verbosity=2)
