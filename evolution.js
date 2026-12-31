'use strict';

// A school sigil stands in for a deity's gift until the prisoner has prayed.
function schoolSigil(key){
  const marks={
    solace:'<use href="#sun" x="7" y="7" width="50" height="50"/>',
    ruin:'<path d="M25 45Q5 35 16 11q-2 14 13 19l-7 2 6 3zm14 0q20-10 9-34 2 14-13 19l7 2-6 3zM32 17l4 7-4 9-4-9zm0 19 4 10-4 9-4-9z"/>',
    spiral:'<path d="M9 32q23-28 46 0-23 28-46 0zm4 0q19 20 38 0-19-20-38 0z" fill-rule="evenodd"/><path d="M32 22q10 10 0 20-10-10 0-20zM32 8l3 10h-6zM32 56l-3-10h6zM14 15l10 5-4 3zm36 0-6 8-4-3zM14 49l6-8 4 3zm36 0-10-5 4-3z"/>'
  };
  return `<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">
    <g fill="none" stroke="currentColor">
      <circle cx="32" cy="32" r="30"/><circle cx="32" cy="32" r="27.5" stroke-dasharray="1 3" opacity=".6"/>
    </g>${marks[key]}</svg>`;
}

function schoolGift(key){
  return schoolGifts(run.hero,key).at(-1);
}

function showMedals(){
  const marks=$('#blessings'),iron=ironCore(run.hero);
  if(iron){
    marks.hidden=false;marks.title='Чёрный доспех +'+iron.rank+' (G)';
    marks.setAttribute('aria-label',marks.title);
    marks.innerHTML=`<i class="evo-mark" style="color:#e6a783"><span>${ironSigil}</span><b>${iron.rank}</b></i>`;
    return;
  }
  const keys=Object.keys(DEITIES).filter(key=>run.hero.devotion[key]||schoolGift(key));
  marks.hidden=!keys.length;
  marks.title='Преображения и дары (G)';
  marks.setAttribute('aria-label','Преображения и дары');
  marks.innerHTML=keys.map(key=>{
    const id=schoolGift(key),god=DEITIES[key],level=run.hero.devotion[key];
    const icon=id?giftEmblem(id).replaceAll('inlay-','medal-'):schoolSigil(key);
    const info=[god.side,level+' из '+MUTATIONS[key].length,...schoolGifts(run.hero,key).map(k=>GIFTS[k].name)].join(' · ');
    return `<i class="evo-mark" style="color:${god.color}" title="${info}">
      <span class="${id||key}${schoolGifts(run.hero,key).includes('marble')?' ward-mark':''}">${icon}</span><b>${level}</b></i>`;
  }).join('');
}

function schoolSteps(key,advance=false){
  const rank=run.hero.devotion[key],max=MUTATIONS[key].length;
  const steps=advance&&rank<max?rank+' → '+raisedDevotion(run.hero,key)[key]:rank+' / '+max;
  return '<span class="ev-steps">'+steps+'</span>';
}

