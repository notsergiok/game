const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const files=['blessings','dungeon','items','terrain','world','run'];
const {Run,ORDERS,createActor,LEVEL_AT,TEMPLE_LEVELS}=vm.runInNewContext(files.map(n=>fs.readFileSync(path.join(__dirname,'..',n+'.js'),'utf8')).join('\n')+
  '\n;({Run,ORDERS,createActor,LEVEL_AT,TEMPLE_LEVELS})');
const idle={x:0,y:0},dt=1/90;
function wear(r,id,q){
  const w=r.copyItem(id,q);r.bag.push(w);assert.ok(r.equip(w));return w;
}
test('Crossing into the temple keeps party progression but ends all prison combat',()=>{
  const game=new Run(()=>{},909),h=game.hero;
  assert.ok(!game.enterTemple());
  const nag=wear(game,'naginata');game.praise=19;game.bless(nag);
  const uid=game.serial;
  h.gifts.push('longarms','grace');game.raiseSchool('solace',7);game.raiseSchool('spiral',12);
  h.perks.add('reach');game.ally.perks.add('frost');
  game.shots.push({life:1});game.hazards.push({t:.1});game.steps.push({t:1});h.swing=.26;
  game.hasKey=true;game.elapsed=230;game.kills=11;h.woundMisses=3;game.pending=[3,4];game.parries=7;
  assert.ok(game.enterTemple());assert.ok(!game.enterTemple());
  assert.equal(game.hero.woundMisses,3);assert.equal(game.chapter,2);assert.notEqual(game.seed,909);assert.equal(game.previous.seed,909);
  assert.equal(game.visited.size,1);assert.equal(game.discovered.has('cell'),true);
  assert.equal(game.terrain.temple,true);assert.equal(game.terrain.at(game.hero.x,game.hero.y).room,'cell');
  assert.equal(game.hero.worn.main,nag);assert.equal(nag.rank,1);assert.equal(game.praise,17);
  assert.ok(game.hero.perks.has('reach')&&game.ally.perks.has('frost'));
  assert.equal(game.ally.gear.devotion.spiral,12);assert.equal(game.states.solace.gift,undefined);assert.ok(game.hero.gifts.includes('grace'));
  assert.equal(game.hero.gifts.length,2);assert.equal(game.pending.length,2);
  assert.equal(game.hero.swing+game.shots.length+game.hazards.length+game.steps.length,0);
  assert.equal(game.elapsed,230);assert.equal(game.kills,11);assert.equal(game.parries,7);
  assert.equal(game.serial,uid);assert.equal(game.copyItem('rapier').uid,uid+1);
});
test('Every temple has five orders, a new garrison and two secrets',()=>{
  for(let seed=0;seed<12;seed++){
    const game=Run.templeStart(()=>{},seed);
    assert.ok(game.practice);assert.equal(game.rooms.cell.title,'Притвор безлунной ночи');
    assert.equal(game.hero.worn.main.id,'naginata');
    assert.equal(game.locks.length,2);
    assert.equal(new Set(game.foes.map(u=>u.order)).size,5);
    for(const e of game.foes){
      assert.equal(e.gear.order,e.order);assert.equal(e.name,ORDERS[e.order].name);
      assert.equal(game.terrain.at(e.x,e.y).room,e.home);
    }
  }
});
test('All three chapters can be cleared with all talent awards, including the last ally upgrade',()=>{
  const r=new Run(()=>{},1);
  for(let i=0;i<3;i++){
    for(const e of r.foes){
      r.hit(e,r.hero,9900);
      if(r.pending.length)assert.ok(r.learn(r.offers()[0][0]));
    }
    const gate=r.doors.find(d=>d.exit);
    r.hero.x=gate.x;r.hero.y=gate.y;
    assert.ok(r.toggle(gate));
  }
  assert.ok(r.ended);assert.equal(r.kills,48);
  assert.equal(r.hero.perks.size,LEVEL_AT.length+TEMPLE_LEVELS.length);
  assert.equal(r.ally.perks.size,8);assert.ok(r.ally.max>85);
});
test('Batch salvage protects both kinds of equipment and all legendary items',()=>{
  const r=new Run(()=>{},1);
  const items=['club','pike','naginata','horsemen','angelStep'].map(id=>r.copyItem(id));
  const other=r.copyItem('sabre',3);r.bag.push(...items,other);
  const worn=r.hero.worn.main;
  assert.equal(r.recyclable().length,3);assert.equal(r.recycleAll(),3);
  assert.equal(r.praise,7);assert.equal(r.bag.length,3);assert.ok(r.bag.every(i=>i.rarity===3));
  assert.equal(r.hero.worn.main,worn);assert.ok(r.ally.worn.main);
  assert.equal(r.recycleAll(),0);assert.equal(r.praise,7);
});
test('Holy step flashes once on landing and cancels a nearby attack',()=>{
  const events=[],r=new Run(k=>events.push(k),1),h=r.hero;
  wear(r,'angelStep');
  const near=createActor('brute',h.x+205,h.y),far=createActor('guard',h.x+650,h.y);
  near.wind=.4;r.foes=[near,far];
  r.player(dt,{...idle,x:1,dodge:true});
  for(let i=0;i<30;i++)r.player(dt,idle);
  assert.equal(events.filter(x=>x==='flash').length,1);assert.equal(near.stun,.7);
  assert.equal(near.wind,0);assert.equal(far.stun,0);
});
test('Hooves slow windup and cooldown in range only, with at most four fading footprints',()=>{
  const r=new Run(()=>{},1),h=r.hero;wear(r,'horsemen');
  const [a,b]=[100,440].map(x=>createActor('guard',h.x+x,h.y));
  for(const u of [a,b]){u.home='cell';u.cd=2;u.wind=u.prep=1;u.reach=151;}
  r.foes=[a,b];r.awake=true;r.ally.cd=100;
  for(let i=0;i<36;i++)r.update(dt,idle);
  assert.ok(Math.abs(a.wind-.7)<1e-6&&Math.abs(b.wind-.6)<1e-6);
  assert.ok(Math.abs(a.cd-1.7)<1e-6&&Math.abs(b.cd-1.6)<1e-6);
  r.foes=[];
  for(let i=0;i<88;i++){r.update(dt,{...idle,x:1});assert.ok(r.steps.length<=4);}
  assert.equal(r.steps.length,4);for(let i=0;i<180;i++)r.update(dt,idle);
  assert.equal(r.steps.length,0);
});
test('Boots drop in the chapel and forge. The bishop warns with a sequence of seals',()=>{
  const r=new Run(()=>{},2);
  r.clearRoom('chapel');r.clearRoom('forge');
  for(const id of ['horsemen','angelStep'])assert.ok(r.drops.some(d=>d.item.id===id));
  r.hasKey=true;r.enterTemple();
  const b=r.foes.find(u=>u.order==='bishop');r.hero.x=b.x+117;r.hero.y=b.y;b.sermon=0;
  r.enemy(b,dt);assert.ok(b.casting>0);assert.ok(r.hazards.some(f=>f.seal&&f.t>1));
});

test('Footfall events land on alternating strides, with bounded cadence even in fast boots',()=>{
  for(const speed of [365,530]){
    const steps=[];
    let i=0;
    const r=new Run((kind,a)=>{if(kind==='step')steps.push([i,Math.sin(a.stride)]);},1);
    const h=r.hero,start=h.x;
    for(;i<360;i++)r.move(h,0,speed,dt);
    assert.ok(steps.length>=16&&steps.length<=19);
    assert.ok(h.x-start>speed*3.9);
    for(let j=1;j<steps.length;j++){
      assert.ok((steps[j][0]-steps[j-1][0])*dt>.2);
      assert.ok(steps[j][1]*steps[j-1][1]<-.96);
    }
  }
});
