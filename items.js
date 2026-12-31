'use strict';
// Templates never belong to an inventory. A dropped or worn item is an
// individual object, so two sabres of the same type can occupy different hands.
const SLOTS = {
  main:'Правая рука',off:'Левая рука',helm:'Голова',chest:'Торс',
  legs:'Ноги',boots:'Ступни',arms:'Руки',gloves:'Перчатки',back:'Плащ'
};
const CATALOG={}, blueprints={};
const effectNames={
  fire:'Пламя', venom:'Яд', frost:'Иней', siphon:'Жатва', lightning:'Гроза',
  refuge:'Обет', vigor:'Живица', thorns:'Тернии', haste:'Попутный ветер'
};
const physicalNotes={
  blunt:'Шанс травмы 42%.',pierce:'Игнорирует броню.',cut:'Кровотечение на 3 с.',arcane:''
};
const enchantments={
  fire:n=>'Поджог на 2 с, '+n+' урона/с.',
  venom:n=>'Отравление на 4 с, '+n+' урона/с.',
  frost:n=>'Замедление на 45% на '+n+' с.',
  siphon:n=>'Удар возвращает '+n+' здоровья.',
  lightning:n=>'Молния бьёт соседа на '+n+' или саму цель вполсилы.',
  refuge:n=>'Парирование лечит на '+n+'.',
  vigor:n=>'После победы восстанавливает '+n+' здоровья.',
  thorns:n=>'Возвращает '+n+' урона в ближнем бою.',
  haste:n=>'Рывок возвращает '+n+' выносливости.'
};
// A catalogue entry is the starting grade for that design. Individual copies
// can roll a higher grade or be blessed, without ever modifying the blueprint.
function craftItem(id,rarity=blueprints[id].rarity,rank=0){
  const b=blueprints[id], item={...b,rarity,rank};
  if(b.iron)return {...item,effect:'ironBriefs',power:1,rank:Math.min(rank,IRON_MAX),rarity:3,armor:5+Math.floor(Math.min(rank,IRON_MAX)/2)};
  const legendary=rarity===3;
  let effect='',power=0;
  if(b.weapon){
    const type=b.ally||b.style==='thrust'?'pierce':
      ['hell','light'].includes(b.style)?'arcane':
      ['crush','chain','burn'].includes(b.style)&&!['halberd','bronzeAxe'].includes(id)?'blunt':'cut';
    item.damageType=type;
    item.damage=Math.round(b.damage*(1+.075*rarity+.065*rank));
    item.interval=+(b.interval/(1+.055*rarity+.027*rank)).toFixed(3);
    const defensive=type==='blunt'||['rapier','sabre','shashka','katana','yataghan','broadsword','bastard','falchion','flamberge','claymore'].includes(id);
    if(defensive){
      item.guard=2*rarity+rank;
      item.armor=rarity+rank;
    }
    if(rarity>=2&&type!=='arcane'){
      if(['flamberge','broadsword','halberd','bardiche','torch','ebonyBow','sabre'].includes(id))effect='fire';
      else if(['katana','rapier','sickleSword','pitchfork','shashka','kisten','falchion'].includes(id))effect='venom';
      else if(['trident','pike','naginata','glaive','lucerne'].includes(id))effect='frost';
      else if(['warhammer','morningstar','flail','club','starBow'].includes(id))effect='lightning';
      else effect='siphon';
      power=({fire:8,venom:5,frost:2,siphon:3,lightning:22})[effect];
    }
    if(b.style==='light')effect='siphon',power=3;
    if(b.style==='hell')effect='lightning',power=18;
  }else{
    item.armor=(b.armor||0)+Math.max(0,rarity-b.rarity)+rank;
    if(b.shield)item.block=Math.max(5,b.block-rank-Math.max(0,rarity-b.rarity));
    if(b.relicEffect){
      // These boots keep their own ability through every blessing.
      effect=id;
    }else if(rarity>=2){
      effect=({off:'refuge',arms:'refuge',chest:'thorns',boots:'haste',legs:'haste',helm:'vigor',gloves:'vigor',back:'vigor'})[b.slot];
      power=({refuge:4,vigor:3,thorns:12,haste:4})[effect];
    }
  }
  item.effect=effect;
  item.power=b.relicPower??(legendary?Math.ceil(power*1.5):power);
  item.effectText=b.relicEffect||[physicalNotes[item.damageType],effect&&effectNames[effect]+' · '+enchantments[effect](item.power)].filter(Boolean).join(' ');
  return item;
}
function registerItem(id,name,slot,rarity,props){
  blueprints[id]=Object.freeze({id,name,slot,rarity,origin:'Тюремный арсенал',desc:'',...props});
  CATALOG[id]=Object.freeze(craftItem(id));
}
function effectPower(actor,effect){
  return Object.values(actor.worn||{}).reduce((n,i)=>n+(i?.effect===effect?i.power:0),0);
}
// id, label, hands, damage, reach, seconds per swing, rarity, attack style
const weaponData=[
  ['club','Дубина',1,22,143,.33,0,'crush'],
  ['shovel','Лопата',2,34,185,.40,0,'sweep'],
  ['morningstar','Моргенштерн',1,38,151,.37,1,'crush'],
  ['bardiche','Бердыш',2,54,208,.47,1,'sweep'],
  ['broadsword','Палаш',1,32,175,.31,1,'edge'],
  ['shashka','Шашка',1,27,163,.25,1,'edge'],
  ['sabre','Сабля',1,29,170,.28,1,'sweep'],
  ['halberd','Алебарда',2,54,226,.44,2,'crush'],
  ['pike','Пика',2,44,297,.41,1,'thrust'],
  ['flail','Цеп',2,51,196,.46,1,'chain'],
  ['scythe','Коса',2,45,218,.40,2,'sweep'],
  ['falchion','Фальчион',1,33,153,.32,1,'edge'],
  ['warhammer','Боевой молот',1,42,150,.36,2,'crush'],
  ['cudgel','Палица',1,34,158,.38,0,'crush'],
  ['trident','Трезубец',2,46,242,.38,2,'thrust'],
  ['yataghan','Ятаган',1,28,150,.24,2,'edge'],
  ['glaive','Глефа',2,49,222,.43,1,'sweep'],
  ['katana','Катана',2,40,186,.30,2,'edge'],
  ['claymore','Клеймор',2,61,218,.48,2,'sweep'],
  ['flamberge','Фламберг',2,56,226,.44,2,'edge'],
  ['boarspear','Рогатина',2,47,249,.42,1,'thrust'],
  ['pitchfork','Вилы',2,32,218,.37,0,'thrust'],
  ['naginata','Нагината',2,45,225,.37,2,'sweep'],
  ['lucerne','Люцернский молот',2,66,213,.50,2,'crush'],
  ['rapier','Рапира',1,24,201,.23,1,'thrust'],
  ['bastard','Меч-ублюдок',1,36,185,.35,1,'edge'],
  ['hellfire','ЧЕРНЫЙ ДЕМОНИЧЕСКИЙ ОГОНЬ ПРЕИСПОДНЕЙ',2,57,223,.43,3,'hell'],
  ['angelLight','Добрый всеубивающий свет ангелов',2,53,233,.40,3,'light'],
  ['kisten','Кистень',1,36,181,.35,1,'chain'],
  ['torch','Факел',1,20,148,.33,0,'burn'],
  ['bronzeAxe','Шумерский топор',1,31,151,.34,1,'crush'],
  ['sickleSword','Серповидный меч',1,34,162,.31,2,'edge']
];
const techniques={
  crush:'Сильнее отбрасывает врагов. Третий удар ненадолго оглушает.',
  sweep:'Широкий взмах задевает и врагов сбоку.',
  edge:'Третий удар серии наносит двойной урон.',
  thrust:'Прямой выпад. Последняя треть длины даёт +40% к урону.',
  chain:'Груз на гибкой связке. Удар замедляет врага на секунду.',
  burn:'Поджигает цель на 2 секунды. Огонь наносит 5 урона в секунду.',
  hell:'Круговой удар чёрным пламенем. Ожог наносит 14 урона в секунду.',
  light:'Третий удар накрывает весь круг, добивает ослабленных врагов и исцеляет обоих героев на 5.'
};
for(const [id,name,hands,damage,range,interval,rarity,style] of weaponData){
  const origin=rarity===3?'Реликвия Чёрного солнца':id==='bronzeAxe'?'Шумер · ок. 2900–2350 до н. э.':
    id==='sickleSword'?'Северная Месопотамия · ок. 1307–1275 до н. э.':'Тюремный арсенал';
  registerItem(id,name,'main',rarity,{twoHanded:hands===2,damage,range,interval:+(interval*1.72).toFixed(3),style,origin,desc:techniques[style],weapon:id});
}
for(const [id,name,rarity,damage,interval] of [
  ['shortBow','Трофейный лук',0,12,.83],['hornBow','Роговой лук',1,15,.78],
  ['ebonyBow','Тисовый лук',2,19,.75],['starBow','Лук закатной звезды',3,22,.69]
]){
  registerItem(id,name,'main',rarity,{weapon:'bow',twoHanded:true,damage,interval:interval*1.65,range:815,ally:true,
    origin:'Снаряжение Друга',desc:'Друг сама выбирает лук и ведёт огонь.'});
}
for(const [id,name,shield,block,rarity] of [
  ['buckler','Круглый щит','round',19,0],['kite','Каплевидный щит','heater',14,1],
  ['sunShield','Щит чёрного солнца','heater',10,2]
])registerItem(id,name,'off',rarity,{shield,block,armor:rarity+2,
  desc:shield==='round'?'Лёгкий щит. Окно парирования длиннее на 0,1 с.':'Снижает расход выносливости при блоке.'});

