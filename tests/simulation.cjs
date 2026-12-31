// Run with Node.js. Keep checks independent from the DOM and audio devices.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const src = ['blessings.js', 'dungeon.js', 'items.js', 'terrain.js', 'world.js', 'run.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8')).join('\n');
const { Run, createActor, distance, ISO, buildDungeon, DEITIES, GIFTS, CATALOG, SLOTS,
  weaponData, LEVEL_AT, SCHOOLS, MUTATIONS, CELL } = vm.runInNewContext(src + `
  ;({Run,createActor,distance,ISO,buildDungeon,DEITIES,GIFTS,CATALOG,SLOTS,
    weaponData,LEVEL_AT,SCHOOLS,MUTATIONS,CELL})
`);
const dt = 1 / 90;
const idle = {x: 0, y: 0};
const simulate = (run, seconds, control = idle) => {
  for (let i=0; i<Math.round(seconds/dt); i++) run.update(dt,control);
};

// Place actors only to isolate a mechanic. Let worldStep resolve the actual
// room from terrain coordinates so room-specific interactions are exercised.
function placeActor(a,{x,y}){
  Object.assign(a,{x,y,vx:0,vy:0});
}
function stand(game,name,point=game.rooms[name]){
  placeActor(game.hero,point);
  game.worldStep(0);
  assert.equal(game.map,name);
  assert.ok(!game.inHall);
}
function approach(game,target,range=135){
  const room=game.rooms[target.room],t=range/distance(room,target);
  stand(game,target.room,{x:target.x+(room.x-target.x)*t,y:target.y+(room.y-target.y)*t});
  assert.ok(!game.terrain.hits(game.hero.x,game.hero.y,true,game.hero.r));
}
const cellGuard=game=>game.foes.find(e=>e.home==='cell');

test('No ambush before the first input, projected diagonal and straight speeds agree', () => {
  const starts = [];
  for(const [x,y] of [[0,1],[1,0],[1,1]]){
    const game = new Run(()=>{},77);
    const origin = {...game.hero};
    simulate(game, 6);
    assert.equal(game.elapsed,0);
    assert.equal(game.foes.filter(e=>e.home==='cell').length,1);
    assert.equal(game.foes.length,Object.values(game.rooms).reduce((n,r)=>n+r.enemies.length,0));
    assert.ok(game.foes.every(e=>!e.alert && e.hp===e.max));
    simulate(game,.25,{x,y});
    starts.push(distance(origin, game.hero));
  }
  assert.ok(starts[0]>65);
  assert.ok(Math.max(...starts)-Math.min(...starts)<.001);
  assert.ok(ISO<1);
});

test('A closed gate blocks walking and arrows. The grate cannot close on a body',()=>{
  const game=new Run(()=>{},77), h=game.hero;
  const door=Object.values(game.area.doors).find(d=>!d.open);
  assert.ok(door);
  game.foes.length=0;
  approach(game,door,175);
  const dx=door.x-h.x,dy=(door.y-h.y)/ISO;
  simulate(game,.7,{x:dx,y:dy});
  assert.ok(distance(h,door)>=CELL/2+h.r-.001);
  assert.ok(game.terrain.ray(h,door));
  assert.equal(game.nearest(),door);
  game.update(dt,{...idle,use:true});
  assert.ok(door.open);
  assert.ok(game.terrain.ray(h,door),'the opening animation still obstructs arrows');
  game.worldStep(.5);
  assert.equal(door.progress,1);
  assert.equal(game.terrain.ray(h,door),null);
  assert.ok(!game.toggle(door));
  approach(game,door,175);
  placeActor(game.ally,door);
  assert.ok(!game.toggle(door));
  placeActor(game.ally,game.area);
  assert.ok(game.toggle(door));
  game.worldStep(.5);
  assert.equal(door.progress,0);
  assert.ok(game.terrain.ray(h,door,'walk',h.r));
});

