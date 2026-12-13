"""Check real room retention and cleanup using the standalone test host."""
import os, re, time
from playwright.sync_api import sync_playwright, expect

base = os.environ["REMAKE_URL"]
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    a = browser.new_page(is_mobile=True, has_touch=True, viewport={"width":320,"height":568})
    b = browser.new_page()
    a.goto(base+"?online=181")
    expect(a.locator("strong")).to_have_text(re.compile("房间 [0-9]{9}"))
    b.goto(a.url)
    expect(a.locator("#summary")).to_contain_text("队友未准备")
    a.locator("button").tap()
    b.locator("button").click()
    expect(a.locator("#panel")).to_be_hidden()
    start = time.monotonic()
    b.close()
    status = a.locator("#summary")
    expect(status).to_contain_text("剩余 30 秒")
    expect(a.locator("button")).to_be_hidden()
    expect(status).to_contain_text(re.compile("剩余 2[78] 秒"))
    expect(status).to_contain_text("剩余 1 秒", timeout=32000)
    expect(status).to_have_text("重连超时")
    elapsed = time.monotonic()-start
    assert 29.9 <= elapsed < 35, elapsed
    assert a.evaluate("history.state===null")
    assert a.request.get(base+"health").json() == {"rooms":0,"clients":0}
    print(f"Countdown and seat expiry passed in {elapsed:.2f}s")
    browser.close()
