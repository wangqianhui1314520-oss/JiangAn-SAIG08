'use strict';
// Offline UI. Dynamic text is escaped before rendering; selected files stay in memory.
const $ = x => document.querySelector(x), all = x => [...document.querySelectorAll(x)];
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths = {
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
  if(!r.ok)throw new Error(typeof value?.detail==='string'?value.detail:'本机请求失败 · '+r.status);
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
  $('#modalButtons button').id='tourReplay';
};
let cfg={enabled:false,inWindow:false,dwell:30,ratio:.6}, online=false;
let examples=[], localFiles=[], source='examples', localMode='single', selected=0, frame=0;
let busy=false, statusSeq=0, epoch=0, progress='', failure='', editing=false;
let records=[], filter='all', showingBoxes=true, results=new Map(), lastStatusKey='';
const activeList=()=>source==='examples'?examples:localFiles;
const localSeq=()=>source==='local' && localMode==='sequence' && localFiles.length>1;
const sequence=()=>localSeq() || (source==='examples' && examples[selected]?.urls.length>1);
const group=()=>localSeq()?{title:'连续图片组',urls:localFiles.map(i=>i.urls[0])}:activeList()[selected];
const interval=()=>source==='examples'||!localSeq()?5:Number($('#interval').value);
const key=()=>source+(localSeq()?'Seq':selected);
const current=()=>results.get(key());
function updateClock(){setText('#clock',new Date().toLocaleTimeString('zh-CN',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'}))}
updateClock();setInterval(updateClock,1000);

function resetResults() {
  epoch++;busy=false;results.clear();failure='';progress='';renderLibrary();renderPreview();
}
function syncStatus(s){
  const key=[s.enabled,s.inWindow,s.start,s.end,s.dwell,s.ratio,s.ready,s.model,s.engine,s.message].join('|');
  const invalidate=online && (cfg.enabled&&!s.enabled || ['start','end','dwell','ratio'].some(k=>s[k]!==cfg[k]));
  const refetch=key!==lastStatusKey||!online;
  lastStatusKey=key;online=true;cfg=s;
  if(invalidate)resetResults();
  if(!refetch&&!editing)return;
  setText('#window',s.start+' — '+s.end);
  setText('#toggleText',s.enabled?'提示已开启':s.inWindow?'提示已关闭':'非值班时段');
  $('#toggle').setAttribute('aria-checked',String(s.enabled));$('#toggle').disabled=editing;
  $('#settings').disabled=editing;
  $('#ready').classList.toggle('live',!!s.ready);
  setText('#model',(s.model||'视觉模型')+' · '+(s.ready?'模型就绪':s.message||'未就绪'));
  setText('#engine',s.engine||'');
  renderResult();
}
async function poll(){
  if(editing)return;
  const ticket=++statusSeq;
  try {const value=await api('status');if(ticket===statusSeq)syncStatus(value);}
  catch {
    if(ticket!==statusSeq)return;
    if(online)resetResults();
    online=false;cfg.enabled=false;$('#ready').classList.remove('live');
    $('#toggle').disabled=true;$('#toggle').setAttribute('aria-checked','false');$('#settings').disabled=true;
    setText('#toggleText','提示已关闭');setText('#model','本机服务未连接');setText('#engine','');renderResult();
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
    const done=results.has(source+(localSeq()?'Seq':i));
    const subtitle=isDemo?(item.urls.length>1?item.urls.length+' 张 · 连续图片':'单张图片'):(localSeq()?'第 '+(i+1)+' 张 · '+(i*interval())+' 秒':item.size);
    return '<button class="item '+(active?'selected':'')+'" data-idx="'+i+'" '+(isDemo?'data-sample="'+esc(item.id)+'"':'')+' title="'+esc(item.title)+'"><img src="'+esc(item.urls[0])+'" alt=""><span><b>'+esc(item.title)+'</b><small>'+esc(subtitle)+'</small></span>'+(done?icon('check'):active?icon('right'):'')+'</button>';
  }).join('')||'<div class="empty">'+icon('image')+'<span>'+(isDemo?'暂无演示样本':'请先导入本地图片')+'</span></div>';
  $('#sourceFoot').innerHTML=isDemo?'<span>'+icon('spark')+'AI 合成 · 非监控素材</span>':localFiles.length?'<button id="clearLocal">'+icon('bin')+'移除本地图片</button>':'<span>最多 25 张 · 每张 20 MB</span>';
  if($('#clearLocal'))$('#clearLocal').onclick=()=>{if(!canChange())return;disposeLocal();resetResults()};
}
function canChange(){if(busy){toast('正在检测，关闭提示可中止本次任务');return false}return true}
function select(i,f=0){
  if(!canChange())return;
  $('#toast').hidden=true;
  if(i<0||(!localSeq()&&i>=activeList().length))return;
  selected=i;frame=f;failure='';showingBoxes=true;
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
  if(img.getAttribute('src')!==url){
    $('#resolution').hidden=true;$('#overlay').replaceChildren();
    img.hidden=true;$('#stageEmpty').hidden=!!url;
    if(url)img.src=url;else {img.removeAttribute('src');setText('#stageEmpty span','请导入一张图片')}
  }
  const film=$('#film');
  film.classList.toggle('timeline',!!sequence());
  if(sequence()){
    const dt=interval();
    film.innerHTML='<div class="rowLine"><span>'+(source==='examples'?'模拟时间轴':'文件名顺序')+' · 每 '+dt+' 秒一张</span><span>'+g.urls.length+' 张 / 跨度 '+((g.urls.length-1)*dt)+' 秒</span></div><div class="strip">'+g.urls.map((u,i)=>'<button class="frame '+(frame===i?'active':'')+'" data-frame="'+i+'" title="第 '+(i+1)+' 张"><img src="'+esc(u)+'" alt=""><time>+'+(i*dt)+'s</time></button>').join('')+'</div>';
    $('.frame.active')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }else{
    film.innerHTML='<div class="sub">'+icon('image')+'<span class="truncate">'+(source==='examples'?'AI 合成样本':'本地图片')+'</span></div><div class="inline"><button class="icon" title="上一张" id="prev" '+(selected<=0?'disabled':'')+'>'+icon('left')+'</button><span class="num">'+two(g?selected+1:0)+' / '+two(activeList().length)+'</span><button class="icon" id="next" title="下一张" '+(selected>=activeList().length-1?'disabled':'')+'>'+icon('right')+'</button></div>';
    $('#prev').onclick=()=>select(selected-1);$('#next').onclick=()=>select(selected+1);
  }
  renderResult();draw();
}
$('#film').onclick=e=>{const b=e.target.closest('[data-frame]');if(b)select(selected,Number(b.dataset.frame))};
$('#image').onload=e=>{
  const img=e.target;img.hidden=false;$('#stageEmpty').hidden=true;
  setText('#resolution',img.naturalWidth+' × '+img.naturalHeight);$('#resolution').hidden=false;draw()
};
$('#image').onerror=()=>{if(!group())return;$('#stageEmpty').hidden=false;$('#image').hidden=true;setText('#stageEmpty span','图片读取失败，请重新选择')};
function draw(){
  const boxes=current()?.frames?.[frame]?.boxes||[], display=$('#overlay'), img=$('#image');
  $('#boxes').disabled=!boxes.length||busy;
  $('#boxes').setAttribute('aria-pressed',String(showingBoxes&&!!boxes.length));
  display.replaceChildren();
  if(!img.naturalWidth||img.hidden||!showingBoxes||busy||!boxes.length)return;
  const w=img.clientWidth,h=img.clientHeight,s=Math.min(w/img.naturalWidth,h/img.naturalHeight);
  Object.assign(display.style,{width:(img.naturalWidth*s)+'px',height:(img.naturalHeight*s)+'px'});
  const labels={mask:'全脸遮挡',person:'人体参考',parcel:'包裹'};
  for(const {box,type} of boxes) {
    if(!Object.hasOwn(labels,type)||box?.length!==4)continue;
    const [l,t,r,b]=box.map(p=>clamp(Number(p)/10,100));
    if(r<=l||b<=t)continue;
    const d=document.createElement('div'), tag=document.createElement('span');
    d.className='box '+type+(t<6?' inside':'')+(l>75?' right':'');
    Object.assign(d.style,{left:l+'%',top:t+'%',width:(r-l)+'%',height:(b-t)+'%'});
    tag.textContent=labels[type];d.append(tag);display.append(d);
  }
}
$('#boxes').onclick=()=>{showingBoxes=!showingBoxes;draw()};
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
function reviewBar(r){
  if(!r.alerts.length)return '';
  return '<div class="reviewBar">'+['已查看','误提示','证据不足'].map(t=>'<button class="secondary '+(r.review===t?'selected':'')+'" data-review="'+t+'" data-id="'+Number(r.id)+'">'+t+'</button>').join('')+'</div>'
}
function renderResult(){
  const run=$('#run'),res=$('#result'),g=group();
  const out=current(),r=busy?null:out,f=r?.frames?.[frame],isSequence=sequence();
  const overD=r?.alerts.includes('dwell'),overP=r?.alerts.includes('parcel'),alert=overD||overP;
  const hasCandidate=f?.mask||f?.uncertain;
  const unknown=r&&!alert&&(r.frames.some(v=>v.uncertain)||(!isSequence&&hasCandidate));
  const many=source==='local'&&localFiles.length>1&&!isSequence;
  run.disabled=busy||!g||!online||!cfg.ready||!cfg.enabled||!cfg.inWindow;
  $('#interval').disabled=busy;$('#scan').hidden=!busy;$('#clear').disabled=busy||!records.length;
  run.innerHTML=icon(busy?'loader':'scan')+(busy?'正在检测…':many?'逐张检测 · '+localFiles.length+' 张':r?'重新检测':'开始检测');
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
  else if(alert)status=statusBlock('alert','review','提示 · '+r.review,getLabels(r));
  else if(unknown)status=statusBlock('','info','证据不足',f.mask&&!isSequence?'单图无法判断停留时间':'请核对原图，未生成提示');
  else status=statusBlock('ok','check','未触发提示','当前输入未满足提示条件');
  const duration=r?(isSequence?Math.round(r.span*10)/10+' 秒':'未知（单图）'):'—';
  const mask=r?(f?.mask?'检出全脸遮挡':f?.uncertain?'未确认':'未检出'):'—';
  const parcel=r?(f?.parcel?'检出携带':f?.uncertain?'未确认':'未检出'):'—';
  const ratio=Number(f?.ratio)||0;
  const focusNote=isSequence?'第 '+(frame+1)+' 张依据':'检测依据';
  const note=r?f?.note||'本图没有更多可用依据。':isSequence?(source==='examples'?'按同一场景连续采样估算停留，本组时间轴为模拟数据。':'仅限同机位等间隔拍摄。请核对文件名顺序和实际拍摄间隔。'):'单图可核验携带线索，判断停留需导入连续图片。';
  res.innerHTML=status+
  '<div class="reason"><h3>'+icon('mask')+'全脸遮挡与停留<small class="'+(overD?'checked':'')+'">阈值 '+cfg.dwell+' 秒</small></h3>'+
    pair('遮挡状态',mask)+pair(isSequence?'本组最长连续跨度':'连续跨度',duration)+bar(r?.span||0,cfg.dwell,overD)+'</div>'+
  '<div class="reason"><h3>'+icon('parcel')+'携带超大包裹<small class="'+(overP?'checked':'')+'">阈值 '+pct(cfg.ratio)+'</small></h3>'+
    pair('携带关系',parcel)+pair('相对尺寸',r&&ratio>0?pct(ratio):'—')+bar(ratio,1,overP)+'</div>'+
  '<div class="basis"><strong>'+(r?focusNote:'判定说明')+'</strong>'+esc(note)+'</div>'+(r?reviewBar(r):'');
}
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
  if(localSeq()){
    const dt=interval();
    if(!Number.isInteger(dt)||dt<1||dt>10){toast('请填写 1 至 10 间的整数秒数');$('#interval').focus();return}
    dialog('确认图片组时间','<p>本组包含 '+localFiles.length+' 张图，已按文件名和数字顺序排序。请确认来自同一固定视角，且实际拍摄间隔为 <strong>'+dt+' 秒</strong>。只应用于已知真实采样间隔的静态图片组，勿将上传间隔当作拍摄间隔。</p>',[['取消','secondary'],['确认并检测','primary',analyze]]);
  } else analyze();
};
async function analyze(){
  if(busy||!cfg.enabled||!cfg.inWindow||!cfg.ready||!group())return;
  $('#toast').hidden=true;
  const ticket=++epoch, seq=!!sequence(),dt=interval(),batch=source==='local'&&!seq;
  const jobs=batch?localFiles:[group()];
  busy=true;failure='';showingBoxes=true;
  if(batch)results.clear();else results.delete(key());
  let hits=0,firstHit=-1,completed=0;
  try{
    for(let i=0;i<jobs.length;i++){
      if(batch)selected=i;
      frame=0;const job=jobs[i],target=key();
      progress=seq?'同场景图片组 · 共 '+job.urls.length+' 张':batch&&jobs.length>1?'第 '+(i+1)+' / '+jobs.length+' 张':'正在核验画面线索';
      renderLibrary();renderPreview();
      const images=[];
      for(const u of job.urls){images.push(await imageData(u));if(ticket!==epoch)return}
      const r=await api('analyze',{images,mode:seq?'sequence':'single',interval:dt});
      if(ticket!==epoch)return;
      if(!Array.isArray(r?.frames)||!r.frames.length)throw new Error('本机结果不完整，请重试');
      results.set(target,r);completed++;
      if(r.alerts.length){hits++;if(firstHit<0)firstHit=i}
    }
    if(seq){const frames=current().frames;const hit=frames.findLastIndex(f=>f.parcel&&f.ratio>=cfg.ratio);frame=hit>=0?hit:jobs[0].urls.length-1}
    if(batch&&jobs.length>1){selected=firstHit>=0?firstHit:0;toast('已完成 '+completed+' 张，'+hits+' 张提示待复核')}
  }catch(e){
    if(ticket===epoch)failure=e.message||'本机请求失败，请重试';
  }finally{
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
    for(const r of results.values())if(r.id===id)r.review=review;
    if($('#modal').open)$('#modal').close();
    renderResult();toast('复核记录已更新：'+review);await refreshHistory();
  }catch(err){if($('#modal').open)$('#modal').close();toast(err.message)}
  finally{btn.disabled=false}
});
function countCard(symbol,title,number,caption=''){
  return '<div class="card"><div class="sub">'+icon(symbol)+esc(title)+'</div><strong class="num">'+esc(number)+'</strong>'+(caption?'<small>'+esc(caption)+'</small>':'')+'</div>';
}
function reviewType(r){return r.review==='待复核'?'pending':r.alerts.length?'reviewed':'none'}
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
  $('#historyStats').innerHTML=countCard('layers','全部检测',records.length)+countCard('review','待人工复核',records.filter(r=>reviewType(r)==='pending').length)+countCard('check','已复核',records.filter(r=>reviewType(r)==='reviewed').length)+countCard('alert','人工标记误提示',records.filter(r=>r.review==='误提示').length);
  $('#historyEmpty').hidden=!!filtered.length;
  $('#history').innerHTML=filtered.map(r=>'<tr><td>#'+String(Number(r.id)).padStart(4,'0')+'</td><td>'+esc(r.time)+'</td><td>'+(r.frames.length>1?r.frames.length+' 张连续图':'单图')+'</td><td>'+esc(getLabels(r)||'未触发')+'</td><td>'+sec(r.ms)+'</td><td><span class="tag '+(reviewType(r)==='pending'?'pending':reviewType(r)==='reviewed'?'done':'')+'">'+esc(r.review)+'</span></td><td><button data-open="'+Number(r.id)+'">'+(reviewType(r)==='pending'?'去复核':'详情')+icon('right')+'</button></td></tr>').join('');
}
all('[data-filter]').forEach(b=>b.onclick=()=>{
  filter=b.dataset.filter;all('[data-filter]').forEach(el=>el.classList.toggle('active',el===b));renderHistory();
});
$('#reload').onclick=refreshHistory;
$('#history').onclick=e=>{
  const b=e.target.closest('[data-open]');if(!b)return;
  const r=records.find(row=>row.id===Number(b.dataset.open));if(!r)return;
  const showKey=[...results.entries()].find(([,row])=>row.id===r.id)?.[0];
  const actions=[['关闭','secondary']];
  if(showKey&&!busy)actions.push(['在工作台查看','primary',()=>{navigate('workspace');select(showKey==='localSeq'?0:Number(showKey.slice(source.length)),r.frames.length-1)}]);
  dialog('记录 #'+String(Number(r.id)).padStart(4,'0'),statusBlock(r.alerts.length?'alert':'ok',r.alerts.length?'review':'check',getLabels(r)||'未触发提示',r.time+' · '+r.review)+
    '<div class="reason">'+pair('输入图片',r.frames.length+' 张')+pair('连续跨度',r.frames.length>1?r.span+' 秒':'未知（单图）')+pair('检测耗时',sec(r.ms))+'</div><div class="basis"><strong>检测依据</strong>'+r.frames.map((f,i)=>'<p>'+(r.frames.length>1?'#'+(i+1)+'　':'')+esc(f.note||'无更多依据')+'</p>').join('')+'</div>'+reviewBar(r)+(!showKey?'<p>原图未保存。如需核对画面，请重新导入后再做判断。</p>':''),actions);
};
$('#clear').onclick=()=>dialog('清空本机检测记录','<p>这将清除所有检测记录和复核反馈，不影响演示样本与自测统计。此操作无法撤销。</p>',[['取消','secondary'],['确认清空','primary danger',async()=>{
  try{await api('clear',{});resetResults();await refreshHistory();toast('本机检测记录已清空')}catch(e){toast(e.message)}
}]]);
$('#export').onclick=()=>{
  const blob=new Blob([JSON.stringify(records,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='江岸-检测与复核记录.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
function statRate(n,d){return d?pct(n/d):'—'}
function metricLine(label,n,d,warn=false){
  return '<div class="chartRow"><span>'+esc(label)+'</span>'+bar(n,d||1,warn)+'<b>'+statRate(n,d)+'</b></div>';
}
async function loadMetrics(){
  const box=$('#metricsBody');
  try{
    const m=await api('metrics');
    if(!m?.total){box.innerHTML='<div class="card empty">'+icon('chart')+'<strong>暂无自测数据</strong><span>完成本地自测后点击“重新读取”，人工复核记录不作为自测真值。</span></div>';return}
    const {total,correct,negative,falsePositive,dwellTotal,dwellHit,parcelTotal,parcelHit}=m;
    box.innerHTML='<div class="counts">'+countCard('layers','自测样本',total,'按独立事件计数')+countCard('check','事件准确率',statRate(correct,total),correct+' / '+total+' 正确')+countCard('alert','正常样本误报率',statRate(falsePositive,negative),falsePositive+' / '+negative+' 误提示')+countCard('review','两类正例命中数',dwellHit+parcelHit,'停留 '+dwellHit+' / '+dwellTotal+' · 包裹 '+parcelHit+' / '+parcelTotal)+'</div>'+
    '<div class="statsGrid"><div class="card note"><h2>分项表现</h2>'+metricLine('全脸遮挡停留召回',dwellHit,dwellTotal)+metricLine('超大包裹召回',parcelHit,parcelTotal)+metricLine('正常样本误报',falsePositive,negative,true)+'</div>'+
    '<div class="card note"><h2>自测口径</h2><p><strong>召回率</strong>　命中该类的正例数 ÷ 该类正例总数</p><p><strong>误报率</strong>　正常事件中触发提示数 ÷ 正常事件总数</p><p>结果反映本次样本集表现，不代表现场换图准确率。</p></div></div><p class="caption">'+esc(m.source||'本机自测数据')+'</p>';
  }catch(e){box.innerHTML='<div class="card empty">自测统计读取失败，请重试。</div>'}
}
$('#reloadMetrics').onclick=loadMetrics;
async function loadExamples(){
  try{
    const samples=await api('samples');examples=samples.map(s=>({...s,urls:s.files.map(u=>'/samples/'+u.split('/').map(encodeURIComponent).join('/'))}));
  }catch{toast('样本列表读取失败，可导入本地图片')}
  renderLibrary();renderPreview();
}
renderLibrary();renderPreview();poll();loadExamples();refreshHistory();
setInterval(poll,2200);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){poll();refreshHistory()}});

// A local, read-only walkthrough. It never invokes inference or changes duty settings.
const tour=$('#tour'), tourKey='ja08.tour.v1';
const tourSteps=[
  {
    title:'先确认值班时段，再手动开启提示',
    copy:'等页面底部显示“模型就绪”，点击右上角“值班时段”核对时间。保存后，在有效时段内打开旁边的提示开关。',
    tip:'每次启动默认关闭。看完引导不会自动开启提示。',
    art:'<div class="tourCard">'+icon('clock')+'值班时段<span class="tourDivider"></span>提示开关<span class="tourSwitch"></span></div>'
  },
  {
    title:'选一张图片，试试本地检测',
    copy:'从“演示样本”选“街口搬运”，再点“开始检测”。换图时，可将 JPG 或 PNG 拖进“导入本地图片”区域。',
    tip:'只使用合成图或已获准使用的图片，不导入真实监控画面。',
    art:'<div class="tourCard">'+icon('image')+'演示样本</div>'+icon('right')+'<div class="tourCard tourAction">'+icon('scan')+'开始检测</div>'
  },
  {
    title:'用连续图片判断停留时间',
    copy:'试选“树荫小巷 · 连拍”。7 张样本每隔 5 秒一张，模拟跨度为 30 秒。导入自己的图片时，选“连续图片组”，按时间给文件编号，填写实际拍摄间隔。',
    tip:'仅限同一机位等间隔采样。单张照片无法判断停留。',
    art:'<div class="tourFilm">'+Array.from({length:7},(_,i)=>'<div>'+icon('image')+'<span>'+i*5+'s</span></div>').join('')+'</div>'
  },
  {
    title:'查看证据，再由人工复核',
    copy:'对照图片上的证据框和“检测依据”。若出现提示，请在换图前核对原图，并在“人工复核”中记录反馈。系统不自动定性或处置。',
    tip:'需要重看？点右上角问号，选择“重看新手引导”。',
    art:'<div class="tourCard tourNotice">'+icon('focus')+'证据框</div>'+icon('right')+'<div class="tourCard">'+icon('review')+'人工复核</div>'
  }
];
let tourIndex=0;
function showTourStep(index){
  tourIndex=clamp(index,tourSteps.length-1);
  const step=tourSteps[tourIndex];
  tour.dataset.step=String(tourIndex+1);
  setText('#tourCount',two(tourIndex+1)+' / '+two(tourSteps.length));
  setText('#tourTitle',step.title);
  setText('#tourCopy',step.copy);
  setText('#tourTipText',step.tip);
  $('#tourArt').innerHTML=step.art;
  $('#tourProgress').innerHTML=tourSteps.map((_,i)=>'<i class="'+(i===tourIndex?'active':i<tourIndex?'past':'')+'"></i>').join('');
  $('#tourBack').hidden=tourIndex===0;
  $('#tourNext').innerHTML=tourIndex===tourSteps.length-1?'完成 '+icon('check'):'下一步 '+icon('right');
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
$('#tourNext').onclick=()=>tourIndex===tourSteps.length-1?dismissTour('done'):showTourStep(tourIndex+1);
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
if(!seenTour)showTour();

