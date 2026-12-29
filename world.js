'use strict';
// Each edge has two independent door positions on the paintings. The map
// coordinates only describe the graph. They have no bearing on the combat plane.
const rooms={
  cell:{
    title:'Камера узников',short:'Камера',pos:[48,83],tier:0,
    text:'Очнулся? За дверью караул. А через сток можно пройти к воде.',
    top:[[180,687],[359,409],[710,246],[1000,310],[1350,456],[1486,551]],
    fires:[[110,278],[1137,77],[1242,97,.7],[1404,117,.7],[1472,105,.6]],
    doors:{cistern:[357,414],prison:[1360,460]},
    enemies:['guard','guard']
  },
  cistern:{
    title:'Старые стоки',short:'Стоки',pos:[28,64],tier:1,
    text:'Вода смывает следы. Дальше развилка.',
    top:[[267,559],[425,360],[720,320],[1080,330],[1263,363],[1404,572]],
    fires:[[312,288,1.2],[505,220],[530,98],[1150,93],[1186,216,1.2]],
    doors:{cell:[975,791],ossuary:[421,362],forge:[1270,366]},
    enemies:['guard','archer','guard']
  },
  prison:{
    title:'Тюремные казематы',short:'Казематы',pos:[68,65],tier:1,
    text:'За решёткой звенит сталь. Там оружейная.',
    top:[[225,690],[310,526],[570,368],[808,251],[1050,340],[1380,430],[1480,555]],
    fires:[[211,274],[434,175],[644,91],[832,6],[1005,167,1.7],[1555,340,1.9]],
    doors:{cell:[409,773],forge:[592,366],arsenal:[1315,430]},
    enemies:['guard','guard','archer']
  },
  ossuary:{
    title:'Костница',short:'Костница',pos:[15,47],tier:2,
    text:'Все эти кости… Неужели здесь столько лет казнили людей?',
    top:[[196,645],[590,325],[1080,325],[1358,417],[1510,580]],
    fires:[[205,74,1.6],[323,258,.5],[765,198,.45],[898,160,.45],[1292,98],[1567,166],[1638,575,1.5]],
    doors:{cistern:[578,800],chapel:[1350,422]},
    enemies:['brute','guard','archer','?']
  },
  forge:{
    title:'Железная кузня',short:'Кузня',pos:[49,51],tier:2,
    text:'Беги из огненных кругов! Даже сапоги кузнеца тут не спасут.',
    top:[[195,600],[320,385],[600,346],[835,248],[1170,355],[1480,500]],
    fires:[[190,265],[570,112],[1215,133],[1390,222,2.4],[1460,303],[134,766]],
    doors:{prison:[1260,778],cistern:[435,773],bridge:[354,390]},
    enemies:['brute','guard','archer','?']
  },
  arsenal:{
    title:'Оружейная башня',short:'Оружейная',pos:[82,46],tier:2,
    text:'Всё, что отбирали у пленников. Даже оружие древних царей.',
    top:[[167,521],[256,362],[611,356],[1045,343],[1397,396],[1503,514]],
    fires:[[138,307,1.4],[455,115],[537,229,.5],[1248,99],[1481,187,.5]],
    doors:{prison:[247,382],bridge:[1394,410]},
    enemies:['guard','guard','brute','?']
  },
  chapel:{
    title:'Алая часовня',short:'Часовня',pos:[19,21],tier:3,
    text:'Видишь крылья у алтаря? Покончим со стражей и заберём их.',
    top:[[152,544],[224,346],[610,348],[902,379],[1299,353],[1467,349],[1520,542]],
    fires:[[86,189],[290,144],[505,204],[1188,204],[1398,144],[1601,191],[75,557],[1618,591]],
    doors:{ossuary:[242,359],bridge:[1449,366]},
    enemies:['brute','brute','archer','guard','?']
  },
  bridge:{
    title:'Мост осуждённых',short:'Мост',pos:[53,32],tier:3,
    text:'За воротами двор казней. На лестнице слева пахнет ладаном.',
    top:[[210,475],[445,286],[808,288],[1147,358],[1321,353],[1445,477]],
    bottom:[[210,510],[464,648],[699,824],[936,824],[1226,646],[1445,509]],
    fires:[[176,451,1.3],[497,135],[1189,124],[1256,260,.55],[1522,188],[1578,397],[580,844],[1073,839]],
    doors:{chapel:[426,301],forge:[807,778],arsenal:[1199,640],court:[1333,375]},
    enemies:['brute','archer','guard','guard','?']
  },
  court:{
    title:'Двор казней',short:'Двор казней',pos:[76,13],tier:4,
    text:'Варг, хранитель ключей. За его спиной — свобода.',
    top:[[174,545],[425,415],[620,390],[1150,405],[1460,525],[1502,600]],
    fires:[[120,276],[339,232],[155,612,1.6],[1338,265],[1350,346],[1554,618,1.7]],
    doors:{bridge:[584,796],outside:[835,393]},
    enemies:['boss','guard','archer']
  }
};
function boundary(path,x){
  const i=path.findIndex(p=>p[0]>=x)||1;
  const [x1,y1]=path[i-1],[x2,y2]=path[i];
  return y1+(y2-y1)*(x-x1)/(x2-x1);
}
function keepOnFloor(area,a){
  const top=area.top;
  a.x=clamp(a.x,top[0][0],top[top.length-1][0]);
  const yMin=boundary(top,a.x);
  const yMax=area.bottom?boundary(area.bottom,a.x):831-Math.max(0,Math.abs(a.x-836)-408)*.59;
  a.y=clamp(a.y,yMin,Math.max(yMin,yMax));
  return a;
}
const STARTING_GEAR={hero:{main:'club',legs:'rags'},ally:{main:'shortBow',chest:'hide',boots:'boots',gloves:'mitts',back:'forestCape'}};
const LEVEL_AT=[4,9,15,22,29];
class Expedition {
  constructor(event){
    this.event=event;
    this.serial=0;this.found=new Set();this.bag=[];this.visited=new Set();this.discovered=new Set();
    this.states={};this.elapsed=0;this.kills=0;this.parries=0;this.potions=3;
    this.pending=[];this.talentChoices=[];this.hasKey=false;this.ended=false;
    this.hero=createActor('hero',801,572);
    this.ally=createActor('ally',609,631);
    this.ally.dir=.38;
    for(const a of [this.hero,this.ally]){
      a.worn={};
      for(const [slot,id] of Object.entries(STARTING_GEAR[a.kind])){
        const item=this.copyItem(id);
        a.worn[slot]=item; this.found.add(id);
      }
      syncGear(a);
    }
    this.enter('cell');
  }
  copyItem(id){return {...CATALOG[id],uid:++this.serial};}
  // Preview and actual equipping share the same displacement rules.
  preview(item,slot=item?.slot){
    if(!this.bag.includes(item) || item.ally || !(item.slot===slot || (slot==='off' && item.slot==='main' && !item.twoHanded)))return null;
    const worn={...this.hero.worn};
    if(item.twoHanded)worn.off=null;
    if(slot==='off'&&worn.main?.twoHanded)worn.main=null;
    if(slot==='off'&&item.slot==='main'&&!worn.main)slot='main';
    worn[slot]=item;
    return worn;
  }
  equip(item,slot){
    const worn=this.preview(item,slot);
    if(!worn)return false;
    this.bag.splice(this.bag.indexOf(item),1);
    for(const [key,old] of Object.entries(this.hero.worn)){
      if(old && worn[key]!==old)this.bag.push(old);
    }
    this.hero.worn=worn;
    this.hero.swing=0;this.hero.block=false;
    syncGear(this.hero);
    return true;
  }
  unequip(slot){
    const w=this.hero.worn;
    if(!SLOTS[slot] || !w[slot])return false;
    this.bag.push(w[slot]);w[slot]=null;
    if(slot==='main' && w.off?.weapon){w.main=w.off;w.off=null;}
    this.hero.swing=0;this.hero.block=false;
    syncGear(this.hero);return true;
  }
  drop(item){
    const i=this.bag.indexOf(item);
    if(i<0)return false;
    this.bag.splice(i,1);
    this.place(item,this.hero,false);return true;
  }
  place(item,source,auto=true){
    let pos;
    for(let i=0;i<14;i++){
      const dir=rand(0,TAU), r=i<5?rand(42,72):rand(83,139);
      pos=keepOnFloor(this.area,{x:source.x+Math.cos(dir)*r,y:source.y+Math.sin(dir)*r*ISO});
      if(!this.drops.some(other=>distance(pos,other)<64))break;
    }
    const loot={...pos,item,auto,delay:auto?.38:0};
    this.drops.push(loot);
    this.event('drop',loot,item);
    return loot;
  }
  collect(loot){
    const i=this.drops.indexOf(loot);
    if(i<0||distance(loot,this.hero)>118)return false;
    this.drops.splice(i,1);this.bag.push(loot.item);this.found.add(loot.item.id);
    this.event('collect',loot,loot.item);return true;
  }
  // Mira receives her own share. No item is taken out of the player's bag.
  allyLoot(){
    const a=this.ally;
    const candidates=Object.values(CATALOG).filter(i=>(i.ally||['chest','gloves','arms','legs','boots','back','helm'].includes(i.slot))
      && i.rarity<=Math.min(3,this.area.tier+1) && i.id!=='rags' && (i.slot!=='back'||i.back==='cape'));
    const value=i=>!i?0:i.ally?i.damage/i.interval:(i.armor||0)+(i.speed||0)*.39;
    const upgrade=candidates.filter(i=>value(i)>value(a.worn[i.slot]));
    if(!upgrade.length)return;
    const bows=upgrade.filter(i=>i.ally);
    const chosen=bows.length && (this.kills===2 || Math.random()<.25)
      ?bows.sort((a,b)=>a.damage-b.damage)[0]:pick(upgrade);
    a.worn[chosen.slot]=this.copyItem(chosen.id);
    this.found.add(chosen.id);syncGear(a);
    this.event('allyItem',a,chosen);
  }
  rewardFor(e){
    const tier=this.area.tier;
    const pool=Object.values(CATALOG).filter(i=>!i.ally && i.id!=='rags' && i.rarity<=Math.min(3,tier+1));
    const loot=(filter)=>{
      const all=pool.filter(filter);
      return pick(all.filter(i=>!this.found.has(i.id)))||pick(all);
    };
    let choice;
    if(e.kind==='boss'){
      this.hasKey=true;
      choice=loot(i=>i.slot==='main'&&i.rarity===3);
      this.event('key',e);
    }else if(this.kills===1)choice=CATALOG.buckler;
    else if(this.kills===2)choice=pick([CATALOG.sabre,CATALOG.falchion,CATALOG.kisten]);
    else{
      const rare=Math.random()<.055 && tier>=2?3:Math.min(2,tier+1,Math.floor(rand(0,2.55)));
      const weapon=Math.random()<.45;
      choice=loot(i=>(i.slot==='main')===weapon && i.rarity===rare)||loot(i=>i.rarity===rare);
    }
    this.place(this.copyItem(choice.id),e);
    if(e.kind==='brute' || this.kills===1 || this.kills%4===0){
      const extra=this.kills===1?CATALOG.hide:loot(i=>i.slot!=='main' && i.rarity<3);
      this.place(this.copyItem(extra.id),e);
    }
    if(this.kills%2===0)this.allyLoot();
    if(LEVEL_AT.includes(this.kills)){
      const a=this.ally;
      const perks=shuffled(growth.ally.filter(([id])=>!a.perks.has(id))).slice(0,3);
      const priority=this.hero.hp<this.hero.max*.55?['salve','frost']:a.perks.has('twin')?['pace','power','pierce']:['twin','poison','blast'];
      const chosen=priority.map(k=>perks.find(p=>p[0]===k)).find(Boolean)||perks[0];
      a.perks.add(chosen[0]);a.level++;syncGear(a);
      this.hero.level++;this.pending.push(this.hero.level);
      this.event('talent',a,chosen);
    }
  }
  offers(){
    if(!this.pending.length)return [];
    if(!this.talentChoices.length)this.talentChoices=shuffled(growth.hero.filter(([id])=>!this.hero.perks.has(id))).slice(0,3);
    return this.talentChoices;
  }
  learn(id){
    if(!this.offers().some(row=>row[0]===id))return false;
    const h=this.hero; h.perks.add(id);
    if(id==='heart'){h.max+=40;h.hp=h.max;}
    syncGear(h);this.pending.shift();this.talentChoices=[];return true;
  }
  populate(){
    const first=this.map==='cell',boss=this.map==='court';
    const starts=first?[[1124,518],[1231,696]]:boss?[[855,493],[1207,580],[470,482]]:
      shuffled([[819,418],[431,557],[1130,468],[1193,661],[605,680],[838,691],[621,439]]);
    const types=this.area.enemies.map(t=>t==='?'?pick(['guard','archer','brute']):t);
    for(const [i,kind] of types.entries()){
      const slot=starts.findIndex(([x,y])=>distance({x,y},this.hero)>226);
      const [x,y]=starts.splice(slot<0?0:slot,1)[0];
      const e=createActor(kind,x,y);
      const tier=this.area.tier;
      if(kind!=='boss'){
        e.max=e.hp=Math.round(e.hp*(first?.82:1+.31*tier));
        e.damage+=first?-3:tier*3;
      }
      if(kind==='guard' && i%2)e.gear.parts={helmet:'black',leftShoulder:'black',rightBracer:'black'};
      if(kind==='brute'&&this.map==='forge')e.gear.parts={leftShoulder:'gold',leftBracer:'iron'};
      e.cd=rand(.45,1.05);e.dir=angle(e,this.hero);e.speed*=rand(.95,1.07);
      e.entry=0;
      this.constrain(e);this.foes.push(e);
    }
  }
  enter(name,from=null){
    this.map=name;this.area=rooms[name];this.age=0;this.awake=false;this.goal=null;
    this.shots=[];this.hazards=[];this.hazardCD=2.7;this.familiarCD=2;
    this.fresh=!this.visited.has(name);
    this.visited.add(name);this.discovered.add(name);
    this.doors=Object.entries(this.area.doors).map(([to,[x,y]])=>{
      if(rooms[to])this.discovered.add(to);
      return {x,y,to};
    });
    if(from){
      const [x,y]=this.area.doors[from];
      const dir=angle({x,y},{x:835,y:570});
      for(const a of [this.hero,this.ally]){
        const ds=a===this.hero?126:70;
        Object.assign(a,{x:x+ds*Math.cos(dir),y:y+ds*Math.sin(dir)*ISO,dir,
          moving:0,swing:0,chain:0,cd:0,dodge:0,block:false,parry:0,inv:.58,
          vx:0,vy:0,knockX:0,knockY:0,hurt:0});
        this.constrain(a);
      }
    }
    // Only the active room simulates. Its mutable collections survive a retreat.
    const state=this.states[name]??={foes:[],drops:[],marks:[],cleared:false};
    this.foes=state.foes;this.drops=state.drops;this.marks=state.marks;
    if(this.fresh)this.populate();
    else for(const e of this.foes){e.wind=0;e.swing=0;e.cd=.5;}
  }
  travel(door){
    if(this.ended||!this.doors.includes(door)||distance(this.hero,door)>125)return false;
    this.goal=null;
    if(door.to==='outside'){
      if(!this.hasKey){this.event('hint',this.hero,'Ключ у Варга');return false;}
      this.ended=true;this.event('win',this.hero);return true;
    }
    this.enter(door.to,this.map);this.event('travel',this.hero);return true;
  }
  nearest(){
    const options=[...this.drops,...this.doors];
    return closest(this.hero,options.filter(p=>distance(this.hero,p)<=(p.to?125:118)));
  }
  interact(target=this.nearest()){
    if(!target)return false;
    return target.to?this.travel(target):this.collect(target);
  }
  clearRoom(){
    this.states[this.map].cleared=true;
    this.hazards=[];this.shots=[];
    this.heal(this.hero,10);
    if(this.ally.hp>0)this.heal(this.ally,28);
    if(['cistern','arsenal','chapel'].includes(this.map))this.potions=Math.min(4,this.potions+1);
    const bonus={
      cistern:['boarspear','shovel','flail','pitchfork'],
      prison:['hauberk','rusMail','tanko','lacquer'],
      forge:['hellfire','demon','demonWings'],
      arsenal:['angelLight','hellfire'],
      chapel:['angelWings','demonWings'],
      ossuary:['angel','demon'],
      bridge:['goldUr','sunShield','gothic']
    }[this.map];
    if(bonus)this.place(this.copyItem(pick(bonus)),{x:840,y:526});
    this.event('clear',this.hero);
  }
  constrain(a){keepOnFloor(this.area,a);}
  worldStep(dt){
    const h=this.hero;
    for(const drop of [...this.drops]){
      drop.delay=Math.max(0,drop.delay-dt);
      if(!drop.delay && drop.auto && distance(h,drop)<91)this.collect(drop);
    }
    if(!this.foes.length || (this.familiarCD-=dt)>0)return;
    this.familiarCD=h.gear.back==='angel'?4:2;
    if(h.gear.back==='angel')this.heal(h,7);
    if(h.gear.back==='demon'){
      const e=closest(h,this.foes);
      if(distance(h,e)<720){
        this.event('bolt',h,e);
        this.hit(e,h,27,65,'burn');
      }
    }
  }
}

const journal={
  cell:'На стене нацарапано девять кружков. Под первым — имена Эрика и Миры. Камень вокруг них стёрт десятками пальцев.',
  cistern:'На решётках застряли золотые нити с жреческих риз. Вода течёт сюда из-под часовни.',
  prison:'Дежурный начал писать приговор Эрику, но не успел вписать преступление. Внизу уже стоит печать Варга.',
  arsenal:'На полках стоят шлемы из царств, которых давно нет на карте. На каждом бирка с датой завтрашней казни.',
  forge:'Под слоем золы лежит сломанная печать. Чёрное солнце на ней теплится, словно уголь.',
  ossuary:'Черепа здесь считают парами. Под последней полкой оставлены два пустых гнезда.',
  chapel:'В книге у алтаря записано, что за каждую пару казнённых Варг получает лишний год жизни.',
  bridge:'Внизу спит город. С этой стороны у башенных часов нет стрелок.',
  court:'На внутренней стороне ворот сотни зарубок. Последнюю Варг сделал сегодня утром.'
};