// Region and period describe the historical inspiration. Values and slot
// boundaries are game mechanics, not claims about archaeological finds.
const armorData=[
 ['rags','Рваные штаны','legs','rags',0,0,0,'Тюремная камера','Всё, что оставили при обыске.'],
 ['hide','Кожаная куртка','chest','leather',0,5,3,'Тюремный караул','Гибкая кожа позволяет быстро менять стойку.'],
 ['cuir','Наручи из варёной кожи','arms','leather',1,4,3,'Западная Европа · XIV век','Жёсткая формованная кожа прикрывает предплечья.'],
 ['boots','Сапоги гонца','boots','leather',0,2,9,'Тюремный караул','Удобная обувь для бега по скользкому камню.'],
 ['mitts','Перчатки лучника','gloves','leather',0,2,3,'Тюремный караул','Мягкая кожа защищает пальцы от тетивы.'],
 ['hauberk','Нормандский хауберк','chest','mail',1,11,-3,'Западная Европа · XI–XII века','Длинная кольчуга с рукавами и разрезами для верховой езды.'],
 ['coif','Кольчужный капюшон','helm','mail',1,6,0,'Западная Европа · XIII век','Кольца укрывают голову и шею.'],
 ['chausses','Кольчужные шоссы','legs','mail',1,7,-2,'Западная Европа · XII–XIII века','Плетёная из колец защита ног крепится к поясу.'],
 ['mailMitts','Кольчужные рукавицы','gloves','mail',1,4,0,'Западная Европа · XIII век','Рукавицы составляют продолжение кольчужного рукава.'],
 ['salet','Салад','helm','silver',2,8,-2,'Германия · XV век','Заострённый назатыльник прикрывает шею.'],
 ['gothic','Готическая кираса','chest','silver',2,17,-6,'Германия · XV век','Рёбра жёсткости усиливают поверхность стальных пластин.'],
 ['milan','Миланские наручи','arms','silver',2,7,-2,'Италия · XV век','Сочленённые пластины оставляют локоть подвижным.'],
 ['sabatons','Стальные сабатоны','boots','silver',2,6,0,'Западная Европа · XV–XVI века','Поперечные полосы стали повторяют сгиб стопы.'],
 ['gauntlet','Латные перчатки','gloves','iron',2,6,-1,'Милан · около 1585 года','Мелкие пластины защищают каждый палец.'],
 ['greaves','Воронёные поножи','legs','black',2,9,-3,'Западная Европа · XVI век','Стальные створки охватывают голень.'],
 ['rusHelm','Шелом дружинника','helm','iron',1,6,1,'Русь · XI–XIII века','Высокая тулья, к нижнему краю подвешена бармица.'],
 ['rusMail','Кольчуга дружинника','chest','mail',1,10,0,'Русь · XI–XIII века','Короткорукавная рубаха из склёпанных колец.'],
 ['rusBracer','Створчатые наручи','arms','iron',1,6,-1,'Русь · XIII–XIV века','Металлические створки соединены шарнирами.'],
 ['rusLam','Дощатая броня','chest','lamellar',1,12,-2,'Восточная Европа · XII–XIV века','Ряды небольших пластин стянуты ремешками.'],
 ['bekhter','Бехтерец','chest','black',2,15,-3,'Восточная Европа · XVI век','Полосы узких пластин соединены кольчужным плетением.'],
 ['tanko','Танко','chest','iron',2,14,-3,'Япония · Кофун, IV век','Жёсткий панцирь из железных пластин.'],
 ['keiko','Кэйко','chest','lamellar',2,13,1,'Япония · Кофун, V–VI века','Мелкие пластины связаны в подвижные ряды.'],
 ['kofun','Шлем с козырьком','helm','iron',2,7,0,'Япония · Кофун, V–VI века','Сборный шлем с выступающим над лицом козырьком.'],
 ['shin','Поножи всадника','legs','lamellar',1,6,2,'Япония · Кофун, V–VI века','Продольные железные полосы прикрывают голени.'],
 ['lacquer','Лакированный панцирь','chest','leather',1,9,3,'Китай · V–III века до н. э.','Кожаные пластины с лаковым покрытием связаны шнуром.'],
 ['han','Панцирь воина Хань','chest','lamellar',1,12,-1,'Китай · Хань, 206 до н. э. – 220 н. э.','Ряды железных ламелей перекрывают друг друга.'],
 ['tang','Сияющие зерцала','chest','gold',2,14,-1,'Китай · Тан, VII–IX века','Два округлых диска на груди доспеха мингуанкай.'],
 ['tangArms','Наплечники стража','arms','lamellar',2,6,1,'Китай · Тан, VII–IX века','Игровая интерпретация плечевой защиты фигур стражей.'],
 ['urHelm','Шлем царской гвардии Ура','helm','bronze',1,5,3,'Шумер · III тыс. до н. э.','По мотивам медных шлемов из царского некрополя Ура.'],
 ['goldUr','Золотой шлем Мескаламдуга','helm','gold',3,9,3,'Шумер · III тыс. до н. э.','Рельеф имитирует причёску. Боевые свойства ритуального предмета вымышлены.'],
 ['scale','Чешуйчатая броня колесничего','chest','bronze',2,13,0,'Передняя Азия · поздняя бронза','Реконструкция по мотивам бронзовых чешуек на гибкой основе.']
];
for(const [id,name,slot,material,rarity,armor,speed,origin,desc] of armorData)
  registerItem(id,name,slot,rarity,{material,armor,speed,origin,desc,helm:id==='coif'?'hood':'salet'});
