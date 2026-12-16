"""Simulate a 500 ms round trip on loopback. Measure actual rendered camera movement."""
import os
import subprocess
from playwright.sync_api import sync_playwright, expect

instrument = '''
const translate = CanvasRenderingContext2D.prototype.translate;
window.samples = [];
window.arrivals = [];
let delay = 0;
window.edges = [];
let pendingEdge;
for (const type of ['keydown','keyup']) window.addEventListener(type, e=>{
  if (e.code==='ArrowRight') pendingEdge={time:performance.now(),x:type==='keydown'?1:0};
});

CanvasRenderingContext2D.prototype.translate = function(x,y) {
  if (this.canvas === document.querySelector("canvas") && x < -500 && y < -500)
    samples.push([performance.now(),-x]);
  return translate.call(this,x,y);
};
window.WebSocket = class extends WebSocket {
  set onmessage(fn){
    super.onmessage = event => {
      const ms = window.jitter ? [10,36,18,32][delay++ % 4] : 250;
      setTimeout(()=>{
        if(typeof event.data !== 'string') arrivals.push(performance.now());
        fn(event);
      },ms);
    };
  }
  send(data) {
    const m = JSON.parse(data);
    if(m.type==='input' && pendingEdge && m.x===pendingEdge.x){
      edges.push(performance.now()-pendingEdge.time);
      pendingEdge=undefined;
    }
    if(m.type === 'input' && m.x && !window.firstInput) window.firstInput = performance.now();
    if(m.type === 'input' && !m.x && window.upAt && !window.stoppedAt) window.stoppedAt = performance.now();
    setTimeout(()=>{if(this.readyState===1)super.send(data)},window.jitter ? 25 : 250);
  }
};
window.addEventListener('keyup',e=>{ if(e.code==='ArrowRight') window.upAt=performance.now() });
window.addEventListener('keydown',e=>{ if(e.code==='ArrowRight') window.downAt=performance.now() });
'''


def test(browser, url, jitter=False):
    host = browser.new_page()
    guest = browser.new_page()
    host.add_init_script('window.jitter='+str(jitter).lower()+';'+instrument)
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
    if jitter:
        host.wait_for_timeout(1200)
        host.keyboard.up('ArrowRight')
        host.keyboard.down('ArrowLeft')
        host.wait_for_timeout(1200)
        host.keyboard.up('ArrowLeft')
        stats = host.evaluate('''() => {
          const p95 = list => list.sort((a,b)=>a-b)[Math.floor(list.length*.95)];
          const gaps = list => list.slice(1).map((v,i)=>v-list[i]);
          const run = samples.filter(([t])=>t>=downAt+100);
          const dx = gaps(run.map(s=>s[1]));
          return {packetP95:p95(gaps(arrivals)), drawP95:p95(gaps(run.map(s=>s[0]))),
            jumpP95:p95(dx.map(Math.abs)), right:dx.filter(v=>v>0).length,
            left:dx.filter(v=>v<0).length, peak:Math.max(...run.map(s=>s[1]))-initial};
        }''')
        print('Loopback + simulated jitter',stats,flush=True)
        assert stats['peak'] > 100 and min(stats['left'],stats['right']) > 32
        assert stats['jumpP95'] <= 4
        host.evaluate('edges.length=0')
        for i in range(12):
            host.keyboard.down('ArrowRight')
            host.wait_for_timeout(63+i*3)
            host.keyboard.up('ArrowRight')
            host.wait_for_timeout(61+i*2)
        times = sorted(host.evaluate('edges'))
        assert len(times) == 24, times
        print(f'24 start/stop events, median {times[12]:.1f}ms, P95 {times[22]:.1f}ms')
        assert times[22] < 60
        return
    host.wait_for_timeout(800)
    host.keyboard.up('ArrowRight')
    host.wait_for_timeout(1300)
    ms, travel, settled, sent = host.evaluate('''()=>{
      const moved = samples.find(([t,x])=>t>=downAt && x>initial);
      return [moved ? moved[0]-downAt : -1, samples.at(-1)[1]-initial,
        samples.at(-1)[1],firstInput-downAt];
    }''')
    print(f'500ms simulated RTT, send {sent:.1f}ms, first drawn movement {ms:.1f}ms, travel {travel}px')
    stop = host.evaluate('stoppedAt-upAt')
    print(f'Stop sent after {stop:.1f}ms')
    assert 0 <= stop < 100 and 0 <= sent < 100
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
            test(browser, base, True)
            browser.close()
    finally:
        server.terminate()
