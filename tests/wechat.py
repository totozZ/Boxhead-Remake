"""Run the built mini game against a wx shim backed by Chromium Canvas2D."""
import json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

base = os.getenv("REMAKE_URL", "http://127.0.0.1:5174/")
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for orientation,w,h in [('portrait',390,844), ('landscape',844,390)]:
        compact = '--compact' in sys.argv
        if compact:
            w,h = (320,568) if orientation=='portrait' else (568,320)
        root = Path('.local/wechat-'+orientation)
        assert json.loads((root/'game.json').read_text())['deviceOrientation'] == orientation
        js = (root/'game.js').read_text(encoding='utf8')
        assert all(x not in js for x in ['document.', 'DOMMatrix', 'fetch(', 'new Audio('])
        page = browser.new_page(viewport={"width":w,"height":h})
        if compact:
            page.add_init_script("""window.insets = innerWidth>innerHeight ?
              {left:32,right:innerWidth-32,top:0,bottom:innerHeight-20} :
              {left:0,right:innerWidth,top:20,bottom:innerHeight-18}""")
        errors = []
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
        def route(req):
            path = req.request.url.split('/wx-test/')[1]
            if not path:
                req.fulfill(content_type='text/html',body='<body style="margin:0"></body>')
            else:
                req.fulfill(path=str(root/path))
        page.route(base+"wx-test/**", route)
        if '--online' in sys.argv:
            page.goto(base+'remake-assets/manifest.json')
            page.set_content('<base href="/wx-test/"><body style="margin:0"></body>')
        else:
            page.goto(base+'wx-test/')
            page.evaluate("""stale=>{
              const returnSeat={code:'180123456',key:'a'.repeat(40),host:'192.168.2.5',
                endpoint:'ws://192.168.2.5:4174/play',saved:Date.now()};
              if(stale) returnSeat.saved-=45000;
              else returnSeat.host='192.168.2.6';
              sessionStorage.wxStore=JSON.stringify({returnSeat,difficulty:stale ? -1 : 2});
            }""", orientation == 'portrait')
        shim = """async () => {
          const buf = await (await fetch('assets/data.bin')).arrayBuffer();
          const callbacks = window.cb = {};
          window.labels = {}; window.plays = []; window.saved = JSON.parse(sessionStorage.wxStore || '{}');
          window.wx = {
            getNetworkType({success}) {
              if (window.deferNetwork) window.replyNetwork=success;
              else success({networkType:window.networkType || 'wifi'});
            },
            createUDPSocket() {
              let recv;
              return {
                bind:()=>55000,close:()=>window.udpClosed=true,
                onMessage:f=>recv=f,onError:()=>{},
                send({message,address,port}) {
                  window.probe={address,port};
                  const reply=ip=>recv({message:new TextEncoder().encode(message.replace('FIND','HERE')).buffer,
                    remoteInfo:{address:ip,port}});
                  reply('8.8.8.8');
                  reply('192.168.2.5');
                }
              };
            },
            connectSocket({url,protocols}) {
              if(window.failOnce){window.failOnce=false;throw Error('offline')}
              window.destination=url;
              if(url==='ws://192.168.2.5:4174/play')url='ws://'+location.host+'/play';
              const ws=window.peer=new WebSocket(url, protocols);
              ws.binaryType="arraybuffer";
              return {send:({data,complete})=>{ws.send(data);complete()},close:()=>ws.close(),
                onMessage:f=>ws.onmessage=e=>{if(!ws.stall || typeof e.data==='string' || new DataView(e.data).getUint32(0)===0)f(e)},
                onOpen:f=>ws.onopen=f,onClose:f=>ws.onclose=f,onError:f=>ws.onerror=f};
            },
            shareAppMessage:opts=>window.share=opts,
            onKeyboardConfirm:f=>callbacks.Confirm=f,
            showKeyboard:()=>window.keyboard=true,
            getLaunchOptionsSync:()=>({query:{}}),
            createCanvas() {
              const canvas=document.createElement('canvas');
              if (!document.querySelector('canvas')) {
                document.body.append(canvas);
                const c=canvas.getContext('2d'), fill=c.fillText.bind(c);
                c.fillText=(s,x,y)=>{
                  const transform=c.getTransform(), ratio=canvas.width/innerWidth;
                  const px=(x*transform.a+transform.e)/ratio, py=(y*transform.d+transform.f)/ratio;
                  labels[s]=[px,py];
                  if(window.insets) {
                    const half=c.measureText(s).width*transform.a/(2*ratio);
                    if(px-half<insets.left || px+half>insets.right || py<insets.top+44 || py>insets.bottom)
                      throw Error('Outside safe area: '+s);
                  }
                  fill(s,x,y)
                };
              } else if (!window.sceneCanvas) window.sceneCanvas=canvas;
              return canvas;
            },
            getWindowInfo:()=>({windowWidth:innerWidth,windowHeight:innerHeight,pixelRatio:window.insets?2:1,safeArea:window.insets}),
            getFileSystemManager:()=>({readFileSync:()=>buf}),
            createImage:()=>new Image(),
            createInnerAudioContext:()=>({play(){plays.push([this.src,this.volume])}, stop(){window.stops=(window.stops||0)+1}}),
            setStorageSync:(k,v)=>{saved[k]=v;sessionStorage.wxStore=JSON.stringify(saved)},getStorageSync:k=>saved[k],
          };
          for (const k of ['TouchStart','TouchMove','TouchEnd','TouchCancel','WindowResize','Hide','Show','NetworkStatusChange'])
            wx['on'+k]=f=>callbacks[k]=f;
          window.tap = (...names) => cb.TouchStart({changedTouches:names.map((name,i)=>{
            const [x,y]=labels[name];return {identifier:i,clientX:x+(name===''?32:0),clientY:y}
          })});
          window.TextDecoder=undefined;
        }"""
        page.evaluate(shim)
        page.add_script_tag(content=js)
        page.wait_for_function('!!cb.TouchStart',timeout=5000)
        if compact:
            assert page.evaluate("!!window.insets && document.querySelector('canvas').width===innerWidth*2")
            page.evaluate("document.querySelector('canvas').style.width='100vw'")
            page.screenshot(path=f'.local/wx-small-{orientation}.png')
        assert page.evaluate("!saved.returnSeat && !window.peer && !('回房' in labels)")
        page.evaluate("tap('局域网')")
        assert page.evaluate("udpClosed && probe.address==='255.255.255.255' && probe.port===4175")
        assert page.evaluate("'找到 192.168.2.5' in labels")
        page.screenshot(path=f'.local/wx-lan-{orientation}.png')
        page.evaluate("tap('输入');cb.Confirm({value:'192.168.3.300'})")
        assert page.evaluate("'请输入有效的局域网 IPv4 地址' in labels")
        page.evaluate("tap('输入');cb.Confirm({value:'192.168.2.5'});tap('使用')")
        assert page.evaluate("'LAN 192.168.2.5' in labels")
        if '--online' in sys.argv:
            web = browser.new_page()
            web.add_init_script("""window.WebSocket=class extends WebSocket {
               constructor(...args){super(...args);if(this.url.endsWith('/play'))window.peer=this}
            }""")
            web.set_default_timeout(5000)
            page.set_default_timeout(5000)
            web.goto(base+'?mode=coop&room=18&difficulty=1')
            web.locator('#host').click()
            web.wait_for_function("document.querySelector('strong').textContent.startsWith('房间 ')")
            code = web.locator('strong').inner_text().split()[-1]
            page.evaluate("tap('加入')")
            assert page.evaluate("window.keyboard")
            page.evaluate("cb.Confirm({value:'123'})")
            assert page.evaluate("'房号无效' in labels && !window.peer")
            page.evaluate("window.failOnce=true")
            page.evaluate("tap('加入')")
            page.evaluate("v=>cb.Confirm({value:v})",web.url if orientation=='portrait' else code)
            page.wait_for_function("'重试' in labels")
            page.evaluate("tap('重试')")
            page.wait_for_function("'准备' in labels")
            assert page.evaluate("'BIG ONE · 进阶 · 第 10 波' in labels")
            assert page.evaluate("destination==='ws://192.168.2.5:4174/play'")
            web.locator('#my-character').select_option('Bambo')
            page.wait_for_function("'P1  BAMBO' in labels")
            page.evaluate("tap('P2  BIND  ›')")
            page.wait_for_function("'P2  BERT  ›' in labels && saved.character==='GIJOE'")
            web.wait_for_function("document.querySelector('#teammate').textContent==='队友 BERT'")
            page.screenshot(path=f'.local/wx-roster-{orientation}.png')
            page.evaluate("tap('音效');tap('100%');tap('75%')")
            assert page.evaluate("saved.mute===1 && saved.volume===50 && '静音' in labels")
            assert not web.locator("#mute").is_checked()
            assert web.locator("#volume").input_value() == '100'
            page.evaluate("tap('邀请')")
            assert page.evaluate("share.query") == 'room='+code
            page.evaluate("tap('准备')")
            web.wait_for_function("document.querySelector('#summary').textContent.includes('队友已准备')")
            page.wait_for_function("'取消准备' in labels")
            page.evaluate("tap('取消准备')")
            web.wait_for_function("document.querySelector('#summary').textContent.includes('队友未准备')")
            page.evaluate("window.labels={};cb.WindowResize()")
            page.wait_for_function("'P2  BERT  ›' in labels")
            page.evaluate("tap('准备')")
            web.wait_for_function("document.querySelector('#summary').textContent.includes('队友已准备')")
            page.evaluate("cb.Hide()")
            web.wait_for_function("document.querySelector('#summary').textContent.includes('队友未准备')")
            page.evaluate("window.labels={};cb.Show()")
            page.wait_for_function("'准备' in labels")
            web.locator("button").click()
            page.evaluate("tap('准备')")
            page.wait_for_function("'射击' in labels")
            page.evaluate("tap('切换')")
            page.wait_for_function("'UZI 100' in labels")
            page.evaluate("tap('射击');cb.TouchEnd({changedTouches:[{identifier:0}]})")
            page.wait_for_function("'UZI 99' in labels")
            assert web.locator("#gun2").inner_text() == "P2 UZI 99"
            assert page.evaluate("plays.length===0")
            page.evaluate("tap('暂停')")
            page.wait_for_function("'准备继续' in labels")
            page.evaluate("tap('静音')")
            assert page.evaluate("saved.mute===0 && saved.volume===50")
            web.locator("button").wait_for()
            assert page.evaluate("sceneCanvas.toDataURL()") == web.locator("canvas").first.evaluate("c=>c.toDataURL()")
            web.evaluate("peer.close()")
            page.wait_for_function("Object.keys(labels).some(s=>s.includes('等待断线重连 · 剩余 30 秒'))")
            page.evaluate("window.labels={}")
            page.wait_for_function("'准备继续' in labels")
            assert page.evaluate("!Object.keys(labels).some(s=>s.includes('剩余'))")
            page.evaluate("window.labels={};peer.close()")
            page.wait_for_function("'正在重连' in labels")
            page.wait_for_function("'准备继续' in labels")
            page.evaluate("window.labels={};cb.NetworkStatusChange({isConnected:false})")
            page.wait_for_function("'网络已断开' in labels")
            page.evaluate("window.labels={};cb.NetworkStatusChange({isConnected:true})")
            page.wait_for_function("'正在重连' in labels")
            page.wait_for_function("'准备继续' in labels")
            page.evaluate("""() => {
              window.oldPeer=peer; window.labels={};
              cb.Hide(); cb.NetworkStatusChange({isConnected:false});
              window.networkType='none'; cb.Show();
              if(peer!==oldPeer) throw Error('Reconnected offline');
              window.deferNetwork=true; cb.Hide(); cb.Show();
              cb.NetworkStatusChange({isConnected:false});
              replyNetwork({networkType:'wifi'});
              if(peer!==oldPeer) throw Error('Accepted stale network query');
              window.deferNetwork=false; window.networkType='wifi';
              cb.Hide(); window.labels={}; cb.Show();
            }""")
            assert page.evaluate("peer!==oldPeer")
            page.wait_for_function("'准备继续' in labels")
            assert page.evaluate("sceneCanvas.toDataURL()") == web.locator("canvas").first.evaluate("c=>c.toDataURL()")
            web.locator("button").click()
            page.evaluate("window.labels={};cb.WindowResize();tap('准备继续')")
            page.wait_for_function("'射击' in labels")
            page.wait_for_timeout(1250)
            page.evaluate("""()=>{
              tap('', '射击');
              const before=window.stops||0;
              cb.Hide();
              if(window.stops<=before)throw Error('Missing immediate audio stop');
              tap('', '射击');
              cb.Show();
            }""")
            web.locator("button").wait_for()
            page.wait_for_function("'准备继续' in labels")
            assert web.locator("#gun2").inner_text() == "P2 UZI 99"
            assert page.evaluate("sceneCanvas.toDataURL()") == web.locator("canvas").first.evaluate("c=>c.toDataURL()")
            assert page.evaluate("Object.keys(labels).some(s=>s.includes(' FPS') && s.includes('绘制') && !s.includes('更新'))")
            page.screenshot(path=f'.local/wx-net-stats-{orientation}.png')
            # Destroy the runtime and all sockets, preserving only simulated wx storage.
            page.goto(base+'remake-assets/manifest.json')
            page.set_content('<base href="/wx-test/"><body style="margin:0"></body>')
            page.evaluate(shim)
            page.add_script_tag(content=js)
            page.wait_for_function("'回房' in labels")
            page.evaluate("tap('回房')")
            assert page.evaluate("!window.peer && '原局域网主机 192.168.2.5' in labels")
            assert page.evaluate("v=>('回到房间 '+v) in labels", code)
            page.evaluate("tap('确认')")
            page.wait_for_function("'准备继续' in labels && 'UZI 99' in labels")
            assert page.evaluate("'50%' in labels && '音效' in labels")
            assert web.locator("#teammate").inner_text() == "队友 BERT"
            assert page.evaluate("destination==='ws://192.168.2.5:4174/play'")
            web.locator("button").click()
            page.evaluate("tap('准备继续')")
            page.wait_for_function("'射击' in labels")
            page.evaluate("tap('射击');cb.TouchEnd({changedTouches:[{identifier:0}]})")
            page.wait_for_function("plays.some(([,v])=>v===0.5)")
            page.evaluate("window.labels={};peer.stall=true")
            page.wait_for_function("Object.keys(labels).some(s=>s.includes('画面同步中断'))",timeout=6000)
            page.wait_for_function("'准备继续' in labels")
            assert page.evaluate("sceneCanvas.toDataURL()") == web.locator("canvas").first.evaluate("c=>c.toDataURL()")
            web.locator("button").click()
            page.evaluate("tap('准备继续')")
            page.wait_for_function("'射击' in labels")
            page.evaluate("window.labels={};cb.WindowResize();tap('暂停')")
            page.wait_for_function("'准备继续' in labels")
            page.evaluate("tap('退出')")
            assert page.evaluate("!saved.returnSeat")
            web.wait_for_function("document.querySelector('#summary').textContent.includes('队友已退出')")
            page.evaluate("window.labels={};cb.WindowResize();tap('难度 · 新手  ›');tap('难度 · 进阶  ›')")
            assert page.evaluate("saved.difficulty===2 && '难度 · 专家  ›' in labels")
            page.screenshot(path=f'.local/wx-difficulty-{orientation}.png')
            page.evaluate("tap('建房')")
            page.wait_for_function("'邀请' in labels")
            assert page.evaluate("'P1  BERT  ›' in labels")
            assert page.evaluate("'BIG ONE · 专家 · 第 20 波' in labels")
            page.evaluate("tap('邀请')")
            second = page.evaluate("share.query.split('=')[1]")
            assert second.startswith("182") and len(second)==9
            page.screenshot(path=f'.local/wx-lobby-{orientation}.png')
            web.goto(base+'?mode=coop&room=18&difficulty=2&online='+second)
            web.locator("button").wait_for()
            web.wait_for_function("document.querySelector('header b').textContent.includes('专家')")
            page.evaluate("window.labels={};cb.WindowResize();tap('准备')")
            web.locator("button").click()
            page.wait_for_function("'射击' in labels")
            web.wait_for_function("document.querySelector('output').textContent.includes('WAVE 20')")
            for label in ['UZI 200','SHOTGUN 40','BARREL 20','GRENADE 20','WALL 5']:
                page.evaluate("tap('切换');window.labels={}")
                page.wait_for_function("v=>v in labels",arg=label)
            page.evaluate("tap('射击');cb.TouchEnd({changedTouches:[{identifier:0}]})")
            page.wait_for_function("'WALL 4' in labels")
            web.wait_for_function("document.querySelector('#gun').textContent==='P1 WALL 4'")
            web.keyboard.press('5')
            web.wait_for_function("document.querySelector('#gun2').textContent==='P2 GRENADE 20'")
            web.keyboard.press('/')
            web.wait_for_function("document.querySelector('#gun2').textContent==='P2 GRENADE 19'")
            page.evaluate("tap('暂停')")
            page.wait_for_function("'准备继续' in labels")
            # Returning through a share card must never silently abandon a live seat.
            target = browser.new_page()
            target.goto(base+'?online=011')
            target.wait_for_function("document.querySelector('strong').textContent.startsWith('房间 ')")
            other = target.locator('strong').inner_text().split()[-1]
            page.evaluate("""v=>{
              window.original=saved.returnSeat;window.labels={};cb.Hide();
              cb.Show({query:{room:v}});cb.Show({query:{room:'invalid'}})
            }""",second)
            assert page.evaluate("'准备继续' in labels && !('取消' in labels)")
            page.evaluate("v=>{window.labels={};cb.Show({query:{room:v}})}",other)
            assert page.evaluate("""v=>('加入房间 '+v+'？') in labels &&
              ('你是房主，换房将关闭 '+original.code) in labels && !('退出' in labels)""",other)
            page.evaluate("cb.Hide();cb.Show();tap('取消')")
            assert page.evaluate("saved.returnSeat.key===original.key && '准备继续' in labels")
            web.locator("button").click()
            page.evaluate("tap('准备继续');window.labels={}")
            page.wait_for_function("'射击' in labels")
            page.evaluate("v=>{cb.Hide();window.labels={};cb.Show({query:{room:v}})}",other)
            web.wait_for_function("document.querySelector('button').textContent.includes('准备继续')")
            page.evaluate("window.previousSeat=saved.returnSeat;tap('换房')")
            page.wait_for_function("v=>saved.returnSeat?.code===v && ('房间 '+v) in labels",arg=other)
            assert page.evaluate("saved.returnSeat.key!==original.key && destination===original.endpoint")
            web.wait_for_function("document.querySelector('#summary').textContent.includes('房主已退出')")
            page.evaluate("v=>{window.labels={};cb.Show({query:{room:v}})}",second)
            assert page.evaluate("('将退出房间 '+saved.returnSeat.code) in labels")
            target.locator('#back').click()
            page.wait_for_function("!saved.returnSeat")
            page.evaluate("window.labels={};cb.WindowResize();tap('取消')")
            assert page.evaluate("'房主已退出' in labels && '换房' in labels")
            target.close()
            page.evaluate("tap('退出')")
            page.evaluate("v=>{window.labels={};cb.Show({query:{room:v}});tap('受邀')}",second)
            page.wait_for_function("'未找到房间' in labels && '建新房' in labels")
            assert page.evaluate("!saved.returnSeat")
            page.evaluate("window.labels={};cb.WindowResize();tap('建新房')")
            page.wait_for_function("'邀请' in labels")
            assert page.evaluate("""saved.returnSeat.code.startsWith('182') &&
              previousSeat.key!==saved.returnSeat.key && destination===previousSeat.endpoint &&
              'BIG ONE · 专家 · 第 20 波' in labels && 'P1  BERT  ›' in labels""")
            page.evaluate("tap('退出')")
            web.goto(base+'?mode=coop&room=1')
            web.locator("#host").click()
            web.wait_for_function("document.querySelector('strong').textContent.startsWith('房间 ')")
            third = web.locator('strong').inner_text().split()[-1]
            page.evaluate("v=>cb.Show({query:{room:v}})",third)
            assert page.evaluate("'受邀' in labels")
            page.evaluate("tap('受邀')")
            page.wait_for_function("v=>('房间 '+v) in labels",arg=third)
            assert page.evaluate("saved.difficulty===2 && 'BOXY · 新手 · 第 1 波' in labels")
            web.wait_for_function("document.querySelector('#summary').textContent.includes('队友未准备')")
            web.locator("#back").click()
            page.wait_for_function("'房主已退出' in labels && '换房' in labels")
            page.evaluate("window.labels={};cb.WindowResize();tap('换房');cb.Confirm({value:'123'})")
            assert page.evaluate("Object.keys(labels).some(s=>s.startsWith('房号无效')) && !saved.returnSeat")
            web.goto(base+'?online=181')
            web.wait_for_function("document.querySelector('strong').textContent.startsWith('房间 ')")
            page.evaluate("v=>{tap('换房');cb.Confirm({value:v})}",web.url)
            page.wait_for_function("saved.returnSeat && saved.returnSeat.code.startsWith('181')")
            web.wait_for_function("document.querySelector('#summary').textContent.includes('队友未准备')")
            page.evaluate("tap('退出')")
            assert not errors, errors
            page.close()
            web.close()
            print(orientation,'cross-client join, controls, reconnect, pause, leave and share passed')
            continue
        for name in ['BON','BIND','BERT','BAMBO']:
            page.evaluate("s=>{tap(s);window.labels={};cb.WindowResize()}", '角色 · '+name+'  ›')
        assert page.evaluate("saved.character==='Swat' && '角色 · BON  ›' in labels")
        if orientation == 'landscape':
            page.evaluate("tap('难度 · 专家  ›');tap('难度 · 噩梦  ›');window.labels={};cb.WindowResize()")
        for level, wave in [('新手',1),('进阶',10),('专家',20),('噩梦',35)]:
            assert page.evaluate("n=>Object.keys(labels).some(s=>s.includes('WAVE '+n+' '))",wave)
            page.evaluate("name=>{tap(name);window.labels={};cb.WindowResize()}", '难度 · '+level+'  ›')
        assert page.evaluate("saved.difficulty===0")
        page.evaluate("""() => {for(let i=0;i<18;i++)tap('›');tap('静音' in labels?'静音':'音效')}""")
        assert page.evaluate("saved.room===12 && saved.mute===1")
        page.evaluate("tap('静音')")
        page.evaluate("tap('开始')")
        page.evaluate("tap('', '射击')")
        page.wait_for_function("plays.length>0",timeout=3000)
        page.wait_for_timeout(1250)
        page.screenshot(path=f'.local/wx-{orientation}.png')
        page.evaluate('cb.TouchCancel();cb.Hide();cb.Show()')
        assert page.evaluate("'已暂停' in labels")
        assert page.evaluate("Object.keys(labels).some(s=>s.includes(' FPS') && s.includes('更新') && s.includes('绘制'))")
        page.screenshot(path=f'.local/wx-stats-{orientation}.png')
        page.evaluate("tap('继续');cb.WindowResize()")
        assert not errors, errors
        page.close()
        print(orientation,'18 maps, audio event, touch, hide/show and resize passed')
    browser.close()
