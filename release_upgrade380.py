"""Isolated real-process upgrade and rollback rehearsal (previous -> V3.8.0 -> previous).
Usage: python release_upgrade380.py /path/to/complete/previous/project
This script creates disposable data only, and never uses production DB paths.
"""
import argparse, contextlib, json, os, pathlib, signal, socket, subprocess, sys, tempfile, time, urllib.request, urllib.error, uuid

ROOT=pathlib.Path(__file__).resolve().parent
def run(previous,previous_version):
    previous=pathlib.Path(previous).resolve()
    if previous==ROOT or not (previous/'server.py').is_file():raise ValueError('需要獨立的完整上一版本專案')
    with tempfile.TemporaryDirectory(prefix='pw380-upgrade-') as td:
        tmp=pathlib.Path(td)
        with socket.socket() as probe:
            probe.bind(('127.0.0.1',0));port=probe.getsockname()[1]
        base=f'http://127.0.0.1:{port}'
        env=dict(os.environ,PORT=str(port),PARTY_CAREER_DB=str(tmp/'career.sqlite3'),RANK_DB=str(tmp/'ranked.sqlite3'),PYTHONDONTWRITEBYTECODE='1')
        def command(cwd,*args):
            return subprocess.run([sys.executable,*args],cwd=cwd,env=env,check=True,capture_output=True,text=True).stdout
        def stop(p):
            if p.poll() is not None:return
            if os.name=='posix':
                os.killpg(p.pid,signal.SIGTERM)
            else:p.terminate()
            try:p.wait(timeout=10)
            except subprocess.TimeoutExpired:
                if os.name=='posix':os.killpg(p.pid,signal.SIGKILL)
                else:p.kill()
                p.wait(timeout=10)
        @contextlib.contextmanager
        def launch(cwd,expected):
            with open(tmp/'server.log','a',encoding='utf-8') as log:
                p=subprocess.Popen([sys.executable,'server.py'],cwd=cwd,env=env,stdout=log,stderr=log,start_new_session=os.name=='posix')
                try:
                    for _ in range(120):
                        try:
                            with urllib.request.urlopen(base+'/healthz',timeout=1) as r:
                                status=json.load(r);instance=r.headers['X-Party-Instance']
                            break
                        except OSError:
                            if p.poll() is not None:raise RuntimeError('測試服務提前結束')
                            time.sleep(.1)
                    else:raise RuntimeError('測試服務啟動逾時')
                    assert status['version']==expected,(status['version'],expected)
                    yield instance
                finally:stop(p)
        def req(v,a,**kw):
            body=json.dumps(dict(visitor=v,action=a,**kw)).encode()
            with urllib.request.urlopen(base+'/api',body,timeout=15) as r:out=json.load(r)
            assert 'error' not in out,a
            return out
        def reject(v,a,**kw):
            try:req(v,a,**kw)
            except urllib.error.HTTPError as e:
                assert e.code==400 and json.load(e)['error'];return
            raise AssertionError(a+' should fail')
        owner,friend,stranger=[str(uuid.uuid4()) for _ in range(3)]
        names={owner:'RC1 Owner',friend:'RC1 Friend',stranger:'RC1 Stranger'}
        def register():
            return {v:next(q['id'] for q in req(v,'list',name=n,avatar='pw8f3')['roster'] if q['self']) for v,n in names.items()}
        def game():
            x=req(owner,'create',game='gomoku',name=names[owner],roomName='Upgrade fixture')
            y=req(friend,'join',game='gomoku',code=x['code'],name=names[friend])
            xa=dict(code=x['code'],token=x['token']);ya=dict(code=x['code'],token=y['token'])
            req(owner,'ch_ready',**xa);req(friend,'ch_ready',**ya);req(owner,'start',**xa)
            req(friend,'ch_resign',**ya);req(owner,'close_room',**xa)
        def data():
            return {a:req(owner,a) for a in ('career','profile_get','profile_card_settings','profile_achievements','profile_cosmetics')}
        def check_friends(ids):
            assert any(f['id']==ids[friend] for f in req(owner,'social_list')['friends'])
            p=req(friend,'profile_card',target=ids[owner])
            assert p['title']=='初航旅人' and p['cosmetics']['theme']=='voyage' and p['card']['bio']=='RC1 升級資料'
            assert p['stats']['wins']>=1 and p['avatar']=='pw8f3'
            reject(stranger,'profile_card',target=ids[owner])
        # Build old ranked records through the old local implementation; this
        # retired feature is not reopened over HTTP.
        command(previous,'-c',"import ranked; ranked.action('rank_register',{'username':'RC1 fixture','password':'test-only-12345'}, {},0); import contextlib; c=ranked.db(); uid=c.execute('SELECT id FROM users').fetchone()[0]; c.execute('INSERT INTO scores(uid,game,rp,wins,games,streak,peak) VALUES(?,?,?,?,?,?,?)',(uid,'gomoku',175,7,9,1,200));c.commit();c.close()")
        with launch(previous,previous_version) as first:
            ids=register();game()
            req(owner,'social_request',target=ids[friend]);req(friend,'social_accept',target=ids[owner])
            req(owner,'profile_save',settings=dict(friendRequests='none',privateMessages='friends',roomInvites='friends',statsVisibility='friends'))
            req(owner,'profile_card_save',card=dict(bio='RC1 升級資料',favorite='gomoku',visibility='friends',revision=0))
            req(owner,'profile_title_save',settings=dict(title='first',visibility='friends',revision=0))
            req(owner,'profile_cosmetics_save',settings=dict(theme='voyage',badges=['first'],visibility='friends',revision=0))
            req(owner,'chat_block',target=ids[stranger]);check_friends(ids)
            baseline=data()
            for label in ('career','ranked'):
                command(previous,'storage121.py','--database',label,'backup',str(tmp/(label+'-before.sqlite3')))
                command(ROOT,'storage121.py','--database',label,'verify',str(tmp/(label+'-before.sqlite3')))
            x=req(owner,'create',game='gomoku',name=names[owner],roomName='Restart fixture')
            auth=dict(code=x['code'],token=x['token'])
        with launch(ROOT,'V3.8.0') as second:
            assert second!=first
            reject(owner,'state',**auth)
            assert register()==ids
            assert data()==baseline
            check_friends(ids);game()
            after=data()
            assert after['career']['games']['gomoku']['games']==2
            assert after['profile_cosmetics']==baseline['profile_cosmetics']
            assert after['profile_card_settings']==baseline['profile_card_settings']
            assert after['profile_get']==baseline['profile_get']
            print(f'PASS real {previous_version} -> V3.8.0 restart: identity, avatar, friends, block, privacy, career, card, title and earned cosmetics preserved; old room rejected; new completed game saved',flush=True)
        with launch(previous,previous_version) as third:
            assert third not in (first,second)
            assert register()==ids
            assert data()==after
            check_friends(ids)
        import sqlite3
        with contextlib.closing(sqlite3.connect(tmp/'ranked.sqlite3')) as new,contextlib.closing(sqlite3.connect(tmp/'ranked-before.sqlite3')) as old:
            for table in ('users','scores','results'):
                assert new.execute('SELECT * FROM '+table).fetchall()==old.execute('SELECT * FROM '+table).fetchall()
        for label in ('career','ranked'):
            command(ROOT,'storage121.py','--database',label,'verify',str(tmp/(label+'.sqlite3')))
        print(f'PASS real rollback rehearsal: {previous_version} reads new V3.8.0 career result, preserves customization/friends/privacy and retired ranked data; both backups and DB integrity verified',flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('previous');p.add_argument('--previous-version',choices=('V3.7.11','V3.8.0 RC1','V3.8.0 RC2','V3.8.0 RC2.1','V3.8.0 RC2.2'),default='V3.8.0 RC2.2');args=p.parse_args();run(args.previous,args.previous_version)
