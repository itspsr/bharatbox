"""Production browser regression with a disposable test account."""
import os
import base64
import re
from pathlib import Path
import uuid
from playwright.sync_api import expect, sync_playwright

base=os.getenv('TEST_ORIGIN','http://localhost:8080')
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'))
    context=browser.new_context(viewport={'width':390,'height':820})
    page=context.new_page()
    page.goto(base)
    email=str(uuid.uuid4())+'@example.test'
    signup=context.request.post(base+'/api/auth/signup',headers={'Origin':base},data={'email':email,'password':str(uuid.uuid4())})
    assert signup.status==201
    page.reload()
    expect(page.get_by_role('button',name='Command palette')).to_be_visible()
    page.keyboard.press('Control+k')
    dialog=page.get_by_role('dialog')
    expect(dialog).to_be_visible()
    expect(dialog.get_by_role('combobox')).to_be_focused()
    search=dialog.get_by_role('combobox')
    expect(dialog.get_by_role('option',name='Upload files')).to_have_attribute('aria-selected','true')
    search.press('ArrowDown')
    expect(dialog.get_by_role('option',name='New folder')).to_have_attribute('aria-selected','true')
    assert search.get_attribute('aria-activedescendant')==dialog.get_by_role('option',name='New folder').get_attribute('id')
    dialog.get_by_role('button',name='Keyboard shortcuts').click()
    expect(dialog.get_by_role('button',name='Keyboard shortcuts')).to_be_focused()
    dialog.get_by_role('button',name='Keyboard shortcuts').click()
    expect(search).to_be_focused()
    dialog.get_by_role('combobox').fill('New folder')
    dialog.get_by_role('combobox').press('Enter')
    expect(page.get_by_role('textbox',name='Folder name')).to_be_focused()
    page.get_by_role('textbox',name='Folder name').fill('Polish fixture')
    page.get_by_role('button',name='Create folder').click()
    expect(page.get_by_role('button',name='Polish fixture',exact=True)).to_be_visible()
    # Inject a conflict for a single mutation; rollback must preserve the real
    # folder. No failing request reaches the live test database.
    fail_pattern='**/api/drive/items/**'
    def reject_mutation(route):
        if route.request.method in ('PATCH','POST'):
            route.fulfill(status=409,content_type='application/json',body='{"message":"Synthetic mutation conflict"}')
        else:
            route.continue_()
    page.route(fail_pattern,reject_mutation)
    page.get_by_label('Actions for Polish fixture').click()
    page.get_by_role('button',name='Rename',exact=True).click()
    change=page.get_by_role('dialog')
    change.get_by_role('textbox',name='New name').fill('Should roll back')
    change.get_by_role('button',name='Save name').click()
    expect(change.get_by_role('alert')).to_have_text('Synthetic mutation conflict')
    change.get_by_role('button',name='Close').click()
    expect(page.get_by_role('button',name='Polish fixture',exact=True)).to_be_visible()
    expect(page.get_by_role('button',name='Should roll back',exact=True)).to_have_count(0)
    page.get_by_label('Actions for Polish fixture').click()
    page.get_by_role('button',name='Move to trash',exact=True).click()
    change=page.get_by_role('dialog')
    change.get_by_role('button',name='Move to trash').click()
    expect(change.get_by_role('alert')).to_have_text('Synthetic mutation conflict')
    change.get_by_role('button',name='Close').click()
    expect(page.get_by_role('button',name='Polish fixture',exact=True)).to_be_visible()
    page.unroute(fail_pattern,reject_mutation)
    page.keyboard.press('Control+k')
    dialog.get_by_role('combobox').fill('Polish fixture')
    expect(dialog.get_by_role('option',name='Polish fixture Drive')).to_be_visible()
    dialog.get_by_role('combobox').press('Escape')
    expect(dialog).to_have_count(0)
    page.get_by_role('button',name='हिन्दी',exact=True).click()
    expect(page.get_by_role('button',name='झटपट काम और खोज')).to_be_visible()
    page.reload()
    expect(page.get_by_role('button',name='फ़ाइलें',exact=True)).to_be_visible()
    page.get_by_role('button',name='English',exact=True).click()
    expect(page.get_by_role('button',name='Command palette')).to_be_visible()
    page.keyboard.press('Control+k')
    dialog.get_by_role('combobox').fill('Switch language')
    dialog.get_by_role('combobox').press('Enter')
    expect(page.get_by_role('button',name='झटपट काम और खोज')).to_be_visible()
    page.get_by_role('button',name='Hinglish',exact=True).click()
    expect(page.get_by_role('button',name='Quick kaam aur search')).to_be_visible()
    expect(page.get_by_role('button',name='Khojo',exact=True)).to_be_visible()
    page.get_by_role('button',name='Notes',exact=True).click()
    expect(page.get_by_role('button',name='Naya note',exact=True)).to_be_visible()
    page.get_by_role('button',name='हिन्दी',exact=True).click()
    expect(page.get_by_role('button',name='नया नोट',exact=True)).to_be_visible()
    page.get_by_role('button',name='English',exact=True).click()
    expect(page.get_by_role('button',name='New note',exact=True)).to_be_visible()
    page.get_by_role('button',name='Photos',exact=True).click()
    page.get_by_role('button',name='हिन्दी',exact=True).click()
    expect(page.get_by_label('फ़ोटो संग्रह')).to_be_visible()
    expect(page.get_by_role('option',name='वीडियो',exact=True)).to_have_count(1)
    page.get_by_role('button',name='Hinglish',exact=True).click()
    expect(page.get_by_label('Photo collection')).to_be_visible()
    page.get_by_role('button',name='English',exact=True).click()
    # Real WebDAV upload must appear in the authenticated Drive and Photos UI.
    credential=context.request.post(base+'/api/auth/webdav',headers={'Origin':base},data={'label':'Chromium WebDAV fixture'})
    assert credential.status==201
    key=credential.json()
    auth='Basic '+base64.b64encode((email+':'+key['appPassword']).encode()).decode()
    fixture=Path(os.environ['POLISH_ARTIFACT_DIR'])/'synthetic-preview.mp4'
    content=fixture.read_bytes()
    uploaded=context.request.put(base+'/api/webdav/browser-preview.mp4',headers={'Authorization':auth,'Content-Type':'video/mp4'},data=content)
    assert uploaded.status==201
    page.get_by_role('button',name='Files',exact=True).click()
    page.get_by_role('button',name='Photos auto-upload',exact=True).click()
    expect(page.get_by_role('link',name='browser-preview.mp4',exact=True)).to_be_visible()
    page.get_by_role('button',name='Photos',exact=True).click()
    page.get_by_label('Photo collection').select_option('videos')
    page.locator('.bb-gallery-window').get_by_role('button',name=re.compile(r'browser-preview\.mp4')).click()
    video=page.get_by_role('dialog')
    expect(video.get_by_role('button',name='Play smaller preview')).to_be_visible(timeout=90000)
    video.get_by_role('button',name='Play smaller preview').click()
    expect(video.locator('video')).to_have_attribute('src',re.compile(r'/api/videos/.+/preview'))
    assert context.request.get(base+video.locator('video').get_attribute('src')).status==200
    video.get_by_role('button',name='Close').click()
    assert context.request.delete(base+'/api/auth/webdav/'+key['id'],headers={'Origin':base}).status==204
    print('PASS real WebDAV upload visible in Drive and Photos; worker-generated video preview selected')
    # Browser-only admin display/queue fixture. The separate Docker API and host
    # recovery tests exercise real authorization, dispatch and restore.
    account=context.request.get(base+'/api/account').json()
    account['is_admin']=True
    page.route('**/api/account',lambda route:route.fulfill(json=account))
    policy={'freePercent':20,'backupDays':3,'queueMinutes':15,'smartTemperature':50}
    report={'policy':policy,'alerts':['space','available'],'videos':{'ready':1,'queued':0,'failed':0,'missing':0,'active':[]},
        'version':'3.1.0-beta.1','uptimeSeconds':60,'database':{'reachable':True,'bytes':'1024','integrity':None},
        'containerVolume':None,'dataVolume':None,'media':{},'pendingUploads':0,'smart':None,'backup':None}
    page.route('**/api/admin/health',lambda route:route.fulfill(json=report))
    page.route('**/api/admin/retention',lambda route:route.fulfill(json={'days':30,'count':1000}))
    snapshot='a'*64
    host={'connected':True,'backup':True,'recover':True,'update':False,'alerts':True,'scheduled':False,'lastSeen':None,'operations':[]}
    host.update(destination='default',destinations=['default','usb'],hour=None,keepAll=False)
    def configure(route):
        preferences=route.request.post_data_json
        assert preferences=={'enabled':False,'destination':'usb','hour':2,'keepAll':True}
        host.update(destination='usb',hour=2,keepAll=True)
        route.fulfill(json={'scheduled':False})
    page.route('**/api/admin/backup-schedule',configure)
    actions=[]
    def host_route(route):
        if route.request.method=='POST':
            body=route.request.post_data_json
            action=body['action'];actions.append(action)
            result=[{'id':snapshot,'time':'2026-12-27T12:00:00Z'}] if action=='snapshots' else None
            if action=='recover':assert body['snapshot']==snapshot and body['confirm'] is True
            host['operations'].insert(0,{'id':str(uuid.uuid4()),'action':action,'destination':host['destination'],'status':'success','requestedAt':'2026-12-27T12:00:00Z','finishedAt':'2026-12-27T12:01:00Z','result':result})
            route.fulfill(status=201,json={'id':host['operations'][0]['id']})
        else:
            route.fulfill(json=host)
    page.route('**/api/admin/host-operations',host_route)
    page.reload()
    page.get_by_role('button',name='Security settings',exact=True).click()
    page.get_by_role('button',name='Load health').click()
    expect(page.get_by_role('alert').filter(has_text='Storage below 20% free')).to_be_visible()
    expect(page.get_by_role('alert').filter(has_text='An update is available')).to_be_visible()
    page.get_by_label('Backup destination',exact=True).select_option('usb')
    page.get_by_label('Nightly backup (UTC)',exact=True).select_option('2')
    page.get_by_label('Keep all snapshots',exact=False).check()
    page.get_by_role('button',name='Save backup preferences').click()
    expect(page.get_by_text('Backup preferences saved.',exact=True)).to_be_visible()
    expect(page.get_by_label('Backup destination',exact=True)).to_have_value('usb')
    page.get_by_role('button',name='Back up now').click()
    expect(page.get_by_text('Backup · success',exact=False)).to_be_visible()
    page.get_by_role('button',name='Refresh snapshots').click()
    expect(page.get_by_text('Refresh snapshots · success',exact=False)).to_be_visible()
    page.get_by_text('Restore a verified copy',exact=True).click()
    page.get_by_label('Snapshot',exact=True).select_option(snapshot)
    page.once('dialog',lambda dialog:dialog.accept())
    page.get_by_role('button',name='Restore into new folder').click()
    expect(page.get_by_text('Restore to new folder · success',exact=False)).to_be_visible()
    assert actions==['backup','snapshots','recover']
    print('PASS mocked admin health alert and backup/restore workflow (real host operation tested separately)')
    artifact=os.getenv('POLISH_ARTIFACT_DIR')
    if artifact:
        Path(artifact).mkdir(parents=True,exist_ok=True)
        page.screenshot(path=str(Path(artifact)/'workspace-polish.png'))
    context.close();browser.close()
print('PASS Chromium command palette, owner search, optimistic folder creation/rollback and 3-language controls')
