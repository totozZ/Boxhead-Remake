"""Play a real single-player burst without Web Audio, including a cold start."""
from playwright.sync_api import sync_playwright, expect
import os

with sync_playwright() as pw:
    engine = os.getenv('AUDIO_BROWSER', 'chromium')
    browser = getattr(pw, engine).launch()
    for difficulty, stock in [(1,100),(2,200)]:
        page = browser.new_page()
        page.add_init_script("""
          Object.defineProperty(window,'AudioContext',{value:undefined});
          const play = HTMLMediaElement.prototype.play;
          window.calls=0; window.ends=0; window.busy=new Set(); window.restarts=0;
          HTMLMediaElement.prototype.play = function(){
            if(this.src.endsWith('/562.wav')){
              calls++;
              if(busy.has(this)) restarts++;
              busy.add(this);
              this.onended = ()=>{ends++;busy.delete(this)};
            }
            return play.call(this);
          };
        """)
        page.goto(os.getenv('REMAKE_URL','http://127.0.0.1:5174/')+f'?room=18&difficulty={difficulty}')
        page.locator('button').click()
        page.keyboard.press('2')
        expect(page.locator('#gun')).to_have_text(f'UZI {stock}')
        page.keyboard.down('Space')
        page.wait_for_timeout(1200)
        page.keyboard.up('Space')
        page.wait_for_timeout(1000)
        stats = page.evaluate('[calls,ends,restarts]')
        print(engine,difficulty,stats,flush=True)
        used = stock-int(page.locator('#gun').inner_text().split()[-1])
        assert used >= 7*difficulty and stats == [used,used,0]
        page.close()
    browser.close()
