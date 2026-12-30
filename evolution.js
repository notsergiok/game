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
  return DEITIES[key].gifts.find(id=>run.hero.gifts.includes(id));
}

function showMedals(){
  const marks=$('#blessings');
  const keys=Object.keys(DEITIES).filter(key=>run.hero.devotion[key]||schoolGift(key));
  marks.hidden=!keys.length;
  marks.title='Преображения и дары (G)';
  marks.setAttribute('aria-label','Преображения и дары');
  marks.innerHTML=keys.map(key=>{
    const id=schoolGift(key),god=DEITIES[key],level=run.hero.devotion[key];
    const icon=id?giftEmblem(id).replaceAll('inlay-','medal-'):schoolSigil(key);
    const info=god.side+' · '+level+' из 3'+(id?' · '+GIFTS[id].name:'');
    return `<i class="evo-mark" style="color:${god.color}" title="${info}">
      <span class="${id||key}">${icon}</span><b>${level}</b></i>`;
  }).join('');
}

function schoolSteps(level,advance=false){
  const gems=[1,2,3].map(i=>'<i class="'+(i<=level?'lit':i===level+1&&advance?'next':'')+'"></i>');
  return '<span class="ev-steps" aria-label="Ступень '+Math.min(level+Number(advance),3)+' из 3">'+gems.join('')+'</span>';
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
  const caption=root.querySelector('.ev-caption');
  const actor=run.hero,model=createModel(actor);
  let key,rank,preview,startX;
  function paint(){
    const stage=preview?rank:actor.devotion[key];
    model.gear={...actor.gear,devotion:{...actor.devotion,[key]:stage}};
    ctx.setTransform(2,0,0,2,360,360);
    ctx.clearRect(-180,-180,360,360);
    drawModel(ctx,model,.2,314);
  }
  function compare(proposed){
    preview=proposed;
    const actual=actor.devotion[key],stage=preview?rank:actual;
    const label=stage?MUTATIONS[key][stage-1]:'Школа не изучена';
    caption.innerHTML=`<span>${DEITIES[key].side} · ${stage} / 3</span><strong>${label}</strong>`;
    now.setAttribute('aria-pressed',String(!preview));
    after.setAttribute('aria-pressed',String(preview));
    after.disabled=rank===actual;
    if(type==='gifts'){
      after.textContent='Ступень '+rank;
      for(const option of root.querySelectorAll('[data-rank]')){
        option.setAttribute('aria-pressed',String(preview&&+option.dataset.rank===stage));
      }
    }
    paint();
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      portrait.animate([{opacity:.56},{opacity:1}],{duration:180});
    }
  }
  function turnModel(steps){
    model.dir+=steps*Math.PI/8;
    paint();
  }
  now.onclick=()=>compare(false);
  after.onclick=()=>compare(true);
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
      const buttons=[...panel.querySelectorAll('button:enabled,summary')];
      const n=buttons.length,from=buttons.indexOf(document.activeElement);
      buttons[from<0?(e.shiftKey?n-1:1):(from+(e.shiftKey?-1:1)+n)%n].focus();
    }else if(e.key.startsWith('Arrow')){
      e.preventDefault();e.stopPropagation();
      if(e.repeat)return;
      const direction=['ArrowUp','ArrowLeft'].includes(e.key)?-1:1;
      const options=[...root.querySelectorAll('[data-school]')];
      const i=options.findIndex(b=>b.getAttribute('aria-pressed')==='true');
      const button=options[(i+direction+options.length)%options.length];
      button.click();button.focus();
    }
  };
  panel.querySelector('.close').onkeydown=root.onkeydown=navigate;
  if(type==='gifts'){
    root.querySelector('.ev-record').onclick=e=>{
      const row=e.target.closest('[data-rank]');
      if(!row)return;
      const value=+row.dataset.rank;
      if(value===actor.devotion[key] || preview&&rank===value){
        compare(false);
      }else{
        rank=value;
        compare(true);
      }
    };
  }
  return function select(button){
    const current=root.querySelector('[data-school][aria-pressed=true]');
    if(current===button)return;
    if(current){current.setAttribute('aria-pressed','false');sound('click');}
    button.setAttribute('aria-pressed','true');
    key=button.dataset.school;
    rank=raisedDevotion(actor,key)[key];
    root.querySelector('.ev-preview img').src=maps[key].src;
    root.style.setProperty('--school',DEITIES[key].color);
    // At the cap all three stages are already visible. The codex can still
    // compare the result with the preceding stage.
    if(type==='gifts'&&actor.devotion[key]===3)rank=2;
    compare(type==='reward'&&rank>actor.devotion[key]);
  };
}

