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
