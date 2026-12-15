"""Exercise a production build on loopback with separate Chromium contexts."""
import os
import re
import subprocess
from playwright.sync_api import sync_playwright, expect


def run(browser, base, count):
    errors = []
    pages = [browser.new_page() for _ in range(count - 1)]
    pages.append(browser.new_page(is_mobile=True, has_touch=True, viewport={"width": 568, "height": 320}))
    host, phone = pages[0], pages[-1]
    for page in pages:
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script('''window.WebSocket = class extends WebSocket {
          constructor(...args) { super(...args); if(this.url.endsWith('/play')) window.peer=this; }
        }''')
    host.goto(base + '?mode=coop&room=18&difficulty=1')
    host.locator('#capacity').select_option('4')
    host.locator('#host').click()
    expect(host.locator('strong')).to_have_text(re.compile('房间 181[0-9]{6}'))
    for i, page in enumerate(pages):
        if i:
            page.goto(host.url)
        expect(page.locator('#summary')).to_contain_text(f'你是 P{i+1}')
        page.locator('#my-character').select_option(['Swat','Bond','GIJOE','Bambo'][i])
    expect(host.locator('#summary')).to_contain_text(f'{count}/4')
    for selector in ['#my-character', '#invite', 'button']:
        expect(phone.locator(selector)).to_be_in_viewport(ratio=1)

    def start():
        for page in pages:
            page.locator('button').click()
        for page in pages:
            expect(page.locator('#panel')).to_be_hidden()

    start()
    for i, page in enumerate(pages):
        expect(page.locator('#gun')).to_contain_text(f'P{i+1} PISTOL')
        if page == phone:
            page.locator('#cycle').tap()
        else:
            page.keyboard.press('3')
        expect(page.locator('#gun')).to_contain_text('UZI' if page == phone else 'SHOTGUN')
    extra = browser.new_page()
    extra.goto(host.url)
    expect(extra.locator('#summary')).to_contain_text('房间已满' if count == 4 else '对局已开始')
    extra.close()
    phone.locator('#shoot').tap()
    expect(phone.locator('#gun')).to_have_text(f'P{count} UZI 99')
    phone.evaluate('peer.close()')
    expect(host.locator('#summary')).to_contain_text('等待断线重连')
    for page in pages:
        expect(page.locator('button')).to_have_text('准备继续')
    phone.reload()
    expect(phone.locator('#gun')).to_have_text(f'P{count} UZI 99')
    expect(phone.locator('#summary')).to_contain_text(f'你是 P{count}')
    expect(host.locator('button')).to_have_text('准备继续')
    assert len({page.locator('canvas').first.evaluate('c=>c.toDataURL()') for page in pages}) == count
    start()
    host.keyboard.press('p')
    host.locator('#back').click()
    for page in pages[1:]:
        expect(page.locator('#summary')).to_have_text('房主已退出')
    print(count, 'players: lobby, input, late join, reconnect, cameras, host exit', flush=True)

    host.goto(base + '?online=013&capacity=4')
    expect(host.locator('strong')).to_have_text(re.compile('房间 013[0-9]{6}'))
    for page in pages[1:]:
        page.goto(host.url)
        expect(page.locator('button')).to_have_text('准备')
    start()
    expect(host.locator('button')).to_have_text('再来一局', timeout=90000)
    for page in pages:
        expect(page.locator('strong')).to_have_text(host.locator('strong').inner_text())
    start()
    for page in pages:
        expect(page.locator('output')).to_contain_text('WAVE 35')
    assert not errors, errors
    for page in pages:
        page.close()
    print(count, 'players: game over and rematch', flush=True)


with subprocess.Popen(['node', '.local/host/game.cjs'], stdout=subprocess.PIPE, text=True,
                      env={**os.environ, 'BOXHEAD_PORT':'0'}) as server:
    try:
        base = server.stdout.readline().strip()
        assert base.startswith('http://127.0.0.1:')
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for count in [4, 3, 2]:
                run(browser, base, count)
            browser.close()
    finally:
        server.terminate()
