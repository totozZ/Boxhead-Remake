"""Check mixed automatic audio on four loopback seats with real browser media."""
import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    engine = os.getenv('AUDIO_BROWSER','chromium')
    browser = getattr(pw,engine).launch()
    pages = [browser.new_page() for _ in range(4)]
    host = pages[0]
    host.add_init_script("""
        window.channels = new Set();
        window.sources = new Set();
        window.completed = 0;
        if (typeof AudioBufferSourceNode !== 'undefined') {
            const start = AudioBufferSourceNode.prototype.start;
            AudioBufferSourceNode.prototype.start = function(when) {
                calls[562]++;
                sources.add(this);
                this.addEventListener('ended', () => {
                    sources.delete(this);
                    completed++;
                });
                return start.call(this,when);
            };
        }
        window.rewinds = 0;
        window.calls = {558:0,562:0};
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function() {
            const match = this.src.match(/(558|562)[.]wav$/);
            if(match) {
                if(!this.paused && this.currentTime>0 && !this.ended) rewinds++;
                if(!channels.has(this) && match[1]==='562') {
                    this.addEventListener('ended',()=>completed++);
                }
                channels.add(this);
                calls[match[1]]++;
            }
            return play.call(this);
        };
    """)
    host.goto(os.getenv('REMAKE_URL','http://127.0.0.1:5174/')+'?online=182&capacity=4')
    expect(host.locator('#summary')).to_contain_text('你是 P1')
    for i, page in enumerate(pages[1:],2):
        page.goto(host.url)
        expect(page.locator('#summary')).to_contain_text(f'你是 P{i}')

    def start():
        for page in reversed(pages):
            page.locator('button').click()
        for page in pages:
            expect(page.locator('#panel')).to_be_hidden()

    start()
    # Move apart so friendly damage cannot interrupt the audio sample.
    directions = ['ArrowDown','ArrowUp','ArrowLeft','ArrowRight']
    for page, arrow in zip(pages,directions):
        page.keyboard.down(arrow)
    host.wait_for_timeout(900)
    for page, arrow in zip(pages,directions):
        page.keyboard.up(arrow)
    for page in pages[:3]:
        page.keyboard.press('2')
        expect(page.locator('#gun')).to_contain_text('UZI 200')
    for page in pages:
        page.keyboard.down('Space')
    host.wait_for_timeout(1200)
    ends = host.evaluate('completed')
    print(engine,'natural UZI completions before pause',ends,host.evaluate('calls'),flush=True)
    assert ends >= 7
    host.keyboard.press('p')
    expect(host.locator('button')).to_have_text('准备继续')
    for page in pages:
        page.keyboard.up('Space')
    host.wait_for_function('sources.size===0',timeout=2000)
    result = host.evaluate('''() => ({calls,rewinds, size:channels.size,
        stopped:[...channels].every(c=>c.paused)})''')
    print(result,flush=True)
    assert result['stopped'] and not result['rewinds'] and result['size'] <= 20
    assert result['calls']['562'] >= 12 and result['calls']['558'] >= 3
    host.locator('#mute').check()
    start()
    for page in pages:
        page.keyboard.down('Space')
    host.wait_for_timeout(550)
    assert host.evaluate('calls') == result['calls']
    assert host.evaluate('[...channels].every(c=>c.muted && c.paused)')
    assert int(pages[1].locator('#gun').inner_text().split()[-1]) < 185
    print('Mixed four-seat burst, pause and muted resume passed')
    browser.close()
