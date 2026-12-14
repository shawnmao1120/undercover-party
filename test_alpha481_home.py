from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as s:
 b=s.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for width,height in [(1366,768),(390,844)]:
  p=b.new_page(viewport={'width':width,'height':height})
  p.set_content('<script>Object.defineProperty(window,"localStorage",{value:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}}});crypto.randomUUID=()=>"test-12345678901234567890";window.fetch=async()=>({json:async()=>({rooms:[],players:[],online:0})});</script>'+Path('index.html').read_text().replace('<script src="/chess.js?v=30348"></script>','<script>'+Path('chess.js').read_text()+'</script>'))
  for k in ['gomoku','go','xiangqi','chess','reversi']:
   p.evaluate('k=>chNetLobby(k)',k)
   assert not p.locator('.gameGallery').is_visible()
   p.get_by_role('button',name='首頁',exact=True).click()
   assert p.locator('.gameGallery').is_visible()
   assert p.locator('#gameType').input_value()=='undercover'
   print(width,k,'PASS')
  p.close()
 b.close()