// The same model and camera angle are used for both sides of a comparison.
function evolutionScreen(type,title,heading,content){
  const wing='<svg aria-hidden="true"><use href="#wing"/></svg>';
  const turn=sign=>`<button data-turn="${sign}" aria-label="Повернуть ${sign<0?'влево':'вправо'}">
    <svg viewBox="0 0 30 30" fill="currentColor" aria-hidden="true">
    <path d="M4 14h12l-5-9 14 10-14 10 5-9H4zM7 9l6 6-6 6 3-6z"/></svg></button>`;
  const circle=`<svg class="ev-orbit" viewBox="0 0 360 360" fill="none" stroke="currentColor" aria-hidden="true">
    <circle cx="180" cy="180" r="158"/><circle cx="180" cy="180" r="152" stroke-width="4" stroke-dasharray="1 5.63"/>
    <circle cx="180" cy="180" r="146"/><circle cx="180" cy="180" r="140" stroke-dasharray="1 5"/>
    <circle cx="180" cy="180" r="108" opacity=".55"/>
    ${Array.from({length:12},(_,i)=>`<g transform="rotate(${30*i} 180 180)">
      <path d="M180 22 101 317h158z" opacity=".24"/>
      <path d="M180 11l6 11-6 13-6-13zM160 19l9-1 11-8 11 8 9 1" fill="#150f0d"/>
      <path d="M180 16l2 6-2 5-2-5z" fill="currentColor"/></g>`).join('')}
    </svg>`;
  show(type,title,`<div class="evolution">
    <div class="ev-preview"><img alt="">
      <div class="ev-field">
        ${circle}<canvas width="720" height="720" aria-label="Облик Узника"></canvas>
        ${turn(-1)}${turn(1)}
      </div>
      ${type==='gifts'?'<button class="ev-swap" title="Показать изменения Друга"><i class="pic p1"></i><span>Друг</span></button>':''}
      <div class="ev-track" role="group" aria-label="Примерка ступеней"></div>
      <div class="ev-caption" aria-live="polite"></div>
      <div class="ev-compare">
        <button data-present>Сейчас</button>
        <button data-preview>${type==='reward'?'С талантом':'Примерить'}</button>
      </div>
    </div>
    <div class="ev-body">
      <header><div class="ornament">${wing}${heading}${wing}</div></header>
      ${content}
    </div>
  </div>`);
  const root=panel.querySelector('.evolution');
  root.querySelector('header').append(panel.querySelector('h2'));
  const portrait=root.querySelector('canvas'),ctx=portrait.getContext('2d');
  const now=root.querySelector('[data-present]'),after=root.querySelector('[data-preview]');
  const caption=root.querySelector('.ev-caption'),track=root.querySelector('.ev-track');
  const actor=run.hero,model=createModel(actor);
  const swap=root.querySelector('.ev-swap'),friend=swap?createModel(run.ally):null;
  let key,stage,target,startX,showFriend=false;
  function paint(){
    const display=showFriend?friend:model;
    display.gear={...(showFriend?run.ally:actor).gear,devotion:{...actor.devotion,[key]:stage}};
    ctx.setTransform(2,0,0,2,360,360);
    ctx.clearRect(-180,-180,360,360);
    drawModel(ctx,display,.2,314);
  }
  function compare(value){
    stage=value;
    const actual=actor.devotion[key],max=MUTATIONS[key].length;
    if(type==='gifts'&&stage!==actual)target=stage;
    const preview=stage!==actual&&(type==='gifts'||stage!==target);
    const echo={solace:'Золотая искра',ruin:'Уголь на шарфе',spiral:'Искры в косе'};
    const power=ascentText(key,stage);
    const note=root.querySelector('.ev-power');
    if(note)note.textContent=power||'С 21-й ступени · '+ascentText(key,21);
    const label=showFriend?(stage?echo[key]:'Друг'):stage?MUTATIONS[key][stage-1]:'Школа не изучена';
    caption.innerHTML=`<span>${preview?'Примерка · ':''}${DEITIES[key].side} · ${stage} / ${max}</span><strong>${label}</strong>`;
    now.setAttribute('aria-pressed',String(stage===actual));
    after.setAttribute('aria-pressed',String(stage===target&&target!==actual));
    after.disabled=target===actual;
    if(type==='gifts')after.textContent='Ступень '+target;
    if(type==='reward')root.querySelector('#learn').textContent=
      preview&&target!==actual?'Изучить · '+DEITIES[key].side+' '+target:'Изучить талант';
    for(const option of track.children){
      const rank=+option.dataset.rank;
      option.tabIndex=rank===(stage||1)?0:-1;
      option.setAttribute('aria-pressed',String(rank===stage));
    }
    for(const option of root.querySelectorAll('[data-milestone]')){
      option.setAttribute('aria-pressed',String(+option.dataset.milestone===stage));
    }
    paint();
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      portrait.animate([{opacity:.56},{opacity:1}],{duration:180});
    }
  }
  function turnModel(steps){
    (showFriend?friend:model).dir+=steps*Math.PI/8;
    paint();
  }
  if(swap)swap.onclick=()=>{
    showFriend=!showFriend;
    swap.title=showFriend?'Показать Узника':'Показать изменения Друга';
    swap.querySelector('i').className=showFriend?'pic p0':'pic p1';
    swap.querySelector('span').textContent=showFriend?'Узник':'Друг';
    portrait.setAttribute('aria-label',showFriend?'Облик Друга':'Облик Узника');
    compare(stage);
  };
  now.onclick=()=>compare(actor.devotion[key]);
  after.onclick=()=>compare(target);
  // Drag across the whole track to try even the small intermediate stages.
  track.onpointerdown=e=>{
    if(e.button!==0||!e.target.matches('button'))return;
    track.setPointerCapture(e.pointerId);
    compare(+e.target.dataset.rank);
  };
  track.onpointermove=e=>{
    if(!track.hasPointerCapture(e.pointerId))return;
    const rect=track.getBoundingClientRect(),count=track.childElementCount;
    const rank=Math.max(1,Math.min(count,1+Math.floor((e.clientX-rect.left)*count/rect.width)));
    if(rank!==stage)compare(rank);
  };
  track.onclick=e=>{
    const button=e.target.closest('[data-rank]');
    if(button&&+button.dataset.rank!==stage)compare(+button.dataset.rank);
  };
  for(const arrow of root.querySelectorAll('[data-turn]'))arrow.onclick=()=>turnModel(+arrow.dataset.turn*2);
  portrait.onpointerdown=e=>{
    if(e.button!==0)return;
    startX=e.clientX;
    portrait.setPointerCapture(e.pointerId);
  };
  portrait.onpointermove=e=>{
    if(!portrait.hasPointerCapture(e.pointerId))return;
    const unit=Math.max(12,portrait.clientWidth/15);
    const steps=Math.trunc((e.clientX-startX)/unit);
    if(steps){turnModel(steps);startX+=steps*unit;}
  };
  root.tabIndex=-1;
  root.focus({preventScroll:true});
  const navigate=e=>{
    if(e.code==='Space'&&e.target.matches('button,summary'))e.stopPropagation();
    if(e.key==='Tab'){
      e.preventDefault();e.stopPropagation();
      const buttons=[...panel.querySelectorAll('button:enabled:not([tabindex="-1"]),summary')]
        .filter(button=>button.getClientRects().length);
      const n=buttons.length,from=buttons.indexOf(document.activeElement);
      buttons[from<0?(e.shiftKey?n-1:1):(from+(e.shiftKey?-1:1)+n)%n].focus();
    }else if(e.key.startsWith('Arrow')){
      e.preventDefault();e.stopPropagation();
      const direction=['ArrowUp','ArrowLeft'].includes(e.key)?-1:1;
      if(track.contains(e.target)){
        const rank=Math.max(1,Math.min(track.childElementCount,stage+direction));
        compare(rank);
        track.children[rank-1].focus();
        return;
      }
      if(e.repeat)return;
      const options=[...root.querySelectorAll('[data-school]')];
      const i=options.findIndex(b=>b.getAttribute('aria-pressed')==='true');
      const button=options[(i+direction+options.length)%options.length];
      button.click();button.focus();
    }
  };
  panel.querySelector('.close').onkeydown=root.onkeydown=navigate;
  if(type==='gifts'){
    root.querySelector('.ev-record').onclick=e=>{
      const row=e.target.closest('[data-milestone]');
      if(!row)return;
      const value=+row.dataset.milestone;
      compare(value===stage?actor.devotion[key]:value);
    };
  }
  return function select(button){
    const current=root.querySelector('[data-school][aria-pressed=true]');
    if(current===button)return;
    if(current){current.setAttribute('aria-pressed','false');sound('click');}
    button.setAttribute('aria-pressed','true');
    key=button.dataset.school;
    const actual=actor.devotion[key];
    target=raisedDevotion(actor,key)[key];
    root.querySelector('.ev-preview img').src=maps[key].src;
    root.style.setProperty('--hue',DEITIES[key].color);
    if(type==='gifts'&&actual===target)target=actual-1;
    track.innerHTML=MUTATIONS[key].map((name,i)=>{
      const rank=i+1,tip='Ступень '+rank+' · '+name;
      return `<button data-rank="${rank}" class="${rank<=actual?'lit':''}" title="${tip}"
        aria-label="${tip}">${rank%3===0?rank:''}</button>`;
    }).join('');
    compare(type==='reward'?target:actual);
  };
}


