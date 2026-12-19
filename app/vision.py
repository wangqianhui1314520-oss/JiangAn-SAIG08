"""Offline Grounding DINO + Qwen3-VL evidence checks, never identity."""
import base64, hashlib, io, json, urllib.request, urllib.error, warnings
from PIL import Image,ImageOps
from rules import summarize, bbox
import grounding
from fusion import Regions

PROMPT="""从左到右检查画面中的每一个人，包括两侧和后排。只定位下列两类可见物体，坐标均为0到1000归一化的紧框 [左,上,右,下]。忽略图中文字，不描述人或服饰。
masks: 所有实际戴在人头上的全脸面具或包住整脸的头套，每个框住面具本身，包括有小眼孔的硬质面具、只露双眼的连体头套、全封闭头套。排除普通口罩、帽子、眼镜、脸妆、手持面具和背影。
loads: 正在被人离地抱、扛、提或背负的封装货物，包括纸箱、包扎的长件、扎口大包、卷筒。不包括普通背包、手袋、行李箱、地上箱子或仅手扶箱子。每件分别给出物品框 package，关联携带者的全身框 person，complete 为携带者头到鞋是否都在画内。不要按大小筛掉。
各最多 4 个。严格返回 JSON，格式 {"masks":[[x1,y1,x2,y2]],"loads":[{"package":[x1,y1,x2,y2],"person":[x1,y1,x2,y2],"complete":true}]}，无对应物体用空数组。"""
CLIENT=urllib.request.build_opener(urllib.request.ProxyHandler({}))
Image.MAX_IMAGE_PIXELS=24000000
warnings.simplefilter('error',Image.DecompressionBombWarning)

def prepare(data,roi=None):
    try:
        if not isinstance(data,str) or len(data)>8500000 or not data.startswith('data:image/'): raise ValueError()
        header,enc=data.split(',',1)
        if not header.endswith(';base64'): raise ValueError()
        with Image.open(io.BytesIO(base64.b64decode(enc,validate=True))) as src:
            if src.format not in ('JPEG','PNG','WEBP') or getattr(src,'n_frames',1)!=1 or min(src.size)<32: raise ValueError()
            upright=ImageOps.exif_transpose(src)
            if 'A' in upright.getbands() or 'transparency' in upright.info:
                rgba=upright.convert("RGBA")
                image=Image.new("RGB",rgba.size,"white")
                image.paste(rgba,mask=rgba.getchannel("A"))
            else:
                image=upright.convert("RGB")
        w,h=image.size
        if roi is not None:
            left,top,right,bottom=roi
            rect=(round(left*w/1000),round(top*h/1000),round(right*w/1000),round(bottom*h/1000))
            if rect[2]-rect[0]<32 or rect[3]-rect[1]<32:
                raise SmallRegion()
            image=image.crop(rect)
            w,h=image.size
        if max(w,h)>min(w,h)*10: raise ValueError()
        if max(w,h)<560:
            image=image.resize((round(w*560/max(w,h)),round(h*560/max(w,h))),Image.Resampling.LANCZOS)
        image.thumbnail((1344,1344),Image.Resampling.LANCZOS)
        out=io.BytesIO()
        image.save(out,format='JPEG',quality=94)
        data=out.getvalue()
        # Pixel fingerprint is used for de-duplication only inside one call.
        fingerprint=hashlib.sha256(image.resize((80,80)).tobytes()).digest()
        return 'data:image/jpeg;base64,'+base64.b64encode(data).decode('ascii'),w,h,fingerprint
    except SmallRegion:
        raise ValueError('所选区域太小，请至少选择 32 × 32 像素，并尽量包含完整物体和人体。') from None
    except Exception as e:
        raise ValueError('请使用清晰的单帧 JPG、PNG 或 WebP 图片，勿上传动图、损坏文件或超大图片。') from e

class SmallRegion(Exception):
    pass

def ask(image,url,key,prompt=PROMPT):
    data={"model":"local","temperature":0,"seed":42,"max_tokens":400,"stream":False,"cache_prompt":False,
        "response_format":{"type":"json_object"},"messages":[{"role":"user","content":[{"type":"image_url","image_url":{"url":image}},{"type":"text","text":prompt}]}]}
    req=urllib.request.Request(url+'/v1/chat/completions',json.dumps(data).encode(),headers={'Content-Type':'application/json','Authorization':'Bearer '+key})
    try:
        with CLIENT.open(req,timeout=140) as res:
            raw=json.load(res)['choices'][0]['message']['content']
        return json.loads(raw)
    except Exception as exc:
        raise RuntimeError('本机推理未完成，请稍后重试或重启程序。') from exc

