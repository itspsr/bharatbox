"""Run after npm ci with Playwright Chromium available."""
import os, subprocess, tempfile
from pathlib import Path
import psutil,threading
stop=threading.Event()
peak_rss=0
def sample_rss(process):
    global peak_rss
    while not stop.is_set():
        total=0
        for child in process.children(recursive=True):
            try:
                if 'chrom' in child.name().lower():
                    total+=child.memory_info().rss
            except psutil.NoSuchProcess:
                continue
        peak_rss=max(peak_rss,total)
        stop.wait(.05)

from playwright.sync_api import sync_playwright

source = subprocess.check_output(['node_modules/.bin/esbuild','apps/web/app/vault-crypto.ts','--bundle','--global-name=Vault'],text=True)
with tempfile.TemporaryDirectory() as folder, sync_playwright() as driver:
    mib=int(os.getenv('BB_MIB','128'))
    if not 1<=mib<=4096:
        raise ValueError('Unsupported size')
    test=Path(folder)/'test.bin'
    with test.open('wb') as sample:
        sample.truncate(mib*1048576)
    sampler=threading.Thread(target=sample_rss,args=(psutil.Process(),),daemon=True)
    sampler.start()
    browser=driver.chromium.launch_persistent_context(str(Path(folder)/'profile'),executable_path=os.getenv('CHROME_PATH'),args=['--enable-precise-memory-info'])
    page=browser.new_page()
    page.route('http://localhost/**', lambda route: route.fulfill(content_type='text/html',body='<title>Vault test</title>'))
    page.goto('http://localhost/')
    page.set_content('<input type="file">')
    page.locator('input').set_input_files(test)
    page.add_script_tag(content=source)
    result=page.evaluate("""async () => {
      const auth={password:crypto.randomUUID(),recovery:Vault.newRecoveryKey()}
      const block=new Uint8Array(4194304)
      const file=document.querySelector('input').files[0]
      let peak=0
      const sample=()=>{peak=Math.max(peak,performance.memory.usedJSHeapSize)}
      const timer=setInterval(sample,20)
      const encrypted=await Vault.stageVault(file,auth,auth)
      const output=await Vault.stageVault(encrypted.file,{recovery:auth.recovery})
      if(output.file.size!==file.size||output.file.name!==file.name)throw Error('Size or name changed')
      for(let i=0;i<file.size;i+=block.length){
        const part=new Uint8Array(await output.file.slice(i,i+block.length).arrayBuffer())
        if(part.length!==Math.min(block.length,file.size-i)||new Uint32Array(part.buffer).some(x=>x!==0))throw Error('Data changed')
        part.buffer.transfer?.(0)
        sample()
      }
      clearInterval(timer)
      await encrypted.remove();await output.remove()
      return {bytes:file.size,peakJSHeapMiB:Math.ceil(peak/1048576)}
    }""")
    stop.set()
    sampler.join()
    if not peak_rss:raise RuntimeError('Chromium RSS missing')
    result['peakProcessTreeRSSMiB']=(peak_rss+1048575)//1048576
    print(result,flush=True)
    if result['bytes']!=mib*1048576:
        raise AssertionError('Unexpected file size')
    if "BB_MAX_MIB" in os.environ and result["peakProcessTreeRSSMiB"]>int(os.environ['BB_MAX_MIB']):
        raise AssertionError('Browser memory budget exceeded')
    browser.close()
