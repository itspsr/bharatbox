"""Synthetic 500-photo renderer benchmark, not an upload or storage test."""
import json
import os
import uuid
from statistics import median
from time import perf_counter
from playwright.sync_api import expect, sync_playwright

base=os.getenv('TEST_ORIGIN','http://localhost:8080')
# A real, tiny placeholder WebP in test-only synthetic fixture; the browser
# exercises lazy loading and canvas rendering without sending user files.
from io import BytesIO
from PIL import Image
buffer=BytesIO()
Image.new('RGB',(64,48),(66,108,121)).save(buffer,format='WEBP')
sample=buffer.getvalue()
rows=[dict(id=f'fixture-{i}',name=f'Synthetic photo {i}',bytes='1000',
           uploadedAt='2025-12-01T12:00:00Z',capturedAt=None,camera=None,
           width=640,height=480,latitude=None,longitude=None,media='photo',
           labels=[],manual=[],digest=None,albums=[],color='#426c79',
           blurhash='LKO2?U%2Tw=w]~RBVZRi};RPxuwH') for i in range(500)]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'))
    context=browser.new_context(viewport={'width':1280,'height':800})
    signup=context.request.post(base+'/api/auth/signup',headers={'Origin':base},data={'email':str(uuid.uuid4())+'@example.test','password':str(uuid.uuid4())})
    assert signup.status==201
    page=context.new_page()
    page.route('**/api/collections',lambda r:r.fulfill(json=rows))
    page.route('**/api/albums',lambda r:r.fulfill(json=[]))
    page.route('**/api/photos/jobs',lambda r:r.fulfill(json={'counts':{'ready':500},'paused':False}))
    page.route('**/api/photos/*/image?*',lambda r:r.fulfill(body=sample,content_type='image/webp'))
    page.goto(base)
    expect(page.get_by_role('button',name='Photos',exact=True)).to_be_visible()
    started=perf_counter()
    page.get_by_role('button',name='Photos',exact=True).click()
    expect(page.locator('.bb-mosaic button').first).to_be_visible()
    first_ms=(perf_counter()-started)*1000
    initial=page.locator('.bb-mosaic button').count()
    assert 1<=initial<=120, initial
    expect(page.locator('.bb-mosaic canvas').first).to_be_visible()
    timing=[]
    # Scroll to successive batches and verify exactly 500 tiles become reachable.
    for expected in (240,360,480,500):
        started=perf_counter()
        page.get_by_role('button',name='Load more',exact=False).scroll_into_view_if_needed()
        expect(page.locator('.bb-mosaic button')).to_have_count(expected)
        timing.append((perf_counter()-started)*1000)
    frames=page.evaluate("""async () => {
      let prev=performance.now();const d=[];
      for(let i=0;i<90;i++){await new Promise(requestAnimationFrame);const now=performance.now();d.push(now-prev);prev=now;window.scrollBy(0,-30);}
      return d;
    }""")
    print(json.dumps({'synthetic_photos':500,'initial_tiles':initial,'initial_render_ms':round(first_ms,1),
        'batch_median_ms':round(median(timing),1),'frame_median_ms':round(median(frames),2),
        'frame_p95_ms':round(sorted(frames)[int(len(frames)*.95)-1],2)}))
    context.close();browser.close()