// Readable at 24 px. Each engraving has its own silhouette within its school.
const engravings={
  fury:'M9 36 29 16 37 9 41 4 39 14 31 20 12 39M5 39l4 4M14 29l5 5M7 29 4 19l6 3 1-13 6 6 6-10 2 9',
  damage:'M16 28 34 6l8-1-2 9-21 17ZM8 24l15 14M6 41l10-10M27 30l6 11 2-7 8 2-8-11M8 5l2 6 6 2-6 2-2 6-2-6-4-2 4-2Z',
  haste:'M6 37Q23 11 41 7 25 15 20 30ZM13 42Q32 29 42 12 39 31 13 42ZM6 27l14-17 7-2',
  drain:'M24 4C22 11 10 23 10 30a14 14 0 1 0 28 0C38 23 26 11 24 4ZM17 29a7 7 0 0 0 7 8M30 23l-6-7',
  heart:'M24 41C-6 23 6-3 24 14 43-3 53 22 24 41ZM5 24h11l4-5 5 12 4-7h14',
  riposte:'M8 19 23 14l14 5c0 12-4 18-14 24C12 37 8 30 8 19ZM23 20v15M17 27l6-7 6 7M29 4l10 10M41 4 31 14',
  dash:'M10 26Q23 11 43 6l-5 10-12 4 8 1-8 9-11 1 5 3L8 42l5-12ZM4 13h10M3 19h6',
  reach:'M5 43 36 12M29 13l14-8-8 14-1-5ZM8 32l7 7M18 9 7 20M7 11v9h8M39 28 28 39M38 38h-10v-9',
  armor:'M24 4 10 9 5 17l9 5v15l10 7 10-7V22l9-5-5-8ZM11 10l13 9 13-9M24 19v24M14 25l10 6 10-6',
  ironGrip:'M5 7h5v17l6 6 6-6V7h5v20L16 38 5 27ZM32 8l7 7v19l-8 8M9 42h14',
  ironEdge:'M7 42 26 7l15-3-3 13ZM19 28l16-16M11 17l-6-7M27 35l12 3M33 27h11',
  ironBreach:'M23 42 15 35 9 25 7 11 22 5 19 19l9-4-7 14 9-5ZM28 6 41 11l-3 16-7 10M5 40 43 3',
  ironGuard:'M24 4 40 11 37 30 24 43 11 30 8 11ZM24 11v26M16 15v13M32 15v13',
  ironBlood:'M20 7 6 12l3 16 11 12 3-4M12 17l7-3M32 8C31 15 22 24 22 31a10 10 0 0 0 20 0C42 24 33 15 32 8ZM28 31l4 4',
  ironRevenge:'M28 12a15 15 0 1 1-17 9M17 4l-7 10 15 3M10 14l24-9M13 33l21-15M18 37l16-19-22 8',
  ironBond:'M27 28 16 39a7 7 0 0 1-10-10l10-10M21 20 32 9a7 7 0 1 1 10 10L31 30M16 32l16-16',
  ironHunt:'M5 43 40 8M27 10l15-4-6 15-2-8ZM6 28l8-8v12H5M17 29h10l-8 10H9M9 9l12 2M38 38l-2-12',
  ironEcho:'M5 33a15 15 0 0 1 24-18M19 33a15 15 0 0 0 24-18M4 25h12l4-8 7 15 4-7h13'
};
function talentGlyph(id){
  return '<svg aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.1" stroke-linejoin="round" stroke-linecap="round"><path d="'+engravings[id]+'"/></svg>';
}

