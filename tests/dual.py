"""Focused tests of dual evidence, ROI projection and review controls, model-free."""
from pathlib import Path
from unittest.mock import patch
import base64,io,os,sys,tempfile
from datetime import datetime
from PIL import Image
from fastapi import HTTPException
import grounding,vision
from fusion import Regions
from rules import decide,DEFAULTS

ROOT=Path(__file__).resolve().parents[1]
checks=0
def ok(label,test):
    global checks
    if not test:raise AssertionError(label)
    checks+=1
    print('PASS',label)

def raised400(name,fn):
    try:fn()
    except HTTPException as exc:ok(name,exc.status_code==400)
    else:raise AssertionError(name)

def img():
    buffer=io.BytesIO()
    Image.new('RGB',(800,500),'white').save(buffer,'PNG')
    return 'data:image/png;base64,'+base64.b64encode(buffer.getvalue()).decode()

person=[350,50,620,950]
head=[440,60,520,199]
package=[150,220,850,540]
def region(label,box):return dict(label=label,box=box,score=.82)
anchors=[region('person',person),region('head',head),region('load',package)]
candidate=dict(masks=[head],loads=[dict(package=package,person=person,complete=True)])
wear=dict(kind='whole',placement='worn')
carry=dict(object='parcel',support='carried',body='full')
blank=dict(masks=[],loads=[])

def infer(regions,answers):
    with patch.object(grounding,'detect',return_value=regions),patch.object(vision,'ask',side_effect=answers):
        return vision.analyze_one(vision.prepare(img()),'','',.60)

def evidence():
    r=infer(anchors,[candidate,wear,carry])
    ok('two independent aligned boxes',r['mask'] and r['large'] and r['fusion']['matched']==2)
    ok('single frame not dwell',decide([r],0,DEFAULTS)['alerts']==['parcel'])
    r=infer([region('person',[5,100,111,870])],[candidate,wear,carry])
    ok('different location does not borrow a person',not r['mask'] and not r['parcel'] and r['fusion']['conflicts']==2)
    r=infer(anchors,[blank,wear,dict(carry,tight=package)])
    ok('supplemental hypotheses require second pass',r['fusion']['extra']==2 and r['mask'] and r['large'])
    r=infer(anchors,[blank,dict(wear,kind='partial'),dict(carry,tight=[1,3,10,42])])
    ok('partial mask + unrelated object',not r['mask'] and not r['large'] and r['parcelUncertain'])
    r=infer(anchors,[candidate,dict(wear,placement='held'),dict(carry,support='resting')])
    ok('held mask and resting box excluded',not r['parcel'] and not r['mask'])
    r=infer(anchors,[candidate,wear,dict(carry,body='cropped')])
    ok('full body reference required',r['mask'] and r['parcelUncertain'] and not r['large'])
    ok('cropped scene: do not infer load from background',not Regions([region('person',[0,0,990,1000]),anchors[2]]).add_loads([],[]))
    ok('single carrier does not gain phantom second parcel',not Regions(anchors).add_loads([],[person]))
    ok('head does not count as a mask',not infer(anchors[:2],[blank,dict(placement='none',kind='none')])['mask'])
    ok('skip invalid coordinates',grounding.xyxy([.5,.5,float('nan'),.2]) is None)
    ok('normalize clipped boxes',grounding.xyxy([.05,.5,.2,.2])==[0,400,150,600])
    ids,columns=grounding.prompt_tokens({'[CLS]':101,'[SEP]':102,'.':7,'box':10,'bag':11},[('cargo','box'),('cargo','bag')])
    ok('wordpiece excludes delimiters',ids==[101,10,7,11,7,102] and columns=={'cargo':[1,3]})
    try:
        with patch.object(grounding,'get',side_effect=OSError('missing')):
            grounding.detect('')
    except RuntimeError:ok('no implicit fallback',True)
    else:raise AssertionError('unexpected fallback')

def server_checks():
    with tempfile.TemporaryDirectory(prefix="ja08-dual-") as temp:
        os.environ['JA08_DATA']=temp
        import server
        class Clock:
            @classmethod
            def now(cls):return datetime(2026,12,18,12)
        server.datetime=Clock
        server.worker.ready=True
        server.settings(dict(enabled=True))
        for i,roi in enumerate([None,True,[],[1,2,3],[-1,0,300,500],[0,100,800,1001],[0,1,39,400],
                               [300,50,100,600],[0,0,True,100],[0,0,500,600.0],[0,0,50,45]]):
            raised400('bad area %s'%i,lambda:server.analyze(dict(images=[img()],roi=roi)))
        raised400('no sequence crop',lambda:server.analyze(dict(images=[img(),img()],mode='sequence',interval=5,roi=[0,0,500,500])))
        def preview(item,*_):
            ok('native crop geometry',item[1:3]==(400,300))
            return dict(mask=True,parcel=False,large=False,ratio=0,boxes=[dict(type='mask',box=[100,0,500,600])],
                        note='test',uncertain=False)
        with patch.object(server,'analyze_one',side_effect=preview):
            row=server.analyze(dict(images=[img()],roi=[250,200,750,800]))
        ok('project back to original',row['frames'][0]['boxes'][0]['box']==[300,200,500,560])
        ok('scope retained, media absent',server.history()[0]['roi']==row['roi'] and 'data:image' not in str(server.history()))
        i=row['id']
        ok('false negative response',server.review(dict(id=i,review='漏提示'))['review']=='漏提示')
        raised400('do not turn a miss into false alarm',lambda:server.review(dict(id=i,review='误提示')))
        ok('review can be corrected',server.review(dict(id=i,review='已查看'))['review']=='已查看')
        ok('review does not change alerts',server.history()[0]['alerts']==[])
        server.settings(dict(enabled=False))

if __name__=='__main__':
    evidence()
    server_checks()
    print('PASS',checks,'checks')

