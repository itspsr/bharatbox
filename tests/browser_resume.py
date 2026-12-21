"""Interrupt large-file recovery between browser tabs using disposable storage."""
import os,subprocess
from playwright.sync_api import sync_playwright
bundle=subprocess.check_output(['node_modules/.bin/esbuild','apps/web/app/vault-crypto.ts','--bundle','--global-name=Vault'],text=True)
with sync_playwright() as driver:
    browser=driver.chromium.launch(executable_path=os.getenv('CHROME_PATH'))
    profile=browser.new_context()
    profile.route('http://localhost/**',lambda route:route.fulfill(content_type='text/html',body='<title>Local restore test</title>'))
    def tab():
        p=profile.new_page()
        p.goto('http://localhost/')
        p.add_script_tag(content=bundle)
        return p
    page=tab()
    page.evaluate("""async()=>{
      const root=await navigator.storage.getDirectory()
      const auth={password:crypto.randomUUID(),recovery:Vault.newRecoveryKey()}
      const original=new File([new Uint8Array(5*1024*1024).fill(22)],'family.bin')
      const encrypted=await Vault.stageVault(original,auth,auth)
      window.pending=Vault.openStream(encrypted.file,auth,async()=>{
        window.saved=true
        await new Promise(()=>{})
      },{cache:Vault.folderCache(root),used:[]})
      localStorage.setItem('sample',JSON.stringify([encrypted.file.name,auth.recovery]))
    }""")
    page.wait_for_function('window.saved === true')
    page.close()
    page=tab()
    page.evaluate("""async()=>{
      const [file,recovery]=JSON.parse(localStorage.getItem('sample'))
      localStorage.clear()
      const root=await navigator.storage.getDirectory()
      const cache=Vault.folderCache(root)
      let writes=0
      const saved=cache.save
      cache.save=async(...args)=>{writes++;await saved(...args)}
      const encrypted=await (await root.getFileHandle(file)).getFile()
      const result=await Vault.stageVault(encrypted,{recovery},undefined,cache)
      if(result.cleanupPending||writes!==2||result.file.size!==5242880||
        new Uint8Array(await result.file.arrayBuffer()).some(x=>x!==22))throw Error('Resume failed')
      for await(const name of root.keys())if(name.startsWith('bb-restore-'))throw Error('Parts left behind')
      await result.remove()
      await root.removeEntry(file)
    }""")
    browser.close()
    print('Tab-close recovery, one reused chunk, clean up and byte comparison passed')
