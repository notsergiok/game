'use strict';
// Choices are permanent within a run. Their effects are independent of equipment.
const DEITIES={
  solace:{name:'Элира',title:'Мать рассвета',side:'Свет',color:'#ffda86',gifts:['grace','marble'],
    quote:'Когда боль утихнет, вспомни, ради кого ты поднял оружие.'},
  ruin:{name:'Морн',title:'Владыка углей',side:'Тьма',color:'#ff8664',gifts:['horns','claws'],
    quote:'У тебя две руки, беглец. Одной бери мою силу. Второй плати.'},
  spiral:{name:'Ирр',title:'Ткач перемен',side:'Хаос',color:'#cd9aff',gifts:['longarms','blink'],
    quote:'Тесная у тебя кожа. Позволишь распустить пару швов?'}
};
// The other original pledge stays available if the prisoner declines the transformation.
const ASCENSIONS={grace:'chorus',marble:'mirror',horns:'cinders',claws:'bloodbond',longarms:'tentacles',blink:'rift'};
const GIFTS={
  chorus:{name:'Хор рассвета',benefit:'Нимб лечит Узника на 4 и Друга на 2 каждую секунду.',cost:'Выносливость восстанавливается на 25% медленнее.',look:'Поющие нимбы'},
  mirror:{name:'Зеркало Элиры',benefit:'Твердыня возвращает нападающему двойной урон, до 100.',cost:'Защита возобновляется через 10 секунд вместо 7.',look:'Зеркальные пластины'},
  cinders:{name:'Погребальный костёр',benefit:'Удары оружием поджигают врагов на 2 с. Огонь отнимает 12 здоровья в секунду.',cost:'Каждый взмах требует ещё 3 выносливости.',look:'Пламенеющие рога'},
  bloodbond:{name:'Узы крови',benefit:'Каждое попадание в обход блока лечит Узника и Друга на 4.',cost:'Максимум здоровья Узника уменьшается на 20.',look:'Багряные путы'},
  tentacles:{name:'Спрут Ирра',benefit:'Вместо рук вырастают щупальца. В каждое можно взять двуручное оружие.',cost:'Урон любого оружия снижается на 45%.',look:'Хватательные щупальца'},
  rift:{name:'Складка пространства',benefit:'В начале рывка остаётся вторая волна. Она наносит 45 урона и замедляет на 2 с.',cost:'Перезарядка рывка на 0,4 с дольше.',look:'Кольца осколков'},
  grace:{name:'Живой свет',benefit:'Каждую секунду восстанавливает 2 здоровья.',cost:'Урон оружием снижается на 22%.',look:'Золотой нимб'},
  marble:{name:'Белая твердыня',benefit:'Раз в 7 секунд полностью поглощает удар или урон от огня.',cost:'Скорость бега снижается на 15%.',look:'Мраморные наплечники'},
  horns:{name:'Корона пепла',benefit:'Все удары оружием наносят на 40% больше урона.',cost:'Максимум здоровья уменьшается на 30.',look:'Огненные рога'},
  claws:{name:'Кровавый пир',benefit:'Третий удар серии лечит на 8 за каждого задетого врага.',cost:'Зелье восстанавливает 25 здоровья вместо 55.',look:'Багровые когти'},
  longarms:{name:'Бесконечный хват',benefit:'Радиус всех ударов оружием увеличивается на 50%.',cost:'Времени на парирование оружием и щитом на 70% меньше.',look:'Удлинённые руки'},
  blink:{name:'Звёздный шаг',benefit:'В конце рывка ударная волна наносит 45 урона врагам рядом.',cost:'Каждый рывок требует ещё 12 выносливости.',look:'Кристаллы на ногах'}
};
function hasGift(actor,id){return actor.gifts?.includes(id) || false;}
function schoolGifts(hero,key){
  const first=DEITIES[key].gifts;
  return hero.gifts.filter(id=>first.some(base=>id===base||ASCENSIONS[base]===id));
}
function prayerChoices(hero,key){
  if(hero.worn?.legs?.iron||!DEITIES[key])return [];
  const taken=schoolGifts(hero,key),bases=DEITIES[key].gifts;
  if(!taken.length)return bases;
  if(taken.length>1)return [];
  return [ASCENSIONS[taken[0]],bases.find(id=>id!==taken[0])];
}
function swingCost(h){return h.perks.has('ironGrip')?8:hasGift(h,'cinders')?14:11;}
function dashDelay(h){return (h.perks.has('dash')?.46:.92)+(hasGift(h,'rift')?.4:0);}
function needsBoth(a,item){return !!item?.twoHanded&&!hasGift(a,'tentacles');}
function strikeFactors(a){
  return {
    force:(a.perks.has('ironEdge')?1.25:1)*(a.perks.has('damage')?1.3:1)*(hasGift(a,'grace')?.78:1)*(hasGift(a,'horns')?1.4:1)*(hasGift(a,'tentacles')?.55:1),
    reach:(a.perks.has('reach')?1.25:1)*(hasGift(a,'longarms')?1.5:1)
  };
}
function dashCost(h){return (h.gear.back==='angelWings'?11:22)+(hasGift(h,'blink')?12:0);}
function potionPower(h){return hasGift(h,'claws')?25:55;}
function parryTime(h){
  const windowSize=.22+(h.worn?.helm?.iron ? .1 : 0)+(h.gear.shield==='round'?.1:0)+(h.perks.has('riposte')?.11:0);
  return windowSize*(hasGift(h,'longarms')?.3:1);
}
const SCHOOLS={damage:'ruin',haste:'spiral',drain:'ruin',heart:'solace',riposte:'solace',dash:'spiral',reach:'spiral',armor:'solace',fury:'ruin'};
const MUTATIONS={
  solace:['Золотая искра','Свет в зрачках','Золотой взор','Узор на скулах','Золотая маска','Лик рассвета',
    'Солнечная пыль','Осколки света','Лучи на висках','Зубцы короны','Печать солнца','Солнечный венец',
    'Сияние лопаток','Первое перо','Золотые перья','Взмах зари','Сияющий размах','Крылья света',
    'Солнечный пух','Нижние перья','Малые крылья','Оперение у висков','Лик серафима','Шесть крыл',
    'Золотые письмена','Скрижали судьбы','Золотые скрижали','Спицы солнца','Лучезарный круг','Колесо рассвета'],
  ruin:['След угля','Жар под кожей','Багровая кожа','Острые зубы','Клыки хищника','Звериные клыки',
    'Костяные наросты','Шипы под кожей','Шипы на плечах','Костяные пластины','Гребень шипов','Костяной хребет',
    'Новый позвонок','Хвост ящера','Хвост зверя','Остриё хвоста','Раскалённый шип','Огненное жало',
    'Второе остриё','Двойной хвост','Раздвоенное жало','Костяные шпоры','Клинки на икрах','Шипы на голенях',
    'Кости за спиной','Дуги крыльев','Костяные крылья','Жилы под крыльями','Паруса из плоти','Багровые перепонки'],
  spiral:['Лиловая жилка','Знак перемен','Печать на груди','Приоткрытое веко','Вертикальный зрачок','Око перемен',
    'Ростки за спиной','Движение под кожей','Лиловые отростки','Витые побеги','Хваткие отростки','Первая пара щупалец',
    'Раздвоение','Второй изгиб','Вторая пара щупалец','Глазные пятна','Новые зрачки','Всевидящие очи',
    'Веки под кожей','Глаза на ногах','Зрачки на коленях','Лиловый гребень','Венок змей','Венец из щупалец',
    'Шевеление у виска','Змеиные кудри','Живые пряди','Глубинный зрачок','Звёздная радужка','Взгляд бездны']
};
function schoolXP(hero,key){return {current:hero.schoolPoints[key],next:2};}
function raisedDevotion(hero,key,amount=1){
  return {...hero.devotion,[key]:Math.min(MUTATIONS[key].length,hero.devotion[key]+amount)};
}

// The final four milestones deepen an ability even for characters who
// awakened a school through talents alone.
function ascent(key,level){
  const step=Math.floor((level-18)/3);
  if(step<1)return 0;
  return {solace:3+3*step,ruin:6+6*step,spiral:90+60*step}[key];
}
function ascentText(key,level){
  const n=ascent(key,level);
  if(!n)return '';
  return {solace:'Парирование лечит обоих на '+n+'.',
    ruin:'Третий удар при попадании обжигает врагов вокруг на '+n+'.',
    spiral:'Рывок поглощает вражеские стрелы в радиусе '+n+'.'}[key];
}