test('Pits stop bodies but not arrows. Melee can destroy wooden cover but not stone pillars',()=>{
  const game=new Run(()=>{},77), t=game.terrain, h=game.hero;
  const pit=t.tiles.find(p=>p.pit);
  assert.ok(t.hits(pit.x,pit.y,true));
  assert.ok(!t.hits(pit.x,pit.y,false));
  for(const kind of ['barrel','crate','column']){
    const prop=t.props.find(p=>p.kind===kind&&p.room==='cell');
    const tile=t.grid[prop.id];
    const start=[t.tile(tile.i-1,tile.j),t.tile(tile.i+1,tile.j),
      t.tile(tile.i,tile.j-1),t.tile(tile.i,tile.j+1)].find(p=>p?.room==='cell'&&!t.blocked(p));
    stand(game,'cell',start);
    assert.ok(t.ray(h,prop));
    assert.equal(t.ray(h,prop,'shot',0,prop),null);
    h.cd=h.swing=h.chain=0;
    game.player(dt,{...idle,attack:true,aim:prop});
    game.attack(h);
    if(kind==='column'){
      assert.equal(tile.block,prop);
      assert.ok(t.ray(h,prop));
    }else{
      assert.equal(prop.kind,'debris');
      assert.equal(tile.block,null);
      assert.equal(t.ray(h,prop),null);
    }
  }
});

test('Dormant traps stay on the map without pulse, damage, path penalty or ambient fire',()=>{
  const game=new Run(()=>{},77),h=game.hero,terrain=game.terrain;
  game.foes=[];game.awake=true;
  const trap=terrain.traps.find(t=>t.room==='cell');
  assert.ok(trap);
  assert.ok(!terrain.blocked(terrain.grid[trap.id]));
  for(const name of ['cell','forge','court']){
    stand(game,name,name==='cell'?trap:game.rooms[name]);
    simulate(game,8);
    assert.ok(terrain.traps.every(t=>!t.phase));
    assert.equal(game.hazards.length,0);
    assert.equal(h.hp,h.max);
  }
});

test('A perfect parry stuns, restores stamina, retaliates and empowers just the next swing',()=>{
  const events=[],game=new Run(k=>events.push(k),77), h=game.hero,e=cellGuard(game);
  placeActor(e,{x:h.x+100,y:h.y});
  h.energy=41;h.wait=.3;h.cd=.6;
  game.player(dt,{...idle,guard:true,aim:e});
  assert.equal(h.parry,.22);
  game.hit(h,e,12);
  assert.equal(h.hp,h.max);
  assert.equal(h.energy,64);
  assert.equal(e.hp,e.max-18);
  assert.ok(e.stun>1);
  assert.equal(game.parries,1);
  assert.equal(h.cd,0);
  assert.equal(h.counter,1.35);
  assert.equal(events.filter(x=>x==='parry').length,1);
  game.player(dt,{...idle,attack:true,aim:e});
  assert.equal(h.strike.damage,h.worn.main.damage*1.75);
  assert.equal(h.counter,0);
  simulate(game,h.duration+dt*2,{...idle,attack:true,aim:e});
  assert.equal(h.strike.damage,h.worn.main.damage);
});

test('Guard timed to an enemy swing opens a brief counterattack window that expires unused',()=>{
  const game=new Run(()=>{},77), h=game.hero, e=cellGuard(game);
  game.foes=[e];
  game.ally.hp=0;
  game.ally.revive=9;
  e.cd=0;
  placeActor(e,{x:h.x+100,y:h.y});
  // Wake the encounter, allow the warning animation to finish, then press
  // guard just before the enemy reaches the damage frame.
  game.update(dt,{...idle,guard:true,aim:e});
  assert.ok(e.wind>0&&e.swing===0);
  for(let i=0;i<2/dt&&!e.swing;i++)game.update(dt,idle);
  assert.ok(e.swing>0);
  simulate(game,.1);
  simulate(game,.18,{...idle,guard:true,aim:e});
  assert.equal(game.parries,1);
  assert.equal(h.hp,h.max);
  assert.ok(h.counter>0&&e.stun>0);
  simulate(game,1.38);
  assert.equal(h.counter,0);
  game.update(dt,{...idle,attack:true,aim:e});
  assert.equal(h.strike.damage,h.worn.main.damage);
});

test('Holding guard spends stamina, tapping cannot refresh immediately and rear hits bypass it',()=>{
  const game=new Run(()=>{},77),h=game.hero,e=cellGuard(game);
  placeActor(e,{x:h.x+100,y:h.y});
  game.foes.length=0;
  const guard={...idle,guard:true,aim:e};
  simulate(game,.25,guard);
  assert.equal(h.parry,0);
  game.hit(h,e,12);
  assert.equal(h.energy,66);
  assert.equal(h.hp,h.max);
  game.update(dt,idle);game.update(dt,guard);
  assert.equal(h.parry,0);
  simulate(game,.56);
  game.update(dt,guard);
  assert.equal(h.parry,.22);
  h.dir=Math.PI;
  game.hit(h,e,12);
  assert.equal(h.hp,h.max-12);
  h.dir=0;h.inv=h.parry=0;h.energy=1;
  game.hit(h,e,12);
  assert.ok(!h.block&&h.break>0);
  assert.equal(h.hp,h.max-24);
  assert.equal(game.parries,0);
});

