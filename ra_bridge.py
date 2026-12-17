import subprocess,json,os,threading,time,career,queue,atexit,check_sgs
lock=threading.Lock()
proc=None
responses=None
TIMEOUT=6
retry_at=0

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
   proc.stdin.write(json.dumps(d,ensure_ascii=False)+'\n');proc.stdin.flush()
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
