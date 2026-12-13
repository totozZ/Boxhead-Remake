"""Run the built mini game against a wx shim backed by Chromium Canvas2D."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for orientation,w,h in [('portrait',390,844), ('landscape',844,390)]:
        root = Path('.local/wechat-'+orientation)
        assert json.loads((root/'game.json').read_text())['deviceOrientation'] == orientation
        js = (root/'game.js').read_text(encoding='utf8')
        assert all(x not in js for x in ['document.', 'DOMMatrix', 'fetch(', 'new Audio('])
        page = browser.new_page(viewport={"width":w,"height":h})
        errors = []
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
        def route(req):
            path = req.request.url.split('wx.local/')[1]
            if not path:
                req.fulfill(content_type='text/html',body='<body style="margin:0"></body>')
            else:
                req.fulfill(path=str(root/path))
        page.route("https://wx.local/**", route)
        page.goto('https://wx.local/')
        page.evaluate("""async () => {
          const buf = await (await fetch('assets/data.bin')).arrayBuffer();
          const callbacks = window.cb = {};
          window.labels = {}; window.plays = []; window.saved = {};
          window.wx = {
            createCanvas() {
              const canvas=document.createElement('canvas');
              if (!document.querySelector('canvas')) {
                document.body.append(canvas);
                const c=canvas.getContext('2d'), fill=c.fillText.bind(c);
                c.fillText=(s,x,y)=>{labels[s]=[x,y+44];fill(s,x,y)};
              }
              return canvas;
            },
            getWindowInfo:()=>({windowWidth:innerWidth,windowHeight:innerHeight,pixelRatio:1}),
            getFileSystemManager:()=>({readFileSync:()=>buf}),
            createImage:()=>new Image(),
            createInnerAudioContext:()=>({play(){plays.push(this.src)}, stop(){}}),
            setStorageSync:(k,v)=>saved[k]=v,getStorageSync:k=>saved[k],
          };
          for (const k of ['TouchStart','TouchMove','TouchEnd','TouchCancel','WindowResize','Hide','Show'])
            wx['on'+k]=f=>callbacks[k]=f;
          window.tap = (...names) => cb.TouchStart({changedTouches:names.map((name,i)=>{
            const [x,y]=labels[name];return {identifier:i,clientX:x+(name===''?32:0),clientY:y}
          })});
          window.TextDecoder=undefined;
        }""")
        page.add_script_tag(content=js)
        page.wait_for_function('!!cb.TouchStart',timeout=5000)
        page.evaluate("""() => {for(let i=0;i<18;i++)tap('›');tap('静音' in labels?'静音':'音效')}""")
        assert page.evaluate("saved.room===12 && saved.mute===1")
        page.evaluate("tap('静音')")
        page.evaluate("tap('开始')")
        page.evaluate("tap('', '射击')")
        page.wait_for_function("plays.length>0",timeout=3000)
        page.wait_for_timeout(400)
        page.screenshot(path=f'.local/wx-{orientation}.png')
        page.evaluate('cb.TouchCancel();cb.Hide();cb.Show()')
        assert page.evaluate("'已暂停' in labels")
        page.evaluate("tap('继续');cb.WindowResize()")
        assert not errors, errors
        page.close()
        print(orientation,'18 maps, audio event, touch, hide/show and resize passed')
    browser.close()
