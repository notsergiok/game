const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const src=['blessings','dungeon','items','terrain','world','run'].map(name=>
  fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8')).join('\n');
const {Run,DEITIES,ASCENSIONS,prayerChoices,ascent,createActor,weaponData}=vm.runInNewContext(src+
  '\n;({Run,DEITIES,ASCENSIONS,prayerChoices,ascent,createActor,weaponData})');
const idle={x:0,y:0};
function altar(r,k){
  const shrine=r.points.find(p=>p.action==='shrine'&&p.room===k);
  Object.assign(r.hero,{x:shrine.x,y:shrine.y+70});
  r.worldStep(0);assert.equal(r.map,k);assert.ok(r.examine(shrine));
}
function equip(r,id,slot){
  const i=r.copyItem(id);r.bag.push(i);assert.ok(r.equip(i,slot));return i;
}
function pledge(key,first,second){
  const r=new Run(()=>{},22);
  altar(r,key);assert.ok(r.pray(first));
  r.hasKey=true;assert.ok(r.enterTemple());
  altar(r,key);assert.ok(r.pray(second));
  Object.assign(r.hero,{x:r.rooms.cell.x,y:r.rooms.cell.y+62});
  r.worldStep(0);
  return r;
}
test('Six altars per campaign. Re-entering one chapter never consumes the next prayer',()=>{
  for(const n of [0,1]){
    const events=[];
    const r=new Run((tag,p,gift)=>{if(tag==='shrine')events.push(gift);},89);
    for(const [k,god] of Object.entries(DEITIES)){
      altar(r,k);
      assert.equal(events.at(-1),undefined);
      assert.ok(!r.pray(ASCENSIONS[god.gifts[n]]));
      assert.ok(r.pray(god.gifts[n]));
      altar(r,k);assert.equal(events.at(-1),god.gifts[n]);
      assert.ok(!r.pray(god.gifts[1-n]));
    }
    r.hasKey=true;r.enterTemple();
    assert.equal(r.hero.gifts.length,3);
    for(const [k,god] of Object.entries(DEITIES)){
      const first=god.gifts[n],next=ASCENSIONS[first];
      assert.equal(r.previous.states[k].gift,first);
      assert.equal(r.resolved(k),false);altar(r,k);
      assert.equal(events.at(-1),undefined);
      assert.deepEqual([...prayerChoices(r.hero,k)],[next,god.gifts[1-n]]);
      assert.ok(!r.pray(first));assert.ok(!r.pray(ASCENSIONS[god.gifts[1-n]]));
      assert.ok(r.pray(next));assert.ok(!r.pray(god.gifts[1-n]));
      altar(r,k);assert.equal(events.at(-1),next);
      assert.ok(r.resolved(k));
    }
    assert.equal(new Set(r.hero.gifts).size,6);
    assert.equal(r.ally.gear.gifts.length,0);
  }
  const both=pledge('spiral','longarms','blink');
  assert.deepEqual([...both.hero.gifts],['longarms','blink']);
  const late=new Run(()=>{},91);late.hasKey=true;late.enterTemple();
  altar(late,'spiral');assert.ok(!late.pray('tentacles'));assert.ok(late.pray('longarms'));
});
test('The optional Irr start always connects the entrance to his shrine and respects both grips',()=>{
  for(let seed=0;seed<12;seed++){
    const r=Run.templeStart(()=>{},seed,true);
    assert.ok(r.area.doors.spiral);
    const blade=r.bag[0],pole=r.hero.worn.main;
    assert.equal(r.preview(blade,'off'),null);
    assert.equal(r.hero.gear.twoHanded,true);
    altar(r,'spiral');assert.ok(r.pray('tentacles'));
    assert.equal(r.hero.gear.twoHanded,false);
    const preview=r.preview(blade,'off');
    assert.equal(preview.main,pole);assert.equal(preview.off,blade);
    assert.ok(r.equip(blade,'off'));
    assert.equal(r.hero.gear.offhand,'claymore');
    assert.equal(r.hero.stats.damage,Math.round(.55*(pole.damage*2+blade.damage)/3));
    assert.ok(r.bless(blade));assert.equal(r.hero.gear.twoHanded,false);
    for(const w of [pole,blade,pole]){
      const h=r.hero;h.swing=h.cd=0;
      r.player(.01,{...idle,attack:true});
      assert.equal(h.strike.id,w.id);
      assert.equal(h.strike.effect,w.effect);
      assert.equal(h.strike.damage,w.damage*.55);
      assert.equal(h.strike.range,w.range*1.5);
    }
    assert.ok(r.unequip('main'));assert.equal(r.hero.worn.main,blade);
    assert.equal(r.hero.worn.off,null);assert.ok(r.bag.includes(pole));
  }
});
test('Every pair of two-handed weapons and a shield swap keep item identities intact',()=>{
  const r=pledge('spiral','longarms','tentacles');
  const list=weaponData.filter(row=>row[2]===2);
  for(const [a] of list)for(const [b] of list){
    const x=equip(r,a),y=equip(r,b,'off');
    assert.equal(r.hero.worn.main,x);assert.equal(r.hero.worn.off,y);
    assert.equal(r.hero.gear.offhand,b);assert.equal(r.hero.gear.weapon,a);
    assert.ok(!r.bag.includes(x)&&!r.bag.includes(y)&&x.uid!==y.uid);
  }
  const main=r.hero.worn.main,off=r.hero.worn.off;
  equip(r,'buckler');
  assert.equal(r.hero.worn.main,main);assert.equal(r.hero.gear.shield,'round');
  assert.ok(r.bag.includes(off));assert.ok(!r.bag.includes(main));
});
test('Chorus heals both living allies. The mirror reflects one blow and recharges for ten seconds',()=>{
  const r=pledge('solace','grace','chorus'),h=r.hero,a=r.ally;
  h.hp-=8;a.hp-=8;h.energy=20;h.graceTick=.01;
  r.update(.02,idle);assert.equal(h.hp,h.max-4);assert.equal(a.hp,a.max-6);
  r.player(.1,idle);assert.ok(Math.abs(h.energy-21.8)<.001);
  const m=pledge('solace','marble','mirror'),e=m.foes[0];
  const hp=e.hp;m.hit(m.hero,e,31);
  assert.equal(m.hero.ward,10);assert.equal(e.hp,hp-62);
  assert.equal(m.hero.hp,m.hero.max);
});
test('Cinders cost extra stamina and ignite. Bloodbond heals both but reduces the health cap',()=>{
  for(const [first,second] of [['horns','cinders'],['claws','bloodbond']]){
    const r=pledge('ruin',first,second),h=r.hero,a=r.ally;
    const e=createActor('brute',h.x+80,h.y);e.home='cell';r.foes=[e];
    h.hp-=8;a.hp-=8;r.player(.01,{...idle,attack:true,aim:e});r.attack(h);
    if(second==='cinders'){
      assert.equal(h.energy,86);assert.ok(e.burn);assert.equal(e.firePower,12);
    }else{
      assert.equal(h.max,100);assert.equal(h.hp,96);assert.equal(a.hp,a.max-4);
    }
  }
});
test('Rift strikes at takeoff and landing. A late chaos dash only eats hostile arrows',()=>{
  const r=pledge('spiral','blink','rift'),h=r.hero;
  const e=createActor('brute',h.x+80,h.y);r.foes=[e];
  r.raiseSchool('spiral',30);r.shoot(e,Math.PI,12);r.shoot(r.ally,0,12);
  r.player(.01,{x:1,y:0,dodge:true});
  assert.equal(h.rolling,1.32);assert.equal(r.shots.length,1);assert.ok(r.shots[0].ally);
  assert.equal(e.hp,e.max-45);assert.ok(e.slow);
  for(let i=0;i<22;i++)r.player(.01,idle);
  assert.equal(e.hp,e.max-90);
});
test('Late abilities grow in four steps up to 30. Parry heals the party, a finisher hits bystanders',()=>{
  const r=new Run(()=>{},1),h=r.hero,a=r.ally;
  for(const school in DEITIES){
    r.raiseSchool(school,99);assert.equal(h.devotion[school],30);
    assert.equal(ascent(school,20),0);
    for(const stage of [21,24,27,30])assert.ok(ascent(school,stage)>ascent(school,stage-1));
  }
  const front=createActor('brute',h.x+80,h.y),back=createActor('brute',h.x-80,h.y);
  r.foes=[front,back];h.hp-=25;a.hp-=25;h.block=true;h.dir=0;h.parry=.1;
  r.hit(h,front,10);assert.equal(h.hp,h.max-10);assert.equal(a.hp,a.max-10);
  h.block=false;h.parry=0;h.chain=.5;h.combo=1;
  r.player(.01,{...idle,attack:true,aim:front});r.attack(h);
  assert.equal(back.hp,back.max-30);
});
