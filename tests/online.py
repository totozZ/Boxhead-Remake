import os
from playwright.sync_api import sync_playwright, expect
import re
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    a = browser.new_page()
    b = browser.new_page(is_mobile=True, has_touch=True, viewport={"width":390,"height":844})
    errors = []
    base = os.getenv("REMAKE_URL", "http://127.0.0.1:5174/")
    for page in [a,b]:
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.set_default_timeout(4000)
        page.add_init_script("""window.WebSocket = class extends WebSocket {
          constructor(...args) { super(...args); if(this.url.endsWith('/play')) window.peer=this; }
        }""")
    a.goto(base+"?mode=coop&difficulty=1&room=18")
    a.locator("#host").click()
    expect(a.locator("strong")).to_have_text(re.compile("房间 [0-9]{9}"))
    code = a.locator("strong").inner_text().split()[-1]
    print(code)
    b.goto(base+"?mode=coop")
    b.locator("#code").fill(code)
    b.locator("#join").tap()
    expect(b.locator("strong")).to_have_text("房间 "+code)
    extra = browser.new_page()
    extra.goto(a.url)
    expect(extra.locator("#summary")).to_have_text("房间已满")
    extra.close()
    def visibility(hidden):
        b.evaluate("""hidden=>{
          Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
          document.dispatchEvent(new Event('visibilitychange'));
        }""",hidden)
    b.locator("button").tap()
    expect(a.locator("#summary")).to_contain_text("队友已准备")
    visibility(True)
    expect(a.locator("#summary")).to_contain_text("队友未准备")
    visibility(False)
    expect(b.locator("button")).to_be_visible()
    def start():
        a.locator("button").click()
        b.locator("button").tap()
        for p in [a,b]:
            expect(p.locator("#panel")).to_be_hidden()
    start()
    a.keyboard.press("3")
    b.locator("#cycle").tap()
    for p in [a,b]:
        expect(p.locator("#gun")).to_have_text("P1 SHOTGUN 20")
        expect(p.locator("#gun2")).to_have_text("P2 UZI 100")
    a.keyboard.press("/")
    b.locator("#shoot").tap()
    for p in [a,b]:
        expect(p.locator("#gun")).to_have_text("P1 SHOTGUN 19")
        expect(p.locator("#gun2")).to_have_text("P2 UZI 99")
    b.locator("#pause-touch").tap()
    expect(a.locator("button")).to_have_text("准备继续")
    expect(b.locator("button")).to_have_text("准备继续")
    assert a.locator("canvas").first.evaluate("c=>c.toDataURL()") == b.locator("canvas").first.evaluate("c=>c.toDataURL()")
    a.locator("button").click()
    expect(b.locator("#summary")).to_contain_text("队友已准备")
    visibility(True)
    visibility(False)
    b.locator("button").tap()
    expect(a.locator("#panel")).to_be_hidden()
    visibility(True)
    expect(a.locator("button")).to_be_visible()
    visibility(False)
    start()
    b.evaluate("window.peer.close()")
    expect(a.locator("#summary")).to_contain_text("等待断线重连")
    expect(b.locator("button")).to_have_text("准备继续")
    start()
    expect(a.locator("#gun2")).to_have_text("P2 UZI 99")
    a.keyboard.press("p")
    a.locator("#back").click()
    expect(b.locator("#summary")).to_have_text("房主已退出")
    a.goto(base+"?mode=coop&room=1")
    a.locator("#host").click()
    expect(a.locator("strong")).to_have_text(re.compile("房间 [0-9]{9}"))
    b.goto(a.url)
    start()
    expect(a.locator("button")).to_have_text("再来一局",timeout=60000)
    expect(b.locator("button")).to_have_text("再来一局")
    start()
    expect(a.locator("output")).to_contain_text("WAVE 01")
    expect(b.locator("output")).to_contain_text("WAVE 01")
    assert not errors, errors
    print("Room, capacity, desktop/mobile input, identical canvas, pause, reconnect and exit passed")
    browser.close()
