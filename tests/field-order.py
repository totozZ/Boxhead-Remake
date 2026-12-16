"""Verify keyboard and touch order in the wave 10 mutation entry."""
from playwright.sync_api import sync_playwright,expect
import os

base=os.getenv('REMAKE_URL','http://127.0.0.1:5174/')
with sync_playwright() as pw:
    b=pw.chromium.launch()
    page=b.new_page(has_touch=True,viewport=dict(width=844,height=390))
    page.goto(base+'?room=18&difficulty=5')
    expect(page.locator('#field-order')).to_be_visible()
    page.locator('#panel button').click()
    gun=page.locator('#gun')
    for key,label in [('2','WALL 5'),('3','UZI 100'),('5','UZI 100'),('1','PISTOL')]:
        page.keyboard.press(key)
        expect(gun).to_contain_text(label)
    for label in ['WALL 5','UZI 100','PISTOL']:
        page.locator('#cycle').tap()
        expect(gun).to_contain_text(label)
    page.keyboard.press('2')
    page.keyboard.press('/')
    expect(gun).to_have_text('WALL 4')
    page.goto(base+'?room=18&difficulty=1')
    expect(page.locator('#field-order')).to_be_hidden()
    page.locator('#panel button').click()
    page.keyboard.press('2')
    expect(gun).to_have_text('UZI 100')
    print('Mutation 2/3, touch, locked 5, wall placement and classic 2 passed')
    b.close()