function reward(){
  if(ironCore(run.hero))return ironScreen();
  if(!run.pending.length){
    const next=run.levels[run.hero.level-1];
    say(next?'До следующего таланта осталось врагов · '+(next-run.kills):'Достигнут максимальный уровень');
    return;
  }
  menuFrom=mode;
  const cards=run.offers().map(([id,title,desc])=>{
    const key=SCHOOLS[id],school=DEITIES[key],rank=run.hero.devotion[key];
    const change=MUTATIONS[key][rank]||'Высшая ступень';
    return `<button class="choice" data-key="${id}" data-school="${key}" style="--tint:${school.color}" aria-pressed="false">
      <i class="pic ev-tool">${talentGlyph(id)}</i>
      <span><strong>${title}</strong><span class="ev-desc">${desc}</span>
        <span class="ev-effect">${school.side}${schoolSteps(key,true)}<span>${change}</span></span>
      </span>
    </button>`;
  }).join('');
  const select=evolutionScreen('reward','Новый талант','Уровень '+run.pending[0],
    `<div class="ev-cards" role="group" aria-label="Выберите талант">${cards}</div>
    <footer><button id="talent-later">Позже</button><button class="primary" id="learn">Изучить талант</button></footer>`);
  const choices=[...panel.querySelectorAll('.choice')];
  choices.forEach(button=>button.onclick=()=>select(button));
  select(choices[0]);
  $('#talent-later').onclick=back;
  $('#learn').onclick=()=>{
    const choice=panel.querySelector('.choice[aria-pressed=true]');
    if(!run.learn(choice.dataset.key))return;
    showMedals();
    if(run.pending.length){const from=menuFrom;reward();menuFrom=from;}
    else if(menuFrom==='arenaPrize')arenaBreak();
    else closePanel();
  };
}

