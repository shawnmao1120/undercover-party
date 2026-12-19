"""Isolated Night Watch process. No listening TCP port or production DB access."""
import atexit,json,os,queue,subprocess,threading,shutil
import static125,request380
from pathlib import Path
ROOT=Path(__file__).resolve().parent
BASE='/party-world/nightwatch/'
STATIC={
 '/pw-nightwatch-lobby.js':'nightwatch_integration/lobby.js',
 '/pw-nightwatch-cover.png':'nightwatch_integration/game/cover.png',
 BASE:'nightwatch_integration/game/index.html',
 BASE+'platform-avatars.js':'nightwatch_integration/game/platform-avatars.js',
}
for route,name in STATIC.items():
 static125.PATHS[route]=name
 static125.LOCKS.setdefault(name,threading.Lock())

lock=threading.Lock()
proc=None
inbox=None
def close():
 global proc
 p,proc=proc,None
 if p is None:return
 if p.poll() is None:
  p.terminate()
  try:p.wait(timeout=1)
  except subprocess.TimeoutExpired:p.kill();p.wait()
 p.stdin.close();p.stdout.close()
atexit.register(close)
def read(p,q):
 try:
  for line in p.stdout:q.put(line)
 finally:q.put(None)
def act(data):
 global proc,inbox
 with lock:
  if data.get('a')=='rooms' and (proc is None or proc.poll() is not None):return {'rooms':[]}
  try:
   if proc is None or proc.poll() is not None:
    close()
    node=shutil.which('node') or shutil.which('nodejs')
    if not node:raise RuntimeError('找不到 Node.js')
    env=os.environ.copy();env['NW_DATA_DIR']=str(Path(env.get('NW_DATA_DIR',str(ROOT/'nightwatch_integration'/'.private'))).resolve())
    proc=subprocess.Popen([node,str(ROOT/'nightwatch_integration'/'game'/'bridge.js')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf-8',cwd=ROOT,env=env)
    inbox=queue.Queue()
    threading.Thread(target=read,args=(proc,inbox),daemon=True).start()
   proc.stdin.write(json.dumps(data,ensure_ascii=False)+'\n');proc.stdin.flush()
   line=inbox.get(timeout=8)
   if not line:raise RuntimeError('無間警局程序已離線')
   return json.loads(line)
  except Exception:
   close()
   raise RuntimeError('無間警局服務暫時無法連線，請稍後再試。') from None

def proxy(handler,route):
 if route==BASE[:-1] and handler.command=='GET':
  handler.send_response(302);handler.send_header('Location',BASE+('?' + handler.path.partition('?')[2] if '?' in handler.path else ''));handler.send_header('Content-Length','0');handler.end_headers();return True
 if route!=BASE+'api' or handler.command!='POST':return False
 try:
  if handler.headers.get('Sec-Fetch-Site')=='cross-site' or handler.headers.get('Content-Type','').split(';')[0]!='application/json':
   raise request380.BadRequest('請求格式無效')
  data=request380.read(handler,8192,'a')
  result=act(data);status=200
 except request380.BadRequest as e:
  handler.close_connection=True;result={'error':str(e)};status=400
 except RuntimeError as e:
  result={'error':str(e)};status=503
 handler.send_json_rc13(status,json.dumps(result,ensure_ascii=False).encode());return True
