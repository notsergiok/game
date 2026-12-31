'use strict';

const ironSigil=`<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5">
  <path d="M32 3 52 16 48 43 32 61 16 43 12 16Z M24 7 11 32 32 54 53 32 40 7 M32 4V60"/>
  <path d="m18 22 14 7 14-7-8 13-6 10-6-10Z" fill="#24191b"/>
  <path d="m32 23 5 8-5 9-5-9Z" fill="currentColor"/>
</svg>`;
let ironOrigin='',ironFromBag=false;
function ironBindDialog(){
  show('ironBind','Щелчок',`
    <div class="ib-voice"><div></div><blockquote><b>Друг</b>
      <span>Что? Опять? Второй раз мы это точно не переживем</span></blockquote></div>
    <p>Железо сомкнулось. Боги отозвали дары. ${run.pending.length?'Очки навыков возвращены. ':''}Каждый пятый ранг благословения запечатает ещё одну ячейку.</p>
    <div class="menu"><button id="iron-path" class="primary">Чёрный доспех</button>
    <button id="iron-story">Двое в железе · Летопись</button><button id="iron-inv">К снаряжению</button></div>`);
  $('#iron-story').onclick=()=>openLore('ironBind');
  $('#iron-path').onclick=()=>ironScreen();
  $('#iron-inv').onclick=back;
}

// The same workshop opens from the armour tree or any sealed slot. Changing
// the selected branch is free. Only the button below the preview spends praise.
function temperWorkshop(root,h,slot,onInspect,onForged){
  const parts=Object.keys(IRON_TEMPER);
  if(!parts.includes(slot))slot=parts.find(k=>temperPreview(h,k))||'off';
  const part=h.worn[slot],next=temperPreview(h,slot),cost=next&&TEMPER_COST[next.temper-1];
  const affordable=next&&run.praise>=cost;
  const tabs=parts.map(k=>{
    const rank=h.worn[k].temper||0;
    return '<button data-branch="'+k+'" aria-pressed="'+(k===slot)+'" aria-label="'+
      IRON_TEMPER[k].name+' · '+rank+' из 3">'+IRON_TEMPER[k].name+
      '<span aria-hidden="true">'+'◆'.repeat(rank)+'◇'.repeat(3-rank)+'</span></button>';
  }).join('');
  root.innerHTML='<div class="ir-branches">'+tabs+'</div><div class="ir-next">'+
    '<b>'+(next?'Ступень '+next.temper+' · ':'Высшая ступень · ')+
    (next||part).name+'</b> '+(next||part).temperText+'</div>'+
    '<div class="ir-price"><span>Похвала · '+run.praise+'</span>'+
    (next?'<button class="primary" data-temper="'+slot+'" '+(affordable?'':'disabled')+'>'+
      (affordable?'Закалить за '+cost:'Нужно '+cost)+'</button>':'<b>Закалено</b>')+'</div>';
  for(const button of root.querySelectorAll('[data-branch]'))button.onclick=()=>{
    onInspect(button.dataset.branch);
  };
  const button=root.querySelector('[data-temper]');
  if(button)button.onclick=()=>{if(run.temper(slot))onForged(slot);};
}

