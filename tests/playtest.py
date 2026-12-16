"""Loopback only. Never confirm a public tunnel in this test."""
import re
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect, Error


def launch(*extra):
    return subprocess.Popen(['node','.local/host/game.cjs','--playtest','--no-browser',*extra],
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding='utf8')


with launch('--public') as cancelled:
    cancelled.communicate('NO\n', timeout=10)
    assert cancelled.returncode == 0

with sync_playwright() as pw, launch() as server:
    try:
        assert '网页版本' in server.stdout.readline()
        url = server.stdout.readline().strip()
        assert url.startswith('http://127.0.0.1:') and 'access=' in url
        base = 'http://' + urlsplit(url).netloc
        browser = pw.chromium.launch()
        host = browser.new_page()
        guest = browser.new_page(is_mobile=True, has_touch=True, viewport={'width':390,'height':844})
        assert guest.request.get(base + '/health').status == 403
        assert guest.request.get(base + '/remake-assets/room.json').status == 403
        guest.goto(base)
        assert guest.evaluate('''() => new Promise(resolve=>{
          const ws = new WebSocket('ws://'+location.host+'/play');
          ws.onerror = () => resolve(true);
          ws.onopen = () => resolve(false);
        })''')
        host.add_init_script('''Object.defineProperty(navigator,'clipboard',{
          value:{writeText:async text=>window.inviteText=text}})''')
        errors = []
        host.on('pageerror', lambda error: errors.append(str(error)))
        host.on('response', lambda r: errors.append((urlsplit(r.url).path, r.status)) if r.status >= 400 else None)
        host.goto(url)
        try:
            expect(host.locator('#host')).to_be_visible(timeout=12000)
            expect(host.locator('#capacity')).to_have_value('4')
        except AssertionError:
            print('Host initialization:', host.locator('strong').inner_text(), errors)
            raise
        host.locator('#host').click()
        expect(host.locator('strong')).to_have_text(re.compile('房间 [0-9]{9}'))
        host.locator('#invite').click()
        invite = host.evaluate('inviteText')
        assert 'access=' in invite and 'online=' in invite
        assert host.evaluate('history.state.key') not in invite
        guest.add_init_script("Object.defineProperty(navigator,'clipboard',{value:undefined})")
        guest.goto(invite)
        expect(guest.locator('#summary')).to_contain_text('你是 P2')
        assert 'access=' not in guest.url
        others = [browser.new_page() for _ in range(2)]
        for i, player in enumerate(others, start=3):
            player.goto(invite)
            expect(player.locator('#summary')).to_contain_text(f'你是 P{i}')
            player.locator('button').click()
        def check_feedback(page, report, seat):
            assert re.search(r'Boxhead 网页内测 · [a-f0-9]{8}', report)
            assert f'4 人 · P{seat}' in report and '复现步骤' in report
            for private in [page.evaluate('history.state.key'), page.evaluate('history.state.code'),
                            page.locator('meta[name=playtest]').get_attribute('content'), base, 'access=']:
                assert private not in report

        expect(host.locator('#summary')).to_contain_text('4/4')
        host.locator('#feedback').click()
        check_feedback(host, host.evaluate('inviteText'), 1)
        for w,h in [(320,568),(568,320)]:
            guest.set_viewport_size({'width':w,'height':h})
            for selector in ['#feedback','#back','button','#invite']:
                expect(guest.locator(selector)).to_be_in_viewport(ratio=.99)
            guest.locator('#feedback').tap()
            field = guest.locator('#feedback-copy textarea')
            expect(field).to_be_visible()
            check_feedback(guest,field.input_value(),2)
            assert f'{w}×{h}' in field.input_value()
            guest.locator('#feedback-copy input').tap()
        host.locator('button').click()
        guest.locator('button').tap()
        for i, player in enumerate(others, start=3):
            expect(player.locator('#gun')).to_contain_text(f'P{i}')
        expect(guest.locator('#panel')).to_be_hidden()
        expect(guest.locator('#gun')).to_contain_text('P2')
        expect(guest.locator('#feedback')).to_be_hidden()
        expect(host.locator('#frameinfo')).to_contain_text('FPS')
        expect(host.locator('#netinfo')).to_contain_text('快照')
        guest.locator('#pause-touch').tap()
        expect(host.locator('button')).to_have_text('准备继续')
        host.locator('#feedback').click()
        report = host.evaluate('inviteText')
        check_feedback(host,report,1)
        assert 'FPS' in report and '快照' in report
        assert host.request.get(base+'/health').json() == {'rooms':1,'clients':4}
        server.communicate('\n',timeout=10)
        assert server.returncode == 0
        expect(host.locator('#invite')).to_be_hidden()
        try:
            guest.request.get(invite, timeout=5000)
        except Error as exc:
            assert 'ECONNREFUSED' in str(exc), str(exc)
        else:
            raise AssertionError('old link still responds')
        browser.close()
        print('Loopback invitation, HTTP/WS gate, phone emulation, play, shutdown and public cancellation passed')
    finally:
        if server.poll() is None:
            server.terminate()
