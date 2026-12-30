from playwright.sync_api import expect

from browser_drive import workspace


def verify_notes_reconnect(browser, base):
    context, page = workspace(browser, base)
    page.get_by_role("button", name="Notes", exact=True).click()
    page.get_by_role("button", name="New note", exact=True).click()
    context.set_offline(True)
    page.get_by_label("Note title").fill("Offline meeting notes")
    page.get_by_label("Block 1 text", exact=True).fill("Sync this paragraph when connected.")
    page.get_by_role("button", name="Add checklist item", exact=True).click()
    page.get_by_label("Block 2 text", exact=True).fill("Send minutes")
    page.get_by_label("Tags", exact=True).fill("meetings")
    page.get_by_role("button", name="Save note", exact=True).click()
    expect(page.get_by_text("Saved on this device. Waiting to sync.", exact=True)).to_be_visible()

    with page.expect_response(
        lambda response: "/api/notes/" in response.url and response.request.method == "PUT",
        timeout=20_000,
    ) as synced:
        context.set_offline(False)
    assert synced.value.ok
    body = synced.value.json()
    assert body["title"] == "Offline meeting notes"
    assert [block["type"] for block in body["blocks"]] == ["paragraph", "check"]
    assert body["tags"] == ["meetings"]
    response = context.request.get(base + "/api/notes")
    assert response.ok
    assert any(note["id"] == body["id"] and note["title"] == body["title"] for note in response.json())

    page.reload()
    page.get_by_role("button", name="Notes", exact=True).click()
    page.get_by_role("button", name="Offline meeting notes", exact=True).click()
    expect(page.get_by_label("Block 2 text", exact=True)).to_have_value("Send minutes")
    page.get_by_role("button",name="Close",exact=True).click()
    def reject(route):
        if route.request.method in ("PUT","DELETE"):
            route.fulfill(status=409,json={"message":"Synthetic note change rejected"})
        else:
            route.fallback()
    page.route("**/api/notes/*",reject)
    page.get_by_role("button",name="New note",exact=True).click()
    page.get_by_label("Note title").fill("Rejected create")
    page.get_by_role("button",name="Save note",exact=True).click()
    rejected=page.get_by_role("list",name="Note conflicts")
    expect(rejected.get_by_text("Rejected create",exact=True)).to_be_visible()
    expect(page.get_by_role("button",name="Rejected create",exact=True)).to_have_count(0)
    rejected.get_by_role("button",name="Discard saved change").click()
    expect(rejected).to_have_count(0)
    page.get_by_role("button",name="Offline meeting notes",exact=True).click()
    page.get_by_label("Note title").fill("Rejected rename")
    page.get_by_role("button",name="Save note",exact=True).click()
    expect(rejected.get_by_text("Rejected rename",exact=True)).to_be_visible()
    expect(page.get_by_role("button",name="Offline meeting notes",exact=True)).to_be_visible()
    rejected.get_by_role("button",name="Discard saved change").click()
    expect(rejected).to_have_count(0)
    page.get_by_role("button",name="Offline meeting notes",exact=True).click()
    page.get_by_role("button",name="Delete note",exact=True).click()
    page.get_by_role("button",name="Confirm delete",exact=True).click()
    expect(rejected.get_by_text("Deleted",exact=True)).to_be_visible()
    expect(page.get_by_role("button",name="Offline meeting notes",exact=True)).to_be_visible()
    rejected.get_by_role("button",name="Discard saved change").click()
    expect(rejected).to_have_count(0)
    page.unroute("**/api/notes/*",reject)
    original=page.get_by_role("button",name="Offline meeting notes",exact=True)
    original.click()
    page.get_by_label("Note title").fill("Confirmed note rename")
    page.get_by_role("button",name="Save note",exact=True).click()
    undo=page.get_by_role("button",name="Undo note change",exact=True)
    expect(undo).to_be_enabled()
    undo.click()
    expect(original).to_be_visible()
    # Wait until the inverse write is confirmed, not just optimistic display.
    page.wait_for_function("async () => (await (await fetch('/api/notes',{cache:'no-store'})).json()).some(note => note.title === 'Offline meeting notes')")
    expect(undo).to_have_count(0)
    original.click()
    page.get_by_role("button",name="Delete note",exact=True).click()
    page.get_by_role("button",name="Confirm delete",exact=True).click()
    expect(undo).to_be_enabled()
    undo.click()
    expect(original).to_be_visible()
    context.close()
    print("PASS Chromium Notes offline, reconnect, reload and rejected create/rename/delete rollback")


