from playwright.sync_api import sync_playwright, expect
import os

base = os.getenv('REMAKE_URL','http://127.0.0.1:5174/')
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page()
    errors = []
    page.on('pageerror',lambda e: errors.append(str(e)))
    for mode in ['solo','coop']:
        page.goto(base+'?room=18&mode='+mode+'&difficulty=5')
        page.locator('button').click()
        expect(page.locator('#panel')).to_be_hidden()
        page.wait_for_timeout(4230)
        page.keyboard.down('ArrowRight')
        page.wait_for_timeout(1190)
        canvas = page.locator('canvas').first
        canvas.screenshot(path='.local/'+mode+'-leap.png')
        page.keyboard.up('ArrowRight')
        page.wait_for_timeout(350)
        canvas.screenshot(path='.local/'+mode+'-impact.png')
        page.wait_for_timeout(4990)
        canvas.screenshot(path='.local/'+mode+'-rain.png')
        page.wait_for_timeout(580)
        canvas.screenshot(path='.local/'+mode+'-debris.png')
        page.keyboard.press('p')
        expect(page.locator('strong')).to_have_text('PAUSED')
        page.keyboard.press('r')
        expect(page.locator('#panel')).to_be_hidden()
    assert not errors,errors
    print('Solo and coop wave 10, movement, pause, restart and canvas capture')
    browser.close()
