"""Exercise all ten slots on the local Vite app."""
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
    page.goto("http://127.0.0.1:5174/?mode=duel&room=18")
    page.locator("button").click()
    for digit, label, amount, sound in [
        ('4','BARREL',40,549), ('5','GRENADE',80,552), ('6','WALL',20,549),
        ('7','MINE',40,557), ('8','ROCKET',80,560), ('9','CHARGE',40,557),
        ('0','RAILGUN',60,559)
    ]:
        page.keyboard.press('r')
        expect(gun).to_contain_text('PISTOL')
        page.evaluate('plays.length=0')
        page.keyboard.press(digit)
        expect(gun).to_have_text(f'P1 {label} {amount}')
        page.keyboard.down('/')
        if digit=='5':
            page.wait_for_timeout(340)
            expect(gun).to_have_text('P1 GRENADE 80')
        page.keyboard.up('/')
        expect(gun).to_have_text(f'P1 {label} {amount-1}')
        page.wait_for_function('id=>plays.includes(id+".wav")',arg=sound,timeout=3000)
        if digit=='9':
            page.keyboard.press('/')
            page.wait_for_function("plays.includes('550.wav') && plays.includes('548.wav')")
        expect(page.locator('#gun2')).to_have_text('P2 PISTOL ∞')
    page.keyboard.press('.')
    expect(gun).to_contain_text('PISTOL')
    page.keyboard.press('q')
    expect(page.locator('#gun2')).to_have_text('P2 RAILGUN 60')
    assert not errors, errors
    print("All ten slots, sound, release, cycling and restart passed")
    browser.close()
