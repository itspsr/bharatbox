from playwright.sync_api import expect
from browser_drive import workspace


def verify_sheets(browser, base):
    context, page = workspace(browser, base)
    page.get_by_role("button", name="Sheets", exact=True).click()
    frame = page.frame_locator('iframe[title="Sheets"]')
    expect(frame.locator("#status")).to_contain_text("Save before", timeout=30000)
    page.on("dialog", lambda dialog: dialog.accept())
    frame.locator("#upload").set_input_files({
        "name": "sales.csv", "mimeType": "text/csv", "buffer": b"Label,Sales\nOne,19\nTwo,32"
    })
    expect(frame.locator("#title")).to_have_value("sales.csv")
    frame.locator("#plot").click()
    expect(frame.locator("#chart")).to_be_visible()
    frame.locator("#save").click()
    expect(frame.locator("#status")).to_have_text("Saved revision 1")
    verify_sheet_rollback(page, frame)
    page.reload()
    page.get_by_role("button", name="Sheets", exact=True).click()
    frame.locator("#files").select_option(label="sales.csv")
    expect(frame.locator("#title")).to_have_value("sales.csv")
    with page.expect_download() as download:
        frame.locator("#xlsx").click()
    assert download.value.path().read_bytes().startswith(b"PK")
    frame.locator("#upload").set_input_files({
        "name": "roundtrip.xlsx", "mimeType": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "buffer": download.value.path().read_bytes()
    })
    expect(frame.locator("#title")).to_have_value("roundtrip.xlsx")
    with page.expect_download() as csv:
        frame.locator("#csv").click()
    assert b"Two,32" in csv.value.path().read_bytes()
    context.close()
    print("PASS Chromium Sheets CSV, chart, save, reopen, XLSX round trip")
    context, page = workspace(browser, base)
    page.get_by_role("button", name="हिन्दी").click()
    expect(page.get_by_role("button", name="फ़ोटो", exact=True)).to_be_visible()
    page.reload()
    expect(page.get_by_role("button", name="फ़ाइलें", exact=True)).to_be_visible()
    page.get_by_role("button", name="English", exact=True).click()
    expect(page.get_by_role("button", name="Files", exact=True)).to_be_visible()
    context.close()
    print("PASS Chromium language selection survives reload")


def verify_sheet_rollback(page, frame):
    pending = []
    def hold(route):
        if route.request.method == "PUT":
            pending.append(route)
        else:
            route.fallback()
    page.route("**/api/sheets/*", hold)
    frame.locator("#title").fill("Pending title")
    with page.expect_request(lambda req: req.method == "PUT" and "/api/sheets/" in req.url):
        frame.locator("#save").click()
    expect(frame.locator("#files option:checked")).to_have_text("Pending title")
    expect(frame.locator("#files")).to_be_disabled()
    pending.pop().fulfill(status=409, json={"message":"Workbook changed elsewhere"})
    expect(frame.locator("#files option:checked")).to_have_text("sales.csv")
    expect(frame.locator("#title")).to_have_value("Pending title")
    expect(frame.locator("#status")).to_have_text("Workbook changed elsewhere")
    page.unroute("**/api/sheets/*", hold)
