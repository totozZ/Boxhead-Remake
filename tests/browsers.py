"""One loopback playtest with three browser engines and four isolated seats."""
import re
import subprocess
from playwright.sync_api import sync_playwright, expect

expect.set_options(timeout=12000)


def check(pw, url):
    chromium, firefox, webkit = [engine.launch() for engine in [pw.chromium, pw.firefox, pw.webkit]]
    print('Chromium', chromium.version, 'Firefox', firefox.version, 'WebKit', webkit.version, flush=True)
    host = chromium.new_page()
    desktop = firefox.new_page()
    mobile = dict(has_touch=True, is_mobile=True, viewport={'width':390, 'height':844})
    pages = [host, desktop, chromium.new_page(**mobile), webkit.new_page(**mobile)]
    errors = []
    for page in pages:
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.set_default_timeout(12000)
    host.add_init_script('''Object.defineProperty(navigator,'clipboard',{
      value:{writeText:async text=>window.link=text}})''')
    host.goto(url)
    host.locator('#difficulty').select_option('1')
    host.locator('#host').click()
    expect(host.locator('#summary')).to_contain_text('你是 P1')
    host.locator('#invite').click()
    invite = host.evaluate('link')
    for i, page in enumerate(pages[1:], start=2):
        page.goto(invite)
        expect(page.locator('#summary')).to_contain_text(f'你是 P{i}')
        page.locator('#my-character').select_option(['Swat','Bond','GIJOE','Bambo'][i-1])
        assert 'access=' not in page.url
    expect(host.locator('#teammate')).to_contain_text('P4 BAMBO')

    def start():
        for i, page in enumerate(pages):
            if i < 2:
                page.locator('button').click()
            else:
                page.locator('button').tap()
        for page in pages:
            expect(page.locator('#panel')).to_be_hidden()

    start()
    desktop.keyboard.press('3')
    expect(desktop.locator('#gun')).to_have_text('P2 SHOTGUN 20')
    for index, phone in enumerate(pages[2:], start=3):
        expect(phone.locator('#gun')).to_contain_text(f'P{index} PISTOL')
        for w,h in [(390,844),(844,390),(320,568),(568,320)]:
            phone.set_viewport_size({'width':w, 'height':h})
            phone.wait_for_function('''() => {
                const c=document.querySelector('canvas');
                return innerWidth>innerHeight ? Math.abs(c.width/c.height-innerWidth/innerHeight)<.01
                                              : c.width===640 && c.height===480;
            }''',timeout=3500)
            for selector in ['#stick','#shoot','#cycle','#pause-touch','canvas']:
                expect(phone.locator(selector).first).to_be_in_viewport(ratio=.99)
            assert phone.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert phone.evaluate('document.querySelector("canvas").clientWidth === innerWidth')
        scale = phone.evaluate('visualViewport.scale')
        for _ in range(6):
            phone.locator('#shoot').tap()
        assert phone.evaluate('visualViewport.scale') == scale
        assert phone.locator('#shoot').evaluate('''e=>!e.dispatchEvent(
            new Event("touchend",{cancelable:true,bubbles:true}))''')
        phone.wait_for_timeout(450)
        phone.locator('#cycle').tap()
        expect(phone.locator('#gun')).to_have_text(f'P{index} UZI 100')
        phone.locator('#shoot').tap()
        expect(phone.locator('#gun')).to_have_text(f'P{index} UZI 99')
    pages[3].locator('#pause-touch').tap()
    for page in pages:
        expect(page.locator('button')).to_have_text('准备继续')
        expect(page.locator('button')).to_be_in_viewport(ratio=.99)
    with desktop.expect_popup() as opened:
        desktop.evaluate("url => { window.open(url, '_blank'); }", invite)
    extra = opened.value
    expect(extra.locator('#summary')).to_have_text('房间已满')
    extra.close()
    for index in [3,1,2]:
        page = pages[index]
        if index == 2:
            # Force a missing history entry to exercise recovery independently of browser version.
            page.evaluate("history.replaceState(null, '')")
        if index == 1:
            # Playwright Firefox page.reload() reports a fresh navigation here.
            # Test the browser's reload path and verify its classification.
            with page.expect_navigation():
                page.evaluate('location.reload()')
            assert page.evaluate("performance.getEntriesByType('navigation')[0].type") == 'reload'
        else:
            page.reload()
        expect(page.locator('#summary')).to_contain_text(f'你是 P{index+1}')
        expect(page.locator('#gun')).to_have_text('P2 SHOTGUN 20' if index == 1 else f'P{index+1} UZI 99')
        assert page.evaluate("history.state.key && !location.href.includes(history.state.key)")
    start()
    desktop.keyboard.press('p')
    desktop.locator('#back').click()
    expect(host.locator('#teammate')).to_contain_text('P2 已离开')
    host.locator('#back').click()
    for page in pages[2:]:
        expect(page.locator('#summary')).to_have_text('房主已退出')
        assert page.evaluate("!sessionStorage.getItem('boxhead-remake.reload-seat.v1')")
    assert not errors, errors
    for browser in [webkit,firefox,chromium]:
        browser.close()
    print('Four seats: invitation, rotation, controls, pause, recovery and departures passed')


with sync_playwright() as pw, subprocess.Popen(
        ['node','.local/host/game.cjs','--playtest','--no-browser'],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding='utf8') as server:
    try:
        assert '网页版本' in server.stdout.readline()
        url = server.stdout.readline().strip()
        assert re.match(r'^http://127[.]0[.]0[.]1:[0-9]+/', url)
        check(pw, url)
    finally:
        server.communicate('\n',timeout=10)