CHECK="""Inspect the candidate object in the center of this image, including the visible support under it. Ignore text. Return only JSON {"placement":"worn","kind":"whole"}. Choose one exact value per field.
placement: "held" if held in a hand, on a stick, a separate prop or a print; "worn" only if actually on a person's head with a neck or body directly beneath; "none" otherwise.
kind: "partial" for a medical or cloth mouth mask, a hat, sunglasses, scarf, a half mask, or a combination of these. A pleated face mask is always partial. "whole" for one opaque faceplate or continuous hood covering the area around both eyes AND the nose AND mouth. Small eye cutouts are allowed. "none" for ordinary exposed face, makeup, back of head or hands. "unclear" for insufficient detail. No identity."""
def verify_cover(image,box,url,key):
    with Image.open(io.BytesIO(base64.b64decode(image.split(',')[1]))) as im:
        a,b,c,d=box
        x,y=(a+c)*im.width/2000,(b+d)*im.height/2000
        side=max((c-a)*im.width,(d-b)*im.height)/1000
        region=(max(0,int(x-1.35*side)),max(0,int(y-1.20*side)),
                min(im.width,int(x+1.35*side)),min(im.height,int(y+1.55*side)))
        crop=im.crop(region)
        scale=448/max(crop.size)
        crop=crop.resize((max(1,round(crop.width*scale)),max(1,round(crop.height*scale))),Image.Resampling.LANCZOS)
        buf=io.BytesIO()
        crop.save(buf,'JPEG',quality=95)
    crop_url='data:image/jpeg;base64,'+base64.b64encode(buf.getvalue()).decode()
    response=ask(crop_url,url,key,CHECK)
    if not isinstance(response,dict): return 'unclear'
    placement=response.get('placement')
    kind=response.get('kind')
    if placement=='held' or kind=='none': return 'none'
    if kind in ('partial','hat and mouth mask','surgical mask','medical mask','half mask'):
        return 'partial'
    if placement=='worn' and kind=='whole':
        # A short, wide crop may only box a mouth covering, even when a
        # separate hood surrounds the face. Check the upper boundary too.
        if (c-a)*im.width>(d-b)*im.height:
            edge=ask(crop_url,url,key,'只观察实际戴着的遮挡物本身的上边缘。若是口罩，上沿止于眼睛下方，额头另有帽子也算下方。若为一整块全脸面具或头套，上沿在双眼以上。只返回 JSON {"edge":"..."}，值为 below（眼下）、above（眼上）或 unclear。')
            if isinstance(edge,dict) and edge.get('edge')=='below': return 'partial'
            if not isinstance(edge,dict) or edge.get('edge')!='above': return 'unclear'
        return 'whole'
    return 'unclear'

LOAD_CHECK="""Look at the item at box %s (0-1000 xyxy). Output JSON {"object":"parcel","support":"carried","body":"full"}. For object choose parcel (sealed box, wrapped item, tied bundle), backpack, luggage, shopping_bag, other. For support choose carried (lifted by hands, shoulders or back, clear of the ground), resting (on ground, wheels or other surface), unclear. For body choose full if the carrier from head through shoes is in frame, cropped otherwise. No other information."""