test('Dash prevents damage, healing consumes potions only when hurt', () => {
  const game=new Run(()=>{},77), h=game.hero;
  game.update(dt,{x:1,y:0,dodge:true,drink:true});
  assert.equal(game.potions,3);
  assert.ok(h.dodge);
  game.hit(h,cellGuard(game),22);
  assert.equal(h.hp,h.max);
  simulate(game,.24);
  game.hit(h,cellGuard(game),32);
  game.player(dt,{...idle,drink:true});
  assert.equal(h.hp,h.max);
  assert.equal(game.potions,2);
});

test('Rapid ranger hits cannot postpone poison indefinitely', () => {
  const game=new Run(()=>{},77), a=game.ally;
  const e=createActor('boss',a.x+60,a.y);
  game.foes=[e];
  e.stun=5;
  a.perks.add('poison');
  for(let frame=0;frame<100;frame++){
    if(frame%45===0)game.shoot(a,0,10);
    game.enemy(e,dt);
    game.arrows(dt);
  }
  assert.equal(e.hp,e.max-38);
});

test('Ranger shoots without input, retreats and recovers after falling', () => {
  const game=new Run(()=>{},77), a=game.ally;
  const e=cellGuard(game);
  e.x=a.x+130;e.y=a.y;
  game.ranger(dt);
  assert.ok(a.vx<0 && a.swing);
  for(let i=0;i<19;i++)game.ranger(dt);
  assert.ok(game.shots.some(s=>s.ally));
  game.hit(a,e,200);
  assert.equal(a.hp,0);
  for(let i=0;i<820;i++)game.ranger(dt);
  assert.ok(a.hp>0);
});

test('Fatal damage ends combat and emits one loss', () => {
  let losses=0;
  const game=new Run(e=>{if(e==='lose')losses++},77);
  game.hit(game.hero,cellGuard(game),200);
  simulate(game,.7,{x:-1,y:0});
  assert.equal(game.hero.hp,0);
  assert.equal(losses,1);
});

function give(run,id,slot) {
  const item=run.copyItem(id);
  run.bag.push(item);
  assert.ok(run.equip(item,slot));
  return item;
}

test('All sixteen areas, garrisons and corridor gates inhabit one tile grid',()=>{
  const game=new Run(()=>{},77), t=game.terrain;
  assert.equal(game.roomCount,16);
  assert.equal(new Set(t.tiles.map(p=>p.id)).size,t.tiles.length);
  assert.equal(new Set(game.doors.map(d=>d.id)).size,game.doors.length);
  assert.equal(game.doors.filter(d=>d.exit).length,1);
  for(const room of Object.values(game.rooms)){
    assert.equal(t.at(room.x,room.y).room,room.key);
    assert.ok(room.tiles.every(p=>p.room===room.key&&p===t.at(p.x,p.y)));
    const garrison=game.foes.filter(e=>e.home===room.key);
    assert.equal(garrison.length,room.enemies.length);
    for(const e of garrison){
      assert.equal(t.at(e.x,e.y).room,e.home);
      assert.ok(!t.hits(e.x,e.y,true,e.r));
    }
    for(const [to,d] of Object.entries(room.doors)){
      assert.equal(t.at(d.x,d.y).gate,d);
      assert.ok(game.doors.includes(d));
      assert.equal(d.room,room.key);
      assert.equal(d.to,to);
      if(d.exit)continue;
      const other=game.rooms[to].doors[room.key];
      assert.notEqual(other,d);
      assert.equal(t.grid[d.id].link,t.grid[other.id].link);
      assert.equal(other.lock,d.lock);
    }
  }
});

