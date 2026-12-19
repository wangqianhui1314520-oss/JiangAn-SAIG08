"""JiangAn 08: offline still-image review, bound to the loopback interface only."""
import os, sys, time, webbrowser, threading, re, json, sqlite3, socket
from datetime import datetime
from pathlib import Path
from contextlib import asynccontextmanager,contextmanager
import uvicorn
from PIL import Image, ImageChops, ImageStat
import io,base64
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from engine import Worker, ROOT, HOST
from rules import DEFAULTS, window, decide
from vision import prepare, analyze_one
import grounding

PORT = int(os.environ.get("JA08_PORT","19008"))
DATA = Path(os.environ.get("JA08_DATA",str(ROOT/'.local')))
DATA.mkdir(exist_ok=True,parents=True)
DB=DATA/'review.sqlite'
worker=Worker()
lock=threading.RLock()
busy=threading.Lock()
# Reserve admission before FastAPI copies a multi-image JSON body into RAM.
admission=threading.Lock()
@contextmanager
def database():
    db=sqlite3.connect(DB)
    try:
        db.execute('PRAGMA secure_delete=ON')
        with db: yield db
    finally:
        db.close()

def read_settings():
    with database() as db:
        db.execute('CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, data TEXT NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL)')
        row=db.execute('SELECT data FROM settings WHERE id=1').fetchone()
        return json.loads(row[0]) if row else DEFAULTS.copy()

class Shift:
    def __init__(self):
        self.cfg=read_settings()
        self.until=None
        self.generation=0
    def check(self):
        now=datetime.now()
        end=window(now,self.cfg)
        if self.until and (end!=self.until or not worker.ready):
            self.until=None
            self.generation+=1
        return dict(**self.cfg,enabled=self.until is not None,inWindow=end is not None,
            ready=worker.ready,engine=worker.engine,model="Qwen3-VL-4B",message=worker.message,
            dual=grounding.loaded(),roiEnabled=True,version="2.1.0",epoch=self.generation,idle=not started,
            detector="Grounding DINO Tiny" if grounding.loaded() else "定位模型尚未装载")
    def require(self,epoch=None):
        state=self.check()
        if not state['enabled'] or epoch is not None and epoch!=self.generation:
            raise HTTPException(409,'提示未开启、设置已变更或值班时段已结束，未记录结果。')
    def configure(self,data):
        if set(data)-set(DEFAULTS)-{'enabled'} or type(data.get('enabled',False))!=bool:
            raise HTTPException(400,'开关参数错误')
        cfg={k:data.get(k,v) for k,v in self.cfg.items()}
        if not all(isinstance(cfg[k],str) and re.fullmatch(r'(?:[01][0-9]|2[0-3]):[0-5][0-9]',cfg[k]) for k in ['start','end']) or cfg['start']==cfg['end']:
            raise HTTPException(400,'请输入不同的起止时间，格式 00:00')
        if type(cfg['dwell'])!=int or not 10<=cfg['dwell']<=120 or type(cfg['ratio']) not in (int,float) or not .3<=cfg['ratio']<=1:
            raise HTTPException(400,'停留阈值为 10–120 秒，尺寸阈值为 30%–100%')
        end=window(datetime.now(),cfg)
        enable=data.get('enabled',False)
        if enable and not end: raise HTTPException(400,'不在当前值班时段')
        if enable and not worker.ready: raise HTTPException(409,'请在本地模型就绪后开启')
        if cfg!=self.cfg:
            with database() as db: db.execute('INSERT OR REPLACE INTO settings VALUES (1,?)',(json.dumps(cfg),))
            self.cfg=cfg
            enable=False
        self.until=end if enable else None
        self.generation+=1
        return self.check()

shift=Shift()
started=False
if '--no-browser' in sys.argv:
    worker.message='待加载 · 按需启用'
def boot():
    global started
    with lock:
        if started: return
        started=True
        worker.message='正在加载双模型'
    try:
        grounding.get()
        worker.start()
    except Exception:
        worker.message='模型加载失败，请核对离线包与内存后重启'


@asynccontextmanager
async def lifespan(app):
    if '--no-browser' not in sys.argv: boot()
    try: yield
    finally:
        if worker.thread.ident is not None: worker.stop()

app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None,lifespan=lifespan)
@app.exception_handler(RequestValidationError)
async def invalid_request(req,exc):
    return JSONResponse({'detail':'请求格式有误，请检查输入。'},422)