function reward(){
  if(!run.pending.length){
    const next=LEVEL_AT[run.hero.level-1];
    say(next?'До следующего таланта осталось врагов · '+(next-run.kills):'Достигнут максимальный уровень');
    return;
  }
  menuFrom=mode;
  const cards=run.offers().map(([id,title,desc,pic])=>{
    const key=SCHOOLS[id],school=DEITIES[key],rank=run.hero.devotion[key];
    const change=MUTATIONS[key][rank]||'Высшая ступень';
    return `<button class="choice" data-key="${id}" data-school="${key}" style="--ink:${school.color}" aria-pressed="false">
      <i class="pic p${pic}"></i>
      <span><strong>${title}</strong><span class="ev-desc">${desc}</span>
        <span class="ev-effect">${school.side}${schoolSteps(rank,true)}<span>${change}</span></span>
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
    sound('level');closePanel();
    if(run.pending.length)reward();
  };
}

function showBlessings(){
  const hero=run.hero;
  const schools=Object.keys(DEITIES);
  const initial=DEITIES[run.map]?run.map:schools.find(schoolGift)||schools.find(k=>hero.devotion[k])||schools[0];
  const tabs=schools.map(key=>{
    const god=DEITIES[key];
    return `<button data-school="${key}" style="--ink:${god.color}" aria-pressed="false">
      ${schoolSigil(key)}<span>${god.side}${schoolSteps(hero.devotion[key])}</span></button>`;
  }).join('');
  const select=evolutionScreen('gifts','Преображения','Узник · Уровень '+hero.level,
    `<div class="ev-schools" role="group" aria-label="Школы">${tabs}</div>
    <div class="ev-record" aria-live="polite"></div>
    <footer><button class="primary" id="gifts-close">Вернуться</button></footer>`);
  function inspect(button){
    if(button.getAttribute('aria-pressed')==='true')return;
    const key=button.dataset.school,rank=hero.devotion[key];
    const god=DEITIES[key],id=schoolGift(key),gift=GIFTS[id];
    const changes=MUTATIONS[key].map((text,i)=>
      `<li class="${i<rank?'active':''}"><button data-rank="${i+1}" title="Показать ступень ${i+1}">
        <span>${['I','II','III'][i]}</span>${text}
        <svg viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M1 10Q12 -4 23 10Q12 24 1 10Z"/><circle cx="12" cy="10" r="4"/>
        </svg></button></li>`).join('');
    const perks=growth.hero.filter(([code])=>SCHOOLS[code]===key&&hero.perks.has(code));
    const talents=perks.length?
      `<details class="ev-history"><summary>Изучено · ${perks.map(([,name])=>name).join(' · ')}</summary>
       ${perks.map(([,name,text])=>'<p><b>'+name+'</b> · '+text+'</p>').join('')}</details>`:
      '<p class="ev-history">Каждый талант этой школы и дар божества дают по одной ступени.</p>';
    const altar=run.visited.has(key)?'Алтарь ждёт вашей молитвы.':'Найдите алтарь в тюрьме.';
    panel.querySelector('.ev-record').innerHTML=
      `<ol>${changes}</ol>
       ${talents}
       <div class="ev-gift" title="${gift?gift.look:god.title}">
         ${id?giftEmblem(id):schoolSigil(key)}
         <div><strong>${god.name} · ${gift?gift.name:god.title}</strong>
         ${gift?`<span class="vow-gain">${gift.benefit}</span><span class="vow-loss">${gift.cost}</span>`
           :`<span>${altar} За побег можно принять один из двух даров божества.</span>`}</div>
       </div>`;
    select(button);
  }
  for(const button of panel.querySelectorAll('[data-school]')){
    button.onclick=()=>inspect(button);
    if(button.dataset.school===initial)inspect(button);
  }
  $('#gifts-close').onclick=closePanel;
}
