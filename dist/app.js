const $ = id => document.getElementById(id);
const ui = Object.fromEntries(['mapChoices','dateSelect','matchSearch','matchSelect','matchCount','mapTitle','mapEyebrow','matchSubtitle','metrics','mapImage','mapStage','heatCanvas','routeCanvas','mapCoordinate','mapTooltip','heatCaption','timeSlider','timeLabel','playButton','playbackState','speedSelect','playerList','clearPlayer','eventFeed','eventCount','inspectorIntro'].map(id => [id,$(id)]));
const names = {kill:'Kill',death:'Death',storm:'Storm death',loot:'Loot'};
const colors = {kill:'#ef806c',death:'#bd9df6',storm:'#f5c879',loot:'#6ed6c3'};
const glyphs = {kill:'✕',death:'◆',storm:'!',loot:'◇'};
const isPosition = name => name === 'Position' || name === 'BotPosition';
const category = name => name === 'Kill' || name === 'BotKill' ? 'kill' : name === 'Killed' || name === 'BotKilled' ? 'death' : name === 'KilledByStorm' ? 'storm' : 'loot';
const time = seconds => `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
const short = id => id.slice(0,8);
let index, current, aggregate, map='AmbroseValley', date='all', selectedPlayer=null, heat='none', t=0, playing=false, lastFrame=0, requestToken=0;
const enabled = {kill:true,death:true,storm:true,loot:true};
const cache = new Map();
const params = new URLSearchParams(location.search);

function canvasSize(canvas){
  const width = ui.mapStage.clientWidth, height=ui.mapStage.clientHeight, dpr=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  }
  const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
  return [ctx,width,height];
}
function drawHeat(){
  const [ctx,w,h]=canvasSize(ui.heatCanvas);
  if(heat==='none'||!aggregate)return;
  const grids=date==='all'?index.dates.map(d=>aggregate[d]).filter(Boolean):[aggregate[date]].filter(Boolean);
  if(!grids.length)return;
  const values=new Array(index.grid*index.grid).fill(0);
  for(const grid of grids)for(let i=0;i<values.length;i++)values[i]+=(grid[heat]?.[i]||0);
  const max=Math.max(...values,1), radius=Math.max(12,w/index.grid*2.2);
  const color=heat==='traffic'?'171,220,95':heat==='kill'?'239,112,85':'181,134,241';
  ctx.globalCompositeOperation='screen';
  values.forEach((v,i)=>{
    if(!v)return;
    const x=(i%index.grid+.5)*w/index.grid,y=(Math.floor(i/index.grid)+.5)*h/index.grid;
    const strength=Math.min(.67,Math.sqrt(v/max)*.67);
    const g=ctx.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0,`rgba(${color},${strength})`);g.addColorStop(1,`rgba(${color},0)`);
    ctx.fillStyle=g;ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
  });
  ctx.globalCompositeOperation='source-over';
}
function drawRoutes(){
  const [ctx,w,h]=canvasSize(ui.routeCanvas);
  if(!current)return;
  const byPlayer=new Map(), heads=new Map();
  for(const row of current.positions){if(row[0]>t)break;const list=byPlayer.get(row[3])||[];list.push(row);byPlayer.set(row[3],list);heads.set(row[3],row)}
  // Draw bots first so the human routes remain legible in dense encounters.
  const ids=[...byPlayer.keys()].sort((a,b)=>Number(current.players[b].bot)-Number(current.players[a].bot));
  for(const id of ids){
    const points=byPlayer.get(id),bot=current.players[id].bot,focus=selectedPlayer===null||selectedPlayer===id;
    ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[1]*w,p[2]*h):ctx.moveTo(p[1]*w,p[2]*h));
    ctx.strokeStyle=bot?(focus?'rgba(193,211,210,.58)':'rgba(193,211,210,.13)'):(focus?'rgba(215,245,132,.88)':'rgba(215,245,132,.20)');
    ctx.lineWidth=focus?(bot?1.4:2):1;ctx.setLineDash(bot?[4,4]:[]);ctx.lineJoin='round';ctx.stroke();ctx.setLineDash([]);
  }
  for(const row of current.events){
    if(row[0]>t)break;
    const kind=category(row[4]);if(!enabled[kind]||(selectedPlayer!==null&&selectedPlayer!==row[3]))continue;
    const x=row[1]*w,y=row[2]*h;
    ctx.beginPath();ctx.arc(x,y,kind==='loot'?3.5:5.3,0,Math.PI*2);ctx.fillStyle=colors[kind];ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle='#122125';ctx.stroke();
    if(kind!=='loot'){ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#122125';ctx.fillText(glyphs[kind],x,y+.3)}
  }
  for(const [id,row] of heads){
    if(selectedPlayer!==null&&selectedPlayer!==id)continue;
    const x=row[1]*w,y=row[2]*h,bot=current.players[id].bot;
    ctx.beginPath();ctx.arc(x,y,bot?4:5,0,Math.PI*2);ctx.fillStyle=bot?'#b4c5c6':'#d9f694';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#0b1e20';ctx.stroke();
  }
}
function draw(){drawHeat();drawRoutes()}
function setTime(next){t=Math.max(0,Math.min(current?.meta.duration||0,Number(next)));ui.timeSlider.value=t;ui.timeLabel.textContent=`${time(t)} / ${time(current?.meta.duration||0)}`;drawRoutes()}
function stop(){playing=false;ui.playButton.textContent='▶';ui.playButton.setAttribute('aria-label','Play match');ui.playbackState.textContent='PAUSED';ui.playbackState.classList.remove('playing')}
function tick(now){if(!playing)return;if(lastFrame)setTime(t+(now-lastFrame)/1000*Number(ui.speedSelect.value));lastFrame=now;if(t>=current.meta.duration){stop();return}requestAnimationFrame(tick)}
function setPlaying(value){if(!current)return;if(!value){stop();return}if(t>=current.meta.duration)setTime(0);playing=true;lastFrame=0;ui.playButton.textContent='Ⅱ';ui.playButton.setAttribute('aria-label','Pause match');ui.playbackState.textContent='PLAYING';ui.playbackState.classList.add('playing');requestAnimationFrame(tick)}
function renderMaps(){
  ui.mapChoices.replaceChildren();
  Object.entries(index.maps).forEach(([id,cfg],i)=>{
    const button=document.createElement('button');button.className='map-choice'+(id===map?' active':'');
    const img=document.createElement('img');img.src=`/maps/${id}.webp`;img.alt='';
    const info=document.createElement('span'),title=document.createElement('strong'),sub=document.createElement('small');title.textContent=cfg.label;sub.textContent=`${index.matches.filter(m=>m.map===id).length} matches`;info.append(title,sub);
    const arrow=document.createElement('span');arrow.className='arrow';arrow.textContent='↗';button.append(img,info,arrow);
    button.onclick=()=>{if(map===id)return;map=id;renderMaps();renderMatchOptions();loadAggregate();};ui.mapChoices.append(button);
  });
  ui.mapTitle.textContent=index.maps[map].label;
  ui.mapEyebrow.textContent=`MAP ${String(Object.keys(index.maps).indexOf(map)+1).padStart(2,'0')} / 03`;
  ui.mapImage.src=`/maps/${map}.webp`;ui.mapImage.alt=`${index.maps[map].label} minimap`;
}
function matchesForFilter(){return index.matches.filter(m=>m.map===map&&(date==='all'||m.date===date)&&m.id.toLowerCase().includes(ui.matchSearch.value.trim().toLowerCase()))}
function renderMatchOptions(preferred){
  const matches=matchesForFilter(),old=preferred||current?.meta.id,choice=matches.find(m=>m.id===old)||matches.find(m=>m.humans>0&&m.bots>0&&m.events.kill)||matches[0];
  ui.matchCount.textContent=`${matches.length} FOUND`;
  ui.matchSelect.replaceChildren(...matches.map(m=>{const o=document.createElement('option');o.value=m.id;o.textContent=`${short(m.id)}  ·  ${time(m.duration)}  ·  ${m.humans}H / ${m.bots}B`;return o}));
  if(choice){ui.matchSelect.value=choice.id;loadMatch(choice.id)}else{current=null;stop();ui.matchSubtitle.textContent='No matching games';ui.playerList.replaceChildren();ui.eventFeed.replaceChildren();draw()}
}
async function loadAggregate(){
  const target=map;aggregate={};
  const results=await Promise.all(index.dates.map(async d=>{try{const res=await fetch(`/data/aggregates/${target}_${d}.json`);return [d,res.ok?await res.json():null]}catch{return [d,null]}}));
  if(map!==target)return;
  aggregate=Object.fromEntries(results);drawHeat();
}
async function loadMatch(id){
  stop();const token=++requestToken;ui.matchSubtitle.textContent='Loading match…';
  try{
    let data=cache.get(id);
    if(!data){const res=await fetch(`/data/matches/${id}.json`);if(!res.ok)throw new Error(`HTTP ${res.status}`);data=await res.json();cache.set(id,data)}
    if(token!==requestToken)return;
    current=data;selectedPlayer=null;
    ui.clearPlayer.hidden=true;
    const m=current.meta;ui.matchSubtitle.textContent=`${m.date}  /  MATCH ${short(m.id)}  /  ${m.humans} HUMAN${m.humans===1?'':'S'} · ${m.bots} BOT${m.bots===1?'':'S'}`;
    const metrics=[['HUMANS',m.humans],['BOTS',m.bots],['ENCOUNTERS',m.events.kill||0],['MATCH LENGTH',`${time(m.duration)}`]];
    ui.metrics.replaceChildren(...metrics.map(([label,value])=>{const el=document.createElement('div');el.className='metric';const a=document.createElement('span'),b=document.createElement('strong');a.textContent=label;b.textContent=value;el.append(a,b);return el}));
    ui.timeSlider.max=m.duration||1;setTime(m.duration);renderPlayers();renderEvents();
    const q=new URLSearchParams({map,date,match:id});history.replaceState({},'',`${location.pathname}?${q}`);
  }catch(e){if(token!==requestToken)return;ui.matchSubtitle.textContent=`Could not load match: ${e.message}`;current=null;drawRoutes()}
}
function renderPlayers(){
  if(!current)return;
  const perPlayer=new Map();for(const e of current.events)perPlayer.set(e[3],(perPlayer.get(e[3])||0)+1);
  ui.playerList.replaceChildren(...current.players.map((p,i)=>{
    const button=document.createElement('button');button.className=`player ${p.bot?'bot':'human'}${i===selectedPlayer?' active':''}`;
    const avatar=document.createElement('span');avatar.className='avatar';avatar.textContent=p.bot?'B':'H';
    const name=document.createElement('span');name.className='name';const title=document.createElement('strong');title.textContent=p.bot?`Bot ${p.id}`:`Human ${short(p.id)}`;const sub=document.createElement('small');sub.textContent=p.bot?'AI controlled':'Player journey';name.append(title,sub);
    const count=document.createElement('span');count.className='count';count.textContent=`${perPlayer.get(i)||0} evt`;
    button.append(avatar,name,count);button.onclick=()=>{selectedPlayer=selectedPlayer===i?null:i;ui.clearPlayer.hidden=selectedPlayer===null;ui.inspectorIntro.textContent=selectedPlayer===null?'Pick a player to isolate their route and see their events.':`${p.bot?'Bot':'Human'} ${short(p.id)} · isolated route`;renderPlayers();renderEvents();drawRoutes()};return button;
  }));
}
function renderEvents(){
  if(!current)return;
  const list=current.events.filter(e=>selectedPlayer===null||e[3]===selectedPlayer);
  ui.eventCount.textContent=`${list.length} EVENTS`;ui.eventFeed.replaceChildren();
  if(!list.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='No recorded events for this selection.';ui.eventFeed.append(empty);return}
  for(const row of list.slice(0,180)){
    const kind=category(row[4]),p=current.players[row[3]],button=document.createElement('button');button.className='event-row';
    const icon=document.createElement('span');icon.className=`event-icon ${kind}`;icon.textContent=glyphs[kind];
    const description=document.createElement('span'),label=document.createElement('strong'),sub=document.createElement('small');label.textContent=names[kind];sub.textContent=`${p.bot?'Bot':'Human'} ${short(p.id)} · ${row[4]}`;description.append(label,sub);
    const stamp=document.createElement('time');stamp.textContent=time(row[0]);button.append(icon,description,stamp);
    button.onclick=()=>{setPlaying(false);setTime(row[0]);ui.mapStage.scrollIntoView({behavior:'smooth',block:'center'})};ui.eventFeed.append(button);
  }
  if(list.length>180){const note=document.createElement('div');note.className='empty';note.textContent=`Showing first 180 of ${list.length} events. Isolate a player to narrow the feed.`;ui.eventFeed.append(note)}
}
function hover(event){
  if(!current)return;
  const rect=ui.routeCanvas.getBoundingClientRect(),x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height;
  const cfg=index.maps[map];ui.mapCoordinate.textContent=`X ${Math.round(cfg.origin[0]+x*cfg.scale)} / Z ${Math.round(cfg.origin[1]+(1-y)*cfg.scale)}`;
  let closest=null,dist=12/rect.width;
  for(const row of current.events){if(row[0]>t||!enabled[category(row[4])]||(selectedPlayer!==null&&selectedPlayer!==row[3]))continue;const d=Math.hypot((row[1]-x),(row[2]-y));if(d<dist){dist=d;closest=row}}
  if(!closest){ui.mapTooltip.hidden=true;return}
  const p=current.players[closest[3]];ui.mapTooltip.innerHTML=`<strong>${names[category(closest[4])]}</strong><br>${p.bot?'Bot':'Human'} ${short(p.id)} · ${time(closest[0])}<br>${closest[4]}`;
  ui.mapTooltip.style.left=`${Math.min(rect.width-190,event.clientX-rect.left+13)}px`;ui.mapTooltip.style.top=`${Math.min(rect.height-64,event.clientY-rect.top+13)}px`;ui.mapTooltip.hidden=false;
}
async function init(){
  try{const response=await fetch('/data/index.json');if(!response.ok)throw new Error('Index unavailable');index=await response.json()}
  catch(e){ui.matchSubtitle.textContent=`Could not load data: ${e.message}`;return}
  map=index.maps[params.get('map')]?params.get('map'):'AmbroseValley';date=index.dates.includes(params.get('date'))?params.get('date'):'all';
  for(const d of index.dates){const o=document.createElement('option');o.value=d;o.textContent=new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});ui.dateSelect.append(o)}ui.dateSelect.value=date;
  renderMaps();renderMatchOptions(params.get('match'));loadAggregate();
}
ui.dateSelect.onchange=()=>{date=ui.dateSelect.value;renderMatchOptions();ui.heatCaption.textContent=heat==='none'?'PATHS · SELECTED MATCH':`${heat.toUpperCase()} HEAT · ${date==='all'?'ALL DATES':date}`;drawHeat()};
ui.matchSearch.oninput=()=>renderMatchOptions();ui.matchSelect.onchange=()=>loadMatch(ui.matchSelect.value);
ui.timeSlider.oninput=()=>{setPlaying(false);setTime(ui.timeSlider.value)};
ui.playButton.onclick=()=>setPlaying(!playing);
ui.clearPlayer.onclick=()=>{selectedPlayer=null;ui.clearPlayer.hidden=true;ui.inspectorIntro.textContent='Pick a player to isolate their route and see their events.';renderPlayers();renderEvents();drawRoutes()};
$('resetView').onclick=()=>{setPlaying(false);selectedPlayer=null;heat='none';document.querySelectorAll('[data-heat]').forEach(b=>b.classList.toggle('active',b.dataset.heat==='none'));Object.keys(enabled).forEach(k=>enabled[k]=true);document.querySelectorAll('[data-event]').forEach(el=>el.checked=true);ui.clearPlayer.hidden=true;renderPlayers();renderEvents();if(current)setTime(current.meta.duration);ui.heatCaption.textContent='PATHS · SELECTED MATCH';draw()};
document.querySelectorAll('[data-heat]').forEach(b=>b.onclick=()=>{heat=b.dataset.heat;document.querySelectorAll('[data-heat]').forEach(x=>x.classList.toggle('active',x===b));ui.heatCaption.textContent=heat==='none'?'PATHS · SELECTED MATCH':`${heat.toUpperCase()} HEAT · ${date==='all'?'ALL DATES':date}`;drawHeat()});
document.querySelectorAll('[data-event]').forEach(el=>el.onchange=()=>{enabled[el.dataset.event]=el.checked;drawRoutes()});
ui.routeCanvas.onmousemove=hover;ui.routeCanvas.onmouseleave=()=>{ui.mapTooltip.hidden=true;ui.mapCoordinate.textContent='WORLD X / Z'};
$('helpButton').onclick=()=>$('guide').showModal();
new ResizeObserver(draw).observe(ui.mapStage);
init();
