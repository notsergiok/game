'use strict';
const $=q=>document.querySelector(q);
const hud=$('#hud'), shade=$('#shade'), panel=$('#panel'), music=$('#scoreMusic');
const roman=['I','II','III','IV'];
let run,mode='',time=0,spoken=0,equipTab='hero',menuFrom='';
let mix,playSound,muted=false;
const keys=new Set(),holds=new Map();
let stick=null,pointer=null,taps={};
const usingTouch=matchMedia('(pointer:coarse)').matches;
if(usingTouch)document.body.classList.add('touch');
function unlock(){
  if(muted)return;
  if(!mix){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(Context){
      mix=new Context();
      const output=mix.createGain();output.gain.value=.59;output.connect(mix.destination);
      playSound=makeSfx(mix,output);
    }
  }
  if(mix?.state==='suspended')mix.resume().catch(()=>{});
  if(music.paused){music.volume=mode?.14:.33;music.play().catch(()=>{});}
}
function sound(name,actor,vol=1){
  if(playSound&&!muted) playSound(name,actor?clamp((actor.x-836)/900,-.82,.82):0,vol);
}
function toggleSound(){
  muted=!muted;
  $('#soundBtn use').setAttribute('href',muted?'#mute':'#sound');
  $('#soundBtn').setAttribute('aria-label',muted?'Включить звук':'Выключить звук');
  $('#soundBtn').setAttribute('aria-pressed',String(muted));
  if(muted){music.pause();mix?.suspend().catch(()=>{});}
  else {unlock();sound('click');}
}
function toggleFull(){
  const req=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.();
  req?.catch(()=>say('Полный экран недоступен'));
}
if(!document.fullscreenEnabled)$('#fullBtn').hidden=true;
function say(message,seconds=1.55){
  $('#speech').innerHTML=message;$('#speech').classList.add('show');spoken=seconds;
}
function event(name,a,n,dir){
  const hero=a===run.hero;
  switch(name){
    case 'step': sound('step',a,.73);break;
    case 'enter': FX.wave(a,'#ffb359',85);FX.burst(a,'#df9a49',14,124,3);break;
    case 'warn':break;
    case 'bow':sound('bow',a,.79);break;
    case 'sword':case 'heavy':sound(name,a,hero?1:.66);break;
    case 'death':FX.burst(a,'#aa3926',24);FX.burst(a,'#ffbc5f',10,149);FX.mark(a);sound('death',a);break;
    case 'hit':case 'arrow':case 'toxin':case 'hurt':case 'fire':
      if(name==='fire'&&!n){FX.wave(a,'#ff6c17',145);FX.burst(a,'#ff9025',78,390,1);sound('heavy',a);break;}
      if(name==='hurt'){FX.red=.64;FX.shake=5;}
      else if(name==='hit'){FX.freeze=.038;FX.shake=Math.max(FX.shake,3.8);}
      FX.text(a,(hero?'−':'')+n,hero?'#ff7b5b':name==='arrow'?'#96efec':name==='toxin'?'#aaf27f':'#ffe6b7',n>37?32:23);
      FX.burst(a,name==='arrow'?'#9dfbff':'#ffb04b',12);
      if(name!=='toxin')sound(name==='fire'?'hit':name,a);
      break;
    case 'blast':FX.wave(a,'#fd9525',150);FX.burst(a,'#ff8b38',18);break;
    case 'shock':FX.shake=6;FX.wave(a,'#ff6333',258);break;
    case 'block':case 'parry':
      FX.burst(a,'#94dfff',24,280);FX.text(a,name==='parry'?'Парирование':'Блок','#adeaff',20);
      if(name==='parry'){FX.freeze=.08;FX.wave(a,'#9ccfff',147);}
      sound(name,a);break;
    case 'heal':FX.text(a,'+'+n,'#83ec9d');FX.burst(a,'#89df93',16,150);break;
    case 'down':say('Мира ранена. Она вернётся в бой через 9 секунд.');break;
    case 'rage':say('Ярость надзирателя');sound('bell');break;
    case 'hint':say(n,1.08);break;
    case 'reinforce':say('Подкрепление!',1);sound('gate');break;
    case 'potion':case 'dash':sound(name,a);break;
    case 'reward':sound('level');reward();break;
    case 'lose':case 'win':finish(name);sound(name);break;
  }
}
function setText(node,value){
  if(node.textContent!==String(value))node.textContent=String(value);
}
function roomUI(){
  FX.reset();spoken=0;$('#speech').classList.remove('show');
  setText($('h1'),run.area.title);
  setText($('#chapter'),'Зал '+roman[run.index]);
  document.querySelectorAll('.route i').forEach((el,i)=>el.className=i===run.index?'now':i<run.index?'past':'');
  $('#objective').textContent=run.area.objective;
  $('#boss').hidden=run.index!==3;
  $('#quest').hidden=run.index===3;
  for(const name of ['hero','ally'])setText($('#'+name+' b'),run[name].level);
  hudUpdate();
}
const hpBars=['hero','ally'].map(id=>[$('#'+id+' .bar i'),$('#'+id+' .bar b')]);
const energy=$('#energy i'),count=$('#score'),potions=$('#drink b'),dashBtn=$('#dash'),drinkBtn=$('#drink');
function hudUpdate(){
  const h=run.hero,a=run.ally;
  [h,a].forEach((u,i)=>{
    const [bar,label]=hpBars[i];
    bar.style.transform='scaleX('+u.hp/u.max+')';
    setText(label,u.hp||u===h?u.hp+' / '+u.max:'Вернётся через '+Math.ceil(u.revive)+' с');
  });
  setText(count,run.fallen+' / '+run.count);
  setText(potions,run.potions);
  energy.style.transform='scaleX('+h.energy/100+')';
  $('#strike').classList.toggle('active',!!h.swing);
  $('#guard').classList.toggle('active',h.block);
  dashBtn.style.setProperty('--cool',h.rolling/(h.perks.has('dash')?.46:.92));
  drinkBtn.style.setProperty('--cool',run.potions?0:1);
  if(run.index===3){
    const boss=run.foes.find(e=>e.kind==='boss');
    $('#boss .bar i').style.transform='scaleX('+(boss?boss.hp/boss.max:0)+')';
  }
}
function startRun(){
  run=new Run(event);roomUI();closePanel();
}
function resetInput(){
  keys.clear();holds.clear();taps={};pointer=null;stick=null;$('#stick').hidden=true;
}
function closePanel(){
  mode='';resetInput();shade.hidden=true;panel.innerHTML='';music.volume=.33;
}
const crest='<div class="ornament"><svg><use href="#wing"/></svg><svg class="sun"><use href="#sun"/></svg><svg><use href="#wing"/></svg></div>';
const closeBtn='<button class="tool close" aria-label="Закрыть"><svg><use href="#cross"/></svg></button>';
function show(type,title,content,closable=true){
  resetInput();mode=type;music.volume=.14;shade.hidden=false;
  panel.className=type;
  panel.innerHTML=(closable?closeBtn:'')+crest+'<h2>'+title+'</h2>'+content;
  panel.scrollTop=0;
  if(closable)panel.querySelector('.close').onclick=back;
}
function back(){
  if(mode==='equipment' || mode==='help'){
    if(menuFrom==='pause')pause();
    else closePanel();
  }else if(mode==='pause'||mode==='confirm')closePanel();
  else if(!mode)pause();
}
function pause(){
  show('pause','Пауза','<div class="sub">'+run.area.title+' · '+formatTime(run.elapsed)+'</div>'+
    '<div class="menu"><button class="primary" id="resume">Продолжить</button><button id="bag">Снаряжение</button>'+
    '<button id="guide">Управление</button><button id="audioSwitch">Звук '+(muted?'выключен':'включён')+'</button>'+
    '<button id="again">Новый забег</button></div>');
  $('#resume').onclick=closePanel;$('#guide').onclick=help;
  $('#bag').onclick=()=>equipment('hero');
  $('#audioSwitch').onclick=()=>{toggleSound();pause();};
  $('#again').onclick=()=>{
    show('confirm','Начать заново?','<p>Улучшения текущего забега будут потеряны.</p><div class="menu"><button class="primary" id="yes">Новый забег</button><button id="no">Назад</button></div>');
    $('#yes').onclick=startRun;$('#no').onclick=pause;
  };
}
function help(){
  menuFrom=mode;
  show('help','Управление',
    '<p>Эрик очнулся в темнице. Мира уже вскрыла замок и стащила у дозорного лук. До свободы четыре зала.</p>'+
    '<div class="instructions">'+[
      ['WASD · Стрелки','Бег. Мышь задаёт направление удара и блока.'],
      ['ЛКМ · J','Держите для серии из трёх ударов. Клавиша J нацеливает на ближайшего врага.'],
      ['ПКМ · K','Блок спереди. Поднимите щит в момент удара, чтобы оглушить врага. K выбирает направление автоматически.'],
      ['Пробел','Рывок в сторону движения. На мгновение вы неуязвимы. Цена — 22 выносливости.'],
      ['Q','Выпить зелье и вернуть 55 здоровья.'],
      ['I · Tab','Сменить экипировку и проверить улучшения.'],
      ['Esc · M · F','Пауза, звук и полный экран.']
    ].map(([label,txt])=>'<div><b>'+label+'</b><span>'+txt+'</span></div>').join('')+
    '</div><p>Золотая полоса показывает запас выносливости. Мира стреляет сама. Если она падёт, она вернётся через 9 секунд.</p>'+
    '<p>На сенсорном экране ведите пальцем слева для бега. Кнопки справа выбирают цель автоматически.</p><button id="understood" class="primary">Понятно</button>');
  $('#understood').onclick=back;
}
function equipment(tab){
  if(mode!=='equipment')menuFrom=mode;
  equipTab=tab;
  const a=run[tab];
  const worn=wardrobe[tab].map(([slot,title,...opts])=>{
    const current=opts.find(o=>o[0]===a.gear[slot]);
    return '<div class="gear-row"><h3>'+title+'</h3><div class="row">'+opts.map(([key,name])=>
      '<button data-slot="'+slot+'" data-item="'+key+'" class="'+(key===current[0]?'selected':'')+'">'+name+'</button>').join('')+
      '</div><small>'+current[2]+'</small></div>';
  }).join('');
  const perks=growth[tab].filter(([key])=>a.perks.has(key)).map(([,name,desc])=>'<div><b>'+name+'</b> · '+desc+'</div>').join('');
  show('equipment','Снаряжение',
    '<div class="row tabs"><button class="'+(tab==='hero'?'selected':'')+'" id="erik">Эрик · Рыцарь</button><button class="'+(tab==='ally'?'selected':'')+'" id="mira">Мира · Лучница</button></div>'+
    '<div class="closet"><div><canvas id="tryon" width="428" height="424"></canvas><h3>Уровень '+a.level+'</h3></div><div>'+worn+'</div></div>'+
    '<div id="perks">'+(perks||'После каждого зала выберите по одному улучшению для Эрика и Миры.')+'</div>'+
    '<button class="primary" id="done">Готово</button>');
  $('#done').onclick=back;$('#erik').onclick=()=>equipment('hero');$('#mira').onclick=()=>equipment('ally');
  for(const button of panel.querySelectorAll('[data-slot]')){
    button.onclick=()=>{
      const scroll=panel.scrollTop;
      a.gear[button.dataset.slot]=button.dataset.item;
      if(button.dataset.slot==='shoulders'){
        const metal=a.gear.shoulders;
        a.gear.parts=metal==='match'?{}:{leftShoulder:metal,rightShoulder:metal};
      }
      equipment(tab);
      panel.scrollTop=scroll;
    };
  }
  const ctx=$('#tryon').getContext('2d');ctx.translate(tab==='hero'?150:212,348);ctx.scale(2.56,2.56);
  drawActor(ctx,createModel(a),.2);
}
function createModel(a){
  const m=createActor(a.kind,0,0);
  m.dir=a.kind==='hero'?.94:.48;m.gear=a.gear;
  return m;
}
function reward(){
  const options=run.offers(),chosen={};
  let body='<p>Выберите по одному улучшению для каждого героя.</p><div class="choices">';
  for(const [name,title,icon] of [['hero','Эрик',0],['ally','Мира',1]]){
    body+='<div><h3><i class="pic p'+icon+'"></i>'+title+'<small>Ур. '+(run[name].level+1)+'</small></h3>';
    for(const [key,title,desc,pic] of options[name]){
      body+='<button class="choice" data-name="'+name+'" data-key="'+key+'"><i class="pic p'+pic+'"></i><span><b>'+title+'</b>'+desc+'</span></button>';
    }
    body+='</div>';
  }
  body+='</div><div class="sub">Впереди — '+rooms[run.order[run.index+1]].title.toLowerCase()+'. В пути Эрик вернёт до 25 здоровья и получит зелье, если есть место.</div><button id="next" class="primary" disabled>Сделайте выбор</button>';
  show('reward','Зал пройден',body,false);
  for(const btn of panel.querySelectorAll('.choice')){
    btn.onclick=()=>{
      const {name,key}=btn.dataset;
      chosen[name]=key;
      for(const other of btn.parentElement.querySelectorAll('button'))other.classList.toggle('selected',other===btn);
      if(chosen.hero && chosen.ally){$('#next').disabled=false;setText($('#next'),'В следующий зал');}
    };
  }
  $('#next').onclick=()=>{run.advance(chosen);closePanel();roomUI();sound('gate');};
}
function formatTime(seconds){
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
}
function finish(result){
  let record=0;
  try{
    record=Number(localStorage.getItem('blackSunRecord'))||0;
    if(result==='win' && (!record||run.elapsed<record)){
      record=run.elapsed;localStorage.setItem('blackSunRecord',String(record));
    }
  }catch{}
  show(result,result==='win'?'На свободе':'Вы пали',
    '<p>'+(result==='win'?'Ключ повернулся. За стеной тюрьмы мерцают огни города. Мира прячет лук под плащ. «Теперь найдём того, кто нас сюда бросил».':'За спиной сомкнулись ворота. В следующий раз стража пойдёт другим путём.')+'</p>'+
    '<div class="stats"><div>Зал<b>'+roman[run.index]+'</b></div><div>Враги убиты<b>'+run.kills+'</b></div><div>Парирования<b>'+run.parries+'</b></div><div>Время<b>'+formatTime(run.elapsed)+'</b></div></div>'+
    (record?'<p>Лучший побег за '+formatTime(record)+'</p>':'')+'<button class="primary" id="retry">Новый забег</button>',false);
  $('#retry').onclick=startRun;
}

