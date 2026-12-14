import random,json,os
from bots import LEVELS
import soup
# Descriptions use only the player's own word and public speech.
CLUES={'西瓜':['夏天很常見','水分很多','通常切開分享'],'哈密瓜':['有香氣','通常切開分享','夏天很常見'],'奶茶':['可以冰飲','飲料店常見','口感很重要'],'咖啡':['可以冰飲','飲料店常見','香氣很重要'],'貓咪':['常見的寵物','有自己的個性','需要照顧'],'狗狗':['常見的寵物','需要照顧','很有活力']}
CLUES.update(json.load(open(os.path.join(os.path.dirname(__file__),"clues.json"),encoding="utf-8")))
GEN=['這個在日常生活中並不陌生。','不同人對它的印象可能不同。','它有一些容易辨認的特徵。','我覺得要看使用或接觸的情境。']
def undercover_tick(r,now,advance,settle):
 if now<r.get('_bot_next',0):return
 phase=r['phase']; ps=r['players']; move=False
 if phase=='speak':
  p=next(q for q in ps if q['id']==r['order'][r['turn']])
  if p.get('bot'):
   options=CLUES.get(p['word'],GEN); history=[x['text'] for x in r['history'] if x['text']];skill=LEVELS.index(p['level'])
   if not p['word'] and history and skill:options=[x for x in history if len(x)>4] or GEN
   advance(r,random.choice(options));move=True
 elif phase=='vote':
  for p in ps:
   if p.get('bot') and p['id'] in r['targets'] and p['id'] not in r['votes']:
    candidates=[q for q in ps if q['id'] in r['targets'] and q is not p]; skill=LEVELS.index(p['level']); clues=CLUES.get(p['word'],[])
    def score(q):
     lines=[x['text'] for x in r['history'] if x['name']==q['name']];return random.random()+(skill*.3 if not any(c in lines for c in clues) else 0)
    r['votes'][p['id']]=max(candidates,key=score)['id'];move=True
    if len(r['votes'])==len(r['targets']):settle(r)
    break
 elif phase=='rest':
  for p in ps:
   if p.get('bot'):p['ready']=True
 if move:r['_bot_next']=now+random.uniform(1.2,2.5)
# Curated yes/no questions; unmatched questions are explicitly unsupported, not guessed.
QA=[('身高|太矮|不夠高','雨傘','電梯'),('不是互相|不同對手','對手','下棋'),('冰|結凍','固體','水'),('暗號|約定','停業','信封'),('午餐|中午','早餐','食物'),('影子|廣告燈','光線','窗'),('郵戳|目的地','信封','朋友'),('道具|展覽','手機','時間'),('隔板|拆卸','箱子','重量'),('禮物|送人','鞋','別人'),('錄音|音效','設備','聲音'),('重疊|兩張','紙','剪')]
def soup_tick(r,now):
 if r['phase']!='soup' or now<r.get('_bot_next',0):return
 s=r['soup']; ps=r['players']; master=next(q for q in ps if q['id']==s['master']); idx=next((i for i,x in enumerate(soup.BANK) if x[2]==s['question']),None)
 if master.get('bot') and idx is not None:
  for q in s['log']:
   if q['reply'] is None:
    t=q['text']; keys,related,_=QA[idx]; hits=any(k in t for k in keys.split('|')); neg=any(k in t for k in ['不是','沒有','無關']); q['reply']=('不是' if neg else '是') if hits else ('是' if related in t and not neg else '不重要');
    if hits and t.startswith('猜測：') and not neg:soup.finish(r,'推理成功！')
    r['_bot_next']=now+2;return
 for p in ps:
  if not p.get('bot') or p is master:continue
  # Guessers see only public prompt and previous replies, never the answer.
  questions=['這件事與人物的職業有關嗎？','是否有人刻意安排？','是否與物品的用途有關？','是否與時間有關？','是否存在誤會？','是否與環境有關？','是否與其他人有關？','是否與物品的形狀有關？']
  used={q['text'] for q in s['log']}; choices=[q for q in questions if q not in used]
  if choices and not any(q['reply'] is None for q in s['log']):
   s['log'].append(dict(name=p['name'],text=random.choice(choices),reply=None));r['_bot_next']=now+5;return
