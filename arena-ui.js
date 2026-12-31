'use strict';

const PRIZE_TITLES={chest:'Сундук',altar:'Алтарь',smith:'Кузнец'};
function arenaHud(){
  const a=run.arena,rest=a.phase==='rest';
  const boss=run.foes.find(e=>e.kind==='boss');
  setText($('#chapter'),'АРЕНА · УРОВЕНЬ '+a.level);
  setText($('h1'),rest?'Передышка':'Волна '+a.wave+' из '+a.plan.length);
  setText($('#mapBtn b'),a.level+' / '+ARENA_END);
  if(boss)setText($('#boss>span'),boss.name);
  $('#objective').disabled=true;
  const next=run.rider;
  setText($('#quest strong span'),rest?PRIZE_TITLES[a.prize]:next?.kind==='boss'?next.name:'Противники · '+(run.foes.length+a.queue.length+Number(!!next)));
  setText($('#objective'),rest?(a.claimed?'Награда получена':'Выберите награду'):next?'Подъёмник · '+Math.ceil(a.delay)+' с':'Награда · '+PRIZE_TITLES[a.prize]);
  if(rest)setText($('#arena-return'),a.claimed?'Продолжить':'К награде');
}
function arenaIntro(){
  menuFrom=mode;
  const art=Object.entries(ARENA_BOSSES).map(([level,b])=>
    `<div><canvas width="380" height="380" data-boss="${level}"></canvas>
      <span>Уровень ${level}</span><strong>${b.name}</strong></div>`).join('');
  show('arenaIntro','Арена',`
    <div class="sub">15 уровней · по 3–4 волны · три босса</div>
    <div class="a-trio">${art}</div>
    <p>Следите за раскалёнными решётками. Из-под них один за другим выходят враги. Между уровнями вас ждут сундуки, алтари и кузнец.</p>
    <p class="a-note">${run.awake?'Текущий забег завершится. ':''}Узник начнёт с дубиной. Друг пойдёт с ним.</p>
    <div class="a-actions"><button id="arena-cancel">Назад</button>
    <button class="primary" id="arena-enter">Выйти на арену</button></div>`);
  for(const canvas of panel.querySelectorAll('[data-boss]')){
    const level=+canvas.dataset.boss,b=ARENA_BOSSES[level],c=canvas.getContext('2d');
    const model=arenaEnemy(b.id,level,{x:0,y:0});
    model.inspect=true;model.dir=level===5?1.57:level===10?1.52:1.32;
    c.translate(190,185);drawModel(c,model,.5,344);
  }
  $('#arena-cancel').onclick=back;
  $('#arena-enter').onclick=()=>startRun('arena');
}
function arenaPath(){
  menuFrom=mode;
  const a=run.arena;
  const stages=ARENA_PRIZES.map((type,i)=>{
    const n=i+1,b=ARENA_BOSSES[n];
    const state=n<=a.cleared?'cleared':n===a.level?'current':'';
    return `<div class="${state} ${b?'champion':''}"><b>${n}</b><span>${PRIZE_TITLES[type]}</span>
      ${b?'<strong>'+b.name+'</strong>':''}</div>`;
  }).join('');
  show('arenaPath','Путь по арене',`<div class="sub">Уровень ${a.level} · Волна ${a.wave} из ${a.plan.length} · Побеждено ${run.kills}</div>
    <div class="a-path">${stages}</div><button id="arena-back" class="primary">Вернуться</button>`);
  $('#arena-back').onclick=back;
}
function prizeStats(item){
  if(!item.weapon)return 'Защита '+item.armor;
  const stats=weaponStats(run.hero,item);
  return 'Урон '+Math.round(stats.damage)+' · Дальность '+Math.round(stats.range);
}
function arenaBreak(){
  const a=run.arena;
  let content='';
  if(a.claimed)content=`<p class="a-receipt">${a.receipt}</p>`;
  else if(a.prize==='chest'){
    content='<p>Выберите одну вещь для Узника.</p><div class="a-cards">'+a.choices.map((item,i)=>
      `<button data-loot="${i}"><canvas width="128" height="128"></canvas>
      <strong>${shortName(item)}</strong><small>${prizeStats(item)}</small>
      <span>${item.relicEffect||item.desc||''}</span></button>`).join('')+'</div>';
  }else if(a.prize==='altar'&&ironCore(run.hero)){
    content='<p>Боги молчат. Никто из них не хочет иметь дела с проклятым доспехом.</p><button id="decline">Отойти от алтаря</button>';
  }else if(a.prize==='altar'){
    content='<p>Выберите божество, чтобы увидеть его дары. Каждому можно помолиться дважды.</p><div class="a-cards">'+
      Object.entries(DEITIES).map(([key,god])=>{
        const used=!prayerChoices(run.hero,key).length;
        return `<button style="--patron:${god.color}" data-god="${key}" ${used?'disabled':''}>
          ${giftEmblem(god.gifts[0])}<strong>${god.name}</strong><small>${god.side}</small>
          <span>${used?'Оба дара получены':god.title}</span></button>`;
      }).join('')+'</div><button id="decline">Отказаться от дара · +3 похвалы</button>';
  }else{
    const items=run.smithItems();
    content=items.length?`<p>Кузнец бесплатно улучшит каждую надетую вещь Узника на одну ступень. До ковки можно сменить снаряжение.</p>
      <div class="a-smith">${items.map(i=>'<div>'+shortName(i)+' <b>→ +'+(i.rank+1)+'</b></div>').join('')}</div>
      <button id="smith" class="primary">Улучшить всё надетое</button>`:
      '<p>У кузнеца нет работы. Примерьте другую вещь или возьмите похвалу.</p><button id="smith">Взять 5 похвалы</button>';
  }
  show('arenaPrize',PRIZE_TITLES[a.prize],`
    <div class="sub">Уровень ${a.level} пройден · Врагов побеждено ${run.kills} · ${formatTime(run.elapsed)}</div>
    ${content}
    <div class="a-actions"><button id="arena-bag">Снаряжение · I</button>
      ${ironCore(run.hero)?'<button id="arena-perk">Чёрный доспех · U</button>':run.pending.length?'<button id="arena-perk">Талант · U</button>':''}
      ${a.claimed?'<button id="arena-next" class="primary">'+(a.level===ARENA_END?'Завершить арену':'На уровень '+(a.level+1))+'</button>':''}
    </div>
    <small>Добыча собрана · Здоровье ${run.hero.hp}/${run.hero.max} · Зелья ${run.potions}/4</small>`);
  for(const btn of panel.querySelectorAll('[data-loot]')){
    const item=a.choices[+btn.dataset.loot];
    const c=btn.querySelector('canvas').getContext('2d');
    c.translate(64,64);c.scale(1.85,1.85);drawLootIcon(c,item);
    btn.onclick=()=>{if(run.takeChest(item))arenaBreak();};
  }
  for(const btn of panel.querySelectorAll('[data-god]'))btn.onclick=()=>{
    a.god=btn.dataset.god;openShrine(a.god);
  };
  if($('#decline'))$('#decline').onclick=()=>{if(run.declineGift())arenaBreak();};
  if($('#smith'))$('#smith').onclick=()=>{if(run.smith())arenaBreak();};
  $('#arena-bag').onclick=()=>equipment('hero');
  if($('#arena-perk'))$('#arena-perk').onclick=reward;
  if($('#arena-next'))$('#arena-next').onclick=()=>{
    const chapter=run.chapter;
    if(!run.nextLevel()||run.ended)return;
    if(run.chapter!==chapter)score?.reset(run.chapter);
    closePanel();hudUpdate();
  };
}
function finishArena(result){
  const a=run.arena,win=result==='win';
  show('arenaEnd',win?'Арена покорена':'Вы пали',`
    <div class="sub">${win?'Палач повержена':'Уровень '+a.level+' · Волна '+a.wave} · ${formatTime(run.elapsed)}</div>
    <p>Пройдено уровней ${a.cleared} из ${ARENA_END}<br>Побеждено врагов · ${run.kills}<br>Парирований · ${run.parries}</p>
    <div class="a-actions"><button id="campaign">В тюрьму</button>
    <button class="primary" id="arena-retry">Снова на арену</button></div>`,false);
  $('#campaign').onclick=()=>startRun();
  $('#arena-retry').onclick=()=>startRun('arena');
}
