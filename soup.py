import random,time,uuid,career
BANK=[
('生活','簡單','他每天按電梯到七樓，再走到十樓；下雨天卻直接到十樓。','他身高不夠，平常只能按到七樓，下雨時用雨傘按十樓。'),
('邏輯','簡單','兩個人下棋，各贏三局，沒有和局。','他們並不是互相下棋。'),
('趣味','簡單','她把一杯水倒在桌上，卻沒有弄濕桌子。','水已經結冰。'),
('懸疑','普通','店員看見客人留下空信封，立刻知道今天要提早關店。','空信封是兩人約定的停業通知暗號。'),
('生活','普通','他每天買兩份早餐，卻總是一個人吃完。','另一份是留到午餐吃的。'),
('恐怖','普通','夜裡牆上出現一張陌生的臉，天亮就消失。','窗外的廣告燈照出人臉形狀的影子。'),
('邏輯','困難','她收到一封沒有文字的信，卻知道朋友已經抵達。','信封上的郵戳來自約定的目的地。'),
('懸疑','困難','他看見鐘停在三點，反而確定自己沒有遲到。','那是展覽中固定指向三點的道具鐘，他看的是手機時間。'),
('趣味','普通','一個人帶著空箱子出門，回家時箱子更輕。','出門時箱子內有可拆卸的隔板，回家前取出了隔板。'),
('生活','簡單','她買了鞋卻從來沒有穿過，仍然很滿意。','鞋是送人的禮物。'),
('恐怖','困難','每晚門外都有腳步聲，打開門卻沒有任何人。','隔壁的錄音設備定時播放腳步聲作為音效測試。'),
('邏輯','普通','他把一張紙剪成兩半，卻得到三張紙。','原本是兩張重疊的紙，只剪開其中一張。'),
]
def save_career(r):
 s=r.get('soup')
 if not s or not s.get('_result') or s.get('_saved'):return
 try:
  roster=s['_roster']
  career.record('soup',roster,[s['_result']]*len(roster),match=s['_match'],roles=[q['role'] for q in roster])
  s['_saved']=True
 except Exception as exc:print('[SOUP career]',type(exc).__name__,flush=True)
def finish(r,msg,solved=False):
 if r['phase']!='soup':return
 s=r['soup'];s['_result']='solved' if solved else 'unsolved'
 r.update(phase='end',message=msg,deadline=0)
 save_career(r)
def update(r,now):
 if r['phase']=='soup' and now>=r['deadline']:finish(r,'時間到，公開答案')
 if r['phase']=='end':save_career(r)
def act(r,p,a,d,host):
 update(r,time.time()); s=r.get('soup'); pid=p['id']
 if a=='start':
  if not host or r['phase'] not in ('lobby','end') or len(r['players'])<2:raise ValueError('至少兩人，僅房主可開始')
  ids=[q['id'] for q in r['players']]; mode=d.get('mode'); prev=s.get('master') if s else r.get('_lastSoup15')
  master=random.choice(ids) if mode=='random' else ids[(ids.index(prev)+1)%len(ids)] if mode=='rotate' and prev in ids else d.get('master',ids[0]);
  if master not in ids:raise ValueError('主持人無效')
  question=str(d.get('question','')).strip()[:500]; answer=str(d.get('answer','')).strip()[:1500]
  if question or answer:
   if master!=pid or not question or not answer:raise ValueError('自訂題目須由房主擔任主持人並填寫題目及答案')
  else:
   pool=[x for x in BANK if d.get('category','全部') in ('全部',x[0]) and d.get('difficulty','全部') in ('全部',x[1]) and x[2] not in r['used']]
   if not pool:raise ValueError('此分類題庫已用完，請切換分類或新建房間')
   _,_,question,answer=random.choice(pool);r['used'].append(question)
  s=dict(master=master,question=question,answer=answer,log=[],_match=uuid.uuid4().hex,_roster=[dict(visitor=q.get('visitor'),bot=q.get('bot',False),spectator=q.get('spectator',False),role='host' if q['id']==master else 'solver') for q in r['players']]);r.update(soup=s,phase='soup',message='推理開始',deadline=time.time()+max(60,min(3600,int(d.get('seconds',600)))))
 elif a.startswith('soup_'):
  if r['phase']!='soup' or not s:raise ValueError('本局尚未開始或已結束')
  if a=='soup_ask':
   if pid==s['master']:raise ValueError('主持人不能提問')
   t=str(d.get('text','')).strip()[:300]
   if not t or len(s['log'])>=200:raise ValueError('問題空白或紀錄已滿')
   s['log'].append(dict(name=p['name'],text=t,reply=None))
  else:
   if pid!=s['master']:raise ValueError('僅主持人可以回答')
   if a=='soup_reply':
    i=int(d.get('index',-1));reply=d.get('reply');
    if not 0<=i<len(s['log']) or reply not in ('是','不是','不重要') or s['log'][i]['reply'] is not None:raise ValueError('回答無效')
    s['log'][i]['reply']=reply
   elif a=='soup_hint':
    t=str(d.get('text','')).strip()[:300]
    if not t or len(s['log'])>=200:raise ValueError('提示空白或紀錄已滿')
    s['log'].append(dict(name='主持人提示',text=t,reply='提示'))
   elif a=='soup_finish':finish(r,'推理成功！' if d.get('solved') is True else '主持人公開答案',d.get('solved') is True)
 out=dict(game='soup',phase=r['phase'],name=r['name'],message=r['message'],deadline=r['deadline'],host=host,me=pid,players=[dict(id=q['id'],name=q['name'],avatar=q['avatar'],online=time.time()-q['seen']<12,bot=q.get('bot',False),wins=q['wins'],games=q['games']) for q in r['players']])
 if s:out['soup']={k:v for k,v in s.items() if not k.startswith('_') and (k!='answer' or pid==s['master'] or r['phase']=='end')}
 return out
