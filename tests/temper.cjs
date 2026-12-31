const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const src=['blessings','dungeon','items','terrain','world','run'].map(name=>
  fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8')).join('\n');
const {Run,createActor,temperPreview,IRON_PARTS}=vm.runInNewContext(src+
  '\n;({Run,createActor,temperPreview,IRON_PARTS})');
function outfit(rank=40){
  const events=[],g=new Run((...args)=>events.push(args),77),h=g.hero;
  const core=g.copyItem('ironBriefs');
  g.praise=255;g.bag.push(core);
  assert.ok(g.equip(core));
  for(let i=0;i<rank;i++)assert.ok(g.bless(core));
  return {g,h,core,events};
}
const idle={x:0,y:0};
test('Three independent branches open only after the ninth seal. Closing a preview costs nothing',()=>{
  const {g,h,core}=outfit(39);
  assert.ok(!g.temper('off')&&!g.temper('main')&&!g.temper('back'));
  assert.ok(g.bless(core));assert.equal(g.praise,180);
  for(const slot of ['helm','legs','bogus','constructor'])assert.equal(g.temper(slot),false);
  for(let i=1;i<=3;i++)for(const slot of ['main','off','back']){
    const item=h.worn[slot],next=temperPreview(h,slot),cash=g.praise;
    assert.equal(next.temper,i);assert.equal(item.temper||0,i-1);
    assert.ok(g.temper(slot));assert.equal(g.praise,cash-10*i);
    assert.equal(h.worn[slot],item);assert.equal(item.temper,i);
    assert.equal(IRON_PARTS[item.id].temper,undefined);
    assert.equal(g.unequip(slot),false);assert.equal(g.blessCost(item),null);
  }
  assert.equal(g.praise,0);assert.equal(h.gear.back,'ravenWings');
  g.praise=999;assert.ok(!g.temper('back'));assert.equal(g.praise,999);
  g.hasKey=true;assert.ok(g.enterTemple());
  assert.equal(g.hero.worn.main.temper,3);assert.equal(g.hero.stats.range,260);
  assert.equal(g.hero.worn.back.wingDelay,0);
  assert.equal(g.hero.worn.off.spikeDamage,84);
});
test('Unaffordable or posthumous tempering never charges the player or removes gear',()=>{
  const {g,h}=outfit();
  g.praise=9;assert.equal(g.temper('off'),false);assert.equal(g.praise,9);
  g.praise=100;g.ended=true;
  assert.equal(g.temper('off'),false);assert.equal(g.praise,100);
  assert.equal(h.gear.spikes,0);
});
test('Every extension adds 24 to the live attack sector and honours cover',()=>{
  const {g,h}=outfit();
  for(let n=0;n<=3;n++){
    if(n)assert.ok(g.temper('main'));
    h.cd=h.chain=h.swing=0;h.energy=100;
    const aim={x:h.x+800,y:h.y};
    g.player(.01,{...idle,attack:true,aim});
    assert.equal(h.strike.range,188+n*24);
    const boundary={x:h.x+h.strike.range-1,y:h.y};
    const ray=g.terrain.ray;
    g.terrain.ray=()=>null;
    assert.ok(g.inStrike(h,boundary));
    assert.ok(!g.inStrike(h,{x:boundary.x+2,y:h.y}));
    g.terrain.ray=()=>true;
    assert.ok(!g.inStrike(h,boundary));
    g.terrain.ray=ray;
  }
});
test('Spikes rush through a line, severing once per foe. Walls, allies and invulnerable entities are safe',()=>{
  const {g,h,events}=outfit();assert.ok(g.temper('off'));
  const spawn=(x,y=0)=>createActor('brute',h.x+x,h.y+y);
  const a=spawn(68),b=spawn(142),behind=spawn(-26),side=spawn(120,49),wall=spawn(90),inv=spawn(100);
  inv.inv=1;
  g.foes=[a,b,behind,side,wall,inv];
  g.terrain.ray=(from,to)=>to===wall;
  g.player(.01,{x:1,y:0,dodge:true});
  for(let i=0;i<16;i++)g.player(.01,idle);
  assert.ok(h.x>b.x);
  for(const e of [a,b]){
    assert.equal(e.hp,e.max-44);assert.ok([1,2,4,8].includes(e.lost));
  }
  for(const e of [behind,side,wall,inv,g.ally]){assert.equal(e.hp,e.max);assert.equal(e.lost,0);}
  assert.equal(events.filter(([name])=>name==='sever').length,2);
});
test('A wing block preserves stamina and attacks. Rear shots use trajectory and front hits or fire bypass wings',()=>{
  const {g,h,events}=outfit(),archer=createActor('archer',h.x+100,h.y);
  const foe=createActor('guard',h.x-80,h.y);
  assert.ok(g.temper('back'));h.dir=0;h.swing=.1;
  g.hit(h,foe,30);assert.equal(h.hp,h.max);assert.equal(h.swing,.1);
  assert.equal(h.wingCD,4);assert.equal(h.energy,100);assert.equal(h.inv,0);
  g.hit(h,foe,30);assert.ok(h.hp<h.max);assert.equal(h.swing,0);
  h.inv=0;h.hp=h.max;
  assert.ok(g.temper('back'));assert.equal(h.wingCD,2);
  g.player(2,idle);assert.equal(h.wingCD,0);assert.equal(h.wingGuard,0);
  g.hit(h,archer,50,0,'arrow',0);
  assert.equal(h.hp,h.max);assert.equal(h.wingCD,2);
  assert.ok(g.temper('back'));assert.equal(h.wingCD,0);
  for(let i=0;i<3;i++)g.hit(h,foe,40);
  assert.equal(events.filter(([name])=>name==='wingGuard').length,5);
  assert.equal(h.hp,h.max);
  g.hit(h,archer,50,0,'arrow',Math.PI);assert.ok(h.hp<h.max);
  h.inv=0;h.hp=h.max;g.hit(h,foe,40,0,'fire');assert.ok(h.hp<h.max);
});
