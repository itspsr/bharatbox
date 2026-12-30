import uuid
from urllib.parse import urlsplit

from playwright.sync_api import expect


def workspace(browser, base):
    context = browser.new_context(viewport={"width": 390, "height": 820})
    page = context.new_page()
    page.goto(base)
    page.get_by_role("button", name="Create an account").click()
    page.get_by_label("Email").fill(f"{uuid.uuid4()}@example.test")
    page.get_by_label("Password").fill(str(uuid.uuid4()))
    page.get_by_role("button", name="Create account", exact=True).click()
    expect(page.get_by_label("Upload a file", exact=True)).to_be_visible()
    return context, page


def upload(page, name, content):
    page.get_by_label("Upload a file", exact=True).set_input_files(
        {"name": name, "mimeType": "text/plain", "buffer": content}
    )
    expect(page.get_by_role("link", name=name, exact=True)).to_be_visible()


def action(page, name, operation):
    row = page.get_by_role("listitem", name=name, exact=True)
    row.get_by_label(f"Actions for {name}", exact=True).click()
    row.get_by_role("button", name=operation, exact=True).click()
    return page.get_by_role("dialog")


def download_bytes(page, link):
    with page.expect_download() as result:
        link.click()
    return result.value.path().read_bytes()


def find(page, query):
    page.get_by_label("Search Drive").fill(query)
    page.get_by_role("button", name="Search", exact=True).click()
    expect(page.get_by_role("heading", name=f"Results for “{query}”")).to_be_visible()


def verify_drive_tree_and_versions(browser, base):
    context, page = workspace(browser, base)
    first = b"Browser original version"
    second = b"Browser replacement version"
    page.get_by_label("Folder name").fill("Archive")
    page.get_by_role("button", name="Create folder").click()
    expect(page.get_by_role("button", name="Archive", exact=True)).to_be_visible()
    upload(page, "Draft.txt", first)
    rename = action(page, "Draft.txt", "Rename")
    rename.get_by_label("New name").fill("Meeting notes.txt")
    rename.get_by_role("button", name="Save name").click()
    expect(rename).to_have_count(0)
    expect(page.get_by_role("link", name="Meeting notes.txt")).to_be_visible()

    # Use real API/DOM and assert the optimistic result is reversed on failure.
    def menu_click(name, label):
        row=page.get_by_role("listitem",name=name,exact=True)
        row.get_by_label(f"Actions for {name}",exact=True).click()
        row.get_by_role("button",name=label,exact=True).click()
        return row
    filename="Meeting notes.txt"
    def reject_star(route):
        if route.request.method=="PATCH":
            route.fulfill(status=409,json={"message":"Synthetic star rejected"})
        else: route.fallback()
    page.route("**/api/drive/items/*",reject_star)
    row=menu_click(filename,"Add star")
    expect(page.get_by_role("alert").filter(has_text="Synthetic star rejected")).to_have_text("Synthetic star rejected")
    expect(row.get_by_label("Starred",exact=True)).to_have_count(0)
    page.unroute("**/api/drive/items/*",reject_star)
    # The details menu remains open after an inline operation.
    if not row.get_by_role("button",name="Add star",exact=True).is_visible():
        row.get_by_label(f"Actions for {filename}",exact=True).click()
    row.get_by_role("button",name="Add star",exact=True).click()
    expect(row.get_by_label("Starred",exact=True)).to_be_visible()
    expect(page.get_by_text("Star added.",exact=True)).to_be_visible()
    page.get_by_role("button",name="Undo Drive change").click()
    expect(row.get_by_label("Starred",exact=True)).to_have_count(0)
    expect(page.get_by_text("Drive change undone.",exact=True)).to_be_visible()

    def copy_click():
        if not row.get_by_role("button",name="Make a copy",exact=True).is_visible():
            row.get_by_label(f"Actions for {filename}",exact=True).click()
        row.get_by_role("button",name="Make a copy",exact=True).click()
    page.route("**/api/drive/items/*/copy",lambda route:route.fulfill(status=409,json={"message":"Synthetic copy rejected"}))
    copy_click()
    expect(page.get_by_role("alert").filter(has_text="Synthetic copy rejected")).to_have_text("Synthetic copy rejected")
    expect(page.get_by_role("listitem",name="Copy of "+filename,exact=True)).to_have_count(0)
    page.unroute("**/api/drive/items/*/copy")
    copy_click()
    copied=page.get_by_role("link",name="Copy of "+filename,exact=True)
    expect(copied).to_be_visible()
    assert download_bytes(page,copied)==first
    expect(page.get_by_text("File copied.",exact=True)).to_be_visible()
    page.get_by_role("button",name="Undo Drive change").click()
    expect(copied).to_have_count(0)
    expect(page.get_by_text("Drive change undone.",exact=True)).to_be_visible()
    # Close the details menu before opening a modal action.
    if row.get_by_role("button",name="Move",exact=True).is_visible():
        row.get_by_label(f"Actions for {filename}",exact=True).click()

    def reject_move(route):
        if route.request.method=="PATCH":
            route.fulfill(status=409,json={"message":"Synthetic move conflict"})
        else:
            route.fallback()
    page.route("**/api/drive/items/*",reject_move)
    failed_move=action(page,"Meeting notes.txt","Move")
    failed_move.get_by_role("button",name="Archive",exact=True).click()
    failed_move.get_by_role("button",name="Move here",exact=True).click()
    expect(failed_move.get_by_role("alert")).to_have_text("Synthetic move conflict")
    failed_move.get_by_role("button",name="Close",exact=True).click()
    expect(page.get_by_role("link",name="Meeting notes.txt")).to_be_visible()
    page.unroute("**/api/drive/items/*",reject_move)

    move = action(page, "Meeting notes.txt", "Move")
    move.get_by_role("button", name="Archive", exact=True).click()
    move.get_by_role("button", name="Move here", exact=True).click()
    expect(move).to_have_count(0)
    expect(page.get_by_role("link", name="Meeting notes.txt")).to_have_count(0)
    find(page, "meeting")
    expect(page.get_by_role("link", name="Meeting notes.txt")).to_be_visible()

    versions = action(page, "Meeting notes.txt", "Version history")
    versions.get_by_label("Upload new version").set_input_files(
        {"name": "Replacement.txt", "mimeType": "text/plain", "buffer": second}
    )
    previous = versions.get_by_role("listitem").filter(has_text="Previous version")
    expect(previous).to_be_visible()
    assert download_bytes(page, previous.get_by_role("link", name="Download version")) == first
    current = versions.get_by_role("listitem").filter(has_text="Current version")
    assert download_bytes(page, current.get_by_role("link", name="Download version")) == second
    previous.get_by_role("button", name="Restore version").click()
    expect(current).to_contain_text(f"{len(first)} bytes")
    versions.get_by_role("button", name="Close").click()
    assert download_bytes(page, page.get_by_role("link", name="Meeting notes.txt")) == first

    page.get_by_role("button", name="Drive", exact=True).click()
    trash = action(page, "Archive", "Move to trash")
    trash.get_by_role("button", name="Move to trash", exact=True).click()
    expect(trash).to_be_hidden()
    find(page, "notes")
    expect(page.get_by_text("No matching items.")).to_be_visible()
    page.get_by_role("button", name="Trash", exact=True).click()
    expect(page.get_by_role("heading", name="Trash", exact=True)).to_be_visible()
    page.get_by_role("listitem", name="Archive").get_by_role("button", name="Restore").click()
    page.get_by_role("dialog").get_by_role("button", name="Restore to original folder").click()
    expect(page.get_by_role("dialog")).to_have_count(0)
    expect(page.get_by_role("listitem",name="Archive",exact=True)).to_have_count(0)
    expect(page.get_by_role("listitem",name="Copy of "+filename,exact=True)).to_be_visible()
    find(page, "notes")
    expect(page.get_by_role("link", name="Meeting notes.txt")).to_be_visible()
    context.close()
    print("PASS Chromium mobile Drive rename, move, recursive trash, restore, search, and version restore")


