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
require('node:child_process').spawn = () => {
  const mock = Object.assign(new EventEmitter(), {
    stdout:new PassThrough(), stderr:new PassThrough(), kill() { this.emit('close'); }
  });
  setImmediate(()=>mock.stdout.write('https://offline-test.trycloudflare.com\\n'));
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
        link = next(line.strip() for line in server.stdout if line.startswith('http://127.0.0.1:'))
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
            code = parse_qs(invite.query)['online'][0]
            assert code == page.evaluate('history.state.code')
            for host, status in [('unknown.invalid',403),(invite.netloc,303)]:
                connection = http.client.HTTPConnection(local, timeout=5)
                connection.request('GET','/?'+invite.query,headers={'Host':host})
                response = connection.getresponse()
                assert response.status == status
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