registerItem('angelStep','ПОСТУПЬ АНГЕЛА','boots',3,{
  material:'gold',armor:6,speed:15,unique:true,origin:'Реликвия Чёрного солнца',
  desc:'На пыльном камне остаётся отпечаток пера.',
  relicPower:.7,radius:235,relicEffect:'Вспышка при рывке оглушает врагов вокруг на 0,7 с.'
});
registerItem('horsemen','КОПЫТА ЧЕТЫРЕХ ВСАДНИКОВ АПОКАЛИПСИСА','boots',3,{
  material:'black',armor:11,speed:8,unique:true,origin:'Реликвия Чёрного солнца',
  desc:'Из-под подошв летят искры. На камне чернеют обугленные следы.',
  relicPower:.25,radius:330,relicEffect:'Враги в радиусе 330 атакуют на 25% медленнее.'
});
for(const [id,name,back,cape,rarity,armor,speed,desc] of [
 ['redCape','Плащ караульного','cape','#cd252b',0,2,4,'Выцветший плащ с оборванной застёжкой.'],
 ['forestCape','Накидка следопыта','cape','#1b9595',1,3,7,'Плотная ткань не мешает на бегу.'],
 ['nightCape','Полуночная мантия','cape','#573278',2,6,8,'Её подкладка расшита именами пропавших узников.'],
 ['angelWings','Крылья рассвета','angelWings','#faefd8',3,6,14,'Каждый рывок стоит вдвое меньше выносливости.'],
 ['demonWings','Крылья бездны','demonWings','#b01a26',3,5,12,'Рывок поджигает врагов на пути.'],
 ['angel','Ангел-хранитель','angel','#ecbf54',3,5,7,'Спутник за спиной каждые 4 секунды боя восстанавливает 7 здоровья.'],
 ['demon','Бес-подстрекатель','demon','#bd2323',3,4,9,'Маленький демон каждые 2 секунды посылает в ближайшего врага сгусток пламени.']
])registerItem(id,name,'back',rarity,{back,cape,armor,speed,desc,origin:rarity===3?'Реликвия Чёрного солнца':'Одежда путника'});

