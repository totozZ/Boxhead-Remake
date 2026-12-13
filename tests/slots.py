"""Check third-slot input, animation, sound and reset on the local Vite app."""
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(error.stack))
    page.add_init_script("""
      window.plays = [];
      window.Audio = class extends Audio {
        constructor(url) {
          super(url);
          this.addEventListener('playing', () => plays.push(this.src.split('/').pop()));
        }
      };
    """)
    page.goto("http://127.0.0.1:5174/?difficulty=1")
    page.locator("button").click()
    gun = page.locator("#gun")
    page.keyboard.press("3")
    expect(gun).to_have_text("SHOTGUN 20")
    page.keyboard.down("ArrowUp")
    page.keyboard.press("Space")
    expect(gun).to_have_text("SHOTGUN 19")
    page.wait_for_function("plays.includes('561.wav')", timeout=3000)
    page.keyboard.up("ArrowUp")
    page.keyboard.press(",")
    expect(gun).to_have_text("UZI 100")
    page.keyboard.press(".")
    expect(gun).to_have_text("SHOTGUN 19")
    page.keyboard.press("r")
    expect(gun).to_contain_text("PISTOL")
    page.keyboard.press("3")
    expect(gun).to_have_text("SHOTGUN 20")
    assert not errors, errors
    print("Third slot, sound, cycling and restart passed")
    browser.close()
