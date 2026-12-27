"""Chromium regression with synthetic photo metadata and deterministic conflicts."""
import os
import uuid
from pathlib import Path
from io import BytesIO
from PIL import Image
from playwright.sync_api import expect, sync_playwright

base=os.getenv('TEST_ORIGIN','http://localhost:8080')
photo=dict(id='fixture-photo',name='Rollback fixture.png',bytes='1024',
           uploadedAt='2026-12-01T12:00:00Z',capturedAt=None,camera=None,width=64,height=48,
           latitude=None,longitude=None,media='photo',labels=[],manual=[],digest=None,
           albums=[],folders=[],archived=False,color='#426c79',blurhash='LKO2?U%2Tw=w]~RBVZRi};RPxuwH')
buffer=BytesIO()
Image.new('RGB',(64,48),(66,108,121)).save(buffer,format='WEBP')
sample=buffer.getvalue()

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'))
    context=browser.new_context(viewport={'width':1280,'height':800})
    signup=context.request.post(base+'/api/auth/signup',headers={'Origin':base},
        data={'email':str(uuid.uuid4())+'@example.test','password':str(uuid.uuid4())})
    assert signup.status==201
    page=context.new_page()
    page.route('**/api/collections?*',lambda r:r.fulfill(json={'items':[photo],'next':None}))
    page.route('**/api/albums',lambda r:r.fulfill(json=[{'id':'fixture-album','name':'Family fixture','shared':False}]))
    page.route('**/api/photos/jobs',lambda r:r.fulfill(json={'counts':{'ready':1},'paused':False}))
    page.route('**/api/photos/fixture-photo/image*',lambda r:r.fulfill(body=sample,content_type='image/webp'))
    calls=[]
    failed={'favourite':True,'album':True}
    def change(route,kind):
        calls.append((kind,route.request.method))
        route.fulfill(status=409,json={'message':'Synthetic conflict'}) if failed[kind] else route.fulfill(status=204)
    page.route('**/api/collections/fixture-photo/favourites',lambda r:change(r,'favourite'))
    page.route('**/api/albums/fixture-album/photos/fixture-photo',lambda r:change(r,'album'))
    page.route('**/api/drive/items/fixture-photo/trash',lambda r:r.fulfill(status=409,json={'message':'Synthetic conflict'}))
    page.goto(base)
    page.get_by_role('button',name='Photos',exact=True).click()
    tile=page.get_by_role('button',name=photo['name'],exact=True)
    expect(tile).to_be_visible()
    tile.click()
    dialog=page.get_by_role('dialog')
    favourite=dialog.get_by_role('button',name='♡ Favourite')
    favourite.click()
    expect(favourite).to_have_attribute('aria-pressed','false')
    expect(dialog.get_by_role('status').filter(has_text='Previous view restored')).to_be_visible()
    album=dialog.get_by_role('checkbox',name='Family fixture')
    album.check()
    expect(album).not_to_be_checked()
    failed['favourite']=False
    favourite.click()
    expect(dialog.get_by_role('button',name='♥ Favourite')).to_have_attribute('aria-pressed','true')
    dialog.get_by_role('button',name='Undo photo change').click()
    expect(favourite).to_have_attribute('aria-pressed','false')
    failed['album']=False
    album.check()
    expect(album).to_be_checked()
    dialog.get_by_role('button',name='Undo photo change').click()
    expect(album).not_to_be_checked()
    page.on('dialog',lambda prompt:prompt.accept())
    dialog.get_by_role('button',name='Move to Trash').click()
    expect(tile).to_be_visible()
    expect(page.get_by_role('status').filter(has_text='could not be confirmed')).to_be_visible()
    assert calls==[('favourite','PUT'),('album','PUT'),('favourite','PUT'),
                   ('favourite','PUT'),('album','PUT'),('album','DELETE')]
    artifact=os.getenv('POLISH_ARTIFACT_DIR')
    if artifact:
        Path(artifact).mkdir(parents=True,exist_ok=True)
        page.screenshot(path=str(Path(artifact)/'photo-optimistic-rollback.png'))
    context.close()
    browser.close()
print('PASS Chromium Photos favourite, album and Trash rollback; favourite and album Undo')
