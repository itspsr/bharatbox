import base64
import hmac
import os
import time
import uuid

from playwright.sync_api import expect, sync_playwright
from browser_drive import verify_drive_sharing, verify_drive_tree_and_versions
from browser_productivity import verify_notes_reconnect, verify_reminder_inbox


def authenticator_code(secret):
    key = base64.b32decode(secret)
    counter = (int(time.time()) // 30).to_bytes(8, "big")
    digest = hmac.digest(key, counter, "sha1")
    offset = digest[-1] & 15
    number = int.from_bytes(digest[offset : offset + 4], "big") & 0x7FFFFFFF
    return f"{number % 1_000_000:06d}"


def sign_in_with_recovery(page, base, email, password, code):
    page.goto(base)
    page.get_by_label("Email").fill(email)
    page.get_by_label("Password").fill(password)
    page.get_by_role("button", name="Sign in", exact=True).click()
    challenge = page.get_by_label("Authenticator or recovery code")
    expect(challenge).to_be_visible()
    expect(page.get_by_role("button", name="Security settings")).to_have_count(0)
    challenge.fill(code)
    page.get_by_role("button", name="Sign in", exact=True).click()
    expect(page.get_by_role("button", name="Security settings")).to_be_visible()


def verify_two_factor(browser, base):
    context = browser.new_context(viewport={"width": 390, "height": 820})
    page = context.new_page()
    email = f"{uuid.uuid4()}@example.test"
    password = str(uuid.uuid4())
    page.goto(base)
    page.get_by_role("button", name="Create an account").click()
    page.get_by_label("Email").fill(email)
    page.get_by_label("Password").fill(password)
    page.get_by_role("button", name="Create account", exact=True).click()
    page.get_by_role("button", name="Security settings").click()
    page.get_by_text("Connect Android phone", exact=True).click()
    expect(page.get_by_text("Localhost only works", exact=False)).to_be_visible()
    page.get_by_text("Connect Android phone", exact=True).click()
    page.get_by_label("Password").fill(password)
    page.get_by_role("button", name="Set up two-factor authentication").click()
    key = page.get_by_label("Setup key").input_value()
    page.get_by_label("Authenticator code", exact=True).fill(authenticator_code(key))
    page.get_by_role("button", name="Enable two-factor authentication").click()

    expect(page.get_by_role("heading", name="Recovery codes")).to_be_visible()
    codes = page.locator("li > code").all_text_contents()
    assert len(codes) >= 2
    page.get_by_role("button", name="Done saving codes").click()
    page.get_by_role("button", name="Sign out").click()
    expect(page.get_by_role("heading", name="Sign in")).to_be_visible()
    sign_in_with_recovery(page, base, email, password, codes[0])

    other = browser.new_context()
    other_page = other.new_page()
    sign_in_with_recovery(other_page, base, email, password, codes[1])
    page.get_by_role("button", name="Security settings").click()
    page.get_by_role("button", name="Revoke session").click()
    expect(page.get_by_role("button", name="Revoke session")).to_have_count(0)
    other_page.reload()
    expect(other_page.get_by_role("heading", name="Sign in")).to_be_visible()
    expect(other_page.get_by_role("button", name="Security settings")).to_have_count(0)
    other.close()
    context.close()
    print("PASS Chromium mobile TOTP enrollment, recovery challenge, and remote session revocation")


def verify_offline_page(browser, base):
    context = browser.new_context()
    page = context.new_page()
    page.goto(base)
    page.wait_for_function("Boolean(navigator.serviceWorker.controller)")
    manifest = page.request.get(base + "/manifest.webmanifest")
    assert manifest.ok
    assert manifest.json()["display"] == "standalone"
    assert manifest.json()["share_target"]["action"] == "/share-target"
    assert manifest.json()["share_target"]["method"] == "POST"
    assert any("maskable" in icon.get("purpose","") for icon in manifest.json()["icons"])
    assert {icon["sizes"] for icon in manifest.json()["icons"]} >= {"192x192", "512x512"}
    page.evaluate("""() => { const event=new Event("beforeinstallprompt",{cancelable:true});
       event.prompt=async()=>{window.__installPromptCount=(window.__installPromptCount||0)+1;return {outcome:"accepted"};};
       window.dispatchEvent(event); }""")
    page.get_by_role("button",name="Install BharatBox",exact=True).click()
    assert page.evaluate("window.__installPromptCount")==1
    cache_paths = page.evaluate(
        "async () => (await Promise.all((await caches.keys()).map(async name => "
        "(await (await caches.open(name)).keys()).map(request => new URL(request.url).pathname)))).flat()"
    )
    assert cache_paths == ["/offline.html"]
    context.set_offline(True)
    page.reload()
    expect(page.get_by_role("heading", name="BharatBox is offline")).to_be_visible()
    context.close()
    print("PASS Chromium PWA manifest, service worker, and offline fallback without cached API data")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_EXECUTABLE"))
    base = os.getenv("TEST_ORIGIN", "http://localhost:8080")
    for width in (390, 1280):
        context = browser.new_context(viewport={"width": width, "height": 820})
        page = context.new_page()
        page.goto(base)
        page.get_by_role("button", name="Create an account").click()
        page.get_by_label("Email").fill(f"{uuid.uuid4()}@example.test")
        page.get_by_label("Password").fill("test passphrase 12345")
        page.get_by_role("button", name="Create account", exact=True).click()
        name = page.get_by_role("textbox", name="Folder name")
        name.fill("Documents")
        page.get_by_role("button", name="Create folder").click()
        page.get_by_role("button", name="Documents", exact=True).click()
        name.fill("Receipts")
        page.get_by_role("button", name="Create folder").click()
        expect(page.get_by_role("button", name="Receipts", exact=True)).to_be_visible()
        page.get_by_label("Upload a file", exact=True).set_input_files({"name": "receipt.txt", "mimeType": "text/plain", "buffer": b"test bytes"})
        expect(page.get_by_role("link", name="receipt.txt")).to_be_visible()
        with page.expect_download() as download:
            page.get_by_role("link", name="receipt.txt").click()
        assert download.value.path().read_bytes() == b"test bytes"
        import base64
        png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
        page.get_by_label("Upload a file", exact=True).set_input_files({"name":"garden.png","mimeType":"image/png","buffer":png})
        thumb = page.get_by_role("button", name="Open photo garden.png")
        expect(thumb).to_be_visible()
        page.wait_for_function("document.querySelector('.bb-thumb img')?.naturalWidth > 0")
        thumb.click()
        expect(page.get_by_alt_text("Preview of garden.png")).to_be_visible()
        page.keyboard.press("Escape")
        page.get_by_role("button", name="Photos", exact=True).click()
        tile = page.get_by_role("button", name="garden.png", exact=True)
        expect(tile).to_be_visible()
        for screen in (width, 768, 1920):
            page.set_viewport_size({"width":screen,"height":900})
            expect(tile).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), screen
        page.set_viewport_size({"width":width,"height":820})
        page.get_by_role("button", name="People", exact=True).click()
        page.get_by_label("Import face groups").set_input_files({"name":"people.json","mimeType":"application/json","buffer":b'{"groups":[["unknown","other"]]}'})
        expect(page.get_by_text("No repeated matches in this library.")).to_be_visible()
        page.get_by_role("button", name="Timeline", exact=True).click()
        page.get_by_role("button",name="Collections",exact=True).click()
        expect(page.locator(".bb-shelves button")).to_have_count(14)
        page.locator(".bb-shelves button").filter(has_text="Recently added").click()
        tile.click()
        page.get_by_role("button",name="♡ Favourite").click()
        expect(page.get_by_role("button",name="♥ Favourite")).to_be_visible()
        expect(page.get_by_role("button", name="Share original")).to_be_visible()
        # The label is optimistic; wait for the confirmed mutation before
        # dismissing a busy dialog, rather than masking the race with sleeps.
        viewer=page.get_by_role("dialog")
        expect(viewer.get_by_role("status").filter(has_text="Photo updated.")).to_be_visible()
        expect(viewer.get_by_role("button",name="Close")).to_be_enabled()
        page.keyboard.press("Escape")
        expect(viewer).to_have_count(0)
        tile.click()
        page.get_by_role("button", name="Archive", exact=True).click()
        expect(tile).to_have_count(0)
        page.get_by_label("Photo collection").select_option("archived")
        expect(tile).to_be_visible()
        tile.click()
        page.get_by_role("button", name="Unarchive", exact=True).click()
        expect(tile).to_have_count(0)
        page.get_by_label("Photo collection").select_option("recent")
        expect(tile).to_be_visible()
        page.get_by_role("button", name="Select photos & videos").click()
        tile.click()
        expect(tile).to_have_attribute("aria-pressed", "true")
        page.once("dialog", lambda dialog: dialog.accept())
        page.get_by_role("button", name="Move selected to Trash").click()
        expect(tile).to_have_count(0)
        page.get_by_role("button", name="Undo move to Trash (1)").click()
        expect(tile).to_be_visible()
        page.reload()
        expect(page.get_by_role("button", name="Documents", exact=True)).to_be_visible()
        if width==1280:
            name="pwa-share-fixture.txt"
            result=page.evaluate("""async name=>{
               const data=new FormData();data.append('files',new File(['PWA fixture'],name,{type:'text/plain'}));
               const response=await fetch('/share-target',{method:'POST',body:data});return response.url;
            }""",name)
            assert "status=success" in result and "saved=1" in result
            page.goto(result)
            expect(page.get_by_role("status")).to_have_text("Shared files saved in My files.")
            page.get_by_role("link",name="Open BharatBox").click()
            shared_file=page.get_by_role("link",name=name,exact=True)
            expect(shared_file).to_be_visible()
            with page.expect_download() as shared_download:
                shared_file.click()
            assert shared_download.value.path().read_bytes()==b"PWA fixture"
            denied=context.request.post(base+"/share-target",headers={"Origin":"https://example.invalid"},multipart={"files":{"name":"blocked.txt","mimeType":"text/plain","buffer":b"blocked"}},max_redirects=0)
            assert denied.status==303 and "status=invalid" in denied.headers["location"]
            print("PASS Chromium PWA real multipart share, visible Drive file and cross-origin rejection")
        page.get_by_role("button", name="Sign out").click()
        expect(page.get_by_role("heading", name="Sign in")).to_be_visible()
        context.close()
        print(f"PASS Chromium signup, folders, file transfer, reload, sign-out at {width}px")
    verify_two_factor(browser, base)
    verify_offline_page(browser, base)
    verify_drive_tree_and_versions(browser, base)
    verify_drive_sharing(browser, base)
    verify_notes_reconnect(browser, base)
    verify_reminder_inbox(browser, base)
    from browser_sheets import verify_sheets
    verify_sheets(browser, base)
    browser.close()
