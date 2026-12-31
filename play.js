'use strict';
const $=q=>document.querySelector(q);
const hud=$('#hud'), shade=$('#shade'), panel=$('#panel');

let run,mode='',time=0,spoken=0,equipTab='hero',menuFrom='';
let mix,playSound,score,muted=false;
const keys=new Set(),holds=new Map();
let stick=null,pointer=null,taps={};
const usingTouch=matchMedia('(pointer:coarse)').matches;
if(usingTouch)document.body.classList.add('touch');
function unlock(){
  if(muted)return;
  if(!mix&&!unlock.disabled){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(Context)try{
      mix=new Context();
      const output=mix.createGain();output.gain.value=.59;output.connect(mix.destination);
      playSound=makeSfx(mix,output);
    }catch(err){
      unlock.disabled=true;Reports.record('audioError',{message:String(err.message)});
    }
  }
  if(mix?.state==='suspended')mix.resume().catch(()=>{});
  if(!score){
    const files=Object.fromEntries(Array.from(document.querySelectorAll('audio[data-music]'),el=>[el.dataset.music,el]));
    score=makeScore(mix,files,!!mode,err=>Reports.record('audioError',{message:String(err.message)}),run.chapter);
  }
  score.mute(false);
}
function sound(name,actor,vol=1){
  if(playSound&&!muted){
    try{playSound(name,Number.isFinite(actor?.x)?clamp((actor.x-run.hero.x)/900,-.82,.82):0,vol);}
    catch(err){playSound=null;Reports.record('audioError',{message:String(err.message)});}
  }
}
function silence(){
  score?.mute(true);mix?.suspend().catch(()=>{});
}
function toggleSound(){
  muted=!muted;
  $('#soundBtn use').setAttribute('href',muted?'#mute':'#sound');
  $('#soundBtn').setAttribute('aria-label',muted?'Включить звук':'Выключить звук');
  $('#soundBtn').setAttribute('aria-pressed',String(muted));
  if(muted){silence();}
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
  Reports.event(name,a,n);
  const hero=a===run.hero;
  switch(name){
    case 'wave':
      if(a.kind==='boss'){say(a.name,2.4);sound('bell',a);}
      else sound('gate',a,.48);
      break;
    case 'land':FX.burst(a,'#ffb35a',26,168,0);sound('heavy',a,.52);break;
    case 'cleave':
      FX.shake=8;sound('heavy',a);
      for(let d=78;d<a.reach;d+=40){
        const p={x:a.x+Math.cos(a.dir)*d,y:a.y+Math.sin(a.dir)*d*ISO};
        if(run.terrain.ray(a,p))break;
        FX.burst(p,'#ff7339',10,175,10);
      }
      break;
    case 'smith':sound('heavy',a);FX.burst(a,'#ffb55d',28,175,10);break;
    case 'brand':FX.wave(a,'#df80ff',127);sound('bell',a,.48);break;
    case 'arenaBreak':sound('level',a);arenaBreak();Reports.save('arena');break;
    case 'inquisition':
      score?.reset(run.chapter);FX.reset();FX.marks=run.marks;$('#feed').replaceChildren();roomUI();showMedals();
      Reports.save('chapter');
      show('chapter','Застенки инквизиции','<div class="sub">Глава III · Под алтарём</div>'+
        '<p>Печать Мафусаила раскололась. Под алтарём открылась лестница. На нижней ступени лежат две пары кандалов.</p>'+
        '<p>Друг примеряет маленькие к запястью. «Мой размер. А ведь я никому не говорила, что приду».</p>'+
        '<div class="menu"><button class="primary" id="enter-tribunal">Спуститься</button></div>',false);
      $('#enter-tribunal').onclick=closePanel;sound('gate');break;
    case 'wingGuard':{
      const p={x:a.x-38*Math.cos(a.dir),y:a.y-38*Math.sin(a.dir)*ISO};
      FX.burst(p,'#c7e1ff',17,227,71);sound('block',a,.72);break;
    }
    case 'gut':
      FX.mark(a);FX.burst(a,'#931d1e',26,136,68);FX.text(a,'Вспорот живот','#ffc0a6',20);
      sound('hit',a);break;
    case 'breakout':resetInput();sound('gate',a);break;
    case 'snap':sound('heavy',a);FX.shake=6;FX.burst(a,'#f1cb85',23,265,87);break;
    case 'knife':sound('sword',a,.8);break;
    case 'execute':FX.mark(a);FX.burst(a,'#c43420',29,265,77);FX.shake=5;sound('death',a);break;
    case 'accuse':resetInput();break;
    case 'skin':case 'portal':
      resetInput();FX.words.length=0;FX.mark(a);sound(name==='skin'?'death':'bell',a);
      FX.burst(a,name==='skin'?'#911c11':'#ffb96a',46,177,73);break;
    case 'breach':FX.shake=6;sound('heavy',a);FX.burst(a,a.phase===2?'#b32c17':'#ff7925',39,214,78);break;
    case 'manifest':
      resetInput();FX.wave(a,n===3?'#ff771f':'#a33624',214);sound('heavy',a,.7);
      say(['','I · Нож','II · Когти и клыки','III · Огненный меч'][n],1.7);break;
    case 'exorcism':
      feed('Одержимый · Похвала +'+n,'#ffd98f');FX.wave(a,'#ffd97e',330);sound('bell',a);
      say('В камере остались одни цепи.',2.4);break;
    case 'temple':
      score?.reset(run.chapter);FX.reset();FX.marks=run.marks;$('#feed').replaceChildren();roomUI();showMedals();
      Reports.save('chapter');
      show('chapter','Тёмный храм','<div class="sub">Глава II · За стенами тюрьмы</div>'+
        '<p>По свежему снегу к храму ведёт одна цепочка следов. Друг ступает рядом, но под её ногами снег не проминается.</p>'+
        '<p>«Слышишь? Это Мафусаил звонит по нас. Пойдём, пока он не взял последнюю ноту».</p>'+
        '<div class="menu"><button class="primary" id="enter-temple">Войти в притвор</button></div>',false);
      $('#enter-temple').onclick=closePanel;sound('bell');break;
    case 'hoof':FX.burst(a,'#ff912e',7,94,5);break;
    case 'flash':FX.flash=.37;FX.wave(a,'#ffedac',n);FX.burst(a,'#fff5cd',48,335,15);sound('bell',a,.62);break;
    case 'chant':FX.thread={from:a,to:n,life:.45};sound('bell',a,.38);break;
    case 'sermon':say('Мафусаил · Суд над отступниками',1.25);sound('bell',a);break;
    case 'seal':FX.burst(a,'#cd95ff',36,285,5);FX.wave(a,'#dca4ff',119);sound('heavy',a);break;
    case 'recycleAll':feed('Утилизировано · '+n.count+'   Похвала +'+n.gain);sound('click');break;
    case 'scene':openScene();break;
    case 'ironBind':
      showMedals();hudUpdate();sound('gate',a);
      ironOrigin=mode==='equipment'?menuFrom:mode;
      queueMicrotask(()=>{if(run.hero===a&&ironCore(a))ironBindDialog();});
      break;
    case 'ironGrow':
      showMedals();feed('Печать +'+n.rank+' · '+n.ability,'#eaa389');sound('heavy',a,.64);break;
    case 'ironPulse':
      FX.wave(a,'#df7661',n);FX.burst(a,'#ffb986',18,178,10);sound('heavy',a,.34);break;
    case 'shrine':
      if(ironCore(run.hero)){say('Боги отвернулись от чёрного доспеха.');break;}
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
      say('Источник исцелил вас. Максимум здоровья Узника вырос на 20.',3);break;
    case 'vault':
      FX.burst(a,'#ffd56a',48,282,10);sound('level');say(run.temple?'Ризница открыта. Заберите реликвии.':'Замок щёлкнул. Сокровища Риордана ваши.',2.6);break;
    case 'gift':{
      const god=DEITIES[run.arena?.god||run.map];
      FX.wave(a,god.color,265);FX.burst(a,god.color,86,320,18);score?.accent('gift');
      showMedals();
      say('<b>'+god.name+'</b> · Дар «'+GIFTS[n].name+'» принят',2.7);break;
    }
    case 'ward':
      sound('block',a);FX.wave(a,'#ffecb6',137);FX.burst(a,'#ffffca',22);FX.text(a,'Твердыня','#ffecb6');break;
    case 'blink':
      sound('heavy',a,.64);FX.wave(a,'#d7a2ff',192);FX.burst(a,'#dbbbff',46,290,7);break;
    case 'step': sound('step',a,a.worn.boots?.56:.49);break;
    case 'drop':
      FX.burst(a,ratingColors[n.rarity],8,120,4);
      if(n.iron&&a.auto)feed('На полу · '+n.name,'#ffb586');
      break;
    case 'collect':feed('+ '+shortName(n),ratingColors[n.rarity]);sound('click',a);break;
    case 'allyItem':feed('Друг · '+shortName(n),'#86d4d1');break;
    case 'talent':feed('Друг изучила «'+n[1]+'»','#86d4d1');score?.accent('level');break;
    case 'clear':if(!run.hasKey&&!(run.inquisition&&run.map==='vault'))say('Путь свободен. Осмотрите добычу.',2);break;
    case 'key':say(run.inquisition?'Ключ Палача у вас. Откройте ворота за эшафотом.':run.temple?'Печать у вас. Откройте двери за алтарём.':'Ключ у вас. Откройте ворота во дворе казней.',3);sound('bell');break;
    case 'travel':roomUI();if(n&&!(run.inquisition&&run.map==='vault'))say('<b>Друг</b> · '+run.area.text,2.7);break;
    case 'gate':sound('gate',a);break;
    case 'recycle':feed('Похвала +'+run.recycleValue(n),'#f1cb87');sound('click',a);break;
    case 'bless':feed(n.temper?'Закалка · '+IRON_TEMPER[n.slot].name+' '+n.temper+'/3':'Благословение · '+shortName(n),'#ffe0a6');sound('bell',a,.68);break;
    case 'transform':
      showMedals();feed(DEITIES[n].side+' '+a.devotion[n]+' · '+MUTATIONS[n][a.devotion[n]-1],DEITIES[n].color);
      FX.wave(a,DEITIES[n].color,146);break;
    case 'bleed':case 'arc':
      FX.text(a,n,name==='arc'?'#d7eaff':'#f69784',19);
      FX.burst(a,name==='arc'?'#bbceff':'#ac2420',6,80);break;
    case 'lightning':run.arcFrom=a;run.arcEnd=n;run.arcUntil=time+.17;sound('bow',a,.52);break;
    case 'radiance':FX.wave(a,'#ffe7a4',180);FX.burst(run.ally,'#ffecb8',14);break;
    case 'pyre':FX.wave(a,'#f66034',n);FX.burst(a,'#fb9149',40,310,18);break;
    case 'swallow':FX.wave(a,'#ca85fa',53);FX.burst(a,'#d7adff',12,145,50);break;
    case 'sever':{
      FX.sever(a,n,dir);FX.freeze=.065;
      const foe=a.name||({guard:'Стражник',brute:'Громила',archer:'Лучник'})[a.kind]||'Противник';
      feed(foe+' · '+({1:'Нет левой руки',2:'Нет правой руки',4:'Нет левой ноги',8:'Нет правой ноги'})[n],'#ffb093');
      sound('heavy',a,.64);break;
    }
    case 'injury':
      FX.text({...a,y:a.y-39},({slow:'Хромота',fatigue:'Слабость',dazed:'Смятение',stun:'Оглушение'})[n],'#f4dbb1',21);break;
    case 'smash':FX.burst(a,'#cb914a',26,211,42);sound('heavy',a);break;
    case 'impact':FX.burst(a,'#f1bc72',7,94,50);sound('block',a,.4);break;
    case 'burn':FX.burst(a,'#fb5832',12);FX.text(a,n,'#ff9348');break;
    case 'hell':case 'light':{
      const color=name==='hell'?'#d335a9':'#fff7b2';
      FX.burst(a,color,26,310,39);FX.wave(a,color,n);break;
    }
    case 'bolt':run.bolt=n;run.boltTime=.14;FX.burst(n,'#ed6135',20);sound('bow',a);break;
    case 'warn':break;
    case 'brace':FX.burst(a,'#c7deeb',8,130);sound('block',a,.64);break;
    case 'interrupt':FX.text({...a,y:a.y-39},'Удар сорван','#ffa064',22);break;
    case 'bow':sound('bow',a,.79);break;
    case 'sword':case 'heavy':sound(name,a,hero?1:.66);break;
    case 'death':if(ironCore(run.hero))FX.text(a,'+1 похвала','#e9bb86',16);FX.burst(a,'#aa3926',24);FX.burst(a,'#ffbc5f',10,149);FX.mark(a);sound('death',a);break;
    case 'hit':case 'arrow':case 'toxin':case 'hurt':case 'fire':
      if(name==='fire'&&!n){FX.wave(a,'#ff6c17',145);FX.burst(a,'#ff9025',78,390,1);sound('heavy',a);break;}
      if(name==='hurt'){FX.red=.64;FX.shake=5;}
      else if(name==='hit'){FX.freeze=Math.max(FX.freeze,.038);FX.shake=Math.max(FX.shake,3.8);}
      FX.text(a,(hero?'−':'')+n,hero?'#ff7b5b':name==='arrow'?'#96efec':name==='toxin'?'#aaf27f':'#ffe6b7',n>37?32:23);
      FX.burst(a,name==='arrow'?'#9dfbff':'#ffb04b',12);
      if(name!=='toxin')sound(name==='fire'?'hit':name,a);
      break;
    case 'blast':FX.wave(a,'#fd9525',150);FX.burst(a,'#ff8b38',18);break;
    case 'shock':FX.shake=6;FX.wave(a,'#ff6333',258);break;
    case 'block':case 'parry':{
      const duration=name==='parry'?.24:.15;
      FX.clash={perfect:name==='parry',life:duration,duration};
      FX.text(a,name==='parry'?'Парирование':'Блок',name==='parry'?'#b8ffff':'#ffdb94',21);
      if(name==='parry')FX.freeze=.08;
      sound(name,a);break;
    }
    case 'heal':FX.text(a,'+'+n,'#83ec9d');FX.burst(a,'#89df93',16,150);break;
    case 'down':say('Друг ранена. Она вернётся в бой через 9 секунд.');break;
    case 'rage':say(a.phase===3?'Краснорогий · Пекло':a.order==='executioner'?'Палач · Последний приговор':a.order==='bishop'?'Мафусаил · Последняя проповедь':'Ярость Риордана');sound('bell');break;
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
  spoken=0;$('#speech').classList.remove('show');run.hover=null;run.boltTime=0;
  document.body.classList.toggle('temple',run.temple);
  document.body.classList.toggle('arena',!!run.arena);
  setText($('#mapBtn span'),run.arena?'Путь':'Карта');
  $('#mapBtn').ariaLabel=run.arena?'Уровни арены':'Карта';
  setText($('#chapter'),run.inquisition?'III · ИНКВИЗИЦИЯ':run.temple?'II · ТЁМНЫЙ ХРАМ':'I · ЧЁРНОЕ СОЛНЦЕ');
  setText($('#boss>span'),run.inquisition?'Палач':run.temple?'Епископ Мафусаил':'Тюремщик Риордан');
  document.body.dataset.room=run.area.kind;
  setText($('h1'),run.inHall?(run.inquisition?'Переход застенков':run.temple?'Крытая галерея':'Тюремный ход'):run.area.title);
  setText($('#mapBtn b'),run.visited.size+' / '+run.roomCount);
  hudUpdate();
}
const hpBars=['hero','ally'].map(id=>[$('#'+id+' .bar i'),$('#'+id+' .bar b')]);
const energy=$('#energy i'),count=$('#score'),potions=$('#drink b'),dashBtn=$('#dash'),drinkBtn=$('#drink');
const strikeBtn=$('#strike'),guardBtn=$('#guard'),sequence=$('#sequence'),stamina=$('#stamina');
function actionIcon(btn,item){
  const id=item?.id||'';
  if(btn.dataset.item===id&&btn.temper===(item?.temper||0))return;
  btn.temper=item?.temper||0;
  btn.dataset.item=id;
  const c=btn.querySelector('canvas');
  c.hidden=!id;
  if(!id)return;
  const ctx=c.getContext('2d');
  ctx.setTransform(2,0,0,2,64,64);ctx.clearRect(-32,-32,64,64);
  drawLootIcon(ctx,item);
}
function combatHud(h){
  const next=h.swing?nextWeapon(h,h.combo):nextWeapon(h);
  const shield=h.worn.off?.shield?h.worn.off:null;
  const reply=h.counter>0,combo=h.chain?h.combo+1:0;
  const tired=h.energy<swingCost(h);
  actionIcon(strikeBtn,next);
  actionIcon(guardBtn,shield);
  setText(stamina,Math.floor(h.energy));
  stamina.classList.toggle('low',tired);
  strikeBtn.classList.toggle('active',!!h.swing);
  strikeBtn.classList.toggle('reply',reply);
  guardBtn.classList.toggle('active',h.block);
  guardBtn.classList.toggle('perfect',!!(h.block&&h.parry));
  const cost=dashCost(h);
  const tip=(btn,s)=>{if(btn.dataset.tip!==s){btn.dataset.tip=s;btn.ariaLabel=s;}};
  tip(strikeBtn,(next.name||'Кулак')+' · '+(reply?'Ответный удар':'Удар')+' −'+swingCost(h));
  tip(guardBtn,'Блок −'+h.stats.block+' · Парирование '+Math.round(1000*parryTime(h))+' мс');
  tip(dashBtn,'Рывок · Нужно '+cost);
  tip(drinkBtn,'Лечение +'+potionPower(h));
  // Guard cooldown only suppresses a new parry. A normal block still works.
  guardBtn.style.setProperty('--lock',h.break?1:h.guardCD&&!h.parry?h.guardCD/GUARD_DELAY:0);
  strikeBtn.style.setProperty('--cool',tired||h.break?1:h.cd?Math.min(1,h.cd/(h.duration||1)):0);
  dashBtn.style.setProperty('--cool',h.energy<cost?1:h.rolling/dashDelay(h));
  drinkBtn.style.setProperty('--cool',run.potions?0:1);
  sequence.hidden=!combo&&!reply&&!h.break;
  if(!sequence.hidden){
    const heavy=combo===2&&!h.swing;
    const label=h.break?'Срыв стойки':reply?'Ответный удар':heavy?'Сильный удар':next.name?shortName(next):'Кулак';
    setText(sequence.lastElementChild,label);
    const left=reply?h.counter/COUNTER_TIME:Math.min(1,h.chain/.52);
    sequence.style.setProperty('--time',left);
    sequence.classList.toggle('reply',reply);
    sequence.classList.toggle('broken',!!h.break);
    for(let i=0;i<3;i++)sequence.children[i].classList.toggle('lit',combo>i);
  }
}
function bossHud(boss){
  const node=$('#boss'),bar=$('#boss .bar i'),lights=$('#votives');
  bar.style.transform='scaleX('+(boss?boss.hp/boss.max:0)+')';
  node.classList.toggle('rage',!!boss?.rage);
  setText($('#boss-health'),boss?Math.ceil(boss.hp*100/boss.max)+'%':'');
  const seals=run.hazards.filter(f=>f.candle!==undefined);
  lights.hidden=!seals.length||boss?.order!=='bishop';
  if(lights.hidden)return;
  if(!lights.childElementCount)lights.innerHTML='<i></i>'.repeat(5);
  const wide=seals.some(s=>Math.abs(s.candle)===2);
  for(let i=-2;i<=2;i++){
    const wick=lights.children[i+2];
    wick.hidden=!wide&&Math.abs(i)===2;
    wick.classList.toggle('lit',seals.some(f=>f.candle===i));
  }
}
function campaignHud(){
  const task=run.points.find(p=>!p.hidden&&p.room===run.map&&!run.inHall);
  const local=task&&!run.resolved(run.map);
  $('#objective').disabled=!local;
  setText($('#quest strong span'),local?(DEITIES[run.map]?.title||chapterScenes(run)[run.map]?.title||'Тайная комната'):(run.inquisition?'Ключ Палача':run.temple?'Печать епископа':'Побег из темницы'));
  const ahead=run.inHall&&run.link&&run.rooms[run.link.a===run.map?run.link.b:run.link.a];
  setText($('#objective'),ahead?'Проход · '+ahead.short:local?pointLabel(task,run):run.inquisition?(run.hasKey?'Откройте ворота за эшафотом':'Найдите Палача'):run.temple?(run.hasKey?'Откройте двери алтаря':'Найдите Мафусаила'):run.hasKey?'Откройте ворота во дворе':run.visited.size===1?'Найдите выход из камеры':'Найдите Риордана');
}
function hudUpdate(){
  const h=run.hero,a=run.ally;
  [h,a].forEach((u,i)=>{
    const [bar,label]=hpBars[i];
    bar.style.transform='scaleX('+u.hp/u.max+')';
    setText(label,u.hp||u===h?u.hp+' / '+u.max:'Вернётся через '+Math.ceil(u.revive)+' с');
  });
  cinematicHud(run.cut);
  const near=run.nearest();
  const boss=run.foes.find(e=>e.kind==='boss'&&e.hp>0&&(run.arena||e.home===run.map||
      e.alert&&distance(e,h)<1000&&!run.terrain.ray(e,h)));
  const atBoss=!!boss;
  $('#arena-shortcut').hidden=!!run.arena||run.awake;
  $('#arena-return').hidden=run.arena?.phase!=='rest';
  $('#boss').hidden=!atBoss;$('#quest').hidden=atBoss;
  if(run.arena)arenaHud();
  else campaignHud();
  for(const name of ['hero','ally'])setText($('#'+name+' b'),run[name].level);
  paintParty();
  setText(count,'');
  $('#levelBtn').hidden=run.pending.length===0;
  $('#useBtn').hidden=!near;
  if(near)setText($('#useBtn span'),near.action?pointLabel(near,run):near.to?gateName(near):shortName(near.item));
  const wardIcon=$('#blessings .ward-mark');
  if(wardIcon)wardIcon.style.opacity=h.ward>0?.31:1;
  run.showNames=keys.has('AltLeft')||keys.has('AltRight');
  run.hover=pointer?targetAt(worldPoint(pointer.x,pointer.y)):null;
  canvas.style.cursor=run.hover?'pointer':'crosshair';
  setText(potions,run.potions);
  energy.style.transform='scaleX('+h.energy/100+')';
  combatHud(h);
  if(atBoss){
    const phase=boss.phase?['','I · Нож','II · Клыки','III · Демон'][boss.phase]:null;
    setText($('#boss>span'),phase?'Одержимый · '+phase:boss.name);
    bossHud(boss);
  }
}
function startRun(chapter=1,withIrr=false){
  installRun(chapter==='arena'?new ArenaRun(event):chapter===3?Run.inquisitionStart(event,undefined,!withIrr):chapter===2?Run.templeStart(event,undefined,withIrr):new Run(event));
}
function installRun(game){
  equipTab='hero';$('#feed').replaceChildren();
  run=game;
  score?.reset(run.chapter);Reports.begin();FX.reset();FX.marks=run.marks;
  showMedals();roomUI();closePanel();
}
function resetInput(){
  keys.clear();holds.clear();taps={};pointer=null;stick=null;$('#stick').hidden=true;
}
function closePanel(){
  mode='';resetInput();shade.hidden=true;panel.innerHTML='';score?.menu(false);
}
const crest='<div class="ornament"><svg><use href="#wing"/></svg><svg class="sun"><use href="#sun"/></svg><svg><use href="#wing"/></svg></div>';
const closeBtn='<button class="tool close" aria-label="Закрыть"><svg><use href="#cross"/></svg></button>';
function show(type,title,content,closable=true){
  resetInput();mode=type;score?.menu(true);shade.hidden=false;
  panel.className=type;
  panel.innerHTML=(closable?closeBtn:'')+crest+'<h2>'+title+'</h2>'+content;
  panel.scrollTop=0;
  if(closable)panel.querySelector('.close').onclick=back;
}
function back(){
  if(mode==='bestiary'){pause();return;}
  if(mode==='lore'){
    if(menuFrom==='pause')pause();
    else if(menuFrom==='ironBind')ironBindDialog();
    else if(menuFrom==='iron')ironScreen();
    else closePanel();
    return;
  }
  if(mode==='ironBind'||mode==='iron'){
    if(mode==='ironBind'||ironFromBag){menuFrom=ironOrigin;inventoryView('hero');}
    else if(ironOrigin==='arenaPrize')arenaBreak();
    else if(ironOrigin==='pause')pause();
    else closePanel();
    return;
  }
  if(mode==='arenaPrize'){closePanel();return;}
  if(mode==='arenaIntro'||mode==='arenaPath'){if(menuFrom==='pause')pause();else closePanel();return;}
  if(run.arena?.phase==='rest'&&(mode==='shrine'||menuFrom==='arenaPrize'&&['equipment','reward'].includes(mode))){arenaBreak();return;}
  if(mode==='report'){pause();return;}
  if(['shrine','scene','gifts','chapter'].includes(mode))closePanel();
  else if(mode==='equipment' || mode==='help'||mode==='map'||mode==='reward'){
    if(menuFrom==='pause')pause();
    else closePanel();
  }else if(mode==='pause'||mode==='confirm')closePanel();
  else if(!mode)pause();
}
function pause(){
  Reports.save('pause');
  show('pause','Пауза','<div class="sub">'+run.area.title+' · '+formatTime(run.elapsed)+'</div>'+
    '<div class="menu"><button class="primary" id="resume">Продолжить</button><button id="bag">Снаряжение</button><button id="route">'+(run.arena?'Уровни арены':'Карта уровня')+'</button>'+
    '<button id="guide">Управление</button><button id="audioSwitch">Звук '+(muted?'выключен':'включён')+'</button>'+
    '<button id="lore-open">Двое в железе · Летопись</button><button id="bestiary-open">Бестиарий</button>'+
    '<button id="log-menu">Состояние и журнал · F8</button>'+
    '<button id="act-two">Начать с Тёмного храма</button><button id="act-three">Начать с застенков</button><button id="arena-start">'+(run.arena?'Начать арену заново':'Арена · 15 уровней')+'</button><button id="again">'+(run.arena?'Вернуться в тюрьму':'Новый забег')+'</button></div>');
  $('#arena-start').onclick=arenaIntro;
  $('#lore-open').onclick=()=>openLore('pause');
  $('#bestiary-open').onclick=openBestiary;
  $('#log-menu').onclick=Reports.menu;
  $('#act-three').onclick=()=>{
    show('confirm','Застенки инквизиции','<div class="sub">Глава III · Отдельный забег</div>'+
      '<p>Текущий забег завершится. Узник и Друг начнут с девятого уровня. Рекорд кампании сохранится.</p>'+
      '<p>В чёрном доспехе у вас 90 похвалы. Нажмите G, чтобы закалить меч, щит и плащ. Со «Спрутом Ирра» вы получите сразу оба легендарных двуручных меча.</p>'+
      '<div class="menu"><button class="primary" id="start-iron">Чёрный доспех +40</button>'+
      '<button id="start-relics">Два меча и дар Ирра</button>'+
      '<button id="past-select">Выбрать победный отчёт JSON</button><input id="past-file" type="file" accept=".json,application/json" hidden>'+
      '<button class="primary" id="past-enter" hidden>Продолжить из отчёта</button><button id="no">Назад</button></div>'+
      '<p id="past-error" aria-live="polite">Если вы уже вышли из храма в прошлой версии, загрузите отчёт с экрана победы. Файл останется на вашем устройстве.</p>');
    bindReportPicker();
    $('#start-iron').onclick=()=>startRun(3);$('#start-relics').onclick=()=>startRun(3,true);$('#no').onclick=pause;
  };
  $('#act-two').onclick=()=>{
    show('confirm','Начать со второй главы?','<p>Текущий забег завершится. В отдельном забеге Узник начнёт с нагинатой, доспехами и шестью единицами похвалы. Рекорд кампании останется прежним.</p><p>Чтобы опробовать щупальца, возьмите длинные руки и клеймор. Алтарь Хаоса будет в соседнем зале. Примите дар «Спрут Ирра».</p><div class="menu"><button class="primary" id="skip">Войти в храм</button><button id="skip-irr">Войти с даром Ирра</button><button id="no">Назад</button></div>');
    $('#skip-irr').onclick=()=>startRun(2,true);$('#skip').onclick=()=>startRun(2);$('#no').onclick=pause;
  };
  $('#resume').onclick=closePanel;$('#guide').onclick=help;
  $('#bag').onclick=()=>equipment('hero');$('#route').onclick=atlas;
  $('#audioSwitch').onclick=()=>{toggleSound();pause();};
  $('#again').onclick=()=>{
    show('confirm','Начать заново?','<p>Улучшения текущего забега будут потеряны.</p><div class="menu"><button class="primary" id="yes">Новый забег</button><button id="no">Назад</button></div>');
    $('#yes').onclick=()=>startRun();$('#no').onclick=pause;
  };
}
function help(){
  menuFrom=mode;
  show('help','Управление',
    (run.arena?'<p>Раскалённая решётка отмечает следующий подъёмник. Переживите 15 уровней. После победы над Мафусаилом выходите из фиолетовых печатей до вспышки.</p>':
    '<p>Узник очнулся в темнице. Лучница в потёртом шарфе протягивает руку. «Зови меня Друг».  Выберите свой путь к Риордану и отберите ключ от ворот. За тюрьмой ждут Тёмный храм и Застенки инквизиции.</p>')+
    '<div class="instructions">'+[
      ['WASD · Стрелки','Бег. Мышь задаёт направление удара и блока.'],
      ['ЛКМ · J','Удар стоит '+swingCost(run.hero)+' выносливости. J нацеливается на врага или ящик. Третий удар усилен.'],
      ['ПКМ · K','Повернитесь к врагу. Когда вместо ! появится щит, нажмите блок. Ваше окно парирования — '+Math.round(parryTime(run.hero)*1000)+' мс. K выбирает цель. Ответный удар сильнее '+(run.hero.perks.has('ironRevenge')?'втрое':'на 75%')+'.'],
      ['Серия','Ромбы над оружием отмечают удары. Полоска под ними показывает, сколько времени осталось на продолжение серии или ответный удар.'],
      ['Замах врага','Стальная дуга спереди поглощает '+(run.hero.perks.has('ironBreach')?15:68)+'% урона оружия. Обойдите врага или парируйте. Попадание во время вашего удара прервёт серию и нанесёт в полтора раза больше урона.'],
      ['Пробел','Рывок в сторону движения. На мгновение вы неуязвимы. Расход выносливости — '+dashCost(run.hero)+'.'],
      ['Q','Выпить зелье и вернуть '+potionPower(run.hero)+' здоровья.'],
      ['I · Tab','Перетащите вещь на Узника или на ячейку. Утилизируйте лишнее и тратьте похвалу на благословения.'],
      ['E · Щелчок','Открыть или закрыть решётку, осмотреть находку. Щелчок по метке подводит к ней.'],
      ['Оружие','Выпад бьёт по прямой и пробивает броню. Лезвия вызывают кровотечение, дробящие удары могут травмировать.'],
      ['Ранения','Режущее оружие чаще отсекает конечности. Мучителю можно вспороть живот третьим рубящим или колющим ударом. Заходите сбоку. Враг без рук может ударить ногой или головой, лучник с одной рукой переходит на клинок.'],
      ['Укрытие',run.arena?'За колонной можно укрыться от стрел и печатей.':'Колонны, решётки и ящики останавливают стрелы. Ящики и бочки можно разбить. Шипы пока обезврежены.'],
      ['G',ironCore(run.hero)?'Печати чёрного доспеха и его навыки. После +40 закаляйте щит, меч и плащ. Каждая гибель врага даёт 1 похвалу.':run.arena?'Преображения. У каждого божества можно взять два дара за забег.':'Преображения. Талант даёт 1 ступень, молитва даёт 3. Во второй главе помолитесь снова, чтобы усилить первый дар или взять другой.'],
      ['R','Войти на арену или начать новый бой с первого уровня.'],
      run.arena?['Передышка','У кузнеца сначала наденьте вещи, которые хотите улучшить.']:['Тайники','Ищите трещины с бирюзовыми искрами. Подойдите и нажмите E.'],
      ['F8','Скачать состояние и журнал боя. Снимок прошлого забега доступен на паузе.'],
      ['M · Alt',run.arena?'M открывает путь по арене или возвращает к награде. Alt показывает названия вещей.':'Золотая стрелка на карте показывает, где вы и куда смотрите. Удерживайте Alt, чтобы увидеть добычу и трещины.'],
      ['Колесо · + / −','Приблизить или отдалить камеру. 0 возвращает исходный обзор. В снаряжении нажмите «Облик», чтобы рассмотреть героев.'],
      ['U','Изучить талант Узника. Друг развивается сама.'],
      ['Esc · N · F','Пауза, звук и полный экран.']
    ].map(([label,txt])=>'<div><b>'+label+'</b><span>'+txt+'</span></div>').join('')+
    '</div><p>Золотая полоса показывает запас выносливости. Друг стреляет сама. Если она падёт, то вернётся через 9 секунд.</p>'+
    '<p>На сенсорном экране ведите пальцем слева для бега. Кнопки справа выбирают цель автоматически.</p><button id="understood" class="primary">Понятно</button>');
  $('#understood').onclick=back;
}
function equipment(tab){
  menuFrom=mode;run.goal=null;inventoryView(tab);
}
function createModel(a){
  const m=createActor(a.kind,0,0);
  m.dir=a.kind==='hero'?(hasGift(a,'tentacles')?1.58:.94):1.35;m.gear=a.gear;
  return m;
}
function positionCompass(){
  if(mode!=='map')return;
  const map=$('#dungeon'),compass=$('#atlas-hero');
  const angle=run.hero.dir-Math.PI/4;
  const dx=Math.cos(angle)*map.clientWidth,dy=Math.sin(angle)*map.clientHeight;
  compass.firstChild.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
  const rect=compass.getBoundingClientRect(),top=map.getBoundingClientRect().top;
  const labels=Array.from(map.querySelectorAll('.room-name'));
  for(const label of labels)label.style.transform='';
  const bounds=labels.map(label=>label.getBoundingClientRect());
  // A lifted name fits above the room on tall maps. On short screens
  // move it to the side of the marker in the same row instead.
  bounds.forEach((b,i)=>{
    if(b.left>=rect.right+4||b.right<=rect.left-4||b.top>=rect.bottom+4||b.bottom<=rect.top-4)return;
    const above=rect.top-5-b.height;
    const clear=above>=top-4&&
      !bounds.some(other=>other!==b&&other.bottom>above-2&&other.top<rect.top&&other.right>b.left&&other.left<b.right);
    if(clear)labels[i].style.transform='translateY('+(above-b.top)+'px)';
    else{
      const shift=b.left+b.right>innerWidth?rect.left-6-b.right:rect.right+6-b.left;
      labels[i].style.transform='translateX('+shift+'px)';
    }
  });
}
window.addEventListener('resize',positionCompass);
function atlas(){
  if(run.arena)return run.arena.phase==='rest'?arenaBreak():arenaPath();
  menuFrom=mode;
  const rooms=run.rooms;
  let paths='',nodes='',footprints='';
  const unit=25/22;
  for(const name of run.discovered){
    const room=rooms[name],[x,y]=room.pos;
    const here=!run.inHall&&name===run.map,seen=run.visited.has(name),done=run.resolved(name);
    if(seen){
      // Trace only outer edges so the floor plan reads at small sizes.
      let perimeter='',interior='';
      for(const t of room.tiles){
        const i=t.i-.5,j=t.j-.5;
        interior+='M'+i+' '+j+'h1v1h-1Z';
        axes.forEach(([di,dj],n)=>{
          if(run.terrain.tile(t.i+di,t.j+dj)?.room===name)return;
          perimeter+='M'+(i+(n===0?1:0))+' '+(j+(n===1?1:0))+(n%2?'h1':'v1');
        });
      }
      const col=here?'#ffc360':done?'#80ccc5':'#e5bf83';
      footprints+='<g transform="scale('+unit+')" fill="'+col+'"><path d="'+interior+'" opacity=".2"/><path fill="none" stroke="'+col+'" stroke-width=".28" d="'+perimeter+'"/></g>';
    }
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
  // Invert the diamond projection without rounding to a room or tile centre.
  // Keep the compass above the clickable room labels even at a threshold.
  const h=run.hero,px=(h.x/200+h.y/124)*unit,py=(h.y/124-h.x/200)*unit;
  const position=run.inHall?(run.inquisition?'Переход застенков':run.temple?'Крытая галерея':'Тюремный ход'):run.area.title;
  const marker='<div id="atlas-hero" role="img" aria-label="Вы здесь · '+position+'" style="left:'+px+'%;top:'+py+'%">'+
    '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M29 16 5 5l5 11-5 11Z" fill="#ffc047" stroke="#411403" stroke-width="2"/>'+
    '<path d="M27 16 7 7l4 9Z" fill="#fffad0"/></svg></div>';
  const current=run.states[run.map];
  const note=ironCore(h)&&DEITIES[run.map]?'Боги отвернулись от чёрного доспеха.':current.sceneResult||(current.gift?'Принят дар «'+GIFTS[current.gift].name+'». '+GIFTS[current.gift].benefit:run.chapter>1?run.area.text:journal[run.map]);
  const secrets=run.locks.filter(s=>s.open).length;
  show('map',run.inquisition?'Карта застенков':run.temple?'Карта храма':'Карта тюрьмы','<div class="sub"><span>Залы '+run.visited.size+' / '+run.roomCount+
    '</span><span>Тайники '+secrets+' / 2</span><span>'+(ironCore(h)?'Боги молчат':'Молитвы '+Object.values(run.states).filter(s=>s.gift).length+' / 3')+'</span></div>'+
    '<div id="dungeon"><svg preserveAspectRatio="none" viewBox="0 0 100 100">'+paths+footprints+'</svg>'+nodes+marker+'</div>'+
    '<div class="map-key"><b><i aria-hidden="true">➤</i> Вы здесь · '+position+'</b> <span>◆ Завершено</span> <em>◇ Не завершено</em> <i>? Неизвестно</i></div>'+
    '<p>Нажмите на соседний зал, чтобы дойти до него. Движение отменит маршрут.</p>'+
    '<p class="note"><b>'+run.area.title+' · </b>'+note+'</p>');
  positionCompass();
  for(const btn of panel.querySelectorAll('[data-to]'))btn.onclick=()=>{
    closePanel();
    run.goal=rooms[btn.dataset.to];
  };
}
function formatTime(seconds){
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
}
function finish(result){
  score?.reset();
  if(run.arena)return finishArena(result);
  let record=0;
  try{
    record=Number(localStorage.getItem('blackSunThreeChapters'))||0;
    if(result==='win' && !run.practice && (!record||run.elapsed<record)){
      record=run.elapsed;localStorage.setItem('blackSunThreeChapters',String(record));
    }
  }catch{}
  Reports.save(result);
  const seen=run.visited.size+(run.previous?.visited||0),total=16*(1+(run.previous?.chapters||0));
  const secrets=run.locks.filter(s=>s.open).length+(run.previous?.secrets||0);
  show(result,result==='win'?'За эшафотом':'Вы пали',
    '<p>'+(result==='win'?'Ключ Палача повернулся в замке. За воротами снег. Друг делает шаг и оглядывается. На белом видны две цепочки следов.'+
      (run.states.vault.defeated?' В кармане звякнуло звено разорванной цепи.':''):run.inquisition?'В протокол вписали ещё одно имя.':run.temple?'Хор снова затянул заупокойную.':'За спиной сомкнулись ворота. В следующий раз стража пойдёт другим путём.')+'</p>'+
    '<div class="stats"><div>Открыто<b>'+seen+'/'+total+'</b></div><div>Враги убиты<b>'+run.kills+'</b></div><div>Парирования<b>'+run.parries+'</b></div><div>Время<b>'+formatTime(run.elapsed)+'</b></div></div>'+
    '<p>Найдено тайников · '+secrets+' из '+(total/8)+(run.hero.gifts.length?'<br>Дары · '+run.hero.gifts.map(id=>GIFTS[id].name).join(', '):'')+'</p>'+
    '<button id="last-report">Скачать отчёт · F8</button>'+
    (record?'<p>Рекорд кампании · '+formatTime(record)+'</p>':'')+'<button class="primary" id="retry">Новый забег</button>',false);
  $('#last-report').onclick=()=>Reports.download();
  $('#retry').onclick=()=>startRun(run.practiceKit||run.imported?3:run.practice?2:1,
    run.imported?!ironCore(run.hero):run.practiceKit==='relics'||run.withIrr);
}

$('#chamber-answer').onclick=()=>{if(!mode&&run.advanceDialogue())hudUpdate();};
$('#chamber-skip').onclick=()=>{
  if(mode||run.cut?.kind!=='escape'||run.cut.line)return;
  run.cutStep(4.55-run.cut.t,{});
  resetInput();hudUpdate();
};
$('#soundBtn').onclick=toggleSound;$('#fullBtn').onclick=toggleFull;
$('#controls').onclick=help;$('#equipment').onclick=()=>equipment('hero');
$('#hero').onclick=()=>equipment('hero');$('#ally').onclick=()=>equipment('ally');
$('#pauseBtn').onclick=pause;
$('#arena-shortcut').onclick=arenaIntro;
$('#arena-return').onclick=arenaBreak;
$('#blessings').onclick=showBlessings;$('#levelBtn').onclick=reward;$('#mapBtn').onclick=atlas;
$('#objective').onclick=()=>{run.goal=run.points.find(p=>!p.hidden&&p.room===run.map&&!run.inHall)||null;};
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
    if(e.pointerType!=='mouse')press(e.pointerId,e.button===2?'guard':'attack');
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
    if(!(e.buttons&1))holds.delete('mouse0');
    if(!(e.buttons&2))holds.delete('mouse2');
  }
});
function release(e){
  holds.delete(e.pointerId);
  if(e.pointerId===stick?.id){stick=null;$('#stick').hidden=true;}
}
window.addEventListener('pointerup',release);
window.addEventListener('pointercancel',release);
// Scenery pages are cached at their display scale. Coalesce trackpad
// bursts so a single gesture doesn't invalidate the floor every frame.
let lastZoom=-Infinity;
canvas.addEventListener('wheel',e=>{
  if(mode||e.ctrlKey||e.metaKey||!e.deltaY)return;
  e.preventDefault();
  if(e.timeStamp-lastZoom<180)return;
  lastZoom=e.timeStamp;
  cameraZoom(-Math.sign(e.deltaY));
},{passive:false});
canvas.addEventListener('mousedown',e=>{
  if(!mode&&(e.button===0||e.button===2))press('mouse'+e.button,e.button===2?'guard':'attack');
});
window.addEventListener('mouseup',e=>{
  holds.delete('mouse'+e.button);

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
  if(mode==='chapter'&&(k==='KeyE'||k==='Space'||k==='Enter')){closePanel();return;}
  if(k==='KeyN'){toggleSound();if(mode==='pause')pause();return;}
  unlock();
  if(k==='KeyF'){toggleFull();return;}
  if(mode==='bestiary'&&k.startsWith('Arrow')){bestiaryArrow(k);return;}
  if(!mode&&run.cut){
    if(k==='Escape'||k==='KeyP')pause();
    if(run.cut.line&&['KeyE','Space','Enter'].includes(k)){
      e.preventDefault();run.advanceDialogue();hudUpdate();
    }
    return;
  }
  if(k==='KeyG'){
    if(mode==='gifts'||mode==='iron')back();else if(!mode||mode==='arenaPrize'&&ironCore(run.hero))showBlessings();
    return;
  }
  if(k==='KeyR'&&(!mode||mode==='pause')){arenaIntro();return;}
  if(k==='KeyM'){
    if(['map','arenaPath','arenaPrize'].includes(mode))back();else if(!mode||mode==='pause')atlas();
    return;
  }
  if(k==='KeyU'){
    if(mode==='reward'||mode==='iron')back();else if(!mode||mode==='arenaPrize')reward();
    return;
  }
  if(k==='Escape'||k==='KeyP'){back();return;}
  if(k==='KeyI'||k==='Tab'){
    if(mode==='equipment')back();
    else if(!mode||mode==='pause'||mode==='arenaPrize')equipment(equipTab);
    return;
  }
  if(k==='F1'||k==='KeyH'){
    if(mode==='help')back();else if(!mode||mode==='pause')help();
    return;
  }
  if(mode)return;
  if(k==='Equal'||k==='NumpadAdd')return cameraZoom(1);
  if(k==='Minus'||k==='NumpadSubtract')return cameraZoom(-1);
  if(k==='Digit0'||k==='Numpad0')return cameraZoom(0);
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
  if(document.hidden){loseFocus();silence();}
  else if(score&&!muted)unlock();
});
function readControls(){
  const key=(a,b)=>Number(keys.has(a)||keys.has(b));
  let guard=!!taps.guard||keys.has('KeyK'),attack=!!taps.attack||keys.has('KeyJ');
  for(const action of holds.values()){
    if(action==='attack')attack=true;
    if(action==='guard')guard=true;
  }
  let aim=null;
  if(pointer&&!keys.has('KeyJ')&&!keys.has('KeyK')){
    aim=worldPoint(pointer.x,pointer.y);
    // Hovering a torso should target its feet on the floor, especially in melee.
    const hovered=run.foes.filter(e=>Math.abs(aim.x-e.x)<51&&aim.y-e.y>(e.order==='executioner'?-206:-122)&&aim.y-e.y<12);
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
  // Queue first so a thrown effect or draw cannot silently stop the loop.
  requestAnimationFrame(frame);
  const start=performance.now(),gap=stamp-last;
  try{tickFrame(stamp);}catch(err){Reports.stop(err);return;}
  if(!mode)Reports.frame(gap,performance.now()-start);
}
function tickFrame(stamp){
  const dt=Math.min(.085,Math.max(0,(stamp-last)/1000));
  last=stamp;
  score?.update(run);
  if(!mode){
    Reports.stage('simulation');
    time+=dt; FX.update(dt);if(run.boltTime>0)run.boltTime-=dt;
    if(spoken>0 && (spoken-=dt)<=0)$('#speech').classList.remove('show');
    let left=dt;
    if(FX.freeze){
      left=Math.max(0,dt-FX.freeze);FX.freeze=Math.max(0,FX.freeze-dt);
    }
    while(left>.000001&&!mode){
      const step=Math.min(1/90,left),c=readControls();
      if(!run.awake && run.fresh && (run.goal||c.x||c.y||c.attack||c.guard||c.dodge||c.drink)){
        say('<b>Друг</b>  ·  '+run.area.text,2.7);
      }
      Reports.input(c);run.update(step,c);
      left-=step;
    }
    Reports.stage('render');render(run,time);
    Reports.stage('hud');hudUpdate();Reports.stage('idle');
  }
}
window.addEventListener('resize',()=>{if(mode&&mode!=='fault')render(run,time);});
startRun();requestAnimationFrame(frame);