// The other eight pieces exist only as outgrowths of the original relic.
// Their stats never go through the random enchantment or loot tables.
const IRON_STAGES=[
  ['legs','ironBriefs','Чёрные железные трусы','Голод','Каждая гибель врага даёт 1 похвалу. Боги отзывают дары и закрывают алтари.',{}],
  ['boots','ironBoots','Сапоги узника','Тяжёлый шаг','В конце рывка ударная волна наносит 24 урона и отбрасывает врагов.',{armor:6,speed:9}],
  ['chest','ironChest','Крышка саркофага','Глухой стук','Пока у Узника не больше половины здоровья, входящий урон снижен на 25%.',{armor:15}],
  ['arms','ironArms','Наплечники затворника','Звон печатей','Парирование бьёт всех врагов поблизости на 32 урона.',{armor:6}],
  ['gloves','ironGloves','Рукавицы кровопийцы','Глоток','Третий удар серии при попадании возвращает Узнику 12 здоровья.',{armor:5}],
  ['helm','ironHelm','Шлем без забрала','Предчувствие','Друг видит замах раньше. Окно парирования длиннее на 0,10 с.',{armor:7,helm:'salet'}],
  ['back','ironBack','Железная оплётка','Пасть','Во время рывка плащ поглощает вражеские снаряды в радиусе 220.',{armor:6,back:'cape',cape:'#281f26'}],
  ['off','ironShield','Заслон святилища','Отдача','Блок возвращает нападающему весь урон, даже от стрел. Вместо двуручного оружия в руке появится дубина.',{armor:7,shield:'kite',block:12}],
  ['main','ironSword','Последний засов','Разлом','Третий удар серии разрывает печать. Все враги вокруг получают 75 урона.',{weapon:'ironSword',twoHanded:false,damageType:'cut',style:'edge',damage:92,range:188,interval:.51}]
].map(([slot,id,name,ability,description,props],i)=>({rank:i*5,slot,id,name,ability,description,props}));
const IRON_MAX=IRON_STAGES.at(-1).rank;
const IRON_PARTS={};
for(const s of IRON_STAGES){
  const flags={iron:true,unique:true,material:'black',origin:'Заточение · Двое в железе',
    desc:s.rank?'Часть чёрного доспеха. Снять нельзя.':'Изнутри кто-то постучал. Дважды. После надевания снять невозможно.',
    effectText:s.ability+' · '+s.description,...s.props};
  if(!s.rank)registerItem(s.id,s.name,s.slot,3,flags);
  IRON_PARTS[s.id]=CATALOG[s.id]||Object.freeze({id:s.id,slot:s.slot,name:s.name,rarity:3,rank:0,...flags});
}
function ironCore(actor){return actor?.worn?.legs?.id==='ironBriefs'?actor.worn.legs:null;}
// The seal stops at +40. Each tempered part then advances independently,
// retaining its original seal ability. Never mutate the shared templates.
const TEMPER_COST=[10,20,30];
const IRON_TEMPER={
  off:{id:'ironShield',name:'Шипы',effect:n=>({
    name:'Шипастый заслон',spikeDamage:24+20*n,
    temperText:'Рывок наносит каждому на пути '+(24+20*n)+' урона и отрывает конечность. У раненых боссов есть шанс потерять конечность.'
  })},
  main:{id:'ironSword',name:'Длинный клинок',effect:n=>({
    range:IRON_PARTS.ironSword.range+24*n,
    temperText:'Длина лезвия и дальность удара увеличены на '+24*n+'.'
  })},
  back:{id:'ironBack',name:'Вороньи крылья',effect:n=>({
    name:'Чёрные вороньи крылья',back:'ravenWings',wingDelay:6-2*n,
    temperText:'Крылья отбивают удары и стрелы со спины '+(n===3?'без перерыва.':'раз в '+(6-2*n)+' с.')
  })}
};
function temperPreview(h,slot){
  const branch=IRON_TEMPER[slot],part=h.worn[slot],rank=part?.temper||0;
  if(ironCore(h)?.rank!==IRON_MAX||!part?.iron||part.id!==branch?.id||rank>=TEMPER_COST.length)return null;
  return {...part,...branch.effect(rank+1),temper:rank+1};
}
const IRON_TALENTS=[
  ['ironGrip','Хватка','Удар стоит на 3 выносливости меньше.',3],
  ['ironEdge','Натиск','Урон оружием увеличен на 25%.',3],
  ['ironBreach','Взлом','Удар сквозь вражеский блок наносит 85% урона вместо 32%.',3],
  ['ironGuard','Упор','Блок тратит на 6 выносливости меньше.',6],
  ['ironBlood','Переливание','Парирование восстанавливает обоим по 9 здоровья.',6],
  ['ironRevenge','Обратный ход','После парирования ответный удар наносит тройной урон.',6],
  ['ironBond','На двоих','Когда Узник пьёт зелье, Друг получает 40 здоровья.',4],
  ['ironHunt','Гончая','Каждое попадание стрелы Друга возвращает Узнику 5 выносливости.',4],
  ['ironEcho','Второй пульс','Каждая четвёртая попавшая стрела вызывает волну урона вокруг Друга и Узника.',4]
];
function ironAvailable(hero,index){
  return !hero.perks.has(IRON_TALENTS[index][0])&&(index%3===0||hero.perks.has(IRON_TALENTS[index-1][0]));
}

