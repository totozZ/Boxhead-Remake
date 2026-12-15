import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { IncomingMessage, ServerResponse } from 'node:http';

export function playtest(remote: boolean) {
  const access = randomBytes(24).toString('hex');
  const cookie = 'boxhead_' + access.slice(0,8) + '=' + access;
  let origin = '';
  let tunnel: ChildProcess | undefined;
  let stopped = false;
  function authorized(req: IncomingMessage) {
    return !!origin && req.headers.host === new URL(origin).host &&
      !!req.headers.cookie?.split(/; */).includes(cookie);
  }
  function allow(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','private, no-store');
    if (!req.url?.startsWith('/')) {
      res.writeHead(400).end();
      return false;
    }
    const url = new URL('http://localhost' + req.url);
    if (origin && req.headers.host === new URL(origin).host && url.pathname === '/' &&
        req.method === 'GET' && url.searchParams.get('access') === access) {
      url.searchParams.delete('access');
      res.setHeader('Set-Cookie',cookie + '; HttpOnly; SameSite=Lax; Path=/' + (remote ? '; Secure' : ''));
      res.writeHead(303,{Location:'/' + url.search}).end();
      return false;
    }
    if (authorized(req)) return true;
    res.writeHead(403,{'Content-Type':'text/plain; charset=utf-8'}).end('请使用本次开服生成的完整邀请链接');
    return false;
  }
  function start(local: string, stop: () => void) {
    const terminal = createInterface({input:process.stdin});
    function finish() {
      if (stopped) return;
      stopped = true;
      tunnel?.kill();
      terminal.close();
      stop();
    }
    terminal.once('close',finish);
    process.once('SIGINT',finish);
    process.once('SIGTERM',finish);
    function ready(address: string) {
      if (origin || stopped) return;
      origin = address;
      const link = origin + '/?mode=coop&capacity=4&access=' + access;
      console.log(link);
      console.log((remote ? '临时外网入口' : '仅本机访问') + ' · 选择地图后创建房间，复制大厅邀请。按回车停止。');
      terminal.once('line',finish);
      if (process.platform === 'win32' && !process.argv.includes('--no-browser')) {
        spawn('explorer.exe',[link],{windowsHide:true,stdio:'ignore'}).on('error',() => console.log('请手动打开上方链接'));
      }
    }
    if (!remote) return ready(local);
    console.log('将通过临时隧道对外提供网页和游戏资源。确认有分发许可并同意公网开放，请输入 OPEN，否则退出。');
    terminal.once('line', answer => {
      if (answer !== 'OPEN') return finish();
      tunnel = spawn('cloudflared',['tunnel','--url',local], {windowsHide:true,stdio:['ignore','pipe','pipe']});
      const timeout = setTimeout(() => {
        console.error('未取得临时网址，已停止。');
        finish();
      }, 45000);
      for (const stream of [tunnel.stdout!,tunnel.stderr!]) {
        createInterface({input:stream}).on('line',line => {
          const match = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com(?=\s|$)/);
          if (match) {
            clearTimeout(timeout);
            ready(match[0]);
          }
        });
      }
      tunnel.once('error',() => console.error('未能启动 cloudflared，请检查安装。'));
      tunnel.once('close',() => {
        clearTimeout(timeout);
        if (!stopped) console.error('临时隧道已关闭。');
        finish();
      });
    });
  }
  return {access, authorized, allow, start};
}
