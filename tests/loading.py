"""Check the standalone lobby transfer, media integrity and invitation retry on loopback."""
import base64
import gzip
import json
import os
from pathlib import Path
import subprocess
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright, expect


def verify_files(base):
    assets = Path('dist-remake/remake-assets')
    manifest = json.loads((assets / 'manifest.json').read_bytes())
    for name in ['browser.json', 'xsi.json']:
        url = base + 'remake-assets/' + name
        plain = urlopen(url).read()
        for accept, compressed in [('gzip, deflate', True), ('br, GZip;q=0.5', True),
                                   ('gzip;q=0, br', False), ('identity', False)]:
            with urlopen(Request(url, headers={'Accept-Encoding':accept})) as response:
                assert response.headers['Vary'] == 'Accept-Encoding'
                assert (response.headers.get('Content-Encoding') == 'gzip') == compressed
                body = response.read()
                assert (gzip.decompress(body) if compressed else body) == plain
        if name == 'xsi.json':
            assert plain == (assets/name).read_bytes()
        else:
            packed = json.loads(plain)
            assert packed['files'] == manifest['files'] and packed['symbols'] == manifest['symbols']
            images = [f for f in manifest['files'].values() if f.endswith('.png')]
            assert len(images) == len(packed['sprites']) == 123
            for image in images:
                assert base64.b64decode(packed['sprites'][image], validate=True) == (assets/image).read_bytes()


def run(browser, base):
    host = browser.new_page()
    host.add_init_script('''window.plays=[];
      window.Audio=class extends Audio {
        constructor(...args){super(...args); this.addEventListener('playing',()=>plays.push(this.src))}
      };''')
    host.goto(base + '?online=181&capacity=4')
    expect(host.locator('#summary')).to_contain_text('你是 P1', timeout=15000)
    host.wait_for_timeout(500)
    entries = host.evaluate('''()=>performance.getEntriesByType('resource').map(e=>({
      path:new URL(e.name).pathname, bytes:e.encodedBodySize}))''')
    total = sum(e['bytes'] for e in entries)
    print('Lobby resources', len(entries), 'encoded bytes', total)
    assert 0 < total < 1100000 and len(entries) <= 7, entries
    assert not any(e['path'].endswith(('.wav','.png')) for e in entries)
    guest = browser.new_page(has_touch=True, is_mobile=True, viewport={'width':320,'height':568})
    guest.route('**/remake-assets/browser.json', lambda route: route.abort(), times=1)
    guest.goto(host.url)
    expect(guest.locator('strong')).to_have_text('资源加载失败')
    expect(guest.locator('button')).to_have_text('重新加载')
    guest.locator('button').tap()
    expect(guest.locator('#summary')).to_contain_text('你是 P2')
    guest.locator('button').tap()
    host.locator('button').click()
    expect(host.locator('#panel')).to_be_hidden()
    host.keyboard.press('/')
    host.wait_for_function("plays.some(url=>url.endsWith('/558.wav'))",timeout=5000)
    print('All sprites, gzip negotiation, simulated mobile retry and delayed audio playback passed')


with subprocess.Popen(['node','.local/host/game.cjs'], env={**os.environ,'BOXHEAD_PORT':'0'},
                      stdout=subprocess.PIPE, text=True) as server:
    try:
        base = server.stdout.readline().strip()
        assert base.startswith('http://127.0.0.1:')
        verify_files(base)
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            run(browser, base)
            browser.close()
    finally:
        server.terminate()
