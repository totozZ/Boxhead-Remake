"""Capture only game media in Chromium. Keep PCM traces under ignored .local."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64
import wave

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for mode, difficulty, sound in [('single',0,558), ('auto',1,558), ('uzi',1,562), ('rapid',2,562)]:
        page = browser.new_page()
        page.add_init_script("""
          const play = HTMLMediaElement.prototype.play;
          window.calls = []; window.channels = []; window.chunks = [];
          window.ends = 0;
          function capture(ctx) {
            window.ctx = ctx;
            const tap = window.tap = ctx.createScriptProcessor(2048,1,1);
            tap.onaudioprocess = e => chunks.push(e.inputBuffer.getChannelData(0).slice());
            tap.connect(ctx.destination);
            ctx.resume();
          }
          if (SOUND === 558) {
            window.addEventListener('click', () => capture(new AudioContext()), {once:true,capture:true});
          } else {
            const connect = GainNode.prototype.connect;
            GainNode.prototype.connect = function(dest) {
              if(dest === this.context.destination) {
                capture(this.context);
                return connect.call(this,tap);
              }
              return connect.call(this,dest);
            };
            const start = AudioBufferSourceNode.prototype.start;
            AudioBufferSourceNode.prototype.start = function(when){
              calls.push([Math.round(performance.now()),Math.round(1000*when)]);
              this.addEventListener('ended',()=>ends++);
              return start.call(this,when);
            };
          }
          HTMLMediaElement.prototype.play = function(){
            if(SOUND === 558 && this.src.endsWith('/SOUND.wav')){
              if(!channels.includes(this)){
                channels.push(this);
                ctx.createMediaElementSource(this).connect(tap);
                this.onended = () => ends++;
              }
              calls.push([Math.round(performance.now()),channels.indexOf(this)]);
            }
            return play.call(this);
          };
        """.replace("SOUND",str(sound)))
        page.goto('http://127.0.0.1:5174/?room=18&difficulty='+str(difficulty))
        page.locator('button').click()
        if sound == 562:
            page.keyboard.press('2')
            page.wait_for_function("document.querySelector('#gun').textContent.startsWith('UZI ')")
            page.wait_for_function('window.ctx && ctx.currentTime > .2',timeout=3000)
            initial = int(page.locator('#gun').inner_text().split()[-1])
        page.keyboard.down('Space')
        page.wait_for_timeout(1120 if sound == 558 else 1240)
        page.keyboard.up('Space')
        page.wait_for_timeout(850)
        data = page.evaluate("""() => {
          let pcm='',peak=0;
          for(const chunk of chunks) for(const value of chunk){
            peak=Math.max(peak,Math.abs(value));
            const v=Math.round(Math.max(-1,Math.min(1,value))*32767);
            pcm+=String.fromCharCode(v&255,(v>>8)&255);
          }
          return {calls,ends,peak,rate:ctx.sampleRate,pcm:btoa(pcm)};
        }""")
        raw = base64.b64decode(data.pop('pcm'))
        with wave.open(str(Path('.local') / (('w010-' if sound == 558 else 'w011-')+mode+'.wav')), 'wb') as out:
            out.setparams((1,2,data['rate'],0,'NONE','NONE'))
            out.writeframes(raw)
        print(mode,data,flush=True)
        assert 0 < data['peak'] <= 1
        if sound == 562:
            ammo = int(page.locator('#gun').inner_text().split()[-1])
            assert len(data['calls']) == initial - ammo
            assert abs(len(data['calls']) - (8 if mode=='uzi' else 16)) <= 1
        else:
            assert len(data['calls']) == (1 if mode=='single' else 4)
        assert data['ends'] == len(data['calls'])
        page.close()
    browser.close()
