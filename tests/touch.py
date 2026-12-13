import os, re
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(is_mobile=True, has_touch=True, viewport={"width":390,"height":844})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    cdp = page.context.new_cdp_session(page)
    def touch(kind, points):
        cdp.send("Input.dispatchTouchEvent", {"type": "touch"+kind, "touchPoints": points})
    def point(selector, ident, offset=0):
        box = page.locator(selector).bounding_box()
        return dict(id=ident, x=box["x"]+box["width"]/2+offset, y=box["y"]+box["height"]/2)
    for w,h in [(390,844),(844,390)]:
        page.set_viewport_size({"width":w,"height":h})
        page.goto(os.getenv("REMAKE_URL", "http://127.0.0.1:5174/")+"?room=18&difficulty=1")
        page.locator("button").tap()
        page.screenshot(path=f".local/touch-{w}.png")
        canvas = page.locator("canvas").first.bounding_box()
        assert abs(canvas["width"]/canvas["height"]-4/3)<.01
        footer = page.locator("footer").bounding_box()
        assert footer["y"] + footer["height"] <= h
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator("#cycle").tap()
        gun = page.locator("#gun")
        expect(gun).to_have_text("UZI 100")
        a,b = point("#stick",1,40),point("#shoot",2)
        touch("Start",[a])
        touch("Start",[a,b])
        page.wait_for_timeout(400)
        assert int(gun.inner_text().split()[-1]) < 100
        assert page.locator("#knob").evaluate("e => e.style.transform")
        touch("Cancel",[])
        page.wait_for_timeout(120)
        count = gun.inner_text()
        page.wait_for_timeout(350)
        assert gun.inner_text()==count
        assert not page.locator("#knob").evaluate("e => e.style.transform")
        info = page.locator("#frameinfo")
        expect(info).to_contain_text(re.compile(r"\d+ FPS · 逻辑 \d+Hz · P95 \d+ms · 更新 .*绘制"))
        expect(info).to_be_hidden()
        page.locator("#pause-touch").tap()
        expect(page.locator("strong")).to_have_text("PAUSED")
        expect(info).to_be_visible()
        expect(info).to_be_in_viewport(ratio=1)
        print(w, info.inner_text())
        page.screenshot(path=f".local/touch-pause-{w}.png")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator("button").tap()
        expect(page.locator("#stick")).to_be_visible()
    assert not errors,errors
    browser.close()
    print("Portrait and landscape multitouch, cancel and resume passed")
