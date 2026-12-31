'use strict';
const STARTING_GEAR={hero:{main:'club',legs:'rags'},ally:{main:'shortBow',chest:'hide',boots:'boots',gloves:'mitts',back:'forestCape'}};
const LEVEL_AT=[2,5,8,11,14];
const TEMPLE_LEVELS=[18,22,26,30];
class Expedition {
  constructor(event,seed=Math.floor(Math.random()*4294967296),temple=false,firstAltar=null,layout=null){
    this.inquisition=temple===3;this.temple=!this.inquisition&&!!temple;
    this.chapter=this.inquisition?3:this.temple?2:1;this.previous=null;
    this.cut=null;
    this.seed=seed>>>0;
    const floor=layout||buildDungeon(this.seed,firstAltar);
    this.levels=[...LEVEL_AT,...TEMPLE_LEVELS];
    if(this.temple)templeRooms(floor);
    if(this.inquisition)inquisitionRooms(floor);
    this.rooms=floor.rooms;this.locks=floor.locks;
    this.roomCount=Object.keys(this.rooms).length;
    this.event=event;
    this.serial=0;this.praise=0;this.broken={barrel:0,crate:0};this.found=new Set();this.bag=[];this.visited=new Set();this.discovered=new Set();
    this.states={};this.elapsed=0;this.kills=0;this.parries=0;this.potions=3;
    this.pending=[];this.talentChoices=[];this.hasKey=false;this.ended=false;
    const base=this.rooms.cell;
    this.terrain=new Terrain(floor,this.seed);
    this.terrain.temple=this.temple;this.terrain.inquisition=this.inquisition;this.steps=[];
    this.doors=this.terrain.doors;this.points=this.terrain.points;
    this.shots=[];this.drops=[];this.marks=[];this.hazards=[];this.foes=[];
    this.familiarCD=2;this.inHall=false;this.age=0;this.awake=false;this.goal=null;
    this.hero=createActor('hero',base.x,base.y+62);
    this.hero.dir=-.28;
    this.hero.devotion={solace:0,ruin:0,spiral:0};
    this.ally=createActor('ally',base.x-162,base.y+90);
    this.ally.dir=.38;
    this.hero.schoolPoints={solace:0,ruin:0,spiral:0};
    this.ally.devotion=this.hero.devotion;
    this.hero.gifts=[];this.hero.ward=0;this.hero.graceTick=1;
    for(const a of [this.hero,this.ally]){
      a.worn={};
      for(const [slot,id] of Object.entries(STARTING_GEAR[a.kind])){
        const item=this.copyItem(id);
        a.worn[slot]=item; this.found.add(id);
      }
      syncGear(a);
    }
    for(const a of Object.values(this.rooms)){
      this.states[a.key]={cleared:false};
      this.populate(a);
    }
    this.visit('cell');
  }
  // The door is a boundary for enemies and projectiles, not for the party.
  enterTemple(){
    return this.chapter===1&&this.advanceChapter();
  }
  advanceChapter(){
    if(!this.hasKey||this.ended||this.chapter>=3||this.arena||this.cut)return false;
    const seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
    const next=new Run(this.event,seed,this.temple?3:true);
    next.previous={seed:this.seed,chapters:1+(this.previous?.chapters||0),
      visited:this.visited.size+(this.previous?.visited||0),secrets:this.locks.filter(d=>d.open).length+(this.previous?.secrets||0),
      time:this.elapsed,kills:this.kills,states:this.states};
    for(const key of ['serial','praise','bag','found','elapsed','kills','parries','pending','talentChoices','broken','practice','withIrr'])next[key]=this[key];
    next.potions=Math.min(4,this.potions+1);
    for(const name of ['hero','ally']){
      const from=this[name],to=next[name];
      for(const field of ['level','perks','worn','gifts','devotion','schoolPoints','max','shots','woundMisses']){
        if(from[field]!==undefined)to[field]=from[field];
      }
      to.hp=Math.min(to.max,from.hp+Math.round(to.max*.35));
      syncGear(to);
    }
    // A pledge travels with the hero. Only this floor's prayer consumes its altar.
    this.bolt=this.arcFrom=this.arcEnd=this.hover=this.link=null;
    Object.assign(this,next);
    this.event(this.inquisition?'inquisition':'temple',this.hero);
    return true;
  }
  // An optional chapter start is independent of the player's normal run.
  static templeStart(event,seed,withIrr=false){
    const game=new Run(event,seed,true,withIrr?'spiral':null);
    game.practice=true;game.kills=0;game.praise=6;game.potions=4;
    for(const id of ['naginata','gothic','greaves','boots','rusHelm']){
      const item=game.copyItem(id);game.hero.worn[item.slot]=item;game.found.add(id);
    }
    if(withIrr){
      game.withIrr=true;game.hero.gifts.push('longarms');game.raiseSchool('spiral',12);
      game.bag.push(game.copyItem('claymore'));game.found.add('claymore');
    }
    game.ally.worn.main=game.copyItem('hornBow');game.found.add('hornBow');
    for(const u of [game.hero,game.ally])syncGear(u);
    return game;
  }
  // Chapter practice never imports a personal save or overwrites a campaign record.
  static inquisitionStart(event,seed,iron=true){
    const game=new Run(()=>{},seed,3),h=game.hero,a=game.ally;
    game.practice=true;game.practiceKit=iron?'iron':'relics';
    game.potions=4;game.praise=iron?90:24;game.kills=0;
    game.levels=[4];h.level=a.level=9;h.max=h.hp=140;a.max=a.hp=105;
    const wear=(actor,id,slot=CATALOG[id].slot,rank=0)=>{
      actor.worn[slot]={...craftItem(id,rank?3:CATALOG[id].rarity,rank),uid:++game.serial};
      game.found.add(id);
    };
    wear(a,'starBow');a.perks=new Set(growth.ally.map(row=>row[0]));
    if(iron){
      wear(h,'ironBriefs');
      for(let i=0;i<IRON_MAX;i++)game.improveItem(h.worn.legs);
      h.perks=new Set(IRON_TALENTS.slice(0,8).map(row=>row[0]));
      game.bag=[];
    }else{
      for(const gift of ['longarms','tentacles'])game.receiveGift('spiral',gift);
      game.raiseSchool('spiral',12);
      wear(h,'hellfire','main',5);wear(h,'angelLight','off',5);
      for(const id of ['horsemen','tang','demon','gauntlet','salet','tangArms'])wear(h,id);
      h.perks=new Set(growth.hero.slice(0,8).map(row=>row[0]));
      h.max+=40;h.hp=h.max;
    }
    syncGear(h);syncGear(a);game.event=event;
    return game;
  }
  copyItem(id,quality=CATALOG[id].rarity){
    return {...craftItem(id,quality),uid:++this.serial};
  }
  recycleValue(item){return item&&!item.iron?[1,2,4,7][item.rarity]:0;}
  recyclable(){return this.bag.filter(item=>item.rarity<3&&!item.ally&&!item.iron);}
  recycleAll(){
    if(this.ended)return 0;
    const eligible=new Set(this.recyclable());
    if(!eligible.size)return 0;
    let gain=0;
    for(const item of eligible)gain+=this.recycleValue(item);
    this.bag=this.bag.filter(i=>!eligible.has(i));
    this.praise+=gain;
    this.event('recycleAll',this.hero,{count:eligible.size,gain});
    return eligible.size;
  }
  recycle(item){
    const index=this.bag.indexOf(item);
    if(this.ended||index<0||item.ally||item.iron)return false;
    this.bag.splice(index,1);
    this.praise+=this.recycleValue(item);
    this.event('recycle',this.hero,item);
    return true;
  }
  blessCost(item){
    if(item?.iron)return item===ironCore(this.hero)&&item.rank<IRON_MAX?1+Math.floor(item.rank/15):null;
    return !item||item.ally?null:[2,3,5,8,12][item.rank]??null;
  }
  blessPreview(item){
    if(this.blessCost(item)===null)return null;
    if(item.iron)return {...craftItem(item.id,3,item.rank+1),uid:item.uid};
    const rank=item.rank+1,quality=Math.max(item.rarity,[0,0,1,1,2,3][rank]);
    return {...craftItem(item.id,quality,rank),uid:item.uid};
  }
  bless(item){
    const cost=this.blessCost(item);
    if(this.ended||cost===null||cost>this.praise||
        !(this.bag.includes(item)||Object.values(this.hero.worn).includes(item)))return false;
    this.improveItem(item);
    this.praise-=cost;syncGear(this.hero);
    this.event('bless',this.hero,item);
    return true;
  }
  temper(slot){
    const h=this.hero,next=temperPreview(h,slot);
    if(this.ended||!next)return false;
    const cost=TEMPER_COST[next.temper-1];
    if(cost>this.praise)return false;
    Object.assign(h.worn[slot],next);
    if(slot==='back')h.wingCD=Math.min(h.wingCD||0,next.wingDelay);
    this.praise-=cost;syncGear(h);
    this.event('bless',h,h.worn[slot]);
    return true;
  }
  // The smith and paid blessings use exactly the same slot transition.
  improveItem(item){
    const improved=this.blessPreview(item);
    if(!improved)return;
    Object.assign(item,improved);
    if(!item.iron)return;
    const stage=IRON_STAGES.find(s=>s.rank===item.rank);
    if(!stage)return;
    const h=this.hero,w=h.worn;
    if(w[stage.slot])this.bag.push(w[stage.slot]);
    if(stage.slot==='off'&&w.main?.twoHanded){
      this.bag.push(w.main);
      w.main=this.copyItem('club');
    }
    w[stage.slot]={...IRON_PARTS[stage.id],uid:++this.serial};
    h.swing=h.chain=0;h.block=false;
    this.event('ironGrow',h,stage);
  }
  bindIron(){
    const h=this.hero;
    // Keep well and story rewards. Undo only the old path's health changes.
    h.max+=(h.gifts.includes('horns')?30:0)+(h.gifts.includes('bloodbond')?20:0)-(h.perks.has('heart')?40:0);
    h.hp=Math.min(h.hp,h.max);
    h.gifts=[];h.perks.clear();h.ward=h.chain=h.parry=0;
    h.schoolPoints={solace:0,ruin:0,spiral:0};
    this.ally.devotion=h.devotion={...h.schoolPoints};
    this.talentChoices=[];this.pending=Array.from({length:h.level-1},(_,i)=>i+2);
    syncGear(this.ally);
  }
  // An active school grows through first visits and kills. The companion
  // shares its visual state, but retains her own skills and equipment.
  raiseSchool(key,amount=1){
    const h=this.hero;
    if(ironCore(h))return;
    h.devotion=raisedDevotion(h,key,amount);
    this.ally.gear.devotion=this.ally.devotion=h.gear.devotion=h.devotion;
  }
  schoolExperience(){
    if(ironCore(this.hero))return;
    for(const key of Object.keys(DEITIES)){
      const h=this.hero;
      if(!h.devotion[key]||h.devotion[key]>=MUTATIONS[key].length)continue;
      if(++h.schoolPoints[key]<schoolXP(h,key).next)continue;
      h.schoolPoints[key]=0;
      this.raiseSchool(key);
      this.event('transform',h,key);
    }
  }
  // Preview and actual equipping share the same displacement rules.
  preview(item,slot=item?.slot){
    if(!this.bag.includes(item) || item.ally || !(item.slot===slot || (slot==='off' && item.slot==='main' && !needsBoth(this.hero,item))))return null;
    const worn={...this.hero.worn};
    if(worn[slot]?.iron||(needsBoth(this.hero,item)&&worn.off?.iron))return null;
    if(item.iron&&(worn.main?.twoHanded||worn.off?.twoHanded))worn.off=null;
    if(needsBoth(this.hero,item))worn.off=null;
    if(slot==='off'&&needsBoth(this.hero,worn.main))worn.main=null;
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
    if(item.iron)this.bindIron();
    syncGear(this.hero);this.event('equip',this.hero,item);
    if(item.iron)this.event('ironBind',this.hero,item);
    return true;
  }
  unequip(slot){
    const w=this.hero.worn;
    if(!SLOTS[slot] || !w[slot] || w[slot].iron)return false;
    this.event('unequip',this.hero,w[slot]);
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
      const spot={x:source.x+Math.cos(dir)*r,y:source.y+Math.sin(dir)*r*ISO};
      if(this.terrain.hits(spot.x,spot.y,true,10)||this.terrain.at(spot.x,spot.y).gate||
          this.terrain.ray(source,spot,'walk',0,source))continue;
      pos=spot;
      if(!this.drops.some(other=>distance(pos,other)<64))break;
    }
    if(!pos&&this.terrain.at(source.x,source.y)?.block===source)pos=this.rooms[source.room];
    const loot={x:pos?.x??source.x,y:pos?.y??source.y,item,auto,delay:auto?.38:0};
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
  // The companion receives a separate share. No item is taken out of the player's bag.
  allyLoot(){
    const a=this.ally;
    const candidates=Object.values(CATALOG).filter(i=>!i.unique&&(i.ally||['chest','gloves','arms','legs','boots','back','helm'].includes(i.slot))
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
    const tier=this.rooms[e.home].tier;
    const pool=Object.values(CATALOG).filter(i=>!i.ally && !i.unique && i.id!=='rags' && i.rarity<=Math.min(3,tier+1));
    const loot=(filter)=>{
      const all=pool.filter(filter);
      return pick(all.filter(i=>!this.found.has(i.id)))||pick(all);
    };
    let choice;
    if(e.kind==='boss'){
      if(e.phase){
        this.praise+=30;this.states.vault.defeated=true;
        this.event('exorcism',e,30);
      }else if(!this.arena){this.hasKey=true;this.event('key',e);}
      choice=loot(i=>i.slot==='main'&&i.rarity===3);
    }else if(this.kills===1&&!this.practiceKit)choice=CATALOG.buckler;
    else if(this.kills===2&&!this.practiceKit)choice=pick([CATALOG.sabre,CATALOG.falchion,CATALOG.kisten]);
    else{
      const rare=Math.random()<.055 && tier>=2?3:Math.min(2,tier+1,Math.floor(rand(0,2.55)));
      const weapon=Math.random()<.45;
      choice=loot(i=>(i.slot==='main')===weapon && i.rarity===rare)||loot(i=>i.rarity===rare);
    }
    const quality=choice.weapon&&this.kills>2?Math.max(choice.rarity,this.rollQuality(tier)):choice.rarity;
    this.place(this.copyItem(choice.id,quality),e);
    if(e.kind==='brute' || this.kills===1 || this.kills%4===0){
      const extra=this.kills===1?CATALOG.hide:loot(i=>i.slot!=='main' && i.rarity<3);
      this.place(this.copyItem(extra.id),e);
    }
    if(this.kills===1&&!this.found.has('ironBriefs'))this.place(this.copyItem('ironBriefs'),e);
    if(ironCore(this.hero))this.praise++;
    if(this.kills%2===0)this.allyLoot();
    if(this.levels.includes(this.kills)){
      const a=this.ally;
      const perks=shuffled(growth.ally.filter(([id])=>!a.perks.has(id))).slice(0,3);
      const priority=this.hero.hp<this.hero.max*.55?['salve','frost']:a.perks.has('twin')?['pace','power','pierce']:['twin','poison','blast'];
      const chosen=priority.map(k=>perks.find(p=>p[0]===k)).find(Boolean)||perks[0];
      if(chosen)a.perks.add(chosen[0]);
      else {a.max+=12;a.hp=Math.min(a.max,a.hp+12);}
      a.level++;syncGear(a);
      this.hero.level++;this.pending.push(this.hero.level);
      this.event('talent',a,chosen||['vitality','Стойкость']);
    }
  }
  offers(){
    if(this.ended||!this.pending.length)return [];
    if(ironCore(this.hero))return IRON_TALENTS.filter((_,i)=>ironAvailable(this.hero,i));
    if(!this.talentChoices.length){
      const pool=shuffled(growth.hero.filter(([id])=>!this.hero.perks.has(id)));
      const choices=Object.keys(DEITIES).map(k=>pool.find(([id])=>SCHOOLS[id]===k)).filter(Boolean);
      this.talentChoices=Array.from(new Set([...choices,...pool])).slice(0,3);
    }
    return this.talentChoices;
  }
  learn(id){
    if(!this.offers().some(row=>row[0]===id))return false;
    const h=this.hero; h.perks.add(id);if(!ironCore(h))this.raiseSchool(SCHOOLS[id]);
    if(id==='heart'){h.max+=40;h.hp=h.max;}
    syncGear(h);this.pending.shift();this.talentChoices=[];this.event('learn',h,id);return true;
  }
  static joinOrder(e,id){
    e.order=e.gear.order=id;e.name=ORDERS[id].name;
    if(id==='zealot'){e.speed*=1.32;e.radius+=14;}
    if(id==='monk')e.radius+=32;
    if(id==='nun')e.chant=3.5;
    if(id==='bishop')e.sermon=4;
  }
  populate(area){
    const first=area.key==='cell';
    if(this.inquisition&&area.key==='vault')return;
    for(const [i,kind] of area.enemies.entries()){
      const {x,y}=area.starts[i];
      if(this.inquisition){
        const e=tribunalActor(area.orders[i],x,y,area.key);
        e.cd=first?1.1:rand(.46,.93);e.dir=angle(e,area);
        this.foes.push(e);continue;
      }
      const e=createActor(kind,x,y);
      e.home=area.key;
      if(kind!=='boss'){
        e.max=e.hp=Math.round(e.hp*(first?.85:1+.33*area.tier));
        e.damage+=first?-3:area.tier*4;
      }
      if(kind==='guard' && i%2)e.gear.parts={helmet:'black',leftShoulder:'black',rightBracer:'black'};
      if(kind==='brute'&&area.key==='forge')e.gear.parts={leftShoulder:'gold',leftBracer:'iron'};
      if(this.temple){
        Expedition.joinOrder(e,area.orders[i]);
        e.max=e.hp=Math.round(e.max*(kind==='boss'?1.38:first?2.45:1.55));
        e.damage+=kind==='boss'?10:9;
      }else if(kind==='boss')e.name='Тюремщик Риордан';
      e.cd=rand(.45,1.05);e.dir=angle(e,area);e.speed*=rand(.95,1.07);
      e.entry=0;this.foes.push(e);
    }
  }
  visit(name){
    this.map=name;this.area=this.rooms[name];this.age=0;
    this.fresh=!this.visited.has(name);
    if(this.fresh&&name!=='cell')this.schoolExperience();
    this.visited.add(name);this.discovered.add(name);
    for(const dest in this.area.doors)if(this.rooms[dest]&&this.passageOpen(name,dest))this.discovered.add(dest);
  }
  passageOpen(a,b){
    return !this.locks.some(s=>!s.open&&((s.from===a&&s.to===b)||(s.to===a&&s.from===b)));
  }
  revealSecret(name){
    const secret=this.locks.find(s=>!s.open&&(!name||s.to===name));
    if(!secret)return false;
    secret.open=true;
    this.discovered.add(secret.from);this.discovered.add(secret.to);
    for(const d of this.doors)if(d.lock===secret)d.open=true;
    this.points=this.terrain.points=this.points.filter(p=>p.hidden!==secret.to);
    this.terrain.revision++;
    this.event('secret',this.hero,secret);
    return true;
  }
  pray(id){
    const god=DEITIES[this.map],h=this.hero,state=this.states[this.map];
    if(!god||state.gift||this.ended||!prayerChoices(h,this.map).includes(id)||
      !this.points.some(p=>p.action==='shrine'&&p.room===this.map&&distance(h,p)<=165))return false;
    state.gift=id;return this.receiveGift(this.map,id);
  }
  receiveGift(key,id){
    if(ironCore(this.hero))return false;
    const h=this.hero;h.gifts.push(id);this.raiseSchool(key,3);
    if(id==='horns'||id==='bloodbond'){
      h.max-=id==='horns'?30:20;h.hp=Math.min(h.hp,h.max);
    }
    if(id==='tentacles'){h.swing=0;h.chain=0;h.block=false;}
    if(id==='marble')h.ward=0;
    if(id==='grace')h.graceTick=1;
    syncGear(h);
    this.event('gift',h,id);
    return true;
  }
  examine(point){
    if(this.ended||!this.points.includes(point)||distance(this.hero,point)>165||point.room!==this.map)return false;
    const state=this.states[this.map];
    if(point.action==='inspect')return this.revealSecret(point.hidden);
    if(point.action==='shrine'&&ironCore(this.hero)){
      this.event('hint',this.hero,'Боги отвернулись от чёрного доспеха.');
      return true;
    }
    if(point.action==='shrine'&&!state.gift&&!prayerChoices(this.hero,this.map).length){
      this.event('hint',this.hero,'Оба дара уже с вами.');return true;
    }
    if(point.action==='shrine'||point.action==='scene'){
      this.event(point.action,point,state.gift);
      return true;
    }
    if(state.claimed){this.event('hint',this.hero,this.map==='well'?'Источник иссяк':'Сундук пуст');return true;}
    state.claimed=true;
    if(this.map==='well'){
      this.hero.max+=20;this.heal(this.hero,this.hero.max);
      if(this.ally.hp>0)this.heal(this.ally,this.ally.max);
      this.event('spring',point);
    }else{
      const rare=Object.values(CATALOG).filter(i=>!i.ally&&!i.unique&&i.rarity===3&&!this.found.has(i.id));
      for(const id of [pick(rare)?.id||'angelLight',pick(['sickleSword','katana','lucerne','naginata']),pick(['goldUr','tang','gothic'])])
        this.place(this.copyItem(id),point);
      this.event('vault',point);
    }
    return true;
  }
  resolved(name){
    const state=this.states[name];
    return !!(state&&(state.cleared||state.sceneResult||state.gift||state.claimed));
  }
  toggle(door){
    if(this.ended||!this.doors.includes(door)||distance(this.hero,door)>201||door.lock&&!door.lock.open)return false;
    if(this.cut)return false;
    if(door.exit){
      if(!this.hasKey){this.event('hint',this.hero,this.inquisition?'Ключ от эшафота у Палача':this.temple?'Печать у Мафусаила':'Ключ у Риордана');return false;}
      if(!this.inquisition)return this.advanceChapter();
      this.ended=true;this.event('win',this.hero);return true;
    }
    if(door.open&&[this.hero,this.ally,...this.foes].some(a=>distance(a,door)<148)){
      this.event('hint',this.hero,'Отойдите от решётки на шаг');return false;
    }
    door.open=!door.open;this.event('gate',door);return true;
  }
  nearest(){
    const options=[...this.drops,...this.doors,...this.points];
    return closest(this.hero,options.filter(p=>distance(this.hero,p)<=(p.item?118:p.action?165:201)&&
      (!p.lock||p.lock.open||p.hidden)&&(!p.action||p.room===this.map)));
  }
  interact(target=this.nearest()){
    if(!target||this.ended)return false;
    if(target.action)return this.examine(target);
    return target.to?this.toggle(target):this.collect(target);
  }
  rollQuality(tier){
    const roll=Math.random();
    return roll<.01*tier?3:roll<.08+.05*tier?2:roll<.38+.065*tier?1:0;
  }
  smash(p){
    if(!['barrel','crate'].includes(p.kind)||this.terrain.grid[p.id]?.block!==p)return false;
    const kind=p.kind,first=!this.broken[kind]++;
    this.terrain.grid[p.id].block=null;
    this.terrain.revision++;
    p.kind='debris';this.event('smash',p);
    const tier=this.rooms[p.room].tier;
    const pool=Object.values(CATALOG).filter(i=>!i.ally&&i.id!=='rags'&&i.rarity<=Math.min(2,tier+1));
    // The first cache of each type lets players try different techniques early.
    const id=first?pick(kind==='crate'?['pike','trident']:['rapier','sabre','warhammer']):pick(pool).id;
    const quality=Math.max(CATALOG[id].rarity,this.rollQuality(tier));
    this.place(this.copyItem(id,quality),p);
    return true;
  }
  clearRoom(name){
    this.states[name].cleared=true;
    this.heal(this.hero,10);
    if(this.ally.hp>0)this.heal(this.ally,28);
    if(['cistern','arsenal','chapel'].includes(name))this.potions=Math.min(4,this.potions+1);
    const bonus={
      cistern:['boarspear','shovel','flail','pitchfork'],
      prison:['hauberk','rusMail','tanko','lacquer'],
      forge:['hellfire','demon','demonWings'],
      arsenal:['angelLight','hellfire'],
      chapel:['angelWings','demonWings'],
      ossuary:['angel','demon'],
      bridge:['goldUr','sunShield','gothic']
    }[name];
    const boots={forge:'horsemen',chapel:'angelStep'}[name];
    if(boots&&!this.found.has(boots)&&!this.drops.some(d=>d.item.id===boots))
      this.place(this.copyItem(boots),this.rooms[name]);
    if(bonus)this.place(this.copyItem(pick(bonus)),this.rooms[name]);
    this.event('clear',this.hero);
  }
  constrain(a){this.terrain.constrain(a);}
  worldStep(dt){
    const h=this.hero;
    const tile=this.terrain.at(h.x,h.y);
    const hall=!tile?.room;
    this.link=tile?.link;
    const changed=tile?.room&&tile.room!==this.map;
    if(changed)this.visit(tile.room);
    if(changed||hall!==this.inHall){
      this.inHall=hall;this.event('travel',h,changed&&this.fresh);
    }
    for(const d of this.doors){
      if(d.progress===Number(d.open))continue;
      if(!d.open&&[h,this.ally,...this.foes].some(a=>distance(a,d)<147))d.open=true;
      d.progress=clamp(d.progress+dt*(d.open?2.2:-2.2),0,1);
    }
    for(const drop of [...this.drops]){
      drop.delay=Math.max(0,drop.delay-dt);
      if(!drop.delay && drop.auto && distance(h,drop)<91)this.collect(drop);
    }
    if(this.inquisition&&this.map==='vault'&&!hall&&!this.states.vault.started){
      this.startBreakout();return;
    }
    if(!this.foes.length || (this.familiarCD-=dt)>0)return;
    this.familiarCD=h.gear.back==='angel'?4:2;
    if(h.gear.back==='angel')this.heal(h,7);
    if(h.gear.back==='demon'){
      const e=closest(h,this.foes);
      if(distance(h,e)<720&&!this.terrain.ray(h,e)){
        this.event('bolt',h,e);
        this.hit(e,h,27,65,'burn');
      }
    }
  }
}
