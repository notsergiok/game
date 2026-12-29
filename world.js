'use strict';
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
  constructor(event,seed=Math.floor(Math.random()*4294967296)){
    this.seed=seed>>>0;
    const floor=buildDungeon(this.seed);
    this.rooms=floor.rooms;this.locks=floor.locks;
    this.roomCount=Object.keys(this.rooms).length;
    this.event=event;
    this.serial=0;this.found=new Set();this.bag=[];this.visited=new Set();this.discovered=new Set();
    this.states={};this.elapsed=0;this.kills=0;this.parries=0;this.potions=3;
    this.pending=[];this.talentChoices=[];this.hasKey=false;this.ended=false;
    this.hero=createActor('hero',801,572);
    this.ally=createActor('ally',609,631);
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
    this.map=name;this.area=this.rooms[name];this.age=0;this.awake=false;this.goal=null;
    this.shots=[];this.hazards=[];this.hazardCD=2.7;this.familiarCD=2;
    this.fresh=!this.visited.has(name);
    this.visited.add(name);this.discovered.add(name);
    this.refreshDoors();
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
  passageOpen(a,b){
    return !this.locks.some(s=>!s.open&&((s.from===a&&s.to===b)||(s.to===a&&s.from===b)));
  }
  refreshDoors(){
    this.doors=[];this.points=[];
    for(const [to,[x,y]] of Object.entries(this.area.doors)){
      if(!this.passageOpen(this.map,to)){
        this.points.push({x,y,action:'inspect',hidden:to});
      }else{
        this.doors.push({x,y,to});
        if(this.rooms[to])this.discovered.add(to);
      }
    }
    const focus=this.area.focus;
    if(focus)this.points.push({x:focus[0],y:focus[1],action:this.area.kind});
  }
  revealSecret(name){
    const secret=this.locks.find(s=>!s.open&&(!name||s.to===name));
    if(!secret)return false;
    secret.open=true;
    this.discovered.add(secret.from);this.discovered.add(secret.to);
    if(this.map===secret.from)this.refreshDoors();
    this.event('secret',this.hero,secret);
    return true;
  }
  pray(id){
    const god=DEITIES[this.map],h=this.hero,state=this.states[this.map];
    if(!god||!god.gifts.includes(id)||state.gift||this.ended||
      !this.points.some(p=>p.action==='shrine'&&distance(h,p)<=125))return false;
    state.gift=id;h.gifts.push(id);
    if(id==='horns'){h.max-=30;h.hp=Math.min(h.hp,h.max);}
    if(id==='marble')h.ward=0;
    if(id==='grace')h.graceTick=1;
    syncGear(h);
    this.event('gift',h,id);
    return true;
  }
  examine(point){
    if(this.ended||!this.points.includes(point)||distance(this.hero,point)>125)return false;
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
        this.place(this.copyItem(id),{x:810,y:547});
      this.event('vault',point);
    }
    return true;
  }
  resolved(name){
    const state=this.states[name];
    return !!(state&&(state.cleared||state.sceneResult||state.gift||state.claimed));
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
    const options=[...this.drops,...this.doors,...this.points];
    return closest(this.hero,options.filter(p=>distance(this.hero,p)<=(p.item?118:125)));
  }
  interact(target=this.nearest()){
    if(!target||this.ended)return false;
    if(target.action)return this.examine(target);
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
