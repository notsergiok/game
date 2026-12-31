'use strict';
// A template sets the atmosphere and garrison, never the room's layout.
const ROOM_ART={
  cell:{
    title:'Камера узников',short:'Камера',tier:0,
    text:'Очнулся? За одной из решёток есть алтарь. Жди замаха и парируй.',
    enemies:['guard']
  },
  cistern:{
    title:'Старые стоки',short:'Стоки',tier:1,
    text:'Вода сюда течёт сверху. Слушай, не дует ли от стены.',
    enemies:['guard', 'guard']
  },
  prison:{
    title:'Тюремные казематы',short:'Казематы',tier:1,
    text:'Обыщи стражу. Дальше без железа не обойдёмся.',
    enemies:['guard', 'archer']
  },
  ossuary:{
    title:'Костница',short:'Костница',tier:2,
    text:'Все эти кости… Неужели здесь столько лет казнили людей?',
    enemies:['brute', 'guard']
  },
  forge:{
    title:'Железная кузня',short:'Кузня',tier:2,
    text:'Кузнец ушёл, а в печи ещё тепло. Поищи, что он оставил.',
    enemies:['brute', 'guard']
  },
  arsenal:{
    title:'Оружейная башня',short:'Оружейная',tier:2,
    text:'Всё, что отбирали у пленников. Даже оружие древних царей.',
    enemies:['guard', 'guard']
  },
  chapel:{
    title:'Алая часовня',short:'Часовня',tier:3,
    text:'Видишь крылья у алтаря? Покончим со стражей и заберём их.',
    enemies:['brute', 'archer']
  },
  bridge:{
    title:'Мост осуждённых',short:'Мост',tier:3,
    text:'Отсюда видны городские огни. Неужели мы ещё успеем к рассвету?',
    enemies:['guard', 'brute']
  },
  court:{
    title:'Двор казней',short:'Двор казней',tier:4,
    text:'Тюремщик Риордан. Его ключ подойдёт к большим воротам.',
    enemies:['boss']
  },
  solace:sanctum('Храм рассвета','Элира','shrine',
    'Элира слышит даже тех, кого забыли по ту сторону стен.'),
  ruin:sanctum('Престол углей','Морн','shrine',
    'У Морна нет жрецов. Последний не смог заплатить за второй дар.'),
  spiral:sanctum('Чертог перемен','Ирр','shrine',
    'У Ирра странное чувство юмора. Сначала узнай, во что он тебя превратит.'),
  archive:sanctum('Забытый архив','Архив','scene',
    'Здесь хранили приговоры. Кто-то оставил книгу открытой.'),
  crypt:sanctum('Склеп ключника','Склеп','scene',
    'Тише. Слышишь, как за каменной крышкой звякнули ключи?'),
  well:sanctum('Затерянный источник','Источник','secret',
    'Вода прозрачная. От неё даже старые шрамы светятся.'),
  vault:sanctum('Тайная сокровищница','Казна','secret',
    'Сюда Риордан прятал вещи, которые боялся носить сам.')
};
function sanctum(title,short,kind,text){
  return {title,short,kind,text,tier:2,enemies:[]};
}
const journal={
  cell:'Старая карта врёт. Сегодня на стене шестнадцать знаков, а вчера было девять. Два едва проступают сквозь камень.',
  cistern:'На решётках застряли золотые нити с жреческих риз. Вода течёт сюда из-под часовни.',
  prison:'Дежурный начал писать приговор Узнику, но не успел вписать преступление. Внизу уже стоит печать Риордана.',
  arsenal:'На полках стоят шлемы из царств, которых давно нет на карте. На каждом бирка с датой завтрашней казни.',
  forge:'Под слоем золы лежит сломанная печать. Чёрное солнце на ней теплится, словно уголь.',
  ossuary:'Черепа здесь считают парами. Под последней полкой оставлены два пустых гнезда.',
  chapel:'В книге у алтаря записано, что за каждую пару казнённых Риордан получает лишний год жизни.',
  bridge:'Внизу спит город. С этой стороны у башенных часов нет стрелок.',
  court:'На внутренней стороне ворот сотни зарубок. Последнюю Риордан сделал сегодня утром.',
  solace:'Вместо молитв на ступенях вырезаны имена тех, кого узники обещали встретить дома.',
  ruin:'Пепел ещё горячий. В нём отпечатки пальцев, на двух из них выросли когти.',
  spiral:'Сначала на фреске было двое. Стоило моргнуть, и третий протянул нам руку через весь зал.',
  archive:'Каждую полночь почерк в книге приговоров меняется. На полях остались следы невидимых чернил.',
  crypt:'На крышке саркофага вырезана связка ключей. Все зубцы аккуратно сбиты.',
  well:'На дне видна луна. Сейчас полдень, а до неба отсюда три этажа камня.',
  vault:'На замке нет скважины. Крышка дрогнула, когда Друг прошептала что-то на забытом языке.'
};

