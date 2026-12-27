"""Production browser regression with a disposable test account."""
import os
import base64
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
    page.get_by_role('button',name='Play video browser-preview.mp4').click()
    video=page.get_by_role('dialog')
    expect(video.get_by_role('button',name='Play smaller preview')).to_be_visible(timeout=90000)
    video.get_by_role('button',name='Play smaller preview').click()
    expect(video.locator('video')).to_have_attribute('src',__import__('re').compile(r'/api/videos/.+/preview'))
    assert context.request.get(base+video.locator('video').get_attribute('src')).status==200
    video.get_by_role('button',name='Close').click()
    assert context.request.delete(base+'/api/auth/webdav/'+key['id'],headers={'Origin':base}).status==204
    print('PASS real WebDAV upload visible in Drive and Photos; worker-generated video preview selected')
    artifact=os.getenv('POLISH_ARTIFACT_DIR')
    if artifact:
        Path(artifact).mkdir(parents=True,exist_ok=True)
        page.screenshot(path=str(Path(artifact)/'workspace-polish.png'))
    context.close();browser.close()
print('PASS Chromium command palette, owner search, optimistic folder creation/rollback and 3-language controls')
