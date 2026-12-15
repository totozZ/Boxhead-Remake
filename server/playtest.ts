import { existsSync, watchFile, unwatchFile } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { IncomingMessage, ServerResponse } from 'node:http';

export function playtest(remote: boolean) {
  const access = randomBytes(24).toString('hex');
  const cookie = 'boxhead_' + access.slice(0,8) + '=' + access;
  let origin = '';
  let localHost = '';
  function validHost(req: IncomingMessage) {
    return !!origin && (req.headers.host === localHost || req.headers.host === new URL(origin).host);
  }
  let tunnel: ChildProcess | undefined;
  let stopped = false;
  function authorized(req: IncomingMessage) {
    return validHost(req) &&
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
    if (validHost(req) && url.pathname === '/' &&
        req.method === 'GET' && url.searchParams.get('access') === access) {
      url.searchParams.delete('access');
      res.setHeader('Set-Cookie',cookie + '; HttpOnly; SameSite=Lax; Path=/' + (remote && req.headers.host !== localHost ? '; Secure' : ''));
      res.writeHead(303,{Location:'/' + url.search}).end();
      return false;
    }
    if (authorized(req)) return true;
    res.writeHead(403,{'Content-Type':'text/plain; charset=utf-8'}).end('请使用本次开服生成的完整邀请链接');
    return false;
  }
  function start(local: string, stop: () => void, publish: (address: string) => void) {
    localHost = new URL(local).host;
    const terminal = createInterface({input:process.stdin});
    const stopPath = resolve('.local/stop-online');
    let expiry: ReturnType<typeof setTimeout> | undefined;
    function finish() {
      if (stopped) return;
      stopped = true;
      clearTimeout(expiry);
      if (remote) unwatchFile(stopPath);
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
      if (remote) publish(address);
      const link = local + '/?mode=coop&capacity=4&access=' + access;
      if (remote) console.log('房主专用本机入口，请勿转发。朋友请用大厅里的 HTTPS 邀请链接。');
      console.log(link);
      console.log((remote ? '临时外网已启用，房主本机直连' : '仅本机访问') + ' · 选择地图后创建房间，复制大厅邀请。按回车停止。');
      terminal.once('line',finish);
      if (process.platform === 'win32' && !process.argv.includes('--no-browser')) {
        spawn('explorer.exe',[link],{windowsHide:true,stdio:'ignore'}).on('error',() => console.log('请手动打开上方链接'));
      }
    }
    if (!remote) return ready(local);
    console.log('将通过临时隧道对外提供网页和游戏资源。确认有分发许可并同意公网开放，请输入 OPEN，否则退出。');
    terminal.once('line', answer => {
      if (answer !== 'OPEN') return finish();
      const started = Date.now();
      watchFile(stopPath, {interval:500}, current => {
        if (current.mtimeMs >= started) finish();
      });
      expiry = setTimeout(finish, 2 * 60 * 60 * 1000);
      console.log('公网内测最长 2 小时。可按回车或双击 Playtest-Stop.cmd 提前停止。');
      const binary = resolve('.local/bin/cloudflared.exe');
      const executable = process.platform === 'win32' && existsSync(binary) ? binary : 'cloudflared';
      tunnel = spawn(executable,['tunnel','--no-autoupdate','--url',local], {windowsHide:true,stdio:['ignore','pipe','pipe']});
      const timeout = setTimeout(() => {
        console.error('未取得临时网址，已停止。');
        finish();
      }, 45000);
      for (const stream of [tunnel.stdout!,tunnel.stderr!]) {
        createInterface({input:stream}).on('line',line => {
          if (!origin && (line.includes(' ERR ') || line.includes('failed to request quick tunnel'))) {
            console.error(line.replace(/https?:\/\/[^\s]+/g, '[URL]').slice(0,300));
          }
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
