"""Run after npm run extract and npm run remake."""
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 960, "height": 760})
    errors = []
    page.on("pageerror", lambda error: errors.append(error.stack))
    page.goto("http://127.0.0.1:5174/")
    page.locator("#mode").select_option("duel")
    expect(page.locator("#target")).to_have_value("10")
    expect(page.locator("#difficulty")).to_be_hidden()
    page.locator("#target").select_option("5")
    links = page.locator("nav a").evaluate_all("links => links.map(a => a.href)")
    assert len(links) == 18
    for link in links:
        page.goto(link)
        expect(page.locator("button")).to_be_visible()
        expect(page.locator("#target")).to_have_value("5")
        expect(page.locator("#mode")).to_have_value("duel")
    page.locator("button").click()
    page.keyboard.press("3")
    page.keyboard.press("e")
    expect(page.locator("#gun")).to_contain_text("SHOTGUN")
    expect(page.locator("#gun2")).to_contain_text("UZI")
    page.screenshot(path=".local/duel.png")
    page.keyboard.press("p")
    expect(page.locator("strong")).to_have_text("PAUSED")
    page.keyboard.press("r")
    expect(page.locator("#gun2")).to_contain_text("PISTOL")
    assert not errors, errors
    browser.close()
    print("18 duel rooms, target, inventories, pause and reset passed")
