// Run with Node.js. Keep checks independent from the DOM and audio devices.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const src = ['blessings.js', 'dungeon.js', 'items.js', 'world.js', 'run.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8')).join('\n');
const { Run, createActor, distance, ISO, buildDungeon, DEITIES, GIFTS, CATALOG, SLOTS, weaponData, LEVEL_AT } =
  vm.runInNewContext(src + '\n;({Run,createActor,distance,ISO,buildDungeon,DEITIES,GIFTS,CATALOG,SLOTS,weaponData,LEVEL_AT})');
const dt = 1 / 90;
const idle = {x: 0, y: 0};
const simulate = (run, seconds, control = idle) => {
  for (let i=0; i<Math.round(seconds/dt); i++) run.update(dt,control);
};

test('No ambush before the first input, projected diagonal and straight speeds agree', () => {
  const starts = [];
  for(const [x,y] of [[0,1],[1,0],[1,1]]){
    const game = new Run(()=>{});
    const origin = {...game.hero};
    simulate(game, 6);
    assert.equal(game.elapsed,0);
    assert.equal(game.foes.length,2);
    simulate(game,.25,{x,y});
    starts.push(distance(origin, game.hero));
  }
  assert.ok(starts[0]>65);
  assert.ok(Math.max(...starts)-Math.min(...starts)<.001);
  assert.ok(ISO<1);
});

test('All rooms constrain movement at gates and corners', () => {
  const game = new Run(()=>{});
  for(const name of Object.keys(game.rooms)){
    game.enter(name);
    for(let x=-100; x<1900; x+=17){
      for(const y of [-200,1200]){
        Object.assign(game.hero,{x,y});
        game.constrain(game.hero);
        assert.ok(game.hero.x>0 && game.hero.x<1600);
        assert.ok(game.hero.y>=240 && game.hero.y<850);
      }
    }
  }
});

test('A timed block stuns, a held block costs energy, rear hits bypass both', () => {
  const game=new Run(()=>{}), h=game.hero, e=game.foes[0];
  e.x=h.x+100;e.y=h.y;
  game.player(dt,{...idle,guard:true,aim:e});
  game.hit(h,e,12);
  assert.equal(h.hp,h.max);
  assert.ok(e.stun>0);
  assert.equal(game.parries,1);
  h.inv=h.parry=0;
  game.hit(h,e,12);
  assert.equal(h.energy,66);
  h.inv=0; h.dir=Math.PI;
  game.hit(h,e,12);
  assert.equal(h.hp,h.max-12);
});

test('Dash prevents damage, healing consumes potions only when hurt', () => {
  const game=new Run(()=>{}), h=game.hero;
  game.update(dt,{x:1,y:0,dodge:true,drink:true});
  assert.equal(game.potions,3);
  assert.ok(h.dodge);
  game.hit(h,game.foes[0],22);
  assert.equal(h.hp,h.max);
  simulate(game,.24);
  game.hit(h,game.foes[0],32);
  game.player(dt,{...idle,drink:true});
  assert.equal(h.hp,h.max);
  assert.equal(game.potions,2);
});

