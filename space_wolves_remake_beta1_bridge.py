"""Isolated Space Wolves routes; disabled by default, private or explicit public mode.

The child starts only on a permitted game API request. Public limits are
process-local and do not claim to replace upstream network protection.
"""
import atexit, base64, hashlib, hmac, json, os, queue, re, secrets, shutil, subprocess, threading, time
from pathlib import Path
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parent/'space_wolves_remake_beta1'
PREFIX='/space-wolves-remake-beta1/'
ASSETS={PREFIX:'index.html', **{PREFIX+name:name for name in ['art-data.js', 'assets/crew-concept.webp', 'assets/characters-beta2.webp', 'assets/gameplay-crew.webp', 'assets/gameplay-hall.webp', 'assets/ship-concept.webp', 'fx-audio-data.js', 'game.js', 'index.html', 'network.js', 'remake-acting.js', 'remake-art.js', 'remake-characters.js', 'remake-cinema.js', 'remake-connect.js', 'remake-cooperation.js', 'remake-damage.js', 'remake-fx.js', 'remake-immersion.js', 'remake-journey.js', 'remake-launch.js', 'remake-motion.js', 'remake-navigation.js', 'remake-polish.js', 'remake-presentation.js', 'remake-tasks.js', 'solo-ai.js', 'style.css']}}
MIME={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp'}
APIS={PREFIX+'api/room':'/api/room',PREFIX+'api/health':'/api/health'}
LIMIT=16384; TIMEOUT=5.5; QUEUE_WAIT=1.5
ENTRY_TOKEN_RE=re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',re.I)
PUBLIC_CSP="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
# Fixed-size secret-hashed slots: even arbitrary token / peer rotation cannot
# allocate unbounded limiter state. Collisions share a conservative budget.
class PublicGuard:
    RULES={
        'api':(240.0,240,1),'assets':(60.0,450,1),'large_asset':(4.0,24,1),'health':(2.0,6,1),
        'entry':(1.0,48,1),'create':(.20,12,1),
        'peer_entry':(.50,32,256),'peer_create':(.10,4,256),
        'token':(9.0,18,4096),'list':(5.0,20,1)
    }
    def __init__(self,clock=time.monotonic):
        self.clock=clock;self.key=secrets.token_bytes(32);self.lock=threading.Lock()
        self.slots={name:[None]*count for name,(_,_,count) in self.RULES.items()}
        self.inflight=threading.BoundedSemaphore(48)
    def slot(self,kind,subject):
        count=self.RULES[kind][2]
        if count==1:return 0
        return int.from_bytes(hashlib.blake2s(subject.encode(),key=self.key,digest_size=4).digest(),'big')%count
    def take(self,*rules):
        with self.lock:
            now=self.clock()
            pending=[]
            for kind,subject in rules:
                rate,burst,_=self.RULES[kind];i=self.slot(kind,subject)
                old=self.slots[kind][i]
                seconds=max(0,now-old[1]) if old else 0
                tokens=min(burst,old[0]+seconds*rate) if old else float(burst)
                pending.append((kind,i,tokens))
            if any(tokens<1 for _,_,tokens in pending):return False
            for kind,i,tokens in pending:self.slots[kind][i]=(tokens-1,now)
            return True
_public_guard=PublicGuard()

class EngineBusy(RuntimeError):pass
_lock=threading.Lock(); _proc=None; _inbox=None; _seq=0; _retry_at=0

def config():
    if os.environ.get('SPACE_WOLVES_ENABLED')!='1':return None
    mode=os.environ.get('SPACE_WOLVES_ACCESS_MODE','private')
    if mode not in ('private','public'):return None
    key=os.environ.get('SPACE_WOLVES_ACCESS_KEY','')
    origin=os.environ.get('SPACE_WOLVES_PUBLIC_ORIGIN','').rstrip('/')
    try:
        p=urlsplit(origin)
        if (mode=='private' and len(key)<16) or not p.hostname or p.username or p.password or p.path or p.query or p.fragment:return None
        if any(ord(c)<=32 or ord(c)==127 for c in origin) or p.port==0:return None
        if p.scheme!='https' and not(p.scheme=='http' and p.hostname in ('localhost','127.0.0.1','::1')):return None
    except ValueError:return None
    return mode,key,origin

def listener_class(base):
    # The default Python listener backlog is small on some runtimes. Only
    # enlarge it when the protected Space Wolves playtest is configured.
    if config() is None:return base
    class PlaytestHTTPServer(base):
        request_queue_size=max(64,base.request_queue_size)
    return PlaytestHTTPServer

def _read(proc,inbox):
    try:
        for line in proc.stdout:inbox.put(line)
    finally:inbox.put(None)

def _stop_locked():
    global _proc,_inbox
    p,_proc,_inbox=_proc,None,None
    if not p:return
    try:
        if p.poll() is None:
            p.stdin.close()
            try:p.wait(timeout=1)
            except subprocess.TimeoutExpired:
                p.terminate()
                try:p.wait(timeout=1)
                except subprocess.TimeoutExpired:p.kill();p.wait(timeout=1)
    finally:
        for f in (p.stdin,p.stdout):
            if f and not f.closed:f.close()

def close():
    with _lock:_stop_locked()
atexit.register(close)

def _rpc(method,path,body=b'',token='',content_type='',public_mode=False):
    global _proc,_inbox,_seq,_retry_at
    deadline=time.monotonic()+TIMEOUT
    if not _lock.acquire(timeout=min(QUEUE_WAIT,TIMEOUT)):
        raise EngineBusy('房間連線繁忙，請稍後重新同步')
    try:
        if time.monotonic()>=deadline:raise EngineBusy('排隊請求已逾時，未送出操作')
        if time.monotonic()<_retry_at:raise RuntimeError('引擎暫時恢復中')
        try:
            if _proc is None or _proc.poll() is not None:
                _stop_locked()
                node=os.environ.get('SPACE_WOLVES_NODE') or shutil.which('node')
                if not node:raise RuntimeError('Node.js 24+ unavailable')
                # Do not pass platform credentials, app tokens or the playtest key.
                env={k:os.environ[k] for k in ('PATH','HOME','TMPDIR','TMP','TEMP','SystemRoot','WINDIR','LANG','LC_ALL','SPACE_WOLVES_REMAKE_BETA1_DB_PATH') if k in os.environ}
                _proc=subprocess.Popen([node,str(ROOT/'server'/'pw-rpc.mjs')],cwd=ROOT,env=env,
                    stdin=subprocess.PIPE,stdout=subprocess.PIPE,encoding='utf-8',text=True,bufsize=1)
                _inbox=queue.Queue()
                threading.Thread(target=_read,args=(_proc,_inbox),daemon=True).start()
            if time.monotonic()>=deadline:raise EngineBusy('排隊請求已逾時，未送出操作')
            _seq+=1
            packet={'id':_seq,'method':method,'path':path,'token':token,'contentType':content_type,
                    'body':base64.b64encode(body).decode('ascii'),'publicMode':public_mode is True}
            _proc.stdin.write(json.dumps(packet,separators=(',',':'))+'\n');_proc.stdin.flush()
            line=_inbox.get(timeout=max(.01,deadline-time.monotonic()))
            if not line:raise RuntimeError('引擎程序已中止')
            result=json.loads(line)
            if result.get('id')!=_seq or type(result.get('status')) is not int or not 100<=result['status']<=599:raise RuntimeError('引擎回應無效')
            return result['status'],base64.b64decode(result['body'],validate=True)
        except EngineBusy:raise
        except Exception as exc:
            # Never automatically repeat an uncertain mutation; the existing
            # game client already has generation-safe reconnect behavior.
            print('[Space Wolves REMAKE Beta 1] engine failure:',type(exc).__name__,flush=True)
            _retry_at=time.monotonic()+3
            _stop_locked()
            raise RuntimeError('太空狼人殺引擎暫時無法連線，請稍後重新同步') from None
    finally:_lock.release()

def _response(handler,status,body=b'',ctype='application/json; charset=utf-8',extra=None):
    handler.send_response(status)
    handler.send_header('Content-Type',ctype)
    handler.send_header('Content-Length',str(len(body)))
    handler.send_header('Referrer-Policy','no-referrer')
    if extra:
        for k,v in extra.items():handler.send_header(k,v)
    handler.end_headers()
    if handler.command!='HEAD' and body:
        try:handler.wfile.write(body)
        except (OSError,TimeoutError):pass

def _json(handler,status,obj,extra=None):
    _response(handler,status,json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode(),extra=extra)

def _error(handler,status,reason,extra=None):
    _json(handler,status,{'ok':False,'error':reason},extra)

def _authorized(handler,key):
    expected=base64.b64encode(('tester:'+key).encode()).decode()
    got=handler.headers.get('Authorization','')
    # Compare equal hashes/strings without revealing the key.
    return got[:6].lower()=='basic ' and hmac.compare_digest(got[6:].encode(),expected.encode())

_prepare_lock=threading.Lock()
_prepared=False
_prepare_retry=0
def prepare():
    global _prepared,_prepare_retry
    if _prepared:return
    with _prepare_lock:
        if _prepared:return
        if time.monotonic()<_prepare_retry:raise RuntimeError('新版遊戲正在準備')
        try:
            # Dedicated fixed-size asset pack; no user-controlled path.
            # Build the same tested Worker from the deployed sources once.
            from space_wolves_remake_beta1_prepare import prepare as unpack
            unpack(ROOT)
            node=os.environ.get('SPACE_WOLVES_NODE') or shutil.which('node')
            if not node:raise RuntimeError('Node.js unavailable')
            env={k:os.environ[k] for k in ('PATH','HOME','TMPDIR','TMP','TEMP','SystemRoot','WINDIR','LANG','LC_ALL') if k in os.environ}
            subprocess.run([node,'scripts/build-worker.mjs'],cwd=ROOT,env=env,check=True,timeout=15,stdout=subprocess.DEVNULL)
            _prepared=True
            print('[Space Wolves REMAKE Beta 1] assets and worker ready',flush=True)
        except Exception as exc:
            _prepare_retry=time.monotonic()+5
            print('[Space Wolves REMAKE Beta 1] preparation failed:',type(exc).__name__,flush=True)
            raise RuntimeError('新版資源暫時無法載入') from None

def proxy(handler,route):
    """True only for this game's exact path prefix. Other game routes pass through."""
    if route!='/space-wolves-remake-beta1' and not route.startswith(PREFIX):return False
    method=handler.command
    cfg=config()
    if route==PREFIX+'availability' and method in ('GET','HEAD'):
        out={'enabled':bool(cfg)}
        if cfg and cfg[0]=='public':out['mode']='public'
        _json(handler,200,out);return True
    if not cfg:
        if method=='POST':handler.close_connection=True
        _error(handler,404,'太空狼人殺封測尚未啟用');return True
    mode,key,origin=cfg
    public=mode=='public'
    if route=='/space-wolves-remake-beta1' and method in ('GET','HEAD'):
        _response(handler,308,extra={'Location':PREFIX});return True
    if not public and not _authorized(handler,key):
        if method=='POST':handler.close_connection=True
        _error(handler,401,'請輸入封測帳號與密碼',{'WWW-Authenticate':'Basic realm="Space Wolves REMAKE Beta 1 Playtest", charset="UTF-8"'});return True
    if route in ASSETS and method in ('GET','HEAD'):
        if public and not _public_guard.take(('assets','')):
            _limited(handler);return True
        if public and ASSETS[route]=='art-data.js' and not _public_guard.take(('large_asset','')):
            _limited(handler);return True
        try:
            prepare();file=ROOT/'dist'/ASSETS[route];body=file.read_bytes()
        except (OSError,RuntimeError):_error(handler,503,'遊戲資源尚未建置');return True
        extra={'Content-Security-Policy':PUBLIC_CSP,'X-Frame-Options':'DENY'} if file.suffix=='.html' else None
        if public and file.suffix!='.html':
            handler.static_cache125=True;handler.static_cache376='public, max-age=120'
        _response(handler,200,body,MIME[file.suffix],extra);return True
    if route not in APIS:
        if method=='POST':handler.close_connection=True
        _error(handler,404,'未知遊戲路徑');return True
    if (route.endswith('/room') and method!='POST') or (route.endswith('/health') and method not in ('GET','HEAD')):
        if method=='POST':handler.close_connection=True
        _error(handler,405,'不支援的請求方法');return True
    if public and method=='POST':
        if not _public_guard.take(('api','')) or not _public_guard.inflight.acquire(blocking=False):
            _limited(handler);return True
        try:return _api(handler,route,origin,public)
        finally:_public_guard.inflight.release()
    if public and not _public_guard.take(('health','')):
        _limited(handler);return True
    return _api(handler,route,origin,public)

def _limited(handler):
    if handler.command=='POST':handler.close_connection=True
    _json(handler,429,{'ok':False,'key':'rate_limited','error':'請求過多，請稍候再試'},{'Retry-After':'2'})

def _api(handler,route,origin,public):
    method=handler.command
    body=b''
    token=handler.headers.get('X-Player-Token','')
    if method=='POST':
        origins=handler.headers.get_all('Origin',[])
        if handler.headers.get('Sec-Fetch-Site')=='cross-site' or (handler.headers.get('Origin') and handler.headers['Origin']!=origin) or (public and origins!=[origin]):
            handler.close_connection=True;_error(handler,403,'來源無效');return True
        if public:
            types=handler.headers.get_all('Content-Type',[])
            if len(types)!=1 or types[0].split(';',1)[0].strip().lower()!='application/json':
                handler.close_connection=True;_error(handler,415,'請使用 JSON 請求');return True
        try:
            if handler.headers.get_all('Transfer-Encoding'):raise ValueError()
            lengths=handler.headers.get_all('Content-Length',[])
            if len(lengths)!=1 or not lengths[0].isascii() or not lengths[0].isdigit():raise ValueError()
            count=int(lengths[0])
            if not 0<=count<=LIMIT:raise OverflowError()
            prior_timeout=handler.connection.gettimeout()
            try:
                if public:
                    # A per-read socket timeout alone permits slow trickle
                    # uploads indefinitely. Enforce a total wall-clock deadline.
                    deadline=time.monotonic()+3.0
                    parts=[];remaining=count
                    while remaining:
                        left=deadline-time.monotonic()
                        if left<=0:raise TimeoutError()
                        handler.connection.settimeout(left)
                        chunk=handler.rfile.read1(min(remaining,4096))
                        if not chunk:raise ValueError()
                        parts.append(chunk);remaining-=len(chunk)
                    if time.monotonic()>deadline:raise TimeoutError()
                    body=b''.join(parts)
                else:
                    handler.connection.settimeout(3.0)
                    body=handler.rfile.read(count)
                    if len(body)!=count:raise ValueError()
            finally:handler.connection.settimeout(prior_timeout)
        except OverflowError:
            handler.close_connection=True;_error(handler,413,'請求過大');return True
        except (OSError,ValueError,TimeoutError):
            handler.close_connection=True;_error(handler,400,'請求內容無效');return True
        if public:
            try:
                obj=json.loads(body)
                if not isinstance(obj,dict) or not isinstance(obj.get('action'),str) or len(obj['action'])>32:raise ValueError()
            except (ValueError,UnicodeError,RecursionError):
                _error(handler,400,'請求格式錯誤');return True
            action=obj['action']
            entry=action in ('create','join')
            if handler.headers.get_all('X-Player-Token',[])!=[token] or not ENTRY_TOKEN_RE.fullmatch(token):
                key='entry_token_required' if entry else 'session_expired'
                _json(handler,400 if entry else 401,{'ok':False,'key':key,'error':'請使用有效的房間憑證'});return True
            # Do not trust X-Forwarded-For or other client-supplied IP headers.
            # Shared reverse proxies may share entry budgets; per-token play
            # budgets remain independent and never include raw credentials in logs.
            peer=str(handler.client_address[0])
            rules=[('token',token.lower())]
            if entry:rules.extend([('entry',''),('peer_entry',peer)])
            if action=='create':rules.extend([('create',''),('peer_create',peer)])
            if action=='list':rules.append(('list',''))
            if not _public_guard.take(*rules):
                _limited(handler);return True
    try:
        prepare()
        status,out=_rpc(method,APIS[route],body,token,handler.headers.get('Content-Type',''),public_mode=public)
        _response(handler,status,out,extra={'Retry-After':'30'} if public and status==429 else None)
    except EngineBusy as e:_json(handler,503,{'ok':False,'key':'engine_busy','error':str(e)},{'Retry-After':'1'})
    except RuntimeError as e:_error(handler,503,str(e))
    return True

