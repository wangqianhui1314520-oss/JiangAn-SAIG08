"""Evidence only. No person ID, biometric feature, or appearance matching."""
import math
from datetime import datetime, timedelta

DEFAULTS = dict(start="00:00", end="23:59", dwell=30, ratio=.60)

def window(now, settings):
    sh, sm = map(int, settings['start'].split(':'))
    eh, em = map(int, settings['end'].split(':'))
    start=now.replace(hour=sh, minute=sm, second=0, microsecond=0)
    end=now.replace(hour=eh, minute=em, second=0, microsecond=0)
    if start>end:
        if now<end:
            start-=timedelta(days=1)
        else:
            end+=timedelta(days=1)
    return end if start<=now<end else None

def bbox(value):
    if not isinstance(value,list) or len(value)!=4: return None
    if any(type(v) not in (int,float) or not 0<=v<=1000 for v in value): return None
    x,y,r,b=[round(i) for i in value]
    return [x,y,r,b] if r-x>3 and b-y>3 else None

def read_frame(obj,w,h,cutoff):
    if not isinstance(obj,dict) or obj.get("cover") not in ("full","none","unclear") or obj.get("carrying") not in ("yes","no","unclear"):
        raise ValueError("结构化识别结果不完整，请换清晰图片重试")
    head=bbox(obj.get('mask'))
    person=bbox(obj.get('person'))
    parcel=bbox(obj.get('package'))
    mask=obj['cover']=='full' and head is not None
    carry=obj['carrying']=='yes' and parcel is not None
    uncertain='unclear' in (obj['cover'],obj['carrying'])
    notes=[]; boxes=[]; ratio=0
    if mask:
        boxes.append(dict(type="mask",box=head))
        notes.append('检出覆盖全脸的实体面具或头套')
    elif obj['cover']!='none':
        notes.append("全脸覆盖证据不足")
        uncertain=True
    if carry:
        boxes.append(dict(type="parcel",box=parcel))
        if person and obj.get('complete') is True and person[3]-person[1]>100:
            x,y,r,b=parcel
            if (x>person[2]+40 or r<person[0]-40 or y>person[3] or b<person[1]):
                uncertain=True
                notes.append("包裹与携带者位置不明确")
            else:
                ratio=round(max((r-x)*w/h,b-y)/(person[3]-person[1]),4)
                boxes.append(dict(type="person",box=person))
                notes.append('携带包裹长边约为身高的 {:.1f}%，{}'.format(math.floor(ratio*1000+.5)/10,'达到阈值' if ratio>=cutoff else '未达到阈值'))
        else:
            uncertain=True
            notes.append("缺少完整人体参照，尺寸待核对")
    elif obj['carrying']!='no':
        uncertain=True
        notes.append("携带关系证据不足")
    if not notes: notes.append('未发现全脸面具、头套或正在携带的封装包裹')
    return dict(mask=mask,parcel=carry,ratio=ratio,boxes=boxes,uncertain=uncertain,note='；'.join(notes)+'。')

def nearby(a,b):
    ax,ay,ar,ab=a
    bx,by,br,bb=b
    dy=(by+bb-ay-ab)/2
    dx=(bx+br-ax-ar)/2
    size=max(ar-ax,ab-ay)
    scale=max(br-bx,bb-by)/size
    return .55<=scale<=1.8 and math.hypot(dx,dy)<=max(32,min(size*.90,95))

def decide(frames,interval,settings):
    # Within this group only. Compare with the starting position as well as previous.
    anchor=previous=None
    span=best=0
    for f in frames:
        pos=next((b["box"] for b in f["boxes"] if b["type"]=="mask"), None)
        if not pos or not anchor or not nearby(anchor,pos) or not nearby(previous,pos):
            anchor=pos
            span=0
        else:
            span+=interval
            best=max(span,best)
        previous=pos
    alerts=[]
    if best>=settings['dwell']: alerts.append('dwell')
    if any(f['parcel'] and f['ratio']>=settings['ratio'] for f in frames): alerts.append('parcel')
    return dict(alerts=alerts,span=best,frames=frames,review='待复核' if alerts else '无需复核')

