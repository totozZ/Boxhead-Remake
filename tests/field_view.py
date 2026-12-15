"""Compare stationary P1 on Big One in independent-camera rooms on loopback."""
import os
from playwright.sync_api import sync_playwright, expect

url = os.getenv('REMAKE_URL','http://127.0.0.1:5174/')
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    centers = []
    for name, w, h in [('desktop',1280,800),('portrait',390,844),('landscape',844,390)]:
        phone = name != 'desktop'
        host = browser.new_page(has_touch=phone,is_mobile=phone,viewport=dict(width=w,height=h))
        guest = browser.new_page()
        host.add_init_script("""
          const text = CanvasRenderingContext2D.prototype.fillText;
          CanvasRenderingContext2D.prototype.fillText = function(label,x,y,...rest) {
            if(label==='P1') window.position=[x,y+49,this.getTransform().e,this.getTransform().f];
            return text.call(this,label,x,y,...rest);
          }
        """)
        host.goto(url+'?online=180&capacity=4')
        expect(host.locator('#summary')).to_contain_text('你是 P1')
        guest.goto(host.url)
        expect(guest.locator('#summary')).to_contain_text('你是 P2')
        guest.locator('button').click()
        host.locator('button').click()
        host.wait_for_function('window.position && document.querySelector("#panel").hidden')
        host.wait_for_timeout(250)
        host.screenshot(path='.local/w010-'+name+'.png')
        cw,ch,x,y,tx,ty = host.locator('canvas').first.evaluate('c=>[c.width,c.height,...position]')
        print(name,cw,ch,'area fraction',round(cw*ch/(640*480),3),'world',x,y)
        centers.append((x,y))
        assert abs(x+tx-cw/2)<=1 and abs(y+ty-ch/2)<=1
        if w==844:
            assert abs(cw/ch-w/h)<.01
            assert 0.95 < cw*ch/(640*480) <= 1.01 and cw <= 800
            bar = host.locator('footer').bounding_box()
            hud = host.locator('aside').bounding_box()
            score = host.locator('#combo').bounding_box()
            assert bar['y'] < 40 and hud['x']+hud['width'] < bar['x']
            assert bar['x']+bar['width'] < score['x']
            for sel in ['#stick','#shoot','#cycle','#pause-touch','aside','#combo','footer']:
                box = host.locator(sel).first.bounding_box()
                assert box and (box['x']+box['width'] < w/2-44 or box['x']>w/2+44 or
                                box['y']+box['height'] < h/2-70 or box['y']>h/2+40)
        else:
            assert (cw,ch)==(640,480)
        guest.close()
        host.close()
    assert len(set(centers))==1
    browser.close()
