"""Local mutation mode selection, four-seat roster and actual server snapshots."""
import json
import os
import zlib
from playwright.sync_api import sync_playwright, expect

base = os.getenv('REMAKE_URL','http://127.0.0.1:5174/')
with sync_playwright() as pw:
    browser = getattr(pw, os.getenv('ENGINE','chromium')).launch()
    pages = [browser.new_page() for _ in range(4)]
    errors = []
    states = [{} for _ in pages]

    def record(data, bank):
        if isinstance(data, bytes):
            packet = json.loads(zlib.decompress(data[4:],-15))
            if packet['type'] == 'state':
                state = packet['state']
                bank[state['ticks']] = state['enemies']

    for page, bank in zip(pages,states):
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.on('websocket',lambda ws, bank=bank:
                ws.on('framereceived',lambda data: record(data,bank)))
    host = pages[0]
    host.goto(base+'?mode=coop&room=1')
    expect(host.locator('#mutants')).to_be_hidden()
    level = os.getenv('MUTANT_LEVEL','4')
    host.locator('#difficulty').select_option(level)
    expect(host.locator('#mutants')).to_be_visible()
    host.locator('#skin2').select_option('Ember')
    host.locator('#characters label').filter(has_text='霜刃').click()
    host.reload()
    expect(host.locator('#skin2')).to_have_value('Ember')
    expect(host.locator('#characters input:checked')).to_have_value('Frost')
    host.locator('#capacity').select_option('4')
    host.locator('#host').click()
    expect(host.locator('#summary')).to_contain_text('你是 P1')
    assert 'online=01'+level in host.url
    for i, page in enumerate(pages):
        if i:
            page.goto(host.url)
        expect(page.locator('#summary')).to_contain_text(f'你是 P{i+1}')
        page.locator('#my-character').select_option(['Frost','Ember','Falcon','Onyx'][i])
    expect(host.locator('#teammate')).to_contain_text('P2 熔岩')
    expect(pages[3].locator('#teammate')).to_contain_text('P1 霜刃')
    expect(host.locator('#teammate')).to_contain_text('P3 白隼')
    expect(host.locator('#teammate')).to_contain_text('P4 黑曜')
    for page in reversed(pages):
        page.locator('button').click()
    for page in pages:
        expect(page.locator('#panel')).to_be_hidden()
    host.wait_for_timeout(6000 if level == '5' else 4500)
    host.keyboard.press('p')
    for page in pages:
        expect(page.locator('#panel')).to_be_visible()
    tick = max(set.intersection(*(set(bank) for bank in states)))
    rows = states[0][tick]
    assert all(bank[tick]==rows for bank in states)
    assert {'runner','shell','zombie'} <= {row[0] for row in rows}
    if level == '5':
        assert any(row[0]=='herald' for row in rows)
    else:
        assert not any(row[0]=='herald' for row in rows)
    assert not errors, errors
    print('Four seats matched at tick',tick,[row[0] for row in rows],flush=True)
    browser.close()
