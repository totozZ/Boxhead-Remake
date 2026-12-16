import { probe } from './tunnel';
import { validRoom } from '../src/remake/invite';
import { existsSync, watchFile, unwatchFile } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { IncomingMessage, ServerResponse } from 'node:http';

export function playtest(remote: boolean) {
  const access = randomBytes(24).toString('hex');
  const cookie = 'boxhead_' + access.slice(0,8) + '=' + access;
  const proof=randomBytes(16).toString('hex');
  let origin = '';
  let published = false;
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
    if (remote && validHost(req) && url.pathname==='/invite-check' && req.method==='HEAD') {
      res.writeHead(204,{'X-Game-Instance':proof}).end();
      return false;
    }
    // One parameter avoids truncation or escaped ampersands in chat apps.
    const short=url.searchParams.get('i')??'';
    if (url.pathname==='/' && validRoom(short.slice(0,9)) && short.slice(9)===access) {
      url.search='';
      url.searchParams.set('online',short.slice(0,9));
      url.searchParams.set('access',access);
    }
    if (validHost(req) && url.pathname === '/' &&
        req.method === 'GET' && url.searchParams.get('access') === access) {
      url.searchParams.delete('access');
      res.setHeader('Set-Cookie',cookie + '; HttpOnly; SameSite=Lax; Path=/' + (remote && req.headers.host !== localHost ? '; Secure' : ''));
      res.writeHead(303,{Location:'/' + url.search}).end();
      return false;
    }
    if (authorized(req)) return true;
    res.writeHead(403,{'Content-Type':'text/plain; charset=utf-8'}).end('邀请不完整或已过期。请让房主保持开服窗口运行，重新复制大厅邀请，在系统浏览器中打开。');
    return false;
  }
  function start(local: string, stop: () => void, publish: (address: string) => void) {
    localHost = new URL(local).host;
    const terminal = createInterface({input:process.stdin});
    const stopPath = resolve('.local/stop-online');
    const abort=new AbortController();
    let timer:ReturnType<typeof setTimeout>|undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    function finish() {
      if (stopped) return;
      stopped = true;
      abort.abort();
      clearTimeout(timer);
      clearTimeout(expiry);
      if (remote) unwatchFile(stopPath);
      tunnel?.kill();
      terminal.close();
      process.stdin.unref?.();
      stop();
    }
    terminal.once('close',finish);
    process.once('SIGINT',finish);
    process.once('SIGTERM',finish);
    function ready(address: string) {
      if (published || stopped) return;
      published=true;
      origin = address;
      if (remote) publish(address);
      const link = local + '/?mode=coop&capacity=4&access=' + access;
      if (remote) console.log('房主专用本机入口，请勿转发。朋友请用大厅里的 HTTPS 邀请链接。');
      console.log(link);
      console.log((remote ? '临时外网已启用，房主本机直连' : '仅本机访问') + ' · 选择地图后创建房间，复制大厅邀请。按回车停止。');
      if (!remote) terminal.once('line',finish);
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
      terminal.once('line',finish);
      let attempts=0;
      function launch() {
        if (stopped) return;
        attempts++;
        const child=spawn(executable,['tunnel','--no-autoupdate','--url',local], {windowsHide:true,stdio:['ignore','pipe','pipe']});
        tunnel=child;
        timer=setTimeout(()=>{
          console.error('未取得临时网址。');
          child.kill();
        },45000);
        let checking=false;
        let registered=false, waiting=true;
        function beginCheck() {
          clearTimeout(timer);
          timer=setTimeout(()=>void check(origin,1),registered?500:12000);
        }
        async function check(address:string,round:number) {
          if (stopped || tunnel!==child) return;
          waiting=false;
          try {
            await probe(address,proof,cookie,abort.signal);
            if (stopped || tunnel!==child) return;
            console.log('已从开服电脑通过外网 HTTPS 和 WSS 自检。其他网络仍需实测。');
            ready(address);
          } catch (error) {
            if (stopped || tunnel!==child) return;
            console.log('外网自检 '+round+'/6 · '+(error instanceof Error ? error.message : '连接失败'));
            if (round<6) timer=setTimeout(()=>void check(address,round+1),[1000,2000,4000,8000,15000][round-1]);
            else child.kill();
          }
        }
        for (const stream of [child.stdout,child.stderr]) {
          createInterface({input:stream}).on('line',line=>{
            if (stopped || tunnel!==child) return;
            if (!registered && line.includes('Registered tunnel connection')) {
              registered=true;
              console.log('隧道已连接中转节点。');
              if (checking && waiting) beginCheck();
            }
            if (checking) return;
            const match=line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com(?=\s|$)/);
            if (!match) return;
            checking=true;
            clearTimeout(timer);
            origin=match[0];
            console.log('已取得域名，正在检查外网网页和实时连接，请稍候。');
            // Older cloudflared builds may omit the registration log.
            beginCheck();
          });
        }
        child.once('error',()=>{
          console.error('未能启动 cloudflared，请检查安装。');
          process.exitCode=1;
          finish();
        });
        child.once('close',()=>{
          if (stopped || tunnel!==child) return;
          clearTimeout(timer);
          tunnel=undefined;
          origin='';
          if (!published && attempts<2) {
            console.log('入口暂不可用，正在更换临时域名。');
            timer=setTimeout(launch,1500);
            return;
          }
          console.error(published?'临时隧道已关闭，邀请已失效。':'公网自检未通过，未发出邀请。请换网络（如手机热点）后重开。若仍失败，请记录上方 HTTPS 或 WSS 错误，不要发送完整邀请。');
          process.exitCode=1;
          finish();
        });
      }
      launch();
    });
  }
  return {access, authorized, allow, start};
}