test('A single continuous floor connects the cell and a shrine. Both actors cross the corridor and return',()=>{
  const events=[],game=new Run(k=>events.push(k),77);
  const shrine=Object.keys(game.area.doors).find(name=>DEITIES[name]);
  const h=game.hero,a=game.ally,terrain=game.terrain;
  const gates=[game.area.doors[shrine],game.rooms[shrine].doors.cell];
  assert.notEqual(gates[0],gates[1]);
  assert.ok(gates.some(d=>!d.open));
  game.foes.length=0;
  for(const name of [shrine,'cell']){
    game.goal=game.rooms[name];
    let sawHall=false;
    for(let i=0;i<20/dt && game.goal;i++){
      const previous={x:h.x,y:h.y};
      game.update(dt,idle);
      assert.ok(distance(previous,h)<10,'movement across a doorway must be continuous');
      sawHall||=game.inHall;
    }
    assert.ok(sawHall);
    assert.ok(distance(h,game.rooms[name])<65);
    assert.equal(game.map,name);
    assert.equal(game.inHall,false);
    assert.equal(game.terrain,terrain);
    assert.ok(gates.every(d=>d.open&&d.progress>=.85));
    simulate(game,2);
    assert.equal(terrain.at(a.x,a.y).room,name);
  }
  assert.equal(game.visited.size,2);
  assert.equal(events.filter(k=>k==='travel').length,4);
});

test('Distant foes, wounds and ground loot persist and only the defeated garrison clears',()=>{
  const game=new Run(()=>{},77);
  assert.equal(game.visited.size,1);
  assert.equal(game.discovered.size,Object.keys(game.area.doors).length+1);
  const [fallen,guard]=game.foes.filter(e=>e.home==='prison');
  const initial=game.foes.length;
  stand(game,'prison');
  game.hit(fallen,game.hero,500);
  game.hit(guard,game.hero,9);
  game.update(dt,{...idle,x:-1});
  const hp=guard.hp,loot=game.drops[0];
  assert.equal(loot.item.id,'buckler');
  assert.equal(game.drops[1].item.id,'hide');
  assert.ok(!game.states.prison.cleared);
  stand(game,'cell');
  assert.equal(game.foes.length,initial-1);
  assert.ok(!game.collect(loot));
  stand(game,'prison');
  assert.ok(game.foes.includes(guard));
  assert.equal(guard.hp,hp);
  assert.equal(game.drops[0],loot);
  game.hit(guard,game.hero,500);
  game.update(dt,{...idle,x:1});
  assert.ok(game.states.prison.cleared);
  assert.ok(!game.states.cell.cleared);
  assert.equal(game.foes.length,initial-2);
  assert.equal(game.drops.length,5);
  assert.equal(game.drops[2].item.id,'ironBriefs');
  placeActor(game.hero,loot);
  game.worldStep(.4);
  assert.ok(game.bag.includes(loot.item));
  assert.ok(!game.drops.includes(loot));
});

test('Only explicit interaction recovers a discarded item, only once',()=>{
  const game=new Run(()=>{},77), club=game.hero.worn.main;
  assert.deepEqual(Object.keys(game.hero.worn).sort(),['legs','main']);
  assert.equal(game.hero.worn.legs.id,'rags');
  assert.equal(club.id,'club');
  assert.ok(game.unequip('main'));
  assert.ok(game.drop(club));
  const loot=game.drops[0];
  Object.assign(game.hero,{x:loot.x,y:loot.y});
  game.worldStep(1);
  assert.equal(game.bag.length,0);
  game.update(dt,{...idle,use:true});
  assert.equal(game.bag[0],club);
  assert.equal(game.collect(loot),false);
  assert.equal(game.bag.length,1);
});

test('Distinct copies can be paired, stowed or swapped without losing or duplicating items',()=>{
  const game=new Run(()=>{},77), h=game.hero;
  const first=give(game,'sabre'),second=give(game,'sabre','off');
  assert.notEqual(first.uid,second.uid);
  assert.equal(h.gear.offhand,'sabre');
  assert.ok(h.stats.interval<first.interval);
  const two=give(game,'claymore');
  assert.equal(h.worn.off,null);
  assert.ok(game.bag.includes(first)&&game.bag.includes(second));
  assert.equal(game.equip(two,'off'),false);
  assert.ok(game.equip(first));
  assert.ok(game.equip(second,'off'));
  const shield=give(game,'buckler');
  assert.equal(h.worn.main,first);
  assert.equal(h.worn.off,shield);
  assert.ok(game.bag.includes(second));
  assert.equal(h.stats.block,19-first.guard);
  assert.ok(game.equip(two));
  assert.equal(h.gear.shield,'none');
  assert.equal(game.equip(game.bag.find(i=>i.id==='buckler'),'main'),false);
  const owned=[...game.bag,...Object.values(h.worn).filter(Boolean)];
  assert.equal(owned.length,6);
  assert.equal(new Set(owned.map(i=>i.uid)).size,6);
});

