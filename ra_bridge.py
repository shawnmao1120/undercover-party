import subprocess,json,os,threading,time,career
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
  out=json.loads(line)
  result=out.pop('result',None)
  if result:
   try:
    with career.connect() as c:
     c.executemany('INSERT OR IGNORE INTO results VALUES (?,?,?,?,?)',[(result['match'],p['visitor'],'ra',p['outcome'],int(time.time())) for p in result['players'] if career.valid(p.get('visitor'))])
   except Exception:
    out['careerWarning']='戰績暫未儲存，將於下次同步重試'
  return out