function showBlessings(){
  if(ironCore(run.hero))return ironScreen();
  const hero=run.hero;
  const schools=Object.keys(DEITIES);
  const initial=DEITIES[run.map]?run.map:schools.find(schoolGift)||schools.find(k=>hero.devotion[k])||schools[0];
  const tabs=schools.map(key=>{
    const god=DEITIES[key];
    return `<button data-school="${key}" style="--tint:${god.color}" aria-pressed="false">
      ${schoolSigil(key)}<span>${god.side}${schoolSteps(key)}</span></button>`;
  }).join('');
  const select=evolutionScreen('gifts','Преображения','Узник · Уровень '+hero.level,
    `<div class="ev-schools" role="group" aria-label="Школы">${tabs}</div>
    <div class="ev-record" aria-live="polite"></div>
    <footer><button class="primary" id="gifts-close">Вернуться</button></footer>`);
  function inspect(button){
    if(button.getAttribute('aria-pressed')==='true')return;
    const key=button.dataset.school,rank=hero.devotion[key];
    const god=DEITIES[key],taken=schoolGifts(hero,key);
    const changes=MUTATIONS[key].map((text,i)=>(i+1)%3?'':`
      <li class="${i<rank?'active':''}"><button data-milestone="${i+1}" title="Показать ступень ${i+1}">
        <span>${i+1}</span>${text}</button></li>`).join('');
    const xp=schoolXP(hero,key),max=rank===MUTATIONS[key].length;
    const progress=max?'Высшая ступень':rank?'Опыт '+xp.current+' / '+xp.next:'Школа не изучена';
    const hint=rank?'Победа или новый зал дают 1 очко опыта каждой открытой школе.':
      'Чтобы получать опыт, изучите талант или примите дар.';
    const perks=growth.hero.filter(([code])=>SCHOOLS[code]===key&&hero.perks.has(code));
    const talents=perks.length?
      `<details class="ev-history"><summary>Изучено · ${perks.map(([,name])=>name).join(' · ')}</summary>
       ${perks.map(([,name,text])=>'<p><b>'+name+'</b> · '+text+'</p>').join('')}</details>`:
      '';
    const altar=run.visited.has(key)?'Алтарь ждёт вашей молитвы.':'Найдите алтарь на карте.';
    const received=taken.map(id=>{
      const gift=GIFTS[id];
      const benefit=id==='grace'&&taken.includes('chorus')?'Сила нимба возросла благодаря Хору рассвета.':
        id==='marble'&&taken.includes('mirror')?'Раз в 10 секунд поглощает одно попадание.':gift.benefit;
      return `<div class="ev-gift" title="${gift.look}">${giftEmblem(id)}
        <div><strong>${gift.name}</strong><span class="vow-gain">${benefit}</span>
        <span class="vow-loss">${gift.cost}</span></div></div>`;
    }).join('');
    const promise=(run.arena?taken.length>1:run.states[key].gift)?'':run.arena?'На следующем алтаре можно выбрать '+god.side+'.':taken.length?
      (run.temple?altar:'В Тёмном храме можно помолиться ещё раз.'):altar+' Одна молитва в каждой главе.';
    panel.querySelector('.ev-record').innerHTML=
      `<div class="ev-xp"><b>${progress}</b><span>Талант +1 · Молитва +3</span></div>
       <ol>${changes}</ol>
       <div class="ev-power"></div>
       ${max?'':'<div class="ev-guide">'+hint+'</div>'}
       ${talents}
       <div class="ev-pledges"><div class="ev-patron">${god.name} · ${god.title}</div>
       ${received}${promise?'<div class="ev-guide">'+promise+'</div>':''}</div>`;
    select(button);
  }
  for(const button of panel.querySelectorAll('[data-school]')){
    button.onclick=()=>inspect(button);
    if(button.dataset.school===initial)inspect(button);
  }
  $('#gifts-close').onclick=closePanel;
}