test('Every slot has wearable items and all weapons have a usable attack',()=>{
  assert.equal(Object.keys(SLOTS).length,9);
  assert.equal(Object.keys(CATALOG).length,80);
  assert.equal(weaponData.length,32);
  for(const item of Object.values(CATALOG)){
    const game=new Run(()=>{},77), h=game.hero;
    const instance=game.copyItem(item.id);
    game.bag.push(instance);
    if(item.ally){assert.ok(!game.equip(instance));continue;}
    assert.ok(game.equip(instance),item.name);
    assert.equal(h.worn[item.slot],instance);
    if(item.slot==='main'){
      const target=cellGuard(game);
      placeActor(target,{x:h.x+100,y:h.y});
      const attack={...idle,attack:true,aim:target};
      game.player(dt,attack);
      assert.equal(h.strike.style,item.style);
      assert.ok(h.strike.damage>0 && h.strike.range>0 && h.duration>0);
      for(let i=0;i<Math.ceil(h.duration*.5/dt);i++)game.player(dt,attack);
      assert.ok(target.hp<target.max,item.id+' failed to connect');
      if(item.style==='burn'||item.style==='hell')assert.ok(target.burn>0);
      if(item.style==='chain')assert.ok(target.slow>0);
    }
    if(item.iron){assert.equal(game.unequip(item.slot),false);continue;}
    assert.ok(game.unequip(item.slot));
    assert.ok(game.bag.includes(instance));
  }
});

test('Off-hand attack is used on the second swing and equipment cancels an active swing',()=>{
  const game=new Run(()=>{},77), h=game.hero;
  give(game,'rapier','off');
  game.update(dt,{...idle,attack:true});
  assert.equal(h.strike.style,'crush');
  simulate(game,h.duration+dt*2,{...idle,attack:true});
  assert.equal(h.strike.style,'thrust');
  assert.ok(game.unequip('off'));
  assert.equal(h.swing,0);
});

test('The Friend picks separate loot and talents. Offers are stable, diverse and never repeat learned talents',()=>{
  const game=new Run(()=>{},77), a=game.ally, h=game.hero;
  const own=game.copyItem('sabre');
  game.bag.push(own);
  for(const room of Object.values(game.rooms)){
    stand(game,room.key);
    for(const e of game.foes.filter(e=>e.home===room.key))game.hit(e,h,9999);
    assert.equal(game.bag.length,1);
    assert.equal(game.bag[0],own);
    if(game.kills>=2)assert.notEqual(a.worn.main.id,'shortBow');
    const levels=LEVEL_AT.filter(k=>k<=game.kills).length;
    assert.equal(a.perks.size,levels);
    assert.equal(a.level,1+levels);
    assert.equal(h.level,1+levels);
    while(game.pending.length){
      const picks=game.offers();
      assert.equal(picks,game.offers());
      assert.equal(picks.length,3);
      const schools=new Set(picks.map(([id])=>SCHOOLS[id]));
      assert.equal(schools.size,3);
      assert.ok(!game.learn('invalid'));
      for(const [id] of picks)assert.ok(!h.perks.has(id));
      const school=Object.keys(DEITIES)[h.perks.size%3];
      const [id]=picks.find(([id])=>SCHOOLS[id]===school);
      const before={...h.devotion};
      assert.ok(game.learn(id));
      assert.deepEqual({...h.devotion},{...before,[school]:before[school]+1});
      assert.equal(h.gear.devotion,h.devotion);
    }
    assert.equal(h.perks.size,levels);
  }
  assert.equal(game.kills,16);
  assert.equal(a.perks.size,LEVEL_AT.length);
  assert.equal(h.gifts.length,0);
  assert.equal(game.offers().length,0);
  assert.equal(new Run(()=>{},77).hero.perks.size,0);
});

