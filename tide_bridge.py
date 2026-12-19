"""V3.8.0 add-on: narrow same-origin Tide routes; existing handlers untouched."""
import atexit, http.client, json, os, re, shutil, subprocess, threading, queue, time
from pathlib import Path
import static125

ROOT=Path(__file__).resolve().parent
BASE='/party-world/tide/'
STATIC={
 '/pw-tide-lobby.js':'tide_integration/lobby.js',
 '/pw-tide-cover.webp':'tide_integration/cover.webp',
 BASE:'tide_integration/portal.html',
}
# The reserved 60..119 IDs correspond to the platform's 60 official portraits.
# The underlying independent game assets and files remain unchanged.
catalog=(ROOT/'tide_integration/avatar-map.json')
for i,name in enumerate(json.loads(catalog.read_text(encoding='utf-8'))):
 if not re.fullmatch(r'avatars377a/[a-f0-9]{64}\.webp',name):raise RuntimeError('Invalid Tide avatar catalog')
 STATIC[BASE+f'faces/{60+i}.webp']=name
for route,name in STATIC.items():
 static125.PATHS[route]=name
 static125.LOCKS.setdefault(name,threading.Lock())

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
   if line.startswith('PW_TIDE_READY '):
    try:ready.put_nowait(int(line.split()[1]))
    except (ValueError,queue.Full,IndexError):pass
 finally:
  try:ready.put_nowait(None)
  except queue.Full:pass

def _get_port():
 global _proc,_port,_retry
 with _lock:
  if _proc is not None and _proc.poll() is None and _port:return _port
  if time.monotonic()<_retry:raise RuntimeError('Tide reconnecting')
  _stop()
  try:
   node=shutil.which('node') or shutil.which('nodejs')
   if not node:raise RuntimeError('Node missing')
   env=os.environ.copy()
   env['TIDE_DATA_DIR']=str(Path(env.get('TIDE_DATA_DIR',str(ROOT/'tide_integration'/'.private'))).resolve())
   env.pop('PORT',None)
   _proc=subprocess.Popen([node,str(ROOT/'tide_integration/loopback.cjs')],cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=None,text=True,encoding='utf-8')
   ready=queue.Queue(1)
   threading.Thread(target=_read,args=(_proc,ready),daemon=True).start()
   _port=ready.get(timeout=8)
   if not isinstance(_port,int) or not 1<=_port<=65535:raise RuntimeError('Tide process startup failed')
   return _port
  except Exception:
   _retry=time.monotonic()+5
   _stop()
   raise

def proxy(handler,route):
 method=handler.command
 if route==BASE[:-1] and method=='GET':
  handler.send_response(302);handler.send_header('Location',BASE+('?' + handler.path.partition('?')[2] if '?' in handler.path else ''));handler.send_header('Content-Length','0');handler.end_headers();return True
 # Only explicitly allowed live routes may reach the child.
 allowed=(method=='GET' and (route in (BASE+'status',BASE+'hub',BASE+'rooms') or re.fullmatch(re.escape(BASE)+r'faces/(?:[0-9]|[1-5][0-9])\.webp',route))) or (method=='POST' and route==BASE+'api')
 if not allowed:return False
 body=None
 if method=='POST':
  try:
   if handler.headers.get('Transfer-Encoding') or len(handler.headers.get_all('Content-Length',[]))!=1:raise ValueError()
   n=int(handler.headers.get('Content-Length',''))
   if not 0<n<=12000 or handler.headers.get('Content-Type')!='application/json':raise ValueError()
   body=handler.rfile.read(n)
   if len(body)!=n:raise ValueError()
  except (ValueError,OSError):
   handler.close_connection=True;handler.send_json_rc13(400,b'{"error":"Invalid Tide request"}');return True
 conn=None
 try:
  conn=http.client.HTTPConnection('127.0.0.1',_get_port(),timeout=8)
  headers={k:handler.headers[k] for k in ('Accept-Encoding','If-None-Match','Content-Type') if k in handler.headers}
  conn.request(method,route,body=body,headers=headers)
  response=conn.getresponse()
  payload=response.read(2_000_001)
  if len(payload)>2_000_000:raise RuntimeError('Tide response too large')
  status=response.status
  result={k:response.getheader(k) for k in ('Content-Type','Content-Encoding','ETag','Vary') if response.getheader(k)}
 except Exception:
  handler.send_json_rc13(503,b'{"error":"Tide service temporarily unavailable"}');return True
 finally:
  if conn:conn.close()
 try:
  handler.send_response(status)
  for k,v in result.items():handler.send_header(k,v)
  handler.send_header('Content-Length',str(len(payload)));handler.end_headers()
  if status!=304:handler.wfile.write(payload)
 except (OSError,ConnectionError):pass
 return True
