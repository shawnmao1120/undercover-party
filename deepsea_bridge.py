"""Bounded IPC for the isolated deep-sea beta rooms; no shared game state."""
import atexit, json, queue, shutil, subprocess, threading, time
from pathlib import Path
ROOT = Path(__file__).resolve().parent
lock = threading.Lock()
proc = None
inbox = None
QUEUE_WAIT = 0.4
RETRY_COOLDOWN = 2.0
retry_at = 0.0
def close():
    global proc
    p, proc = proc, None
    if p is None: return
    if p.poll() is None:
        p.terminate()
        try: p.wait(timeout=1)
        except subprocess.TimeoutExpired: p.kill(); p.wait()
    p.stdin.close(); p.stdout.close()
atexit.register(close)
def read(p, q):
    try:
        for line in p.stdout: q.put(line)
    finally: q.put(None)
def act(data):
    global proc, inbox, retry_at
    # Do not let a stalled game process accumulate blocked platform HTTP
    # threads. A rejected request has not been sent to the game engine.
    if not lock.acquire(timeout=QUEUE_WAIT):
        raise RuntimeError('深海尋寶連線繁忙，請稍後重新同步。')
    try:
        if time.monotonic() < retry_at:
            raise RuntimeError('深海尋寶服務正在恢復，請稍後重新同步。')
        try:
            if proc is None or proc.poll() is not None:
                close()
                node = shutil.which('node') or shutil.which('nodejs')
                if not node: raise RuntimeError('Node unavailable')
                proc = subprocess.Popen([node, str(ROOT/'deepsea'/'bridge.js')], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding='utf-8')
                inbox = queue.Queue()
                threading.Thread(target=read, args=(proc,inbox), daemon=True).start()
            proc.stdin.write(json.dumps(data, ensure_ascii=False)+'\n'); proc.stdin.flush()
            line = inbox.get(timeout=5)
            if not line: raise RuntimeError('Bridge terminated')
            return json.loads(line)
        except Exception:
            retry_at = time.monotonic() + RETRY_COOLDOWN
            close()
            raise RuntimeError('深海尋寶連線暫時中斷，請稍後重新連線。') from None
    finally:
        lock.release()
