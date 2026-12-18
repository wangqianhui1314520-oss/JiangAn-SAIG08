"""Run the bundled AI still pictures against a fresh local server, never the duty-session DB."""
import base64,hashlib,json,os,socket,subprocess,sys,tempfile,time,urllib.error,urllib.request,statistics
from datetime import datetime,timedelta
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/('docs' if '--publish' in sys.argv else '.local/retest')
OUT.mkdir(exist_ok=True,parents=True)
DEMO=ROOT/'samples'
CASES=json.loads((DEMO/'manifest.json').read_text('utf-8-sig'))
assert len(set(c['id'] for c in CASES))==len(CASES)
assert len({hashlib.sha256((DEMO/f).read_bytes()).digest() for c in CASES for f in c['files']})==sum(len(c['files']) for c in CASES)
with socket.socket() as s:
    s.bind(('127.0.0.1',0))
    port=s.getsockname()[1]
client=urllib.request.build_opener(urllib.request.ProxyHandler({}))
def api(endpoint,payload=None):
    raw=None if payload is None else json.dumps(payload).encode()
    req=urllib.request.Request('http://127.0.0.1:'+str(port)+'/api/'+endpoint,data=raw,headers={'Content-Type':'application/json'})
    with client.open(req,timeout=1200) as resp: return json.load(resp)

def test():
    start=time.perf_counter()
    while True:
        if time.perf_counter()-start>260: raise RuntimeError("模型加载超时")
        try:
            state=api('status')
            if state['ready']: break
        except OSError: pass
        time.sleep(.5)
    assert not state['enabled']
    cold=round(time.perf_counter()-start,2)
    print('就绪',state['engine'],cold,'s',flush=True)
    if not state['inWindow'] or datetime.now().hour==23:
        api('settings',dict(start='22:00',end='03:00'))
    api('settings',dict(enabled=True))
    results=[]
    for case in CASES:
        images=['data:image/png;base64,'+base64.b64encode((DEMO/n).read_bytes()).decode() for n in case['files']]
        expected=case['expected']
        item={'caseId':case['id'],'group':case['group'],'expected':expected,'count':len(images)}
        try:
            # Only pixel data, input mode and known interval go to the analyzer. No filenames or labels.
            result=api('analyze',{'images':images,'mode':'sequence' if len(images)>1 else 'single','interval':5})
            truth=[expected] if expected in ('dwell','parcel') else []
            cand=sum(f['mask'] for f in result['frames'])
            correct=truth==result['alerts'] and (expected!='mask' or cand>0)
            item.update(correct=correct,maskFrames=cand,uncertainFrames=sum(f['uncertain'] for f in result['frames']),**result)
        except Exception as ex:
            err=ex.read().decode()[:220] if isinstance(ex,urllib.error.HTTPError) else str(ex)
            item.update(correct=False,alerts=[],error=err)
        results.append(item)
        print(len(results),'/',len(CASES),case['id'],expected,item['alerts'],item.get('maskFrames'),item.get('ms'),item.get('error',''),flush=True)
    api('settings',dict(enabled=False))
    assert not api('status')['enabled']
    def tally(group):
        return dict(n=len(group),falsePositive=sum(bool(r['alerts']) for r in group),missedProcessing=sum('error' in r for r in group),falseCoverCandidates=sum(r.get('maskFrames',0)>0 for r in group))
    neg=[r for r in results if r['expected']=='none']
    single=[r['ms'] for r in results if 'ms' in r and r['count']==1]
    seq=[r['ms'] for r in results if 'ms' in r and r['count']>1]
    m=dict(total=len(results),correct=sum(x['correct'] for x in results),negative=len(neg),falsePositive=tally(neg)['falsePositive'],
        frames=sum(r['count'] for r in results),coldSec=cold,engine=state['engine'],date=datetime.now().isoformat(timespec='seconds'),
        processingErrors=sum('error' in r for r in results),uncertainCases=sum(bool(r.get('uncertainFrames',0)) for r in results),
        medianSingleMs=statistics.median(single) if single else None,medianSeqMs=statistics.median(seq) if seq else None,
        negatives={g:tally([r for r in neg if r['group']==g]) for g in sorted(set(r['group'] for r in neg))})
    for k in ['dwell','parcel','mask']:
        group=[r for r in results if r['expected']==k]
        m[k+'Total']=len(group)
        m[k+'Hit']=sum(r['correct'] if k=='mask' else k in r['alerts'] for r in group)
    m['source']=f"AI 合成静态图 {m['frames']} 张，按 {m['total']} 个案例计数；图片组每 5 秒模拟采样，停留阈值 30 秒，尺寸阈值 60%。含演示与开发用例，非独立盲测。"
    (OUT/'selftest.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),'utf-8')
    (OUT/'metrics.json').write_text(json.dumps(m,ensure_ascii=False,indent=2),'utf-8')
    print(json.dumps(m,ensure_ascii=False,indent=2))
    return m['processingErrors']

if __name__=='__main__':
    with tempfile.TemporaryDirectory(prefix='ja08-qa-') as temp:
        env=dict(os.environ,JA08_PORT=str(port),JA08_DATA=temp)
        p=subprocess.Popen([sys.executable,'-X','utf8','-s','-B','app/server.py','--no-browser'],cwd=ROOT,env=env,creationflags=subprocess.CREATE_NO_WINDOW)
        try: errors=test()
        finally:
            p.terminate()
            p.wait(12)
    sys.exit(1 if errors else 0)

