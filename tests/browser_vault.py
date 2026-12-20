"""Run after npm ci with Playwright Chromium available."""
import os, subprocess
from playwright.sync_api import sync_playwright

source = subprocess.check_output(['node_modules/.bin/esbuild','apps/web/app/vault-crypto.ts','--bundle','--global-name=Vault'],text=True)
with sync_playwright() as driver:
    browser=driver.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--enable-precise-memory-info'])
    page=browser.new_page()
    page.route('http://localhost/**', lambda route: route.fulfill(content_type='text/html',body='<title>Vault test</title>'))
    page.goto('http://localhost/')
    page.add_script_tag(content=source)
    print(page.evaluate("""async () => {
      const auth={password:crypto.randomUUID(),recovery:Vault.newRecoveryKey()}
      const block=new Uint8Array(4194304)
      const file=new File(Array(32).fill(block),'test.bin')
      let peak=0
      const sample=()=>{peak=Math.max(peak,performance.memory.usedJSHeapSize)}
      const timer=setInterval(sample,20)
      const encrypted=await Vault.stageVault(file,auth,auth)
      const output=await Vault.stageVault(encrypted.file,{recovery:auth.recovery})
      if(output.file.size!==file.size||output.file.name!==file.name)throw Error('Size or name changed')
      for(let i=0;i<file.size;i+=block.length){
        const part=new Uint8Array(await output.file.slice(i,i+block.length).arrayBuffer())
        if(part.some(x=>x!==0))throw Error('Data changed')
        sample()
      }
      clearInterval(timer)
      await encrypted.remove();await output.remove()
      return {bytes:file.size,peakJSHeapMiB:Math.ceil(peak/1048576)}
    }"""))
    browser.close()
