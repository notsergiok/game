'use strict';

// A room records the chosen ending and a short journal entry. Rewards are
// granted only in the live decision handler, never when replaying the ending.
const SCENES={
  archive:{
    title:'Книга казнённых',
    lines:[
      ['ally','«Узник. Повешен на рассвете». Странно. Вторая строка пуста. Неужели ты здесь один?'],
      ['hero','Подпись Риордана ещё тёплая. Смотри, чернила пульсируют в такт моему сердцу. Эта книга пьёт нашу жизнь.'],
      ['ally','На обороте план его тайника. Проявим чернила над свечой или сожжём наши имена?']
    ],
    choices:[
      {name:'Проявить план',hint:'Открыть тайник на карте.',pic:7,
        resolve(){
          if(run.revealSecret())return ['plan','На карте отмечен новый тайник.'];
          run.place(run.copyItem('rapier'),run.hero);
          return ['blade','Все тайники известны. В архиве нашлась рапира.'];
        }},
      {name:'Сжечь имена',hint:'Обоим героям +20 к текущему и максимальному здоровью.',pic:6,
        resolve(){
          for(const a of [run.hero,run.ally]){
            a.max+=20;
            a.hp+=20;
            a.revive=0;
          }
          return ['ash','Оба героя получили +20 к здоровью и его пределу.'];
        }}
    ],
    ends:{
      plan:['ally','Вот оно. Риордан велел замуровать дверь, а каменщик оставил нам подсказку.'],
      blade:['ally','Этот ход мы уже нашли. А вот рапиру за книжным шкафом пропустили.'],
      ash:['hero','Чувствуешь, как легко дышать? Думаю, теперь мы доживём до обеда.']
    }
  },
  crypt:{
    title:'Имя на щите',
    lines:[
      ['voice','До Риордана ключи носил я. Он снял их с моего пояса и соскоблил моё имя с могильной плиты.'],
      ['ally','Погоди. На ободе щита ещё можно разобрать… «Глеб, сын звонаря». Это ты?'],
      ['ghost','Да. Высеки моё имя на камне, и щит твой. Или скрепи клятву кровью. Тогда я пойду с тобой.']
    ],
    choices:[
      {name:'Высечь имя',hint:'Щит чёрного солнца. Блок стоит 10 выносливости.',item:'sunShield',
        resolve(){
          run.place(run.copyItem('sunShield'),run.hero);
          return ['rest','Глеб обрёл покой и оставил вам щит чёрного солнца.'];
        }},
      {name:'Скрепить клятву',hint:'Ангел-хранитель. Узник отдаёт 18 здоровья.',item:'angel',cost:18,
        resolve(){
          run.hero.hp-=this.cost;
          run.place(run.copyItem('angel'),run.hero);
          return ['oath','Узник отдал 18 здоровья. Глеб оставил ему ангела-хранителя.'];
        }}
    ],
    ends:{
      rest:['ally','Слышишь? Где-то наверху ударил колокол. Всего один раз.'],
      oath:['ghost','Моя последняя смена. На этот раз доведу узников до самых ворот.']
    }
  }
};

