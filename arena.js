'use strict';

const ARENA_BOSSES={
  5: {id:'warden',name:'Тюремщик Риордан',hp:1870,damage:44},
  10:{id:'bishop',name:ORDERS.bishop.name,hp:4250,damage:56},
  15:{id:'executioner',name:'Палач',hp:5300,damage:68}
};
const ARENA_PRIZES=[
  'chest','altar','smith', 'chest','altar','smith', 'chest','smith','altar',
  'smith','chest','altar', 'smith','altar','chest'
];
const ARENA_END=ARENA_PRIZES.length;
const LIFT_TIME=.91;

function buildArenaFloor(a,add,prop){
  Object.assign(a,cellPoint(20,20),{w:7,h:7,tiles:[],starts:[],lifts:[],pos:[50,50]});
  for(let u=-7;u<=7;u++)for(let v=-7;v<=7;v++){
    if(Math.abs(u-v)>11||Math.abs(u+v)>9)continue;
    const t=add(a.i+u,a.j+v,a.key);
    a.tiles.push(t);
    if(u===-v&&Math.abs(u)===4||u===v&&Math.abs(u)===3)a.lifts.push({x:t.x,y:t.y});
    if(Math.abs(u)+Math.abs(v)===6&&u*v===0)prop(t,'column',57);
    const long=Math.max(Math.abs(u),Math.abs(v)),short=Math.min(Math.abs(u),Math.abs(v));
    if(long===7&&!short||long===6&&short===(u*v>0?3:4))prop(t,'torch',25);
  }
}