test('Rapid ranger hits cannot postpone poison indefinitely', () => {
  const game=new Run(()=>{}), a=game.ally;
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
  const game=new Run(()=>{}), a=game.ally;
  const e=game.foes[0];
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
  const game=new Run(e=>{if(e==='lose')losses++});
  game.hit(game.hero,game.foes[0],200);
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

test('All sixteen rooms and each direction of every corridor are walkable', () => {
  const {rooms}=buildDungeon(77);
  const visited=new Set(['cell']);
  for (const name of visited) {
    for(const to of Object.keys(rooms[name].doors)){
      if(to==='outside')continue;
      assert.ok(rooms[to].doors[name]);
      visited.add(to);
      const game=new Run(()=>{},77);
      game.revealSecret();game.revealSecret();
      game.enter(name);
      game.foes.length=0;
      game.goal=game.doors.find(d=>d.to===to);
      for(let i=0;i<7/dt && game.map===name;i++)game.update(dt,idle);
      assert.equal(game.map,to,name+' → '+to);
    }
  }
  assert.equal(visited.size,16);
  assert.equal(visited.size,Object.keys(rooms).length);
});

test('Leave mid-fight and return to the same guard, wound and loot', () => {
  const game=new Run(()=>{}), [fallen,guard]=game.foes;
  assert.equal(game.visited.size,1);
  assert.equal(game.discovered.size,game.doors.length+1);
  const [left,right]=game.doors.map(d=>d.to);
  assert.equal(game.travel(game.doors[0]),false);
  game.hit(fallen,game.hero,500);
  game.hit(guard,game.hero,9);
  game.update(dt,{...idle,x:-1});
  const hp=guard.hp, loot=game.drops[0];
  assert.equal(loot.item.id,'buckler');
  function cross(to){
    const d=game.doors.find(d=>d.to===to);
    Object.assign(game.hero,{x:d.x,y:d.y});
    game.update(dt,{...idle,use:true});
    assert.equal(game.map,to);
  }
  cross(left);
  assert.equal(game.drops.length,0);
  cross('cell');
  assert.equal(game.foes.length,1);
  assert.equal(game.foes[0],guard);
  assert.equal(guard.hp,hp);
  assert.equal(game.drops[0],loot);
  game.hit(guard,game.hero,500);
  game.update(dt,{...idle,x:1});
  assert.equal(game.states.cell.cleared,true);
  cross(right);
  cross('cell');
  assert.equal(game.foes.length,0);
  assert.equal(game.drops.length,3);
});

test('Only explicit interaction recovers a discarded item, only once',()=>{
  const game=new Run(()=>{}), club=game.hero.worn.main;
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
  const game=new Run(()=>{}), h=game.hero;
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
  assert.equal(h.stats.block,19);
  assert.ok(game.equip(two));
  assert.equal(h.gear.shield,'none');
  assert.equal(game.equip(game.bag.find(i=>i.id==='buckler'),'main'),false);
  const owned=[...game.bag,...Object.values(h.worn).filter(Boolean)];
  assert.equal(owned.length,6);
  assert.equal(new Set(owned.map(i=>i.uid)).size,6);
});

test('Every slot has wearable items and all weapons have a usable attack',()=>{
  assert.equal(Object.keys(SLOTS).length,9);
  assert.equal(Object.keys(CATALOG).length,77);
  assert.equal(weaponData.length,32);
  for(const item of Object.values(CATALOG)){
    const game=new Run(()=>{}), h=game.hero;
    const instance=game.copyItem(item.id);
    game.bag.push(instance);
    if(item.ally){assert.ok(!game.equip(instance));continue;}
    assert.ok(game.equip(instance),item.name);
    assert.equal(h.worn[item.slot],instance);
    if(item.slot==='main'){
      game.player(dt,{...idle,attack:true});
      assert.equal(h.strike.style,item.style);
      assert.ok(h.strike.damage>0 && h.strike.range>0 && h.duration>0);
    }
    assert.ok(game.unequip(item.slot));
    assert.ok(game.bag.includes(instance));
  }
});

test('Off-hand attack is used on the second swing and equipment cancels an active swing',()=>{
  const game=new Run(()=>{}), h=game.hero;
  give(game,'rapier','off');
  game.update(dt,{...idle,attack:true});
  assert.equal(h.strike.style,'crush');
  simulate(game,.28,{...idle,attack:true});
  assert.equal(h.strike.style,'thrust');
  assert.ok(game.unequip('off'));
  assert.equal(h.swing,0);
});

test('Mira picks her own items and talents. Hero offers are stable and never repeated after selection',()=>{
  const game=new Run(()=>{}), a=game.ally;
  const own=game.copyItem('sabre');
  game.bag.push(own);
  for(const name of Object.keys(game.rooms)){
    game.enter(name);
    for(const e of game.foes)game.hit(e,game.hero,9999);
    assert.equal(game.bag.length,1);
    assert.equal(game.bag[0],own);
    if(game.kills>=2)assert.notEqual(a.worn.main.id,'shortBow');
    const levels=LEVEL_AT.filter(k=>k<=game.kills).length;
    assert.equal(a.perks.size,levels);
    assert.equal(a.level,1+levels);
    assert.equal(game.hero.level,1+levels);
    while(game.pending.length){
      const picks=game.offers();
      assert.equal(picks,game.offers());
      assert.equal(picks.length,3);
      assert.ok(!game.learn('invalid'));
      for(const [id] of picks)assert.ok(!game.hero.perks.has(id));
      assert.ok(game.learn(picks[0][0]));
    }
    assert.equal(game.hero.perks.size,levels);
  }
  assert.equal(game.kills,33);
  assert.equal(a.perks.size,LEVEL_AT.length);
  assert.equal(new Run(()=>{}).hero.perks.size,0);
});

test('Angel heals, demon attacks and angel wings reduce dash cost',()=>{
  const game=new Run(()=>{}), h=game.hero;
  h.hp-=12;
  give(game,'angel');
  game.worldStep(4);
  assert.equal(h.hp,h.max-5);
  const guard=game.foes[0], hp=guard.hp;
  give(game,'demon');
  game.worldStep(4);
  assert.equal(guard.hp,hp-27);
  give(game,'angelWings');
  game.player(dt,{...idle,dodge:true});
  assert.equal(h.energy,89);
});

test('The gate requires the key, defeating Varg permits a detour and explicitly leaving wins once',()=>{
  const events=[];
  const game=new Run(k=>events.push(k));
  function go(to){
    const door=game.doors.find(d=>d.to===to);
    Object.assign(game.hero,{x:door.x,y:door.y});
    return game.interact(door);
  }
  game.enter('court');
  assert.ok(!go('outside'));
  game.hit(game.foes.find(e=>e.kind==='boss'),game.hero,9999);
  assert.ok(game.hasKey);
  assert.equal(game.ended,false);
  assert.ok(go(game.doors.find(d=>d.to!=='outside').to));
  assert.ok(go('court'));
  assert.ok(go('outside'));
  assert.ok(!go('outside'));
  assert.equal(events.filter(x=>x==='win').length,1);
  assert.equal(new Run(()=>{}).hasKey,false);
});

test('Trying a two-handed weapon is non-mutating and matches the final outfit',()=>{
  const game=new Run(()=>{}), shield=give(game,'buckler'), claymore=game.copyItem('claymore');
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

test('Procedural floors have reciprocal passages, two hidden leaves and three accessible shrines',()=>{
  const variants=new Set(),firstGod=new Set();
  for(let seed=0;seed<512;seed++){
    const game=new Run(()=>{},seed);
    const {rooms,locks}=game;
    assert.equal(locks.length,2);
    assert.ok(locks.every(s=>!s.open&&!game.discovered.has(s.to)));
    const reached=new Set(['cell']);
    for(const a of reached){
      const positions=new Set();
      for(const [b,pos] of Object.entries(rooms[a].doors)){
        assert.ok(!positions.has(pos.join(',')));positions.add(pos.join(','));
        if(b==='outside'){assert.equal(a,'court');continue;}
        assert.ok(rooms[b].doors[a]);
        if(game.passageOpen(a,b))reached.add(b);
      }
    }
    assert.equal(reached.size,14);
    assert.ok(reached.has('court'));
    assert.equal(Object.keys(rooms.court.doors).length,2);
    for(const key of ['solace','ruin','spiral','archive','crypt'])assert.ok(reached.has(key));
    assert.equal(game.doors.filter(d=>DEITIES[d.to]).length,1);
    firstGod.add(game.doors.find(d=>DEITIES[d.to]).to);
    assert.ok(game.doors.some(d=>rooms[d.to].kind==='combat'));
    variants.add(Object.keys(rooms).sort().map(k=>Object.keys(rooms[k].doors).sort().join(',')).join('|'));
  }
  assert.ok(variants.size>500);
  assert.equal(firstGod.size,3);
  assert.deepEqual(buildDungeon(277),buildDungeon(277));
});

test('A crack must be inspected up close. Both secrets open permanently and pay only once',()=>{
  const game=new Run(()=>{},150);
  for(const s of game.locks){
    game.enter(s.from);
    const p=game.points.find(p=>p.hidden===s.to);
    assert.ok(p);
    assert.ok(!game.doors.some(d=>d.to===s.to));
    Object.assign(game.hero,{x:860,y:604});
    assert.ok(!game.interact(p));
    Object.assign(game.hero,{x:p.x,y:p.y});
    assert.ok(game.interact(p));
    assert.ok(!game.interact(p));
    assert.ok(game.discovered.has(s.to));
    assert.ok(game.travel(game.doors.find(d=>d.to===s.to)));
    assert.equal(game.doors[0].to,s.from);
    const reward=game.points.find(d=>!d.hidden),max=game.hero.max;
    Object.assign(game.hero,{x:reward.x,y:reward.y});
    game.interact(reward);game.interact(reward);
    if(s.to==='well')assert.equal(game.hero.max,max+20);
    else assert.equal(game.drops.length,3);
    game.enter(s.from,s.to);
    assert.ok(game.doors.some(d=>d.to===s.to));
  }
  assert.equal(game.revealSecret(),false);
});

function pray(game,god,id){
  game.enter(god);
  const marker=game.points.find(d=>d.action==='shrine');
  Object.assign(game.hero,{x:marker.x,y:marker.y});
  assert.ok(game.pray(id));
  assert.ok(game.hero.gear.gifts.includes(id));
}
test('Only prayer at an altar awards a gift. Equipment, revisits and secondary prayers preserve it',()=>{
  const game=new Run(()=>{}),h=game.hero;
  assert.ok(!game.pray('horns'));
  game.enter('solace');
  assert.ok(!game.pray('grace'));
  pray(game,'solace','grace');
  assert.ok(!game.pray('marble'));
  assert.ok(!game.pray('claws'));
  pray(game,'spiral','longarms');
  pray(game,'ruin','horns');
  give(game,'flamberge');
  game.enter('cell');
  assert.equal(h.max,90);
  assert.equal(h.gear.gifts.length,3);
  assert.equal(h.stats.damage,Math.round(h.worn.main.damage*1.4*.78));
  assert.equal(game.ally.gear.gifts.length,0);
  assert.equal(new Run(()=>{}).hero.gifts.length,0);
  assert.equal(Object.keys(GIFTS).length,6);
});

test('Long arms increase actual reach, shortening even the shield parry. Grace trades damage for healing',()=>{
  const game=new Run(()=>{}),h=game.hero;
  give(game,'buckler');
  game.player(dt,{...idle,guard:true});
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
  const game=new Run(()=>{}),h=game.hero;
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
  const old=foe.hp;
  for(let i=0;i<20;i++)game.player(dt,{x:1,y:0,dodge:!i});
  assert.equal(h.energy,66);
  assert.equal(foe.hp,old-45);
});

test('Archive choices disclose a real passage or change health. The crypt trades a shield for peace or life for a companion',()=>{
  const script=fs.readFileSync(path.join(__dirname, '../scenes.js'),'utf8');
  function choose(run,room,index){
    run.enter(room);
    return vm.runInNewContext(script+'\n;SCENES[room].choices[index].resolve()', {run,room,index});
  }
  const game=new Run(()=>{},10);
  assert.equal(choose(game,'archive',0)[0],'plan');
  const revealed=game.locks.find(s=>s.open);
  assert.ok(game.discovered.has(revealed.from)&&game.discovered.has(revealed.to));
  game.enter(revealed.from);
  assert.ok(game.doors.some(d=>d.to===revealed.to));

  const other=new Run(()=>{},10);
  assert.ok(other.revealSecret()&&other.revealSecret());
  assert.equal(choose(other,'archive',0)[0],'blade');
  assert.equal(other.drops[0].item.id,'rapier');
  assert.equal(choose(other,'crypt',0)[0],'rest');
  assert.equal(other.drops[0].item.id,'sunShield');

  const third=new Run(()=>{},10);
  assert.equal(choose(third,'archive',1)[0],'ash');
  assert.equal(third.hero.max,140);
  assert.equal(third.ally.max,105);
  assert.equal(choose(third,'crypt',1)[0],'oath');
  assert.equal(third.hero.hp,122);
  assert.equal(third.drops[0].item.id,'angel');
});