const TEMPLE_SCENES={
  archive:{
    title:'Чужой почерк',
    lines:[
      ['hero','Узнаёшь этот почерк? «Если я приду с ним второй раз, не разрешай мне звонить».'],
      ['ally','Мой. На последней странице ещё есть место. Здесь любое обещание становится правдой.'],
      ['hero','Я могу вписать, что мы не умрём сегодня. Или что у тебя больше нет долгов.']
    ],
    choices:[
      {name:'Записать наши имена',hint:'Восстановить здоровье обоих героев и все зелья.',pic:6,
        resolve(){for(const a of [run.hero,run.ally]){a.hp=a.max;a.revive=0;}run.potions=4;
          return ['life','Книга вернула обоим здоровье и наполнила все флаконы.'];}},
      {name:'Вычеркнуть долг',hint:'Получить 12 единиц похвалы.',pic:7,
        resolve(){run.praise+=12;return ['debt','Долг Друга погашен. Получено 12 единиц похвалы.'];}}
    ],
    ends:{
      life:['ally','У тебя чернила на руках. А у меня снова есть пульс.'],
      debt:['ally','Зря ты это сделал. Теперь он вспомнит моё имя.']
    }
  },
  crypt:{
    title:'Пустой колокол',
    lines:[
      ['voice','Сорок лет назад епископ вынул у колокола язык. Вместо него он подвесил моё сердце.'],
      ['ally','Я помню, как ты звонил. Ещё до того, как здесь появился храм.'],
      ['ghost','Отдайте сердце огню, и у Мафусаила станет меньше сил. Или простите меня и заберите мою броню.']
    ],
    choices:[
      {name:'Оборвать звон',hint:'Епископ потеряет пятую часть максимального здоровья.',pic:3,
        resolve(){const b=run.foes.find(e=>e.order==='bishop'&&e.hp>0);
          if(!b){run.praise+=8;return ['silence','Звонарь оставил 8 единиц похвалы.'];}
          b.max=Math.round(b.max*.8);b.hp=Math.min(b.hp,b.max);
          return ['silence','Максимум здоровья Мафусаила снизился на 20%.'];}},
      {name:'Простить звонаря',hint:'Получить легендарную готическую кирасу.',item:'gothic',
        resolve(){run.place(run.copyItem('gothic',3),run.hero);return ['mercy','В гробнице осталась легендарная кираса.'];}}
    ],
    ends:{
      silence:['ghost','Как тихо. Я и забыл, что снег падает беззвучно.'],
      mercy:['ally','Он простил тебя раньше. Тогда, на площади, в день нашей казни.']
    }
  }
};
const TRIBUNAL_SCENES={
  archive:{
    title:'Дело без номера',
    lines:[
      ['hero','Три доноса на одного человека. Все три написаны его рукой.'],
      ['ally','«Прошу заковать меня немедленно. Если потребую отпустить, позовите Палача». Ниже приписка. «Палач отказалась».'],
      ['hero','В корешок зашито медное перо. Пройдём им по плану или заберём за донос награду?']
    ],
    choices:[
      {name:'Обвести план',pic:7,
        hint:()=>run.locks.some(s=>s.to==='vault'&&!s.open)?'Открыть на карте Камеру без номера.':'Ход уже открыт. Получить 2 зелья, до 4.',
        resolve(){
          if(run.revealSecret('vault'))return ['unseal','Путь в Камеру без номера открыт. Посмотрите на карту.'];
          run.potions=Math.min(4,run.potions+2);
          return ['stock','В тайнике под картой нашлись два зелья. Запас пополнен до '+run.potions+' из 4.'];
        }},
      {name:'Забрать награду',hint:'Получить 9 единиц похвалы.',pic:6,
        resolve(){run.praise+=9;return ['wages','За донос на самого себя полагается 9 единиц похвалы.'];}}
    ],
    ends:{
      unseal:['ally','Вот где дверь. И вот ещё одна запись на полях. «Не оставлять режущих предметов».'],
      stock:['hero','Мы уже проходили через эту дверь. А вот сюда точно не заглядывали.'],
      wages:['ally','Девять монет за три доноса. На ребре каждой вырезана одна и та же дата. Завтра.']
    }
  },
  crypt:{
    title:'Последний свидетель',
    lines:[
      ['voice','За что меня похоронили с раскрытыми глазами?'],
      ['ally','Ты должен был следить, чтобы он не вышел из камеры. Помнишь, где она?'],
      ['ghost','Положи ладонь мне на глаза, и увидишь последнюю дверь. Или возьми мои веки. Я всё равно не могу их сомкнуть.']
    ],
    choices:[
      {name:'Закрыть глаза',hint:'Узнать, где искать ход. Полностью исцелить обоих.',pic:6,
        resolve(){
          const lock=run.locks.find(s=>s.to==='vault');
          run.discovered.add(lock.from);
          for(const a of [run.hero,run.ally]){a.hp=a.max;a.revive=0;}
          return ['watch','Оба исцелены. Потайной ход в Камеру без номера находится в зале «'+run.rooms[lock.from].title+'».'];
        }},
      {name:'Взять веки',hint:'Обоим героям +25 к текущему и максимальному здоровью.',pic:3,
        resolve(){
          for(const a of [run.hero,run.ally]){a.max+=25;a.hp+=25;a.revive=0;}
          return ['lids','Узник и Друг получили по 25 здоровья. Предел здоровья обоих вырос на 25.'];
        }}
    ],
    ends:{
      watch:['ghost','Там всегда двое на страже. Никогда не знаешь, кого из них он уговорит подать ему нож.'],
      lids:['ally','Свинцовые. И на каждом по отпечатку пальца.']
    }
  }
};
function chapterScenes(game){
  return game.inquisition?TRIBUNAL_SCENES:game.temple?TEMPLE_SCENES:SCENES;
}
function openScene(){
  const id=run.map,scene=chapterScenes(run)[id],state=run.states[id];
  if(!scene||!state||mode==='scene')return;
  run.goal=null;
  menuFrom='';
  const speakers={
    hero:['Узник',run.hero.worn.helm?'p0':'prisoner'],
    ally:['Друг','p1'],voice:['Голос из камня','p0'],ghost:[run.inquisition?'Следователь':run.temple?'Звонарь':'Глеб','p0']
  };
  const wing='<svg aria-hidden="true"><use href="#wing"/></svg>';
  show('scene',scene.title,
    '<div id="story" tabindex="-1">'+
      '<div id="story-image"></div><canvas id="story-stage" aria-hidden="true"></canvas>'+
      '<header><div class="ornament">'+wing+run.area.title+wing+'</div><h2>'+scene.title+'</h2></header>'+
      '<button id="story-leave"><span></span><svg><use href="#cross"/></svg></button>'+
      '<section id="story-lines" aria-live="polite"></section>'+
    '</div>',false);
  const root=$('#story'),stage=$('#story-stage'),text=$('#story-lines');
  const art=maps[run.area.art||id];
  if(art){
    const image=art.cloneNode();
    image.alt='';
    $('#story-image').append(image);
  }
  const start=performance.now();
  let line=0,changed=start,resolved=state.sceneResult?start-5000:null;
  const deciding=()=>line===scene.lines.length-1&&!state.sceneResult;
  function drawText(){
    const done=!!state.sceneResult;
    const [speaker,words]=done?scene.ends[state.sceneEnding]||['hero','Здесь всё решено.']:scene.lines[line];
    const [who,pic]=speakers[speaker];
    const dots=scene.lines.map((s,i)=>'<i class="'+(i===line?'current':'')+'"></i>').join('');
    const speech='<div class="story-speech '+speaker+'"><div class="story-face"><i class="pic '+pic+'"></i></div>'+
      '<div><div class="story-speaker">'+who+(done?'':'<span>'+dots+'</span>')+'</div><p>'+words+'</p></div></div>';
    let controls;
    if(done){
      controls='<div class="story-result"><svg><use href="#sun"/></svg>'+state.sceneResult+'</div>'+
        '<button class="primary" data-action="leave">Вернуться <kbd>E</kbd></button>';
    }else if(deciding()){
      controls=scene.choices.map((c,i)=>{
        const locked=c.cost!=null&&run.hero.hp<=c.cost;
        const icon=c.item?'<canvas width="144" height="144"></canvas>':'<i class="pic p'+c.pic+'"></i>';
        const fallback=scene===SCENES.archive&&id==='archive'&&i===0&&run.locks.every(lock=>lock.open);
        const hint=run.temple&&id==='crypt'&&!i&&run.hasKey?'Получить 8 единиц похвалы.':fallback?'Все тайники открыты. Забрать рапиру.':
          locked?'Для клятвы Узнику нужно больше '+c.cost+' здоровья.':typeof c.hint==='function'?c.hint():c.hint;
        return '<button class="story-option" data-index="'+i+'" '+(locked?'disabled':'')+'>'+
          icon+'<span><b>'+c.name+'</b>'+hint+'</span><kbd>'+(i+1)+'</kbd></button>';
      }).join('');
    }else{
      controls='<button class="story-skip" data-action="skip">К выбору</button>'+
        '<button class="primary" data-action="next">Дальше <kbd>E</kbd></button>';
    }
    text.innerHTML=speech+'<div class="story-controls'+(deciding()?' choosing':'')+'">'+controls+'</div>';
    for(const icon of text.querySelectorAll('canvas')){
      const c=icon.getContext('2d');
      c.translate(72,72);c.scale(2,2);
      drawLootIcon(c,CATALOG[scene.choices[icon.parentElement.dataset.index].item]);
    }
    $('#story-leave span').textContent=done?'Закрыть':'Отложить';
    root.dataset.speaker=speaker;
    root.dataset.ending=state.sceneEnding||'';
    root.focus({preventScroll:true});
  }
  function act(button){
    if(!root.isConnected||mode!=='scene'||run.map!==id||button?.disabled)return;
    const action=button?.dataset.action;
    if(action==='leave'||button?.id==='story-leave'){closePanel();return;}
    if(state.sceneResult)return;
    if(deciding()){
      const choice=scene.choices[button?.dataset.index];
      if(!choice||choice.cost!=null&&run.hero.hp<=choice.cost)return;
      const [ending,result]=choice.resolve();
      state.sceneEnding=ending;state.sceneResult=result;
      resolved=performance.now();
      sound(ending==='oath'?'bell':'level',null,.7);
    }else line=action==='skip'?scene.lines.length-1:line+1;
    changed=performance.now();
    drawText();
  }
  root.onclick=e=>{
    const button=e.target.closest('button');
    if(button)act(button);
    else if(!deciding()&&!state.sceneResult)act();
  };
  root.onkeydown=e=>{
    if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
    const key=e.code;
    let button;
    if(key==='Escape')button=$('#story-leave');
    else if(['KeyE','Enter','Space'].includes(key)){
      button=key!=='KeyE'&&e.target.matches('button')?e.target:root.querySelector('.primary');
    }else if(/^(Digit|Numpad)[12]$/.test(key))button=root.querySelector('[data-index="'+(Number(key.slice(-1))-1)+'"]');
    else if(key==='Tab'||key==='ArrowLeft'||key==='ArrowRight'){
      e.preventDefault();
      const buttons=[...root.querySelectorAll('button:not(:disabled)')];
      const step=e.shiftKey||key==='ArrowLeft'?-1:1;
      const i=buttons.indexOf(document.activeElement);
      buttons[(Math.max(0,i)+step+buttons.length)%buttons.length].focus();
      return;
    }else return;
    e.preventDefault();e.stopPropagation();
    if(button)act(button);
  };
  drawText();
  if(!state.sceneResult)sound(id==='crypt'?'bell':'gate',null,.32);
  const picture=storyPicture(stage,id);
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last=-100;
  function frame(now){
    if(!root.isConnected||mode!=='scene')return;
    if(now-last>=1000/36){
      picture(still?5:(now-start)/1000,root.dataset.speaker,still?5:(now-changed)/1000,
        state.sceneEnding,resolved==null?0:still?5:(now-resolved)/1000);
      last=now;
    }
    requestAnimationFrame(frame);
  }
  frame(start);
}