function ironScreen(){
  const h=run.hero,core=ironCore(h);
  if(!core)return;
  if(mode!=='lore'){
    ironFromBag=mode==='equipment'||mode==='ironBind';
    if(mode!=='ironBind')ironOrigin=ironFromBag?menuFrom:mode;
  }
  show('iron','Чёрный доспех',`
    <div class="ir-head">Боги молчат · Каждая гибель врага даёт 1 похвалу</div>
    <div class="ir-layout">
      <section class="ir-body">
        <h3>Печати <span id="ir-rank"></span></h3>
        <div class="ir-gallery">
          <div class="ir-stand">${ironSigil}<canvas width="720" height="720"></canvas><small></small></div>
          <div class="ir-stages">${IRON_STAGES.map((s,i)=>`<button data-stage="${i}"><b>+${s.rank}</b>${s.ability}</button>`).join('')}</div>
        </div>
        <div id="ir-detail" aria-live="polite"></div>
        <div class="ir-workshop" hidden></div>
        <div class="ir-forge"><span></span><button class="primary" id="iron-bless"></button></div>
      </section>
      <section class="ir-skills">
        <h3>Навыки <span id="ir-points"></span></h3>
        <div id="ir-talents"></div>
      </section>
    </div>
    <button id="iron-story">Двое в железе · Летопись</button>`);
  $('#iron-story').onclick=()=>openLore('iron');
  const model=createModel(h),ctx=$('.ir-stand canvas').getContext('2d');
  const stages=[...panel.querySelectorAll('[data-stage]')];
  const workshop=$('.ir-workshop');
  function inspect(i,preview=null){
    const s=IRON_STAGES[i],future=s.rank>core.rank;
    stages.forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
    const worn={...h.worn};
    // Preview only the armour built up to this seal, without changing the run.
    const current=s.rank===IRON_MAX&&core.rank===IRON_MAX;
    if(!current)for(const stage of IRON_STAGES){
      if(stage.rank<=s.rank)worn[stage.slot]=IRON_PARTS[stage.id];
      else if(worn[stage.slot]?.iron)worn[stage.slot]=null;
    }
    if(worn.off?.iron&&worn.main?.twoHanded)worn.main=CATALOG.club;
    if(preview)worn[preview.slot]=preview;
    model.gear={...actorGear(h,worn),ironRank:s.rank};
    model.inspect=current;
    model.dir=model.inspect?1.56:.94;
    ctx.setTransform(2,0,0,2,360,360);ctx.clearRect(-180,-180,360,360);
    drawModel(ctx,model,.2,304);
    $('.ir-stand small').textContent=preview?'Примерка · '+IRON_TEMPER[preview.slot].name:future?'Предпросмотр +'+s.rank:i===Math.floor(core.rank/5)?'Сейчас':'Облик +'+s.rank;
    $('#ir-detail').innerHTML=`<strong>${s.name} · ${SLOTS[s.slot]}</strong>
      <p>${s.description}</p>`;
  }
  stages.forEach((b,i)=>b.onclick=()=>inspect(i));
  function temper(slot,preview=false){
    const show=k=>temper(k,true);
    const apply=k=>{temper(k);flash();};
    temperWorkshop(workshop,h,slot,show,apply);
    inspect(IRON_STAGES.length-1,preview&&temperPreview(h,slot));
  }
  function forge(){
    const cost=run.blessCost(core),next=IRON_STAGES.find(s=>s.rank>core.rank);
    $('#ir-rank').textContent='+'+core.rank+' / '+IRON_MAX;
    for(const [i,b] of stages.entries()){
      b.classList.toggle('awakened',core.rank>=IRON_STAGES[i].rank);
      b.classList.toggle('upcoming',IRON_STAGES[i]===next);
    }
    if(core.rank===IRON_MAX){
      $('.ir-forge').hidden=true;workshop.hidden=false;
      return temper();
    }
    $('.ir-forge span').textContent='Похвала · '+run.praise;
    $('#iron-bless').disabled=cost===null||run.praise<cost;
    $('#iron-bless').textContent='Благословить +1 за '+cost;
    inspect(Math.floor(core.rank/5));
  }
  $('#iron-bless').onclick=()=>{
    if(!run.bless(core))return;
    forge();
    if(core.rank%5===0)flash();
  };
  function flash(){
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      ctx.canvas.animate([{filter:'brightness(1)'},{filter:'brightness(1.7) drop-shadow(0 0 9px #ff7945)'},{filter:'brightness(1)'}],{duration:470});
    }
  }
  function talents(){
    $('#ir-points').textContent='Очки · '+run.pending.length;
    $('#ir-talents').innerHTML=IRON_TALENTS.map(([id,name,desc],i)=>{
      const active=h.perks.has(id),ready=ironAvailable(h,i);
      const label=active?'Изучено':ready?'Изучить за 1 очко':'Нужен навык «'+IRON_TALENTS[i-1][1]+'»';
      return (i%3===0?`<h4>${['Клинок','Заслон','Связь'][i/3]}</h4>`:'')+
        `<button data-iron-talent="${id}" title="${label}" aria-label="${name}. ${desc} ${label}" class="${active?'learned':ready?'ready':''}" ${ready&&run.pending.length?'':'disabled'}>
        <i aria-hidden="true">${talentGlyph(id)}</i><span><b>${name}</b> ${desc}</span><small aria-hidden="true">${active?'✓':ready?'+':'◇'}</small></button>`;
    }).join('');
    for(const btn of panel.querySelectorAll('[data-iron-talent]'))btn.onclick=()=>{
      if(run.learn(btn.dataset.ironTalent)){sound('bell',h,.6);talents();hudUpdate();}
    };
  }
  forge();talents();
}
