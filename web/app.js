'use strict';
// Offline UI. Dynamic text is escaped before rendering; selected files stay in memory.
const $ = x => document.querySelector(x), all = x => [...document.querySelectorAll(x)];
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths = {
  crop:'M4 7h9m4 0v13M7 4v13h13M4 3h3m10 18h3M14 4h6v6',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  chart:'M3 3v18h18M8 16v-4m5 4V6m5 10V9',
  review:'M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 14l3 3 5-6',
  shield:'M12 2q4 3 9 4v5q0 7-9 11-9-4-9-11V6q5-1 9-4ZM8.5 12l2.5 2.5 4.5-5',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.3q-2 1.2-2 2.7M12 17v.2',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  settings:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  upload:'M12 16V3m-5 5 5-5 5 5M4 14v4q0 3 3 3h10q3 0 3-3v-4',
  download:'M12 3v13m-5-5 5 5 5-5M4 15v3q0 3 3 3h10q3 0 3-3v-3',
  spark:'M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6',
  focus:'M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4M8 8h8v8H8z',
  scan:'M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4m-1-4h20',
  expand:'M9 4H4v5m0 6v5h5m6 0h5v-5m0-6V4h-5M4 4l5 5m6 6 5 5M9 15l-5 5M15 9l5-5',
  collapse:'M4 9h5V4m0 16v-5H4m11 5v-5h5m0-6h-5V4M4 4l5 5m6 6 5 5M9 15l-5 5M15 9l5-5',
  image:'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM3 18l5-6 4 4 5-7 4 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  bin:'M3 6h18M5 6l1 15h12l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  refresh:'M20 4v6h-6M4 20v-6h6M20 10a8 8 0 0 0-16-1m0 5a8 8 0 0 0 16 1',
  lock:'M5 10h14q1 0 1 1v9q0 1-1 1H5q-1 0-1-1v-9q0-1 1-1ZM7 10V7a5 5 0 0 1 10 0v3m-5 4v3',
  x:'M6 6l12 12M18 6 6 18',right:'M9 6l6 6-6 6',left:'M15 6l-6 6 6 6',
  pause:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9.8 8v8m4.4-8v8',
  mask:'M3 5q9-4 18 0v5q0 8-9 12-9-4-9-12ZM7 10l2 1m8-1-2 1m-5 5h4',
  parcel:'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5v4',
  check:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8 12l3 3 5-6',
  alert:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 7v6m0 4v.1',
  loader:'M22 12a10 10 0 1 1-10-10',
  layers:'M2 8l10-5 10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 16v-5m0-4v-.1'
};
const icon = k => '<svg viewBox="0 0 24 24" aria-hidden="true" class="'+(k==='loader'?'spin':'')+'"><path d="'+paths[k]+'"/></svg>';
all('[data-icon]').forEach(el => el.outerHTML=icon(el.dataset.icon));
const setText = (selector, text) => $(selector).textContent=text;
const pct = v => (Math.round(Number(v)*1000)/10)+'%';
const sec = ms => (ms/1000).toFixed(2)+' 秒';
const clamp = (n,max) => Math.min(max,Math.max(0,n));
const two = n => String(n).padStart(2,'0');
const statusBlock = (tone, symbol, title, note) => '<div class="status '+tone+'">'+icon(symbol)+'<div><strong>'+esc(title)+'</strong><small>'+esc(note)+'</small></div></div>';
const bar = (value, threshold, active) => '<div class="meter"><i class="'+(active?'warn':'')+'" style="width:'+clamp(value/threshold*100,100)+'%"></i></div>';
let toastTimer;
function toast(message){
  clearTimeout(toastTimer); setText('#toast',message); $('#toast').hidden=false;
  toastTimer=setTimeout(()=>$('#toast').hidden=true,2100);
}
async function api(path, data) {
  const r=await fetch('/api/'+path, {cache:'no-store',...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
  const value=await r.json().catch(()=>null);
  if(!r.ok)throw Object.assign(new Error(typeof value?.detail==='string'?value.detail:'本机请求失败 · '+r.status),{status:r.status});
  return value;
}
function dialog(title,html,buttons=[]) {
  const d=$('#modal');
  setText('#modalName',title);$('#modalBody').innerHTML=html;
  $('#modalButtons').replaceChildren();
  for(const [text,cls,fn] of (buttons.length?buttons:[['知道了','primary']])) {
    const b=document.createElement('button');b.className=cls;b.textContent=text;
    b.onclick=()=>{d.close();if(fn)fn()};$('#modalButtons').append(b);
  }
  if(!d.open)d.showModal();
}
all('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('#help').onclick=()=>{
  dialog('操作说明','<h3>01　准备图片</h3><p>可使用内置合成样本，或导入有使用权限的 JPG、PNG 静态图。请勿使用真实监控素材。每次导入替换上一次选择，最多 25 张，每张 20 MB。</p><h3>02　启用提示并检测</h3><p>在值班时段内手动打开提示，再点击开始检测。单张图片可核验超大包裹携带线索，全脸遮挡需有时间信息才可评估持续停留。</p><h3>03　使用连续图片组</h3><p>导入同一固定视角、等间隔拍摄的静态图，文件名按时间编号。选择“连续图片组”，按实际采样间隔填写秒数。内置样本时间轴仅作模拟。</p><h3>04　查看结果</h3><p>证据框可隐藏。图片只在当前页面预览；人工复核页可记录反馈，不执行自动处置。</p>', [
    ['重看新手引导','secondary',showTour], ['知道了','primary']
  ]);
  if(cfg.roiEnabled){
    const info=document.createElement('div');
    info.innerHTML='<h3>05　局部看不清？</h3><p>在单图预览上方点“框选复核”。拖出矩形，核对右侧选区后点“仅检测选区”。只处理当前图，不批量检测。核验包裹时请保留完整人体。选区结果不能代替整图或连续图片组的判断。</p>';
    $('#modalBody').append(info);
  }
  $('#modalButtons button').id='tourReplay';
};
let cfg={enabled:false,inWindow:false,dwell:30,ratio:.6}, online=false;
let examples=[], localFiles=[], source='examples', localMode='single', selected=0, frame=0;
let busy=false, statusSeq=0, epoch=0, progress='', editing=false;
let records=[], filter='all', showingBoxes=true, lastStatusKey='';
const results=new Map(), failures=new Map(), regionResults=new Map();
let regionActive=false, pendingRegion=null;
const activeList=()=>source==='examples'?examples:localFiles;
const localSeq=()=>source==='local' && localMode==='sequence' && localFiles.length>1;
const sequence=()=>localSeq() || (source==='examples' && examples[selected]?.urls.length>1);
const group=()=>localSeq()?{title:'连续图片组',urls:localFiles.map(i=>i.urls[0])}:activeList()[selected];
const interval=()=>source==='examples'||!localSeq()?5:Number($('#interval').value);
const key=(i=selected)=>source+(localSeq()?'Seq':i);
const current=()=>regionActive?regionResults.get(key()):results.get(key());
// Prefer the recorded decision; ratios from older versions may have been rounded.
const isLarge=(r,f)=>f?.large??!!(f?.parcel&&r?.alerts.includes('parcel')&&f.ratio>=(r.thresholds?.ratio??cfg.ratio));
const inDwell=(r,i)=>r?.alerts.includes('dwell')&&Number.isInteger(r.dwellStart)&&i>=r.dwellStart&&i<=r.dwellEnd;
function parcelFrame(r){
  let best=-1;
  r.frames.forEach((f,i)=>{if(isLarge(r,f)&&(best===-1||f.ratio>r.frames[best].ratio))best=i});
  return best;
}
function preferredFrame(r){
  if(!r||r.frames.length<2)return 0;
  const end=r.dwellEnd;
  if(Number.isInteger(end)&&r.frames[end]?.mask&&r.alerts.includes('dwell'))return end;
  const p=parcelFrame(r);
  if(p>=0)return p;
  if(Number.isInteger(end)&&r.frames[end]?.mask)return end;
  for(const field of ['mask','uncertain','parcel']){
    const i=r.frames.findIndex(f=>f[field]);
    if(i>=0)return i;
  }
  return 0;
}
function frameLabel(r,i){
  const f=r?.frames[i];
  if(!f)return '';
  return [inDwell(r,i)?'遮挡停留':f.mask?'全脸遮挡':'',isLarge(r,f)?'超大包裹':'',f.uncertain?'有待核项':''].filter(Boolean).join('、');
}
function updateClock(){setText('#clock',new Date().toLocaleTimeString('zh-CN',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'}))}
updateClock();setInterval(updateClock,1000);

function resetResults() {
  epoch++;busy=false;results.clear();regionResults.clear();regionActive=false;pendingRegion=null;
  failures.clear();progress='';renderLibrary();renderPreview();
}
function syncStatus(s){
  const key=[s.epoch,s.enabled,s.inWindow,s.start,s.end,s.dwell,s.ratio,s.ready,s.model,s.engine,s.message,s.dual,s.detector,s.roiEnabled].join('|');
  const invalidate=online && (cfg.enabled&&(!s.enabled||s.epoch!==cfg.epoch) || ['start','end','dwell','ratio'].some(k=>s[k]!==cfg[k]));
  const refetch=key!==lastStatusKey||!online;
  lastStatusKey=key;online=true;cfg=s;
  if(refetch && tour.open)updateTourState();
  if(invalidate)resetResults();
  if(!refetch&&!editing)return;
  setText('#window',s.start+' — '+s.end);
  setText('#toggleText',s.enabled?'提示已开启':s.inWindow?'提示已关闭':'非值班时段');
  $('#toggle').setAttribute('aria-checked',String(s.enabled));$('#toggle').disabled=editing;
  $('#settings').disabled=editing;
  $('#ready').classList.toggle('live',!!s.ready);
  setText('#model',(s.model||'视觉模型')+' · '+(s.ready?'模型就绪':s.message||'未就绪'));
  $('#detector').hidden=typeof s.dual!=='boolean';
  setText('#detector',s.idle?'按需加载':s.dual?'双模型 · '+(s.detector||'定位器已连接'):'单模型 · '+(s.detector||'定位器未装载'));
  $('#detector').classList.toggle('dual',s.dual===true);
  setText('#engine',s.engine||'');
  renderResult();draw();if($('#region').open)renderCrop();
}
async function poll(){
  if(editing)return;
  const ticket=++statusSeq;
  try {const value=await api('status');if(ticket===statusSeq)syncStatus(value);}
  catch {
    if(ticket!==statusSeq)return;
    if(online)resetResults();
    online=false;cfg.enabled=false;$('#ready').classList.remove('live');
    if(tour.open)updateTourState();
    $('#toggle').disabled=true;$('#toggle').setAttribute('aria-checked','false');$('#settings').disabled=true;
    $('#detector').hidden=true;
    setText('#toggleText','提示已关闭');setText('#model','本机服务未连接');setText('#engine','');renderResult();
    if($('#region').open)renderCrop();
  }
}
async function configure(data){
  if(editing)return;
  editing=true;statusSeq++;$('#toggle').disabled=true;$('#save').disabled=true;$('#settings').disabled=true;
  try{
    const s=await api('settings',data);
    syncStatus(s);
    if($('#options').open)$('#options').close();
    toast(data.start?'设置已保存，请在值班时段内手动开启提示':s.enabled?'提示已开启，可开始检测':'提示已关闭');
  }catch(e){if($('#options').open)setText('#cfgError',e.message);else toast(e.message)}
  finally{editing=false;$('#toggle').disabled=!online;$('#save').disabled=false;$('#settings').disabled=!online;poll()}
}
$('#toggle').onclick=()=>{if(!cfg.enabled&&!cfg.inWindow){showSettings();setText('#cfgError','当前时间不在值班时段内，请核对设置。');return}configure({enabled:!cfg.enabled})};
function showSettings(){
  $('#start').value=cfg.start;$('#end').value=cfg.end;
  $('#dwell').value=cfg.dwell;$('#ratio').value=Math.round(cfg.ratio*100);
  setText('#cfgError','');updateTimeNote();$('#options').showModal();
}
function updateTimeNote(){const a=$('#start').value,b=$('#end').value;setText('#windowNote',a===b?'开始和结束时间须不同。':(a>b?'跨午夜，结束时间为次日。':'当日时段。')+'保存后需重新开启提示。')}
$('#settings').onclick=showSettings;$('#start').oninput=$('#end').oninput=updateTimeNote;
$('#config').onsubmit=e=>{
  e.preventDefault();
  const start=$('#start').value,end=$('#end').value;
  if(start===end){setText('#cfgError','开始和结束时间须不同。');return}
  configure({start,end,dwell:Number($('#dwell').value),ratio:Number($('#ratio').value)/100,enabled:false});
};

function renderLibrary(){
  const isDemo=source==='examples';
  $('#examples').classList.toggle('active',isDemo);$('#local').classList.toggle('active',!isDemo);
  $('#localOptions').hidden=isDemo||localFiles.length<2;
  $('#intervalLine').hidden=!localSeq();
  setText('#localCount',localFiles.length||'');
  all('[data-mode]').forEach(b=>b.classList.toggle('active',localMode===b.dataset.mode));
  $('#library').innerHTML=activeList().map((item,i)=>{
    const active=i===(localSeq()?frame:selected);
    const localRegion=regionResults.get(key(i));
    const r=active&&regionActive?localRegion:results.get(key(i))||localRegion, failed=!r&&failures.has(key(i));
    const hit=localSeq()?(inDwell(r,i)||isLarge(r,r?.frames[i])):r?.alerts.length;
    const info=isDemo?(item.urls.length>1?item.urls.length+' 张 · 连续图片':'单张图片'):(localSeq()?'第 '+(i+1)+' 张 · '+(i*interval())+' 秒':item.size);
    const subtitle=failed?'检测未完成':r?(localSeq()?'第 '+(i+1)+' 张 · '+(frameLabel(r,i)||'未触发'):(r.roi?'选区 · ':'')+summary(r)):info;
    const symbol=failed?'alert':hit?'review':r?'check':active?'right':'';
    return '<button class="item '+(active?'selected ':'')+(failed?'failed':hit?'hit':'')+'" data-idx="'+i+'" '+(isDemo?'data-sample="'+esc(item.id)+'"':'')+' title="'+esc(item.title+' · '+subtitle)+'"><img src="'+esc(item.urls[0])+'" alt=""><span><b>'+esc(item.title)+'</b><small>'+esc(subtitle)+'</small></span>'+(symbol?icon(symbol):'')+'</button>';
  }).join('')||'<div class="empty">'+icon('image')+'<span>'+(isDemo?'暂无演示样本':'请先导入本地图片')+'</span></div>';
  $('#sourceFoot').innerHTML=isDemo?'<span>'+icon('spark')+'AI 合成 · 非监控素材</span>':localFiles.length?'<button id="clearLocal">'+icon('bin')+'移除本地图片</button>':'<span>最多 25 张 · 每张 20 MB</span>';
  if($('#clearLocal'))$('#clearLocal').onclick=()=>{if(!canChange())return;disposeLocal();resetResults()};
}
function canChange(){if(busy){toast('正在检测，关闭提示可中止本次任务');return false}return true}
function select(i,f,showRegion){
  if(!canChange())return;
  $('#toast').hidden=true;
  if(i<0||(!localSeq()&&i>=activeList().length))return;
  selected=i;
  regionActive=!!regionResults.get(key())&&(showRegion??!results.has(key()));
  frame=f??preferredFrame(current());showingBoxes=true;
  $('#result').scrollTop=0;
  renderLibrary();renderPreview();$('#library .selected')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
$('#library').onclick=e=>{
  const b=e.target.closest('[data-idx]');if(!b)return;
  const i=Number(b.dataset.idx);if(localSeq())select(0,i);else select(i);
};
function changeSource(value){
  if(!canChange()||value===source)return;
  source=value;selected=frame=0;showingBoxes=true;resetResults();
}
$('#examples').onclick=()=>changeSource('examples');
$('#local').onclick=()=>changeSource('local');
all('[data-mode]').forEach(b=>b.onclick=()=>{
  if(!canChange()||b.dataset.mode===localMode)return;
  localMode=b.dataset.mode;selected=frame=0;resetResults();
});
$('#interval').oninput=()=>{if(!busy)resetResults()};
function disposeLocal(){
  localFiles.forEach(f=>URL.revokeObjectURL(f.urls[0]));localFiles=[];localMode='single';selected=frame=0;
}
function loadFiles(files){
  if(!canChange()||!files.length)return;
  if(files.length>25)return toast('每次最多导入 25 张图片');
  if(files.some(f=>!['image/jpeg','image/png'].includes(f.type)))return toast('仅支持 JPG、PNG 静态图片');
  if(files.some(f=>!f.size||f.size>20*1024*1024))return toast('单张图片须非空且不超过 20 MB');
  disposeLocal();source='local';showingBoxes=true;
  localFiles=files.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true})).map(f=>({title:f.name,urls:[URL.createObjectURL(f)],size:(f.size/1024/1024).toFixed(2)+' MB'}));
  resetResults();navigate('workspace');
}
$('#files').onchange=e=>{loadFiles([...e.target.files]);e.target.value=''};
$('.drop').onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();$('#files').click()}};
let dragDepth=0;
function isFiles(e){return e.dataTransfer.types.includes('Files')}
document.addEventListener('dragenter',e=>{if(isFiles(e)){e.preventDefault();dragDepth++;if(!busy&&!$('dialog[open]'))$('.dragCover').hidden=false}});
document.addEventListener('dragover',e=>{if(isFiles(e))e.preventDefault()});
document.addEventListener('dragleave',e=>{dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)$('.dragCover').hidden=true});
document.addEventListener('drop',e=>{e.preventDefault();dragDepth=0;$('.dragCover').hidden=true;if(!$('dialog[open]'))loadFiles([...e.dataTransfer.files])});

