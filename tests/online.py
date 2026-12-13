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
    a.reload()
    expect(a.locator("#summary")).to_contain_text("你是 P1")
    expect(a.locator("strong")).to_have_text("房间 "+code)
    assert a.url == base+"?mode=coop&room=18&difficulty=1&online="+code
    b.goto(base+"?mode=coop")
    b.add_init_script("""Object.defineProperty(navigator,'share',{value:async data=>{window.shared=data}})""")
    b.add_init_script("""window.WebSocket=class extends WebSocket {
        constructor(...args) {
          if(args[0].endsWith('/play') && !sessionStorage.failed) {
            sessionStorage.failed='1'; throw Error('offline');
          }
          super(...args);
        }
    }""")
    b.locator("#code").fill("123")
    b.locator("#join").tap()
    assert b.locator("#code").evaluate("e=>!e.validity.valid")
    b.locator("#code").fill(a.url+"&extra=ignored")
    expect(b.locator("#code")).to_have_value(code)
    b.locator("#join").tap()
    expect(b.locator("button")).to_have_text("重试")
    b.locator("button").tap()
    expect(b.locator("strong")).to_have_text("房间 "+code)
    b.locator("#invite").tap()
    assert b.evaluate("window.shared") == {"title":"Boxhead 双人合作 · "+code,"url":a.url}
    extra = browser.new_page()
    extra.goto(a.url)
    expect(extra.locator("#summary")).to_have_text("房间已满")
    extra.close()
    a.locator("#my-character").select_option("Bambo")
    b.locator("#my-character").select_option("GIJOE")
    expect(a.locator("#teammate")).to_have_text("队友 BERT")
    expect(b.locator("#teammate")).to_have_text("队友 BAMBO")
    def visibility(hidden):
        b.evaluate("""hidden=>{
          Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
          document.dispatchEvent(new Event('visibilitychange'));
        }""",hidden)
    b.locator("button").tap()
    expect(a.locator("#summary")).to_contain_text("队友已准备")
    expect(b.locator("#my-character")).to_be_disabled()
    b.evaluate("peer.send(JSON.stringify({type:'character',character:'Bond'}))")
    visibility(True)
    expect(a.locator("#summary")).to_contain_text("队友未准备")
    visibility(False)
    expect(b.locator("button")).to_be_visible()
    expect(b.locator("#my-character")).to_have_value("GIJOE")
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
    expect(b.locator("#frameinfo")).to_contain_text(" FPS")
    expect(b.locator("#frameinfo")).to_be_hidden()
    b.locator("#pause-touch").tap()
    expect(a.locator("button")).to_have_text("准备继续")
    expect(b.locator("button")).to_have_text("准备继续")
    expect(b.locator("#my-character")).to_be_disabled()
    a.evaluate("peer.send(JSON.stringify({type:'character',character:'Swat'}))")
    for w,h in [(844,390),(568,320),(320,568),(390,844)]:
        b.set_viewport_size({"width":w,"height":h})
        for selector in ["#frameinfo","#netinfo","#invite","#my-character","button"]:
            expect(b.locator(selector)).to_be_in_viewport(ratio=1)
        b.screenshot(path=f".local/online-stats-{w}.png")
    assert a.locator("canvas").first.evaluate("c=>c.toDataURL()") == b.locator("canvas").first.evaluate("c=>c.toDataURL()")
    def restored(page, seat):
        page.reload()
        expect(page.locator("#summary")).to_contain_text("你是 "+seat)
        expect(page.locator("button")).to_have_text("准备继续")
        expect(page.locator("#gun")).to_have_text("P1 SHOTGUN 19")
        expect(page.locator("#gun2")).to_have_text("P2 UZI 99")
        expect(page.locator("#my-character")).to_have_value("Bambo" if seat=="P1" else "GIJOE")
        expect(page.locator("#teammate")).to_have_text("队友 BERT" if seat=="P1" else "队友 BAMBO")
        assert page.evaluate("history.state.code===new URL(location.href).searchParams.get('online') && !location.href.includes(history.state.key)")
    restored(b, "P2")
    start()
    restored(a, "P1")
    expect(b.locator("button")).to_be_visible()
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
    assert b.evaluate("history.state===null")
    a.goto(base+"?mode=coop&room=1")
    a.locator("#host").click()
    expect(a.locator("strong")).to_have_text(re.compile("房间 [0-9]{9}"))
    b.goto(a.url)
    start()
    expect(a.locator("button")).to_have_text("再来一局",timeout=60000)
    expect(b.locator("button")).to_have_text("再来一局")
    b.reload()
    expect(b.locator("button")).to_have_text("再来一局")
    expect(b.locator("strong")).to_have_text(a.locator("strong").inner_text())
    expect(b.locator("#my-character")).to_have_value("GIJOE")
    b.locator("#my-character").select_option("Bond")
    expect(a.locator("#teammate")).to_have_text("队友 BIND")
    start()
    expect(a.locator("output")).to_contain_text("WAVE 01")
    expect(b.locator("output")).to_contain_text("WAVE 01")
    assert not errors, errors
    print("Room, capacity, desktop/mobile input, matching canvas, pause, reload, reconnect, rematch and exit passed")
    browser.close()
