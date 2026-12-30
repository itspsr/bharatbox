import os
"""Check the static install pages inside the existing Playwright container."""
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright

class ProjectHandler(SimpleHTTPRequestHandler):
    def translate_path(self,path):
        return super().translate_path(path.removeprefix('/bharatbox/') if path.startswith('/bharatbox/') else path)

def keyboard_and_locale(browser,base):
    with browser.new_context(locale='hi-IN',reduced_motion='reduce') as context:
        page=context.new_page()
        page.goto(base+'/')
        expect(page.locator('html')).to_have_attribute('lang','en')
        theme=page.locator('.theme')
        for _ in range(20):
            page.keyboard.press('Tab')
            if theme.evaluate('e=>document.activeElement===e'):
                break
        expect(theme).to_be_focused()
        before=theme.get_attribute('aria-pressed')
        page.keyboard.press('Enter')
        after='false' if before=='true' else 'true'
        expect(theme).to_have_attribute('aria-pressed',after)
        page.reload()
        expect(theme).to_have_attribute('aria-pressed',after)
        paths={'en':'','hi':'hi/','hi-Latn':'hinglish/'}
        for lang,path in paths.items():
            page.goto(base+'/'+path)
            for other,suffix in paths.items():
                expect(page.locator(f'link[hreflang="{other}"]')).to_have_attribute('href','https://bharatbox.cloud/'+suffix)
                if other!=lang:
                    page.select_option('#language',value=other)
                    page.wait_for_url(base+'/'+suffix)
                    expect(page.locator('html')).to_have_attribute('lang',other)
                    page.goto(base+'/'+path)
            video=page.locator('video[src$="sheets.mp4"]')
            expect(video).to_have_accessible_name(re.compile(r'\S'))
            expect(video).to_have_attribute('controls','')
            video.focus()
            expect(video).to_be_focused()
            video.press('Space')
            expect(video).to_have_js_property('paused',False)
            video.press('Space')
            expect(video).to_have_js_property('paused',True)
        page.goto(base+'/hi/#downloads')
        heading=page.locator('#downloads h2')
        expect(heading).to_be_focused()
        expect(heading).to_be_in_viewport()

