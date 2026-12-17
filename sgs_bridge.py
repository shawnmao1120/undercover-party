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

def _read(child, inbox):
 try:
  for line in child.stdout: inbox.put(line)
 finally: inbox.put(None)

def close():
 global proc,presence
 presence={}
 child,proc=proc,None
 if child is not None:
  if child.poll() is None:
   child.terminate()
   try: child.wait(timeout=1)
   except subprocess.TimeoutExpired: child.kill(); child.wait()
  child.stdin.close(); child.stdout.close()
atexit.register(close)

def act(data):
 global presence,proc,responses,ack,retry_at,last_error,generation121
 with lock:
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