// The two chapters share the room generator, but not a map or garrison.
const TEMPLE={
  cell:['Притвор безлунной ночи','Притвор','Я слышала этот колокол ещё в камере. Теперь он звонит под нами.', ['monk']],
  prison:['Скрипторий','Скрипторий','Второй переписчик стирает всё, что пишет первый. Присмотрись к их рукам.', ['eunuch','nun']],
  cistern:['Чёрная купель','Купель','Не пей. Вода в чашах помнит каждого, кто в ней утонул.', ['monk','zealot']],
  arsenal:['Средний неф','Неф','Они обетовали молчание. Услышишь шёпот — жди стрелу.', ['monk','nun']],
  ossuary:['Рака мучеников','Рака','Стеклянные гробы пусты. Кажется, я знаю, кто нам идёт навстречу.', ['zealot','eunuch']],
  forge:['Печь для ладана','Кадило','Ладан горит без углей. Следы у печи ведут прямо в пламя.', ['zealot','monk']],
  chapel:['Капелла белых риз','Капелла','Видишь нити света между ними? Монахиня лечит раненых.', ['eunuch','nun']],
  bridge:['Галерея хора','Хоры','Сотни голосов. А губами шевелит только один.', ['monk','eunuch']],
  court:['Алтарь затмения','Алтарь','Епископ Мафусаил. Уходи с печатей, когда он поднимет посох.', ['bishop']],
  archive:['Книга отречений','Летопись','Здесь записаны те, кто однажды вернулся из тюрьмы.'],
  crypt:['Гробница звонаря','Звонница','Колокол молчит. Почему у меня всё ещё звенит в ушах?'],
  well:['Колодец обетов','Колодец','Это чистая вода. Здесь ещё кто-то молится за нас.'],
  vault:['Ризница епископа','Ризница','Мафусаил прячет свои реликвии даже от братии.'],
  solace:['Сад Элиры','Элира','Первая свеча в этом храме горит ещё со дня сотворения мира.'],
  ruin:['Костёр Морна','Морн','Кто-то просил Морна сжечь этот храм. Остался лишь пепел просителя.'],
  spiral:['Зеркало Ирра','Ирр','В моём отражении рядом с тобой кто-то другой.']
};
const ORDERS={
  monk:{kind:'guard',name:'Монах'},nun:{kind:'archer',name:'Монахиня'},
  zealot:{kind:'guard',name:'Фанатик'},eunuch:{kind:'brute',name:'Скопец'},
  bishop:{kind:'boss',name:'Епископ Мафусаил'}
};
function templeRooms(floor){
  for(const [key,room] of Object.entries(floor.rooms)){
    const [title,short,text,orders=[]]=TEMPLE[key];
    Object.assign(room,{title,short,text,orders,enemies:orders.map(id=>ORDERS[id].kind)});
  }
  return floor;
}

