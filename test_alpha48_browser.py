from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as s:
 b=s.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);
 for width,height in [(1366,768),(1920,1080),(390,844)]:
  p=b.new_page(viewport={'width':width,'height':height});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.set_content('<script>Object.defineProperty(window,"localStorage",{value:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}}});crypto.randomUUID=()=>"test-12345678901234567890";window.fetch=async()=>({json:async()=>({rooms:[],players:[],online:0})});</script>'+Path('index.html').read_text().replace('<script src="/chess.js?v=30348"></script>','<script>'+Path('chess.js').read_text()+'</script>'))
  for k,n in [('gomoku',15),('go',9),('xiangqi',9),('chess',8),('reversi',8)]:
   r=dict(game=k,code='305387',me='a',host=True,phase='lobby',rev=1,players=[dict(id='a',name='玩家一',ready=True,online=True,wins=1,games=1),dict(id='b',name='玩家二',ready=False,online=True,wins=0,games=1)],board=[],history=[])
   p.evaluate('r=>{document.getElementById("chessHall").hidden=true;chNetRender(r)}',r)
   print(p.locator("#chessHall").get_attribute("class"),p.locator(".chReadyCard").count(),p.locator(".chessLayout").is_visible(),errors);assert p.locator('.chReadyCard').count()==2 and not p.locator('.chessLayout').is_visible();assert p.locator('.chReadyCard.ready').evaluate('(e)=>getComputedStyle(e).borderTopColor')=='rgb(34, 197, 94)';assert p.locator('.chReadyLaunch').is_disabled()
   if k=='gomoku':p.screenshot(path=f'/mnt/data/alpha48_wait_{width}.png',full_page=False)
   r['players'][1]['ready']=True;p.evaluate('r=>chNetRender(r)',r);assert p.locator('.chReadyLaunch').is_enabled()
   r.update(phase='playing',rev=2,board=[0]*(n*(10 if k=='xiangqi' else n)),w=n,h=10 if k=='xiangqi' else n,turn=1,clock=[582,575],minutes=10,passes=0,lastmove=-1,result='');p.evaluate('r=>chNetRender(r)',r);assert p.locator('.chessLayout').is_visible()
   assert p.locator('.chSideSeat').count()==2;assert p.locator('.turnNow').count()==1;assert p.locator('.chBigClock').count()==2;
   rect=p.locator('#chessBoard').bounding_box();assert rect['y']+rect['height']<=height, (width,k,rect)
   if k=='gomoku':p.screenshot(path=f'/mnt/data/alpha48_{width}.png',full_page=False)
   r.update(phase='end',rev=3,result='先手獲勝');r['players'][0]['wins']=2;r['players'][0]['games']=2;r['players'][1]['games']=2
   p.evaluate('r=>chNetRender(r)',r);assert p.locator('#chResult').is_visible();assert p.locator('#chResult h2').inner_text()=='恭喜獲勝';p.get_by_role('button',name='跳過動畫').click();assert not p.locator('#chResult').evaluate('e=>e.classList.contains("motion")');
   if k=='gomoku':p.screenshot(path=f'/mnt/data/alpha48_result_{width}.png')
   p.get_by_role('button',name='查看棋盤').click();assert p.locator('#chessBoard').is_visible();p.evaluate('r=>chNetRender(r)',r);assert not p.locator('#chResult').count();assert p.locator('#chessBoard').is_visible()
   print(width,k,'PASS')
  print('errors',errors);assert not errors;p.close()
 b.close()
