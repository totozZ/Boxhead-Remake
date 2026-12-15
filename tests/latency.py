"""Simulate a 500 ms round trip on loopback. Measure actual rendered camera movement."""
import os
import subprocess
from playwright.sync_api import sync_playwright, expect

instrument = '''
const translate = CanvasRenderingContext2D.prototype.translate;
window.samples = [];
CanvasRenderingContext2D.prototype.translate = function(x,y) {
  if (this.canvas === document.querySelector("canvas") && x < -500 && y < -500)
    samples.push([performance.now(),-x]);
  return translate.call(this,x,y);
};
window.WebSocket = class extends WebSocket {
  set onmessage(fn){
    super.onmessage = event => setTimeout(()=>fn(event),250);
  }
  send(data) {
    const m = JSON.parse(data);
    if(m.type === 'input' && m.x && !window.firstInput) window.firstInput = performance.now();
    setTimeout(()=>{if(this.readyState===1)super.send(data)},250);
  }
};
window.addEventListener('keydown',e=>{ if(e.code==='ArrowRight') window.downAt=performance.now() });
'''


def test(browser, url):
    host = browser.new_page()
    guest = browser.new_page()
    host.add_init_script(instrument)
    host.goto(url+'?online=180&capacity=4')
    expect(host.locator('#summary')).to_contain_text('你是 P1')
    guest.goto(host.url)
    expect(guest.locator('#summary')).to_contain_text('你是 P2')
    host.locator('button').click()
    guest.locator('button').click()
    expect(host.locator('#panel')).to_be_hidden()
    host.wait_for_function('samples.length > 25',timeout=8000)
    host.evaluate('window.initial = samples.at(-1)[1]; samples.length=0')
    host.keyboard.down('ArrowRight')
    host.wait_for_timeout(800)
    host.keyboard.up('ArrowRight')
    host.wait_for_timeout(1300)
    ms, travel, settled, sent = host.evaluate('''()=>{
      const moved = samples.find(([t,x])=>t>=downAt && x>initial);
      return [moved ? moved[0]-downAt : -1, samples.at(-1)[1]-initial,
        samples.at(-1)[1],firstInput-downAt];
    }''')
    print(f'500ms simulated RTT, send {sent:.1f}ms, first drawn movement {ms:.1f}ms, travel {travel}px')
    print(host.locator('#netinfo').inner_text())
    assert 0 <= ms < 150 and travel > 55
    host.keyboard.press('p')
    expect(host.locator('button')).to_have_text('准备继续')
    assert host.evaluate('samples.at(-1)[1]') == settled
    assert '旧输入 0' in host.locator('#netinfo').inner_text()
    print('Settled camera matches authoritative pause checkpoint')


with subprocess.Popen(['node','.local/host/game.cjs'], env={**os.environ,'BOXHEAD_PORT':'0'},
                      stdout=subprocess.PIPE, text=True) as server:
    try:
        base = server.stdout.readline().strip()
        assert base.startswith('http://127.0.0.1:')
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            test(browser, base)
            browser.close()
    finally:
        server.terminate()
