"""Chromium on Vite (5174) and a loopback test host. Bots play wave one."""
import json
import os
import subprocess
import zlib
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = 'http://127.0.0.1:5174/'
errors = []


def open_page(browser, width=1120, height=800):
    p = browser.new_page(viewport={'width': width, 'height': height}, has_touch=width<900)
    p.on('pageerror',lambda e: errors.append(str(e)))
    return p


def local(browser, coop):
    p = open_page(browser,844,390) if coop else open_page(browser)
    bot = Path('tests/growth-bot.mjs').read_text().replace('export ','')

    def replay(route):
        response = route.fetch()
        script = response.text()
        assert 'class Game' in script
        route.fulfill(response=response, body=script+'\n'+bot+'''
          const step=Game.prototype.step;
          Game.prototype.step=function(...inputs) {
            window.sample=this;
            if(this.wave===1 && !this.draft) inputs=this.team.map(s=>command(this,s));
            step.apply(this,inputs);
          };
        ''')
    p.route('**/src/remake/core.ts*',replay)
    mode = 'coop' if coop else 'solo'
    p.goto(base+'?room=1&mode='+mode+'&speed=2&difficulty=6')
    expect(p.locator('#growth-hint')).to_be_visible()
    p.locator('#panel button').click()
    expect(p.locator('#draft')).to_be_visible(timeout=65000)
    assert p.evaluate('sample.kills===sample.waveTotal')
    p.keyboard.down('ArrowLeft')
    p.keyboard.down('Slash')
    p.screenshot(path='.local/growth-'+mode+'.png')
    print(mode,p.evaluate('[sample.kills,sample.ticks]'),flush=True)
    if coop:
        p.locator('#draft button').first.tap()
        p.keyboard.press('s')
    else:
        p.keyboard.press('p')
        expect(p.locator('strong')).to_have_text('PAUSED')
        before=p.evaluate('sample.draft.left')
        p.wait_for_timeout(450)
        assert before==p.evaluate('sample.draft.left')
        p.keyboard.press('p')
        p.keyboard.press('2')
    p.wait_for_function('sample.wave===2')
    assert p.evaluate('sample.team.every(s=>Object.values(s.growth).reduce((a,b)=>a+b)===1)')
    pos=p.evaluate('sample.player.x')
    p.wait_for_timeout(180)
    assert p.evaluate('sample.player.x')==pos and p.evaluate('!sample.team[0].shot')
    p.keyboard.up('ArrowLeft')
    p.keyboard.up('Slash')
    p.keyboard.press('r')
    p.wait_for_function('sample.wave===1 && !sample.team[0].growth.move')
    p.close()


def online(browser,url):
    pages=[open_page(browser),open_page(browser,844,390),open_page(browser),open_page(browser,390,844)]
    host=pages[0]
    history=[]

    def collect(data):
        if isinstance(data,bytes):
            packet=json.loads(zlib.decompress(data[4:],-15))
            if packet['type']=='state':
                history.append(packet['state'])
    host.on('websocket',lambda ws: ws.on('framereceived',collect))
    host.goto(url+'?room=1&mode=coop&difficulty=6')
    host.locator('#capacity').select_option('4')
    host.locator('#host').click()
    for i,p in enumerate(pages):
        if i:
            p.goto(host.url)
        expect(p.locator('#summary')).to_contain_text(f'你是 P{i+1}')
    for p in reversed(pages):
        p.locator('#panel button').click()
    for p in pages:
        expect(p.locator('#draft button')).to_have_count(3,timeout=55000)
    start=history[-1]
    assert start['kills']==18
    pages[1].screenshot(path='.local/growth-landscape.png')
    pages[3].screenshot(path='.local/growth-portrait.png')
    pages[1].locator('#draft button').first.tap()
    host.keyboard.press('2')
    expect(host.locator('#offers')).to_contain_text('已选择')
    pages[1].locator('#hold').tap()
    expect(host.locator('#panel')).to_be_visible()
    pages[3].reload()
    expect(pages[3].locator('#summary')).to_contain_text('你是 P4')
    for p in reversed(pages):
        p.locator('#panel button').click()
    expect(pages[3].locator('#draft button')).to_have_count(3)
    expect(host.locator('#offers')).to_contain_text('已选择')
    host.wait_for_timeout(300)
    d=history[-1]['draft']
    assert d['offers']==start['draft']['offers'] and d['left']>100 and all(d['picks'][:2])
    pages[3].keyboard.press('p')
    expect(pages[3].locator('#panel')).to_be_visible()
    pages[3].locator('#back').click()
    expect(host.locator('#summary')).to_contain_text('3/4')
    for p in reversed(pages[:3]):
        p.locator('#panel button').click()
    expect(host.locator('#draft')).to_be_visible()
    expect(host.locator('#draft')).to_be_hidden(timeout=13000)
    host.wait_for_timeout(400)
    state=history[-1]
    assert state['wave']==2 and state['waveTotal']==24 and state['team'][2]['lastAuto']
    assert state['team'][3]['departed'] and all(sum(s['growth'].values())==1 for s in state['team'][:3])
    assert not any(s.get('shot') for s in state['team'])
    expect(host.locator('#panel button')).to_have_text('再来一局',timeout=75000)
    for p in reversed(pages[:3]):
        p.locator('#panel button').click()
    expect(host.locator('#panel')).to_be_hidden()
    host.wait_for_timeout(350)
    assert history[-1]['wave']==1 and history[-1]['waveTotal']==15
    assert all(not any(s['growth'].values()) for s in history[-1]['team'])
    print('Rematch reset. Four-seat clear, phone touch, picks, pause, reload, departure, timeout and three-seat wave 2',flush=True)


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        if os.getenv('LOCAL_ONLY')!='1':
            host=subprocess.Popen(['node','.local/growth-test.cjs'],env={**os.environ,'BOXHEAD_PORT':'0'},stdout=subprocess.PIPE,text=True)
            try:
                url=host.stdout.readline().strip()
                assert url.startswith('http://127.0.0.1:')
                online(browser,url)
            finally:
                host.terminate()
                host.wait()
        if os.getenv('ONLINE_ONLY')!='1':
            local(browser,False)
            local(browser,True)
        assert not errors,errors
        browser.close()
