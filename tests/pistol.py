"""Capture only game media in Chromium. Keep PCM traces under ignored .local."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64
import wave

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for mode in ['single', 'auto']:
        page = browser.new_page()
        page.add_init_script("""
          const play = HTMLMediaElement.prototype.play;
          window.calls = []; window.channels = []; window.chunks = [];
          window.ends = 0;
          window.addEventListener('click', () => {
            const ctx = window.ctx = new AudioContext();
            const tap = window.tap = ctx.createScriptProcessor(2048,1,1);
            tap.onaudioprocess = e => chunks.push(e.inputBuffer.getChannelData(0).slice());
            tap.connect(ctx.destination);
            ctx.resume();
          }, {once:true, capture:true});
          HTMLMediaElement.prototype.play = function(){
            if(this.src.endsWith('/558.wav')){
              if(!channels.includes(this)){
                channels.push(this);
                ctx.createMediaElementSource(this).connect(tap);
                this.onended = () => ends++;
              }
              calls.push([Math.round(performance.now()),channels.indexOf(this)]);
            }
            return play.call(this);
          };
        """)
        page.goto('http://127.0.0.1:5174/?room=18&difficulty='+('1' if mode=='auto' else '0'))
        page.locator('button').click()
        page.keyboard.down('Space')
        page.wait_for_timeout(1120)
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
        with wave.open(str(Path('.local') / ('w010-'+mode+'.wav')), 'wb') as out:
            out.setparams((1,2,data['rate'],0,'NONE','NONE'))
            out.writeframes(raw)
        print(mode,data,flush=True)
        assert 0 < data['peak'] <= 1
        assert len(data['calls']) == (1 if mode=='single' else 4)
        assert data['ends'] == len(data['calls'])
        page.close()
    browser.close()
