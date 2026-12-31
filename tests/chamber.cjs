const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {test}=require('node:test');
const src=['blessings','dungeon','items','terrain','world','run','threats','carry'].map(n=>
  fs.readFileSync(require.resolve('../'+n+'.js'),'utf8')).join('\n');
const {Run,scoreThreat,continueTemple,tribunalActor,angle,attackCue}=vm.runInNewContext(src+
  '\n;({Run,scoreThreat,continueTemple,tribunalActor,angle,attackCue})');
const idle={x:0,y:0};
function enter(r){
  const v=r.rooms.vault;
  r.awake=true;r.revealSecret('vault');
  for(const a of [r.hero,r.ally]){a.x=v.x+(a===r.hero?0:-100);a.y=v.y+225;}
  r.worldStep(.01);
}
function tick(r,n,c=idle){for(let i=0;i<n;i++)r.update(1/90,c);}
test('The two escorts die on cue, the prisoner waits for a reply, and only the demon pays a bounty',()=>{
  const events=[],r=Run.inquisitionStart(name=>events.push(name),62);
  enter(r);
  const scene=r.cut,b=scene.boss;
  assert.equal(scene.kind,'escape');assert.equal(b.bound,true);
  assert.equal(scoreThreat(r).boss,b);assert.equal(r.advanceDialogue(),false);
  tick(r,88);assert.equal(b.bound,false);assert.equal(b.unarmed,true);
  tick(r,72);assert.equal(b.unarmed,false);
  tick(r,80);assert.equal(scene.guards.filter(e=>e.hp).length,1);
  tick(r,185);assert.ok(scene.guards.every(e=>!e.hp));
  assert.equal(events.filter(x=>x==='execute').length,2);
  assert.equal(r.kills,0);assert.equal(r.praise,90);assert.equal(r.drops.length,0);
  tick(r,250,{...idle,attack:true,dodge:true});
  assert.equal(r.hero.hp,140);assert.equal(r.hero.energy,100);
  assert.equal(r.cut.line,1);assert.ok(!r.foes.includes(b));
  r.update(.01,{use:true});assert.equal(r.cut.line,2);
  assert.ok(r.advanceDialogue());assert.ok(r.foes.includes(b));assert.equal(b.phase,1);
  assert.equal(r.cut,null);
  for(const phase of [2,3]){
    b.lost=15;b.poison=2;b.burn=2;b.stun=.9;
    r.hit(b,r.hero,1e6);
    assert.equal(r.cut.kind,phase===2?'skin':'portal');
    assert.equal(b.phase,phase);assert.equal(b.lost,0);
    assert.ok(!b.poison&&!b.burn&&!b.stun);
    assert.equal(r.kills,0);assert.equal(r.states.vault.cleared,false);
    r.hit(b,r.hero,1e6);assert.equal(b.hp,b.max);
    assert.equal(r.sever(b,4),false);
    assert.equal(r.advanceDialogue(),false);
    while(r.cut)r.update(.01,idle);
    assert.equal(b.emerge,1);assert.equal(b.inv,0);
  }
  r.hit(b,r.hero,1e6);r.hit(b,r.ally,1e6);
  assert.ok(r.states.vault.defeated&&r.states.vault.cleared);
  assert.equal(r.kills,1);assert.equal(r.praise,121);assert.equal(r.hasKey,false);
  assert.equal(events.filter(x=>x==='exorcism').length,1);
  assert.ok(r.drops.some(d=>d.item.rarity===3));enter(r);assert.equal(r.cut,null);
  const gate=r.rooms.court.doors.outside;
  Object.assign(r.hero,{x:gate.x,y:gate.y});assert.ok(!r.toggle(gate));
  r.hit(r.foes.find(e=>e.order==='executioner'),r.hero,1e6);
  assert.ok(r.hasKey);assert.ok(r.toggle(gate));assert.ok(r.ended);
});
test('Both long weapons use narrow interruptible strikes. A chain pulls and cannot pull through stone',()=>{
  const r=Run.inquisitionStart(()=>{},730),v=r.rooms.vault,h=r.hero;
  for(const id of ['hook','piker']){
    const e=tribunalActor(id,v.x-155,v.y,'vault');
    const before=h.hp=h.max;h.inv=0;h.knockX=0;h.x=v.x+145;h.y=v.y;
    r.enemy(e,.01);assert.ok(e.wind&&e.thrust);assert.equal(e.castRange,e.radius);
    assert.ok(e.reach>=300&&e.arc<.2);
    e.swing=.392;e.wind=0;
    assert.ok(attackCue(e,h,r.terrain).ready);
    h.y+=93;assert.equal(attackCue(e,h,r.terrain).ready,false);h.y-=93;
    r.enemy(e,.012);assert.ok(h.hp<before);
    assert.equal(h.knockX<0,id==='hook');
    const hp=h.hp;h.inv=0;e.swing=.392;
    const ray=r.terrain.ray;r.terrain.ray=()=>true;r.enemy(e,.012);r.terrain.ray=ray;
    assert.equal(h.hp,hp);
    r.sever(e,1);r.sever(e,2);e.stun=e.cd=0;
    r.enemy(e,.012);assert.ok(!e.wind);
  }
});
test('A thrust or cut opens the belly once, independently of severing and blunt injuries',()=>{
  for(const damageType of ['cut','pierce','blunt']){
    const r=Run.inquisitionStart(()=>{},787),v=r.rooms.vault,h=r.hero;
    const t=tribunalActor('tormentor',v.x,v.y,'vault');
    Object.assign(h,{x:v.x-145,y:v.y,dir:0,combo:2,
      strike:{style:damageType==='pierce'?'thrust':'edge',range:190,width:20,arc:1,damage:24,damageType}});
    r.foes=[t];r.attack(h);
    assert.equal(!!t.gutted,damageType!=='blunt');
    if(t.gutted){assert.ok(t.bleed>=6);assert.ok(t.speed<110);assert.equal(t.armor,10);}
    const speed=t.speed;r.attack(h);assert.equal(t.speed,speed);
  }
});
test('Form-specific attacks replace the warden volley. Bites heal and the sword leaves delayed flames',()=>{
  const r=Run.inquisitionStart(()=>{},582),v=r.rooms.vault,h=r.hero;
  for(const id of ['possessed','flayed','infernal']){
    const e=tribunalActor(id,v.x,v.y,'vault');
    h.hp=h.max;h.inv=0;h.x=v.x+116;h.y=v.y;
    e.hp-=200;e.attacks=2;
    const hp=e.hp;
    r.enemy(e,.01);assert.ok(e.wind>0);assert.ok(!e.salvo);
    assert.equal(e.bite,id==='flayed');
    e.swing=.39;e.wind=0;r.enemy(e,.012);
    assert.equal(e.hp>hp,id==='flayed');
    assert.equal(r.hazards.length>0,id==='infernal');
    if(r.hazards.length)assert.ok(r.hazards.every(f=>f.t===f.life&&f.t>.9));
  }
});
test('Old victory reports rebuild catalogue items locally. Reject wrong chapter, unknown IDs and inflating perk lists',()=>{
  const r=Run.inquisitionStart(()=>{},827);
  const saved=o=>({id:o.id,quality:o.rarity,rank:o.rank});
  const party=a=>({worn:Object.fromEntries(Object.entries(a.worn).map(([k,o])=>[k,saved(o)])),
    level:a.level,max:a.max,hp:a.hp,perks:[...a.perks],devotion:a.devotion,schoolPoints:a.schoolPoints,gifts:a.gifts});
  const report={game:'Black Sun',format:1,state:{chapter:2,seed:123,ended:true,hasKey:true,hero:party(r.hero),
    ally:party(r.ally),inventory:[{id:'pike',quality:2,rank:0,name:'untrusted',damage:99999}],
    found:[],visited:[],discovered:[],states:{court:{cleared:true}},previous:{visited:12,secrets:1},
    kills:28,parries:10,praise:124,potions:2,broken:{crate:5,barrel:9},pending:[],elapsed:518}};
  const s=report.state;
  const carry=()=>continueTemple(report,()=>{});
  const g=carry();
  assert.ok(g.imported&&g.practice);assert.equal(g.chapter,3);
  assert.equal(g.hero.worn.legs.rank,40);assert.ok(g.temper('back'));assert.equal(g.praise,114);
  assert.equal(g.hero.gear.back,'ravenWings');assert.equal(g.bag.length,1);
  assert.ok(g.bag[0].damage<999);assert.notEqual(g.bag[0].name,'untrusted');
  s.chapter=3;assert.throws(carry);s.chapter=2;s.inventory[0].id='__proto__';assert.throws(carry);
  s.inventory=[];s.hero.perks=Array(100).fill('ironBond');assert.throws(carry);
});
