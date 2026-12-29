'use strict';
// Each edge has two independent door positions on the paintings. The map
// coordinates only describe the graph. They have no bearing on the combat plane.
const ROOM_ART={
  cell:{
    title:'Камера узников',short:'Камера',tier:0,
    text:'Очнулся? Видишь сияние у прохода? Там один из старых алтарей.',
    top:[[180,687],[359,409],[710,246],[1000,310],[1350,456],[1486,551]],
    fires:[[110,278],[1137,77],[1242,97,.7],[1404,117,.7],[1472,105,.6]],
    ports:[[357,414],[750,294],[1360,460],[845,806]],
    enemies:['guard','guard']
  },
  cistern:{
    title:'Старые стоки',short:'Стоки',tier:1,
    text:'Вода сюда течёт сверху. Слушай, не дует ли от стены.',
    top:[[267,559],[425,360],[720,320],[1080,330],[1263,363],[1404,572]],
    fires:[[312,288,1.2],[505,220],[530,98],[1150,93],[1186,216,1.2]],
    ports:[[421,362],[791,355],[1270,366],[975,791]],
    enemies:['guard','archer','guard']
  },
  prison:{
    title:'Тюремные казематы',short:'Казематы',tier:1,
    text:'Обыщи стражу. Дальше без железа не обойдёмся.',
    top:[[225,690],[310,526],[570,368],[808,251],[1050,340],[1380,430],[1480,555]],
    fires:[[211,274],[434,175],[644,91],[832,6],[1005,167,1.7],[1555,340,1.9]],
    ports:[[330,515],[592,366],[1315,430],[488,773]],
    enemies:['guard','guard','archer']
  },
  ossuary:{
    title:'Костница',short:'Костница',tier:2,
    text:'Все эти кости… Неужели здесь столько лет казнили людей?',
    top:[[196,645],[590,325],[1080,325],[1358,417],[1510,580]],
    fires:[[205,74,1.6],[323,258,.5],[765,198,.45],[898,160,.45],[1292,98],[1567,166],[1638,575,1.5]],
    ports:[[317,571],[800,380],[1350,422],[578,795]],
    enemies:['brute','guard','archer','?']
  },
  forge:{
    title:'Железная кузня',short:'Кузня',tier:2,
    text:'Беги из огненных кругов! Даже сапоги кузнеца тут не спасут.',
    top:[[195,600],[320,385],[600,346],[835,248],[1170,355],[1480,500]],
    fires:[[190,265],[570,112],[1215,133],[1390,222,2.4],[1460,303],[134,766]],
    ports:[[354,390],[835,300],[1340,476],[846,802]],
    enemies:['brute','guard','archer','?']
  },
  arsenal:{
    title:'Оружейная башня',short:'Оружейная',tier:2,
    text:'Всё, что отбирали у пленников. Даже оружие древних царей.',
    top:[[167,521],[256,362],[611,356],[1045,343],[1397,396],[1503,514]],
    fires:[[138,307,1.4],[455,115],[537,229,.5],[1248,99],[1481,187,.5]],
    ports:[[247,382],[809,380],[1394,410],[834,807]],
    enemies:['guard','guard','brute','?']
  },
  chapel:{
    title:'Алая часовня',short:'Часовня',tier:3,
    text:'Видишь крылья у алтаря? Покончим со стражей и заберём их.',
    top:[[152,544],[224,346],[610,348],[902,379],[1299,353],[1467,349],[1520,542]],
    fires:[[86,189],[290,144],[505,204],[1188,204],[1398,144],[1601,191],[75,557],[1618,591]],
    ports:[[242,359],[809,406],[1449,366],[831,799]],
    enemies:['brute','brute','archer','guard','?']
  },
  bridge:{
    title:'Мост осуждённых',short:'Мост',tier:3,
    text:'Отсюда видны городские огни. Неужели мы ещё успеем к рассвету?',
    top:[[210,475],[445,286],[808,288],[1147,358],[1321,353],[1445,477]],
    bottom:[[210,510],[464,648],[699,824],[936,824],[1226,646],[1445,509]],
    fires:[[176,451,1.3],[497,135],[1189,124],[1256,260,.55],[1522,188],[1578,397],[580,844],[1073,839]],
    ports:[[426,301],[916,354],[1333,375],[807,778]],
    enemies:['brute','archer','guard','guard','?']
  },
  court:{
    title:'Двор казней',short:'Двор казней',tier:4,
    text:'Варг, хранитель ключей. За его спиной — свобода.',
    top:[[174,545],[425,415],[620,390],[1150,405],[1460,525],[1502,600]],
    fires:[[120,276],[339,232],[155,612,1.6],[1338,265],[1350,346],[1554,618,1.7]],
    ports:[[329,510],[835,403],[1331,520],[584,796]],
    enemies:['boss','guard','archer']
  },
  solace:sanctum('Храм рассвета','Элира','shrine',439,[[203,218],[412,216],[1230,208],[1492,216]],
    'Элира слышит даже тех, кого забыли по ту сторону стен.'),
  ruin:sanctum('Престол углей','Морн','shrine',422,[[188,198],[536,191,1.3],[1135,188,1.3],[1485,199]],
    'У Морна нет жрецов. Последний не смог заплатить за второй дар.'),
  spiral:sanctum('Чертог перемен','Ирр','shrine',449,[[39,322],[242,181],[1446,190],[1627,328]],
    'У Ирра странное чувство юмора. Сначала узнай, во что он тебя превратит.'),
  archive:sanctum('Забытый архив','Архив','scene',426,[[188,230],[662,236,.6],[1166,200,.7],[1505,225]],
    'Здесь хранили приговоры. Кто-то оставил книгу открытой.'),
  crypt:sanctum('Склеп ключника','Склеп','scene',413,[[194,231],[610,281,.65],[1064,275,.65],[1481,222]],
    'Не смейся, но я слышала, как за каменной крышкой звякнули ключи.'),
  well:sanctum('Затерянный источник','Источник','secret',429,[[197,252],[445,147],[1200,99],[1481,245]],
    'Вода прозрачная. От неё даже старые шрамы светятся.'),
  vault:sanctum('Тайная сокровищница','Казна','secret',446,[[180,223],[473,236],[1243,241],[1512,218]],
    'Сюда Варг прятал вещи, которые боялся носить сам.')
};
function sanctum(title,short,kind,y,fires,text){
  return {title,short,kind,text,fires,tier:2,enemies:[],focus:[836,y],
    top:[[133,480],[270,396],[491,407],[836,y-22],[1180,403],[1398,404],[1539,480]],
    ports:[[192,451],[495,442],[1484,454],[963,803]]};
}
const journal={
  cell:'Старая карта врёт. Сегодня на стене шестнадцать знаков, а вчера было девять. Два едва проступают сквозь камень.',
  cistern:'На решётках застряли золотые нити с жреческих риз. Вода течёт сюда из-под часовни.',
  prison:'Дежурный начал писать приговор Эрику, но не успел вписать преступление. Внизу уже стоит печать Варга.',
  arsenal:'На полках стоят шлемы из царств, которых давно нет на карте. На каждом бирка с датой завтрашней казни.',
  forge:'Под слоем золы лежит сломанная печать. Чёрное солнце на ней теплится, словно уголь.',
  ossuary:'Черепа здесь считают парами. Под последней полкой оставлены два пустых гнезда.',
  chapel:'В книге у алтаря записано, что за каждую пару казнённых Варг получает лишний год жизни.',
  bridge:'Внизу спит город. С этой стороны у башенных часов нет стрелок.',
  court:'На внутренней стороне ворот сотни зарубок. Последнюю Варг сделал сегодня утром.',
  solace:'Вместо молитв на ступенях вырезаны имена тех, кого узники обещали встретить дома.',
  ruin:'Пепел ещё горячий. В нём отпечатки пальцев, на двух из них выросли когти.',
  spiral:'Сначала на фреске было двое. Стоило моргнуть, и третий протянул нам руку через весь зал.',
  archive:'Каждую полночь почерк в книге приговоров меняется. На полях остались следы невидимых чернил.',
  crypt:'На крышке саркофага вырезана связка ключей. Все зубцы аккуратно сбиты.',
  well:'На дне видна луна. Сейчас полдень, а до неба отсюда три этажа камня.',
  vault:'На замке нет скважины. Крышка дрогнула, когда Мира назвала твоё имя.'
};

// A seed describes the floor plan only. The order of combat rolls cannot
// change either room locations or links when the player returns to a room.
function buildDungeon(seed){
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
      const pos=[14+i%4*24+(random()-.5)*4,10+Math.floor(i/4)*24+(random()-.5)*5];
      const doors={};
      for(const j of graph[i]){
        const direction=[-1,-4,1,4].indexOf(j-i);
        // Keep the first two exits on the two actual arches of the cell.
        const port=i===start&&graph[i].length===2?(j%4===Math.min(...graph[i].map(k=>k%4))?0:2):direction;
        doors[names[j]]=base.ports[port].slice();
      }
      if(i===end)doors.outside=[835,403];
      rooms[key]={kind:'combat',...base,art:key,pos,doors,depth:hidden.includes(i)?depth[graph[i][0]]+1:depth[i]};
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