@app.middleware('http')
async def local(req:Request,call_next):
    authority=f'{HOST}:{PORT}'
    if req.headers.get('host')!=authority or req.headers.get('origin') not in (None,'http://'+authority):
        return JSONResponse({'detail':'仅接受本机工作台请求'},403)
    if req.method=='POST':
        if req.headers.get('content-type','').split(';')[0]!='application/json':
            return JSONResponse({'detail':'仅接收 JSON 请求'},415)
        size=req.headers.get('content-length','')
        limit=105000000 if req.url.path=='/api/analyze' else 8192
        if not size.isdecimal() or len(size)>10 or int(size)>limit:
            return JSONResponse({'detail':'图片组过大，请分批导入'},413)
    is_upload=req.method=='POST' and req.url.path=='/api/analyze'
    if is_upload and not admission.acquire(blocking=False):
        return JSONResponse({'detail':'本机已有检测任务，请稍后再试'},409)
    try:
        response=await call_next(req)
    finally:
        if is_upload: admission.release()
    response.headers.update({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
        'Content-Security-Policy':"default-src 'self'; connect-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors http://127.0.0.1:19000; form-action 'self'"})
    return response

@app.post('/api/load')
def load(data:dict):
    boot()
    return status()

@app.get('/api/status')
def status():
    with lock: return shift.check()

@app.post('/api/settings')
def settings(data:dict):
    with lock: return shift.configure(data)

def scene_cut(items):
    # Coarse scene change check, not a person descriptor. Only the current batch is considered.
    if len(items)<2: return False
    first=None
    prior=[]
    for x in items:
        with Image.open(io.BytesIO(base64.b64decode(x[0].split(',')[1]))) as im:
            tiny=im.resize((24,16))
            gray=im.convert('L').resize((80,80))
        if first is None: first=tiny
        elif sum(ImageStat.Stat(ImageChops.difference(first,tiny)).mean)/3>43:
            return True
        # A saved-again JPEG has a new byte hash, not new time evidence.
        # Only reject almost pixel-identical images, including non-adjacent copies.
        for previous in prior:
            hist=ImageChops.difference(gray,previous).histogram()
            if sum(hist[6:])<=2 and sum(i*n for i,n in enumerate(hist))<.9*6400:
                raise HTTPException(400,'图片组中有近乎相同的画面，可能是同图转存。请用有独立采样证据的图片或改为单图。')
        prior.append(gray)
    return False

@app.post('/api/analyze')
def analyze(data:dict):
    with lock:
        shift.require()
        epoch=shift.generation
        cfg=shift.cfg.copy()
    mode=data.get('mode','single')
    images=data.get('images')
    dt=data.get('interval') if mode=='sequence' else 0
    if not isinstance(images,list) or not (mode=='single' and len(images)==1 or mode=='sequence' and 2<=len(images)<=25 and type(dt)==int and 1<=dt<=10):
        raise HTTPException(400,'请选择一张图，或同机位等间隔的 2–25 张静态图片（每隔 1–10 秒）')
    roi=data.get('roi')
    if 'roi' in data and (mode!='single' or not isinstance(roi,list) or len(roi)!=4 or
            any(type(v) is not int or not 0<=v<=1000 for v in roi) or
            roi[2]-roi[0]<40 or roi[3]-roi[1]<40):
        raise HTTPException(400,'框选只支持单图，请在画面内选择宽、高均不小于 4% 的区域。')
    if not busy.acquire(blocking=False): raise HTTPException(409,'本机已有检测任务，请稍后再试')
    try:
        started=time.perf_counter()
        items=[prepare(i,roi=roi) if roi else prepare(i) for i in images]
        if len(set(x[-1] for x in items))!=len(items):
            raise HTTPException(400,'存在重复图片，无法据此计算停留，请换用实际连续采样的图片。')
        if any(abs((x[1]/x[2])/(items[0][1]/items[0][2])-1)>.06 for x in items):
            raise HTTPException(400,'长宽比差异过大，请使用同一机位的图片组')
        if scene_cut(items):
            raise HTTPException(400,'场景或光线变化较大，无法核对连续性，请分组或改为逐张检测。')
        frames=[]
        for item in items:
            with lock: shift.require(epoch)
            frames.append(analyze_one(item,worker.url,worker.key,cfg['ratio']))
        result=decide(frames,dt,cfg)
        if roi:
            # The image remained local. Only project evidence boxes; time and
            # subject scale are never borrowed from another image or region.
            result['roi']=roi
            left,top,right,bottom=roi
            for det in frames[0]['boxes']:
                a,b,c,d=det['box']
                det['box']=[round(left+a*(right-left)/1000),round(top+b*(bottom-top)/1000),
                            round(left+c*(right-left)/1000),round(top+d*(bottom-top)/1000)]
            frames[0]['note']='仅核验选区，未分析框外画面。'+frames[0]['note']
        result.update(epoch=epoch,ms=round((time.perf_counter()-started)*1000),time=datetime.now().strftime('%Y-%m-%d %H:%M:%S'),interval=dt,thresholds=cfg)
        with lock:
            shift.require(epoch)
            with database() as db:
                result['id']=db.execute('INSERT INTO history (data) VALUES (?)',(json.dumps(result,ensure_ascii=False),)).lastrowid
                db.execute('DELETE FROM history WHERE id <= ?',(result['id']-200,))
        return result
    except ValueError as e: raise HTTPException(400,str(e))
    except RuntimeError as e: raise HTTPException(503,str(e))
    finally: busy.release()

