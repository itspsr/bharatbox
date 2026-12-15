"""Capture a disposable local workspace populated exclusively with test fixtures."""
import json
from pathlib import Path
from playwright.sync_api import expect


def capture(page, base):
    assert base == "http://localhost:8080"
    def api(path, method="GET", data=None):
        result = page.request.fetch(base+"/api/"+path, method=method, headers={"Origin":base}, data=data)
        assert result.ok, (path,result.status)
        return result.json() if result.body() else None

    def shot(name, width=1440, height=1000):
        page.set_viewport_size({"width":width,"height":height})
        page.mouse.move(0,0)
        page.evaluate("window.scrollTo(0,0)")
        page.evaluate("() => Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode().catch(()=>{})}))")
        page.screenshot(path="/captures/"+name+".jpg",quality=86,animations="disabled",caret="hide")

    names=["Himalayas","Selfie - hike","Goa sunset","Jaipur","Portrait - trek","Lake","Scan - notes","Milo","Lanterns","Goa copy"]
    photos=[]
    for n,name in enumerate(names):
        content=Path("/tests/sample-"+str(n if n<9 else 2)+".jpg").read_bytes()
        key=api("drive/uploads","POST",{"name":name+".jpg","bytes":len(content)})["id"]
        api("drive/uploads/"+key+"/parts/1","PUT",content)
        photo=api("drive/uploads/"+key+"/complete","POST")["id"]
        photos.append(photo)
        api("photos/"+photo+"/index","POST")
    api("collections/"+photos[5]+"/favourites","PUT",{"enabled":True})
    album=api("albums","POST",{"name":"Weekend away"})["id"]
    for i in (0,3,4,5):
        api("albums/"+album+"/photos/"+photos[i],"PUT")
    page.emulate_media(color_scheme="dark", reduced_motion="reduce")
    page.reload()
    expect(page.get_by_role("button",name="Open photo Milo.jpg")).to_be_visible()
    shot("drive-grid",1440,1150)
    page.get_by_role("button",name="Photos",exact=True).click()
    expect(page.locator(".bb-shelves button")).to_have_count(8)
    page.get_by_role("button",name="Collections",exact=True).click()
    shot("collections")
    shot("collections-mobile",412,1100)
    page.set_viewport_size({"width":1440,"height":1000})
    page.get_by_role("button",name="People",exact=True).click()
    page.get_by_label("Import face groups").set_input_files({"name":"people.json","mimeType":"application/json","buffer":json.dumps({"groups":[[photos[1],photos[4]]]}).encode()})
    expect(page.locator(".bb-mosaic button")).to_have_count(2)
    shot("people")
    page.locator(".bb-mosaic button").first.click()
    expect(page.locator(".bb-stage img")).to_be_visible()
    shot("photo-viewer")
    page.keyboard.press("Escape")
    page.get_by_label("Photo collection",exact=True).select_option(album)
    page.locator("summary").filter(has_text="Partners").click()
    expect(page.get_by_label("Partner email")).to_be_visible()
    shot("sharing",1440,1150)
    page.get_by_role("button",name="Timeline",exact=True).click()
    expect(page.locator(".bb-mosaic button").first).to_be_visible()
    shot("timeline",1440,1560)
