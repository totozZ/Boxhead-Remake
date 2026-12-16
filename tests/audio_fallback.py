"""Play a real single-player burst without Web Audio, including a cold start."""
from playwright.sync_api import sync_playwright, expect
import os

with sync_playwright() as pw:
    engine = os.getenv('AUDIO_BROWSER', 'chromium')
    inject = os.getenv('AUDIO_STALL') == '1'
    browser = getattr(pw, engine).launch()
    for difficulty, stock in [(1,100),(2,200)]:
        page = browser.new_page()
        page.add_init_script("""
          Object.defineProperty(window,'AudioContext',{value:undefined});
          const play = HTMLMediaElement.prototype.play;
          window.resumes=0; window.calls=0; window.ends=0; window.busy=new Set(); window.restarts=0; window.durations=[];
          const pause = HTMLMediaElement.prototype.pause;
          let frozen;
          HTMLMediaElement.prototype.pause = function(){
            if (busy.has(this) && !this.ended && !this.paused && this.currentTime < .02 &&
                this.currentTime === this.probe && performance.now()-this.began >= 100 && !this.retry){
              frozen=this;
              queueMicrotask(()=>{frozen=undefined});
            }
            if (this.simulated) {
              delete this.paused;
              delete this.simulated;
            }
            return pause.call(this);
          };
          HTMLMediaElement.prototype.play = function(){
            if(this.src.endsWith('/562.wav')){
              calls++;
              if(busy.has(this)) restarts++;
              this.retry = !!frozen && frozen !== this && frozen.paused &&
                  Math.abs(frozen.probe-this.currentTime)<.002 && busy.delete(frozen);
              if(this.retry) resumes++;
              busy.add(this);
              const start=this.began=this.retry ? frozen.began : performance.now();
              setTimeout(()=>{this.probe=this.currentTime},55);
              this.onended = ()=>{
                if (busy.delete(this)) {
                  ends++;
                  durations.push(Math.round(performance.now()-start));
                }
              };
            }
            // Simulate a decoder accepting play() but leaving the first clock at zero.
            // Its replacement must run through the real browser media backend.
            if (INJECT && calls === 1 && busy.has(this)) {
              this.simulated=true;
              Object.defineProperty(this,'paused',{value:false,configurable:true});
              return Promise.resolve();
            }
            return play.call(this);
          };
        """.replace("INJECT", "true" if inject else "false"))
        page.goto(os.getenv('REMAKE_URL','http://127.0.0.1:5174/')+f'?room=18&difficulty={difficulty}')
        page.locator('button').click()
        page.keyboard.press('2')
        expect(page.locator('#gun')).to_have_text(f'UZI {stock}')
        page.keyboard.down('Space')
        page.wait_for_timeout(1200)
        page.keyboard.up('Space')
        page.wait_for_timeout(1000)
        stats = page.evaluate('[calls,ends,restarts]')
        durations = page.evaluate('durations')
        print(engine,difficulty,stats,'resumes',page.evaluate('resumes'),'play to ended (ms)',durations,flush=True)
        # A complete 303 ms sample must not sit in the decoder queue for another full sample.
        retries = page.evaluate('resumes')
        if inject:
            assert retries >= 1
        if stats[0] != stats[1]+retries:
            print('Pending media state',page.evaluate('[...busy].map(c=>[c.currentTime,c.readyState,c.paused,c.ended,c.seeking])'))
        assert durations and min(durations) >= 250 and max(durations) < 606
        used = stock-int(page.locator('#gun').inner_text().split()[-1])
        assert used >= 7*difficulty and stats == [used+retries,used,0]
        page.close()
    browser.close()
