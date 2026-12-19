from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile,socket,subprocess,os,time,urllib.request
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp, socket.socket() as sock:
    sock.bind(('127.0.0.1',0))
    port=str(sock.getsockname()[1])
    sock.close()
    url='http://127.0.0.1:'+port
    server=subprocess.Popen([str(root/'runtime/python.exe'),'-X','utf8','-s','-B','app/server.py','--no-browser'],cwd=root,env=dict(os.environ,JA08_PORT=port,JA08_DATA=tmp))
    try:
        for _ in range(75):
            try:
                urllib.request.build_opener(urllib.request.ProxyHandler({})).open(url+'/api/status',timeout=2).close()
                break
            except OSError:time.sleep(.25)
        with sync_playwright() as p:
            browser=p.chromium.launch(channel='chrome',headless=True,args=['--mute-audio'])
            page=browser.new_page(viewport={'width':1550,'height':960})
            page.on('pageerror',lambda e:print('Error',e))
            from http.server import BaseHTTPRequestHandler,HTTPServer
            from threading import Thread
            class Parent(BaseHTTPRequestHandler):
                def do_GET(self):
                    self.send_response(200)
                    self.send_header('Content-Type','text/html')
                    self.end_headers()
                    self.wfile.write(('<style>body{margin:0}</style><script>window.onmessage=e=>window.eventData=e.data</script><iframe style="border:none" width=1550 height=960 src="'+url+'/"></iframe>').encode())
            h=HTTPServer(('127.0.0.1',19000),Parent)
            Thread(target=h.serve_forever,daemon=True).start()
            page.goto('http://127.0.0.1:19000/fixture')
            fr=page.frame_locator('iframe')
            q=fr.locator
            q('#tourSkip').click()
            q('#loadModels').click()
            print('PASS: on-demand load',flush=True)
            q('#ready.live').wait_for(timeout=150000)
            assert q('#toggle').get_attribute('aria-checked')=='false'
            q('[data-sample="a09"]').click()
            q('#toggle').click()
            q('#run').click()
            q('#sendReview').wait_for(timeout=110000)
            page.screenshot(path=str(root/'docs/07-handoff.png'))
            q('#sendReview').click()
            page.wait_for_function("window.eventData?.module==='08' && eventData.image.startsWith('data:image/jpeg;')")
            print('PASS: handoff',page.evaluate('eventData.note'))
            h.shutdown();h.server_close()
            q('#toggle').click()
            q('#sendReview').wait_for(state='detached')
            assert q('#run').is_disabled()
            print('PASS: disabled after shift')
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=15)
