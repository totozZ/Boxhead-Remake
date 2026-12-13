"""Run after npm run extract and npm run remake."""
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 960, "height": 760})
    errors = []
    page.on("pageerror", lambda error: errors.append(error.stack))
    page.goto("http://127.0.0.1:5174/?difficulty=1")
    page.locator("#mode").select_option("coop")
    page.locator("#skin2").select_option("Bambo")
    page.locator("nav a").last.click()
    expect(page.locator("#mode")).to_have_value("coop")
    expect(page.locator("#skin2")).to_have_value("Bambo")
    page.locator("button").click()
    page.keyboard.press("2")
    page.keyboard.press("q")
    expect(page.locator("#gun")).to_have_text("P1 UZI 100")
    expect(page.locator("#gun2")).to_have_text("P2 SHOTGUN 20")
    for key in ["ArrowLeft", "d", "/", "Space"]:
        page.keyboard.down(key)
    page.wait_for_timeout(450)
    for key in ["ArrowLeft", "d", "/", "Space"]:
        page.keyboard.up(key)
    expect(page.locator("#gun2")).to_have_text("P2 SHOTGUN 19")
    assert int(page.locator("#gun").inner_text().split()[-1]) < 100
    page.keyboard.press("p")
    expect(page.locator("strong")).to_have_text("PAUSED")
    page.keyboard.press("r")
    expect(page.locator("#gun2")).to_contain_text("PISTOL")
    page.keyboard.press("p")
    page.locator("nav a").first.click()
    expect(page.locator("#mode")).to_have_value("coop")
    page.locator("#mode").select_option("solo")
    expect(page.locator("#second")).to_be_hidden()
    assert not errors, errors
    print("Co-op controls, two inventories, pause, reset, navigation and solo passed")
    browser.close()
