from playwright.sync_api import sync_playwright,expect
from pathlib import Path
from tempfile import TemporaryDirectory
import os,subprocess,json,time


with TemporaryDirectory() as work,sync_playwright() as pw:
 r,w=os.pipe()
 server=subprocess.Popen(['node','dist/portable.cjs'],env=dict(os.environ,BB_PI='1',BB_TEST='1',BB_PORT='19547',BB_DATA=work,NODE_CHANNEL_FD=str(w),NODE_CHANNEL_SERIALIZATION_MODE='json'),pass_fds=(w,),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 os.close(w)
 try:
  addr=json.loads(os.fdopen(r).readline())
  browser=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--no-sandbox'])
  pages=[browser.new_context(viewport={'width':640,'height':480},locale='hi-IN').new_page() for i in range(1)]
  for page in pages:
   page.set_default_timeout(5000)
   page.goto(addr)
   page.locator('#desk').wait_for()
   assert page.locator('#lang').input_value()=='English'
   # 1280 x 960 at 200% zoom has a 640 x 480 CSS viewport.
   welcome=page.locator('#piWelcome')
   expect(welcome).to_be_visible()
   expect(welcome.locator('li')).to_have_count(3)
   assert welcome.evaluate('(el)=>el.scrollWidth<=el.clientWidth')
   summary=welcome.locator('summary')
   summary.focus()
   expect(summary).to_be_focused()
   page.keyboard.press('Enter')
   expect(welcome.locator('ol')).to_be_hidden()
   page.keyboard.press('Enter')
   expect(welcome.locator('ol')).to_be_visible()
  browser.close()
 finally:server.terminate();server.wait()
