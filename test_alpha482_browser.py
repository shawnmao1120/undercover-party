from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as s:
 b=s.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width,height in [(1366,768),(1920,1080),(390,844)]:
  p=b.new_page(viewport={'width':width,'height':height});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.set_content('<script>Object.defineProperty(window,"localStorage",{value:{getItem:k=>k==="partyName"?"測試玩家":null,setItem:()=>{},removeItem:()=>{}}});crypto.randomUUID=()=>"test-12345678901234567890";window.fetch=async()=>({json:async()=>({rooms:[],roster:[],online:1})});</script>'+Path('index.html').read_text().replace('<script src="/chess.js?v=30348"></script>','<script>'+Path('chess.js').read_text()+'</script>'))
  p.wait_for_timeout(400)
  assert p.locator('#profileTop').is_visible();assert p.locator('#profileName').inner_text()=='測試玩家'
  assert p.locator('.gameCard').count()==3 and p.locator('.chessGallery button').count()==5
  print(width,'last cover bottom',p.locator('.chessGallery').bounding_box()['y']+p.locator('.chessGallery').bounding_box()['height'],'errors',errors)
  p.screenshot(path=f'/mnt/data/alpha482_{width}.png',full_page=width==390)
  p.get_by_role('button',name='編輯資料／設定').click();p.locator('#name').fill('新版玩家');p.locator('#avatarPicker summary').click();assert p.locator('#avatarOptions button').first.is_visible();p.screenshot(path=f'/mnt/data/alpha482_profile_{width}.png');p.get_by_role('button',name='完成並儲存').click();assert p.locator('#profileName').inner_text()=='新版玩家'
  for k in ['gomoku','go','xiangqi','chess','reversi']:
   p.evaluate('k=>chNetLobby(k)',k);assert not p.locator('.gameGallery').is_visible();assert p.locator('#profileTop').is_visible();p.evaluate('goPartyHome()');assert p.locator('.gameGallery').is_visible()
  assert not errors,errors
  p.close()
 b.close()
