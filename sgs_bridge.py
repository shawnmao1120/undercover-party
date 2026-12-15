import career
import json, os, subprocess, threading, atexit, queue
lock=threading.Lock()
proc=None
responses=None
TIMEOUT=8
ack=[]

def _read(child, inbox):
 try:
  for line in child.stdout: inbox.put(line)
 finally: inbox.put(None)

def close():
 global proc
 child,proc=proc,None
 if child is not None:
  if child.poll() is None:
   child.terminate()
   try: child.wait(timeout=1)
   except subprocess.TimeoutExpired: child.kill(); child.wait()
  child.stdin.close(); child.stdout.close()
atexit.register(close)

def act(data):
 global proc,responses,ack
 with lock:
  try:
   if proc is None or proc.poll() is not None:
    close()
    proc=subprocess.Popen(['node',os.path.join(os.path.dirname(__file__),'sgs','bridge.js')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf-8')
    responses=queue.Queue()
    threading.Thread(target=_read,args=(proc,responses),daemon=True).start()
   proc.stdin.write(json.dumps({"data":data,"ack":ack},ensure_ascii=False)+'\n');proc.stdin.flush()
   line=responses.get(timeout=TIMEOUT)
   if not line: raise RuntimeError('三國殺服務暫時無法使用')
   packet=json.loads(line)
   ack=[]
   for event in packet["settlements"]:
    try:
     career.record_sgs(event);ack.append(event["match"])
    except Exception as e: print("SGS career write failed:",type(e).__name__,flush=True)
   return packet["result"]
  except Exception:
   close()
   raise RuntimeError('三國殺服務暫時無法使用，請重新連線') from None
