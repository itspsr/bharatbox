"""Synthetic multi-size renderer benchmark, not an upload or storage test."""
import json
import os
import uuid
from urllib.parse import parse_qs, urlsplit
from statistics import median
from pathlib import Path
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
def benchmark(count, throttle):
    rows=[dict(id=f'fixture-{i}',name=f'Synthetic photo {i}',bytes='1000',
               uploadedAt='2025-12-01T12:00:00Z',capturedAt=None,camera=None,
               width=640,height=480,latitude=None,longitude=None,media='photo',
               labels=[],manual=[],digest=None,albums=[],folders=[],archived=False,color='#426c79',
               blurhash='LKO2?U%2Tw=w]~RBVZRi};RPxuwH') for i in range(count)]
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'))
        context=browser.new_context(viewport={'width':1280,'height':800})
        signup=context.request.post(base+'/api/auth/signup',headers={'Origin':base},data={'email':str(uuid.uuid4())+'@example.test','password':str(uuid.uuid4())})
        assert signup.status==201
        page=context.new_page()
        browser_cdp=browser.new_browser_cdp_session()
        cdp=context.new_cdp_session(page)
        cdp.send('Emulation.setCPUThrottlingRate',{'rate':throttle})
        def rss():
            # Sample summed process RSS on Linux. Shared pages may be counted twice.
            total=0
            for process in browser_cdp.send('SystemInfo.getProcessInfo')['processInfo']:
                try:
                    status=Path(f"/proc/{process['id']}/status").read_text()
                    total+=int(status.split('VmRSS:')[1].split()[0])
                except (OSError,IndexError,ValueError):
                    continue
            return total/1024
        memory=[rss()]
        def collections(route):
            params=parse_qs(urlsplit(route.request.url).query)
            start=int(params.get("after",["0"])[0])
            end=start+int(params["limit"][0])
            route.fulfill(json={"items":rows[start:end],"next":str(end) if end<len(rows) else None})
        page.route('**/api/collections?*',collections)
        page.route('**/api/albums',lambda r:r.fulfill(json=[]))
        page.route('**/api/photos/jobs',lambda r:r.fulfill(json={'counts':{'ready':len(rows)},'paused':False}))
        page.route('**/api/photos/*/image?*',lambda r:r.fulfill(body=sample,content_type='image/webp'))
        page.goto(base)
        expect(page.get_by_role('button',name='Photos',exact=True)).to_be_visible()
        started=perf_counter()
        page.get_by_role('button',name='Photos',exact=True).click()
        expect(page.locator('.bb-mosaic button').first).to_be_visible(timeout=60000)
        first_ms=(perf_counter()-started)*1000
        initial=page.locator('.bb-mosaic button').count()
        assert 1<=initial<=120, initial
        expect(page.locator('.bb-mosaic [data-blurhash=true]').first).to_be_visible()
        page.wait_for_function("""() => document.querySelector('.bb-mosaic [data-blurhash=true]')?.style.backgroundImage.includes('data:image/png')""")
        timing=[]
        # Measure first paint separately from availability of the complete track.
        expect(page.locator('[data-gallery-complete=true]')).to_be_visible(timeout=60000)
        complete_ms=(perf_counter()-started)*1000
        # Once loaded, the full scroll track remains available. Tiles behind the window
        # must unmount, including when jumping directly back to the beginning.
        track=page.locator('.bb-gallery-window')
        names=sorted((row['id'] for row in rows))
        mounted=[initial]
        nodes=[track.locator("*").count()]
        memory.append(rss())
        for fraction in (0.25,0.5,0.75,1,0,1):
            started=perf_counter()
            track.evaluate('(el,f)=>window.scrollTo(0,scrollY+el.getBoundingClientRect().top+f*(el.offsetHeight-innerHeight))',fraction)
            page.wait_for_function('''() => [...document.querySelectorAll('.bb-mosaic button')]
              .some(b=>b.getBoundingClientRect().top>=0 && b.getBoundingClientRect().bottom<=innerHeight)''')
            if fraction in (0,1):
                target=names[-1 if fraction else 0].split('-')[1]
                expect(page.get_by_role('button',name=f'Synthetic photo {target}',exact=True)).to_be_in_viewport()
            mounted.append(page.locator('.bb-mosaic button').count())
            assert 0<mounted[-1]<=120,mounted
            nodes.append(track.locator("*").count())
            assert nodes[-1]<=1000,nodes
            timing.append((perf_counter()-started)*1000)
            memory.append(rss())
        frames=page.evaluate("""async () => {
          let prev=performance.now();const d=[];
          for(let i=0;i<90;i++){await new Promise(requestAnimationFrame);const now=performance.now();d.push(now-prev);prev=now;window.scrollBy(0,-30);}
          return d;
        }""")
        memory.append(rss())
        nodes.append(track.locator("*").count())
        assert max(nodes)<=1000,nodes
        # Bound the measured Linux browser-process RSS (shared pages may be counted twice).
        assert 0<max(memory)<=1024,memory
        print(json.dumps({'cpu_slowdown':throttle,'peak_sampled_process_rss_mib':round(max(memory),1) or None,
            'synthetic_photos':len(rows),'peak_sampled_tiles':max(mounted),'peak_sampled_gallery_nodes':max(nodes),'initial_tiles':initial,'initial_render_ms':round(first_ms,1),'complete_catalog_ms':round(complete_ms,1),
            'jump_median_ms':round(median(timing),1),'frame_median_ms':round(median(frames),2),
            'frame_p95_ms':round(sorted(frames)[int(len(frames)*.95)-1],2)}))
        if count==5000:
            # Default timeline, same signed-in account. Sidebar navigation
            # unmounts the gallery; return must restore its relative scroll.
            track.evaluate('(el)=>window.scrollTo(0,scrollY+el.getBoundingClientRect().top+el.offsetHeight*.45)')
            page.wait_for_function("() => -document.querySelector('.bb-gallery-window').getBoundingClientRect().top > 1000")
            before=track.evaluate('el=>-el.getBoundingClientRect().top')
            page.get_by_role('button',name='Files',exact=True).click()
            expect(track).to_have_count(0)
            page.get_by_role('button',name='Photos',exact=True).click()
            expect(track).to_be_visible(timeout=60000)
            page.wait_for_function("target => Math.abs(-document.querySelector('.bb-gallery-window').getBoundingClientRect().top-target) <= 128",arg=before,timeout=60000)
            print('PASS default gallery scroll restoration after workspace navigation')
        context.close();browser.close()

for count,throttle in ((5000,4),(10000,1),(20000,4)):
    benchmark(count,throttle)
