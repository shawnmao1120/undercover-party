"""Isolated Wereword-style original game runtime; same-origin allowlisted routes."""
import atexit,http.client,os,re,shutil,subprocess,threading,queue,time
from pathlib import Path
import static125,request380,json
ROOT=Path(__file__).resolve().parent
BASE='/games/moon/'
GAME='moon_integration/game/'
STATIC={'/pw-moon-lobby.js':'moon_integration/lobby.js',BASE:GAME+'moon.html'}
for name in ('night.webp','dawn.webp','roles.webp','moon.mp3','dawn.mp3','redmoon.mp3','faces.webp','table.webp','camps.webp'):
 STATIC[BASE+name]=GAME+name
for i,name in enumerate(json.loads((ROOT/'tide_integration/avatar-map.json').read_text(encoding='utf-8'))):
 if not re.fullmatch(r'avatars377a/[a-f0-9]{64}\.webp',name):raise RuntimeError('Invalid Moon avatar catalog')
 STATIC[BASE+f'pw/{i}.webp']=name
for path,name in STATIC.items():
 if path in static125.PATHS and static125.PATHS[path]!=name:raise RuntimeError('Moon route collision: '+path)
 static125.PATHS[path]=name;static125.LOCKS.setdefault(name,threading.Lock())
_lock=threading.Lock()
_proc=None
_port=None
_retry=0
def _stop():
 global _proc,_port
 child,_proc,_port=_proc,None,None
 if child is not None:
  if child.poll() is None:
   child.terminate()
   try:child.wait(timeout=2)
   except subprocess.TimeoutExpired:child.kill();child.wait(timeout=2)
  if child.stdout:child.stdout.close()
atexit.register(_stop)
def _read(child,ready):
 try:
  for line in child.stdout:
   m=re.search(r'http://localhost:(\d+)/games/moon/',line)
   if m:
    try:ready.put_nowait(int(m[1]))
    except queue.Full:pass
 finally:
  try:ready.put_nowait(None)
  except queue.Full:pass
def _get_port():
 global _proc,_port,_retry
 with _lock:
  if _proc is not None and _proc.poll() is None and _port:return _port
  if time.monotonic()<_retry:raise RuntimeError('Moon reconnecting')
  _stop()
  try:
   node=shutil.which('node') or shutil.which('nodejs')
   if not node:raise RuntimeError('Node missing')
   env={**os.environ,'PORT':'0','BASE_PATH':BASE,'MOON_LOCAL':'1'}
   env.pop('MOON_HALL',None)
   _proc=subprocess.Popen([node,str(ROOT/GAME/'server.mjs')],cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=None,text=True,encoding='utf-8')
   ready=queue.Queue(1);threading.Thread(target=_read,args=(_proc,ready),daemon=True).start()
   _port=ready.get(timeout=8)
   if not isinstance(_port,int) or not 1<=_port<=65535:raise RuntimeError('Moon process startup failed')
   return _port
  except Exception:
   _retry=time.monotonic()+5;_stop();raise
def proxy(handler,route):
 method=handler.command
 if route==BASE[:-1] and method=='GET':
  handler.send_response(308);handler.send_header('Location',BASE+('?' + handler.path.partition('?')[2] if '?' in handler.path else ''));handler.send_header('Content-Length','0');handler.end_headers();return True
 if not (method=='GET' and route==BASE+'api/rooms' or method=='POST' and route==BASE+'api/game'):return False
 body=None
 if method=='POST':
  try:
   if handler.headers.get('Sec-Fetch-Site')=='cross-site' or handler.headers.get('Content-Type','').split(';')[0].strip().lower()!='application/json':raise request380.BadRequest('Invalid Moon request')
   data=request380.read(handler,16384,'op')
   body=json.dumps(data,ensure_ascii=False).encode('utf-8')
  except (request380.BadRequest,ValueError,OSError):
   handler.close_connection=True;handler.send_json_rc13(400,b'{"error":"Invalid Moon request"}');return True
 conn=None
 try:
  conn=http.client.HTTPConnection('127.0.0.1',_get_port(),timeout=8)
  headers={'Content-Type':'application/json'} if method=='POST' else {}
  conn.request(method,route,body=body,headers=headers)
  response=conn.getresponse();payload=response.read(2_000_001)
  if len(payload)>2_000_000:raise RuntimeError('Moon response too large')
  status=response.status
  ctype=response.getheader('Content-Type') or 'application/json'
 except Exception:
  handler.send_json_rc13(503,b'{"error":"Moon service temporarily unavailable"}');return True
 finally:
  if conn:conn.close()
 try:
  handler.send_response(status);handler.send_header('Content-Type',ctype);handler.send_header('Cache-Control','no-store');handler.send_header('Content-Length',str(len(payload)));handler.end_headers();handler.wfile.write(payload)
 except OSError:pass
 return True