test('Each school has thirty stages. Talents work before prayer, and gifts respect the cap',()=>{
  for(const [school,god] of Object.entries(DEITIES)){
    const game=new Run(()=>{},77),h=game.hero;
    assert.equal(MUTATIONS[school].length,30);
    assert.equal(h.gear.devotion[school],0);
    for(const e of game.foes.slice(0,LEVEL_AT[2]))game.hit(e,h,9999);
    assert.equal(game.pending.length,3);
    for(let level=1;level<=3;level++){
      const [id]=game.offers().find(([id])=>SCHOOLS[id]===school);
      const before=h.devotion;
      assert.ok(game.learn(id));
      assert.equal(before[school],level-1);
      assert.equal(h.gear.devotion[school],level);
      assert.equal(h.gifts.length,0);
    }
    pray(game,school,god.gifts[0]);
    assert.equal(h.devotion[school],6);
    assert.ok(!game.pray(god.gifts[1]));
    give(game,'hauberk');
    assert.equal(h.gear.devotion[school],6);
    for(let i=0;i<60;i++)game.schoolExperience();
    assert.equal(h.devotion[school],30);
    assert.equal(game.ally.gear.devotion[school],30);
    assert.equal(game.ally.gear.gifts.length,0);
    assert.equal(h.gear.gifts.length,1);
  }
});

test('Angel heals, demon attacks and angel wings reduce dash cost',()=>{
  const game=new Run(()=>{},77), h=game.hero;
  h.hp-=12;
  give(game,'angel');
  game.worldStep(4);
  assert.equal(h.hp,h.max-5);
  const guard=cellGuard(game), hp=guard.hp;
  give(game,'demon');
  game.worldStep(4);
  assert.equal(guard.hp,hp-27);
  give(game,'angelWings');
  game.player(dt,{...idle,dodge:true});
  assert.equal(h.energy,89);
});

test('The warden opens chapter two. Victory requires the seal and a deliberate third exit',()=>{
  const events=[];
  const game=new Run(k=>events.push(k),77);
  const exit=game.rooms.court.doors.outside;
  assert.ok(exit.exit);
  approach(game,exit,175);
  assert.ok(!game.interact(exit));
  assert.ok(!game.hasKey&&!game.ended);
  const boss=game.foes.find(e=>e.kind==='boss');
  game.hit(boss,game.hero,9999);
  game.hit(boss,game.hero,9999);
  assert.ok(game.hasKey);
  assert.equal(events.filter(x=>x==='key').length,1);
  assert.ok(game.states.court.cleared);
  assert.equal(game.ended,false);
  stand(game,'cell');
  assert.ok(!game.interact(exit));
  approach(game,exit,175);
  assert.equal(game.ended,false);
  assert.equal(game.nearest(),exit);
  game.update(dt,{...idle,use:true});
  assert.ok(game.temple&&!game.ended&&!game.hasKey);
  assert.equal(events.filter(x=>x==='temple').length,1);
  assert.ok(!game.interact(exit));
  const door=game.rooms.court.doors.outside;
  approach(game,door,175);
  assert.equal(game.interact(door),false);
  game.hit(game.foes.find(e=>e.order==='bishop'),game.hero,9999);
  assert.ok(game.hasKey&&!game.ended);
  assert.ok(game.interact(door));
  assert.ok(game.inquisition&&!game.ended&&!game.hasKey);
  const last=game.rooms.court.doors.outside;
  approach(game,last,175);
  assert.equal(game.interact(last),false);
  game.hit(game.foes.find(e=>e.order==="executioner"),game.hero,9999);
  assert.ok(game.interact(last));
  assert.ok(game.ended);
  assert.ok(!game.interact(door));
  assert.equal(events.filter(x=>x==='win').length,1);
  assert.equal(new Run(()=>{},77).hasKey,false);
});

test('The warden telegraphs a fan of five bolts, then enrages only once below the threshold',()=>{
  const events=[],game=new Run(k=>events.push(k),77);
  const boss=game.foes.find(e=>e.kind==='boss');
  stand(game,'court');
  const center=game.rooms.court;
  placeActor(boss,center);
  placeActor(game.hero,{x:center.x+230,y:center.y});
  boss.cd=0;
  game.enemy(boss,dt);
  assert.ok(boss.salvo&&boss.wind>0);
  assert.equal(game.shots.length,0);
  for(let i=0;i<2/dt&&!game.shots.length;i++)game.enemy(boss,dt);
  assert.equal(game.shots.length,5);
  assert.ok(game.shots.every(s=>s.a===boss));
  const speed=boss.speed;
  game.hit(boss,game.hero,boss.max*.5);
  game.enemy(boss,dt);game.enemy(boss,dt);
  assert.ok(boss.rage&&boss.speed>speed);
  assert.equal(events.filter(k=>k==='rage').length,1);
  assert.equal(game.hazards.length,2);
});