def verify_reminder_inbox(browser, base):
    context, page = workspace(browser, base)
    page.get_by_role("button", name="Reminders", exact=True).click()
    title = "Review due inbox reminder"
    due = page.evaluate("""() => {
      const date = new Date(Date.now() - 60000);
      return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }""")
    page.get_by_label("Title", exact=True).fill(title)
    page.get_by_label("Due date and time", exact=True).fill(due)
    page.get_by_label("Repeat", exact=True).select_option("daily")
    page.get_by_role("button", name="Add reminder", exact=True).click()
    reminder = page.get_by_role("listitem", name=title, exact=True)
    expect(reminder).to_be_visible()

    page.wait_for_function(
        """async title => {
          const response = await fetch('/api/reminders/occurrences', {cache: 'no-store'});
          return response.ok && (await response.json()).some(item => item.title === title);
        }""",
        arg=title,
        polling=300,
        timeout=25_000,
    )
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    read = page.get_by_role("button", name="Mark as read", exact=True)
    expect(read).to_be_visible()
    read.click()
    expect(read).to_have_count(0)
    reminder.get_by_role("button", name="Complete", exact=True).click()
    expect(reminder.get_by_role("button", name="Reopen", exact=True)).to_be_visible()
    reminder.get_by_role("button", name="Reopen", exact=True).click()
    expect(reminder.get_by_role("button", name="Complete", exact=True)).to_be_visible()
    expect(reminder.get_by_role("button", name="Complete", exact=True)).to_be_enabled()
    verify_reminder_rollback(page, reminder)
    verify_reminder_crud(page)
    context.close()
    print("PASS Chromium repeating reminder, worker inbox delivery, mark as read, complete, and reopen")


def verify_reminder_rollback(page, reminder):
    pending = []
    def hold(route):
        if route.request.method == "PATCH":
            pending.append(route)
        else:
            route.fallback()
    page.route("**/api/reminders/*", hold)
    with page.expect_request(lambda req: req.method == "PATCH" and "/api/reminders/" in req.url):
        reminder.get_by_role("button", name="Complete", exact=True).click()
    expect(reminder.get_by_role("button", name="Reopen", exact=True)).to_be_disabled()
    pending.pop().fulfill(status=409, json={"message":"Reminder changed elsewhere"})
    expect(reminder.get_by_role("button", name="Complete", exact=True)).to_be_enabled()
    expect(page.get_by_text("Reminder changed elsewhere", exact=True)).to_be_visible()
    page.unroute("**/api/reminders/*", hold)


def verify_reminder_crud(page):
    due = page.evaluate("""() => {
      const date = new Date(Date.now()+86400000);
      return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
    }""")
    def fill(title):
        page.get_by_label("Title",exact=True).fill(title)
        page.get_by_label("Due date and time",exact=True).fill(due)
    pending=[]
    def hold(route):
        if route.request.method in ("POST","PATCH","DELETE"):
            pending.append(route)
        else:
            route.fallback()
    patterns=("**/api/reminders","**/api/reminders/**")
    def route_all():
        for pattern in patterns: page.route(pattern,hold)
    def unroute_all():
        for pattern in patterns: page.unroute(pattern,hold)
    route_all()
    fill("Rejected reminder")
    with page.expect_request(lambda r:r.method=="POST" and r.url.endswith("/api/reminders")):
        page.get_by_role("button",name="Add reminder",exact=True).click()
    rejected=page.get_by_role("listitem",name="Rejected reminder",exact=True)
    expect(rejected).to_be_visible()
    assert pending
    pending.pop().fulfill(status=409,json={"message":"Synthetic reminder rejection"})
    expect(rejected).to_have_count(0)
    expect(page.get_by_text("Synthetic reminder rejection",exact=True)).to_be_visible()
    unroute_all()
    fill("Reminder CRUD fixture")
    page.get_by_role("button",name="Add reminder",exact=True).click()
    row=page.get_by_role("listitem",name="Reminder CRUD fixture",exact=True)
    expect(row.get_by_role("button",name="Edit",exact=True)).to_be_enabled()
    row.get_by_role("button",name="Edit",exact=True).click()
    route_all()
    page.get_by_label("Title",exact=True).fill("Rejected edit")
    with page.expect_request(lambda r: r.method=="PATCH" and "/api/reminders/" in r.url):
        page.get_by_role("button",name="Save changes",exact=True).click()
    expect(page.get_by_role("listitem",name="Rejected edit",exact=True)).to_be_visible()
    pending.pop().fulfill(status=409,json={"message":"Synthetic edit rejection"})
    expect(row).to_be_visible()
    page.get_by_role("button",name="Cancel",exact=True).click()
    unroute_all()
    row.get_by_role("button",name="Edit",exact=True).click()
    page.get_by_label("Title",exact=True).fill("Confirmed edit")
    page.get_by_role("button",name="Save changes",exact=True).click()
    edited=page.get_by_role("listitem",name="Confirmed edit",exact=True)
    expect(edited.get_by_role("button",name="Edit",exact=True)).to_be_enabled()
    page.get_by_role("button",name="Undo reminder change").click()
    expect(row.get_by_role("button",name="Edit",exact=True)).to_be_enabled()
    route_all()
    page.once("dialog",lambda dialog:dialog.accept())
    with page.expect_request(lambda r:r.method=="DELETE" and "/api/reminders/" in r.url):
        row.get_by_role("button",name="Delete",exact=True).click()
    expect(row).to_have_count(0)
    pending.pop().fulfill(status=409,json={"message":"Synthetic delete rejection"})
    expect(row.get_by_role("button",name="Edit",exact=True)).to_be_enabled()
    unroute_all()
    page.once("dialog",lambda dialog:dialog.accept())
    row.get_by_role("button",name="Delete",exact=True).click()
    expect(row).to_have_count(0)
    expect(page.get_by_role("status").filter(has_text="Reminder deleted.")).to_be_visible()
    page.get_by_role("button",name="Undo reminder change").click()
    expect(row.get_by_role("button",name="Edit",exact=True)).to_be_enabled()
    print("PASS Chromium reminder create/edit/delete rollback and identity-preserving Undo")