// The same modular meshes as in combat, with a separate clock and copies of
// the two poses. The playfield and all combat timers stay frozen underneath.
function storyPicture(canvas,room){
  const crypt=room==='crypt',ctx=canvas.getContext('2d');
  const hero=createModel(run.hero),ally=createModel(run.ally);
  hero.gear={...hero.gear,weapon:'unarmed',offhand:null,twoHanded:false};
  const ghost=run.inquisition?tribunalActor('piker',0,0,'crypt'):createActor('hero',0,0);
  ghost.dir=1.22;
  if(!run.inquisition)ghost.gear={helm:'salet',weapon:'unarmed',armor:'silver',shield:'heater',plume:false,cape:'#335467'};
  const motes=Array.from({length:122},()=>[Math.random(),Math.random(),Math.random()*6.28]);
  const spirit=document.createElement('canvas');
  spirit.width=320;spirit.height=340;
  const fog=spirit.getContext('2d');
  const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
  function light(x,y,r,color,amount){
    const grad=ctx.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,color);grad.addColorStop(1,'transparent');
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=amount;ctx.fillStyle=grad;
    ctx.fillRect(x-r,y-r,r*2,r*2);ctx.restore();
  }
  function shade(x,y,size,alpha){
    ctx.save();ctx.translate(x,y);ctx.scale(1,.38);
    const grad=ctx.createRadialGradient(0,0,0,0,0,size);
    grad.addColorStop(0,'#000');grad.addColorStop(1,'transparent');
    ctx.fillStyle=grad;ctx.globalAlpha=alpha;ctx.fillRect(-size,-size,2*size,2*size);ctx.restore();
  }
  function apparition(t,alpha){
    fog.clearRect(0,0,320,340);
    fog.save();fog.translate(160,282);fog.scale(2,2);drawModel(fog,ghost,t,0);fog.restore();
    fog.globalCompositeOperation='source-atop';
    fog.fillStyle='#58e3ed73';fog.fillRect(0,0,320,340);
    fog.globalCompositeOperation='destination-in';
    const fade=fog.createLinearGradient(0,122,0,295);
    fade.addColorStop(0,'white');fade.addColorStop(1,'transparent');
    fog.fillStyle=fade;fog.fillRect(0,0,320,340);fog.globalCompositeOperation='source-over';
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=alpha;
    ctx.drawImage(spirit,-96,-167+Math.sin(2*t)*5,192,204);ctx.restore();
  }
  // The loose verdict is separate from the bound ledger on the lectern.
  function verdict(){
    const page=document.createElement('canvas');
    page.width=288;page.height=388;
    const p=page.getContext('2d');
    p.scale(4,4);p.translate(36,45);
    p.beginPath();
    const corners=[[-29,-40],[29,-40],[30,40],[-30,40]];
    for(let edge=0;edge<4;edge++){
      const [x,y]=corners[edge],[u,v]=corners[(edge+1)%4];
      for(let j=0;j<48;j++){
        const bump=Math.random()**4*(Math.random()<.08?6:1.5);
        p.lineTo(x+(u-x)*j/48+Math.sign(v-y)*bump,y+(v-y)*j/48-Math.sign(u-x)*bump);
      }
    }
    p.closePath();
    const grain=p.createLinearGradient(-29,0,29,0);
    for(const [k,col] of [[0,'#814426'],[.12,'#c1965b'],[.32,'#ebc481'],[.54,'#cf9f61'],[.78,'#f6d999'],[1,'#92542b']])grain.addColorStop(k,col);
    p.fillStyle=grain;p.strokeStyle='#4c200c';p.stroke();p.fill();
    p.save();p.clip();
    for(let i=0;i<2700;i++){
      p.fillStyle=i%3?'#471f0b21':'#ffeead57';
      p.fillRect(Math.random()*62-31,Math.random()*82-41,Math.random()*1.26,.55);
    }
    p.lineWidth=.5;p.strokeStyle='#824818';p.strokeRect(-25,-36,50,72);
    p.strokeRect(-24,-35,48,70);
    p.fillStyle='#5a2814';p.textAlign='center';
    p.font='600 5px Spectral,serif';p.fillText(run.inquisition?'ДОНОС':'ПРИГОВОР',0,-27);
    for(let i=0;i<150;i++){
      const row=i%8;
      p.fillRect(35*Math.random()-19,(row<4?-23:15)+(row%4)*3+(Math.random()-.5)*.5,Math.random()*4+.64,.73);
    }
    p.font='600 11.8px Spectral,serif';
    p.fillStyle='#431711';p.fillText(run.inquisition?'Дело':'Узник',0,-1);p.fillText(run.inquisition?'№ …':'Друг',0,10);
    p.restore();
    p.save();p.translate(12,33);p.rotate(-.23);p.fillStyle='#681b0d';
    p.fillRect(-3,0,2.4,15);p.fillRect(1,0,2,13);
    const wax=p.createRadialGradient(-2,-3,0,0,0,9);
    wax.addColorStop(0,'#e5582d');wax.addColorStop(1,'#720e0a');
    p.fillStyle=wax;p.beginPath();p.arc(0,0,8,0,Math.PI*2);p.fill();
    p.strokeStyle='#e19b41';p.lineWidth=.45;p.beginPath();p.arc(0,0,6,0,Math.PI*2);p.stroke();
    p.fillStyle='#441005';p.beginPath();
    for(let i=0;i<22;i++){
      const a=i*Math.PI/11,r=i%2?2:5.8;
      p.lineTo(Math.sin(a)*r,Math.cos(a)*r);
    }
    p.fill();p.restore();
    return page;
  }
  const sheet=crypt?null:verdict();
  function ledger(t,burn){
    ctx.save();ctx.translate(0,-60+Math.sin(t*2)*3);ctx.rotate(-.1+.04*Math.sin(t));
    ctx.shadowColor='#ff9d34';ctx.shadowBlur=13;
    const remaining=1-burn;
    ctx.drawImage(sheet,0,0,sheet.width,sheet.height*remaining,-36,-45,72,97*remaining);
    ctx.shadowBlur=0;
    if(burn>0){
      for(const [u,v,p] of motes){
        const x=(u-.5)*58,y=51-97*burn+3*Math.sin(24*u+t*7);
        ctx.fillStyle=v>.5?'#ffb536':'#ff5e15';
        ctx.fillRect(x,y-(t*60+p*4)%13,1.5,5*v);
      }
    }else{
      const pulse=1-Math.abs(Math.sin(t*3));
      ctx.strokeStyle='#b21307';ctx.lineWidth=1+pulse;
      ctx.shadowColor='#fc4810';ctx.shadowBlur=5*pulse;
      for(const y of [-4,7]){
        ctx.beginPath();ctx.moveTo(-17,y+1.8);ctx.quadraticCurveTo(0,y,17,y-1);ctx.stroke();
      }
    }
    ctx.restore();
  }
  return (t,speaker,age,ending,since)=>{
    const width=canvas.clientWidth,height=canvas.clientHeight;
    const dpr=Math.min(devicePixelRatio||1,1.5,1960/width);
    const w=Math.round(width*dpr),h=Math.round(height*dpr);
    if(!w||!h)return;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
    const scale=Math.min(w/454,h/234);
    ctx.setTransform(scale,0,0,scale,w/2,h*.81);
    const gone=ending?ease(since/1.25):0;
    const dissolve=ending==='ash'||crypt?gone:0;
    const color=crypt?'#56d8e1':'#ffa243';
    const glow=1+.08*Math.sin(t*6)+.04*Math.sin(t*14);
    const gap=Math.min(159,w/scale*.265);
    const speaking=age<1?Math.sin(age*Math.PI):0;
    const approach=ease(t/1.15);
    const drawPerson=(a,sign,active)=>{
      const step=active?speaking:0;
      const walking=1-ease((t-.69)/.48);
      const x=sign*(gap+96*(1-approach)-6*step),y=10+(1-approach)*24;
      a.dir=(sign<0?.43:Math.PI-.43)+sign*(.8*walking+.17*step);
      a.stride=approach*7.8;a.moving=walking*.77;
      shade(x,y,76,.94);shade(x,y,37,.96);
      light(x,y-57,95,active?color:'#d6bc9b',active?.21:.058);
      ctx.save();ctx.translate(x,y);ctx.scale(1.14,1.14);drawModel(ctx,a,t+(sign>0?.6:0),0);ctx.restore();
    };
    shade(0,0,115,.74);
    light(0,-25,170,color,.26*glow);
    ctx.save();ctx.scale(1,.42);ctx.strokeStyle=color;
    for(const radius of [63,69]){
      ctx.globalAlpha=(.4+.09*Math.sin(t*4))*(1-gone);
      ctx.beginPath();ctx.arc(0,0,radius,t*.44,t*.44+Math.PI*2-.08);ctx.stroke();
    }
    ctx.restore();
    if(dissolve<1){
      if(crypt)apparition(t,(.72+.07*Math.sin(t*5))*(1-dissolve));
      else ledger(t,dissolve);
    }
    if(ending){
      const flash=Math.sin(Math.min(1,since/.96)*Math.PI);
      light(0,-52,155,ending==='ash'?'#ff4a08':color,.77*flash);
    }
    for(const [u,v,p] of motes){
      const rise=(t*(.22+v*.21)+u)%1;
      const x=Math.sin(p+rise*2.1)*(20+v*58),y=-rise*177+2;
      ctx.globalAlpha=Math.sin(Math.PI*rise)*(.77-dissolve*.61);
      ctx.fillStyle=crypt?'#c2ffff':'#ffd37e';ctx.fillRect(x,y,v*1.2+.54,v*1.5+.6);
    }
    ctx.globalAlpha=1;
    drawPerson(ally,-1,speaker==='ally');drawPerson(hero,1,speaker==='hero');
  };
}