def landing(page,base,width):
    errors=[]
    def error(exc):
        errors.append(type(exc).__name__)
    def console(msg):
        if msg.type=='error':
            location=(msg.location or {}).get('url','')
            # Third-party launch-badge images are outside our control; a badge
            # host outage must not fail CI. Local resources still fail.
            if any(host in location for host in ('semilaunch.com','huzzler.so','launchigniter.com','smollaunch.com','startupbase.io','nicklaunches.com')):
                return
            errors.append(f'console error: {msg.text} @ {location}')
    page.on('pageerror',error)
    page.on('console',console)
    page.set_viewport_size({'width':width,'height':850})
    page.emulate_media(reduced_motion='reduce')
    page.goto(base+'/')
    for index,(path,lang) in enumerate([('','en'),('hi/','hi'),('hinglish/','hi-Latn')]):
        if index:
            page.select_option('#language',value=lang)
        page.wait_for_url(base+'/'+path)
        page.reload()
        expect(page.locator('html')).to_have_attribute('lang',lang)
        expect(page.locator('#language')).to_have_value(lang)
        expect(page.locator('h1')).to_have_count(1)
        expect(page.locator('[hreflang]')).to_have_count(4)
        expect(page.locator('link[rel=canonical]')).to_have_attribute('href','https://bharatbox.cloud/'+path)
        assert page.evaluate("document.querySelector('.packet').getAnimations().length===0")
        assert page.evaluate('[...document.querySelectorAll("a[href^=\'#\']")].every(a=>document.getElementById(a.hash.slice(1)))')
        menu=page.locator(".navtoggle")
        nav=page.locator("#mainlinks")
        if width <= 1180:
            expect(menu).to_be_visible()
            expect(nav).not_to_be_visible()
            menu.click()
            expect(nav).to_be_visible()
            page.keyboard.press("Escape")
            expect(menu).to_be_focused()
            expect(nav).not_to_be_visible()
            menu.click()
        expect(nav).to_be_visible()
        nav.locator('a[href="#setup"]').click()
        expect(page.locator("#setup")).to_be_in_viewport()
        if width<=1180:
            expect(nav).not_to_be_visible()
        for key in "mac android windows linux ios usb hdd pi".split():
            device=page.locator('#install-'+key)
            device.locator('summary').click()
            expect(device.locator('ol')).to_be_visible()
            expect(device.locator('li')).to_have_count(3)
            expect(page.locator('.device[open]')).to_have_count(1)
        page.locator('#install-pi summary').press('Enter')
        expect(page.locator('.device[open]')).to_have_count(0)
        for anchor,guide in [('setup','INSTALL'),('pendrive','PENDRIVE'),('remote-access','REMOTE_ACCESS')]:
            target=page.locator('#'+anchor)
            expect(target.locator('h2')).to_have_count(1)
            expect(target.locator(f'a[href$="/{guide}.md"]')).to_have_count(1)
            expect(target.locator('article' if anchor=='setup' else 'li')).to_have_count(3)
            page.locator(f'.startlinks a[href="#{anchor}"]').first.click()
            expect(target).to_be_in_viewport()
        for mode in ['dark','light']:
            if page.locator('html').get_attribute('data-mode')!=mode:
                page.click('.theme')
            expect(page.locator('html')).to_have_attribute('data-mode',mode)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),(path,width)
        if lang == "en":
            grid = page.locator("#bbfoot .bbgrid")
            assert grid.evaluate("el=>getComputedStyle(el).display") == "grid"
            assert grid.locator(":scope > div > a").evaluate_all("links=>links.length>0 && links.every(a=>a.getBoundingClientRect().height>=24)")
            controls = page.locator("#bbfoot .bbpay summary")
            expect(controls).to_have_count(3)
            for toggle in controls.all():
                toggle.focus()
                toggle.press("Enter")
                image = toggle.locator("xpath=../div").locator("img")
                expect(image).to_be_visible()
                toggle.press("Enter")
                expect(image).not_to_be_visible()
        for j,control in enumerate(page.locator('.controls button').all()):
            control.click()
            expect(page.locator('.stage>*').nth(j)).to_be_visible()
        page.click('.hero a[href="#setup"]')
        expect(page.locator('#setup')).to_be_in_viewport()
        page.locator('footer a').last.click()
        page.wait_for_url(base+'/'+path+'#top')
        page.goto(base+'/'+path)
    page.select_option('#language',value='en')
    page.wait_for_url(base+'/')
    page.remove_listener('pageerror',error)
    page.remove_listener('console',console)
    assert not errors,errors
    page.emulate_media(reduced_motion='no-preference')


def check_language_without_storage(browser, base):
    context = browser.new_context()

    context.add_init_script("""
        Object.defineProperty(window, 'localStorage', {
            configurable: true,
            get() {
                throw new DOMException(
                    'Storage is unavailable',
                    'SecurityError'
                );
            }
        });
    """)

    page = context.new_page()
    page.goto(base + '/')

    page.select_option('#language', value='hi')

    page.wait_for_url(base + '/hi/')
    expect(page.locator('html')).to_have_attribute('lang', 'hi')

    context.close()
    print("Language switching passed with unavailable localStorage")


