import career, check_sgs, time
import json, os, subprocess, threading, atexit, queue, secrets
lock=threading.Lock()
presence={}
proc=None
responses=None
TIMEOUT=15
retry_at=0
last_error=""
generation121=None
ack=[]
idle_since377=None
last_exchange377=0
pending377=0
IDLE_ENGINE377=16*60

def _read(child, inbox):
 try:
  for line in child.stdout: inbox.put(line)
 finally: inbox.put(None)

def close():
 global proc,presence,idle_since377,pending377
 presence={};idle_since377=None;pending377=0
 child,proc=proc,None
 if child is not None:
  if child.poll() is None:
   child.terminate()
   try: child.wait(timeout=1)
   except subprocess.TimeoutExpired: child.kill(); child.wait()
  child.stdin.close(); child.stdout.close()
atexit.register(close)

def act(data):
 with lock:
  if time.monotonic()<retry_at:raise RuntimeError(last_error)
  if isinstance(data,dict) and data.get('action')=='list' and not presence and not pending377 and (proc is None or (proc.poll() is None and idle_since377 is not None)):
   return {'rooms':[]}
  return _act_locked377(data)

def _act_locked377(data):
 global presence,proc,responses,ack,retry_at,last_error,generation121,idle_since377,last_exchange377,pending377
 if time.monotonic()<retry_at:raise RuntimeError(last_error)
 try:
  if proc is None or proc.poll() is not None:
   close()
   proc=subprocess.Popen([check_sgs.check(),os.path.join(os.path.dirname(__file__),'sgs','bridge.js')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf-8')
   generation121=secrets.token_hex(12)
   responses=queue.Queue()
   threading.Thread(target=_read,args=(proc,responses),daemon=True).start()
  proc.stdin.write(json.dumps({"data":data,"ack":ack},ensure_ascii=False)+'\n');proc.stdin.flush()
  line=responses.get(timeout=TIMEOUT)
  if not line: raise RuntimeError('三國殺程序意外結束，請查看 Render Logs 的 Node.js 錯誤。')
  packet=json.loads(line)
  presence={entry['code']:entry for entry in packet.get('presence',[])}
  last_exchange377=time.monotonic();pending377=len(packet['settlements'])
  if presence or pending377:idle_since377=None
  elif idle_since377 is None:idle_since377=last_exchange377
  ack=[]
  for event in packet["settlements"]:
   try:
    career.record_sgs(event);ack.append(event["match"])
   except Exception as e: print("SGS career write failed:",type(e).__name__,flush=True)
  return packet["result"]
 except Exception as exc:
  last_error=(str(exc) if isinstance(exc,RuntimeError) else '三國殺服務回應逾時，請稍後再試。' if isinstance(exc,queue.Empty) else '三國殺服務異常，請查看 Render Logs。')
  print('[SGS]',type(exc).__name__,last_error,flush=True)
  retry_at=time.monotonic()+5
  close()
  raise RuntimeError(last_error) from None


def maintenance377():
 if not lock.acquire(blocking=False):return
 try:
  if proc is None:return
  now=time.monotonic()
  if proc.poll() is not None:
   # Report unexpected termination through the normal next-request path.
   return
  if not presence and not pending377 and idle_since377 is not None and now-idle_since377>=IDLE_ENGINE377:
   close()
  elif not presence and pending377 and now-last_exchange377>=60 and now>=retry_at:
   # Only retry settlement messages when the last verified snapshot is empty.
   # Never introduce a background timeout/restart for a live room.
   try:_act_locked377({'action':'list'})
   except RuntimeError:pass
 finally:lock.release()
