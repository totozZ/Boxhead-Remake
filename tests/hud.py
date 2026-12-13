"""Check HUD timing and end-of-game flow against npm run remake."""
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 920, "height": 720})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:5174/?replay=878")
    score = page.locator("#score")
    timer = page.locator("#timer")
    expect(score).to_have_text("000000000900")
    expect(page.locator("#multiple")).to_have_text("×3")
    expect(page.locator("#next")).to_contain_text("UZI")
    page.keyboard.press("Enter")
    page.wait_for_timeout(220)
    page.keyboard.press("p")
    summary = page.locator("#summary")
    expect(summary).to_contain_text("最高 ×3")
    frozen = timer.get_attribute("style")
    page.wait_for_timeout(200)
    assert timer.get_attribute("style") == frozen
    page.keyboard.press("r")
    expect(score).to_have_text("000000000000")
    expect(page.locator("#multiple")).to_have_text("×1")
    page.goto("http://127.0.0.1:5174/?room=7")
    page.locator("button").click()
    expect(page.locator("strong")).to_have_text("GAME OVER", timeout=35000)
    expect(summary).to_contain_text("16.3 秒")
    page.locator("button").click()
    expect(page.locator("#panel")).to_be_hidden()
    expect(page.locator("#kills")).to_have_text("0 / 10")
    assert not errors, errors
    print("HUD, pause, reset, defeat and restart passed")
    browser.close()
