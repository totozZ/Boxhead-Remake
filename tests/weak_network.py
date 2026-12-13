"""Exercise the actual room server with an impaired WebSocket client on 5174."""
from playwright.sync_api import sync_playwright, expect
import os, re

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    a, b = browser.new_page(), browser.new_page()
    errors = []
    for page in (a,b):
        page.on("pageerror",lambda e:errors.append(str(e)))
    b.add_init_script("""
      window.stops=0;
      const pause=HTMLMediaElement.prototype.pause;
      HTMLMediaElement.prototype.pause=function(){stops++;return pause.call(this)};
      window.WebSocket = class extends WebSocket {
        constructor(...args) {
          super(...args);
          if (this.url.endsWith('/play')) window.peer=this;
        }
        set onmessage(fn) {
          if (!this.url.endsWith('/play')) { super.onmessage=fn; return; }
          super.onmessage=e=>{
            const frame=typeof e.data==='string' ? null : new DataView(e.data).getUint32(0);
            if(this.stall && frame) return;
            const m=frame===null ? JSON.parse(e.data) :
              {type:frame===0 ? 'lobby' : 'state',frame};
            if(this.missStart && m.type==='start') {
              setTimeout(()=>this.close(),400);
              return;
            }
            if(m.type==='state' && m.frame%4===0) return;
            setTimeout(()=>fn(e),120);
            if(m.type==='state' && m.frame%7===0) setTimeout(()=>fn(e),215);
          };
        }
        send(text) {
          if(!this.url.endsWith('/play')) return super.send(text);
          const m=JSON.parse(text);
          if(m.type==='input') {
            window.sentCount=(window.sentCount||0)+1;
            if(m.weapon===3) { setTimeout(()=>super.send(text),700);return; }
          }
          setTimeout(()=>{if(this.readyState===1)super.send(text)},70);
        }
      };
    """)
    a.goto(os.getenv('REMAKE_URL','http://127.0.0.1:5174/')+'?room=18&mode=coop&difficulty=1')
    a.locator('#host').click()
    expect(a.locator('strong')).to_have_text(re.compile('房间 [0-9]{9}'))
    b.goto(a.url)
    def start():
        a.locator('button').click()
        b.locator('button').click()
        expect(b.locator('#panel')).to_be_hidden()
    start()
    b.keyboard.press('2')
    for p in (a,b):
        expect(p.locator('#gun2')).to_have_text('P2 UZI 100')
    b.keyboard.press('3')
    b.wait_for_timeout(1300)
    assert b.evaluate("sentCount") < 19
    for p in (a,b):
        expect(p.locator('#gun2')).to_have_text('P2 UZI 100')
    expect(b.locator('#netinfo')).to_contain_text(re.compile('旧输入 [1-9]'))
    expect(b.locator('#netinfo')).to_contain_text(re.compile('缺帧 [1-9]'))
    print(b.locator('#netinfo').inner_text())
    info = b.locator('#frameinfo')
    expect(info).to_contain_text(re.compile(r'\d+ FPS · 逻辑 \d+Hz · P95 \d+ms · 绘制'))
    fps, logic = map(int,re.findall(r'\d+',info.inner_text())[:2])
    assert 0 < fps < logic, info.inner_text()
    print(info.inner_text())
    b.keyboard.down('d')
    b.wait_for_timeout(450)
    before = b.evaluate("""()=>{
      const prior=stops;
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
      if(stops<=prior) throw Error('Audio not stopped before pause acknowledgement');
      return sentCount;
    }""")
    expect(b.locator('button')).to_have_text('准备继续')
    assert b.evaluate("sentCount")==before
    b.keyboard.up('d')
    b.evaluate("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))")
    assert a.locator('output').inner_text() == b.locator('output').inner_text()
    assert a.locator('canvas').first.evaluate('c=>c.toDataURL()') == b.locator('canvas').first.evaluate('c=>c.toDataURL()')
    start()
    b.evaluate('peer.stall=true')
    expect(b.locator('#summary')).to_contain_text('画面同步中断',timeout=6000)
    expect(a.locator('#summary')).to_contain_text('等待断线重连')
    expect(b.locator('button')).to_have_text('准备继续')
    start()
    expect(b.locator('#netinfo')).to_contain_text('重连 1')
    expect(b.locator('#gun2')).to_have_text('P2 UZI 100')
    b.evaluate('peer.missStart=true')
    a.keyboard.press('p')
    expect(b.locator('button')).to_have_text('准备继续')
    a.locator('button').click()
    b.locator('button').click()
    expect(a.locator('#panel')).to_be_hidden()
    expect(a.locator('#summary')).to_contain_text('等待断线重连')
    expect(b.locator('button')).to_have_text('准备继续')
    assert a.locator('canvas').first.evaluate('c=>c.toDataURL()') == b.locator('canvas').first.evaluate('c=>c.toDataURL()')
    b.evaluate("window.oldPeer=peer;dispatchEvent(new Event('offline'))")
    expect(b.locator('strong')).to_have_text('网络已断开')
    b.evaluate("dispatchEvent(new Event('online'))")
    assert b.evaluate("oldPeer!==peer")
    expect(b.locator('button')).to_have_text('准备继续')
    # Miss the online event while suspended. Remain offline until the next foreground check.
    b.evaluate('''() => {
      window.oldPeer=peer;
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
      dispatchEvent(new Event('offline'));
      Object.defineProperty(navigator,'onLine',{value:false,configurable:true});
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }''')
    expect(b.locator('strong')).to_have_text('网络已断开')
    assert b.evaluate('peer===oldPeer')
    b.evaluate("delete navigator.onLine;document.dispatchEvent(new Event('visibilitychange'))")
    assert b.evaluate("peer!==oldPeer")
    expect(b.locator('button')).to_have_text('准备继续')
    b.evaluate("window.oldPeer=peer;dispatchEvent(new Event('offline'));dispatchEvent(new Event('pageshow'))")
    assert b.evaluate("peer!==oldPeer")
    expect(b.locator('button')).to_have_text('准备继续')
    assert a.locator('canvas').first.evaluate('c=>c.toDataURL()') == b.locator('canvas').first.evaluate('c=>c.toDataURL()')
    assert not errors, errors
    browser.close()
    print('Delayed inputs, gaps, duplicate frames, reconnect and idle traffic passed')
