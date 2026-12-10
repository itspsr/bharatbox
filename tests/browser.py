import os
import uuid

from playwright.sync_api import expect, sync_playwright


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
        page.reload()
        expect(page.get_by_role("button", name="Documents", exact=True)).to_be_visible()
        page.get_by_role("button", name="Sign out").click()
        expect(page.get_by_role("heading", name="Sign in")).to_be_visible()
        context.close()
        print(f"PASS Chromium signup, folders, file transfer, reload, sign-out at {width}px")
    browser.close()
