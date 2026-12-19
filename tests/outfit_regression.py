# Run from the application root; no existing user database or open port used.
import sys,json,os,time,tempfile,socket,base64,subprocess,urllib.request,urllib.error
from pathlib import Path
from datetime import datetime,timedelta
ROOT=Path(__file__).resolve().parents[1]
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
def call(path, data=None):
    req=urllib.request.Request(url+path,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'})
    with opener.open(req,timeout=350) as r:return json.load(r)
def denied(path, data):
    try:call(path, data)
    except urllib.error.HTTPError as e:
        assert e.code in (400,409),e
        return
    raise AssertionError(path+' should be blocked')
with tempfile.TemporaryDirectory() as tmp:
    with socket.socket() as s:
        s.bind(('127.0.0.1',0)); port=str(s.getsockname()[1])
    url='http://127.0.0.1:'+port+'/api/'
    proc=subprocess.Popen([str(ROOT/'runtime/python.exe'),'-X','utf8','-s','-B','app/server.py','--no-browser'],cwd=ROOT,env=dict(os.environ,JA08_DATA=tmp,JA08_PORT=port))
    try:
        for _ in range(50):
            try: status=call('status');break
            except OSError:time.sleep(.4)
        assert status['idle'] and not status['enabled']
        denied('analyze',{})
        denied('handoff',{'id':1})
        print('PASS: closed on launch; detection and handoff blocked.',flush=True)
        call('load',{})
        for _ in range(180):
            status=call('status')
            if status['ready']:break
            time.sleep(1)
        print(status,flush=True)
        assert status['ready'] and status['dual']
        assert 'CPU' not in status['engine'] or '--cpu-ok' in sys.argv, 'For CPU regression specify --cpu-ok.'
        now=datetime.now()
        tm=lambda mins:(now+timedelta(minutes=mins)).strftime('%H:%M')
        denied('settings',dict(start=tm(10),end=tm(15),enabled=True))
        assert not call('settings',dict(start=tm(-5),end=tm(90),enabled=False))['enabled']
        assert call('settings',dict(enabled=True))['enabled']
        cases=json.loads((ROOT/'samples/manifest.json').read_text('utf-8-sig'))
        cases=[c for c in cases if c['group'] in ('hanfu','cosplay','hat') or c['id']=='a09']
        cases.sort(key=lambda c:(len(c['files']),c['id']))
        report={'type':'AI synthetic fixed regression; not held-out','engine':status['engine'],'cases':[]}
        out=ROOT/'docs/outfit-regression.json'
        for case in cases:
            imgs=['data:image/png;base64,'+base64.b64encode((ROOT/'samples'/name).read_bytes()).decode() for name in case['files']]
            r=call('analyze',dict(images=imgs,mode='single' if len(imgs)==1 else 'sequence',interval=5))
            row=dict(id=case['id'],group=case['group'],n=len(imgs),alerts=r['alerts'],ms=r['ms'],maskCandidates=sum(bool(f['mask']) for f in r['frames']))
            report['cases'].append(row)
            print(row,flush=True)
            if r['alerts']: assert call('handoff',dict(id=r['id']))['ok']
            else: denied('handoff',dict(id=r['id']))
            out.write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf8')
        assert not call('settings',dict(enabled=False))['enabled']
        denied('handoff',dict(id=1))
        print('PASS: manual disable blocks handoff.')
    finally:
        proc.terminate()
        proc.wait(timeout=20)
