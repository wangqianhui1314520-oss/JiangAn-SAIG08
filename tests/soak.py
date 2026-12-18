"""Run three passes of the supplied image set on a private, temporary local server.
No mocks: sends only image bytes, input mode and known sample interval.
Run from project root: runtime/python.exe -X utf8 -s -B tests/soak.py
"""
import os, sys, json, time, tempfile, base64, statistics, random, math
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError
from datetime import datetime
import subprocess
from evaluate import ROOT, OUT, CASES, DEMO, api, port

def payload(case):
    images=['data:image/png;base64,'+base64.b64encode((DEMO/n).read_bytes()).decode() for n in case['files']]
    return {'images':images, 'mode':'sequence' if len(images)>1 else 'single','interval':5}

def run():
    start=time.monotonic()
    while time.monotonic()-start<240:
        try:
            state=api('status')
            if state['ready']:break
        except OSError:pass
        time.sleep(.4)
    else: raise RuntimeError('Startup timeout')
    assert not state['enabled']
    print('Ready:',state['engine'],flush=True)
    if not state['inWindow'] or datetime.now().hour==23:
        api('settings',dict(start='22:00',end='03:00'))
    api('settings',dict(enabled=True))
    # Actual in-flight request: cancel through the same manual control as the UI.
    sample=payload(next(c for c in CASES if c['expected']=='dwell'))
    with ThreadPoolExecutor(2) as pool:
        running=pool.submit(api,'analyze',sample)
        time.sleep(.95)
        api('settings',dict(enabled=False))
        try: running.result()
        except HTTPError as e: assert e.code==409
        else: raise AssertionError('Late result unexpectedly accepted')
    assert api('history')==[]
    api('settings',dict(enabled=True))
    rows=[]
    for cycle in range(3):
        cases=CASES.copy()
        random.Random(18+cycle).shuffle(cases)
        for c in cases:
            request=payload(c)
            target=c['expected']
            try:
                raw=api('analyze',request)
                expected=[target] if target in ('dwell','parcel') else []
                ok=raw['alerts']==expected
                if target=='mask':ok=ok and raw['frames'][0]['mask']
                if target=='none':ok=ok and not any(f['mask'] for f in raw['frames'])
                rows.append(dict(caseId=c['id'],cycle=cycle+1,count=len(c['files']),correct=ok,
                            target=target,ms=raw['ms'],alerts=raw['alerts']))
            except (OSError,ValueError) as e:
                rows.append(dict(caseId=c['id'],cycle=cycle+1,count=len(c['files']),correct=False,
                            target=target,error=type(e).__name__,alerts=[]))
            if len(rows)%6==0: print(len(rows),'/',len(CASES)*3,'correct:',sum(r['correct'] for r in rows),flush=True)
    hist=api('history')
    api('settings',dict(enabled=False))
    assert len(hist)==len([r for r in rows if 'error' not in r])
    def latencies(multi):
        samples=sorted(r['ms'] for r in rows if (r['count']>1)==multi and 'ms' in r)
        if not samples:return None
        return dict(n=len(samples),medianMs=statistics.median(samples),p95Ms=samples[math.ceil(.95*len(samples))-1],maxMs=max(samples))
    report=dict(engine=state['engine'],runs=3,uniqueCases=len(CASES),total=len(rows),
                totalImages=sum(r['count'] for r in rows),correct=sum(r['correct'] for r in rows),
                errors=sum('error' in r for r in rows),negative=sum(r['target']=='none' for r in rows),
                falsePositive=sum(r['target']=='none' and bool(r['alerts']) for r in rows),inFlightCancel='409; no record',
                single=latencies(False),sequence=latencies(True))
    print(json.dumps(report,ensure_ascii=False,indent=2),flush=True)
    OUT.mkdir(exist_ok=True,parents=True)
    (OUT/'soak.json').write_text(json.dumps(dict(**report,details=rows),ensure_ascii=False,indent=2),'utf-8')
    return 0 if report['correct']==len(rows) else 1

if __name__=='__main__':
    with tempfile.TemporaryDirectory(prefix='ja08-soak-') as temp:
        p=subprocess.Popen([sys.executable,'-X','utf8','-s','-B','app/server.py','--no-browser'],cwd=ROOT,
            env=dict(os.environ,JA08_PORT=str(port),JA08_DATA=temp),creationflags=subprocess.CREATE_NO_WINDOW)
        try: code=run()
        finally:
            p.terminate()
            p.wait(10)
    sys.exit(code)

