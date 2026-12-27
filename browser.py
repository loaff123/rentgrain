"""Run the same interaction tests on a staged project subpath and the published site."""
import argparse
import csv
import io
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import sys
import tempfile
from threading import Thread
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(Path(__file__).resolve().parent))
from release import WEB, ROOT, get


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


def check(browser,url,w,h,out):
    errors=[]
    seen=set()

    def open_page():
        page=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<=390)
        page.set_default_timeout(10000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type in ('warning','error') else None)
        page.on('requestfailed',lambda r:errors.append(r.url) if r.failure!='net::ERR_ABORTED' else None)
        page.on('response',lambda r:seen.add(r.url) if r.ok or r.status==304 else errors.append(str(r.status)))
        return page,page.locator

    page,L=open_page()

    def click(id):
        L('#'+id).click()

    def check_layout():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not page.evaluate("""[...document.querySelectorAll('button,select,input,textarea')].some(
        e=>e.offsetWidth>0 && !(e.textContent.trim() || e.labels?.length || e.getAttribute('aria-label')))""")
        assert not page.evaluate("""[...document.querySelectorAll('input,select,button')].some(
        e=>e.offsetWidth && e.getBoundingClientRect().right > innerWidth+0.5)""")

    def ready():
        expect(L('#work')).to_be_visible()
        check_layout()

    def download(id):
        with page.expect_download() as d:
            click(id)
        return d.value.path().read_text()

    def sample(name):
        L('#sample').select_option(name)
        ready()

    def fixture(name):
        return json.loads(get('evidence/'+name+'.json'))

    def verify_csv(name,index=0):
        r=fixture(name)['solution']['choices'][index]
        pairs=list(csv.reader(io.StringIO(download('save'))))
        assert pairs[0]==['tenant','room','payment']
        assert pairs[1:]==[[f'T{i+1}',chr(65+j),f"{r['prices'][j]/100:.2f}"] for i,j in enumerate(r['rooms'])]

    page.goto(url,wait_until='networkidle')
    for lang,title in [('en','Split the rent'),('zh','分房间')]:
        ready()
        assert L('html').get_attribute('lang').startswith(lang)
        expect(L('h1')).to_contain_text(title)
        assert L('.blueprint').first.evaluate("e=>getComputedStyle(e).backgroundColor")!='rgba(0, 0, 0, 0)'
        page.evaluate('window.scrollTo(0,0)')
        page.screenshot(path=out/f'{lang}-{w}.png',full_page=True)
        L('#lang').press('Enter')
    assert L('#metrics strong').all_text_contents()==['$1200.00','4','$21.25','$0.00']
    assert download('source')==get('examples/terrace.json').decode()
    assert json.loads(download('report'))==fixture('terrace')
    verify_csv('terrace')
    L('#option').select_option('1')
    verify_csv('terrace',1)
    L('[data-i="2"]').press('Space')
    expect(L('[data-i="2"]')).to_be_focused()
    expect(L('#tenant')).to_contain_text('T3 · Room A')
    sample('budget')
    verify_csv('budget')
    expect(L('#message')).to_contain_text('$200.00')
    assert L('td.warn').count()==1
    sample('penny')
    expect(L('#message')).to_contain_text('Fractional')
    assert json.loads(download('report'))==fixture('penny')
    sample('gap')
    expect(L('#offers')).to_contain_text('$300.02')
    assert json.loads(download('report'))==fixture('quote')
    L('#price').fill('300.00')
    L('#price').press('Enter')
    expect(L('#offers')).to_contain_text('Feasible trial')
    verify_csv('gap')
    L('#price').fill('9.888')
    click('test')
    expect(L('#offers')).to_contain_text('decimal')
    assert not json.loads(download('report'))['view']['offers']
    # A new browser context also checks a fresh load without stored household data.
    assert not errors,errors
    assert all(u.startswith(url) for u in seen)
    page.close()
    page,L=open_page()
    page.goto(url,wait_until='networkidle')
    ready()
    click('test')
    trial=json.loads(download('report'))['view']
    assert trial['offers']==[trial['allocation']]
    sample('short')
    expect(L('#save')).to_be_disabled()
    expect(L('#plan')).to_be_hidden()
    assert json.loads(download('report'))==fixture('short')
    click('edit')
    check_layout()
    L('#v0_1').fill('0')
    click('run')
    expect(L('#error')).to_contain_text('T1')
    L('#v0_1').fill('470')
    L('#v0_-1').fill('520')
    click('run')
    ready()
    assert json.loads(download('report'))['input']['caps']==[52000,49000]
    click('edit')
    L('#size').select_option('6')
    check_layout()
    L('#rent').fill('1200')
    for i in range(6):
        for j in range(-1,6):
            L(f'#v{i}_{j}').fill('250' if j<0 else '200')
    click('run')
    ready()
    assert L('#option option').count()==720
    L('#option').select_option('719')
    assert L('#cards button').count()==6
    check_layout()
    click('edit')
    page.keyboard.press('Escape')
    expect(L('dialog')).to_be_hidden()
    sample('terrace')
    page.reload(wait_until='networkidle')
    ready()
    assert all(u.startswith(url) for u in seen)
    assert {url+x for x in ('style.css','samples.mjs','app.mjs','data.mjs')}<=seen
    assert not errors,errors
    print('PASS',w,h,'languages, layout, keyboard, CSV, JSON, quotes, caps, recovery, 720 assignments, refresh',flush=True)
    page.close()


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('output',type=Path)
    ap.add_argument('--live',action='store_true')
    args=ap.parse_args()
    args.output.mkdir(parents=True,exist_ok=False)
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        if args.live:
            url='https://loaff123.github.io/rentgrain/'
        else:
            stage=Path(temp)/'rentgrain'
            stage.mkdir()
            for f in WEB:
                shutil.copyfile(ROOT/f,stage/f)
            srv=ThreadingHTTPServer(('127.0.0.1',0),lambda *a:Quiet(*a,directory=temp))
            Thread(target=srv.serve_forever,daemon=True).start()
            url=f'http://127.0.0.1:{srv.server_port}/rentgrain/'
        for f in WEB:
            if f!='.nojekyll':
                with urlopen(url+('' if f=='index.html' else f),timeout=25) as r:
                    assert r.read()==get(f),f
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        print(url,browser.version,flush=True)
        for w,h in [(1366,900),(390,844),(320,720),(768,1024)]:
            check(browser,url,w,h,args.output)
        browser.close()
        if not args.live:
            srv.shutdown()
            srv.server_close()


if __name__=='__main__':
    main()