@app.post('/api/handoff')
def handoff(data:dict):
    with lock,database() as db:
        if type(data.get('id'))!=int or not 1<=data['id']<=2**63-1:
            raise HTTPException(400,'记录无效')
        shift.require()
        row=db.execute('SELECT data FROM history WHERE id=?',(data['id'],)).fetchone()
        item=json.loads(row[0]) if row else {}
        if not item.get('alerts') or item.get('review')!='待复核' or item.get('epoch')!=shift.generation:
            raise HTTPException(409,'本次值班没有可移交的待复核提示。')
        return {'ok':True}

@app.get('/api/history')
def history():
    with database() as db:
        return [dict(json.loads(d),id=i) for i,d in db.execute('SELECT id,data FROM history ORDER BY id DESC LIMIT 200')]

@app.post('/api/review')
def review(data:dict):
    i,decision=data.get('id'),data.get('review')
    if type(i)!=int or not 1<=i<=2**63-1 or decision not in ('已查看','误提示','漏提示','证据不足'): raise HTTPException(400,'复核选项无效')
    with lock,database() as db:
        row=db.execute('SELECT data FROM history WHERE id=?',(i,)).fetchone()
        if not row: raise HTTPException(404,'该记录已清除')
        item=json.loads(row[0])
        if not item['alerts'] and decision!='漏提示' and (item.get('review')!='漏提示' or decision=='误提示'):
            raise HTTPException(400,'无提示的记录可先标记漏提示')
        item['review']=decision
        db.execute('UPDATE history SET data=? WHERE id=?',(json.dumps(item,ensure_ascii=False),i))
        return dict(item,id=i)

@app.post('/api/clear')
def clear(data:dict):
    with lock,database() as db:
        shift.generation+=1
        db.execute('DELETE FROM history')
    return {'ok':True}

def manifest():
    file=ROOT/'samples'/'manifest.json'
    return json.loads(file.read_text('utf-8-sig')) if file.exists() else []

@app.get('/api/samples')
def samples():
    return [{k:s[k] for k in ('id','title','files')} for s in manifest() if s.get('demo')]

@app.get('/api/metrics')
def metrics():
    f=ROOT/'docs'/'metrics.json'
    summary=json.loads(f.read_text(encoding='utf-8-sig')) if f.exists() else {}
    comparison=ROOT/'docs'/'v2'/'comparison.json'
    if comparison.is_file():
        report=json.loads(comparison.read_text('utf-8-sig'))
        summary['comparison']={k:report[k] for k in ('total','date','old','new','paired')}
    return summary

@app.get('/samples/{filename:path}')
def sample(filename:str):
    if filename not in {v for s in manifest() if s.get('demo') for v in s['files']}:
        raise HTTPException(404,'未找到示例')
    file=(ROOT/'samples'/filename).resolve()
    if not file.is_relative_to(ROOT/'samples'): raise HTTPException(404)
    return FileResponse(file)

app.mount('/',StaticFiles(directory=ROOT/'web',html=True),name='studio')
if __name__=='__main__':
    url=f'http://{HOST}:{PORT}/'
    with socket.socket() as sock:
        try: sock.bind((HOST,PORT))
        except OSError:
            print('端口已被占用。请检查先前启动的工作台：'+url)
            sys.exit(2)
    print('江岸 · 视觉辅助复核系统   /   '+url+'\n请保持此窗口开启，使用结束后按 Ctrl+C 退出。\n模型首次加载及首次检测需要一些时间。',flush=True)
    if '--no-browser' not in sys.argv:
        threading.Timer(1.5,webbrowser.open,args=(url,)).start()
    uvicorn.run(app,host=HOST,port=PORT,access_log=False,log_level='warning',timeout_graceful_shutdown=3)

