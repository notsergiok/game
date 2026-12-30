'use strict';
const STARTING_GEAR={hero:{main:'club',legs:'rags'},ally:{main:'shortBow',chest:'hide',boots:'boots',gloves:'mitts',back:'forestCape'}};
const LEVEL_AT=[2,5,8,11,14];
class Expedition {
  constructor(event,seed=Math.floor(Math.random()*4294967296)){
    this.seed=seed>>>0;
    const floor=buildDungeon(this.seed);
    this.rooms=floor.rooms;this.locks=floor.locks;
    this.roomCount=Object.keys(this.rooms).length;
    this.event=event;
    this.serial=0;this.found=new Set();this.bag=[];this.visited=new Set();this.discovered=new Set();
    this.states={};this.elapsed=0;this.kills=0;this.parries=0;this.potions=3;
    this.pending=[];this.talentChoices=[];this.hasKey=false;this.ended=false;
    const base=this.rooms.cell;
    this.terrain=new Terrain(floor,this.seed);
    this.doors=this.terrain.doors;this.points=this.terrain.points;
    this.shots=[];this.drops=[];this.marks=[];this.hazards=[];this.foes=[];
    this.hazardCD=2.7;this.familiarCD=2;this.inHall=false;this.age=0;this.awake=false;this.goal=null;
    this.hero=createActor('hero',base.x,base.y+62);
    this.hero.dir=-.28;
    this.hero.devotion={solace:0,ruin:0,spiral:0};
    this.ally=createActor('ally',base.x-162,base.y+90);
    this.ally.dir=.38;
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
    const tier=this.rooms[e.home].tier;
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
    if(this.ended||!this.pending.length)return [];
    if(!this.talentChoices.length){
      const pool=shuffled(growth.hero.filter(([id])=>!this.hero.perks.has(id)));
      const choices=Object.keys(DEITIES).map(k=>pool.find(([id])=>SCHOOLS[id]===k)).filter(Boolean);
      this.talentChoices=Array.from(new Set([...choices,...pool])).slice(0,3);
    }
    return this.talentChoices;
  }
  learn(id){
    if(!this.offers().some(row=>row[0]===id))return false;
    const h=this.hero; h.perks.add(id);h.devotion=raisedDevotion(h,SCHOOLS[id]);
    if(id==='heart'){h.max+=40;h.hp=h.max;}
    syncGear(h);this.pending.shift();this.talentChoices=[];return true;
  }
  populate(area){
    const first=area.key==='cell';
    for(const [i,kind] of area.enemies.entries()){
      const {x,y}=area.starts[i],e=createActor(kind,x,y);
      e.home=area.key;
      if(kind!=='boss'){
        e.max=e.hp=Math.round(e.hp*(first?.85:1+.33*area.tier));
        e.damage+=first?-3:area.tier*4;
      }
      if(kind==='guard' && i%2)e.gear.parts={helmet:'black',leftShoulder:'black',rightBracer:'black'};
      if(kind==='brute'&&area.key==='forge')e.gear.parts={leftShoulder:'gold',leftBracer:'iron'};
      e.cd=rand(.45,1.05);e.dir=angle(e,area);e.speed*=rand(.95,1.07);
      e.entry=0;this.foes.push(e);
    }
  }
  visit(name){
    this.map=name;this.area=this.rooms[name];this.age=0;
    this.fresh=!this.visited.has(name);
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
    if(!god||!god.gifts.includes(id)||state.gift||this.ended||
      !this.points.some(p=>p.action==='shrine'&&p.room===this.map&&distance(h,p)<=165))return false;
    state.gift=id;h.gifts.push(id);h.devotion=raisedDevotion(h,this.map);
    if(id==='horns'){h.max-=30;h.hp=Math.min(h.hp,h.max);}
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
      const rare=Object.values(CATALOG).filter(i=>!i.ally&&i.rarity===3&&!this.found.has(i.id));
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
    if(door.exit){
      if(!this.hasKey){this.event('hint',this.hero,'Ключ у Варга');return false;}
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
  smash(p){
    this.terrain.grid[p.id].block=null;
    p.kind='debris';this.event('smash',p);
    if(Math.random()<.25)this.place(this.copyItem(pick(['shovel','flail','rapier','mitts','boots','sabre'])),p);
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
    for(const p of this.terrain.traps){
      const cycle=(this.elapsed+p.offset)%3.6;
      p.phase=clamp((cycle-2.1)/1.5,0,1);
      if(p.phase<.74){p.hit=false;continue;}
      if(p.hit)continue;
      p.hit=true;
      if(distance(p,h)<640)this.event('spike',p);
      for(const a of [h,this.ally,...this.foes])if(a.hp&&distance(p,a)<97)this.hit(a,p,30,75,'fire');
    }
    for(const drop of [...this.drops]){
      drop.delay=Math.max(0,drop.delay-dt);
      if(!drop.delay && drop.auto && distance(h,drop)<91)this.collect(drop);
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