// A seed describes the floor plan only. The order of combat rolls cannot
// change either room locations or links when the player returns to a room.
function buildDungeon(seed,firstAltar=null){
  let state=seed>>>0;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const any=arr=>arr[Math.floor(random()*arr.length)];
  function mix(values){
    const a=values.slice();
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  const grid=Array.from({length:16},(_,i)=>i);
  const adj=grid.map(i=>[i-1,i-4,i+1,i+4].filter(j=>j>=0 && j<16 && Math.abs(i%4-j%4)<=1));
  function generate(){
    const start=any([13,14]),end=any([0,1,2,3]);
    const hidden=mix(grid.filter(i=>i!==start&&i!==end&&!adj[start].includes(i))).slice(0,2);
    const ordinary=grid.filter(i=>i!==end&&!hidden.includes(i));
    const graph=grid.map(()=>[]);
    function connect(a,b){graph[a].push(b);graph[b].push(a);}
    // Build a randomized spanning tree with two or more exits from the cell.
    // Two hidden leaves and the final courtyard will be attached separately.
    const roads=mix(ordinary.flatMap(i=>adj[i].filter(j=>j>i&&ordinary.includes(j)).map(j=>[i,j])));
    const group=grid.slice(),extra=[];
    function join(a,b){
      const x=group[a],y=group[b];
      if(x===y){extra.push([a,b]);return;}
      for(const i of ordinary)if(group[i]===x)group[i]=y;
      connect(a,b);
    }
    const first=mix(adj[start]).slice(0,2);
    for(const i of first)join(start,i);
    for(const [a,b] of roads)if(!graph[a].includes(b))join(a,b);
    if(ordinary.some(i=>group[i]!==group[start])||!extra.length)return;
    for(const [a,b] of mix(extra).slice(0,any([1,2,3])))connect(a,b);
    const last=any(adj[end].filter(i=>ordinary.includes(i)));
    if(last===undefined)return;
    connect(end,last);
    const depth=Array(16).fill(Infinity),queue=[start];
    depth[start]=0;
    for(const i of queue)for(const j of graph[i]){
      if(depth[j]===Infinity){depth[j]=depth[i]+1;queue.push(j);}
    }
    if(depth[end]<4||depth[end]>9)return;
    const hosts=[];
    for(const i of hidden){
      const near=adj[i].filter(j=>ordinary.includes(j)&&!hosts.includes(j));
      if(!near.length)return;
      hosts.push(any(near));
    }
    // Spread the encounters out. Every start offers one altar and a different
    // combat route, and reaching the warden always requires crossing two halls.
    const names=[];
    names[start]='cell';names[end]='court';
    const altars=mix(['ruin','solace','spiral']);
    // An optional chapter preset puts its matching shrine next to the entrance.
    if(altars.includes(firstAltar))altars.push(...altars.splice(altars.indexOf(firstAltar),1));
    names[any(graph[start])]=altars.pop();
    const available=mix(ordinary.filter(i=>!names[i]&&depth[i]>1&&i!==last));
    if(available.length<4)return;
    available.sort((a,b)=>depth[a]-depth[b]);
    names[available.shift()]=any(['crypt','archive']);
    names[available.pop()]=altars.pop();
    names[available.splice(Math.floor(available.length*.5),1)[0]]=altars.pop();
    names[any(available)]=names.includes('crypt')?'archive':'crypt';
    const guards=[...mix(['prison','cistern']),...mix(['forge','ossuary','arsenal']),...mix(['chapel','bridge'])];
    const combat=mix(ordinary.filter(i=>!names[i])).sort((a,b)=>depth[a]-depth[b]);
    combat.forEach((v,i)=>names[v]=guards[i]);
    const cost=Array(16).fill(Infinity);
    cost[start]=0;
    for(let n=0;n<16;n++)for(const a of ordinary)for(const b of graph[a]){
      cost[b]=Math.min(cost[b],cost[a]+Number(combat.includes(b)));
    }
    if(cost[end]<2)return;
    const secrets=mix(['vault','well']);
    hidden.forEach((i,n)=>{names[i]=secrets[n];connect(i,hosts[n]);});
    const rooms={};
    for(const i of grid){
      const key=names[i],base=ROOM_ART[key];
      const doors=Object.fromEntries(graph[i].map(j=>[names[j],true]));
      if(i===end)doors.outside=true;
      rooms[key]={key,kind:'combat',...base,art:key,col:i%4,row:Math.floor(i/4),doors,
        depth:hidden.includes(i)?depth[graph[i][0]]+1:depth[i]};
    }
    const locks=hidden.map((i,n)=>({from:names[hosts[n]],to:names[i],open:false}));
    return {rooms,locks};
  }
  // Reject disconnected cuts instead of quietly inserting a teleport.
  for(let tries=0;tries<128;tries++){
    const result=generate();
    if(result)return result;
  }
  throw Error('Could not generate a connected dungeon for seed '+seed);
}
// The numbered cells share a floor plan with the other chapters. The vault
// remains a hidden leaf, but its two guards belong to the escape scene.
const INQUISITION={
  cell:['Приёмная дознавателя','Приёмная','Оставь перо на месте. Последний, кто тут расписался, до сих пор сидит за стеной.', ['piker']],
  prison:['Колодки','Колодки','Осторожно. До конца цепи он достанет и тебя.', ['hook','piker']],
  cistern:['Водяная яма','Яма','У мучителя на животе один только фартук. Попробуй пробить его третьим ударом.', ['tormentor','piker']],
  arsenal:['Стойки с пиками','Стойки','Пропусти остриё мимо себя. Пока он тянет пику назад, можно подойти вплотную.', ['piker','piker']],
  ossuary:['Склад улик','Улики','На каждой кости номер дела. Даже на самых маленьких.', ['tormentor','hook']],
  forge:['Печь клеймильщика','Печь','Клейма ещё в огне. Одно с твоим именем, Генри.', ['tormentor','piker']],
  chapel:['Зал признаний','Признания','Я насчитала здесь двенадцать кафедр и только один стул.', ['hook','tormentor']],
  bridge:['Галерея приговоров','Галерея','Тут велено молчать. Пожалуй, впервые я за.', ['tormentor','tormentor']],
  court:['Эшафот','Эшафот','Палач. Когда поднимет меч над головой, уходи с линии удара.', ['executioner']],
  archive:['Архив доносов','Архив','У этого дела на обложке выскоблен номер. Заглянем внутрь?'],
  crypt:['Могила следователя','Могила','Видишь, как стёрт камень над его головой? У него до сих пор просят совета.'],
  well:['Дождевая цистерна','Цистерна','Дождевая вода. Значит, за крышей ещё есть небо.'],
  vault:['Камера без номера','Без номера','Цепи ещё качаются.'],
  solace:['Слепой фонарь','Элира','Кто-то просверлил отверстие в своде. Раз в году отсюда видно солнце.'],
  ruin:['Пепел свидетеля','Морн','Последний свидетель сгорел. Морн помнит каждое слово.'],
  spiral:['Комната очных ставок','Ирр','Он заставлял людей свидетельствовать против самих себя. В буквальном смысле.']
};
// Health, damage, speed, collision radius, reach, weapon.
const TRIBUNAL={
  tormentor:['Мучитель','brute',910,57,147,44,198,'cleaver'],
  piker:['Инквизитор · Пика','guard',478,45,190,26,311,'pike'],
  hook:['Инквизитор · Цепь','guard',430,42,207,26,410,'chainDagger'],
  executioner:['Палач','boss',4960,69,216,51,290,'verdict'],
  possessed:['Одержимый','boss',1050,38,328,28,133,'knife'],
  flayed:['Свежеватель','boss',1640,53,274,38,242,'talons'],
  infernal:['Краснорогий','boss',2960,66,215,56,330,'hellblade']
};
function tribunalActor(id,x,y,home){
  const [name,kind,hp,damage,speed,r,radius,weapon]=TRIBUNAL[id];
  const actor=createActor(kind,x,y);
  const phase=['possessed','flayed','infernal'].indexOf(id)+1;
  return Object.assign(actor,{name,home,phase,order:id,gear:{order:id,weapon,twoHanded:id==='executioner'||id==='piker',shield:'none'},
    hp,max:hp,damage,speed,r,radius,armor:phase===1?8:phase===2?18:actor.armor,entry:0});
}
function inquisitionRooms(floor){
  for(const [key,room] of Object.entries(floor.rooms)){
    const [title,short,text,orders=[]]=INQUISITION[key];
    // Both escorts are staged when the party enters. No stray arrows or
    // familiars can kill them through the newly opened secret door.
    const roster=key==='vault'?['piker','hook']:orders;
    Object.assign(room,{title,short,text,inquisition:true,orders:roster,enemies:roster.map(id=>TRIBUNAL[id][1])});
  }
}
