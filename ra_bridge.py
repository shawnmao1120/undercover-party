import subprocess,json,os,threading
lock=threading.Lock()
proc=None
def act(d):
 global proc
 with lock:
  if proc is None or proc.poll() is not None:
   proc=subprocess.Popen(["node",os.path.join(os.path.dirname(__file__),"ra_bridge.js")],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding="utf-8")
  proc.stdin.write(json.dumps(d,ensure_ascii=False)+"\n");proc.stdin.flush()
  line=proc.stdout.readline()
  if not line: raise RuntimeError("Ra server unavailable")
  return json.loads(line)
