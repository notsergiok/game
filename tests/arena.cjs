const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const src=['blessings','dungeon','items','terrain','world','run','arena','threats'].map(name=>
  fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8')).join('\n');
const {Run,ArenaRun,arenaPlan,arenaEnemy,scoreThreat,distance,angle,weaponStats}=vm.runInNewContext(src+
  '\n;({Run,ArenaRun,arenaPlan,arenaEnemy,scoreThreat,distance,angle,weaponStats})');
const idle={x:0,y:0};
const make=()=>new ArenaRun(()=>{},42);
test('Fifteen arena rosters have 3–4 waves each, one ranged enemy at most and unique final bosses',()=>{
  const sizes=new Set();
  for(let seed=0;seed<100;seed++)for(let level=1;level<=15;level++){
    const plan=arenaPlan(seed,level);
    assert.deepEqual(plan,arenaPlan(seed,level));
    assert.ok([3,4].includes(plan.length));sizes.add(plan.length);
    for(const wave of plan){
      assert.ok(wave.length>0&&wave.length<=3);
      assert.ok(wave.filter(k=>k==='nun'||k==='archer').length<=1);
      const boss=wave.find(k=>['warden','bishop','executioner'].includes(k));
      if(boss){assert.equal(level%5,0);assert.equal(wave,plan.at(-1));}
    }
    if(level%5===0)assert.deepEqual([...plan.at(-1)],[['warden','bishop','executioner'][level/5-1]]);
  }
  assert.equal(sizes.size,2);
});
test('The four walkable lifts announce a single untargetable rider. Later waves wait for survivors',()=>{
  const r=make(),a=r.arena;
  assert.ok(!r.nextLevel()&&!r.smith()&&!r.declineGift()&&!r.pray('grace'));
  assert.equal(r.area.lifts.length,4);
  for(const p of r.area.lifts){
    assert.ok(!r.terrain.hits(p.x,p.y,true,51));
    assert.ok(!r.terrain.ray(r.area,p,'walk',51));
  }
  const first=r.rider;
  assert.ok(distance(first,r.hero)>355);
  for(let t=0;t<60;t++)r.update(1/60,idle);
  assert.equal(r.foes.length,0);assert.equal(scoreThreat(r),null);
  r.worldStep(a.delay+.001);
  assert.equal(r.foes[0],first);assert.equal(r.rider,null);
  for(let i=0;i<100;i++)r.worldStep(.1);
  assert.equal(a.wave,1);
  r.hit(first,r.hero,1e5);r.update(.01,idle);
  assert.equal(a.wave,2);assert.equal(r.foes.length,0);
  r.worldStep(a.delay+.001);
  const next=r.rider;
  assert.ok(next&&r.foes.length===1&&distance(next,r.foes[0])>300);
  r.hit(r.foes[0],r.hero,1e5);r.update(.01,idle);
  assert.equal(a.wave,2);assert.equal(r.rider,next);
  r.worldStep(a.delay+.001);
  assert.equal(r.foes[0],next);assert.equal(a.wave,2);
});
test('Play through all lifts and breaks, reject duplicate rewards and keep campaign separate',()=>{
  const events=[],r=new ArenaRun((name,u)=>events.push([name,u.name]),181),a=r.arena;
  const prayers=[['spiral','longarms'],['ruin','horns'],['spiral','tentacles'],['solace','marble'],['ruin','cinders']];
  let gifts=0,lands=0;
  let naginata;
  for(let lv=1;lv<=15;lv++){
    assert.equal(a.level,lv);
    let wave=0;
    for(const lineup of a.plan){
      wave++;
      for(const id of lineup){
        const rider=r.rider;
        assert.equal(a.wave,wave);
        assert.equal(rider.order||rider.kind,id==='warden'?'boss':id);
        assert.equal(r.foes.length,0);
        if(rider.kind==='boss')assert.equal(scoreThreat(r).boss,rider);
        for(let i=0;i<240&&!r.foes.length;i++)r.update(1/60,idle);
        assert.equal(r.foes.length,1);assert.equal(r.foes[0],rider);
        if(rider.kind==='boss')assert.equal(scoreThreat(r).boss,rider);
        lands++;
        r.hit(rider,r.hero,1e6);r.update(.01,idle);
        assert.equal(r.kills,lands);
      }
    }
    assert.equal(a.phase,'rest');assert.equal(a.cleared,lv);
    assert.equal(r.ended,false);assert.equal(r.hasKey,false);assert.equal(r.drops.length,0);
    assert.ok(!r.nextLevel());
    let selected;
    while(r.pending.length)assert.ok(r.learn(r.offers()[0][0]));
    if(a.prize==='chest'){
      assert.ok(!r.takeChest(r.copyItem('hellfire')));
      selected=a.choices[0];assert.ok(r.takeChest(selected));assert.ok(r.bag.includes(selected));
      if(lv===1){naginata=selected;assert.ok(r.equip(selected));}
    }else if(a.prize==='altar'){
      const [god,id]=prayers[gifts++];
      a.god=god;assert.ok(!r.pray('invalid'));
      assert.ok(r.pray(id));
      assert.ok(!r.pray(id));
      if(id==='horns')assert.ok(weaponStats(r.hero,naginata).range>=337.5);
    }else{
      const money=r.praise;
      const gear=Object.values(r.hero.worn).filter(Boolean);
      const ranks=gear.map(i=>i.rank),bag=r.bag.map(i=>i.rank);
      assert.ok(r.smith());
      assert.equal(r.praise,money);
      assert.deepEqual(bag,r.bag.map(i=>i.rank));
      gear.forEach((item,i)=>assert.equal(item.rank,Math.min(5,ranks[i]+1)));
    }
    assert.ok(!r.smith()&&!r.takeChest(selected)&&!r.declineGift());
    assert.equal(r.rider,null);assert.ok(r.nextLevel());
  }
  assert.equal(a.phase,'complete');assert.equal(r.ended,true);assert.ok(!r.nextLevel());
  assert.equal(r.hero.level,10);assert.equal(r.ally.level,10);
  assert.equal(r.hero.gifts.length,5);
  assert.equal(events.filter(([k])=>k==='win').length,1);
  assert.equal(events.filter(([k])=>k==='arenaBreak').length,15);
  assert.equal(events.filter(([k])=>k==='key'||k==='clear').length,0);
  const fresh=new Run(()=>{},10);
  assert.ok(!fresh.arena&&!fresh.awake&&fresh.roomCount>1&&!fresh.hero.gifts.length);
});
test('The executioner locks her cleave direction. Blocking and a sidestep prevent damage',()=>{
  for(const move of ['wait','parry','sidestep']){
    const r=make(),h=r.hero;
    const e=arenaEnemy('executioner',15,{x:h.x-445,y:h.y});
    r.foes=[e];e.cd=0;
    r.enemy(e,.01);
    assert.ok(e.cleave&&e.wind>1&&!e.salvo&&!e.spin);
    const dir=e.dir;
    if(move==='sidestep')h.y+=155;
    if(move==='parry'){h.block=true;h.parry=.2;h.dir=angle(h,e);}
    for(let i=0;i<98;i++)r.enemy(e,1/60);
    assert.equal(e.dir,dir);assert.equal(r.shots.length,0);
    assert.equal(h.hp<h.max,move==='wait');assert.equal(r.parries,move==='parry'?1:0);
    r.sever(e,1);assert.ok(!e.cleave&&!e.swing&&!e.wind);
  }
});
test('Death cancels the arrival queue and a restart cannot inherit an old reward',()=>{
  const r=make(),e=r.rider;
  r.hit(r.hero,e,9999);assert.equal(r.ended,true);
  for(let i=0;i<240;i++)r.update(.05,idle);
  assert.equal(r.foes.length,0);assert.ok(!r.nextLevel());
  const next=make();
  assert.equal(next.arena.level,1);assert.ok(next.rider!==e&&!next.ended);
});
test('The first fighter in late groups leaves timed seals fixed on the floor, never on a boss wave',()=>{
  const r=make(),a=r.arena;
  a.level=11;a.plan=arenaPlan(r.seed,11);a.wave=0;r.beginWave();
  const e=r.rider,h=r.hero;
  assert.equal(e.brand,3);
  r.worldStep(a.delay+.01);
  assert.ok(!r.rider.brand);
  Object.assign(e,{x:h.x+450,y:h.y});
  r.enemy(e,.31);
  assert.equal(r.hazards.length,1);
  assert.equal(r.hazards[0].x,h.x);
  h.x-=158;
  r.bossFire(1.05);assert.equal(h.hp,h.max);
  for(let i=0;i<3;i++)r.enemy(e,.75);
  assert.equal(r.hazards.length,2);
  assert.ok(r.hazards.every(s=>s.x===h.x&&s.seal&&s.t>1));
  a.level=15;a.plan=arenaPlan(r.seed,15);a.wave=a.plan.length-1;r.beginWave();
  assert.ok(!r.rider.brand);
});
test('A break leaves deliberately discarded items on the floor and caps smithing at +5',()=>{
  const r=make(),a=r.arena;
  const old=r.copyItem('sabre'),found=r.copyItem('gothic');
  r.bag.push(old);r.drop(old);r.place(found,r.hero);
  r.ally.hp=0;r.ally.revive=5;r.potions=4;
  a.prize='smith';r.rider=null;r.intermission();
  assert.equal(r.ally.hp,r.ally.max);assert.equal(r.ally.revive,0);
  assert.equal(r.potions,4);
  assert.equal(r.drops.length,1);assert.equal(r.drops[0].item,old);
  assert.ok(r.bag.includes(found)&&!r.bag.includes(old));
  for(const item of Object.values(r.hero.worn))for(let i=0;i<5;i++)Object.assign(item,r.blessPreview(item));
  assert.ok(r.smith());assert.equal(r.praise,5);assert.ok(!r.smith());
  assert.equal(r.hero.worn.main.rank,5);
});