test('Trying a two-handed weapon is non-mutating and matches the final outfit',()=>{
  const game=new Run(()=>{},77), shield=give(game,'buckler'), claymore=game.copyItem('claymore');
  game.bag.push(claymore);
  const projected=game.preview(claymore);
  assert.equal(projected.off,null);
  assert.equal(projected.main,claymore);
  assert.equal(game.hero.worn.off,shield);
  assert.equal(game.hero.worn.main.id,'club');
  assert.equal(game.bag.length,1);
  game.equip(claymore);
  assert.deepEqual(game.hero.worn,projected);
  assert.ok(game.bag.includes(shield));
  assert.equal(game.bag.length,2);
});

test('Floor plans have reciprocal passages, two hidden leaves and three reachable shrines',()=>{
  const variants=new Set(),firstGod=new Set();
  for(let seed=0;seed<512;seed++){
    const {rooms,locks}=buildDungeon(seed);
    assert.equal(Object.keys(rooms).length,16);
    assert.equal(locks.length,2);
    assert.equal(new Set(locks.map(l=>l.to)).size,2);
    for(const lock of locks){
      assert.ok(!lock.open);
      assert.deepEqual(Object.keys(rooms[lock.to].doors),[lock.from]);
    }
    const reached=new Set(['cell']);
    for(const a of reached){
      for(const b of Object.keys(rooms[a].doors)){
        if(b==='outside'){assert.equal(a,'court');continue;}
        assert.ok(rooms[b].doors[a]);
        assert.equal(Math.abs(rooms[a].col-rooms[b].col)+Math.abs(rooms[a].row-rooms[b].row),1);
        if(!locks.some(l=>l.to===b))reached.add(b);
      }
    }
    assert.equal(reached.size,14);
    assert.ok(reached.has('court'));
    assert.equal(Object.keys(rooms.court.doors).length,2);
    for(const key of ['solace','ruin','spiral','archive','crypt'])assert.ok(reached.has(key));
    const exits=Object.keys(rooms.cell.doors);
    assert.equal(exits.filter(d=>DEITIES[d]).length,1);
    firstGod.add(exits.find(d=>DEITIES[d]));
    assert.ok(exits.some(d=>rooms[d].kind==='combat'));
    variants.add(Object.keys(rooms).sort().map(k=>Object.keys(rooms[k].doors).sort().join(',')).join('|'));
  }
  assert.ok(variants.size>500);
  assert.equal(firstGod.size,3);
  assert.deepEqual(buildDungeon(277),buildDungeon(277));
});

test('A crack must be inspected up close. Both gates unseal permanently and each secret pays only once',()=>{
  const game=new Run(()=>{},150),t=game.terrain;
  game.foes.length=0;
  for(const s of game.locks){
    stand(game,s.from);
    const p=game.points.find(p=>p.hidden===s.to),front=game.rooms[s.from].doors[s.to];
    const rear=game.rooms[s.to].doors[s.from];
    assert.ok(p);
    assert.ok(!game.discovered.has(s.to));
    assert.ok(!game.passageOpen(s.from,s.to));
    assert.ok(!game.interact(p));
    approach(game,p);
    assert.ok(!game.toggle(front));
    assert.equal(game.nearest(),p);
    assert.ok(game.interact(p));
    assert.ok(!game.interact(p));
    assert.ok(!game.points.includes(p));
    assert.ok(game.discovered.has(s.to));
    assert.ok(game.passageOpen(s.to,s.from));
    assert.ok(front.open&&rear.open);
    game.worldStep(.5);
    assert.ok(t.path(game.hero,game.rooms[s.to]).length);
    const reward=game.points.find(d=>d.room===s.to&&d.action==='secret');
    const max=game.hero.max,items=game.drops.length;
    approach(game,reward);
    assert.ok(game.interact(reward));
    assert.ok(game.interact(reward));
    assert.ok(game.resolved(s.to));
    if(s.to==='well')assert.equal(game.hero.max,max+20);
    else assert.equal(game.drops.length,items+3);
    stand(game,s.from);
    assert.ok(game.passageOpen(s.from,s.to));
  }
  assert.equal(t.revision,2);
  assert.equal(game.revealSecret(),false);
});

function pray(game,god,id){
  const marker=game.points.find(d=>d.action==='shrine'&&d.room===god);
  approach(game,marker);
  const stage=game.hero.devotion[god];
  assert.ok(game.pray(id));
  assert.ok(game.hero.gear.gifts.includes(id));
  assert.equal(game.hero.gear.devotion[god],Math.min(30,stage+3));
}

