'use strict';

// Engraved emblems share a coloured inlay, with a different silhouette per gift.
function giftEmblem(id){
  const marks={
    tentacles:`<path fill="none" stroke-width="4" d="M32 57C19 49 24 31 16 26S2 36 11 36q5 0 3-4M32 57C45 49 40 31 48 26S62 36 53 36q-5 0-3-4M32 46C34 24 21 21 20 12M32 46C30 24 43 21 44 12"/><path d="M32 3l5 11-5 8-5-8zM25 51l7 3 7-3-7 10z"/>`,
    chorus:`<g fill="none" stroke-width="2.8"><ellipse cx="32" cy="33" rx="26" ry="10"/><ellipse cx="32" cy="33" rx="26" ry="10" transform="rotate(58 32 33)"/><ellipse cx="32" cy="33" rx="26" ry="10" transform="rotate(-58 32 33)"/></g><path d="m32 26 5 7-5 7-5-7z"/>`,
    mirror:`<path fill-opacity=".12" stroke-width="2" d="M32 4 9 14l4 24 19 21 19-21 4-24z"/><path d="m32 8 3 18 15 3-15 3-3 19-3-19-15-3 15-3zM43 12l2 5 4 1-4 1-2 5-1-5-4-1 4-1z"/>`,
    cinders:`<path d="M32 59C2 45 12 35 13 18q3 10 8 12C26 19 34 15 29 3q17 11 14 27l9-10Q59 46 32 59Z" fill-opacity=".23"/><path d="M32 55Q17 44 25 36q-1 5 4 6l6-19q3 13 8 17l-3 8z"/>`,
    bloodbond:`<path d="M31 4Q17 29 17 38q3 18 15 18t15-18Q47 29 31 4Z" fill-opacity=".28"/><path d="m32 26 5 15-5 7-5-7z"/><path d="M7 32Q39 50 54 28M10 44Q31 55 54 37" stroke-width="3" fill="none"/>`,
    rift:`<path d="m27 4-7 19 7 11-15 26 6-24-7-11zm10 0 7 19-7 11 15 26-6-24 7-11zM32 19l3 11-3 17-3-17z"/><ellipse cx="32" cy="32" rx="29" ry="9" fill="none" transform="rotate(-19 32 32)"/>`,
    grace:`<ellipse cx="32" cy="34" rx="26" ry="10" fill="none" stroke-width="3"/>
      <path d="m32 4 3 13-3 5-3-5zM15 11l8 7-1 4-4-2zm34 0-8 7 1 4 4-2zM32 23l3 9 8 2-8 2-3 9-3-9-8-2 8-2zM13 46l12 4-2 3zm38 0-12 4 2 3zM32 48l3 4-3 8-3-8z"/>`,
    marble:`<path d="m10 15 13-7 9 7 9-7 13 7-6 12-2 19-14 11-14-11-2-19z" fill-opacity=".2"/>
      <path d="m11 18 4 11 15 5-6-14-4-7zm42 0-4 11-15 5 6-14 4-7zM18 34l12 5v5L19 39zm28 0-12 5v5l11-5zM20 44l10 5 2 5 2-5 10-5-12 12zM32 17l4 5-4 8-4-8z"/>`,
    horns:`<path d="M26 46C5 40 0 23 11 5c-1 15 7 21 18 24L20 31l9 4zM38 46c21-6 26-23 15-41 1 15-7 21-18 24l9 2-9 4z"/>
      <path d="m32 10 4 11-4 6-4-6zm0 30 4 10-4 10-4-10z"/>`,
    claws:`<path d="M4 49Q10 21 31 10L19 30l-6 1 3 3zm11 8Q23 20 48 6L34 29l-8 3 4 3zm17-2q8-26 28-36L48 37l-6 1 3 3z"/>`,
    longarms:`<path d="m23 5 2 21-9 14 4 5-3 11-5-3-3-10 9-22zm18 0-2 21 9 14-4 5 3 11 5-3 3-10-9-22z"/>
      <path d="m32 14 4 15-4 18-4-18zM24 36l-2 6 5 9m13-15 2 6-5 9M4 39l5-4m51 4-5-4" fill="none"/>`,
    blink:`<path d="m32 3 12 19-12 38-12-38zM11 20l8 8 4 17-11-10zm42 0-8 8-4 17 11-10z" fill-opacity=".35"/>
      <path d="m32 3 2 19-2 38-2-38zm-12 19h24l-12 6zM13 7l2 6 5 2-5 1-2 5-1-5-5-1 5-2zm37 39 2 5 6 2-6 1-2 6-1-6-5-1 5-2z"/>`
  };
  return `<svg class="vow-mark" viewBox="0 0 80 80" aria-hidden="true">
    <defs><linearGradient id="inlay-${id}" x2=".25" y2="1">
      <stop stop-color="#fffbea"/><stop offset=".42" stop-color="currentColor"/>
      <stop offset=".65" stop-color="#fff4cc"/><stop offset="1" stop-color="currentColor"/>
    </linearGradient></defs>
    <g fill="none" stroke="currentColor" stroke-width=".8">
      <circle cx="40" cy="40" r="36" opacity=".6"/>
      <circle cx="40" cy="40" r="33.5" opacity=".4" stroke-dasharray="1 3"/>
      <path d="m40 0 3 4-3 4-3-4zM40 72l3 4-3 4-3-4zM0 40l4-3 4 3-4 3zm72 0 4-3 4 3-4 3z" fill="currentColor"/>
    </g>
    <g transform="translate(11.2 11.2) scale(.9)" stroke-width="1.6" stroke-linejoin="round" stroke="url(#inlay-${id})" fill="url(#inlay-${id})">${marks[id]}</g>
  </svg>`;
}

