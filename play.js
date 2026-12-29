'use strict';
const $=q=>document.querySelector(q);
const hud=$('#hud'), shade=$('#shade'), panel=$('#panel'), music=$('#scoreMusic');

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
    case 'scene':openScene();break;
    case 'shrine':
      menuFrom='';
      if(n)showBlessings();else openShrine();
      break;
    case 'secret':
      sound('gate',a);
      if(run.map===n.from){
        const door=run.doors.find(d=>d.to===n.to);
        FX.wave(door,'#95ffed',163);FX.burst(door,'#bffff0',55,220,15);FX.shake=5;
        say('Камень поддался. Открыт тайный ход!',2.6);
      }else feed('Тайный ход · '+run.rooms[n.from].short,'#94f8ed');
      break;
    case 'spring':
      FX.burst(a,'#75f3e3',62,240,15);FX.wave(a,'#a7fafa',258);sound('potion');
      say('Источник исцелил вас. Максимум здоровья Эрика вырос на 20.',3);break;
    case 'vault':
      FX.burst(a,'#ffd56a',48,282,10);sound('level');say('Замок щёлкнул. Сокровища Варга ваши.',2.6);break;
    case 'gift':{
      const god=DEITIES[run.map];
      FX.wave(a,god.color,265);FX.burst(a,god.color,86,320,18);sound('bell');
      showMedals();
      say('<b>'+god.name+'</b> · Дар «'+GIFTS[n].name+'» принят',2.7);break;
    }
    case 'ward':
      sound('block',a);FX.wave(a,'#ffecb6',137);FX.burst(a,'#ffffca',22);FX.text(a,'Твердыня','#ffecb6');break;
    case 'blink':
      sound('heavy',a,.64);FX.wave(a,'#d7a2ff',192);FX.burst(a,'#dbbbff',46,290,7);break;
    case 'step': sound('step',a,.73);break;
    case 'drop': FX.burst(a,ratingColors[n.rarity],8,120,4);break;
    case 'collect':feed('+ '+shortName(n),ratingColors[n.rarity]);sound('click',a);break;
    case 'allyItem':feed('Мира · '+shortName(n),'#86d4d1');break;
    case 'talent':feed('Мира изучила «'+n[1]+'»','#86d4d1');sound('level');break;
    case 'clear':if(!run.hasKey)say('Путь свободен. Осмотрите добычу.',2);break;
    case 'key':say('Ключ у вас. Теперь можно выйти на свободу.',3);sound('bell');break;
    case 'travel':roomUI();sound('gate');break;
    case 'burn':FX.burst(a,'#fb5832',12);FX.text(a,n,'#ff9348');break;
    case 'hell':case 'light':{
      const color=name==='hell'?'#d335a9':'#fff7b2';
      FX.burst(a,color,26,310,39);FX.wave(a,color,n);break;
    }
    case 'bolt':run.bolt=n;run.boltTime=.14;FX.burst(n,'#ed6135',20);sound('bow',a);break;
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

    case 'potion':case 'dash':sound(name,a);break;

    case 'lose':case 'win':finish(name);sound(name);break;
  }
}
function setText(node,value){
  if(node.textContent!==String(value))node.textContent=String(value);
}
function feed(message,color='#ffe0a6'){
  const el=document.createElement('div');
  el.textContent=message;el.style.color=color;
  const list=$('#feed');list.prepend(el);
  if(list.children.length>4)list.lastElementChild.remove();
  setTimeout(()=>el.remove(),3600);
}
function roomUI(){
  FX.reset();FX.marks=run.marks;
  spoken=0;$('#speech').classList.remove('show');run.hover=null;run.boltTime=0;
  document.body.dataset.room=run.area.kind;
  setText($('h1'),run.area.title);
  setText($('#mapBtn b'),run.visited.size+' / '+run.roomCount);
  $('#world').getAnimations().forEach(a=>a.cancel());
  $('#world').animate([{opacity:.32},{opacity:1}],{duration:380});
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
  const near=run.nearest(),atBoss=run.map==='court'&&!run.hasKey;
  $('#boss').hidden=!atBoss;$('#quest').hidden=atBoss;
  const task=run.points.find(p=>!p.hidden);
  const local=task&&!run.resolved(run.map);
  $('#objective').disabled=!local;
  setText($('#quest strong span'),local?(DEITIES[run.map]?.title||SCENES[run.map]?.title||'Тайная комната'):'Побег из темницы');
  setText($('#objective'),local?pointLabel(task,run):run.hasKey?'Откройте ворота во дворе':run.visited.size===1?'Найдите выход из камеры':'Найдите Варга и ключ');
  for(const name of ['hero','ally'])setText($('#'+name+' b'),run[name].level);
  $('#hero .pic').classList.toggle('prisoner',!h.worn.helm);
  setText(count,'');
  $('#levelBtn').hidden=run.pending.length===0;
  $('#useBtn').hidden=!near;
  if(near)setText($('#useBtn span'),near.action?pointLabel(near,run):near.to?(run.rooms[near.to]?.short||'На свободу'):shortName(near.item));
  const wardIcon=$('#blessings .marble');
  if(wardIcon)wardIcon.style.opacity=h.ward>0?.31:1;
  run.showNames=keys.has('AltLeft')||keys.has('AltRight');
  run.hover=pointer?targetAt(worldPoint(pointer.x,pointer.y)):null;
  canvas.style.cursor=run.hover?'pointer':'crosshair';
  setText(potions,run.potions);
  energy.style.transform='scaleX('+h.energy/100+')';
  $('#strike').classList.toggle('active',!!h.swing);
  $('#guard').classList.toggle('active',h.block);
  dashBtn.style.setProperty('--cool',h.rolling/(h.perks.has('dash')?.46:.92));
  drinkBtn.style.setProperty('--cool',run.potions?0:1);
  if(atBoss){
    const boss=run.foes.find(e=>e.kind==='boss');
    $('#boss .bar i').style.transform='scaleX('+(boss?boss.hp/boss.max:0)+')';
  }
}
function startRun(){
  equipTab='hero';$('#feed').replaceChildren();
  run=new Run(event);showMedals();roomUI();closePanel();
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
  if(['shrine','scene','gifts'].includes(mode))closePanel();
  else if(mode==='equipment' || mode==='help'||mode==='map'||mode==='reward'){
    if(menuFrom==='pause')pause();
    else closePanel();
  }else if(mode==='pause'||mode==='confirm')closePanel();
  else if(!mode)pause();
}
function pause(){
  show('pause','Пауза','<div class="sub">'+run.area.title+' · '+formatTime(run.elapsed)+'</div>'+
    '<div class="menu"><button class="primary" id="resume">Продолжить</button><button id="bag">Снаряжение</button><button id="route">Карта тюрьмы</button>'+
    '<button id="guide">Управление</button><button id="audioSwitch">Звук '+(muted?'выключен':'включён')+'</button>'+
    '<button id="again">Новый забег</button></div>');
  $('#resume').onclick=closePanel;$('#guide').onclick=help;
  $('#bag').onclick=()=>equipment('hero');$('#route').onclick=atlas;
  $('#audioSwitch').onclick=()=>{toggleSound();pause();};
  $('#again').onclick=()=>{
    show('confirm','Начать заново?','<p>Улучшения текущего забега будут потеряны.</p><div class="menu"><button class="primary" id="yes">Новый забег</button><button id="no">Назад</button></div>');
    $('#yes').onclick=startRun;$('#no').onclick=pause;
  };
}
function help(){
  menuFrom=mode;
  show('help','Управление',
    '<p>Эрик очнулся в темнице. Мира уже вскрыла замок и стащила у дозорного лук. Выберите свой путь к Варгу и отберите ключ.</p>'+
    '<div class="instructions">'+[
      ['WASD · Стрелки','Бег. Мышь задаёт направление удара и блока.'],
      ['ЛКМ · J','Держите для серии из трёх ударов. Клавиша J нацеливает на ближайшего врага.'],
      ['ПКМ · K','Блок оружием или щитом. Заблокируйте удар в последний момент, чтобы оглушить врага. K выбирает цель.'],
      ['Пробел','Рывок в сторону движения. На мгновение вы неуязвимы. Расход выносливости — '+dashCost(run.hero)+'.'],
      ['Q','Выпить зелье и вернуть '+potionPower(run.hero)+' здоровья.'],
      ['I · Tab','Сменить экипировку и проверить улучшения.'],
      ['E · Щелчок','Войти в проход, осмотреть предмет или поговорить. Нажмите на метку, чтобы подойти.'],
      ['G','Дары богов. За побег можно принять по одному дару у каждого алтаря.'],
      ['Тайники','Ищите трещины с бирюзовыми искрами. Подойдите и нажмите E.'],
      ['M · Alt','Карта тюрьмы. Удерживайте Alt, чтобы увидеть добычу и трещины.'],
      ['U','Изучить талант Эрика. Мира развивается сама.'],
      ['Esc · N · F','Пауза, звук и полный экран.']
    ].map(([label,txt])=>'<div><b>'+label+'</b><span>'+txt+'</span></div>').join('')+
    '</div><p>Золотая полоса показывает запас выносливости. Мира стреляет сама. Если она падёт, она вернётся через 9 секунд.</p>'+
    '<p>На сенсорном экране ведите пальцем слева для бега. Кнопки справа выбирают цель автоматически.</p><button id="understood" class="primary">Понятно</button>');
  $('#understood').onclick=back;
}
function equipment(tab){
  menuFrom=mode;run.goal=null;inventoryView(tab);
}
function createModel(a){
  const m=createActor(a.kind,0,0);
  m.dir=a.kind==='hero'?.94:.48;m.gear=a.gear;
  return m;
}
function reward(){
  if(!run.pending.length){say(LEVEL_AT[run.hero.level-1]?'До следующего таланта осталось врагов · '+(LEVEL_AT[run.hero.level-1]-run.kills):'Достигнут максимальный уровень');return;}
  menuFrom=mode;
  const body=run.offers().map(([id,title,desc,pic])=>
    '<button class="choice" data-key="'+id+'"><i class="pic p'+pic+'"></i><span><b>'+title+'</b>'+desc+'</span></button>').join('');
  show('reward','Талант Эрика','<p>Уровень '+run.pending[0]+' · Выберите одно улучшение</p><div class="talent-list">'+body+'</div>');
  for(const btn of panel.querySelectorAll('.choice')){
    btn.onclick=()=>{
      if(run.learn(btn.dataset.key)){
        sound('level');closePanel();
        if(run.pending.length)reward();
      }
    };
  }
}
function atlas(){
  menuFrom=mode;
  const rooms=run.rooms;
  let paths='',nodes='';
  for(const name of run.discovered){
    const room=rooms[name],[x,y]=room.pos;
    const here=name===run.map,seen=run.visited.has(name),done=run.resolved(name);
    for(const to in room.doors){
      if(!rooms[to]||!run.passageOpen(name,to))continue;
      const secret=rooms[to].kind==='secret';
      if(!secret&&(!seen||rooms[name].kind==='secret'||(run.visited.has(to)&&to<name)))continue;
      const [x2,y2]=rooms[to].pos;
      paths+='<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" class="'+(secret?'hidden-path':run.visited.has(to)?'known':'')+'"/>';
    }
    const god=DEITIES[name];
    const label=seen?room.short:god?'Алтарь':room.kind==='secret'?'Тайник':room.kind==='scene'?'Событие':'?';
    const el='<span class="pin"></span><span class="room-name">'+label+'</span>';
    const isNext=!!run.area.doors[name];
    const cn='place '+(here?'here':seen?'seen':'unknown')+(done?' done':'')+(isNext?' adjacent':'')+' '+room.kind;
    const attr='class="'+cn+'" style="--hue:'+(god?.color||'#88eae1')+';left:'+x+'%;top:'+y+'%"';
    nodes+=isNext?'<button '+attr+' data-to="'+name+'">'+el+'</button>':'<div '+attr+'>'+el+'</div>';
  }
  const current=run.states[run.map];
  const note=current.sceneResult||(current.gift?'Принят дар «'+GIFTS[current.gift].name+'». '+GIFTS[current.gift].benefit:journal[run.map]);
  const secrets=run.locks.filter(s=>s.open).length;
  show('map','Карта тюрьмы','<div class="sub"><span>Залы '+run.visited.size+' / '+run.roomCount+
    '</span><span>Тайники '+secrets+' / 2</span><span>Дары '+run.hero.gifts.length+' / 3</span></div>'+
    '<div id="dungeon"><svg preserveAspectRatio="none" viewBox="0 0 100 100">'+paths+'</svg>'+nodes+'</div>'+
    '<div class="map-key"><b>◆ Вы здесь</b> <span>◆ Завершено</span> <em>◇ Не завершено</em> <i>? Неизвестно</i></div>'+
    '<p>Нажмите на соседний зал, чтобы дойти до него. Движение отменит маршрут.</p>'+
    '<p class="note"><b>'+run.area.title+' · </b>'+note+'</p>');
  for(const btn of panel.querySelectorAll('[data-to]'))btn.onclick=()=>{
    closePanel();
    run.goal=run.doors.find(d=>d.to===btn.dataset.to);
  };
}
function formatTime(seconds){
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
}
function finish(result){
  let record=0;
  try{
    record=Number(localStorage.getItem('blackSunEscape2'))||0;
    if(result==='win' && (!record||run.elapsed<record)){
      record=run.elapsed;localStorage.setItem('blackSunEscape2',String(record));
    }
  }catch{}
  show(result,result==='win'?'На свободе':'Вы пали',
    '<p>'+(result==='win'?'Ключ повернулся. За стеной тюрьмы мерцают огни города. Мира прячет лук под плащ. «Теперь найдём того, кто нас сюда бросил».':'За спиной сомкнулись ворота. В следующий раз стража пойдёт другим путём.')+'</p>'+
    '<div class="stats"><div>Открыто<b>'+run.visited.size+'/'+run.roomCount+'</b></div><div>Враги убиты<b>'+run.kills+'</b></div><div>Парирования<b>'+run.parries+'</b></div><div>Время<b>'+formatTime(run.elapsed)+'</b></div></div>'+
    '<p>Найдено тайников · '+run.locks.filter(s=>s.open).length+' из 2'+(run.hero.gifts.length?'<br>Дары · '+run.hero.gifts.map(id=>GIFTS[id].name).join(', '):'')+'</p>'+
    (record?'<p>Лучший побег за '+formatTime(record)+'</p>':'')+'<button class="primary" id="retry">Новый забег</button>',false);
  $('#retry').onclick=startRun;
}