$('#soundBtn').onclick=toggleSound;$('#fullBtn').onclick=toggleFull;
$('#controls').onclick=help;$('#equipment').onclick=()=>equipment('hero');
$('#hero').onclick=()=>equipment('hero');$('#ally').onclick=()=>equipment('ally');
$('#pauseBtn').onclick=pause;
window.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('pointerdown',e=>{
  if(!$('#soundBtn').contains(e.target))unlock();
  if(e.target.closest('button:not(.skill)'))sound('click');
},{capture:true});
function press(id,what){
  holds.set(id,what);
  taps[what]=true;
}
canvas.addEventListener('pointerdown',e=>{
  if(mode)return;
  const isTouch=e.pointerType==='touch';
  if(isTouch)e.preventDefault();
  if(isTouch && !document.body.classList.contains('touch'))document.body.classList.add('touch');
  if(isTouch && e.clientX<innerWidth*.58 && !stick){
    stick={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0};
    $('#stick').hidden=false;
    Object.assign($('#stick').style,{left:e.clientX+'px',top:e.clientY+'px'});
    $('#stick div').style.transform='none';
  } else {
    if(!isTouch)pointer={x:e.clientX,y:e.clientY};
    press(e.pointerId,e.button===2?'guard':'attack');
  }
  canvas.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove',e=>{
  if(mode)return;
  if(e.pointerId===stick?.id){
    const dx=e.clientX-stick.x,dy=e.clientY-stick.y;
    const r=Math.max(40,Math.hypot(dx,dy));
    stick.dx=dx/r;stick.dy=dy/r;
    $('#stick div').style.transform='translate('+stick.dx*36+'px,'+stick.dy*36+'px)';
    pointer=null;
  }else if(e.pointerType==='mouse' && e.target===canvas){
    pointer={x:e.clientX,y:e.clientY};
  }
});
function release(e){
  holds.delete(e.pointerId);
  if(e.pointerId===stick?.id){stick=null;$('#stick').hidden=true;}
}
window.addEventListener('pointerup',release);
window.addEventListener('pointercancel',release);
canvas.addEventListener('mousedown',e=>{
  if(e.button===0||e.button===2)press('mouse'+e.button,e.button===2?'guard':'attack');
});
window.addEventListener('mouseup',e=>{
  holds.delete('mouse'+e.button);
  for(const [id,what] of holds)if(what===(e.button===0?'attack':'guard') && !String(id).startsWith('skill'))holds.delete(id);
});
for(const [id,action] of [['strike','attack'],['guard','guard'],['dash','dodge'],['drink','drink']]){
  $('#'+id).onpointerdown=e=>{
    pointer=null;
    e.currentTarget.setPointerCapture(e.pointerId);
    press(e.pointerId,action);
  };
}
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  const k=e.code;
  if(k==='Tab'||k==='Space'||k==='F1'||k.startsWith('Arrow'))e.preventDefault();
  if(e.repeat)return;
  if(k==='KeyM'){toggleSound();if(mode==='pause')pause();return;}
  unlock();
  if(k==='KeyF'){toggleFull();return;}
  if(k==='Escape'||k==='KeyP'){back();return;}
  if(k==='KeyI'||k==='Tab'){
    if(mode==='equipment')back();
    else if(!mode||mode==='pause')equipment(equipTab);
    return;
  }
  if(k==='F1'||k==='KeyH'){
    if(mode==='help')back();else if(!mode||mode==='pause')help();
    return;
  }
  if(mode)return;
  keys.add(k);
  if(k==='KeyQ')taps.drink=true;
  if(k==='Space')taps.dodge=true;
  if(k==='KeyJ')taps.attack=true;
  if(k==='KeyK')taps.guard=true;
});
window.addEventListener('keyup',e=>keys.delete(e.code));
function loseFocus(){
  resetInput();
  if(!mode && run.awake)pause();
}
window.addEventListener('blur',loseFocus);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){loseFocus();music.pause();}
  else if(mix && !muted)unlock();
});
function readControls(){
  const held=action=>taps[action]||Array.from(holds.values()).includes(action);
  const key=(a,b)=>Number(keys.has(a)||keys.has(b));
  const guard=held('guard')||keys.has('KeyK'),attack=held('attack')||keys.has('KeyJ');
  let aim=null;
  if(pointer&&!keys.has('KeyJ')&&!keys.has('KeyK')){
    aim=worldPoint(pointer.x,pointer.y);
    // Hovering a torso should target its feet on the floor, especially in melee.
    const hovered=run.foes.filter(e=>Math.abs(aim.x-e.x)<51&&aim.y-e.y>-122&&aim.y-e.y<12);
    if(hovered.length)aim=closest({x:aim.x,y:aim.y+53},hovered);
    else if(distance(aim,run.hero)<45)aim=null;
  }
  const input={x:stick?.dx||key('KeyD','ArrowRight')-key('KeyA','ArrowLeft'),
    y:stick?.dy||key('KeyS','ArrowDown')-key('KeyW','ArrowUp'),
    attack,guard,aim,dodge:taps.dodge,drink:taps.drink};
  taps={};
  return input;
}
// Use small physics steps for reliable arc contacts, even on a slow GPU.
let last=0;
function frame(stamp){
  const dt=Math.min(.085,Math.max(0,(stamp-last)/1000));
  last=stamp;
  if(!mode){
    time+=dt; FX.update(dt);
    if(spoken>0 && (spoken-=dt)<=0)$('#speech').classList.remove('show');
    let left=dt;
    if(FX.freeze){
      left=Math.max(0,dt-FX.freeze);FX.freeze=Math.max(0,FX.freeze-dt);
    }
    while(left>.000001&&!mode){
      const step=Math.min(1/90,left),c=readControls();
      if(!run.awake && (c.x||c.y||c.attack||c.guard||c.dodge||c.drink)){
        say('<b>Мира</b>  ·  '+run.area.text,2.7);
      }
      run.update(step,c);
      left-=step;
    }
    render(run,time);hudUpdate();
  }
  requestAnimationFrame(frame);
}
window.addEventListener('resize',()=>{if(mode)render(run,time);});
startRun();requestAnimationFrame(frame);
