"""Production browser regression with a disposable test account."""
import os
from pathlib import Path
import uuid
from playwright.sync_api import expect, sync_playwright

base=os.getenv('TEST_ORIGIN','http://localhost:8080')
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'))
    context=browser.new_context(viewport={'width':390,'height':820})
    page=context.new_page()
    page.goto(base)
    signup=context.request.post(base+'/api/auth/signup',headers={'Origin':base},data={'email':str(uuid.uuid4())+'@example.test','password':str(uuid.uuid4())})
    assert signup.status==201
    page.reload()
    expect(page.get_by_role('button',name='Command palette')).to_be_visible()
    page.keyboard.press('Control+k')
    dialog=page.get_by_role('dialog')
    expect(dialog).to_be_visible()
    expect(dialog.get_by_role('textbox')).to_be_focused()
    dialog.get_by_role('textbox').fill('New folder')
    dialog.get_by_role('textbox').press('Enter')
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
    dialog.get_by_role('textbox').fill('Polish fixture')
    expect(dialog.get_by_role('button',name='Polish fixture Drive')).to_be_visible()
    dialog.get_by_role('textbox').press('Escape')
    expect(dialog).to_have_count(0)
    page.get_by_role('button',name='हिन्दी',exact=True).click()
    expect(page.get_by_role('button',name='झटपट काम और खोज')).to_be_visible()
    page.reload()
    expect(page.get_by_role('button',name='फ़ाइलें',exact=True)).to_be_visible()
    page.get_by_role('button',name='English',exact=True).click()
    expect(page.get_by_role('button',name='Command palette')).to_be_visible()
    page.keyboard.press('Control+k')
    dialog.get_by_role('textbox').fill('Switch language')
    dialog.get_by_role('textbox').press('Enter')
    expect(page.get_by_role('button',name='झटपट काम और खोज')).to_be_visible()
    page.get_by_role('button',name='Hinglish',exact=True).click()
    expect(page.get_by_role('button',name='Quick kaam aur search')).to_be_visible()
    artifact=os.getenv('POLISH_ARTIFACT_DIR')
    if artifact:
        Path(artifact).mkdir(parents=True,exist_ok=True)
        page.screenshot(path=str(Path(artifact)/'workspace-polish.png'))
    context.close();browser.close()
print('PASS Chromium command palette, owner search, optimistic folder creation/rollback and 3-language controls')
