from pathlib import Path
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for n in [int(x) for x in os.environ.get("SGS_SEATS","4,5,6,7,8").split(",")]:
  page=b.new_page(); errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
  page.set_content(Path('practice.html').read_text()); page.evaluate('''() => { later=f=>{let e=epoch;setTimeout(()=>{if(e===epoch&&!winner)try{f()}catch(err){reportGameError(err)}},0)}; $('n').value=String(%d); $('aiDifficulty').value='hard'; start(); selectGeneral(generalOffers[0]); confirmGeneral(); }'''%n)
  for step in range(2000):
   state=page.evaluate('''() => {if(winner)return {winner}; if(document.getElementById('gameError'))return {error:document.getElementById('gameError').textContent}; if(choiceBox.open){choiceBox.querySelector('button').click();return {phase}} if(turn===0&&phase==='play'){end();return {phase}} if(turn===0&&phase==='discard'){play(0);return {phase}} if(['dodge','rescue','trickResponse'].includes(phase)){respond(false);return {phase}} return {phase,turn}}''')
   if 'winner' in state or 'error' in state or errors: break
   page.wait_for_timeout(10)
  print(n,step,state,errors,flush=True); page.close(); assert "winner" in state and not errors, (n,state,errors)
 b.close()