def check_pages(page, base, width):
    page.set_viewport_size({"width": width, "height": 850})
    for name in ["explore", "test", "phone", "try", "compare", "community", "hindi", "roadmap", "photos", "android", "server", "demo", "download", "pocket-demo", "bharatbox-vs-google-drive", "bharatbox-vs-immich", "bharatbox-vs-nextcloud"]:
        page.goto(f"{base}/{name}.html")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (name, width)
        if name in ("explore", "photos"):
            selector, image = ("[data-shot]", "#preview img") if name == "explore" else ("[data-view]", "#tour img")
            choices = page.locator(selector)
            expect(choices).to_have_count(7)
            for choice in choices.all():
                choice.click()
                path = choice.get_attribute("data-shot" if name == "explore" else "data-view")
                expect(page.locator(image)).to_have_attribute("src",path)
                page.locator(image).evaluate("img => {img.loading='eager';return img.decode()}")
        if name == "compare":
            expect(page.locator("#estimate")).to_contain_text("saved")
            page.locator("#plan").fill("0")
            expect(page.locator("#estimate")).to_contain_text("extra")
            page.locator("#months").fill("-2")
            expect(page.locator("#estimate")).to_contain_text("whole months")
        if name == "try":
            def click(label):
                page.get_by_role("button", name=label, exact=True).first.click()
            click("Move to trash")
            click("Trash")
            click("Restore")
            click("Photos")
            click("Photo 1")
            click("Add favourite")
            click("Favourites · 1")
            expect(page.locator(".grid button")).to_have_count(1)
            click("Photo 1")
            click("Remove favourite")
            expect(page.locator(".grid button")).to_have_count(0)
            expect(page.get_by_text("No favourites yet. Choose All photos, open a photo, then select Add favourite.")).to_be_visible()
            click("All photos")
            expect(page.locator(".grid button")).to_have_count(9)
            click("Notes")
            page.locator("textarea").fill("परीक्षण")
            click("Reminders")
            page.get_by_placeholder("New reminder").fill("Tea")
            click("Add")
            expect(page.locator("label")).to_have_count(3)
            click("Sheets")
            page.get_by_label("Quantity 1").fill("1")
            expect(page.locator("h2")).to_have_text("₹6,370")
            prompt = page.locator("#thanks")
            expect(prompt).to_be_hidden()
            click("Vault")
            expect(prompt).to_be_visible()
            click("Keep exploring")
            expect(prompt).to_be_hidden()
            click("Lock sample")
            click("Unlock sample")
            expect(page.locator("textarea")).to_have_value("Sample booking · BB-2026")
            click("Notes")
            expect(page.locator("textarea")).to_have_value("परीक्षण")
            expect(prompt).to_be_hidden()
            click("Reset now")
            click("Finish demo")
            expect(prompt).to_be_visible()
            click("Keep exploring")
            expect(page.locator("h1")).to_have_text("Drive")
        if name == "test":
            expect(page.locator("#result")).to_contain_text("Stock Android")
            page.locator("#device").select_option("linuxphone")
            page.locator("#arch").select_option("ARM64")
            for field in ["docker", "disk", "port"]:
                page.locator("#"+field).check()
            expect(page.locator("#result")).to_contain_text("Experimental")
            page.locator("#device").select_option("desktop")
            expect(page.locator("#result")).to_contain_text("Ready for a trial")
            expect(page.locator("#draft")).to_have_value(re.compile("No website quotation"))
            page.locator("#platform").select_option("Pocket Server")
            expect(page.locator("#draft")).to_have_value(re.compile("Exported file matches the original"))
            page.locator("#consent").check()
            expect(page.locator("#draft")).to_have_value(re.compile("I approve publishing"))
            expect(page.locator("#v30")).to_contain_text("4")
            expect(page.locator("#changes")).to_contain_text("Test commit")
        if name == "community":
            expect(page.locator("article")).to_have_count(8)
        if name == "hindi":
            expect(page.locator("#start")).to_have_text("docker compose up -d --build --wait")
        if name == "roadmap":
            expect(page.locator('article[id^="phase-"]')).to_have_count(6)
            expect(page.get_by_role("heading", name="Roadmap")).to_be_visible()
        if name == "photos":
            page.locator("#sample").click()
            expect(page.locator("#tray button")).to_have_count(9)
            page.locator("#clear").click()
            import base64
            image = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
            page.locator("#files").set_input_files([{"name":n,"mimeType":"image/png","buffer":image} for n in ("A.png","B.png")])
            page.locator("#tray button").first.click()
            page.keyboard.press("ArrowRight")
            expect(page.locator("#name")).to_contain_text("B.png")
            page.keyboard.press("Escape")
            page.locator("#clear").click()
            expect(page.locator("#tray button")).to_have_count(0)
        if name == "explore":
            if width == 360:
                expect(page.locator(".pulse")).to_be_hidden()
            else:
                expect(page.locator("#stars")).to_have_text("50")
                expect(page.locator("#downloads")).to_have_text("13")
                expect(page.locator(".pulse")).to_be_visible()
            menu = page.locator(".menu")
            if width <= 900:
                menu.click()
                expect(page.locator("#links")).to_be_visible()
                page.keyboard.press("Escape")
                expect(page.locator("#links")).to_be_hidden()
                expect(menu).to_be_focused()
            page.locator('.hero a[href="#setup"]').click()
            expect(page.locator("#setup")).to_be_in_viewport()
            links=page.locator("footer.familyfoot a")
            assert links.count() >= 15
            links.first.focus()
            for index in range(1,links.count()):
                page.keyboard.press("Tab")
                expect(links.nth(index)).to_be_focused()
            expect(links.last).to_have_attribute("href","#top")
            page.keyboard.press("Enter")
            page.wait_for_function("location.hash === '#top'")
            for mode in ['dark','light']:
                if page.locator('html').get_attribute('data-mode') != mode:
                    page.locator('.theme').click()
                expect(page.locator('html')).to_have_attribute('data-mode',mode)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

        if name in ("android", "server"):
            for mode, ext in [("reduce", "png"), ("no-preference", "gif")]:
                page.emulate_media(reduced_motion=mode)
                page.wait_for_function("""ext => {
                    const image = document.querySelector('.start-brand img');
                    return image.currentSrc.endsWith(ext) && image.naturalWidth > 0;
                }""", arg=ext)
        if name == "android":
            cards = page.locator(".choices article")
            expect(cards).to_have_count(2)
            expect(cards.first).to_contain_text("Temporary memory")
            expect(cards.last).to_contain_text("Uploaded files stay")
            expect(page.locator('a[href="#practice"]')).to_be_visible()
            expect(page.locator("#practice")).to_have_count(1)
        if name == "server":
            button = page.locator('[data-copy="zip-start"]')
            button.click()
            expect(button).to_contain_text("Copied")
            assert page.evaluate("navigator.clipboard.readText()") == "docker compose up -d --build --wait"
    print(f"Setup pages passed at {width}px")



