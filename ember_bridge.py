"""Isolated Ember Keep process. No listening TCP port or production DB access."""
import atexit,json,os,queue,subprocess,threading,shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parent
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
  try:
   if proc is None or proc.poll() is not None:
    close()
    node=shutil.which('node') or shutil.which('nodejs')
    if not node:raise RuntimeError('找不到 Node.js')
    proc=subprocess.Popen([node,str(ROOT/'ember-keep'/'bridge.js')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf-8')
    inbox=queue.Queue()
    threading.Thread(target=read,args=(proc,inbox),daemon=True).start()
   proc.stdin.write(json.dumps(data,ensure_ascii=False)+'\n');proc.stdin.flush()
   line=inbox.get(timeout=8)
   if not line:raise RuntimeError('燼堡程序已離線')
   return json.loads(line)
  except Exception:
   close()
   raise RuntimeError('燼堡服務暫時無法連線，請稍後再試。') from None