const ratingColors=['#eddbc0','#83d5ae','#81c9ff','#ffc554'];
const naturalAttack={damage:11,range:88,interval:.47,style:'crush'};
function gearFromSlots(w,ally=false){
  const base=ally?'leather':'bare';
  const mat=(slot,fallback=base)=>w[slot]?.material||fallback;
  const parts={helmet:mat('helm'),chest:mat('chest'),skirt:mat('legs',ally?'leather':'rags')};
  for(const side of ['left','right']){
    for(const [bone,slot] of Object.entries({Shoulder:'arms',Sleeve:'arms',Bracer:'arms',Fist:'gloves',Thigh:'legs',Shin:'legs',Boot:'boots'}))
      parts[side+bone]=mat(slot,slot==='legs'&&!ally?'rags':base);
  }
  return {ironRank:w.legs?.iron?w.legs.rank:undefined,weapon:w.main?.weapon||'unarmed',twoHanded:!!w.main?.twoHanded,
    offhand:w.off?.weapon||null,shield:w.off?.shield||'none',
    spikes:w.off?.temper||0,bladeRank:w.main?.temper||0,feathers:w.back?.temper||0,
    cape:w.back?.cape||'none',back:w.back?.back||'none',
    styles:Object.fromEntries(Object.entries(w).filter(([,i])=>i).map(([slot,i])=>[slot,i.id])),
    armor:mat('chest'),helm:w.helm?.helm||(ally?'hood':'bare'),plume:false,parts};
}
function actorGear(a,worn=a.worn,gifts=a.gifts||[],devotion=a.devotion){
  const gear=gearFromSlots(worn,a.kind==='ally');
  gear.gifts=gifts;gear.devotion=devotion;
  gear.twoHanded=needsBoth(gear,worn.main);
  return gear;
}
function syncGear(a){
  a.gear=actorGear(a);
  a.stats=calcStats(a);
}
// One ordinary swing. Keep full precision until the UI or hit resolution.
function weaponStats(a,weapon,paired=!!a.worn.off?.weapon){
  const {force,reach}=strikeFactors(a);
  return {
    damage:weapon.damage*force,
    range:weapon.range*reach,
    interval:weapon.interval*(paired?.76:1)*(a.perks.has('haste')?.8:1)
  };
}
function calcStats(a){
  const w=a.worn,main=w.main||naturalAttack,off=w.off?.weapon?w.off:null;
  const worn=Object.values(w).filter(Boolean);
  const sum=key=>worn.reduce((v,i)=>v+(i[key]||0),0);
  const has=k=>a.perks.has(k);
  // Auto-targeting still uses the average of a right-left-right combo.
  const average=off?{
    damage:(main.damage*2+off.damage)/3,range:(main.range*2+off.range)/3,
    interval:(main.interval*2+off.interval)/3
  }:main;
  const {damage:base,range,interval:delay}=weaponStats(a,average);
  const damage=base*((has('power')?1.45:1)*(has('pierce')?1.15:1));
  const interval=delay/(has('pace')?1.4:1);
  // Preserve armour gains past 40% with diminishing returns.
  const plates=sum('armor'),defense=plates<=40?plates:40+(plates-40)*.35;
  const armor=Math.round(100-(100-Math.min(68,defense))*(has('armor')?.72:1));
  return {damage:Math.round(damage),range:Math.round(range),interval:+interval.toFixed(3),
    speed:Math.round((100+sum('speed'))*(hasGift(a,'marble')?.85:1)-100),armor,block:Math.max(4,(w.off?.block||(off?30:needsBoth(a,main)?29:34))-sum('guard')-(has('ironGuard')?6:0))};
}
function drawLootIcon(ctx,item){
  if(!item)return;
  const gear=gearFromSlots({[item.slot]:item},item.ally);
  if(item.material)gear.armor=item.material;
  const key=item.slot==='main'?'weapon':item.slot==='off'?'shield':item.slot;
  if(typeof window.drawItem==='function')window.drawItem(ctx,gear,key);
  else {ctx.fillStyle='#ffde9a';ctx.font='25px serif';ctx.textAlign='center';ctx.fillText(item.name.slice(0,2),0,8);}
}

// Object numbers refer to the open archival catalogue. Most are analogues
// (including depictions). The separate research notes give the qualifications.
const metReferences={
  bronzeAxe:323778,sickleSword:322443,cuir:26852,hauberk:34011,coif:26861,
  chausses:26861,mailMitts:26861,salet:23091,gothic:22882,milan:23102,
  sabatons:29014,gauntlet:21939,rusHelm:32641,bekhter:22011,
  tanko:22708,keiko:25807,kofun:22087,lacquer:24976,tangArms:44704,scale:551394
};
