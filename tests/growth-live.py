"""Production bundle, ordinary controls, no replay hooks. Set REMAKE_URL to a loopback host."""
from playwright.sync_api import sync_playwright, expect
import os

with sync_playwright() as pw:
    browser=pw.chromium.launch()
    pages=[browser.new_page() for _ in range(4)]
    host=pages[0]
    errors=[]
    for p in pages:
        p.on('pageerror',lambda e: errors.append(str(e)))
    host.goto(os.environ['REMAKE_URL'])
    host.locator('#super-link').click()
    expect(host.locator('#difficulty')).to_have_value('6')
    host.locator('#mode').select_option('coop')
    host.locator('#capacity').select_option('4')
    host.locator('#host').click()
    for i,p in enumerate(pages):
        if i:
            p.goto(host.url)
        expect(p.locator('#summary')).to_contain_text(f'你是 P{i+1}')
    for p in reversed(pages):
        p.locator('#panel button').click()
    for p in pages:
        expect(p.locator('#panel')).to_be_hidden()
    host.keyboard.down('ArrowRight')
    host.keyboard.press('Slash')
    host.wait_for_timeout(450)
    host.keyboard.up('ArrowRight')
    host.wait_for_timeout(2300)
    expect(host.locator('#kills')).to_contain_text('18')
    host.screenshot(path='.local/growth-live.png')
    host.keyboard.press('p')
    for p in pages:
        expect(p.locator('#panel')).to_be_visible()
    assert not errors,errors
    print('Unmodified bundle, menu, four-seat super mode, movement, fire and pause')
    browser.close()