def verify_drive_sharing(browser, base):
    owner, page = workspace(browser, base)
    content = b"BharatBox shared document"
    name = "Shareable.txt"
    upload(page, name, content)
    preview = action(page, name, "Preview")
    expect(preview.locator("pre")).to_have_text(content.decode())
    preview.get_by_role("button", name="Close").click()

    share = action(page, name, "Share")
    password = str(uuid.uuid4())
    share.get_by_label("Optional share password").fill(password)
    page.route("**/api/drive/items/*/shares",lambda route:route.fulfill(status=409,json={"message":"Synthetic share rejected"}) if route.request.method=="POST" else route.fallback())
    share.get_by_role("button", name="Create share link").click()
    expect(share.get_by_role("alert")).to_have_text("Synthetic share rejected")
    expect(share.get_by_label("Share link",exact=True)).to_have_count(0)
    page.unroute("**/api/drive/items/*/shares")
    share.get_by_role("button", name="Create share link").click()
    link = share.get_by_label("Share link", exact=True).input_value()
    assert urlsplit(link).path == "/share"
    assert len(urlsplit(link).fragment) == 43

    guest = browser.new_context()
    shared = guest.new_page()
    shared.goto(link)
    expect(shared.get_by_role("heading", name="Open shared file")).to_be_visible()
    shared.get_by_label("Share password").fill(password)
    shared.get_by_role("button", name="Open file").click()
    expect(shared.get_by_role("heading", name=name)).to_be_visible()
    assert download_bytes(shared, shared.get_by_role("link", name="Download", exact=True)) == content

    page.route("**/api/drive/shares/*",lambda route:route.fulfill(status=409,json={"message":"Synthetic revoke rejected"}))
    share.get_by_role("button",name="Undo share creation").click()
    expect(share.get_by_role("alert")).to_have_text("Synthetic revoke rejected")
    expect(share.get_by_role("button",name="Revoke link")).to_be_visible()
    page.unroute("**/api/drive/shares/*")
    share.get_by_role("button", name="Undo share creation").click()
    expect(share.get_by_text("Link revoked.")).to_be_visible()
    shared.reload()
    expect(shared.get_by_text("Share link unavailable.", exact=True)).to_be_visible()
    guest.close()
    owner.close()
    print("PASS Chromium private text preview, password-protected share, guest download, and revocation")
