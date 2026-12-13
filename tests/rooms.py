"""Run against npm run remake after extracting all rooms."""
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 900, "height": 680})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:5174/")
    page.locator('#modes a[href="?mode=solo"]').click()
    links = page.locator("nav a")
    expect(links).to_have_count(18)
    for number in range(1, 19):
        links.nth(number - 1).click()
        expect(page.locator("nav a[aria-current]")).to_have_attribute(
            "href", f"http://127.0.0.1:5174/?room={number}&character=Bambo"
        )
        page.locator("button").click()
        page.wait_for_function("!document.querySelector('output').textContent.includes('0.0 s')")
        page.keyboard.press("p")
        expect(page.locator("strong")).to_have_text("PAUSED")
    assert not errors, errors
    print("18 rooms selected, started and paused")
    browser.close()