def check_tv(tab, base):
    from io import BytesIO
    from PIL import Image

    tab.goto(base + '/tv.html')
    samples = []
    for width, fmt in enumerate(('PNG', 'JPEG', 'WEBP'), start=40):
        image = BytesIO()
        Image.new('RGB', (width, 28), (235, 115, 17)).save(image, format=fmt)
        samples.append(dict(name='family.' + fmt, mimeType='image/' + fmt.lower(), buffer=image.getvalue()))
    samples.append(dict(name='missing.png', mimeType='image/png', buffer=b'Not an image'))
    tab.locator('input').set_input_files(samples)
    canvas = tab.locator('canvas')
    for width in (40, 41, 42):
        expect(canvas).to_have_attribute('width', str(width))
        assert canvas.evaluate("el=>el.getContext('2d').getImageData(1,1,1,1).data[0]>200")
        tab.locator('#next').click()
    expect(canvas).to_have_attribute('aria-label', 'Photo unavailable')
    tab.keyboard.press('ArrowLeft')
    expect(canvas).to_have_attribute('width', '42')
    print('PASS TV photo formats, invalid image and keyboard navigation')


with ThreadingHTTPServer(("127.0.0.1", 0), partial(ProjectHandler, directory=str(__import__("pathlib").Path(__file__).resolve().parents[1]/"docs"))) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_PATH"))
        keyboard_and_locale(browser,f"http://127.0.0.1:{server.server_port}/bharatbox")
        tab = browser.new_page(permissions=["clipboard-read", "clipboard-write"])
        def github(route):
            if "/commits?" in route.request.url:
                route.fulfill(headers={"Access-Control-Allow-Origin":"*"},json=[{"sha":"a"*40,"commit":{"message":"Test commit","committer":{"date":"2026-12-15"}}}])
            elif "/issues?" in route.request.url:
                route.fulfill(headers={"Access-Control-Allow-Origin":"*"},json=[{"number":30,"reactions":{"+1":4}}])
            elif "releases?" in route.request.url:
                route.fulfill(headers={"Access-Control-Allow-Origin":"*"},json=[{"assets":[{"name":"sample.apk","download_count":13},{"name":"SHA256SUMS","download_count":5}]}])
            elif "search/issues" in route.request.url:
                route.fulfill(headers={"Access-Control-Allow-Origin":"*"},json={"items":[]})
            else:
                route.fulfill(headers={"Access-Control-Allow-Origin":"*"},json={"stargazers_count":7 if viewport == 360 else 50})
        tab.route("https://api.github.com/**", github)
        check_language_without_storage(
            browser, f"http://127.0.0.1:{server.server_port}"
        )

        for viewport in (360, 768, 1440):
            landing(tab, f"http://127.0.0.1:{server.server_port}", viewport)
            check_pages(tab, f"http://127.0.0.1:{server.server_port}", viewport)
        check_tv(tab, f"http://127.0.0.1:{server.server_port}")
        browser.close()
    server.shutdown()
