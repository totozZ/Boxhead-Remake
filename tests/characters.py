"""Browser regression for the local remake server (npm run remake)."""
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:5174/")
    page.locator('#modes a[href="?mode=solo"]').click()
    choices = page.locator("#characters label")
    expect(choices).to_have_count(8)
    frames = set()
    for label in choices.all():
        label.click()
        frames.add(page.locator("canvas").first.evaluate("canvas => canvas.toDataURL()"))
    assert len(frames) == 8
    page.locator("button").click()
    page.keyboard.down("ArrowLeft")
    page.wait_for_timeout(300)
    page.keyboard.up("ArrowLeft")
    page.keyboard.press("p")
    expect(page.locator("strong")).to_have_text("PAUSED")
    before = page.locator("output").inner_text()
    choices.nth(1).click()
    page.keyboard.press("ArrowRight")
    selected = page.locator('#characters input[value="GIJOE"]')
    expect(selected).to_be_checked()
    assert page.locator("output").inner_text() == before
    page.keyboard.press("Enter")
    expect(page.locator("#panel")).to_be_hidden()
    page.keyboard.press("r")
    page.keyboard.press("p")
    expect(selected).to_be_checked()
    page.locator("nav a").last.click()
    expect(selected).to_be_checked()
    assert "room=18" in page.url and "character=GIJOE" in page.url
    assert not errors, errors
    print("Eight distinct player renders, pause, keyboard, restart and map selection passed")
    browser.close()
