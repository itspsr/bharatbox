"""Production Next UI smoke over deliberately synthetic, intercepted API data.
No claim of real backend, account isolation or 10,000-image rendering is made here.
Run after npm run build && npm run web (set TEST_ORIGIN to the web origin).
"""
import base64
import datetime
import json
import os
from pathlib import Path
import time
from urllib.parse import urlsplit, parse_qs

from playwright.sync_api import expect, sync_playwright

PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
)
NOW = datetime.datetime.now(datetime.timezone.utc).isoformat()


def item(index):
    return dict(
        id=str(index), name=f"Fixture {index}.png", bytes="1048576", uploadedAt=NOW,
        capturedAt=None, camera=None, width=1, height=1, latitude=None, longitude=None,
        media="photo", labels=[], manual=[], digest=None, albums=[], archived=False, folders=[],
    )


def fixture(index, **settings):
    photo = item(index)
    photo.update(settings)
    return photo


def verify(browser, origin, width):
    photos = {str(i): fixture(i) for i in range(10000)}
    photos["0"].update(name="Goa beach.png", capturedAt="2025-12-26T12:00:00Z", albums=["trip"])
    photos["1"].update(name="Screenshot from trip.png", labels=["screenshots"])
    photos["2"].update(name="Copy A.png", digest="same")
    photos["3"].update(name="Copy B.png", digest="same")
    trashed = {}
    errors = []
    context = browser.new_context(viewport={"width": width, "height": 820},
                                  service_workers="block")
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))

    def respond(route):
        request = route.request
        path = urlsplit(request.url).path.removeprefix("/api/")
        pieces = path.split("/")
        if path == "account":
            data = dict(id="fixture", email="synthetic@example.test", used_bytes="1",
                        quota_bytes="104857600", totp_enabled=False, is_admin=False)
        elif path == "collections":
            params=parse_qs(urlsplit(request.url).query)
            start=int(params.get("after",["0"])[0])
            end=start+int(params["limit"][0])
            data=dict(items=list(photos.values())[start:end],next=str(end) if end<len(photos) else None)
        elif path == "photos/jobs":
            data=dict(counts=dict(ready=len(photos)),paused=False)
        elif path == "albums":
            data = [dict(id="trip", name="Goa trip 2025", shared=False)]
        elif path == "drive/trash":
            data = [dict(id=photo["id"], name=photo["name"], kind="file", bytes=photo["bytes"])
                    for photo in trashed.values()]
        elif path.startswith("photos/") and path.endswith("/image"):
            route.fulfill(content_type="image/png", body=PNG)
            return
        elif len(pieces) == 3 and pieces[0] == "collections" and request.method == "PUT":
            photo = photos[pieces[1]]
            enabled = request.post_data_json["enabled"]
            if pieces[2] == "archived":
                photo["archived"] = enabled
            if enabled:
                photo["labels"] += [pieces[2]]
            else:
                photo["labels"] = [label for label in photo["labels"] if label != pieces[2]]
            route.fulfill(status=204, body="")
            return
        elif len(pieces) == 4 and pieces[:2] == ["drive", "items"]:
            if pieces[3] == "trash":
                trashed[pieces[2]] = photos.pop(pieces[2])
                route.fulfill(status=204, body="")
                return
            if pieces[3] == "restore":
                photos[pieces[2]] = trashed.pop(pieces[2])
                data = photos[pieces[2]]
            else:
                route.fulfill(status=404, body="")
                return
        elif path in ("drive/items", "drive/uploads"):
            data = []
        else:
            route.fulfill(status=404, content_type="application/json", body='{"message":"Unknown fixture route"}')
            return
        route.fulfill(content_type="application/json", body=json.dumps(data))

    page.route("**/api/**", respond)
    # Trace only this synthetic context. Never record an authenticated session.
    artifact = os.getenv("POLISH_ARTIFACT_DIR")
    if artifact:
        Path(artifact).mkdir(parents=True, exist_ok=True)
        context.tracing.start(screenshots=True, snapshots=True, sources=False)
    try:
        exercise(page, origin, width, errors)
    finally:
        if artifact:
            context.tracing.stop(path=str(Path(artifact) / f"fixture-gallery-{width}.zip"))
        context.close()