function renderPreview(){
  const g=group(),url=g?.urls[frame], img=$('#image');
  setText('#modeLabel',sequence()?'连续图片组':source==='local'&&localFiles.length>1?'逐张检测':'单图模式');
  setText('#imageName',g?.title||'图片预览');$('#imageName').title=g?.title||'图片预览';
  $('#scopeSwitch').hidden=!regionResults.has(key())||busy;
  $('#showFull').classList.toggle('active',!regionActive);
  $('#showRoi').classList.toggle('active',regionActive);
  $('#showFull').setAttribute('aria-pressed',String(!regionActive));
  $('#showRoi').setAttribute('aria-pressed',String(regionActive));
  setText('#scopeNote',regionActive?'仅核验虚线框内的画面':results.has(key())?'正在查看整图结果':'整图尚未检测');
  if(img.getAttribute('src')!==url){
    $('#resolution').hidden=true;$('#overlay').replaceChildren();
    img.hidden=true;$('#stageEmpty').hidden=!!url;
    if(url)img.src=url;else {img.removeAttribute('src');setText('#stageEmpty span','请导入一张图片')}
  }
  const film=$('#film');
  film.classList.toggle('timeline',!!sequence());
  if(sequence()){
    const dt=interval();
    const r=current();
    const strip=g.urls.map((u,i)=>{
      const label=frameLabel(r,i), hit=inDwell(r,i)||isLarge(r,r?.frames[i]);
      const title='第 '+(i+1)+' 张'+(label?' · '+label:'');
      return '<button class="frame '+(frame===i?'active ':'')+(hit?'hit':label?'marked':'')+'" data-frame="'+i+'" aria-label="'+title+'" title="'+title+'"><img src="'+esc(u)+'" alt=""><time>+'+(i*dt)+'s</time></button>';
    }).join('');
    film.innerHTML='<div class="rowLine"><span>'+(source==='examples'?'模拟时间轴':'文件名顺序')+' · 每 '+dt+' 秒一张</span><span>'+(frame+1)+' / '+g.urls.length+' 张 · 跨度 '+((g.urls.length-1)*dt)+' 秒</span></div><div class="strip">'+strip+'</div>';
    $('.frame.active')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }else{
    film.innerHTML='<div class="sub">'+icon('image')+'<span class="truncate">'+(source==='examples'?'AI 合成样本':'本地图片')+'</span></div><div class="inline"><button class="icon" title="上一张" id="prev" '+(selected<=0?'disabled':'')+'>'+icon('left')+'</button><span class="num">'+two(g?selected+1:0)+' / '+two(activeList().length)+'</span><button class="icon" id="next" title="下一张" '+(selected>=activeList().length-1?'disabled':'')+'>'+icon('right')+'</button></div>';
    $('#prev').onclick=()=>select(selected-1);$('#next').onclick=()=>select(selected+1);
  }
  renderResult();draw();
}
$('#film').onclick=e=>{const b=e.target.closest('[data-frame]');if(b)select(selected,Number(b.dataset.frame))};
$('#result').onclick=e=>{const b=e.target.closest('[data-jump]');if(b)select(selected,Number(b.dataset.jump))};
$('#image').onload=e=>{
  const img=e.target;
  if(!img.complete||!img.naturalWidth||img.getAttribute('src')!==group()?.urls[frame])return;
  img.hidden=false;$('#stageEmpty').hidden=true;
  setText('#resolution',img.naturalWidth+' × '+img.naturalHeight);$('#resolution').hidden=false;draw()
};
$('#image').onerror=()=>{
  const img=$('#image');
  if(!group()||!img.complete||img.naturalWidth)return;
  $('#stageEmpty').hidden=false;img.hidden=true;$('#resolution').hidden=true;
  setText('#stageEmpty span','图片读取失败，请重新选择');draw();
};
function draw(){
  const record=current();
  const boxes=record?.frames?.[frame]?.boxes||[], display=$('#overlay'), img=$('#image');
  const ready=img.complete&&img.naturalWidth&&!img.hidden&&img.getAttribute('src')===group()?.urls[frame];
  $('#roiOpen').hidden=!cfg.roiEnabled||!!sequence()||!group();
  $('#roiOpen').disabled=!ready||busy;
  const area=busy?pendingRegion:record?.roi;
  $('#boxes').disabled=!ready||(!boxes.length&&!area)||busy;
  $('#boxes').setAttribute('aria-pressed',String(showingBoxes&&!$('#boxes').disabled));
  display.replaceChildren();
  if(!ready||!showingBoxes||($('#boxes').disabled&&!area))return;
  const w=img.clientWidth,h=img.clientHeight,s=Math.min(w/img.naturalWidth,h/img.naturalHeight);
  Object.assign(display.style,{width:(img.naturalWidth*s)+'px',height:(img.naturalHeight*s)+'px'});
  if(area){
    const outline=document.createElement('div');outline.className='regionOutline';
    placeRegion(outline,area);display.append(outline);
  }
  if(busy)return;
  const labels={mask:'全脸遮挡',person:'人体参考',parcel:'包裹'};
  for(const {box,type,large,dwell} of boxes) {
    if(!Object.hasOwn(labels,type)||box?.length!==4)continue;
    const [l,t,r,b]=box.map(p=>clamp(Number(p)/10,100));
    if(r<=l||b<=t)continue;
    const d=document.createElement('div'), tag=document.createElement('span');
    const hit=(type==='parcel'&&large)||(type==='mask'&&dwell);
    d.className='box '+type+(hit?' hit':'')+(t*img.naturalHeight*s<2200?' inside':'')+(l>75?' right':'');
    Object.assign(d.style,{left:l+'%',top:t+'%',width:(r-l)+'%',height:(b-t)+'%'});
    tag.textContent=hit?(type==='mask'?'遮挡停留':'超大包裹'):labels[type];d.append(tag);display.append(d);
  }
}
$('#boxes').onclick=()=>{showingBoxes=!showingBoxes;draw()};
$('#showFull').onclick=()=>select(selected,0,false);
$('#showRoi').onclick=()=>select(selected,0,true);

