"""Local-only split-origin test. Node permissions prohibit launching a real tunnel."""
import http.client
import json
import subprocess
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect

stub = """
const {PassThrough} = require('node:stream');
const {EventEmitter} = require('node:events');
if (process.permission.has('child')) throw Error('child processes must be disabled');
let port;
let attempts=0, launches=0, sockets=0;
const timer=global.setTimeout;
global.setTimeout=(fn,ms,...args)=>timer(fn,[1000,1500,2000,4000,8000,12000,15000].includes(ms)?5:ms,...args);
// Map both self-checks to this test process. Never contact an external host.
require('node:https').request = (opts,cb) => {
  if (!['first-test.trycloudflare.com','offline-test.trycloudflare.com'].includes(opts.host)) throw Error('unexpected host');
  const headers={...opts.headers,Host:opts.host};
  if (opts.method==='HEAD') {
    if (headers.Cookie) throw Error('unauthenticated probe expected');
    if (launches===1) opts.path='/unavailable';
    else if (++attempts===1) {
      const receive=cb;
      cb=res=>{res.headers['x-game-instance']='wrong-instance';receive(res)};
    }
  } else {
    if (attempts < 2 || launches < 2) throw Error('premature cookie');
    if (++sockets===1) delete headers.Cookie;
  }
  return require('node:http').request({host:'127.0.0.1',port,path:opts.path,method:opts.method,headers},cb);
};
require('node:child_process').spawn = (file,args) => {
  const host=++launches===1?'first-test':'offline-test';
  port=new URL(args.at(-1)).port;
  const mock = Object.assign(new EventEmitter(), {
    stdout:new PassThrough(), stderr:new PassThrough(), kill() { this.emit('close'); }
  });
  setImmediate(()=>mock.stdout.write('https://'+host+'.trycloudflare.com\\n'));
  return mock;
};
require('./.local/host/game.cjs');
"""
peer = """
const WS = require('ws');
const {local,host,cookie,code} = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const ws = new WS('ws://'+local+'/play',{headers:{Host:host,Cookie:cookie},origin:'https://'+host});
ws.on('open',()=>ws.send(JSON.stringify({type:'join',code,maxPlayers:4})));
ws.on('message',data=>{
  const m = JSON.parse(data);
  if (m.type === 'seat') {
    require('node:assert/strict').equal(m.index,1);
    ws.close();
    console.log('P2');
  }
});
"""
cmd = ['node','--permission','--allow-fs-read=*','-e',stub,'game','--playtest','--public','--no-browser']
with subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding='utf8') as server:
    try:
        server.stdin.write('OPEN\n')
        server.stdin.flush()
        retried=checked=rotated=mismatch=ws_retry=False
        for line in server.stdout:
            if 'HTTPS 403' in line: retried=True
            if '更换临时域名' in line: rotated=True
            if 'HTTPS 实例不匹配' in line: mismatch=True
            if 'WSS 握手失败' in line: ws_retry=True
            if '通过外网 HTTPS 和 WSS' in line: checked=True
            if line.startswith('http://127.0.0.1:'):
                link=line.strip()
                break
        assert retried and checked and rotated and mismatch and ws_retry
        local = urlsplit(link).netloc
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            page = browser.new_page()
            page.add_init_script("""Object.defineProperty(navigator,'clipboard',{
                value:{writeText:async text=>window.copied=text}})""")
            page.goto(link)
            page.locator('#host').click()
            expect(page.locator('#invite')).to_be_visible()
            page.locator('#invite').click()
            invite = urlsplit(page.evaluate('copied'))
            assert urlsplit(page.url).netloc == local
            assert invite.scheme == 'https' and invite.netloc == 'offline-test.trycloudflare.com'
            assert page.evaluate('history.state.key') not in invite.query
            assert '&' not in invite.query
            code = parse_qs(invite.query)['i'][0][:9]
            assert code == page.evaluate('history.state.code')
            for host, status in [('unknown.invalid',403),(invite.netloc,303)]:
                connection = http.client.HTTPConnection(local, timeout=5)
                connection.request('GET','/?'+invite.query,headers={'Host':host})
                response = connection.getresponse()
                assert response.status == status
                if status == 303:
                    assert response.getheader('Location') == '/?online='+code
                else:
                    assert not response.getheader('Set-Cookie')
                cookie = response.getheader('Set-Cookie')
                connection.close()
            assert 'Secure' in cookie and 'HttpOnly' in cookie
            result = subprocess.run(['node','-e',peer],text=True,capture_output=True,timeout=8,check=True,
                input=json.dumps(dict(local=local,host=invite.netloc,cookie=cookie.split(';')[0],code=code)))
            assert result.stdout.strip() == 'P2'
            browser.close()
        server.communicate('\n', timeout=5)
        assert server.returncode == 0
        print('Loopback host, simulated HTTPS invitation, guest cookie and P2 WebSocket passed')
    finally:
        if server.poll() is None:
            server.terminate()
