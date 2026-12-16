"""Real serverless WebRTC peers. Requires a network interface; never skips ICE failures."""
import base64
import json
import os
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

CORE = Path(__file__).resolve().parents[1] / 'js' / 'transfert-core.js'


def encoded(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')


def run():
    with sync_playwright() as p:
        executable = os.environ.get('CHROME')
        options = {'headless': True, 'args': ['--no-sandbox', '--allow-loopback-in-peer-connection']}
        if executable:
            options['executable_path'] = executable
        try:
            browser = p.chromium.launch(**options)
        except Exception:
            if executable:
                raise
            system = shutil.which('chromium') or shutil.which('google-chrome')
            if not system:
                raise
            options['executable_path'] = system
            browser = p.chromium.launch(**options)
        try:
            for sender in ('offer', 'answer'):
                context = browser.new_context(bypass_csp=True)
                try:
                    context.route('http://localhost:8765/**', lambda route: route.fulfill(
                        content_type='text/html', body='<!doctype html><title>Transfer test</title>'))
                    a, b = context.new_page(), context.new_page()
                    for page in (a, b):
                        page.goto('http://localhost:8765/')
                        page.add_script_tag(path=str(CORE))
                        page.evaluate('''() => {
                          window.states=[]; window.received=null;
                          window.core=PlumeTransferCore.create({
                            onstate:s=>states.push(s), onsas:s=>window.sas=s,
                            onrole:r=>window.role=r, onofferfile:m=>window.meta=m,
                            onfile:async f=>window.received=await f.blob.text(),
                            onerror:e=>window.failure=e
                          });
                        }''')
                    offer = a.evaluate('(sender)=>core.makeOffer({sender})', sender)
                    parsed = json.loads(base64.urlsafe_b64decode(offer + '=' * (-len(offer) % 4)))
                    expired = dict(parsed, exp=1)
                    assert b.evaluate('''async s=>{try {await core.acceptOffer(s);return false;}catch{return true;}}''', encoded(expired))
                    answer = b.evaluate('(s)=>core.acceptOffer(s)', offer)
                    wrong = json.loads(base64.urlsafe_b64decode(answer + '=' * (-len(answer) % 4)))
                    wrong['id'] = '0' * 32
                    assert a.evaluate('''async s=>{try {await core.acceptAnswer(s);return false;}catch{return true;}}''', encoded(wrong))
                    a.evaluate('(s)=>core.acceptAnswer(s)', answer)
                    assert a.evaluate('sas') == b.evaluate('sas')
                    for page in (a, b):
                        page.wait_for_function("states.includes('connected')", timeout=25000)
                    source, target = (a, b) if sender == 'offer' else (b, a)
                    assert source.evaluate('role') == 'send'
                    assert target.evaluate('role') == 'receive'
                    assert source.evaluate('''async()=>{try {await core.sendFile(new File(['hello'],'test.txt'));return false;}catch{return true;}}''')
                    a.evaluate('core.confirm()')
                    b.evaluate('core.confirm()')
                    for page in (a, b):
                        page.wait_for_function("states.includes('verified')")
                    for filename, size in [('test.exe', 2), ('large.txt', 32*1024*1024+1)]:
                        assert source.evaluate('''async ({filename,size})=>{try {await core.sendFile(new File([new Uint8Array(size)],filename));return false;}catch{return true;}}''', {'filename': filename, 'size': size})
                    source.evaluate("core.sendFile(new File(['hello verified LAN'],'test.txt'))")
                    target.wait_for_function('window.meta')
                    assert target.evaluate('received') is None
                    assert not source.evaluate("states.includes('complete')")
                    target.evaluate('core.acceptFile(true)')
                    target.wait_for_function("received === 'hello verified LAN'")
                    source.wait_for_function("states.includes('complete')")
                    assert target.evaluate("states.includes('complete')")
                    a.evaluate('core.cancel()')
                    b.evaluate('core.cancel()')
                finally:
                    context.close()
            print('Real two-peer transfer passed in both directions')
        finally:
            browser.close()


if __name__ == '__main__':
    run()
