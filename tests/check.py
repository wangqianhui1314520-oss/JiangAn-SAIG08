"""Offline rule and control checks, no user history touched. No model scores here."""
from datetime import datetime,timedelta
import os, tempfile, base64
from pathlib import Path
from rules import DEFAULTS,window,decide,read_frame
temp=tempfile.TemporaryDirectory()
os.environ['JA08_DATA']=temp.name
import server
from fastapi import HTTPException
root=Path(__file__).resolve().parents[1]
def read(name):
    return 'data:image/png;base64,'+base64.b64encode((root/'samples'/name).read_bytes()).decode()
def expect(label,value):
    if not value: raise AssertionError(label)
    print('PASS',label)
def rejected(label,fn,code):
    try: fn()
    except HTTPException as e:
        expect(label,e.status_code==code)
        return
    raise AssertionError(label)
date=datetime(2026,12,18)
for when,s,e,answer in [(8,8,12,True),(12,8,12,False),(20,22,2,False),(0,22,2,True),(22,22,2,True),(2,22,2,False)]:
    expect(f'{s}:00..{e}:00 at {when}:00',bool(window(date.replace(hour=when),{'start':f'{s:02}:00','end':f'{e:02}:00'}))==answer)
def frame(cover='full',x=450,carry='no',complete=True):
    return read_frame(dict(cover=cover,mask=[x,100,x+80,200],carrying=carry,package=[230,200,770,510],person=[400,30,600,930],complete=complete),600,600,.60)
def alerts(seq): return decide(seq,5,DEFAULTS)['alerts']
f=frame()
expect('single cover is not dwell',not alerts([f]))
expect('25 s below threshold',not alerts([f]*6))
expect('30 s threshold included',alerts([f]*7)==['dwell'])
expect('lost cover resets timer',not alerts([f]*3+[frame('none')]+[f]*3))
expect('movement breaks continuity',not alerts([frame(x=40*i+200) for i in range(7)]))
expect('no carrying',not alerts([frame('none')]))
expect('60 percent boundary',alerts([frame('none',carry='yes')])==['parcel'])
expect('cropped body uncertain',not alerts([frame('none',carry='yes',complete=False)]))
class Clock:
    value=date.replace(hour=21)
    @classmethod
    def now(cls):return cls.value
server.datetime=Clock
server.worker.ready=True
expect('off on launch',not server.status()['enabled'])
server.settings(dict(start='22:00',end='02:00'))
rejected('outside shift',lambda:server.settings(dict(enabled=True)),400)
rejected('no inference while disabled',lambda:server.analyze({}),409)
Clock.value=date.replace(hour=22)
server.settings(dict(enabled=True))
expect('manual only',server.status()['enabled'] and not server.Shift().check()['enabled'])
Clock.value=date+timedelta(days=1,hours=1)
expect('midnight stays enabled',server.status()['enabled'])
Clock.value+=timedelta(hours=1)
expect('expires at shift end',not server.status()['enabled'])
Clock.value+=timedelta(hours=21)
expect('next shift not automatic',not server.status()['enabled'])
server.settings(dict(enabled=True))
raw=read('a01.png')
rejected('duplicate stopped',lambda:server.analyze(dict(images=[raw,raw],mode='sequence',interval=5)),400)
rejected('scene cut stopped',lambda:server.analyze(dict(images=[raw,read('a15.png')],mode='sequence',interval=5)),400)
rejected('invalid image',lambda:server.analyze(dict(images=['x'])),400)
rejected('invalid time interval',lambda:server.analyze(dict(images=[raw,raw],mode='sequence',interval=90)),400)
rejected('invalid settings',lambda:server.settings(dict(start='01:00',end='01:00')),400)
def late(*args):
    server.settings(dict(enabled=False))
    return frame(carry='yes')
server.analyze_one=late
rejected('late result discarded',lambda:server.analyze(dict(images=[raw])),409)
expect('no side effects after disable',server.history()==[])
temp.cleanup()

