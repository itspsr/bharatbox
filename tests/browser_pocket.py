from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for width in [360,768,1440,1920]:
  page=b.new_page(viewport={'width':width,'height':850})
  page.goto(Path('/docs/pocket-demo.html').resolve().as_uri())
  assert page.locator('.file').count()==2
  page.set_input_files('#files',[{'name':'photo.jpg','mimeType':'image/jpeg','buffer':b'123'},{'name':'notes.txt','mimeType':'text/plain','buffer':b'xyz'}])
  assert page.locator('.file').count()==4
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.fill('#query','photo')
  assert page.locator('.file').count()==1
  page.get_by_text('Preview').click(timeout=5000)
  assert page.locator('dialog').is_visible()
  page.click('#close')
  with page.expect_download(timeout=5000) as d:page.get_by_text('Download').click()
  assert d.value.path().read_bytes()==b'123'
  page.reload()
  assert page.locator('.file').count()==2
  print(width,'ok')
 b.close()