$('#soundBtn').onclick=toggleSound;$('#fullBtn').onclick=toggleFull;
$('#controls').onclick=help;$('#equipment').onclick=()=>equipment('hero');
$('#hero').onclick=()=>equipment('hero');$('#ally').onclick=()=>equipment('ally');
$('#pauseBtn').onclick=pause;
$('#blessings').onclick=showBlessings;$('#levelBtn').onclick=reward;$('#mapBtn').onclick=atlas;
$('#objective').onclick=()=>{run.goal=run.points.find(p=>!p.hidden)||null;};
$('#useBtn').onclick=()=>{taps.use=true;};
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
  const target=targetAt(worldPoint(e.clientX,e.clientY));
  if(e.button===0 && target){
    e.preventDefault();run.goal=target;
    pointer=null;return;
  }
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
  if(e.code==='AltLeft'||e.code==='AltRight'){e.preventDefault();keys.add(e.code);return;}
  if(e.ctrlKey||e.metaKey)return;
  const k=e.code;
  if(k==='Tab'||k==='Space'||k==='F1'||k.startsWith('Arrow'))e.preventDefault();
  if(e.repeat)return;
  if(k==='KeyN'){toggleSound();if(mode==='pause')pause();return;}
  unlock();
  if(k==='KeyF'){toggleFull();return;}
  if(k==='KeyG'){
    if(mode==='gifts')back();else if(!mode)showBlessings();
    return;
  }
  if(k==='KeyM'){
    if(mode==='map')back();else if(!mode||mode==='pause')atlas();
    return;
  }
  if(k==='KeyU'){
    if(mode==='reward')back();else if(!mode)reward();
    return;
  }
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
  if(k==='KeyE')taps.use=true;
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
    attack,guard,aim,dodge:taps.dodge,drink:taps.drink,use:taps.use};
  taps={};
  return input;
}
// Use small physics steps for reliable arc contacts, even on a slow GPU.
let last=0;
function frame(stamp){
  const dt=Math.min(.085,Math.max(0,(stamp-last)/1000));
  last=stamp;
  if(!mode){
    time+=dt; FX.update(dt);if(run.boltTime>0)run.boltTime-=dt;
    if(spoken>0 && (spoken-=dt)<=0)$('#speech').classList.remove('show');
    let left=dt;
    if(FX.freeze){
      left=Math.max(0,dt-FX.freeze);FX.freeze=Math.max(0,FX.freeze-dt);
    }
    while(left>.000001&&!mode){
      const step=Math.min(1/90,left),c=readControls();
      if(!run.awake && run.fresh && (run.goal||c.x||c.y||c.attack||c.guard||c.dodge||c.drink)){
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

function giftColor(id){return Object.values(DEITIES).find(g=>g.gifts.includes(id)).color;}
function showMedals(){
  const marks=$('#blessings');
  marks.hidden=!run.hero.gifts.length;
  marks.innerHTML=run.hero.gifts.map(id=>'<i class="'+id+'" style="color:'+giftColor(id)+'">'+
    giftEmblem(id).replaceAll('inlay-','medal-')+'</i>').join('');
}
function showBlessings(){
  let list='';
  for(const [key,god] of Object.entries(DEITIES)){
    const id=run.states[key]?.gift, gift=GIFTS[id];
    list+='<section style="--hue:'+god.color+'"><div>'+
      (id?giftEmblem(id):'<svg viewBox="0 0 24 24"><use href="#sun"/></svg>')+
      '</div><div><h3>'+god.name+' · '+(gift?gift.name:god.title)+'</h3>'+
      (gift?'<p>'+gift.benefit+'</p><p class="price">'+gift.cost+'</p>':
        '<p>'+(run.visited.has(key)?'Алтарь ждёт вашей молитвы.':'Найдите алтарь в тюрьме.')+'</p>')+
      '</div></section>';
  }
  show('gifts','Дары богов','<p>Каждому божеству можно помолиться один раз за побег.</p>'+list+
    '<p>На карте ищите алтари. Бирюзовые искры в камне укажут на тайный ход.</p>'+
    '<button id="gifts-close" class="primary">Вернуться</button>');
  $('#gifts-close').onclick=closePanel;
}
