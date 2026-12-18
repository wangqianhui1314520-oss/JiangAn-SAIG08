"""Chrome + Playwright development check. Only a temporary local server, model off.
Run with a development Python with Playwright installed, not the packaged runtime.
"""
import json, os, socket, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
sizes=[(1440,900),(1366,768),(1024,600),(768,1024),(390,844),(360,640),(740,360),(280,360)]
def verify(browser,url,width,height,scenario):
    context=browser.new_context(viewport=dict(width=width,height=height),locale='zh-CN')
    page=context.new_page()
    page.set_default_timeout(10000)
    writes=[];errors=[];external=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda req:writes.append(req.method) if req.method!='GET' else None)
    page.on('request',lambda req:external.append(req.url[:120]) if not req.url.startswith((url,'blob:','data:')) else None)
    if scenario=='storage-disabled':
        page.add_init_script("Object.defineProperty(window,'localStorage',{get:()=>{throw new Error('unavailable')}})")
    page.goto(url)
    def step(n):
        page.wait_for_selector(f'#tour[open][data-step="{n}"]')
        for b in page.locator('#tour button:visible').all():
            r=b.bounding_box()
            assert r and r['x']>=-1 and r['x']+r['width']<=width+1 and r['y']>=-1 and r['y']+r['height']<=height+1, (width,height,r)
    step(1)
    assert page.locator('#toggle').get_attribute('aria-checked')=='false'
    if scenario=='finish':
        page.wait_for_selector('#image:visible')
        page.wait_for_timeout(300)
        if (width,height)==sizes[0] and os.environ.get('JA08_CAPTURE'):
            page.screenshot(path=ROOT/'docs'/'tutorial.png')
        page.click('#tourNext')
        step(2)
        page.click('#tourBack')
        step(1)
        for i in (2,3,4):
            page.click('#tourNext')
            step(i)
        page.click('#tourNext')
    elif scenario=='keyboard':
        page.keyboard.press('ArrowRight')
        step(2)
        page.keyboard.press('ArrowLeft')
        step(1)
        page.keyboard.press('Escape')
    else:
        page.click('#tourSkip')
    page.wait_for_selector('#tour',state='hidden')
    if scenario!='storage-disabled':
        page.reload()
        page.wait_for_selector('#image:visible')
        assert not page.locator('#tour').is_visible()
        page.click('#help')
        page.click('#tourReplay')
        step(1)
        page.keyboard.press('Escape')
    assert not page.locator('#tour').is_visible()
    assert page.locator('#toggle').get_attribute('aria-checked')=='false'
    assert not writes and not errors and not external,(writes,errors,external)
    context.close()

if __name__=='__main__':
    with tempfile.TemporaryDirectory(prefix='ja08-tour-') as tmp:
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0))
            port=sock.getsockname()[1]
        url='http://127.0.0.1:'+str(port)+'/'
        # Disabling lifespan keeps the GPU idle; real static routes and policy middleware are active.
        p=subprocess.Popen([str(ROOT/'runtime/python.exe'),'-X','utf8','-s','-B','-c',
            "import server; server.uvicorn.run(server.app,host=server.HOST,port=server.PORT,lifespan='off',log_level='error')"],
            cwd=ROOT,env=dict(os.environ,JA08_PORT=str(port),JA08_DATA=tmp),creationflags=subprocess.CREATE_NO_WINDOW)
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(channel='chrome',headless=True)
                for _ in range(60):
                    try:
                        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(url+'api/status',timeout=2) as r:
                            assert not json.load(r)['enabled']
                        break
                    except OSError:time.sleep(.3)
                else:raise RuntimeError('Test server startup timeout')
                for size in sizes:
                    for action in ('finish','skip','keyboard','storage-disabled'):
                        verify(browser,url,*size,action)
                    print('PASS',*size,'finish / skip / keyboard / storage-disabled',flush=True)
                browser.close()
                print('PASS 32 scenarios; no JS errors, no external requests, no writes')
        finally:
            p.terminate()
            p.wait(10)

