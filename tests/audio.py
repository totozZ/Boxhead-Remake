"""Verify real Chromium playback events against npm run remake."""
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""
      window.plays = [];
      window.Audio = class extends Audio {
        constructor(url) {
          super(url);
          this.addEventListener('playing', () =>
            plays.push([this.src.split('/').pop(), this.volume]));
        }
      };
    """)
    page.goto("http://127.0.0.1:5174/?room=7")
    volume = page.locator("#volume")
    mute = page.locator("#mute")
    expect(page.locator("button")).to_be_visible()
    volume.press("ArrowLeft")
    expect(volume).to_have_value("99")
    page.wait_for_function("plays.some(([name,v]) => name === '564.wav' && v === 0.99)")
    mute.check()
    page.reload()
    expect(page.locator("button")).to_be_visible()
    expect(volume).to_have_value("99")
    expect(mute).to_be_checked()
    page.locator("button").click()
    page.keyboard.press("Space")
    page.wait_for_timeout(400)
    assert page.evaluate("plays.length") == 0
    page.keyboard.press("p")
    mute.uncheck()
    page.keyboard.press("r")
    expect(page.locator("strong")).to_have_text("GAME OVER", timeout=35000)
    page.wait_for_function("plays.some(([name]) => name === '563.wav')", timeout=3000)
    assert page.evaluate("plays.filter(([name]) => name === '563.wav').length") == 1
    assert not errors, errors
    print("Menu playback, saved volume, mute, restart and end sound passed")
    browser.close()