function openShrine(key=run.map){
  if(ironCore(run.hero))return say('Боги отвернулись от чёрного доспеха.');
  const god=DEITIES[key],before=run.hero.devotion[key];
  const devotion=raisedDevotion(run.hero,key,3),after=devotion[key];
  const change=after>before?before+' → '+after+' · '+MUTATIONS[key][after-1]:after+' · Высшая ступень';
  const wing='<svg aria-hidden="true"><use href="#wing"/></svg>';
  const prior=schoolGifts(run.hero,key)[0];
  const gifts=prayerChoices(run.hero,key).map(id=>{
    const item=GIFTS[id];
    return `<button data-vow="${id}" aria-pressed="false">
      ${giftEmblem(id)}
      <span><strong>${item.name}</strong>
        <span class="vow-gain">${item.benefit}</span>
        ${item.cost?'<span class="vow-loss">'+item.cost+'</span>':''}
      </span><i aria-hidden="true"></i>
    </button>`;
  }).join('');
  const dust=Array.from({length:42},(_,i)=>
    `<i style="left:${7+i*19%87}%;bottom:${i*23%66}%;animation-delay:-${i*29%83/10}s;animation-duration:${3+i%6}s"></i>`
  ).join('');
  const quote=prior?{
    spiral:prior==='longarms'?'Ты уже дотянулся до свободы. Тебе всё ещё нужны пальцы?':'Сделай ещё шаг. Я согну для тебя камень и небо.',
    solace:'Ты принёс мой свет в эту тьму. Поделишься им?',
    ruin:'Я помню вкус твоей крови. Поговорим о новой цене?'
  }[key]:god.quote;
  show('shrine',god.name,`<div class="vow" style="--light:${god.color}">
    <div class="vow-vision">
      <img alt="">
      <div class="vow-rays"></div>
      <div class="vow-seal"></div>
      <canvas width="640" height="640" aria-label="Узник после молитвы"></canvas>
      <div class="vow-dust" aria-hidden="true">${dust}</div>
      <div class="vow-look" aria-live="polite"></div>
    </div>
    <div class="vow-rite">
      <header>
        <div class="ornament">${wing}${god.side}${prior?' · Вторая молитва':''}${wing}</div>
        <div class="vow-title">${god.title}</div>
        <blockquote>«${quote}»</blockquote>
        ${prior?`<div class="vow-prior">Первый дар «${GIFTS[prior].name}» сохранится</div>`:''}
      </header>
      <div class="vow-list" role="group" aria-label="Выберите один дар">${gifts}</div>
      <footer><button class="vow-exit">Уйти</button><button class="primary" title="Выбранный дар останется с Узником до конца забега"><svg aria-hidden="true"><use href="#sun"/></svg>Помолиться</button></footer>
    </div>
  </div>`);
  const root=panel.querySelector('.vow');
  root.querySelector('img').src=maps[key].src;
  root.querySelector('.vow-title').before(panel.querySelector('h2'));
  const choices=[...root.querySelectorAll('[data-vow]')];
  const modelCanvas=root.querySelector('canvas');
  const context=modelCanvas.getContext('2d');
  const pray=root.querySelector('.primary');
  let selected;
  function select(button){
    const id=button.dataset.vow;
    if(selected===id)return;
    if(selected)sound('click');
    selected=id;
    for(const option of choices)option.setAttribute('aria-pressed',String(option===button));
    root.querySelector('.vow-look').innerHTML=`<strong>${GIFTS[id].look}</strong><span>${god.side} · ${change}</span>`;
    // Preview the active loadout plus one prospective gift, without mutating it.
    const model=createModel(run.hero);
    if(id==='tentacles')model.dir=1.58;
    model.gear=actorGear(run.hero,run.hero.worn,[...run.hero.gifts,id],devotion);
    context.setTransform(2,0,0,2,320,320);
    context.clearRect(-160,-160,320,320);
    drawModel(context,model,.2,286);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      modelCanvas.animate([{opacity:.35},{opacity:1}],{duration:230});
    }
  }
  choices.forEach(option=>option.onclick=()=>select(option));
  select(choices[0]);
  pray.onclick=()=>{
    if(run.pray(selected))back();
  };
  root.querySelector('.vow-exit').onclick=back;

  // The game's Tab and arrow bindings are suspended within this dialog.
  const buttons=[...panel.querySelectorAll('button')];
  root.tabIndex=-1;
  root.focus({preventScroll:true});
  const navigate=e=>{
    if(e.code==='Space'&&e.target.matches('button'))e.stopPropagation();
    if(e.key==='Tab'){
      e.stopPropagation();e.preventDefault();
      const from=buttons.indexOf(document.activeElement),n=buttons.length;
      buttons[(from<0?(e.shiftKey?n-1:1):(from+(e.shiftKey?-1:1)+n)%n)].focus();
    }else if(['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(e.key)){
      e.stopPropagation();e.preventDefault();
      if(e.repeat)return;
      const other=choices.find(option=>option.dataset.vow!==selected);
      select(other);other.focus();
    }
  };
  root.onkeydown=navigate;
  panel.querySelector('.close').onkeydown=navigate;
}
