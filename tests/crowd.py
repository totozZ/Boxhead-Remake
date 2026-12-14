"""Run with npm run remake. Measure real Canvas calls for 60 simulated seconds per group."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
base = 'http://127.0.0.1:5174/'
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-precise-memory-info'])
    print(browser.version, flush=True)
    results = []
    for count in (100, 150, 300):
        page = browser.new_page(viewport={'width':844,'height':390},is_mobile=True,has_touch=True)
        page.goto(base+'remake-assets/manifest.json')
        page.set_content('<meta name="viewport" content="width=device-width"><body style="margin:0;background:black">')
        result = page.evaluate('''async ([path,count])=>{
          const {crowd,command} = await import(path+'/tests/crowd.mjs');
          const {Renderer,load,browserSurface} = await import(path+'/src/remake/render.ts');
          const assets = await load(18), ctx = browserSurface(640,480);
          document.body.append(ctx.canvas);
          ctx.canvas.style.height='100vh';
          const frames=1500, game=crowd(assets.room,count,frames);
          const renderer=new Renderer(ctx,assets,game.best,browserSurface);
          const intervals=[], updates=[], draws=[];
          let last, maxHeap=0, maxSounds=0, visible=0;
          const start=performance.now();
          while(game.ticks<frames) {
            await new Promise(requestAnimationFrame);
            const now=performance.now();
            const target=Math.min(frames,Math.floor((now-start)/40));
            if(target<=game.ticks) continue;
            if(last) intervals.push(now-last);
            last=now;
            while(game.ticks<target) {
              const t=performance.now();
              game.step(command(game.ticks));
              updates.push(performance.now()-t);
              renderer.stamp(game);
              maxSounds=Math.max(maxSounds,game.sounds.length);
              if(game.enemies.length!==count || game.result) throw Error('Crowd changed');
            }
            const t=performance.now();
            renderer.draw(game);
            draws.push(performance.now()-t);
            if(draws.length%25===0){
              const camera=renderer.camera(game);
              visible=Math.max(visible,game.enemies.filter(a=>a.x*32>=camera.x &&
                a.x*32<camera.x+640 && a.y*32>=camera.y && a.y*32<camera.y+480).length);
              maxHeap=Math.max(maxHeap,performance.memory.usedJSHeapSize);
            }
          }
          const elapsed=performance.now()-start;
          const stats=a=>{
            a.sort((x,y)=>x-y);
            return [a[Math.floor(a.length/2)],a[Math.floor(a.length*.95)]].map(v=>+v.toFixed(2));
          };
          return {count,frames,draws:draws.length,fps:+(draws.length*1000/elapsed).toFixed(2),
            interval:stats(intervals),step:stats(updates),draw:stats(draws),maxSounds,visible,
            heapMiB:+(maxHeap/1048576).toFixed(1)};
        }''', ['/@fs/'+root.as_posix(),count])
        results.append(result)
        print(result,flush=True)
        page.close()
    (root/'.local/crowd-browser.json').write_text(json.dumps(results),encoding='utf8')
    browser.close()
