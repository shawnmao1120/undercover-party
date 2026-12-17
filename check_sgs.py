"""Run before deployment: python check_sgs.py"""
from pathlib import Path
import shutil, subprocess
ROOT=Path(__file__).resolve().parent
def check():
    for f in ('bridge.js','server.js','core.js','index.html','art.js','practice.html'):
        if not (ROOT/'sgs'/f).is_file():
            raise RuntimeError('缺少 sgs/'+f+'，請把完整 sgs 資料夾放在 server.py 旁。')
    return node_runtime()

def node_runtime():
    node=shutil.which('node') or shutil.which('nodejs')
    if not node:
        raise RuntimeError('找不到 Node.js，請檢查部署環境。')
    try:
        version=subprocess.check_output([node,'--version'],text=True,timeout=6).strip()
        major=int(version.lstrip('v').split('.')[0])
    except (OSError,ValueError,subprocess.SubprocessError):
        raise RuntimeError('無法執行 Node.js，請查看 Render Logs。') from None
    if major<18:
        raise RuntimeError('遊戲服務需要 Node.js 18 以上，目前為 '+version)
    return node
if __name__=='__main__':
    import sgs_bridge
    print('Checking SGS runtime:',check(),flush=True)
    try:
        def act(a,**d):
            r=sgs_bridge.act(dict(action=a,**d))
            if 'error' in r: raise RuntimeError(r['error'])
            return r
        act('list')
        r=act('create',name='預檢',roomName='00',capacity=8)
        auth=dict(code=r['code'],secret=r['secret'])
        r=act('fillBots',**auth)
        if len(r['players'])!=8: raise RuntimeError('電腦補位失敗')
        if not next(p for p in r['players'] if p['id']==r['me'])['ready']:act('ready',**auth)
        if not act('start',**auth)['started']:raise RuntimeError('未進入選將')
        print('SGS OK: list / create / fillBots / ready / start',flush=True)
    finally:sgs_bridge.close()