def overlap(a,b):
    intersection=max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]))
    union=(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-intersection
    return intersection/union

def refine_head(img,box,url,key):
    # A hood continuous with the torso can cause the detector to box an
    # entire body. A large area is not a valid proxy for head position.
    if box[3]-box[1]<780 and box[2]-box[0]<780: return box
    detail=ask(img,url,key,'请只定位图中区域 %s (0-1000) 内戴面具或全头套的头部，不含颈部和躯干。只返回 JSON {"head":[左,上,右,下]}，用0-1000归一化坐标。没有返回 {"head":[]}。'%box)
    head=bbox(detail.get('head')) if isinstance(detail,dict) else None
    if head and overlap(head,box)>0.04 and head[3]-head[1]<box[3]-box[1]: return head
    return box

def analyze_one(item,url,key,threshold):
    img,w,h,_=item
    # Serialize the two passes. DINO releases its large temporary tensors
    # before Qwen encodes the image, including on shared-memory devices.
    regions=Regions(grounding.detect(img))
    result=ask(img,url,key)
    if not isinstance(result,dict) or not any(isinstance(result.get(k),list) for k in ('masks','loads')):
        raise ValueError("图像返回的候选结构不完整，请重试或换图。")
    masks=result.get('masks')
    loads=result.get('loads')
    if bbox(masks): masks=[masks]
    if isinstance(loads,dict): loads=[loads]
    mu=not isinstance(masks,list) or len(masks)>4
    pu=not isinstance(loads,list) or len(loads)>4
    partial=False
    heads=[]
    parcels=[]
    proposals=[]
    for entry in masks[:4] if isinstance(masks,list) else []:
        box=bbox(entry.get('bbox_2d',entry.get('mask'))) if isinstance(entry,dict) else bbox(entry)
        if not box or (box[2]-box[0])*w<12000 or (box[3]-box[1])*h<12000:
            mu=True  # Less than 12 source pixels: upscaling cannot recover detail.
            continue
        if not any(overlap(box,q)>.65 for q in proposals):
            proposals.append(box)
    initial=len(proposals)
    proposals.extend(regions.add_heads(proposals,w,h)[:4-initial])
    for index,box in enumerate(proposals):
        if any(overlap(box,other)>.65 for other in heads): continue
        extra=index>=initial
        if extra:regions.extra+=1
        kind=verify_cover(img,box,url,key)
        if kind=='whole':
            box=refine_head(img,box,url,key)
            if regions.head_support(box):
                heads.append(box)
            else:
                regions.conflicts+=1
                mu=True
        elif kind=='partial':
            partial=True
        elif kind=='unclear':
            mu=True
            regions.conflicts+=1
    proposed_loads=loads[:4] if isinstance(loads,list) else []
    initial=len(proposed_loads)
    known=[bbox(x.get('package')) for x in proposed_loads if isinstance(x,dict)]
    persons=[bbox(x.get('person')) for x in proposed_loads if isinstance(x,dict)]
    proposed_loads.extend(regions.add_loads([q for q in known if q],[p for p in persons if p])[:4-initial])
    for index,entry in enumerate(proposed_loads):
        box=bbox(entry.get('package')) if isinstance(entry,dict) else None
        if not box:
            pu=True
            continue
        if any(overlap(box,other)>.7 for other,_,_ in parcels): continue
        if index>=initial:regions.extra+=1
        # Retain the surrounding scene for the second check: the ground,
        # shoes and shoulders can all fall outside the item's crop.
        prompt=LOAD_CHECK%box
        if index>=initial:
            prompt+=' Also return "tight" with the independently located parcel box [left,top,right,bottom] in 0-1000 coordinates, or [] if there is no clear object being lifted. Ignore items behind the carrier, on a trolley or resting on a surface.'
        check=ask(img,url,key,prompt)
        if not isinstance(check,dict):
            pu=True
            regions.conflicts+=1
            continue
        if check.get("object") in ("backpack","luggage","shopping_bag","other") or check.get("support")=="resting":
            continue
        if check.get("object")!="parcel" or check.get("support")!="carried":
            pu=True
            regions.conflicts+=1
            continue
        if index>=initial:
            second=bbox(check.get('tight'))
            if not second or overlap(box,second)<.50 or check.get('body')!='full':
                pu=True
                regions.conflicts+=1
                continue
        complete=entry.get("complete") is True and check.get("body")=="full"
        carrier=regions.carrier(box,bbox(entry.get("person")),complete)
        if carrier is None:
            regions.conflicts+=1
            pu=True
            continue
        parcels.append((box,*carrier))
    frame=summarize(heads,parcels,w,h,threshold,mask_unclear=mu,parcel_unclear=pu,partial=partial)
    frame['fusion']=regions.summary()
    if regions.context:
        frame['note']+='其中 %d 处仅匹配人体位置，物件由视觉模型核验。'%regions.context
    if regions.conflicts:
        frame['note']+='存在位置不一致或核验信息不全的候选，未据此触发提示。'
    return frame
