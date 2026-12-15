"""Loopback group membership, including the actual 30-second reservation."""
import json
import os
import re
import subprocess
import time
from playwright.sync_api import sync_playwright, expect


expect.set_options(timeout=15000)


def run(browser, base):
    errors = []

    def new_page():
        page = browser.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        return page

    host = new_page()
    host.goto(base + '?online=181&capacity=4')
    expect(host.locator('strong')).to_have_text(re.compile('房间 181[0-9]{6}'))
    link = host.url

    def join(index):
        page = new_page()
        page.goto(link)
        expect(page.locator('#summary')).to_contain_text('你是 P' + str(index))
        return page

    def start(*players):
        for page in players:
            page.locator('button').click()
        for page in players:
            expect(page.locator('#panel')).to_be_hidden()

    second, third, fourth = join(2), join(3), join(4)
    second.locator('#back').click()
    expect(fourth.locator('#teammate')).to_contain_text('P2 已离开')
    expect(host.locator('#summary')).to_contain_text('3/4')
    second = join(2)
    fourth.locator('#my-character').select_option('Bambo')
    start(host, second, third, fourth)
    fourth.keyboard.press('2')
    expect(fourth.locator('#gun')).to_have_text('P4 UZI 100')
    fourth.keyboard.press('/')
    expect(fourth.locator('#gun')).to_have_text('P4 UZI 99')
    second.keyboard.press('p')
    expect(host.locator('button')).to_have_text('准备继续')
    second.locator('#back').click()
    expect(fourth.locator('#teammate')).to_contain_text('P2 已离开')
    expect(fourth.locator('#gun')).to_have_text('P4 UZI 99')
    start(host, third, fourth)
    saved = third.evaluate('history.state')
    then = time.monotonic()
    third.close()
    expect(host.locator('#summary')).to_contain_text('等待断线重连')
    expect(host.locator('button')).to_be_hidden()
    expect(fourth.locator('#teammate')).to_contain_text('P3 已离开', timeout=35000)
    elapsed = time.monotonic() - then
    assert 29.9 <= elapsed < 35, elapsed
    expect(host.locator('#summary')).to_contain_text('2/4')
    stale = new_page()
    stale.add_init_script('history.replaceState(' + json.dumps(saved) + ', "")')
    stale.goto(link)
    expect(stale.locator('#summary')).to_have_text('重连超时')
    stale.close()
    fourth.reload()
    expect(fourth.locator('#summary')).to_contain_text('你是 P4')
    expect(fourth.locator('#my-character')).to_have_value('Bambo')
    expect(fourth.locator('#gun')).to_have_text('P4 UZI 99')
    expect(host.locator('button')).to_have_text('准备继续')
    start(host, fourth)
    expect(fourth.locator('#gun')).to_have_text('P4 UZI 99')
    host.keyboard.press('p')
    host.locator('#back').click()
    expect(fourth.locator('#summary')).to_have_text('房主已退出')
    print(f'Vacancy, guest exit, expiry {elapsed:.2f}s, stale key, P4 recovery and host exit passed', flush=True)

    host.goto(base + '?online=013&capacity=3')
    expect(host.locator('strong')).to_have_text(re.compile('房间 013[0-9]{6}'))
    link = host.url
    second, third = join(2), join(3)
    start(host, second, third)
    expect(host.locator('button')).to_have_text('再来一局', timeout=90000)
    second.locator('#back').click()
    expect(third.locator('#teammate')).to_contain_text('P2 已离开')
    start(host, third)
    expect(third.locator('#gun')).to_contain_text('P3 PISTOL')
    expect(host.locator('output')).to_contain_text('WAVE 35')
    third.keyboard.press('p')
    third.locator('#back').click()
    expect(host.locator('#summary')).to_have_text('队友已退出')
    assert not errors, errors
    print('Rematch with P1/P3 and last guest exit passed')


with subprocess.Popen(['node','.local/host/game.cjs'], stdout=subprocess.PIPE, text=True,
                      env={**os.environ, 'BOXHEAD_PORT':'0'}) as server:
    try:
        base = server.stdout.readline().strip()
        assert base.startswith('http://127.0.0.1:')
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            run(browser, base)
            browser.close()
    finally:
        server.terminate()