// The seed fixes the roster. Loot, damage and choice of a safe lift stay live.
function arenaPlan(seed,level){
  let s=(seed^Math.imul(level,0x9e3779b9))>>>0;
  const roll=n=>Math.floor(((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)*n);
  const count=3+roll(2),boss=ARENA_BOSSES[level];
  const melee=level<=5?['guard','guard','brute']:level<=10?['monk','zealot','eunuch']:
    ['zealot','brute','monk','eunuch','guard'];
  return Array.from({length:count},(_,wave)=>{
    if(boss&&wave===count-1)return [boss.id];
    const n=level<=2&&wave===0?1:level>=4&&(level>=6||wave===count-1||roll(3)===0)?3:2;
    const group=Array.from({length:n},(_,i)=>level===1&&!i?'guard':melee[roll(melee.length)]);
    if(level>1&&roll(level>=6?2:4)===0)group[level>=6?0:n-1]=level<=5?'archer':'nun';
    return group;
  });
}
function arenaEnemy(id,level,point){
  const boss=ARENA_BOSSES[level],isBoss=boss?.id===id;
  const kind=isBoss?'boss':ORDERS[id]?.kind||id;
  const e=createActor(kind,point.x,point.y);
  e.home='cell';e.entry=0;e.alert=true;e.cd=.62;
  if(ORDERS[id])Expedition.joinOrder(e,id);
  if(isBoss){
    e.max=e.hp=boss.hp;e.damage=boss.damage;e.name=boss.name;
    if(id==='executioner'){
      e.order='executioner';e.gear={order:id,weapon:'verdict',twoHanded:true,shield:'none'};
      e.radius=290;e.r=51;e.speed=216;
    }
  }else{
    const toughness=level===1?.75:.71+.19*level+.21*Math.max(0,level-4);
    e.max=e.hp=Math.round(e.hp*toughness);
    e.damage+=Math.round(2.15*level)-5;
    e.speed*=1+.017*level;
    if(id==='guard'&&level>2)e.gear.parts={helmet:'black',leftShoulder:'black',rightBracer:'black'};
  }
  return e;
}
class ArenaRun extends Run {
  constructor(event,seed=Math.floor(Math.random()*4294967296)){
    const cell={key:'cell',kind:'combat',tier:0,title:'Арена',short:'Арена',doors:{},enemies:[]};
    super(event,seed,false,null,{rooms:{cell},locks:[],arena:true});
    this.awake=true;this.practice=true;
    this.levels=[2,7,16,24,36,51,70,91,114];
    this.arena={level:0,lift:-1,cleared:0};
    this.nextLevel();
  }
  // An empty floor can still have enemies in transit.
  clearRoom(){}
  nextLevel(){
    const a=this.arena;
    if(this.ended||a.level&&!(a.phase==='rest'&&a.claimed))return false;
    if(a.level===ARENA_END){
      this.ended=true;a.phase='complete';this.event('win',this.hero);return true;
    }
    const level=++a.level;
    this.chapter=level>5?2:1;
    this.area.tier=Math.min(3,Math.floor((level+1)/3));
    Object.assign(a,{plan:arenaPlan(this.seed,level),wave:0,prize:ARENA_PRIZES[level-1],
      claimed:false,god:null,choices:[],receipt:''});
    this.marks.length=0;this.goal=null;
    this.beginWave();
    return true;
  }
  beginWave(){
    const a=this.arena;
    a.phase='combat';a.queue=a.plan[a.wave++].slice();
    // After the bishop, one combatant per wave inherits his sigil.
    a.herald=a.level>10&&a.queue.length>1;
    this.prepareLift(true);
    if(a.level>1||a.wave>1)this.event('wave',this.rider,a.wave);
  }
  prepareLift(first=false){
    const a=this.arena,lifts=this.area.lifts;
    // A warning stays fixed even if the player walks over it.
    const options=lifts.map((p,i)=>({i,clearance:Math.min(distance(this.hero,p),
      this.ally.hp?distance(this.ally,p):Infinity,...this.foes.map(e=>distance(e,p)))}))
      .filter(o=>o.i!==a.lift).sort((x,y)=>y.clearance-x.clearance);
    a.lift=(pick(options.filter(o=>o.clearance>355))||options[0]).i;
    const e=this.rider=arenaEnemy(a.queue.shift(),a.level,lifts[a.lift]);
    e.dir=angle(e,this.hero);
    if(a.herald){
      a.herald=false;e.brand=3;e.brandTime=.3;
      e.name=(e.name||({guard:'Стражник',brute:'Громила'})[e.kind])+' · Печать';
    }
    a.delay=e.kind==='boss'?3.35:first?2.3:a.level<=2?1.32:.95;
  }
  enemy(e,dt){
    super.enemy(e,dt);
    if(!e.hp||!e.brand||e.stun||e.dazed||this.ended)return;
    // Each seal locks to the ground independently, giving the player
    // enough time to walk clear without spending stamina.
    e.brandTime-=dt;
    if(e.brandTime<=0&&distance(e,this.hero)<1040&&!this.terrain.ray(e,this.hero)){
      const {x,y}=this.hero;
      this.hazards.push({x,y,t:1.04,life:1.04,r:131,seal:true});
      if(e.brand===3)this.event('brand',e);
      e.brand--;e.brandTime=.72;
    }
  }
  worldStep(dt){
    super.worldStep(dt);
    const a=this.arena;
    if(this.ended||a.phase!=='combat')return;
    if(this.rider){
      if((a.delay-=dt)>0)return;
      const e=this.rider;
      this.rider=null;a.delay=0;this.foes.push(e);this.event('land',e);
      if(a.queue.length)this.prepareLift();
      return;
    }
    if(this.foes.length)return;
    this.shots.length=this.hazards.length=0;
    if(a.wave<a.plan.length)this.beginWave();
    else this.intermission();
  }
  intermission(){
    const a=this.arena;
    a.phase='rest';a.cleared=a.level;a.delay=0;
    for(const d of this.drops)if(d.auto){this.bag.push(d.item);this.found.add(d.item.id);}
    this.drops=this.drops.filter(d=>!d.auto);
    this.potions=Math.min(4,this.potions+1);
    this.heal(this.hero,30);
    this.ally.hp=this.ally.max;this.ally.revive=0;
    for(const u of [this.hero,this.ally]){
      u.cd=u.swing=u.chain=u.knockX=u.knockY=0;
      u.energy=100;u.block=false;
    }
    if(a.prize==='chest'){
      const secondRelic=this.found.has('horsemen')?(this.found.has('angelStep')?'goldUr':'angelStep'):'horsemen';
      const pool=a.level===1?['naginata','warhammer','gothic']:
        a.level===4?['hellfire','angelLight','angelStep']:
        a.level===7?['horsemen','angelWings','demonWings']:
        a.level===11?['hellfire','angelLight',secondRelic]:['angel','demon','goldUr'];
      a.choices=pool.map(id=>this.copyItem(id,Math.max(CATALOG[id].rarity,a.level===1?2:3)));
    }
    this.event('arenaBreak',this.hero,a.level);
  }
  available(kind){
    const a=this.arena;
    return !this.ended&&a.phase==='rest'&&a.prize===kind&&!a.claimed;
  }
  takeChest(item){
    if(!this.available('chest')||!this.arena.choices.includes(item))return false;
    this.bag.push(item);this.found.add(item.id);
    this.arena.receipt='В сумке · '+item.name;this.arena.claimed=true;
    this.event('collect',this.hero,item);return true;
  }
  smithItems(){
    return Object.values(this.hero.worn).filter(i=>this.blessCost(i)!==null);
  }
  smith(){
    if(!this.available('smith'))return false;
    const items=this.smithItems();
    for(const item of items)this.improveItem(item);
    syncGear(this.hero);
    if(!items.length)this.praise+=5;
    this.arena.receipt=items.length?'Улучшено вещей · '+items.length:'Похвала +5';
    this.arena.claimed=true;this.event('smith',this.hero,items.length);return true;
  }
  pray(id){
    const a=this.arena;
    if(!this.available('altar')||!prayerChoices(this.hero,a.god).includes(id))return false;
    a.claimed=true;a.receipt='Дар · '+GIFTS[id].name;
    return this.receiveGift(a.god,id);
  }
  declineGift(){
    if(!this.available('altar'))return false;
    if(ironCore(this.hero)){
      this.arena.claimed=true;this.arena.receipt='Боги промолчали';return true;
    }
    this.arena.claimed=true;this.arena.receipt='Похвала +3';this.praise+=3;return true;
  }
}
