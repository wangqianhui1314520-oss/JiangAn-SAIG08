"""Evidence only. No person ID, biometric feature, or appearance matching."""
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

def summarize(heads, loads, w, h, cutoff, *, mask_unclear=False, parcel_unclear=False, partial=False):
    """Combine *verified* objects. Each load retains its own reference and measurement."""
    boxes=[dict(type="mask",box=box) for box in heads]
    notes=[]
    if heads:
        notes.append(f"检出 {len(heads)} 处全脸面具或头套")
    elif partial:
        notes.append("仅见局部遮挡，不满足全脸遮挡条件")
    if mask_unclear:
        notes.append("另有遮挡区域无法确认" if heads else "全脸覆盖证据不足")

    carried=False
    best=0
    for pkg,person,complete in loads:
        x,y,r,b=pkg
        if person:
            left,top,right,feet=person
            # A box resting at shoe level or separated from the carrier cannot
            # be confirmed as lifted even when the model suggested "carried".
            if x>=right or r<=left or b<=top or y>=feet or (complete and b>=feet):
                parcel_unclear=True
                notes.append("包裹与人体缺少重叠或未见离地间隙")
                continue
        carried=True
        obj=dict(type="parcel",box=pkg,large=False)
        boxes.append(obj)
        if (not person or not complete or feet-top<=100 or (top==0 and feet==1000)):
            parcel_unclear=True
            notes.append("缺少完整人体参照，尺寸待核对")
            continue
        # Use original pixels on both axes. Never round before comparison.
        ratio=max((r-x)*w,(b-y)*h)/((feet-top)*h)
        obj.update(ratio=ratio,large=ratio>=cutoff)
        best=max(best,ratio)
        boxes.append(dict(type="person",box=person))
        status="达到阈值" if obj['large'] else "未达到阈值"
        if ratio<cutoff and round(ratio*100,1)>=cutoff*100:
            notes.append(f"携带包裹长边略低于身高的 {cutoff:.1%}，未达到阈值")
        else:
            notes.append(f"携带包裹长边约为身高的 {ratio:.1%}，{status}")
    if parcel_unclear and not loads:
        notes.append("携带关系证据不足")
    if not notes:
        notes.append("未发现全脸面具、头套或正在携带的封装包裹")
    return dict(mask=bool(heads),parcel=carried,large=carried and best>=cutoff,
                ratio=best,boxes=boxes,maskUncertain=mask_unclear,parcelUncertain=parcel_unclear,
                uncertain=mask_unclear or parcel_unclear,note="；".join(notes)+"。")

def read_frame(obj,w,h,cutoff):
    """Legacy one-object adapter used by offline probes."""
    if not isinstance(obj,dict) or obj.get("cover") not in ("full","none","unclear") or obj.get("carrying") not in ("yes","no","unclear"):
        raise ValueError("结构化识别结果不完整，请换清晰图片重试")
    head=bbox(obj.get("mask"))
    parcel=bbox(obj.get("package"))
    heads=[head] if head and obj["cover"]=="full" else []
    loads=[(parcel,bbox(obj.get("person")),obj.get("complete") is True)] if parcel and obj["carrying"]=="yes" else []
    return summarize(heads,loads,w,h,cutoff,mask_unclear=not heads and obj["cover"]!="none",
                     parcel_unclear=not loads and obj["carrying"]!="no")

def nearby(a,b):
    """A stationary area must overlap in BOTH axes, including for small objects."""
    for axis in (0,1):
        size=a[axis+2]-a[axis]
        size_b=b[axis+2]-b[axis]
        dx=abs(b[axis]+b[axis+2]-a[axis]-a[axis+2])/2
        if max(size,size_b)>1.85*min(size,size_b) or dx>min(95,.43*(size+size_b)):
            return False
    return True

def longest_run(frames):
    # Keep every viable starting area, not just the first mask or the first
    # frame after a reset. Each step must overlap both its anchor and predecessor.
    # Positions are local to this call; no identity, appearance or cross-batch data.
    active=[]
    longest=[]
    for i,f in enumerate(frames):
        here=[(j,b["box"]) for j,b in enumerate(f["boxes"]) if b["type"]=="mask"] if f["mask"] else []
        following=[]
        for anchor,paths in active:
            continuations=[]
            for j,pos in here:
                if not nearby(anchor,pos): continue
                prev=next((p for last,p in paths if nearby(last,pos)),None)
                if prev is not None:
                    path=prev+[(i,j)]
                    continuations.append((pos,path))
                    if len(path)>len(longest): longest=path
            if continuations: following.append((anchor,continuations))
        active=following+[(pos,[(pos,[(i,j)])]) for j,pos in here]
    return longest

def decide(frames,interval,settings):
    path=longest_run(frames)
    best=max(0,len(path)-1)*interval
    alerts=[]
    if best>=settings['dwell']:
        alerts.append('dwell')
        # Do not mutate caller-owned frames or cached fixtures.
        frames=list(frames)
        for i,j in path:
            marked=list(frames[i]["boxes"])
            marked[j]=dict(marked[j],dwell=True)
            frames[i]=dict(frames[i],boxes=marked)
    if any(f['parcel'] and f['ratio']>=settings['ratio'] for f in frames):
        alerts.append('parcel')
    return dict(alerts=alerts,span=best,frames=frames,dwellStart=path[0][0] if path else None,
                dwellEnd=path[-1][0] if path else None,review='待复核' if alerts else '无需复核')
