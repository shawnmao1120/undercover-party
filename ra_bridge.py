import subprocess,json,os,threading,time,career,queue,atexit,check_sgs
lock=threading.Lock()
proc=None
responses=None
TIMEOUT=6
retry_at=0
_retire_lock377=threading.Lock()
_retire377={}
def schedule_retire377(sessions):
 # Called under the core lock; this is only an in-memory enqueue, never I/O.
 if not sessions:return
 item=next(iter(sessions.values()),None)
 if not item:return
 code=item.get('code');token=item.get('token')
 if not isinstance(code,str) or not isinstance(token,str):return
 with _retire_lock377:
  _retire377[code]=token
  # Safety bound; the Node engine also retains its pre-existing idle TTL.
  while len(_retire377)>4096:_retire377.pop(next(iter(_retire377)))

def _reader(child,inbox):
 try:
  for line in child.stdout:inbox.put(line)
 finally:inbox.put(None)

def close():
 global proc
 child,proc=proc,None
 if child is None:return
 if child.poll() is None:
  child.terminate()
  try:child.wait(timeout=.8)
  except subprocess.TimeoutExpired:child.kill();child.wait()
 child.stdin.close();child.stdout.close()

atexit.register(close)

def act(d):
 global proc,responses,retry_at
 with lock:
  if time.monotonic()<retry_at:raise RuntimeError('太陽神服務重新連線中，請稍後再試')
  try:
   if proc is None or proc.poll() is not None:
    close()
    proc=subprocess.Popen([check_sgs.node_runtime(),os.path.join(os.path.dirname(__file__),'ra_bridge.js')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf-8')
    responses=queue.Queue()
    threading.Thread(target=_reader,args=(proc,responses),daemon=True).start()
   proc.stdin.write(json.dumps({'public':d},ensure_ascii=False)+'\n');proc.stdin.flush()
   line=responses.get(timeout=TIMEOUT)
   if not line:raise RuntimeError('太陽神服務已中斷')
   out=json.loads(line)
   if not isinstance(out,dict):raise RuntimeError('太陽神服務回應異常')
  except Exception as exc:
   close();retry_at=time.monotonic()+2
   print('[RA]',type(exc).__name__,flush=True)
   raise RuntimeError('太陽神服務逾時或中斷，正在重新連線') from None
  result=out.pop('result',None)
  if result:
   try:
    career.record('ra',result['players'],[p['outcome'] for p in result['players']],match=result['match'])
   except Exception:
    out['careerWarning']='戰績暫未儲存，將於下次同步重試'
  return out


def maintenance377():
 # Must never wait for a busy live game or block the core clock thread.
 if not lock.acquire(blocking=False):return
 try:
  with _retire_lock377:batch=list(_retire377.items())[:32]
  if not batch:return
  if proc is None or proc.poll() is not None:
   # No old engine state can survive a stopped subprocess.
   with _retire_lock377:
    for code,token in batch:
     if _retire377.get(code)==token:_retire377.pop(code,None)
   return
  try:
   proc.stdin.write(json.dumps({'retire':[{'code':c,'token':t} for c,t in batch]})+'\n');proc.stdin.flush()
   # Fire-and-forget: the Node bridge emits no response to this envelope.
   # A maintenance failure does not terminate any live games.
  except Exception as exc:
   print('[RA maintenance]',type(exc).__name__,flush=True)
   return
  with _retire_lock377:
   for code,token in batch:
    if _retire377.get(code)==token:_retire377.pop(code,None)
 finally:lock.release()