def exercise(page, origin, width, errors):
    page.goto(origin)
    start = time.monotonic()
    page.get_by_role("button", name="Photos", exact=True).click()
    expect(page.locator(".bb-mosaic button").first).to_be_visible(timeout=15000)
    initial = page.locator(".bb-mosaic button").count()
    elapsed = time.monotonic() - start
    assert 1 <= initial <= 144, initial
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    track=page.locator('.bb-gallery-window')
    expect(page.locator("[data-gallery-complete=true]")).to_be_visible(timeout=60000)
    first=page.locator('.bb-mosaic button').first.get_attribute('aria-label')
    track.evaluate("(el)=>el.scrollIntoView({block:'end'})")
    expect(page.get_by_role('button', name='Goa beach.png', exact=True)).to_be_in_viewport()
    expect(page.get_by_role('button', name=first, exact=True)).to_have_count(0)
    assert 0 < page.locator('.bb-mosaic button').count() <= 144
    track.evaluate("(el)=>el.scrollIntoView({block:'start'})")
    expect(page.get_by_role('button', name=first, exact=True)).to_be_in_viewport()
    expect(page.get_by_role('button', name='Goa beach.png', exact=True)).to_have_count(0)
    page.get_by_label("Search photos").fill("Goa trip 2025")
    tile = page.get_by_role("button", name="Goa beach.png", exact=True)
    expect(tile).to_be_visible()
    expect(page.locator(".bb-mosaic button")).to_have_count(1)
    tile.click()
    page.get_by_role("button", name="Archive", exact=True).click()
    expect(tile).to_have_count(0)
    page.get_by_label("Photo collection").select_option("archived")
    expect(tile).to_be_visible()
    tile.click()
    page.get_by_role("button", name="Unarchive", exact=True).click()
    expect(tile).to_have_count(0)
    page.get_by_label("Photo collection").select_option("duplicates")
    expect(page.locator(".bb-mosaic button")).to_have_count(2)
    expect(page.get_by_text("1 exact-match groups.", exact=False)).to_be_visible()
    page.get_by_role("button", name="Select photos & videos").click()
    selected = page.get_by_role("button", name="Copy A.png", exact=True)
    selected.click()
    expect(selected).to_have_attribute("aria-pressed", "true")
    page.once("dialog", lambda dialog: dialog.accept())
    page.get_by_role("button", name="Move selected to Trash").click()
    expect(selected).to_have_count(0)
    page.get_by_role("button", name="Undo move to Trash (1)").click()
    expect(selected).to_be_visible()
    page.get_by_label("Photo collection").select_option("collections")
    page.get_by_text("Offline AI search", exact=True).click()
    page.get_by_label("Import local ranking").set_input_files({
        "name":"ranking.json","mimeType":"application/json",
        "buffer":json.dumps({"query":"beach fixture","ids":["2","0","unknown","1"]}).encode()
    })
    expect(page.locator(".bb-mosaic button")).to_have_count(3)
    assert page.locator(".bb-mosaic button").evaluate_all("buttons => buttons.map(b => b.getAttribute('aria-label'))") == [
        "Copy A.png","Goa beach.png","Screenshot from trip.png"]
    page.get_by_role("button", name="Clear private ranking").click()
    page.get_by_label("Photo collection").select_option("screenshots")
    expect(page.get_by_role("button", name="Screenshot from trip.png", exact=True)).to_be_visible()
    assert not errors, errors
    # Only create an explicitly named synthetic screenshot if requested.
    screenshot_dir = os.getenv("SMART_PHOTOS_FIXTURE_SCREENSHOTS")
    if screenshot_dir:
        Path(screenshot_dir).mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(Path(screenshot_dir) / f"synthetic-photos-{width}.png"))
    print(f"PASS production UI at {width}px; 10,000 fixture records, initial {initial} tiles, first tile {elapsed:.2f}s; synthetic API")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_EXECUTABLE"))
        for width in (390, 1280):
            verify(browser, os.getenv("TEST_ORIGIN", "http://localhost:3000"), width)
        browser.close()