test('Only prayer at an altar awards a gift. Equipment, revisits and secondary prayers preserve it',()=>{
  const game=new Run(()=>{},77),h=game.hero;
  assert.ok(!game.pray('horns'));
  stand(game,'solace');
  assert.ok(!game.pray('grace'));
  pray(game,'solace','grace');
  assert.ok(!game.pray('marble'));
  assert.ok(!game.pray('claws'));
  pray(game,'spiral','longarms');
  pray(game,'ruin','horns');
  give(game,'flamberge');
  stand(game,'cell');
  assert.equal(h.max,90);
  assert.equal(h.gear.gifts.length,3);
  assert.equal(h.stats.damage,Math.round(h.worn.main.damage*1.4*.78));
  assert.equal(game.ally.gear.gifts.length,0);
  assert.equal(new Run(()=>{},77).hero.gifts.length,0);
  assert.equal(Object.keys(GIFTS).length,12);
});

test('Long arms increase actual reach, shortening even the shield parry. Grace trades damage for healing',()=>{
  const game=new Run(()=>{},77),h=game.hero;
  give(game,'buckler');
  game.foes.length=0;
  game.update(dt,{...idle,guard:true});
  const time=h.parry,base=h.stats.range;
  game.player(dt,idle);
  pray(game,'spiral','longarms');pray(game,'solace','grace');
  h.hp-=12;
  simulate(game,3.01);
  assert.equal(h.hp,h.max-6);
  game.player(dt,{...idle,guard:true});
  assert.ok(Math.abs(h.parry-time*.3)<1e-7);
  game.player(dt,{...idle,attack:true});
  assert.equal(h.strike.range,base*1.5);
  assert.equal(h.strike.damage,h.worn.main.damage*.78);
  const foe=createActor('guard',h.x+base*1.43,h.y);
  game.foes=[foe];h.dir=0;game.attack(h);
  assert.ok(foe.hp<foe.max);
});

test('Marble blocks one hit per seven seconds. Blink spends extra stamina. Claws steal life',()=>{
  const game=new Run(()=>{},77),h=game.hero;
  pray(game,'solace','marble');
  pray(game,'spiral','blink');
  pray(game,'ruin','claws');
  assert.equal(h.stats.speed,-15);
  const foe=createActor('boss',h.x+80,h.y);
  game.hit(h,foe,30);assert.equal(h.hp,h.max);
  h.inv=0;game.hit(h,foe,30);assert.equal(h.hp,h.max-30);
  simulate(game,7.02);
  h.inv=0;game.hit(h,foe,30);assert.equal(h.hp,h.max-30);
  game.foes=[foe];game.player(dt,{...idle,attack:true});
  h.combo=2;h.dir=0;game.attack(h);assert.equal(h.hp,h.max-22);
  h.hp=10;
  game.player(dt,{...idle,drink:true});
  assert.equal(h.hp,35);
  const old=foe.hp,energy=h.energy;
  for(let i=0;i<20;i++)game.player(dt,{x:1,y:0,dodge:!i});
  assert.equal(h.energy,energy-34);
  assert.equal(foe.hp,old-45);
});

test('Archive choices disclose a real passage or change health. The crypt trades a shield for peace or life for a companion',()=>{
  const script=fs.readFileSync(path.join(__dirname, '../scenes.js'),'utf8');
  function choose(run,room,index){
    stand(run,room);
    return vm.runInNewContext(script+'\n;SCENES[room].choices[index].resolve()', {run,room,index});
  }
  const game=new Run(()=>{},10);
  assert.equal(choose(game,'archive',0)[0],'plan');
  const revealed=game.locks.find(s=>s.open);
  assert.ok(game.discovered.has(revealed.from)&&game.discovered.has(revealed.to));
  stand(game,revealed.from);
  assert.ok(game.area.doors[revealed.to].open);

  const other=new Run(()=>{},10);
  assert.ok(other.revealSecret()&&other.revealSecret());
  assert.equal(choose(other,'archive',0)[0],'blade');
  assert.equal(other.drops[0].item.id,'rapier');
  assert.equal(choose(other,'crypt',0)[0],'rest');
  assert.equal(other.drops.at(-1).item.id,'sunShield');

  const third=new Run(()=>{},10);
  assert.equal(choose(third,'archive',1)[0],'ash');
  assert.equal(third.hero.max,140);
  assert.equal(third.ally.max,105);
  assert.equal(choose(third,'crypt',1)[0],'oath');
  assert.equal(third.hero.hp,122);
  assert.equal(third.drops[0].item.id,'angel');
});
