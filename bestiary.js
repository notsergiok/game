'use strict';
// Copies in the study have no combat AI, loot or references to live foes.
// Their timing, skeleton and equipment come from the same tables as a run.
const BESTIARY=[
  ['guard', 'Стражник', 'Меч', 'Смотри на плечо с мечом. Когда оно идёт вперёд, пора поднимать блок.'],
  ['archer', 'Лучник', 'Лук', 'Вблизи пятится. Зайди за колонну, чтобы сорвать выстрел.'],
  ['brute', 'Громила', 'Тяжёлый топор', 'Долго держит топор над головой. За это время можно уйти в сторону.'],
  ['monk', 'Монах', 'Окованный посох', 'Держит посох за нижний конец. Отступив на шаг, всё ещё рискуешь попасть под удар.'],
  ['nun', 'Монахиня', 'Лук', 'Исцеляет раненых, пока видит их. Отдели её от остальных решёткой.'],
  ['zealot', 'Фанатик', 'Серповидный клинок', 'Быстро сокращает дистанцию. После взмаха почти сразу начинает следующий.'],
  ['eunuch', 'Скопец', 'Двуручный топор', 'При попадании отнимает ещё 16 выносливости. Оставь запас на уклонение.'],
  ['tormentor', 'Мучитель', 'Тесак', 'Прорежь фартук последним ударом серии. С раной на животе Мучитель замедляется.'],
  ['piker', 'Инквизитор', 'Пика', 'Когда древко опустится, шагни поперёк линии выпада.'],
  ['hook', 'Инквизитор', 'Кинжал на цепи', 'Подтягивает к себе того, кого зацепит клинок. Цепь не проходит сквозь камень.']
];
// Constant framing through each attack avoids a zoom at the apex. All
// offsets are in projected game units from the centre of the feet.
//                     scale   height   lead   raster samples per unit
const STUDY_FRAMES={
  guard:     [4.93, 56, 16, 4.18],
  archer:    [4.92, 59, 12, 4.12],
  brute:     [4.38, 63, 18, 3.28],
  monk:      [3.83, 77, 12, 3.46],
  nun:       [4.92, 59, 12, 4.12],
  zealot:    [4.61, 61, 16, 3.42],
  eunuch:    [4.15, 68, 20, 3.28],
  tormentor: [3.14, 79, 24, 2.85],
  piker:     [3.02, 94, 78, 1.72],
  hook:      [4.53, 63, 15, 3.88]
};
const STUDY_ATTACKS={
  brute:     [3.35, 91, 28],
  monk:      [3.74, 77, 22],
  zealot:    [4.36, 61, 20],
  eunuch:    [3.42, 87, 27],
  tormentor: [2.22,126, 28],
  piker:     [2.99, 94,121],
  hook:      [2.24, 73,160]
};
function specimen(id){
  if(TRIBUNAL[id])return tribunalActor(id,0,0,'cell');
  const actor=createActor(ORDERS[id]?.kind||id,0,0);
  if(ORDERS[id])Expedition.joinOrder(actor,id);
  return actor;
}
function bestiaryArrow(key){
  const turn={ArrowLeft:-1,ArrowRight:1}[key];
  if(turn)$('#bestiary-turn-'+(turn<0?'left':'right')).click();
  else{
    const list=Array.from(panel.querySelectorAll('[data-foe]'));
    const i=list.findIndex(btn=>btn.getAttribute('aria-pressed')==='true');
    const btn=list[(i+(key==='ArrowUp'?-1:1)+list.length)%list.length];
    btn.click();btn.scrollIntoView({block:'nearest'});
  }
}
function openBestiary(){
  const titles={0:'Тюрьма',3:'Тёмный храм',7:'Застенки'};
  const list=BESTIARY.map(([id,name],i)=>
    (titles[i]?'<h3>'+titles[i]+'</h3>':'')+'<button data-foe="'+id+'">'+
    (name==='Инквизитор'?'Инквизитор · '+(id==='hook'?'Цепь':'Пика'):name)+'</button>').join('');
  show('bestiary','Бестиарий',
    '<nav aria-label="Противники">'+list+'</nav>'+
    '<section class="study"><header><small></small><h3></h3></header>'+
    '<div class="turntable"><canvas width="1120" height="760" aria-label="Повернуть фигуру перетаскиванием"></canvas>'+
    '<button id="bestiary-turn-left" class="tool" aria-label="Повернуть влево">‹</button>'+
    '<button id="bestiary-turn-right" class="tool" aria-label="Повернуть вправо">›</button></div>'+
    '<div class="study-actions"><button data-pose="idle">Стойка</button><button data-pose="walk">Шаг</button>'+
    '<button data-pose="hit">Удар</button><button id="study-slow" aria-pressed="false" aria-label="Замедлить в четыре раза">¼×</button></div>'+
    '<p class="study-note"></p></section>');
  const canvas=$('.turntable canvas'),ctx=canvas.getContext('2d');
  const foes=panel.querySelectorAll('[data-foe]'),poses=panel.querySelectorAll('[data-pose]');
  const slow=$('#study-slow');
  let actor,pose='idle',age=0,last=0,rate=1,dir=1.19,origin;
  function select(index){
    const [id,name,weapon,hint]=BESTIARY[index];
    actor=specimen(id);actor.inspect=true;
    actor.study={id,resolution:STUDY_FRAMES[id][3]};
    actor.thrust=id==='piker'||id==='hook';
    actor.prep=enemyWindTime(actor);actor.castRange=actor.radius;
    foes.forEach((b,j)=>b.setAttribute('aria-pressed',j===index));
    $('.study h3').textContent=name;
    $('.study small').textContent=weapon;
    $('.study-note').textContent=hint;
    $('[data-pose=hit]').textContent=actor.kind==='archer'?'Выстрел':actor.thrust?'Выпад':'Удар';
    age=0;
  }
  function showPose(next){
    pose=next;age=0;
    for(const b of poses)b.setAttribute('aria-pressed',b.dataset.pose===pose);
  }
  foes.forEach((b,i)=>b.onclick=()=>select(i));
  for(const b of poses)b.onclick=()=>showPose(b.dataset.pose);
  slow.onclick=()=>{rate=rate===1?.25:1;slow.setAttribute('aria-pressed',rate<1);};
  $('#bestiary-turn-left').onclick=()=>dir-=Math.PI/8;
  $('#bestiary-turn-right').onclick=()=>dir+=Math.PI/8;
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);origin=e.clientX;
  };
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId))return;
    dir+=(e.clientX-origin)*Math.PI*2/canvas.clientWidth;origin=e.clientX;
  };
  function animate(now){
    if(!canvas.isConnected)return;
    if(last&&now-last<1000/40){requestAnimationFrame(animate);return;}
    age+=Math.min(.075,(now-last)/1000)*rate;last=now;
    const a=actor,attack=pose==='hit',span=enemySwingTime(a),t=age%(a.prep+span+.58);
    a.dir=dir;a.wind=attack?Math.max(0,a.prep-t):0;
    a.swing=attack&&t>a.prep&&t<a.prep+span?(t-a.prep)/span:0;
    a.moving=pose==='walk'?1:0;
    a.vx=Math.cos(dir)*a.speed*a.moving;a.vy=Math.sin(dir)*a.speed*a.moving;
    a.stride=age*a.speed*.055*a.moving;
    const id=a.study.id;
    const [scale,height,offset]=(attack&&STUDY_ATTACKS[id])||STUDY_FRAMES[id];
    ctx.resetTransform();ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.translate(560-Math.cos(dir)*offset*scale,380+scale*height);
    ctx.scale(scale,scale);
    const shadow=ctx.createRadialGradient(0,0,0,0,0,69);
    shadow.addColorStop(0,'#000c');shadow.addColorStop(1,'#0000');
    ctx.save();ctx.scale(1,.24);ctx.fillStyle=shadow;ctx.fillRect(-70,-70,140,140);ctx.restore();
    drawModel(ctx,a,age,0);
    requestAnimationFrame(animate);
  }
  select(run.arena?0:run.inquisition?7:run.temple?3:0);
  showPose(pose);
  panel.querySelector('[data-foe][aria-pressed=true]').scrollIntoView({block:'nearest'});
  requestAnimationFrame(animate);
}
