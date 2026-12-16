import os,tempfile
with tempfile.TemporaryDirectory() as d:
 os.environ['PARTY_CAREER_DB']=d+'/test.sqlite'
 import career
 v='12345678-1234-1234-1234-123456789012'
 for i,mode in enumerate(['human','mixed',None]):
  e={'match':str(i),'mode':mode,'players':[{'visitor':v,'role':'主公','outcome':'win' if i==0 else 'loss'}]}
  career.record_sgs(e);career.record_sgs(e)
 r=career.read(v)
 assert r['games']['sgs']['games']==3
 assert r['sgsModes']=={'human':{'games':1,'wins':1,'losses':0},'mixed':{'games':1,'wins':0,'losses':1},'legacy':{'games':1,'wins':0,'losses':1}},r
 print('mode separation, legacy, duplicate settlement: PASS')
