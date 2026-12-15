"""Check the static install pages inside the existing Playwright container."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import expect, sync_playwright


def check_pages(page, base, width):
    page.set_viewport_size({"width": width, "height": 850})
    for name in ["index", "roadmap", "photos", "android", "server", "demo", "download"]:
        page.goto(f"{base}/{name}.html")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (name, width)
        if name in ("index", "photos"):
            selector, image = ("[data-shot]", "#preview img") if name == "index" else ("[data-view]", "#tour img")
            choices = page.locator(selector)
            expect(choices).to_have_count(7)
            for choice in choices.all():
                choice.click()
                path = choice.get_attribute("data-shot" if name == "index" else "data-view")
                expect(page.locator(image)).to_have_attribute("src",path)
                page.locator(image).evaluate("img => {img.loading='eager';return img.decode()}")
        if name == "roadmap":
            expect(page.get_by_role("heading", name="Roadmap")).to_be_visible()
        if name == "photos":
            import base64
            image = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
            page.locator("#files").set_input_files([{"name":n,"mimeType":"image/png","buffer":image} for n in ("A.png","B.png")])
            page.locator("#tray button").first.click()
            page.keyboard.press("ArrowRight")
            expect(page.locator("#name")).to_contain_text("B.png")
            page.keyboard.press("Escape")
            page.locator("#clear").click()
            expect(page.locator("#tray button")).to_have_count(0)
        if name == "index":
            menu = page.locator(".menu")
            if width <= 900:
                menu.click()
                expect(page.locator("#links")).to_be_visible()
                page.keyboard.press("Escape")
                expect(page.locator("#links")).to_be_hidden()
                expect(menu).to_be_focused()
            page.locator('.hero a[href="#setup"]').click()
            expect(page.locator("#setup")).to_be_in_viewport()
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


with ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory="/docs")) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        tab = browser.new_page(permissions=["clipboard-read", "clipboard-write"])
        for viewport in (360, 768, 1440):
            check_pages(tab, f"http://127.0.0.1:{server.server_port}", viewport)
        browser.close()
    server.shutdown()
