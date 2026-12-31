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

function reward(){
  if(ironCore(run.hero))return ironScreen();
  if(!run.pending.length){
    const next=run.levels[run.hero.level-1];
    say(next?'До следующего таланта осталось врагов · '+(next-run.kills):'Достигнут максимальный уровень');
    return;
  }
  menuFrom=mode;
  const cards=run.offers().map(([id,title,desc,pic])=>{
    const key=SCHOOLS[id],school=DEITIES[key],rank=run.hero.devotion[key];
    const change=MUTATIONS[key][rank]||'Высшая ступень';
    return `<button class="choice" data-key="${id}" data-school="${key}" style="--tint:${school.color}" aria-pressed="false">
      <i class="pic p${pic}"></i>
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
