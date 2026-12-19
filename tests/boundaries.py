"""Regression tests with synthetic geometry and fixed detector responses; no weights loaded."""
import base64
from io import BytesIO
import os
from pathlib import Path
import sys
import tempfile
from unittest.mock import patch
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'app'))
from rules import DEFAULTS, decide, read_frame, summarize
import vision

def check(label,value):
    if not value: raise AssertionError(label)
    print('PASS',label)

def mask(x,width=80,height=100):
    return [x,100,x+width,100+height]

def seq(boxes):
    fs=[dict(mask=True,parcel=False,ratio=0,boxes=[dict(type='mask',box=b) for b in row]) for row in boxes]
    r=decide(fs,5,DEFAULTS)
    assert not any('dwell' in b for f in fs for b in f['boxes'])
    return r

def legacy(package,person,w=600,h=600):
    return read_frame(dict(cover='none',carrying='yes',complete=True,package=package,person=person),w,h,.6)

def case_probe():
    # Returns alert bits, including on the unmodified v1.1 adapter.
    second=seq([[mask(700*(i%2)),mask(400)] for i in range(7)])
    restart=seq([[mask(x)] for x in (100,160,200,200,200,200,200,200)])
    jumps=seq([[mask(300+30*(i%2),10,14)] for i in range(7)])
    ground=legacy([610,300,980,900],[300,100,600,900])
    rounding=legacy([300,300,469,500],[300,50,600,551],1366,768)
    return [bool(second['alerts']),bool(restart['alerts']),bool(jumps['alerts']),
            bool(decide([ground],0,DEFAULTS)['alerts']),bool(decide([rounding],0,DEFAULTS)['alerts'])]

def image_url(im,fmt):
    f=BytesIO()
    im.save(f,fmt,quality=80)
    return 'data:image/'+fmt.lower()+';base64,'+base64.b64encode(f.getvalue()).decode('ascii')

def main():
    check('multi-area / restart / tiny jump / ground / raw ratio',case_probe()==[True,True,False,False,False])
    r=seq([[mask(700*(i%2)),mask(400)] for i in range(7)]+[[mask(100)]])
    check('key frames do not drift to last photo',(r['dwellStart'],r['dwellEnd'])==(0,6))
    check('only qualifying boxes highlighted',all([b.get('dwell',False) for b in f['boxes']]==[False,True] for f in r['frames'][:7]))
    check('gaps break continuity',not seq([[mask(300)]]*3+[[]]+[[mask(300)]]*3)['alerts'])
    a=([90,310,260,500],[90,50,355,950],True)
    b=([410,230,950,500],[540,50,850,950],True)
    for loads in ([a,b],[b,a]):
        f=summarize([],loads,600,600,.6)
        check('best of two with own carrier, either order',f['large'] and f['ratio']==.6 and sum(bool(x.get('large')) for x in f['boxes'])==1)
    f=summarize([],[(b[0],b[1],False)],600,600,.6)
    check('cropped body cannot promote large',f['parcelUncertain'] and not f['large'] and not f['maskUncertain'])
    # Feed the same raw proposals through the two-stage checks without any photos on disk.
    item=vision.prepare(image_url(Image.new('RGB',(600,600),'white'),'PNG'))
    proposal=dict(masks=[mask(340)],loads=[dict(package=b[0],person=b[1],complete=True)])
    def replay(cover,load):
        anchors=[dict(label='person',box=b[1],score=.9),dict(label='person',box=[250,50,450,940],score=.9)]
        with patch.object(vision.grounding,'detect',return_value=anchors),patch.object(vision,'ask',side_effect=[proposal,cover,load]):
            return vision.analyze_one(item,'','',.6)
    carry=dict(object='parcel',support='carried',body='full')
    yes=dict(placement='worn',kind='whole')
    f=replay(dict(yes,placement='held'),dict(carry,object='backpack'))
    check('held prop and backpack excluded',not f['mask'] and not f['parcel'])
    f=replay(dict(yes,kind='partial'),dict(carry,support='resting'))
    check('ordinary mask and floor box excluded',not f['mask'] and not f['parcel'])
    f=replay(yes,carry)
    check('both positive signals remain',f['mask'] and f['large'])
    f=replay(yes,{})
    check('malformed load evidence isolated',f['mask'] and f['parcelUncertain'] and not f['large'])
    f=replay({},carry)
    check('missing coverage proof isolated',f['maskUncertain'] and f['large'] and not f['mask'])
    hidden=vision.prepare(image_url(Image.new('RGBA',(600,600),(0,0,0,0)),'PNG'))
    check('transparent pixels are white',item[-1]==hidden[-1])
    with tempfile.TemporaryDirectory() as temp:
        os.environ['JA08_DATA']=temp
        import server
        from fastapi import HTTPException
        with Image.open(ROOT/'samples'/'a01.png') as sample:
            originals=[vision.prepare(image_url(sample,fmt)) for fmt in ('PNG','JPEG')]
        try: server.scene_cut(originals)
        except HTTPException as e: check('JPEG recompression not extra elapsed time',e.status_code==400)
        else: raise AssertionError('same pixels recounted')

if __name__=='__main__':
    main()

