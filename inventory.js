'use strict';

// A single selection controls the inspector. The codex never sends item templates
// to the run — only an actual item in the backpack can be equipped or dropped.
function inventoryView(initialTab) {
  const rarity=['Обычное','Добротное','Магическое','Легендарное'];
  const damageTypes={blunt:'Дробящий',pierce:'Колющий',cut:'Рубящий',arcane:'Магический'};
  const catalog=Object.values(CATALOG);
  const categories={
    all:['Все',()=>true],
    weapons:['Оружие',item=>item.slot==='main'&&!item.ally],
    ally:['Луки',item=>item.ally],
    shields:['Щиты',item=>item.slot==='off'],
    armor:['Доспехи',item=>!['main','off','back'].includes(item.slot)],
    back:['За спиной',item=>item.slot==='back']
  };
  const glyphs={
    main:'M8 24 24 4l5-1-1 5L12 25m-6-7 9 9m-6-5-6 6 2 2 6-6',
    off:'M16 3 4 8c0 12 5 17 12 21 7-4 12-9 12-21ZM16 7v18M8 11h16',
    helm:'M6 18V13a10 10 0 0 1 20 0v5l-3 9-4 1V17l6-3M6 14l7 3v11l-4-1ZM16 4v9',
    chest:'M11 4 4 7 3 15l6 1 1 12h12l1-12 6-1-1-8-7-3c-1 6-9 6-10 0ZM9 16l7 3 7-3M10 23h12',
    legs:'M7 4h18v23l-7 1-2-15-2 15-7-1ZM7 9h18M8 20h6m4 0h6',
    boots:'M7 4h14l-1 14 8 5v4H5l2-9ZM7 8h14M6 22l8-2M5 25h22',
    arms:'M5 11 17 3l9 15-8 8-4-1ZM8 14l11-7m-6 15 10-8M5 11l1 6 7 9 5 1',
    gloves:'M10 17 5 13l-2 2 8 11v3h12v-4l5-9V7h-4v9-12h-5v10V3h-5v12-9h-4ZM11 25h12',
    back:'M11 4h10l3 4 5 18-8-1-5 3-5-3-8 1L8 8ZM8 8h16M13 11l-3 11m9-11 3 11'
  };
  const label={damage:'Урон',range:'Дальность',interval:'Интервал',armor:'Защита',speed:'Скорость',block:'Цена блока'};
  const attributes={...label,guard:'Экономия блока'};
  const statValue=(key,n)=>{
    if(n==null || !Number.isFinite(n))return '—';
    if(key==='interval'||key==='parry')return Number(n.toFixed(3)).toString().replace('.',',')+' с';
    if(key==='speed')return (n>0?'+':'')+n+'%';
    if(key==='armor')return n+'%';
    return n;
  };
  let tab,actor,category='all',selection,drag,observer,confirming;
  const facing={hero:0,ally:0};
  let fitting,skipHover;
  const found=item=>run.found.has(item.id);
  const codexStatus=item=>{
    if(Object.values(run.hero.worn).some(i=>i?.id===item.id))return 'На Узнике';
    if(Object.values(run.ally.worn).some(i=>i?.id===item.id))return 'На Друге';
    if(run.bag.some(i=>i.id===item.id))return 'В рюкзаке';
    if(run.drops?.some(drop=>drop.item.id===item.id))return 'На полу';
    return found(item)?'Найдено':'Не найдено';
  };
  const itemType=item=>item.slot==='main'?(item.twoHanded?'Двуручное оружие':'Одноручное оружие'):
    item.slot==='off'?'Щит':item.slot==='back'&&item.back!=='cape'?'За спиной':SLOTS[item.slot];
  // A lone off-hand weapon would be moved to the primary hand by the game.
  // Mark a target only when the item would actually stay in that socket.
  const fits=(item,slot)=>tab==='hero'&&!!item&&run.preview(item,slot)?.[slot]===item;
  const itemArt=item=>'<canvas width="128" height="128" aria-hidden="true" data-icon="'+item.id+'"></canvas>'+
    (item.temper||item.rank?'<sup>+'+(item.temper||item.rank)+'</sup>':'');
  const emptyArt=slot=>'<svg viewBox="0 0 32 32" aria-hidden="true"><path d="'+glyphs[slot]+'"/></svg>';
  const quality=item=>item?'rarity-'+(item.rarity||0)+(item.iron?' inv-iron':''):'vacant';
  const symbol=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
  const learned=()=>(tab==='hero'&&ironCore(actor)?IRON_TALENTS:growth[tab]).filter(([key])=>actor.perks.has(key));
  const hasGreatSword=gear=>[gear.weapon,gear.offhand].some(id=>id==='hellfire'||id==='angelLight');
  function turn(step,display=fitting||actor){
    facing[tab]=(facing[tab]+step)%16;
    const model=createModel(display);
    model.inspect=true;
    model.dir=(tab==='hero'?model.gear.feathers?1.56:1.23:1.55)+facing[tab]*Math.PI/8;
    const ctx=$('#tryon').getContext('2d');
    // Keep the origin between the feet. Fitting the entire silhouette would
    // shrink the body whenever the player turned a polearm towards the camera.
    ctx.resetTransform();
    ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
    const great=hasGreatSword(model.gear),tentacles=hasGift(display,'tentacles');
    const g=model.gear;
    const zoom=g.bladeRank?2.63-g.bladeRank*.16:g.feathers?2.45:great?2.16:tentacles?2.35:g.weapon==='ironSword'?2.7:2.84;
    ctx.setTransform(zoom,0,0,zoom,280,great||tentacles?454:490);
    drawModel(ctx,model,.2,0);
  }
  function arrow(step){
    const text=step<0?'Повернуть влево':'Повернуть вправо';
    return '<button class="inv-turn" data-turn="'+step+'" aria-label="'+text+'" title="'+text+'">'+
      '<svg viewBox="0 0 24 24"><path d="M4 11h16M12 4l8 7-8 7 2-7z" fill="currentColor"/>'+
      '<path d="M7 6l5 5-5 5M3 11h12" fill="none" stroke="currentColor"/></svg></button>';
  }
  // A stationary base and one scale per outfit keep rotations and the
  // relative sizes of the two characters legible, even with a long spear.
  function openStudy(){
    const dialog=$('#inv-study');
    const names={hero:'Узник',ally:'Друг'};
    const views=['hero','ally'].map(key=>{
      const a=run[key],model=createModel(a);
      model.inspect=true;
      return {key,model};
    });
    const section=({key})=>'<button data-look="'+key+'" aria-label="Рассмотреть · '+names[key]+'">'+
      '<span class="study-title">'+names[key]+'<small>Уровень '+run[key].level+'</small></span>'+
      '<canvas width="860" height="950"></canvas></button>';
    dialog.innerHTML='<button class="tool close" aria-label="Закрыть">'+symbol('cross')+'</button>'+
      '<div class="study-pair">'+views.map(section).join('')+'</div>'+
      '<div class="study-turn">'+arrow(-1)+'<span>Повернуть</span>'+arrow(1)+'</div>'+
      '<p>Нажмите на фигуру, чтобы приблизить</p>';
    const pair=dialog.querySelector('.study-pair');
    const caption=dialog.querySelector('p');
    const ctxs=Array.from(pair.querySelectorAll('canvas'),c=>c.getContext('2d'));
    let solo='',pointerId,startX,angle=0,dragged=false;
    function rotate(by){
      angle+=by;
      views.forEach(({key,model},i)=>{
        const c=ctxs[i];
        if(solo&&solo!==key)return;
        model.dir=(key==='hero'?model.gear.feathers?1.56:1.18:1.92)+angle;
        const g=model.gear;
        const large=key==='hero'&&(g.twoHanded||g.weapon==='ironSword'||g.gifts?.includes('tentacles')||g.back?.includes('Wings')||
          Math.max(...Object.values(g.devotion||{}))>=18);
        model.closeUp=!!solo;
        const width=solo?1400:860;
        if(c.canvas.width!==width)c.canvas.width=width;
        const zoom=solo?8.6:g.bladeRank?4.1-.23*g.bladeRank:g.feathers?3.77:hasGreatSword(g)?3.29:g.weapon==='ironSword'?4.12:large?4.35:5.52;
        c.resetTransform();c.clearRect(0,0,width,950);
        c.setTransform(zoom,0,0,zoom,width/2,solo?(key==='hero'?1190:1130):large?804:841);
        drawModel(c,model,.2,0);
      });
    }
    pair.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      startX=e.clientX;pointerId=e.pointerId;dragged=false;
      e.target.setPointerCapture(pointerId);
    };
    pair.onpointermove=e=>{
      if(pointerId!==e.pointerId||!e.target.hasPointerCapture(pointerId))return;
      const dx=e.clientX-startX;
      if(!dragged&&Math.abs(dx)<5)return;
      dragged=true;startX=e.clientX;
      rotate(dx*Math.PI/Math.max(120,pair.clientWidth*.34));
    };
    dialog.onclick=e=>{
      e.stopPropagation();
      const button=e.target.closest('button');
      if(e.target===dialog||button?.classList.contains('close'))dialog.close();
      else if(button?.dataset.turn)rotate(Number(button.dataset.turn)*Math.PI/8);
      else if(button?.dataset.look&&(!dragged||!e.detail)){
        solo=solo?'':button.dataset.look;
        for(const child of pair.children)child.hidden=!!solo&&child.dataset.look!==solo;
        pair.classList.toggle('solo',!!solo);
        caption.textContent=solo?'Нажмите на фигуру, чтобы увидеть обоих':'Нажмите на фигуру, чтобы приблизить';
        rotate(0);
      }
    };
    dialog.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();rotate((e.key==='ArrowLeft'?-1:1)*Math.PI/8);
      }
      if(e.code==='KeyI')dialog.close();
    };
    dialog.showModal();
    rotate(0);
  }
  function paintIcon(node){
    const ctx=node.getContext('2d');
    ctx.translate(64,64);ctx.scale(1.85,1.85);
    const id=node.dataset.icon,part=IRON_PARTS[id];
    drawLootIcon(ctx,CATALOG[id]||actor?.worn[part?.slot]||part);
  }
  function paint(root){
    // Render the first page immediately. Further down the codex, prepare
    // each item just before it scrolls into view.
    const list=root.querySelector('.inv-list,.inv-pack');
    if(list&&window.IntersectionObserver)observer=new IntersectionObserver((entries,self)=>{
      for(const entry of entries)if(entry.isIntersecting){
        self.unobserve(entry.target);
        paintIcon(entry.target);
      }
    },{root:list,rootMargin:'96px'});
    root.querySelectorAll('canvas[data-icon]').forEach((node,i)=>{
      if(observer&&i>=14&&list?.contains(node))observer.observe(node);
      else paintIcon(node);
    });
    const figure=root.querySelector('#tryon');
    if(figure){
      turn(0);
      let start;
      figure.onpointerdown=e=>{
        if(e.button!==0||drag||!e.isPrimary)return;
        start=e.clientX;
        figure.setPointerCapture(e.pointerId);
      };
      figure.onpointermove=e=>{
        if(!figure.hasPointerCapture(e.pointerId))return;
        const unit=Math.max(13,figure.clientWidth/13);
        const steps=Math.trunc((e.clientX-start)/unit);
        if(steps){turn(steps);start+=steps*unit;}
      };
    }
  }
  function wornSlot(slot){
    const locked=slot==='off' && needsBoth(actor,actor.worn.main);
    const item=actor.worn[locked?'main':slot];
    const name=locked?'Обе руки':SLOTS[slot];
    const title=SLOTS[slot]+' · '+(locked?'Занято · ':'')+(item?.name||'Свободно')+
      (item?.iron?' · Нельзя снять · '+(ironCore(actor)?.rank===IRON_MAX?'Закалка':'Благословение доспеха'):'');
    const seal=item?.iron?'<svg class="inv-seal" viewBox="0 0 16 16" aria-hidden="true">'+
      '<path d="M5 8V5a3 3 0 0 1 6 0v3" fill="none"/><rect x="3" y="7" width="10" height="7" rx="1"/></svg>':'';
    return '<button class="worn-slot '+quality(item)+(locked?' occupied':'')+'" data-slot="'+slot+'" title="'+title+
      '" aria-label="'+title+'"><span class="socket">'+(item?itemArt(item)+seal:emptyArt(slot))+'</span><span>'+name+'</span></button>';
  }
  // Show the actual reach of each hand in a right-left-right combo.
  function handStats(weapon,worn,wearer=actor){
    const {damage,range,interval}=weaponStats(wearer,weapon,!!worn.off?.weapon);
    return {damage:Math.round(damage),range:Math.round(range),interval:+interval.toFixed(3)};
  }
  function metrics(display){
    const stats=calcStats(display);
    const pair=tab==='hero'&&!!display.worn.off?.weapon;
    const hands=a=>[a.worn.main,a.worn.off].map(weapon=>handStats(weapon,a.worn,a));
    const values=pair?hands(display):[stats];
    const before=tab==='hero'&&actor.worn.off?.weapon?hands(actor):[actor.stats];
    return Object.entries(label).map(([key,name])=>{
      if(key==='block'&&tab==='ally')return '<div><dt>Здоровье</dt><dd>'+actor.hp+' / '+actor.max+'</dd></div>';
      const weapon=['damage','range','interval'].includes(key);
      const paired=weapon&&pair;
      const cells=(weapon?values:[stats]).map((row,i)=>{
        const base=weapon?(before[i]||before[0]):actor.stats;
        const change=(row[key]-base[key])*(key==='interval'||key==='block'?-1:1);
        const arrow=paired?'':change>0?'↑ ':change<0?'↓ ':'';
        const value=statValue(key,row[key]);
        const text=paired&&key==='interval'&&!i?value.replace(' с',''):value;
        return change?'<span class="'+(change>0?'higher':'lower')+'">'+arrow+text+'</span>':text;
      });
      return (paired?'<div class="paired" title="Правая / левая рука"><dt>'+name+' П/Л':'<div><dt>'+name)+
        '</dt><dd>'+cells.join(' / ')+'</dd></div>';
    }).join('');
  }
  function board(){
    return '<div class="inv-person"><div class="inv-outfit">'+
      '<div class="inv-rack">'+['helm','chest','legs','boots'].map(wornSlot).join('')+'</div>'+
      '<div class="inv-stage"><div class="inv-figure">'+symbol('sun')+
      '<canvas id="tryon" width="560" height="560" aria-label="'+(tab==='hero'?'Узник':'Друг')+'"></canvas>'+arrow(-2)+
      '<button data-study title="Рассмотреть обоих героев">'+symbol('expand')+'Облик</button>'+arrow(2)+'</div>'+
      '<div class="inv-hands">'+wornSlot('main')+wornSlot('off')+'</div></div>'+
      '<div class="inv-rack">'+['back','arms','gloves'].map(wornSlot).join('')+'</div></div>'+
      '<dl class="inv-stats">'+metrics(actor)+'</dl></div>';
  }
  function talents(){
    const skills=learned();
    return '<h3>Таланты</h3>'+(skills.length?skills.map(([,name,desc,pic])=>
      '<div class="inv-talent"><i class="pic p'+pic+'"></i><div><b>'+name+'</b><p>'+desc+'</p></div></div>').join(''):
      '<p>Первый талант откроется после второй победы.</p>');
  }
  function pack(){
    if(tab==='ally')return '<section class="inv-training"><div class="inv-autonomy"><i class="pic p1"></i><div><h3>Друг · Загадочная лучница</h3>'+
      '<p>Спутница сама выбирает таланты и снаряжение. Вещи из вашего рюкзака она не берёт.</p></div></div>'+talents()+'</section>';
    let cells=run.bag.map((item,i)=>'<button data-bag="'+i+'" class="socket '+quality(item)+'" title="'+item.name+
      '" aria-label="'+item.name+'">'+itemArt(item)+'</button>').join('');
    cells+='<i class="socket blank" aria-hidden="true"></i>'.repeat(Math.max(0,30-run.bag.length));
    const hint=run.drops.some(drop=>!drop.auto)?'Нажмите на выложенный предмет, чтобы забрать его.':
      'Подойдите к добыче, чтобы забрать её.';
    const bulkTitle='Утилизировать всё из рюкзака, кроме легендарных и проклятых вещей';
    return '<section class="inv-storage"><div class="inv-line"><h3>Рюкзак</h3><span>'+run.bag.length+'</span>'+
      '<button data-recycle-all aria-label="'+bulkTitle+'" title="'+bulkTitle+'"'+
      (run.recyclable().length?'':' disabled')+'>Утилизировать всё</button>'+
      '<strong title="Утилизируйте ненужные вещи и тратьте похвалу на благословения.">'+symbol('sun')+'Похвала <b>'+run.praise+'</b></strong></div>'+
      '<div class="inv-pack">'+cells+(run.bag.length?'':'<span class="inv-empty">'+hint+'</span>')+'</div>'+
      '<div class="inv-hint" aria-live="polite">'+(run.bag.length?dragHint():'Утилизируйте ненужные вещи, чтобы получить похвалу.')+'</div></section>';
  }
  function codex(){
    const filters=Object.entries(categories).map(([id,[name]])=>
      '<button data-kind="'+id+'" aria-pressed="'+(id===category)+'">'+name+'</button>').join('');
    const items=catalog.filter(categories[category][1]).map(item=>
      '<button data-catalog="'+item.id+'" class="inv-entry '+quality(item)+'">'+
      '<span class="socket">'+itemArt(item)+'</span><span><b>'+item.name+'</b><small class="'+(found(item)?'known':'')+'">'+codexStatus(item)+'</small></span></button>').join('');
    return '<section class="inv-library"><div class="inv-filters">'+filters+'</div><div class="inv-list">'+
      (items||'<p>Нет предметов в этой категории.</p>')+'</div></section>';
  }
  function current(){
    if(selection.slot){
      const slot=selection.slot==='off' && needsBoth(actor,actor.worn.main)?'main':selection.slot;
      return actor.worn[slot];
    }
    if(selection.bag!=null)return run.bag[selection.bag];
    return CATALOG[selection.catalog];
  }
  function attributesFor(item,worn){
    if(tab!=='hero'||!item.weapon||item.ally)return item;
    return {...item,...handStats(item,worn)};
  }
  function gainFor(key,values,improved){
    const label=values.iron&&key==='armor'?'Защита трусов':key==='armor'?'Защита вещи':attributes[key];
    return label+' '+statValue(key,values[key]??0)+' → <b>'+statValue(key,improved[key])+'</b>';
  }
  function ironProgress(core){
    const stage=IRON_STAGES.find(s=>s.rank>core.rank);
    if(!stage)return '<div class="inv-growth">Саркофаг сомкнулся. Все ячейки запечатаны.</div>';
    const old=actor.worn[stage.slot]||(stage.slot==='off'&&needsBoth(actor,actor.worn.main)?actor.worn.main:null);
    const progress=IRON_STAGES.slice(1).map(s=>{
      const completed=Math.max(0,Math.min(5,core.rank+5-s.rank));
      return '<i style="--filled:'+completed*20+'%"></i>';
    }).join('');
    return '<div class="inv-growth"><div class="inv-progress" aria-hidden="true">'+progress+'</div>'+
      '<b>На +'+stage.rank+' · '+SLOTS[stage.slot]+'</b> · '+stage.ability+
      '<small>'+stage.description+'</small>'+
      (old?'<small>В рюкзак вернётся «'+old.name+'».</small>':'')+'</div>';
  }
  function forge(item,values,worn){
    const cost=run.blessCost(item);
    const next=cost==null?null:run.blessPreview(item);
    const recycle=selection.bag!=null&&!item.iron?run.recycleValue(item):null;
    const improved=next&&attributesFor(next,worn);
    const gain=next?Object.keys(attributes).filter(key=>
      Number.isFinite(improved[key])&&improved[key]!==values[key]).map(key=>
      '<span data-gain="'+key+'">'+gainFor(key,values,improved)+'</span>').join(''):'';
    const grade=!item.iron&&next&&next.rarity!==item.rarity?' · '+rarity[next.rarity]:'';
    const effect=!item.iron&&next?.effectText&&next.effectText!==item.effectText?
      '<span class="inv-new-effect">'+next.effectText.replace(physicalNotes[next.damageType]||'','').trim()+'</span>':'';
    const affordable=next&&run.praise>=cost;
    const blessing=next?'<button data-bless '+(affordable?'':'disabled')+' title="Потратить '+cost+' ед. похвалы">'+
      'Благословить '+symbol('sun')+cost+'</button>':'';
    const salvage=recycle===null?'':'<button data-recycle>Утилизировать '+symbol('sun')+'+'+recycle+'</button>';
    const preview=next?'<div class="inv-gain"><strong class="'+quality(next)+'">Ранг '+next.rank+grade+'</strong>'+gain+effect+
      (affordable?'':'<span class="inv-missing">Не хватает '+(cost-run.praise)+' ед. похвалы</span>')+'</div>':
      '<div class="inv-gain"><strong>Высший ранг</strong></div>';
    return '<div class="inv-forge">'+(item.iron?ironProgress(item):'')+preview+
      ((blessing||salvage)?'<div class="inv-tools">'+blessing+salvage+'</div>':'')+'</div>';
  }
  function recycleOffer(all){
    if(tab!=='hero'||(!all&&selection.bag==null))return null;
    const items=all?[...new Set(run.recyclable())]:[current()];
    const worn=[...Object.values(run.hero.worn),...Object.values(run.ally.worn)];
    if(!items.length||items.some(item=>!item||!run.bag.includes(item)||worn.includes(item)||
      item.ally||item.iron||(all&&item.rarity===3)))return null;
    return {all,items,gain:items.reduce((sum,i)=>sum+run.recycleValue(i),0)};
  }
  function promptRecycle(all){
    const offer=recycleOffer(all);
    if(!offer)return;
    confirming=offer;
    const {items,gain}=offer,n=items.length;
    const word=n%100>=11&&n%100<=14?'вещей':n%10===1?'вещь':n%10>=2&&n%10<=4?'вещи':'вещей';
    const title=all?n+' '+word+' из рюкзака':'«'+items[0].name+'»';
    const warning=all?'Все вещи в рюкзаке, кроме легендарных и проклятых, исчезнут навсегда. Надетые вещи сохранятся.':
      (items[0].rarity===3?'Легендарная вещь':'Вещь')+' исчезнет навсегда.';
    const dialog=$('#inv-confirm');
    dialog.innerHTML=symbol('sun')+'<h3 id="inv-question">Утилизировать '+title+'?</h3>'+
      '<p>'+warning+'</p><strong>Похвала '+run.praise+' → '+(run.praise+gain)+'</strong>'+
      '<div class="inv-tools"><button data-cancel autofocus>Отмена</button>'+
      '<button class="primary" data-confirm'+(all?' data-confirm-all':'')+'>Утилизировать '+symbol('sun')+'+'+gain+'</button></div>';
    dialog.showModal();
  }
  function promptBinding(item){
    const hovering=$('#inv-detail [data-equip]:hover');
    compare(null);
    inspect(selection);
    $('.inv-hint').textContent=dragHint();
    // Closing a modal can dispatch pointerenter at the button under it.
    // Wait for the cursor to leave before offering this fitting again.
    skipHover=hovering&&$('#inv-detail [data-equip]');
    confirming={bind:item};
    const dialog=$('#inv-confirm');
    dialog.innerHTML=symbol('sun')+'<h3 id="inv-question">Надеть «'+item.name+'»?</h3>'+
      '<strong>До конца забега снять их нельзя.</strong>'+
      '<p>Боги отнимут дары и закроют алтари. Очки талантов вернутся. Потратить их можно будет только на чёрный доспех.</p>'+
      '<p>Каждые пять благословений доспех запечатает ещё одну ячейку. Прежняя вещь вернётся в рюкзак. '+
      'На ранге '+IRON_MAX+' доспех займёт все ячейки, включая обе руки.</p>'+
      '<div class="inv-tools"><button data-cancel autofocus>Отмена</button>'+
      '<button class="primary" data-bind>Надеть доспех</button></div>';
    dialog.showModal();
  }
  function closeConfirm(){
    confirming=null;
    $('#inv-confirm').close();
  }
  function confirmRecycle(){
    if(!confirming?.items)return;
    const previous=confirming,offer=recycleOffer(previous.all);
    closeConfirm();
    // Compare item identities, not their base ids. Equipping a copy of the
    // same design or changing the grade invalidates the old confirmation.
    if(!offer||offer.gain!==previous.gain||offer.items.length!==previous.items.length||
      offer.items.some((item,index)=>item!==previous.items[index])){
      build(null,true);
      return;
    }
    const selected=current();
    if(!(offer.all?run.recycleAll():run.recycle(offer.items[0])))return;
    const index=run.bag.indexOf(selected);
    const next=selection.slot?selection:index>=0?{bag:index}:
      run.bag.length?{bag:Math.min(selection.bag,run.bag.length-1)}:null;
    build(next,true);
  }
  function actions(item,values,worn){
    if(tab!=='hero'||!item)return '';
    let buttons='';
    if(selection.slot){
      if(item.iron){
        const core=ironCore(actor);
        if(core.rank===IRON_MAX)return '<div class="inv-controls"><div class="ir-workshop"></div></div>';
        return '<div class="inv-controls">'+forge(core,core,worn)+'</div>';
      }
      const slot=selection.slot==='off'&&needsBoth(actor,item)?'main':selection.slot;
      buttons='<button class="primary" data-remove="'+slot+'">Снять</button>';
    }else{
      if(item.slot==='main'&&!needsBoth(actor,item)){
        if(fits(item,'main'))buttons='<button class="primary" data-equip="main">В правую руку</button>';
        if(fits(item,'off'))buttons+='<button data-equip="off">В левую руку</button>';
      }else if(fits(item,item.slot)){
        buttons='<button class="primary" data-equip="'+item.slot+'">'+(item.slot==='main'?'Взять в обе руки':item.slot==='off'?'В левую руку':'Надеть')+'</button>';
      }
      if(!buttons)buttons='<span class="inv-blocked">'+(item.ally?'Только для Друга':'Ячейка запечатана')+'</span>';
      buttons+='<button data-drop title="Оставить предмет на полу">Выложить</button>';
    }
    return '<div class="inv-controls">'+
      (item.iron?'<div class="inv-blocked">Благословения доступны после надевания. Утилизировать нельзя.</div>':'')+
      '<div class="inv-actions">'+buttons+'</div>'+(item.iron?'':forge(item,values,worn))+'</div>';
  }
  // The right column uses the very same displaced items, simultaneous hand
  // bonus and lost talents as the figure, including the first iron binding.
  function tryOn(worn){
    if(!worn)return actor;
    const display={...actor,worn};
    if(ironCore(display)&&!ironCore(actor)){
      display.gifts=[];
      display.devotion={solace:0,ruin:0,spiral:0};
      display.perks=new Set();
    }
    display.gear=actorGear(display);
    return display;
  }
  function comparison(item,worn){
    const target=worn.off===item?'off':item.slot;
    const both=needsBoth(actor,item),wasBoth=needsBoth(actor,actor.worn.main);
    const old=actor.worn[target==='off'&&wasBoth?'main':target];
    const handSlot=target==='off'||target==='main';
    const canChoose=item.weapon&&fits(item,'main')&&fits(item,'off');
    const hand=canChoose?['main','off'].map(key=>
      '<button data-compare="'+key+'" aria-pressed="'+(target===key)+'" aria-label="Сравнить · '+SLOTS[key]+'">'+
        (key==='main'?'Правая':'Левая')+'</button>').join(''):both?'Обе руки':SLOTS[target];
    const displaced=Object.values(actor.worn).find(o=>o&&o!==old&&!Object.values(worn).includes(o));
    const heading=(piece,name)=>'<th scope="col" class="'+quality(piece)+(piece?.name.length>20?' long':'')+'" title="'+
      (piece?[piece.name,piece.effectText,piece.desc].filter(Boolean).join(' · '):'Свободно')+'">'+
      '<div class="inv-duet-title"><span class="socket">'+(piece?itemArt(piece):emptyArt(target))+'</span>'+
      '<div><small>'+name+'</small><b>'+(piece?.name||'Свободно')+'</b></div></div></th>';
    const after=tryOn(worn);
    function totals(display,weapon){
      const hero=calcStats(display);
      // Compare individual strikes, never the weighted combo average. A
      // shield or an empty left hand cannot inflict an independent hit.
      const attacks=target==='off'&&!weapon?.weapon?{damage:null,range:null,interval:null}:
        handStats(weapon?.weapon?weapon:display.worn.main||naturalAttack,display.worn,display);
      return {...hero,...attacks,parry:+parryTime(display).toFixed(3)};
    }
    const a=totals(actor,old),b=totals(after,item);
    const names={...label,armor:'Защита всего',parry:'Парирование'};
    const rows=Object.keys(names).filter(key=>{
      if(['damage','interval','range'].includes(key))return !!item.weapon||!!old?.weapon||a[key]!==b[key];
      if(key==='armor'||key==='block'&&handSlot||key==='speed'&&item.speed!=null)return true;
      // Keep row positions stable while hovering the two equip actions.
      if(key==='parry'&&canChoose&&actor.worn.off?.shield==='round')return true;
      return a[key]!==b[key];
    }).map(key=>{
      const delta=a[key]==null||b[key]==null?0:(b[key]-a[key])*(key==='interval'||key==='block'?-1:1);
      const arrow=delta>0?'↑':delta<0?'↓':'';
      const bonus=key==='range'&&item.weapon&&item.range!==b.range?' (+'+
        String((strikeFactors(after).reach-1)*100).replace('.',',')+'%)':'';
      return '<tr><th scope="row">'+names[key]+bonus+'</th><td data-before="'+key+'">'+statValue(key,a[key])+'</td>'+
        '<td class="'+(delta>0?'higher':delta<0?'lower':'')+'"><i aria-hidden="true">'+arrow+'</i><b data-stat="'+key+'">'+
        statValue(key,b[key])+'</b></td></tr>';
    }).join('');
    return '<table aria-label="Характеристики Узника до и после экипировки"><thead><tr><th class="inv-hand">'+hand+'</th>'+
      heading(old,'Надето')+heading(item,'В рюкзаке')+'</tr></thead><tbody>'+rows+'</tbody></table>'+
      (displaced?'<small>В рюкзак также вернётся «'+displaced.name+'».</small>':'');
  }
  function inspector(item){
    if(!item){
      if(!selection.slot)return '';
      return '<div class="inv-item"><span class="socket vacant">'+emptyArt(selection.slot)+'</span><div><h3>'+
        SLOTS[selection.slot]+'</h3><p>Свободно</p></div></div>'+
        (tab==='hero'?'<p>Выберите подходящий предмет в рюкзаке.</p>':'');
    }
    const outfit=selection.bag!=null&&run.preview(item,selection.hand);
    const worn=outfit||actor?.worn;
    const values=attributesFor(item,worn);
    const bonus=values.range!==item.range?' (+'+String((strikeFactors(actor).reach-1)*100).replace('.',',')+'%)':'';
    const stats=!outfit&&Object.keys(attributes).filter(key=>Number.isFinite(values[key])&&(key!=='guard'||values.guard)).map(key=>
      '<span>'+attributes[key]+' <b data-stat="'+key+'">'+statValue(key,values[key])+'</b>'+(key==='range'?bonus:'')+'</span>').join('');
    const status=tab==='book'?codexStatus(item):!selection.slot?'В рюкзаке':
      selection.slot==='main'||selection.slot==='off'?'В руках':'Надето';
    const ranked=item.iron&&selection.slot?ironCore(actor):item;
    const rank=tab==='book'?'':' · Ранг '+(ranked.rank||0)+'/'+(item.iron?IRON_MAX:5);
    const damage=damageTypes[item.damageType];
    const type=itemType(item)+(item.ally?' · Для Друга':'')+(damage?' · '+damage+' урон':'');
    const title=outfit?'<div class="inv-duet">'+comparison(item,outfit)+'</div>'+
      '<div class="inv-grade '+quality(item)+'">'+(item.iron?'Проклятие':rarity[item.rarity||0])+rank+' · '+type+'</div>':
      '<div class="inv-item '+quality(item)+'"><span class="socket">'+itemArt(item)+'</span><div>'+
      '<small>'+(item.iron?'Проклятие':rarity[item.rarity||0])+rank+' · '+(item.iron&&selection.slot?'Несъёмно':status)+'</small><h3>'+item.name+'</h3>'+
      '<span>'+type+'</span></div></div>'+(stats?'<div class="inv-attributes">'+stats+'</div>':'');
    return title+
      (tab==='hero'&&item.weapon&&hasGift(actor,'tentacles')?'<p class="inv-effect">Спрут Ирра · Урон оружия −45%. Любое оружие занимает одну руку.</p>':'')+
      (item.effectText?'<p class="inv-effect">'+symbol('sun')+item.effectText+'</p>':'')+
      (item.temper&&item.temper<TEMPER_COST.length?'<p class="inv-effect">'+item.temperText+'</p>':'')+
      (item.desc&&!(item.iron&&selection.slot)?'<p>'+item.desc+'</p>':'')+
      (tab==='book'&&item.origin?'<div class="inv-origin">'+symbol('sun')+item.origin+
        (metReferences[item.id]?' · <a target="_blank" rel="noopener noreferrer" title="Открыть музейный аналог в интернете" href="https://www.metmuseum.org/art/collection/search/'+metReferences[item.id]+'">Сравнить в The Met ↗</a>':'')+'</div>':'')+actions(item,values,worn);
  }
  function showOutfit(worn){
    fitting=worn?tryOn(worn):null;
    turn(0);
    root.querySelector('.inv-outfit').classList.toggle('trying',!!fitting);
    root.querySelector('.inv-stats').innerHTML=metrics(fitting||actor);
  }
  function compare(worn){
    if(tab!=='hero')return;
    const item=current();
    // Returning from a temporary hover restores the explicitly chosen hand.
    if(!worn&&selection.hand&&item)worn=run.preview(item,selection.hand);
    showOutfit(worn);
    // Trying a second weapon speeds up both hands. Keep the inspector and
    // blessing preview in sync without replacing the hovered button.
    if(selection.bag==null||!item?.weapon||item.ally)return;
    const outfit=worn||run.preview(item,selection.hand);
    const duet=root.querySelector('.inv-duet');
    if(!duet||!outfit||outfit.main!==item&&outfit.off!==item)return;
    const hand=outfit.off===item?'off':'main';
    const active=duet.querySelector('[data-compare][aria-pressed=true]');
    if(!active||active.dataset.compare===hand)return;
    // Pin the bottom actions under the pointer, even if the other weapon's
    // name spans more lines than the first on a narrow display.
    const detail=duet.parentElement;
    const actions=detail.querySelector('.inv-actions:hover');
    const y=actions?.getBoundingClientRect().top;
    duet.innerHTML=comparison(item,outfit);
    paint(duet);
    const values=handStats(item,outfit);
    const gain=root.querySelector('[data-gain="interval"]');
    if(gain)gain.innerHTML=gainFor('interval',values,handStats(run.blessPreview(item),outfit));
    if(actions&&detail.scrollHeight>detail.clientHeight)
      detail.scrollTop+=actions.getBoundingClientRect().top-y;
  }
  function inspect(next){
    skipHover=null;
    selection=next;
    const item=current();
    if(fitting)showOutfit(null);
    for(const node of root.querySelectorAll('[data-slot],[data-bag],[data-catalog]')){
      const {slot,bag,catalog}=node.dataset;
      const active=slot?slot===next.slot:bag!=null?bag===String(next.bag):catalog===next.catalog;
      node.setAttribute('aria-pressed',String(active));
      const compatible=slot&&next.bag!=null&&fits(item,slot);
      node.classList.toggle('fits',!!compatible);
    }
    const detail=$('#inv-detail');
    detail.innerHTML=inspector(item);
    const workshop=detail.querySelector('.ir-workshop');
    if(workshop){
      const select=slot=>{
        const offset=detail.scrollTop;
        inspect({slot});
        detail.scrollTop=offset;
      };
      const apply=slot=>{
        const offset=detail.scrollTop;
        build({slot},true);
        $('#inv-detail').scrollTop=offset;
      };
      temperWorkshop(workshop,actor,next.slot,select,apply);
    }
    const chosen=detail.querySelector('[data-compare][aria-pressed=true]')?.dataset.compare;
    if(chosen&&next.hand)compare(run.preview(item,chosen));
    if(chosen)for(const btn of detail.querySelectorAll('[data-equip]'))
      btn.classList.toggle('primary',btn.dataset.equip===chosen);
    for(const btn of detail.querySelectorAll('[data-equip]')){
      btn.title=item.iron?'Примерить можно без последствий. Для надевания потребуется подтверждение.':
        'Наведите для примерки. Нажмите, чтобы сменить снаряжение.';
      btn.onpointerenter=e=>{
        if(e.pointerType==='mouse'&&btn!==skipHover&&!confirming)compare(run.preview(item,btn.dataset.equip));
      };
      btn.onpointerleave=e=>{
        if(skipHover===btn&&!confirming)skipHover=null;
        if(e.pointerType==='mouse')compare(null);
      };
    }
    paint(detail);
    detail.scrollTop=0;
  }
  function resetSelection(){
    if(tab==='book')return {catalog:catalog.find(categories[category][1])?.id};
    if(tab==='hero'&&ironCore(actor))return {slot:'legs'};
    if(tab==='hero'&&run.bag.length)return {bag:0};
    return {slot:Object.keys(SLOTS).find(k=>actor.worn[k])||'main'};
  }
  function build(next,refresh=false){
    fitting=null;
    observer?.disconnect();
    observer=null;
    const scroll=refresh?panel.scrollTop:0;
    $('#erik .pic').classList.toggle('prisoner',!run.hero.worn.helm);
    const bagScroll=refresh?$('.inv-pack')?.scrollTop:0;
    for(const node of root.querySelectorAll('[data-person]'))node.setAttribute('aria-pressed',String(node.dataset.person===tab));
    root.classList.toggle('inv-book',tab==='book');
    const details='<section id="inv-detail" aria-live="polite"></section>';
    $('#inv-main').innerHTML=tab==='book'?codex()+details:board()+'<div class="inv-right">'+pack()+details+'</div>';
    const footer=$('#inv-notes');
    if(tab==='book')footer.textContent='Найдено в забеге · '+catalog.filter(found).length+' / '+catalog.length;
    else if(tab==='ally')footer.textContent='Друг · Уровень '+actor.level;
    else {
      const perks=learned();
      const core=ironCore(actor);
      const path=core?'<button data-iron-path title="Способности и рост чёрного доспеха">Чёрный доспех · '+core.rank+'/'+IRON_MAX+'</button>':'';
      const claim=run.pending.length?'<button id="inv-claim" class="primary">'+symbol('sun')+'Изучить талант</button>':'';
      footer.innerHTML=path+claim+(perks.length?'<b>Таланты</b>'+perks.map(([id,name])=>
        '<button data-talent="'+id+'" title="'+name+'" aria-label="'+name+'">'+talentGlyph(id)+
         (perks.length>3?'':name)+'</button>').join(''):
        claim||core?'':'<span>Побед до первого таланта · '+Math.max(0,LEVEL_AT[0]-run.kills)+'</span>');
    }
    paint($('#inv-main'));
    inspect(next||resetSelection());
    window.paintFaces?.(root);
    if(bagScroll&&$('.inv-pack'))$('.inv-pack').scrollTop=bagScroll;
    panel.scrollTop=scroll;
  }
  function change(person){
    tab=person;
    if(tab!=='book')equipTab=tab;
    actor=run[tab];
    build();
  }
  function mutate(action,confirmed=null){
    const item=current();
    if(!item||tab!=='hero')return;
    const keepCostVisible=action.bless!=null&&$('#inv-detail').scrollTop>0;
    if(action.remove)run.unequip(action.remove);
    else if(action.equip){
      if(!fits(item,action.equip))return;
      if(item.iron&&item!==confirmed)return promptBinding(item);
      if(!run.equip(item,action.equip))return;
    }else if(action.bless!=null){
      if(item.iron&&!selection.slot)return;
      if(!run.bless(item.iron?ironCore(actor):item))return;
    }else if(action.drop!=null)run.drop(item);
    else return;
    const same=other=>other===item||item.uid!=null&&other?.uid===item.uid;
    const slot=Object.keys(SLOTS).find(k=>same(actor.worn[k]));
    const index=run.bag.findIndex(same);
    let next=null;
    if(item.iron&&selection.slot)next=selection;
    else if(slot)next={slot};
    else if(index>=0)next={bag:index,hand:selection.hand};
    else if(run.bag.length)next={bag:Math.min(selection.bag,run.bag.length-1)};
    build(next,true);
    if(keepCostVisible)$('#inv-detail').scrollTop=$('#inv-detail').scrollHeight;
    if(index>=0){
      // Reveal returned gear inside the pack without scrolling the whole panel.
      const button=root.querySelector('[data-bag="'+index+'"]'),pack=button.parentNode;
      if(button.offsetTop<pack.scrollTop)pack.scrollTop=button.offsetTop;
      else if(button.offsetTop+button.offsetHeight>pack.scrollTop+pack.clientHeight)
        pack.scrollTop=button.offsetTop+button.offsetHeight-pack.clientHeight;
    }
  }
  function dragHint(){
    return matchMedia('(pointer:coarse)').matches?'Удержите вещь и перенесите на Узника или в ячейку.':
      'Перетащите вещь на Узника или в подходящую ячейку.';
  }
  function startDrag(e){
    const source=e.target.closest('[data-bag]');
    if(!source||tab!=='hero'||drag||e.button!==0||!e.isPrimary)return;
    source.onclick=null;
    const index=Number(source.dataset.bag),item=run.bag[index];
    if(item.ally)return;
    const pack=source.parentNode;
    drag={source,pack,index,item,id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,
      touch:e.pointerType==='touch',scroll:pack.scrollTop,panelScroll:panel.scrollTop,slot:null};
    source.setPointerCapture(e.pointerId);
  }
  function lift(d){
    const ghost=d.ghost=document.createElement('span');
    ghost.className='socket inv-ghost '+quality(d.item);
    ghost.setAttribute('aria-hidden','true');
    ghost.innerHTML=itemArt(d.item);
    root.append(ghost);
    paintIcon(ghost.querySelector('canvas'));
    d.source.classList.add('lifting');
    root.classList.add('inv-dragging');
    for(const button of root.querySelectorAll('[data-slot]'))
      button.classList.toggle('fits',fits(d.item,button.dataset.slot));
    $('.inv-hint').textContent='Выберите подсвеченную ячейку или модель.';
  }
  function aim(d){
    const node=document.elementFromPoint(d.cx,d.cy);
    const socket=node?.closest('[data-slot]');
    const figure=node?.closest('.inv-figure');
    const target=socket||figure;
    const slot=socket?.dataset.slot||(figure?d.item.slot:null);
    if(d.target===target)return;
    d.target?.classList.remove('inv-over','inv-miss');
    d.target=target;
    const valid=slot&&fits(d.item,slot);
    target?.classList.add(valid?'inv-over':'inv-miss');
    d.ghost.classList.toggle('inv-over',!!valid);
    $('.inv-hint').textContent=valid?SLOTS[slot]+' · '+d.item.name:
      slot&&actor.worn[slot]?.iron?'Ячейка запечатана. Доспех снять нельзя.':
      target?'Сюда не подходит. Выберите подсвеченную ячейку.':'Выберите подсвеченную ячейку или модель.';
    const next=valid?slot:null;
    if(d.slot!==next){
      d.slot=next;
      compare(next?run.preview(d.item,next):null);
    }
  }
  function scrollToModel(){
    const d=drag;
    if(!d?.ghost||!root.isConnected||panel.scrollTop<=0||d.cy>panel.getBoundingClientRect().top+45)return;
    panel.scrollTop=Math.max(0,panel.scrollTop-10);
    aim(d);
    d.frame=requestAnimationFrame(scrollToModel);
  }
  function moveDrag(e){
    if(skipHover&&!confirming&&!skipHover.contains(e.target))skipHover=null;
    const d=drag;
    if(!d||d.id!==e.pointerId)return;
    d.cx=e.clientX;d.cy=e.clientY;
    if(!d.ghost){
      const dx=d.cx-d.x,dy=d.cy-d.y;
      if(!d.moved&&Math.hypot(dx,dy)<(d.touch?8:4))return;
      // Vertical finger swipes scroll long bags. Long presses, diagonal pulls
      // and moving out towards the figure all pick the item up.
      if(!d.moved){
        d.moved=true;
        d.pan=d.touch&&e.timeStamp-d.time<170&&Math.abs(dy)>Math.abs(dx)*1.6&&
          (d.pack.scrollHeight>d.pack.clientHeight+1||panel.scrollHeight>panel.clientHeight+1);
        d.bounds=d.pack.getBoundingClientRect();
      }
      if(d.pan&&d.cx>=d.bounds.left-8&&d.cy>=d.bounds.top-8){
        d.pack.scrollTop=d.scroll-dy;
        panel.scrollTop=d.panelScroll-dy-(d.pack.scrollTop-d.scroll);
        return;
      }
      if(d.pan){d.pack.scrollTop=d.scroll;panel.scrollTop=d.panelScroll;}
      lift(d);
    }
    d.ghost.style.transform='translate3d('+d.cx+'px,'+(d.cy-(d.touch?28:0))+'px,0) translate(-50%,-50%)';
    aim(d);
    cancelAnimationFrame(d.frame);
    d.frame=requestAnimationFrame(scrollToModel);
  }
  function finishDrag(e){
    const d=drag;
    if(!d||d.id!==e.pointerId)return;
    drag=null;
    if(!d.moved)return;
    // Pointer capture also delivers a synthetic click after a drag or swipe.
    d.source.onclick=ev=>{ev.stopPropagation();d.source.onclick=null;};
    setTimeout(()=>{d.source.onclick=null;},360);
    if(!d.ghost)return;
    const drop=e.type==='pointerup';
    if(drop){d.cx=e.clientX;d.cy=e.clientY;aim(d);}
    cancelAnimationFrame(d.frame);
    d.ghost.remove();
    d.source.classList.remove('lifting');
    root.classList.remove('inv-dragging');
    d.target?.classList.remove('inv-over','inv-miss');
    if(drop&&d.slot&&run.bag[d.index]===d.item){
      selection={bag:d.index};
      mutate({equip:d.slot});
    }else{
      compare(null);
      $('.inv-hint').textContent=dragHint();
      for(const button of root.querySelectorAll('[data-slot]'))
        button.classList.toggle('fits',selection.bag!=null&&fits(current(),button.dataset.slot));
    }
  }
  show('equipment','Снаряжение',
    '<div id="inventory"><nav aria-label="Снаряжение">'+
    '<button id="erik" data-person="hero"><i class="pic p0"></i>Узник<small>Ур. '+run.hero.level+'</small></button>'+
    '<button id="mira" data-person="ally"><i class="pic p1"></i>Друг<small>Ур. '+run.ally.level+'</small></button>'+
    '<button data-person="book"><i class="pic p7"></i>Кодекс</button></nav>'+
    '<div id="inv-main"></div><footer><div id="inv-notes"></div><button id="done">Готово</button></footer>'+
    '<dialog id="inv-study" aria-label="Облик героев"></dialog>'+
    '<dialog id="inv-confirm" aria-labelledby="inv-question"></dialog></div>');
  panel.classList.add('arsenal');
  const root=$('#inventory');
  root.onpointerdown=startDrag;
  root.onpointermove=moveDrag;
  root.onpointerup=root.onpointercancel=root.onlostpointercapture=finishDrag;
  root.onkeydown=e=>{
    if(!confirming)return;
    // Let the dialog handle Tab and Space instead of triggering game hotkeys.
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();closeConfirm();}
  };
  $('#inv-confirm').oncancel=()=>{confirming=null;};
  root.onclick=event=>{
    const button=event.target.closest('button');
    if(!button||drag)return;
    const data=button.dataset;
    if(confirming){
      if(data.cancel!=null)closeConfirm();
      else if(data.confirm!=null)confirmRecycle();
      else if(data.bind!=null&&confirming.bind){
        const item=confirming.bind;
        closeConfirm();
        if(item===current())mutate({equip:item.slot},item);
        else build(null,true);
      }
      return;
    }
    if(button.id==='done')back();
    else if(button.id==='inv-claim')reward();
    else if(data.ironPath!=null)showBlessings();
    else if(data.study!=null)openStudy();
    else if(data.person)change(data.person);
    else if(data.turn)turn(Number(data.turn));
    else if(data.kind){category=data.kind;build();}
    else if(data.compare){
      // A tap can choose the comparison hand without equipping either item.
      selection.hand=data.compare;
      compare(run.preview(current(),data.compare));
      for(const btn of root.querySelectorAll('[data-equip]'))
        btn.classList.toggle('primary',btn.dataset.equip===data.compare);
      if(!event.detail)root.querySelector('[data-compare="'+data.compare+'"]').focus({preventScroll:true});
    }
    else if(data.slot)inspect({slot:data.slot});
    else if(data.bag!=null)inspect({bag:Number(data.bag)});
    else if(data.catalog)inspect({catalog:data.catalog});
    else if(data.recycle!=null)promptRecycle(false);
    else if(data.recycleAll!=null)promptRecycle(true);
    else if(data.talent){
      confirming=null;
      selection={};
      compare(null);
      for(const selected of $('#inv-main').querySelectorAll('[aria-pressed=true]'))selected.setAttribute('aria-pressed','false');
      for(const slot of $('#inv-main').querySelectorAll('.fits'))slot.classList.remove('fits');
      const [id,name,desc]=learned().find(([key])=>key===data.talent);
      $('#inv-detail').innerHTML='<div class="inv-item">'+talentGlyph(id)+'<div><small>Талант Узника</small><h3>'+name+'</h3></div></div><p>'+desc+'</p>';
      $('#inv-detail').scrollTop=0;
    }else if(data.equip||data.remove||data.drop!=null||data.bless!=null)mutate(data);
  };
  change(initialTab);
}
