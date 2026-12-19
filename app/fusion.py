"""Object-position agreement within a single still. No biometric features, no identity."""
from grounding import iou
from rules import bbox

def area(b):
    return (b[2]-b[0])*(b[3]-b[1])

def intersection(a,b):
    return max(0,min(a[2],b[2])-max(a[0],b[0]))*max(0,min(a[3],b[3])-max(a[1],b[1]))

def covers_upper_body(head,person):
    x=(head[0]+head[2])/2
    y=(head[1]+head[3])/2
    w,h=person[2]-person[0],person[3]-person[1]
    # A hand-held mask alongside a person is not on that person's head.
    return (person[0]-.05*w<=x<=person[2]+.05*w and -.08<=(y-person[1])/h<=.48
            and (head[3]-head[1])<.9*h and intersection(head,person)>=.52*area(head))

def same_object(a,b):
    return iou(a,b)>=.23 or (intersection(a,b)>.78*min(area(a),area(b)) and
                              max(area(a),area(b))<3.5*min(area(a),area(b)))

def close_to_load(box,person):
    height=person[3]-person[1]
    return (intersection(box,person)>.04*min(area(person),area(box)) and
            box[3]<person[3]-.015*height and box[1]<person[1]+.78*height
            and iou(box,person)<.72)

class Regions:
    def __init__(self,rows):
        self.people=[x['box'] for x in rows if x['label']=='person' and x['score']>=.31
                     and x['box'][3]-x['box'][1]>=105]
        self.heads=[x['box'] for x in rows if x['label']=='head' and x['score']>=.12
                    and not any(iou(x['box'],p)>.67 for p in self.people)]
        self.objects=[x for x in rows if x['label']=='load' and x['score']>=.12
                      and not any(iou(x['box'],p)>.72 for p in self.people)]
        self.matched=self.conflicts=self.extra=0
        self.direct=self.context=0

    def head_support(self,box):
        direct=any(same_object(box,h) for h in self.heads)
        linked=any(covers_upper_body(box,p) for p in self.people)
        # Allow an isolated, tightly cropped head only with direct grounding.
        if not linked and not (direct and not self.people):return False
        self.confirm(direct)
        return True

    def add_heads(self,proposed,w,h):
        # Target a separate crop if the full-image pass missed a plausible head.
        # A detector region is never a classification. Exclude tiny background
        # regions, over-wide strips and duplicate anchors from the same area.
        extras=[]
        for box in sorted(self.heads,key=area,reverse=True):
            a,b,c,d=box
            width=(c-a)*w/1000
            height=(d-b)*h/1000
            if min(width,height)<22 or not .48<=width/height<=1.65:continue
            if not any(covers_upper_body(box,p) for p in self.people):continue
            if any(same_object(box,other) for other in proposed+extras):continue
            extras.append(box)
            if len(extras)>=2:break
        return extras

    def add_loads(self,proposed,assigned):
        extras=[]
        for item in self.objects:
            box=item['box']
            if item['score']<.18 or any(same_object(box,q) for q in proposed):continue
            carriers=[p for p in self.people if close_to_load(box,p)]
            if len(carriers)!=1:continue  # never invent a wearer in a group
            p=carriers[0]
            # A supplemental whole-image proposal cannot borrow a clipped
            # height, or reuse someone carrying an already identified object.
            if p[1]<=1 or p[3]>=999:continue
            if any(iou(p,other)>.44 for other in assigned):continue
            if any(iou(p,other['person'])>.44 for other in extras):continue
            extras.append(dict(package=box,person=p,complete=True))
            if len(extras)>=2:break
        return extras

    def carrier(self,box,person,complete):
        direct=next((row['box'] for row in self.objects if same_object(box,row['box'])),None)
        # A detector cannot independently decide whether an item is held.
        # Require Qwen confirmation and an aligned person or package; if only
        # the package is aligned, do not infer a height or a large-item alert.
        if not person:
            if not direct:return None
            self.confirm(True)
            return None,False
        ref=max(self.people,key=lambda p:iou(p,person),default=None)
        if ref is None or iou(ref,person)<.35:
            if direct:
                self.confirm(True)
                return person,False
            return None
        if not intersection(box,ref) or (complete and box[3]>=ref[3]):
            return None
        # Reject a truncated person's box, or incompatible height estimates.
        height=person[3]-person[1]
        rh=ref[3]-ref[1]
        if complete and not .80<=height/rh<=1.25:return None
        # If there is no separate DINO object box (e.g. a tied roll), accept
        # only a well-aligned carrier, not a nearby bystander.
        if not direct and iou(ref,person)<.55:return None
        self.confirm(direct is not None)
        return person,complete

    def confirm(self,direct):
        self.matched+=1
        if direct:self.direct+=1
        else:self.context+=1

    def summary(self):
        return dict(mode='dual',matched=self.matched,conflicts=self.conflicts,extra=self.extra,
                    objectMatches=self.direct,personMatches=self.context)