// A crop is a display-only preview until the operator submits a single image.
// Coordinates are always normalized to the image, not the surrounding letterbox.
const cropDialog=$('#region'),surface=$('#roiSurface'),cropImg=$('#roiImage');
const edges=all('#roiCoords input');
let drag=null, cropKey='';
function placeRegion(node,[l,t,r,b]){
  Object.assign(node.style,{left:l/10+'%',top:t/10+'%',width:(r-l)/10+'%',height:(b-t)/10+'%'});
}
function fitSurface(){
  if(!cropDialog.open||!cropImg.naturalWidth)return;
  const scale=Math.min(cropImg.clientWidth/cropImg.naturalWidth,cropImg.clientHeight/cropImg.naturalHeight);
  surface.style.width=cropImg.naturalWidth*scale+'px';surface.style.height=cropImg.naturalHeight*scale+'px';
}
new ResizeObserver(fitSurface).observe($('#roiSpace'));
function selectedArea(){
  if(edges.some(e=>e.value===''||!e.validity.valid))return null;
  const a=edges.map(e=>Math.round(e.valueAsNumber*10));
  return a[2]>a[0]&&a[3]>a[1]?a:null;
}
function renderCrop(){
  const area=selectedArea(),preview=$('#roiCrop'),empty=$('#roiEmpty');
  const w=cropImg.naturalWidth,h=cropImg.naturalHeight;
  const ready=area&&cropImg.complete&&w&&h;
  $('#roiRect').hidden=preview.hidden=!ready;
  $('#roiReset').disabled=edges.every(e=>e.value==='');
  empty.hidden=!!ready;setText('#roiSize','');
  let msg='';
  if(ready){
    const [l,t,r,b]=area;
    placeRegion($('#roiRect'),area);
    const sw=(r-l)*w/1000,sh=(b-t)*h/1000;
    const scale=Math.min(1,960/Math.max(sw,sh));
    preview.width=Math.max(1,Math.round(sw*scale));preview.height=Math.max(1,Math.round(sh*scale));
    preview.getContext('2d').drawImage(cropImg,l*w/1000,t*h/1000,sw,sh,0,0,preview.width,preview.height);
    setText('#roiSize',Math.round(sw)+' × '+Math.round(sh)+' px');
    const uploadScale=Math.min(1,1600/Math.max(w,h));
    if(Math.min(r-l,b-t)<40||Math.min(sw,sh)*uploadScale<32)msg='选区太小，请扩大范围（每边至少 4% 且送检尺寸不少于 32 像素）。';
  }else if(edges.some(e=>e.value!==''))msg='请核对边界，左须小于右，上须小于下。';
  if(!online||!cfg.roiEnabled)msg='本机框选服务不可用。';
  else if(!cfg.inWindow)msg='当前不在值班时段，选区仅供预览。';
  else if(!cfg.enabled)msg='当前仅预览。请先返回工作台手动开启提示。';
  else if(!cfg.ready)msg='等待本机模型就绪。';
  $('#roiStart').disabled=!ready||!!msg||busy||!!drag;
  setText('#roiMsg',msg||'仅核验当前单张，不计算停留时间。');
}
function setArea(coords){
  edges.forEach((e,i)=>e.value=coords?coords[i]/10:'');
  renderCrop();
}
function point(e){
  const {x,y,width,height}=surface.getBoundingClientRect();
  return [clamp(Math.round((e.clientX-x)*1000/width),1000),clamp(Math.round((e.clientY-y)*1000/height),1000)];
}
surface.onpointerdown=e=>{
  if(e.button!==0||drag||!e.isPrimary)return;
  drag={id:e.pointerId,start:point(e),previous:selectedArea()};
  surface.setPointerCapture(e.pointerId);
  $('#roiStart').disabled=true;
};
function dragArea(e){
  if(drag?.id!==e.pointerId)return;
  const [x,y]=drag.start,[l,t]=point(e);
  setArea([Math.min(x,l),Math.min(y,t),Math.max(x,l),Math.max(y,t)]);
}
surface.onpointermove=dragArea;
surface.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return;
  dragArea(e);drag=null;renderCrop();
};
surface.onlostpointercapture=surface.onpointercancel=e=>{
  if(drag?.id!==e.pointerId)return;
  const old=drag.previous;drag=null;setArea(old);
};
edges.forEach(e=>e.oninput=renderCrop);
cropImg.onload=()=>{fitSurface();renderCrop()};
$('#roiOpen').onclick=()=>{
  if(busy||sequence()||!group()||!cfg.roiEnabled)return;
  cropKey=key();cropImg.src=group().urls[0];
  cropDialog.showModal();
  fitSurface();setArea(regionResults.get(cropKey)?.roi);
};
$('#roiReset').onclick=()=>setArea(null);
cropDialog.onclose=()=>{
  drag=null;cropKey='';cropImg.removeAttribute('src');
  $('#roiCrop').width=0;
};
$('#roiStart').onclick=()=>{
  renderCrop();
  if($('#roiStart').disabled||cropKey!==key()||sequence())return;
  const area=selectedArea();
  if(!area)return;
  cropDialog.close();
  if($('#preview').classList.contains('big'))zoom();
  analyze(area);
};
new ResizeObserver(draw).observe($('#canvas'));
function zoom(){
  const active=$('#preview').classList.toggle('big');
  $('#expand').innerHTML=icon(active?'collapse':'expand');$('#expand').title=active?'退出放大':'放大预览';$('#expand').setAttribute('aria-label',$('#expand').title);
}
$('#expand').onclick=zoom;
document.addEventListener('keydown',e=>{
  if($('dialog[open]')||$('#workspace').hidden||busy||e.target.closest('input'))return;
  if(e.key==='Escape'&&$('#preview').classList.contains('big'))zoom();
  const d=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
  if(!d)return;
  if(sequence())select(selected,clamp(frame+d,group().urls.length-1));else select(selected+d);
});
function pair(label,value){return '<div class="rowLine"><span>'+esc(label)+'</span><b>'+esc(value)+'</b></div>'}
function getLabels(r){return r.alerts.map(a=>a==='dwell'?'全脸遮挡停留':'携带超大包裹').join('、')}
function summary(r){
  if(r.alerts.length)return getLabels(r);
  if(r.frames.some(f=>f.mask))return r.frames.length===1?'检出全脸遮挡':'遮挡未达停留阈值';
  if(r.frames.some(f=>f.uncertain))return '有待确认项';
  return '未触发提示';
}
function jump(i,text){
  return '<button class="jump" data-jump="'+i+'">'+text+icon('right')+'</button>';
}
function reviewBar(r){
  const choices=r.alerts.length?['已查看','误提示','证据不足']:r.review==='漏提示'?['已查看','证据不足']:[];
  if(typeof cfg.dual==='boolean')choices.push('漏提示');
  if(!choices.length)return '';
  return '<div class="reviewBar">'+choices.map(t=>'<button class="secondary '+(r.review===t?'selected':'')+'" data-review="'+t+'" data-id="'+Number(r.id)+'" aria-pressed="'+(r.review===t)+'">'+t+'</button>').join('')+'</div>'
}
function fusionInfo(f){
  const item=f?.fusion;
  if(item?.mode==='single')return '<div class="fusion single">本张使用单模型</div>';
  if(item?.mode!=='dual')return '';
  return '<div class="fusion'+(item.conflicts?' conflict':'')+'"><b>双模型</b> · 匹配 '+esc(item.matched??'—')+
    ' · 补充 '+esc(item.extra??'—')+' · 分歧 '+esc(item.conflicts??'—')+'</div>';
}
function renderResult(){
  const run=$('#run'),res=$('#result'),g=group();
  const r=busy?null:current(),f=r?.frames?.[frame],isSequence=sequence(),failure=regionActive?null:failures.get(key());
  const overD=r?.alerts.includes('dwell'),overP=isLarge(r,f);
  const limits=r?.thresholds??cfg;
  const many=source==='local'&&localFiles.length>1&&!isSequence;
  run.disabled=busy||!g||!online||!cfg.ready||!cfg.enabled||!cfg.inWindow;
  $('#interval').disabled=busy;$('#scan').hidden=!busy;$('#clear').disabled=busy||!records.length;
  run.innerHTML=icon(busy?'loader':'scan')+(busy?'正在检测…':r?.roi?'重新核验选区':many?'逐张检测 · '+localFiles.length+' 张':r?'重新检测':'开始检测');
  setText('#elapsed',r?sec(r.ms):'');
  res.dataset.state=busy?'busy':failure?'error':r?'done':'idle';
  let status='';
  if(busy)status=statusBlock('on','loader','正在本机分析',progress);
  else if(failure)status=statusBlock('fail','alert','检测未完成',failure);
  else if(!online)status=statusBlock('','loader','正在连接','等待本机服务响应');
  else if(!cfg.inWindow)status=statusBlock('','clock','非值班时段','请在设定时段内手动开启');
  else if(!cfg.enabled)status=statusBlock('','pause','提示已关闭','仅预览图片，手动开启后可检测');
  else if(!cfg.ready)status=statusBlock('','loader','模型尚未就绪',cfg.message||'等待本机模型加载');
  else if(!g)status=statusBlock('on','image','等待图片','请导入图片或使用演示样本');
  else if(!r)status=statusBlock('on','scan','准备就绪','点击下方按钮开始本地检测');
  else if(r.alerts.length)status=statusBlock('alert','review',(isSequence?'本组':'')+'提示 · '+r.review,getLabels(r));
  else if(r.frames.some(v=>v.mask))status=statusBlock('on','mask',summary(r),isSequence?'未触发提示，请核对连续图片':'单图不判断停留，未触发提示');
  else if(r.frames.some(v=>v.uncertain))status=statusBlock('','info',summary(r),'请核对原图，未生成提示');
  else status=statusBlock('ok','check','未触发提示','当前输入未满足提示条件');
  const duration=r?(isSequence?Math.round(r.span*10)/10+' 秒':'未知（单图）'):'—';
  const mask=r?(f?.mask?'检出全脸遮挡':f?.maskUncertain?'未确认':'未检出'):'—';
  const parcel=r?(f?.parcel?'检出携带':f?.parcelUncertain?'未确认':'未检出'):'—';
  const ratio=Number(f?.ratio)||0;
  const focusNote=isSequence?'第 '+(frame+1)+' 张依据':r?.roi?'检测依据 · 仅框选区域':'检测依据';
  const note=r?f?.note||'本图没有更多可用依据。':isSequence?(source==='examples'?'按同一场景连续采样估算停留，本组时间轴为模拟数据。':'仅限同机位等间隔拍摄。请核对文件名顺序和实际拍摄间隔。'):'单图可核验携带线索，判断停留需导入连续图片。';
  const loc=isSequence?'本张':'', p=r&&isSequence?parcelFrame(r):-1;
  const size=ratio>0?(overP?pct(ratio)+' · 达标':(pct(ratio)===pct(limits.ratio)?'略低于 '+pct(limits.ratio):pct(ratio))+' · 未达'):(f?.parcel?'缺少参照':'—');
  const canSend=window.parent!==window&&online&&cfg.enabled&&cfg.inWindow&&r?.alerts.length&&r.review==='待复核'&&cfg.epoch===r.epoch;
  res.innerHTML=status+
  (cfg.idle&&online?'<button class="primary handoff" id="loadModels">加载本地双模型</button>':'')+
  (canSend?'<button class="primary handoff" id="sendReview">送综合端复核 · 含缩略图</button>':'')+
  '<div class="reason"><h3>'+icon('mask')+'全脸遮挡与停留<small class="'+(overD?'checked':'')+'">阈值 '+limits.dwell+' 秒</small></h3>'+
    pair(loc+'遮挡状态',mask)+pair(isSequence?'本组最长连续跨度':'连续跨度',duration)+bar(r?.span||0,limits.dwell,overD)+
    (Number.isInteger(r?.dwellStart)&&Number.isInteger(r?.dwellEnd)?jump(r.dwellEnd,'查看最长段 · 第 '+(r.dwellStart+1)+'–'+(r.dwellEnd+1)+' 张'):'')+'</div>'+
  '<div class="reason"><h3>'+icon('parcel')+'携带超大包裹<small class="'+(overP?'checked':'')+'">阈值 '+pct(limits.ratio)+'</small></h3>'+
    pair(loc+'携带关系',parcel)+pair(loc+'最大长边 / 身高',size)+bar(ratio,limits.ratio,overP)+
    (p>=0?jump(p,'查看最大包裹 · 第 '+(p+1)+' 张'):'')+'</div>'+
  '<div class="basis"><strong>'+(r?focusNote:'判定说明')+'</strong>'+fusionInfo(f)+esc(note)+'</div>'+(r?reviewBar(r):'');
}
$('#result').addEventListener('click',async e=>{
  const btn=e.target.closest('#sendReview,#loadModels');
  if(!btn||busy||editing)return;
  btn.disabled=true;
  try{
    if(btn.id==='loadModels'){
      toast('正在加载本地模型，不会开启提示');
      await api('load',{});
      await poll();return;
    }
    const r=current();
    if(!r||!r.alerts.length||r.review!=='待复核'||parent===window||cfg.epoch!==r.epoch||!cfg.enabled||!cfg.inWindow)return;
    const index=preferredFrame(r), proof=r.frames[index];
    const im=new Image();im.src=group().urls[index];await im.decode();
    const scale=Math.min(1,760/Math.max(im.naturalWidth,im.naturalHeight));
    const c=document.createElement('canvas');
    c.width=Math.round(im.naturalWidth*scale);c.height=Math.round(im.naturalHeight*scale);
    const ctx=c.getContext('2d');ctx.drawImage(im,0,0,c.width,c.height);
    ctx.strokeStyle='#ff9929';ctx.lineWidth=2;
    for(const item of proof.boxes.filter(b=>b.large||b.dwell)) {
      const [x,y,u,v]=item.box;
      ctx.strokeRect(x*c.width/1000,y*c.height/1000,(u-x)*c.width/1000,(v-y)*c.height/1000);
    }
    const image=c.toDataURL('image/jpeg',.74);
    await api('handoff',{id:r.id});
    if(current()!==r||busy||editing||!cfg.enabled||!cfg.inWindow||cfg.epoch!==r.epoch||r.review!=='待复核')return;
    parent.postMessage({type:'sentinel-event',module:'08',camera:'A',title:'江岸 · '+getLabels(r),
        note:[source==='examples'?'AI 合成':'本地静态图',r.time,'第 '+(index+1)+' 张',r.roi?'仅选区':'整图',proof.note,'连续跨度 '+r.span+' 秒'].join(' · ').slice(0,300),image},'http://127.0.0.1:19000');
    toast('已发送复核请求，请在综合端确认');
  }catch(err){toast(err.message);poll()}
  finally{btn.disabled=false}
});
async function imageData(url){
  const response=await fetch(url);
  if(!response.ok)throw new Error('读取图片失败，请重新导入');
  const blob=await response.blob();
  if(url.startsWith('blob:')){
    if(blob.type==='image/png'){
      const data=new DataView(await blob.arrayBuffer());
      for(let i=8;i+12<=data.byteLength;){const type=data.getUint32(i+4);if(type===0x6163544c)throw new Error('请使用单帧 PNG，暂不支持动画');if(type===0x49444154)break;i+=data.getUint32(i)+12}
    }
    const img=await createImageBitmap(blob).catch(()=>{throw new Error('图片解码失败，请更换文件')});
    if(Math.max(img.width,img.height)>1600||blob.size>2*1024*1024){
      const scale=Math.min(1,1600/Math.max(img.width,img.height));
      const cvs=document.createElement('canvas');cvs.width=Math.round(img.width*scale);cvs.height=Math.round(img.height*scale);
      const ctx=cvs.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,cvs.width,cvs.height);ctx.drawImage(img,0,0,cvs.width,cvs.height);
      img.close(); return cvs.toDataURL('image/jpeg',.92);
    }
    img.close();
  }
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('文件读取失败'));reader.readAsDataURL(blob)});
}
$('#run').onclick=()=>{
  if($('#run').disabled)return;
  if(current()?.roi)return analyze(current().roi);
  if(localSeq()){
    const dt=interval();
    if(!Number.isInteger(dt)||dt<1||dt>10){toast('请填写 1 至 10 间的整数秒数');$('#interval').focus();return}
    dialog('确认图片组时间','<p>本组包含 '+localFiles.length+' 张图，已按文件名和数字顺序排序。请确认来自同一固定视角，且实际拍摄间隔为 <strong>'+dt+' 秒</strong>。只应用于已知真实采样间隔的静态图片组，勿将上传间隔当作拍摄间隔。</p>',[['取消','secondary'],['确认并检测','primary',analyze]]);
  } else analyze();
};
async function analyze(roi=null){
  if(busy||!cfg.enabled||!cfg.inWindow||!cfg.ready||!group())return;
  if(roi&&(sequence()||!cfg.roiEnabled))return;
  $('#toast').hidden=true;
  const ticket=++epoch, seq=!!sequence(),dt=interval(),batch=source==='local'&&!seq&&!roi;
  const jobs=batch?localFiles:[group()];
  busy=true;showingBoxes=true;pendingRegion=roi;
  if(batch){results.clear();failures.clear()}else if(!roi){results.delete(key());failures.delete(key())}
  let hits=0,firstHit=-1,completed=0;
  try{
    for(let i=0;i<jobs.length;i++){
      if(batch)selected=i;
      frame=0;const job=jobs[i],target=key();
      progress=roi?'正在核验本张框选区域':seq?'同场景图片组 · 共 '+job.urls.length+' 张':batch&&jobs.length>1?'第 '+(i+1)+' / '+jobs.length+' 张':'正在核验画面线索';
      renderLibrary();renderPreview();
      const images=[];
      let r;
      try{
        for(const u of job.urls){images.push(await imageData(u));if(ticket!==epoch)return}
        r=await api('analyze',{images,mode:seq?'sequence':'single',interval:dt,...(roi?{roi}:{})});
      }catch(e){
        if(ticket!==epoch)return;
        // Only skip a bad file in independent mode. Never skip a frame in a time series.
        if(!batch||(images.length&&e.status!==400))throw e;
        failures.set(target,e.message||'图片读取失败');continue;
      }
      if(ticket!==epoch)return;
      if(!Array.isArray(r?.frames)||r.frames.length!==images.length||!Array.isArray(r.alerts))throw new Error('本机结果不完整，请重试');
      if(roi){
        if(!Array.isArray(r.roi)||r.roi.length!==4||roi.some((n,i)=>n!==r.roi[i]))throw new Error('核验范围与请求不符，请重新框选');
        regionResults.set(target,r);regionActive=true;
      }else results.set(target,r);
      completed++;
      if(r.alerts.length){hits++;if(firstHit<0)firstHit=i}
    }
    if(seq)frame=preferredFrame(current());
    if(batch&&jobs.length>1){
      const firstMask=jobs.findIndex((_,i)=>results.get(key(i))?.frames[0].mask);
      selected=firstHit>=0?firstHit:firstMask>=0?firstMask:Math.max(0,jobs.findIndex((_,i)=>results.has(key(i))));
      toast('已完成 '+completed+' 张，'+hits+' 张提示待复核'+(failures.size?'，'+failures.size+' 张失败':''));
    }
  }catch(e){
    if(ticket===epoch){
      const message=e.message||'本机请求失败，请重试';
      if(roi)dialog('选区核验未完成','<p>'+esc(message)+'</p><p>本次未更新画面结果。</p>');
      else failures.set(key(),message);
    }
  }finally{
    if(ticket===epoch)pendingRegion=null;
    if(ticket===epoch){busy=false;renderLibrary();renderPreview();refreshHistory();poll();$('#result').scrollTop=0;if(localSeq()||batch)$('#library .selected')?.scrollIntoView({block:'nearest',inline:'nearest'})}
  }
}

