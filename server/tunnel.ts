import { request } from 'node:https';
import { WebSocket } from 'ws';

// Reach the exact process behind the freshly allocated domain before sending a
// session cookie. A CDN error page or another run must never count as success.
export async function probe(origin:string, proof:string, cookie:string, stop:AbortSignal) {
  const signal=AbortSignal.any([stop,AbortSignal.timeout(6500)]);
  const host=new URL(origin).hostname;
  await new Promise<void>((resolve,reject)=>{
    const req=request({host,method:'HEAD',path:'/invite-check',signal,agent:false},res=>{
      res.resume();
      if (res.statusCode===204 && res.headers['x-game-instance']===proof) resolve();
      else reject(new Error(res.statusCode===204?'HTTPS 实例不匹配':'HTTPS '+res.statusCode));
    });
    req.on('error',(e:NodeJS.ErrnoException)=>reject(new Error('HTTPS '+(e.code??'连接失败'))));
    req.end();
  });
  signal.throwIfAborted();
  await new Promise<void>((resolve,reject)=>{
    const ws=new WebSocket('wss://'+host+'/play',{
      origin, headers:{Cookie:cookie}, handshakeTimeout:5000, perMessageDeflate:false,
    });
    const cancel=()=>ws.terminate();
    signal.addEventListener('abort',cancel,{once:true});
    ws.once('open',()=>{ resolve(); ws.terminate(); });
    ws.on('error',()=>reject(new Error('WSS 握手失败')));
    ws.once('close',()=>{
      signal.removeEventListener('abort',cancel);
      reject(new Error('WSS 已断开'));
    });
  });
}
