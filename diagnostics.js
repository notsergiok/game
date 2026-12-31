'use strict';
// A bounded flight recorder. Never read arbitrary keys, file names or other sites' data.
const Reports=(()=>{
  const storageKey='blackSun.report.14';
  const recent=[],limit=280;
  let previous='',active=null,saved=false,lastControl=-1,scheduled=false,deadline=0;
  let sampleCount=0,timeSum=0,slow=0,longest=0,lastSpike=-Infinity,stage='startup';
  let fault=null,blockedState='';
  try{previous=localStorage.getItem(storageKey)||'';}catch{}
  const num=n=>Math.round(n*100)/100;
  const point=p=>p&&({x:num(p.x),y:num(p.y)});
  const item=i=>i&&({id:i.id,uid:i.uid,name:i.name,rank:i.rank,quality:i.rarity,effect:i.effect,temper:i.temper});
  function record(type,data){
    recent.push({at:num(run?.elapsed||0),type,...data});
    if(recent.length>limit)recent.shift();
  }
  function begin(){
    if(active&&active.awake)previous=serialize(active);
    active=run;fault=null;blockedState='';lastControl=-1;recent.length=0;deadline=0;
    sampleCount=timeSum=slow=longest=0;lastSpike=-Infinity;
    record('start',{seed:run.seed,chapter:run.chapter});
  }
  function input(c){
    const mask=(c.attack?1:0)|(c.guard?2:0)|(c.dodge?4:0)|(c.use?8:0)|(c.drink?16:0)|
      ((1+Math.sign(c.x))<<5)|((1+Math.sign(c.y))<<7);
    if(mask===lastControl)return;
    lastControl=mask;
    record('input',{move:[num(c.x),num(c.y)],aim:point(c.aim),attack:c.attack,block:c.guard,dodge:c.dodge,use:c.use,potion:c.drink});
  }
  function event(name,a,value){
    if(name==='step'||name==='impact')return;
    const source=a?.order||a?.kind||a?.room||a?.item?.id;
    const detail=name==='sever'?{limb:({1:'leftArm',2:'rightArm',4:'leftLeg',8:'rightLeg'})[value],
      lost:a.lost,attackStyle:a.attackStyle,hp:a.hp}:name==='strikeStart'?{...value}:value?.uid?item(value):value?.kind||value?.id||value?.to||value;
    record(name,{source,detail,room:run.map,health:run.hero.hp,energy:num(run.hero.energy)});
  }
  function actor(u){
    const out={};
    for(const [k,v] of Object.entries(u)){
      if(typeof v==='number')out[k]=num(v);
      else if(v===null||typeof v==='string'||typeof v==='boolean')out[k]=v;
    }
    out.perks=[...u.perks];out.strike=u.strike;out.stats=u.stats;out.gifts=u.gifts;
    out.devotion=u.devotion;out.schoolPoints=u.schoolPoints;
    if(u.worn)out.worn=Object.fromEntries(Object.entries(u.worn).map(([k,i])=>[k,item(i)]));
    if(u.route)out.route=u.route.map(t=>t.id);
    return out;
  }
  function serialize(game,reason='manual'){
    const r=game||run;
    const snapshot={
      game:'Black Sun',version:'0.14',format:1,recordedAt:new Date().toISOString(),reason,
      screen:{w:innerWidth,h:innerHeight,dpr:devicePixelRatio,mode,hidden:document.hidden},
      frame:{stage,samples:sampleCount,meanMs:num(timeSum/Math.max(1,sampleCount)),longestMs:num(longest),over100ms:slow},
      music:score?.status(),error:fault,
      state:{seed:r.seed,chapter:r.chapter,practice:!!r.practice,imported:!!r.imported,practiceKit:r.practiceKit,withIrr:!!r.withIrr,previous:r.previous,room:r.map,inHall:r.inHall,
        cut:r.cut&&{kind:r.cut.kind,t:num(r.cut.t),line:r.cut.line,boss:actor(r.cut.boss)},
        arena:r.arena&&{...r.arena,rider:r.rider&&actor(r.rider),lifts:r.area.lifts},
        elapsed:num(r.elapsed),awake:r.awake,ended:r.ended,goal:point(r.goal),kills:r.kills,parries:r.parries,praise:r.praise,
        potions:r.potions,hasKey:r.hasKey,broken:r.broken,pending:r.pending,offered:r.talentChoices.map(v=>v[0]),
        visited:[...r.visited],discovered:[...r.discovered],states:r.states,found:[...r.found],
        hero:actor(r.hero),ally:actor(r.ally),inventory:r.bag.map(item),enemies:r.foes.map(actor),
        rooms:Object.values(r.rooms).map(a=>({key:a.key,title:a.title,...point(a),doors:Object.keys(a.doors),shape:a.shape,w:a.w,h:a.h})),
        doors:r.doors.map(d=>({room:d.room,to:d.to,id:d.id,open:d.open,progress:num(d.progress),hidden:!!(d.lock&&!d.lock.open)})),
        destroyed:r.terrain.props.filter(p=>p.kind==='debris').map(p=>p.id),
        drops:r.drops.map(d=>({...point(d),item:item(d.item),auto:d.auto})),
        shots:r.shots.map(s=>({...point(s),dir:num(s.dir),ally:s.ally,power:s.power,life:num(s.life)})),
        hazards:r.hazards,footsteps:r.steps,controls:{held:[...holds.values()],pointer:point(pointer),lastControl}},
      log:recent};
    return JSON.stringify(snapshot,(_,v)=>typeof v==='number'&&!Number.isFinite(v)?String(v):v);
  }
  function save(reason){
    if(!run?.awake&&!fault)return;
    try{localStorage.setItem(storageKey,serialize(run,reason));saved=true;}catch{saved=false;}
  }
  function frame(dt,cost){
    if(document.hidden||!run.awake)return;
    ++sampleCount;timeSum+=cost;longest=Math.max(longest,cost);
    if(cost>100||dt>200){
      slow++;
      if(run.elapsed-lastSpike>.4){lastSpike=run.elapsed;record('slowFrame',{costMs:num(cost),gapMs:num(dt),room:run.map});}
    }
    if(!scheduled&&run.elapsed>=deadline){
      scheduled=true;deadline=run.elapsed+4;
      const task=()=>{scheduled=false;if(!fault)save('periodic');};
      if(window.requestIdleCallback)requestIdleCallback(task,{timeout:850});else setTimeout(task,60);
    }
  }
  function download(prev=false){
    try{
      const payload=prev?previous:mode==='fault'&&blockedState?blockedState:serialize(run,fault?'error':'manual');
      if(!payload)return;
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([payload],{type:'application/json'}));
      link.download='BlackSun-14-'+(prev?'previous-':'')+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }catch{say('Не удалось сохранить отчёт. Разрешите загрузку файлов в браузере.');}
  }
  function capture(err,where=stage){
    if(fault&&mode==='fault')return;
    const message=String(err?.message||err).slice(0,800);
    // Strip local paths from frames when running a downloaded HTML file.
    const stack=String(err?.stack||'').replace(/(?:file|https?):\/\/[^\n)]*?\/(?=[^/\n)]+:\d+:\d+)/g,'').slice(0,2500);
    fault={message,stack,stage:where};record('error',fault);save('error');
  }
  function stop(err){
    if(mode==='fault')return;
    capture(err);
    try{blockedState=serialize(run,'error');}catch{}
    show('fault','Бой приостановлен','<p>Игра перехватила ошибку. Сохраните отчёт, пока состояние боя доступно.</p>'+
      '<div class="menu"><button class="primary" id="fault-save">Скачать отчёт · F8</button><button id="recover">Попробовать продолжить</button>'+
      '<button id="return-menu">Меню паузы</button></div>',false);
    $('#fault-save').onclick=()=>download();
    $('#recover').onclick=()=>{
      g.restore();g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';
      run.hero.block=false;run.hero.swing=0;run.goal=null;FX.freeze=0;
      closePanel();last=performance.now();
    };
    $('#return-menu').onclick=pause;
  }
  function menu(){
    let info='';
    try{const r=JSON.parse(previous);info=(r.state.arena?'Арена · '+r.state.arena.level:'Глава '+r.state.chapter)+' · '+formatTime(r.state.elapsed);}catch{}
    show('report','Отчёт о забеге','<p>JSON содержит состояние мира, экипировку, события боя, управление, ошибки и время кадров. Отправки по сети нет.</p>'+
      '<div class="sub">'+run.area.title+' · '+formatTime(run.elapsed)+' · '+recent.length+' событий</div>'+
      '<div class="menu"><button class="primary" id="report-now">Скачать текущий · F8</button>'+
      (info?'<button id="report-old">Прошлый забег · '+info+'</button>':'')+
      '<button id="report-back">Назад</button></div><p>'+(saved?'Последний снимок сохранён в этом браузере.':'Автоснимки создаются во время игры, если доступно локальное хранилище.')+'</p>');
    $('#report-now').onclick=()=>download();$('#report-back').onclick=pause;
    if(info)$('#report-old').onclick=()=>download(true);
  }
  window.addEventListener('keydown',e=>{
    if(e.code==='F8'&&!e.repeat){e.preventDefault();e.stopImmediatePropagation();download();}
  },true);
  window.addEventListener('error',e=>{if(e.error&&active)capture(e.error,'event');});
  window.addEventListener('unhandledrejection',e=>{if(active)capture(e.reason,'promise');});
  window.addEventListener('pagehide',()=>{if(active&&!fault)save('pagehide');});
  return {begin,stage:name=>{stage=name;},record,input,event,frame,save,stop,download,menu,serialize};
})();
