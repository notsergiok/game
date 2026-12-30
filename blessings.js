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
const GIFTS={
  grace:{name:'Живой свет',benefit:'Каждую секунду восстанавливает 2 здоровья.',cost:'Урон оружием снижается на 22%.',look:'Золотой нимб'},
  marble:{name:'Белая твердыня',benefit:'Раз в 7 секунд полностью поглощает удар или урон от огня.',cost:'Скорость бега снижается на 15%.',look:'Мраморные наплечники'},
  horns:{name:'Корона пепла',benefit:'Все удары оружием наносят на 40% больше урона.',cost:'Максимум здоровья уменьшается на 30.',look:'Огненные рога'},
  claws:{name:'Кровавый пир',benefit:'Третий удар серии лечит на 8 за каждого задетого врага.',cost:'Зелье восстанавливает 25 здоровья вместо 55.',look:'Багровые когти'},
  longarms:{name:'Бесконечный хват',benefit:'Радиус всех ударов оружием увеличивается на 50%.',cost:'Времени на парирование оружием и щитом на 70% меньше.',look:'Удлинённые руки'},
  blink:{name:'Звёздный шаг',benefit:'В конце рывка ударная волна наносит 45 урона врагам рядом.',cost:'Каждый рывок требует ещё 12 выносливости.',look:'Кристаллы на ногах'}
};
function hasGift(actor,id){return actor.gifts?.includes(id) || false;}
function strikeFactors(a){
  return {
    force:(a.perks.has('damage')?1.3:1)*(hasGift(a,'grace')?.78:1)*(hasGift(a,'horns')?1.4:1),
    reach:(a.perks.has('reach')?1.25:1)*(hasGift(a,'longarms')?1.5:1)
  };
}
function dashCost(h){return (h.gear.back==='angelWings'?11:22)+(hasGift(h,'blink')?12:0);}
function potionPower(h){return hasGift(h,'claws')?25:55;}
function parryTime(h){
  const windowSize=.22+(h.gear.shield==='round'?.1:0)+(h.perks.has('riposte')?.11:0);
  return windowSize*(hasGift(h,'longarms')?.3:1);
}
const SCHOOLS={damage:'ruin',haste:'spiral',drain:'ruin',heart:'solace',riposte:'solace',dash:'spiral',reach:'spiral',armor:'solace',fury:'ruin'};
const MUTATIONS={
  solace:['Золотая искра','Свет в зрачках','Золотой взор','Узор на скулах','Золотая маска','Лик рассвета',
    'Солнечная пыль','Осколки света','Лучи на висках','Зубцы короны','Печать солнца','Солнечный венец',
    'Сияние лопаток','Первое перо','Золотые перья','Взмах зари','Сияющий размах','Крылья света'],
  ruin:['След угля','Жар под кожей','Багровая кожа','Острые зубы','Клыки хищника','Звериные клыки',
    'Костяные наросты','Шипы под кожей','Шипы на плечах','Костяные пластины','Гребень шипов','Костяной хребет',
    'Новый позвонок','Хвост ящера','Хвост зверя','Остриё хвоста','Раскалённый шип','Огненное жало'],
  spiral:['Лиловая жилка','Знак перемен','Печать на груди','Приоткрытое веко','Вертикальный зрачок','Око перемен',
    'Ростки за спиной','Движение под кожей','Лиловые отростки','Витые побеги','Хваткие отростки','Первая пара щупалец',
    'Раздвоение','Второй изгиб','Вторая пара щупалец','Глазные пятна','Новые зрачки','Всевидящие очи']
};
function schoolXP(hero,key){return {current:hero.schoolPoints[key],next:2};}
function raisedDevotion(hero,key,amount=1){
  return {...hero.devotion,[key]:Math.min(18,hero.devotion[key]+amount)};
}