function navigate(page){
  if($('#preview').classList.contains('big'))zoom();
  all('[data-page]').forEach(b=>{
    if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    $('#'+b.dataset.page).hidden=b.dataset.page!==page;
  });
  if(page==='metrics')loadMetrics();
  if(page==='reviews')refreshHistory();
  if(page==='workspace')draw();
}
all('[data-page]').forEach(b=>b.onclick=()=>navigate(b.dataset.page));
document.addEventListener('click',async e=>{
  const btn=e.target.closest('[data-review]');if(!btn)return;
  const id=Number(btn.dataset.id),review=btn.dataset.review;
  btn.disabled=true;
  try{
    await api('review',{id,review});
    for(const r of [...results.values(),...regionResults.values()])if(r.id===id)r.review=review;
    if($('#modal').open)$('#modal').close();
    renderResult();toast('复核记录已更新：'+review);await refreshHistory();
  }catch(err){if($('#modal').open)$('#modal').close();toast(err.message)}
  finally{btn.disabled=false}
});
function countCard(symbol,title,number,caption=''){
  return '<div class="card"><div class="sub">'+icon(symbol)+esc(title)+'</div><strong class="num">'+esc(number)+'</strong>'+(caption?'<small>'+esc(caption)+'</small>':'')+'</div>';
}
function reviewType(r){return r.review==='待复核'?'pending':r.alerts.length||['已查看','漏提示','证据不足'].includes(r.review)?'reviewed':'none'}
async function refreshHistory(){
  try{
    records=await api('history');
    const pending=records.filter(r=>reviewType(r)==='pending').length;
    $('#pending').hidden=!pending;setText('#pending',pending);
    if(!$('#reviews').hidden)renderHistory();
  }catch(e){if(!$('#reviews').hidden)toast('记录读取失败，请重试')}
}
function renderHistory(){
  const filtered=records.filter(r=>filter==='all'||filter===reviewType(r));
  $('#export').disabled=!records.length;$('#clear').disabled=!records.length||busy;
  $('#historyStats').innerHTML=countCard('layers','全部检测',records.length)+countCard('review','待人工复核',records.filter(r=>reviewType(r)==='pending').length)+countCard('check','已复核',records.filter(r=>reviewType(r)==='reviewed').length)+countCard('alert','人工反馈 · 误提示 / 漏提示',records.filter(r=>r.review==='误提示').length+' / '+records.filter(r=>r.review==='漏提示').length);
  $('#historyEmpty').hidden=!!filtered.length;
  $('#history').innerHTML=filtered.map(r=>'<tr><td>#'+String(Number(r.id)).padStart(4,'0')+'</td><td>'+esc(r.time)+'</td><td>'+(r.frames.length>1?r.frames.length+' 张连续图':r.roi?'单图 · 框选':'单图')+'</td><td>'+esc(summary(r))+'</td><td>'+sec(r.ms)+'</td><td><span class="tag '+(reviewType(r)==='pending'?'pending':reviewType(r)==='reviewed'?'done':'')+'">'+esc(r.review)+'</span></td><td><button data-open="'+Number(r.id)+'">'+(reviewType(r)==='pending'?'去复核':'详情')+icon('right')+'</button></td></tr>').join('');
}
all('[data-filter]').forEach(b=>b.onclick=()=>{
  filter=b.dataset.filter;all('[data-filter]').forEach(el=>el.classList.toggle('active',el===b));renderHistory();
});
$('#reload').onclick=refreshHistory;
$('#history').onclick=e=>{
  const b=e.target.closest('[data-open]');if(!b)return;
  const r=records.find(row=>row.id===Number(b.dataset.open));if(!r)return;
  const saved=r.roi?regionResults:results;
  const showKey=[...saved.entries()].find(([,row])=>row.id===r.id)?.[0];
  const actions=[['关闭','secondary']];
  if(showKey&&!busy)actions.push(['在工作台查看','primary',()=>{
    if(saved.get(showKey)?.id!==r.id)return toast('该次预览已关闭，请重新导入');
    navigate('workspace');select(showKey==='localSeq'?0:Number(showKey.slice(source.length)),undefined,!!r.roi);
  }]);
  dialog('记录 #'+String(Number(r.id)).padStart(4,'0')+(r.roi?' · 仅框选区域':''),statusBlock(r.alerts.length?'alert':'on',r.alerts.length?'review':'info',summary(r),r.time+' · '+(reviewType(r)==='none'?'未触发提示':r.review))+
    '<div class="reason">'+pair('输入图片',r.frames.length+' 张')+pair('连续跨度',r.frames.length>1?r.span+' 秒':'未知（单图）')+pair('检测耗时',sec(r.ms))+'</div><div class="basis"><strong>检测依据</strong>'+r.frames.map((f,i)=>'<p>'+(r.frames.length>1?'#'+(i+1)+'　':'')+esc(f.note||'无更多依据')+'</p>').join('')+'</div>'+reviewBar(r)+(!showKey?'<p>原图未保存。如需核对画面，请重新导入后再做判断。</p>':''),actions);
};
$('#clear').onclick=()=>dialog('清空本机检测记录','<p>这将清除所有检测记录和复核反馈，不影响演示样本与自测统计。此操作无法撤销。</p>',[['取消','secondary'],['确认清空','primary danger',async()=>{
  try{await api('clear',{});resetResults();await refreshHistory();toast('本机检测记录已清空')}catch(e){toast(e.message)}
}]]);
$('#export').onclick=()=>{
  const blob=new Blob([JSON.stringify(records,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='江岸-检测与复核记录.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
function metricLine(label,n,d,warn=false){
  return '<div class="chartRow"><span>'+esc(label)+'</span>'+bar(n,d||1,warn)+'<b>'+esc(n)+' / '+esc(d)+'</b></div>';
}
function frameTable(metrics){
  if(!metrics)return '';
  let rows='';
  for(const [key,label] of [['mask','全脸遮挡'],['parcel','携带包裹'],['large','超大包裹']]){
    const f=metrics[key];if(!f)continue;
    rows+='<tr><td>'+label+'</td>'+[f.TP,f.FN,f.FP,f.TN,f.unlabeled,f.failed].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>';
  }
  return '<div class="card note"><h2>逐张识别</h2><div class="tableWrap"><table><thead><tr><th>目标</th><th>命中</th><th>漏检</th><th>误检</th><th>正确排除</th><th>无标注</th><th>失败</th></tr></thead><tbody>'+rows+'</tbody></table></div></div>';
}
function compareMetrics(c){
  if(!c?.total||!c.old?.frameMetrics||!c.new?.frameMetrics)return '';
  const time=t=>Number.isFinite(t?.medianMs)?sec(t.medianMs):'—';
  const counts=k=>Array.isArray(k)?k.length:Number.isInteger(k)?k:'—';
  const cell=n=>'<td>'+esc(n??'—')+'</td>';
  let rows='';
  for(const [key,label] of [['mask','全脸遮挡'],['parcel','携带包裹'],['large','超大包裹']]){
    const pair=c.paired?.[key];
    for(const [name,v] of [['v2.0',c.new],['v1.2',c.old]]){
      const f=v.frameMetrics[key]||{};
      const change=v===c.new?counts(pair?.fixed)+' / '+counts(pair?.regressed):'—';
      rows+='<tr>'+[label,name,f.TP,f.FN,f.FP,f.TN,f.failed,f.unlabeled,time(f.positiveImageTime),change].map(cell).join('')+'</tr>';
    }
  }
  const speed=(label,v)=>countCard('clock',label+' · 单图中位耗时',time(v.successfulImageTime),
    '待核 '+(v.uncertain??'—')+' 张 · 失败 '+(v.processingErrors??'—')+' 张');
  return '<h2 class="metricTitle">v2.0 与 v1.2 · 同图对比</h2><div class="counts">'+
    countCard('layers','合成单图',c.total,'两版使用同一组图片')+
    countCard('scan','新版双模型处理',c.new.fusion?.modes?.dual??'—','单模型 '+(c.new.fusion?.modes?.single??'—')+' 张')+
    speed('v2.0',c.new)+speed('v1.2',c.old)+'</div>'+
    '<div class="card note" id="comparison"><div class="tableWrap"><table><thead><tr><th>目标</th><th>版本</th><th>命中</th><th>漏检</th><th>误检</th><th>正确排除</th><th>失败</th><th>未标注</th><th>正例中位耗时</th><th>纠正 / 新增错误</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '<p class="caption">纠正和新增错误按同图逐项比较，排除处理失败和未标注项。耗时为成功处理整张图片的中位数，各类正例可重叠。合成单图不测试持续停留，结果不代表现场准确率。</p></div>';
}
async function loadMetrics(){
  const box=$('#metricsBody');
  try{
    const m=await api('metrics');
      const comparison=compareMetrics(m?.comparison);
      if(!m?.total){box.innerHTML=comparison||'<div class="card empty">'+icon('chart')+'<strong>暂无自测数据</strong><span>完成本地自测后点击“重新读取”，人工复核记录不作为自测真值。</span></div>';return}
    const {total,correct,negative,falsePositive,dwellTotal,dwellHit,parcelTotal,parcelHit}=m;
      box.innerHTML=comparison+'<h2 class="metricTitle">v1.2 历史基线 · 非双模型成绩</h2><div class="counts">'+countCard('layers','合成图片',m.frames,'按图片计数')+countCard('check','符合预期的案例',correct+' / '+total,'每组连续图算一个案例')+countCard('alert','正常案例误提示',falsePositive+' / '+negative,'只计最终提示')+countCard('review','含待确认项的案例',m.uncertainCases??'—','处理失败：'+(m.processingErrors??'—'))+'</div>'+
    frameTable(m.frameMetrics)+'<div class="statsGrid"><div class="card note"><h2>案例结果</h2>'+metricLine('全脸遮挡停留命中',dwellHit,dwellTotal)+metricLine('超大包裹命中',parcelHit,parcelTotal)+metricLine('正常案例误提示',falsePositive,negative,true)+'</div>'+
    '<div class="card note"><h2>为什么误检和误提示数量不同？</h2><p>单图误检全脸遮挡，也不会直接产生停留提示。只有连续图片中同一区域满足停留时长，才提示人工复核。</p><p>合成样本有限，数据不代表现场换图准确率。</p></div></div><p class="caption">'+esc(m.source||'本机自测数据')+'</p>';
  }catch(e){box.innerHTML='<div class="card empty">自测统计读取失败，请重试。</div>'}
}
$('#reloadMetrics').onclick=loadMetrics;
async function loadExamples(){
  try{
    const samples=await api('samples');examples=samples.map(s=>({...s,urls:s.files.map(u=>'/samples/'+u.split('/').map(encodeURIComponent).join('/'))}));
  }catch{toast('样本列表读取失败，可导入本地图片')}
  renderLibrary();renderPreview();
  if(tour.open)updateTourState();
}
renderLibrary();renderPreview();poll();loadExamples();refreshHistory();
setInterval(poll,1200);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){poll();refreshHistory()}});

// A local, read-only walkthrough. It never invokes inference or changes duty settings.
const tour=$('#tour'), tourKey='ja08.tour.v1';
const tourSteps=[
  {
    title:'先看状态，再手动开启提示',
    copy:'看完教程，回到工作台。等左下角显示“模型就绪”，在右上角核对“值班时段”，再打开旁边的提示开关。已在时段内就不用改设置。',
    tip:'每次启动默认关闭。引导只显示当前状态，不会自动开启提示。',
    art:'<div class="tourCard tourLive">'+icon('clock')+'<div><b id="tourClock">正在读取值班时段</b><small id="tourModel">连接本机中…</small></div><span class="tourDivider"></span><span class="tourSwitch"></span></div>'
  },
  {
    title:'先用一张图试试包裹检测',
    copy:'在左侧选“街口搬运”，点“开始检测”，查看右侧的携带关系和尺寸。再换“纸箱在旁”试试：手搭在落地纸箱上，不等于正在搬运。',
    tip:'换自己的图时，点“导入本地图片”或拖入 JPG、PNG。只用合成图或获准使用的图片，不导入真实监控。',
    art:'<div class="tourPair"><figure><img src="/samples/a09.png" alt=""><figcaption>街口搬运</figcaption></figure><figure><img src="/samples/a13.png" alt=""><figcaption>纸箱在旁</figcaption></figure></div>'
  },
  {
    title:'用连续图片判断停留时间',
    copy:'选择“树荫小巷 · 连拍”，点“开始检测”。下方时间轴有 7 张图，每隔 5 秒一张，从第 1 张到第 7 张共 30 秒。点击缩略图可逐张查看。',
    tip:'单张图只能看遮挡。自己的连拍请按时间编号，同一机位、等间隔拍摄，再选“连续图片组”并填写实际间隔。',
    art:'<div class="tourFilm">'+Array.from({length:7},(_,i)=>'<div>'+icon('image')+'<span>'+i*5+'s</span></div>').join('')+'</div>'
  },
  {
    title:'查看证据，再由人工复核',
    copy:'对照图片上的证据框和右侧“检测依据”。有提示时，先核对原图，再选“已查看”“误提示”或“证据不足”。记录可在顶部“人工复核”查看。',
    tip:'点顶部“新手引导”可随时重看。使用结束后记得关闭提示。',
    art:'<div class="tourCard tourNotice">'+icon('focus')+'证据框</div>'+icon('right')+'<div class="tourCard">'+icon('review')+'人工复核</div>'
  }
];
let tourIndex=0;
function practiceIndex(){
  return source==='examples' && !busy && !editing && !results.size && !$('#workspace').hidden
    ?examples.findIndex(s=>s.id==='a09'):-1;
}
function updateTourState(){
  if(tourIndex===0){
    $('#tourArt').removeAttribute('aria-hidden');
    const state=!online?'正在连接本机':!cfg.ready?(cfg.message||'等待模型加载'):!cfg.inWindow?'当前不在值班时段':cfg.enabled?'模型就绪 · 提示已开启':'模型就绪 · 提示已关闭';
    setText('#tourClock',online?'值班时段  '+cfg.start+' – '+cfg.end:'本机状态');
    setText('#tourModel',state);
    $('.tourLive').classList.toggle('isOn',online&&cfg.enabled);
    setText('#tourTipText',online&&!cfg.inWindow?'当前不在值班时段。需要调整时，点“值班时段”修改并保存，再手动开启。':
      online&&cfg.enabled?'提示已开启，可以直接选图。结束使用后请关闭开关。':tourSteps[0].tip);
  }
  if(tourIndex===tourSteps.length-1){
    const practice=practiceIndex()>=0;
    $('#tourNext').innerHTML=practice?'选中示例 '+icon('right'):'完成 '+icon('check');
    setText('#tourTipText',practice?'点“选中示例”会打开“街口搬运”单图。只预览，不自动检测。':tourSteps[tourIndex].tip);
  }
}
function showTourStep(index){
  tourIndex=clamp(index,tourSteps.length-1);
  const step=tourSteps[tourIndex];
  tour.dataset.step=String(tourIndex+1);
  setText('#tourCount',two(tourIndex+1)+' / '+two(tourSteps.length));
  setText('#tourTitle',step.title);
  setText('#tourCopy',step.copy);
  setText('#tourTipText',step.tip);
  $('#tourArt').innerHTML=step.art;
  $('#tourArt').setAttribute('aria-hidden','true');
  $('#tourProgress').innerHTML=tourSteps.map((_,i)=>'<i class="'+(i===tourIndex?'active':i<tourIndex?'past':'')+'"></i>').join('');
  $('#tourBack').hidden=tourIndex===0;
  $('#tourNext').innerHTML=tourIndex===tourSteps.length-1?'完成 '+icon('check'):'下一步 '+icon('right');
  updateTourState();
  $('.tourScroll').scrollTop=0;
  if(tour.open && tourIndex===0)$('#tourNext').focus({preventScroll:true});
}
function showTour(){
  if($('dialog[open]'))return;
  showTourStep(0);
  tour.showModal();
}
function dismissTour(state){
  try{localStorage.setItem(tourKey,state)}catch{/* Private or disabled storage */}
  tour.close();
}
$('#guide').onclick=showTour;
$('#tourNext').onclick=()=>{
  if(tourIndex<tourSteps.length-1)return showTourStep(tourIndex+1);
  const idx=practiceIndex();
  dismissTour('done');
  if(idx<0)return;
  select(idx);
  const target=!online||!cfg.ready?'#ready':!cfg.inWindow?'#settings':!cfg.enabled?'#toggle':'#run';
  const control=$(target);
  control.scrollIntoView({block:'nearest'});
  control.focus({preventScroll:true});
  toast(!online||!cfg.ready?'已选中街口搬运，请等待模型就绪':!cfg.inWindow?'请核对值班时段':cfg.enabled?'已选中街口搬运，点击“开始检测”':'已选中街口搬运，请先打开提示开关');
};
$('#tourBack').onclick=()=>showTourStep(tourIndex-1);
$('#tourSkip').onclick=()=>dismissTour('skip');
tour.addEventListener('cancel',e=>{e.preventDefault();dismissTour('skip')});
tour.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();
    showTourStep(tourIndex+(e.key==='ArrowLeft'?-1:1));
  }
});
let seenTour=false;
try{seenTour=['skip','done'].includes(localStorage.getItem(tourKey))}catch{/* Keep the tour dismissible. */}
const launchURL=new URL(location.href);
const replay=launchURL.searchParams.get('guide')==='1';
if(replay){
  launchURL.searchParams.delete('guide');
  history.replaceState(history.state,'',launchURL);
}
if(!seenTour||replay)showTour();

