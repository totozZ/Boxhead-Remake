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
    for w,h in [(390,844),(844,390),(320,568),(568,320),(375,812),(812,375)]:
        page.set_viewport_size({"width":w,"height":h})
        base = os.getenv("REMAKE_URL", "http://127.0.0.1:5174/")
        page.goto(base+"?mode=coop&room=18")
        left,top,right,bottom = {375:(0,44,0,34),812:(44,0,44,21)}.get(w,(0,0,0,0))
        safe = f":root{{--left:{left}px;--top:{top}px;--right:{right}px;--bottom:{bottom}px}}"
        page.add_style_tag(content=safe)
        nav = page.locator("nav")
        expect(nav.locator("a")).to_have_count(18)
        expect(nav.locator("a[aria-current]")).to_be_in_viewport(ratio=.99)
        expect(page.locator("#host")).to_be_in_viewport(ratio=1)
        expect(page.locator("button")).to_be_in_viewport(ratio=1)
        assert page.locator("#panel").evaluate("e=>e.scrollWidth===e.clientWidth")
        cards = page.locator("#characters label")
        expect(cards).to_have_count(8)
        assert cards.evaluate_all("els=>els.every((e,i)=>e.offsetTop===els[i<4?0:4].offsetTop)")
        page.screenshot(path=f".local/maps-{w}.png")
        nav.locator("a").first.tap()
        expect(page.locator("nav a[aria-current]")).to_contain_text("1 BOXY")
        page.goto(base+"?room=18&difficulty=1")
        page.add_style_tag(content=safe)
        page.locator("button").tap()
        page.screenshot(path=f".local/touch-{w}.png")
        canvas = page.locator("canvas").first.bounding_box()
        if w > h:
            assert abs(canvas['width']-w)<1 and abs(canvas['height']-h)<1
            ratio = page.locator('canvas').first.evaluate('c=>c.width/c.height')
            assert abs(ratio - w/h) < .01
        else:
            assert abs(canvas["width"]/canvas["height"]-4/3)<.01
        footer = page.locator("footer").bounding_box()
        assert footer["y"] + footer["height"] <= h
        if w >= 780 and w > h:
            hud = page.locator('aside').bounding_box()
            score = page.locator('#combo').bounding_box()
            assert hud['x'] + hud['width'] < footer['x']
            assert footer['x'] + footer['width'] < score['x']
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        for selector in ['canvas','#stick','#shoot','#cycle','#pause-touch']:
            box = page.locator(selector).first.bounding_box()
            if selector == 'canvas' and w > h: continue
            assert box['x']>=left and box['y']>=top and box['x']+box['width']<=w-right+.1 and box['y']+box['height']<=h-bottom+.1, (selector,w,box)
            if selector!='canvas' and w > h:
                assert float(page.locator(selector).evaluate('e=>getComputedStyle(e).opacity')) < 1
            elif selector!='canvas':
                assert (box['y'] >= canvas['y']+canvas['height'] or
                        box['x']+box['width'] <= canvas['x'] or box['x'] >= canvas['x']+canvas['width']), (selector,w,box)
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
