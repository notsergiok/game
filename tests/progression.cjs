const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const src = ['blessings','dungeon','items','terrain','world','run'].map(name=>
  fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8')).join('\n');
const {Run,createActor,CATALOG,ISO,MUTATIONS,math}=vm.runInNewContext(src+
  '\n;({Run,createActor,CATALOG,ISO,MUTATIONS,math:Math})');
const idle={x:0,y:0};
const dt=1/90;
function wield(game,id,grade){
  const w=game.copyItem(id,grade);
  game.bag.push(w);assert.ok(game.equip(w));return w;
}
function strike(game,id,grade){
  const h=game.hero, weapon=wield(game,id,grade);
  h.energy=100;h.cd=h.chain=h.swing=h.break=0;
  game.player(dt,{...idle,attack:true,aim:{x:h.x+100,y:h.y}});
  return weapon;
}
test('Every crate and barrel pays out once and the first crate teaches thrusts',()=>{
  const game=new Run(()=>{},22);
  for(const kind of ['crate','barrel']){
    const props=game.terrain.props.filter(p=>p.kind===kind);
    assert.ok(props.length>=16);
    for(const [i,p] of props.entries()){
      const n=game.drops.length;
      assert.ok(game.smash(p));assert.ok(!game.smash(p));
      assert.equal(game.drops.length,n+1);
      const item=game.drops.at(-1).item;
      assert.ok(!item.ally&&CATALOG[item.id]);
      if(kind==='crate'&&!i)assert.ok(['pike','trident'].includes(item.id));
    }
  }
  assert.equal(new Set(game.drops.map(d=>d.item.uid)).size,game.drops.length);
});

test('Salvage respects ownership. The same item can never be cashed in twice',()=>{
  const game=new Run(()=>{},13),club=game.hero.worn.main;
  assert.equal(game.praise,0);
  assert.ok(!game.recycle(club)&&!game.bless(club));
  const other=game.copyItem('sabre',2);
  assert.ok(!game.recycle(other));
  game.bag.push(other);
  assert.ok(game.recycle(other));
  assert.equal(game.praise,4);
  assert.ok(!game.recycle(other)&&!game.bless(other));
  assert.ok(!game.bless(game.ally.worn.main));
  assert.equal(game.praise,4);
  assert.equal(new Run(()=>{},13).praise,0);
});

test('Blessing previews keep UID, never spend praise, and match the actual item in either slot',()=>{
  const game=new Run(()=>{},1),h=game.hero;
  const club=h.worn.main,serial=club.uid,copy=game.copyItem('club');
  game.bag.push(copy);game.praise=32;
  assert.ok(game.bless(copy));
  assert.equal(copy.rank,1);assert.equal(club.rank,0);
  let cost=0;
  for(let i=1;i<=5;i++){
    const expected=game.blessPreview(club),price=game.blessCost(club);
    const before={...h.stats};
    assert.equal(game.praise,30-cost);
    cost+=price;assert.equal(expected.rank,i);assert.equal(club.rank,i-1);
    assert.equal(h.worn.main,club);assert.equal(expected.uid,serial);
    assert.ok(game.bless(club));assert.deepEqual(expected,club);
    assert.ok(h.stats.damage>before.damage&&h.stats.interval<before.interval);
    assert.ok(h.stats.armor>before.armor&&h.stats.block<before.block);
    if(i===4)assert.ok(club.effect&&club.rarity===2);
  }
  assert.equal(cost,30);assert.equal(game.praise,0);assert.equal(club.rarity,3);
  assert.equal(game.blessCost(club),null);assert.equal(game.blessPreview(club),null);
  game.praise=100;assert.ok(!game.bless(club));
  assert.equal(game.praise,100);assert.equal(CATALOG.club.rank,0);
  assert.ok(game.unequip('main'));assert.ok(game.drop(club));
  assert.ok(!game.bless(club));const loot=game.drops.at(-1);
  game.hero.x=loot.x;game.hero.y=loot.y;assert.ok(game.collect(loot));
  assert.equal(game.bag.at(-1).rank,5);assert.equal(copy.rank,1);
});

test('Four grades change speed and damage. Magic items and legendary items carry powers',()=>{
  const game=new Run(()=>{},6);
  for(const base of Object.values(CATALOG)){
    const grades=[0,1,2,3].map(q=>game.copyItem(base.id,q));
    for(let i=1;i<4;i++){
      const lo=grades[i-1],hi=grades[i];
      if(hi.weapon){
        assert.ok(hi.damage>lo.damage&&hi.interval<lo.interval,hi.id);
        if(hi.damageType==='blunt'||['rapier','sabre'].includes(hi.id))
          assert.ok(hi.guard>lo.guard&&hi.armor>lo.armor);
      }
      if(i>=2)assert.ok(hi.effect&&hi.effectText&&hi.power>0,hi.id);
    }
  }
});

test('Thrusts hit a straight strip with the right range. Armour affects an edge but not the point',()=>{
  const game=new Run(()=>{},1),h=game.hero;
  const target=(x,y)=>createActor('brute',h.x+x,h.y+y*ISO);
  const mid=target(110,0),side=target(120,88),tip=target(283,0),beyond=target(340,0);
  const pike=strike(game,'pike');game.foes=[mid,side,tip,beyond];
  game.attack(h);
  assert.equal(mid.max-mid.hp,pike.damage);
  assert.equal(side.hp,side.max);
  assert.equal(tip.max-tip.hp,Math.round(pike.damage*1.4));
  assert.equal(beyond.hp,beyond.max);
  const edge=strike(game,'broadsword');
  game.attack(h);assert.equal(side.max-side.hp,Math.round(edge.damage*(1-side.armor/100)));
  assert.ok(side.bleed);
  h.perks.add('reach');strike(game,'trident');
  assert.equal(h.strike.width,32);assert.ok(game.inStrike(h,target(135,57)));
});

test('Blunt trauma rolls affect attack frequency, gait, stun and aim',()=>{
  const game=new Run(()=>{},1),h=game.hero;
  const original=math.random;
  try{
    for(const [i,tag] of ['fatigue','slow','stun','dazed',null].entries()){
      const foe=createActor('guard',h.x+100,h.y);game.foes=[foe];
      const rolls=[tag ? .1 : .9,(i+.5)/4];math.random=()=>rolls.shift()??.65;
      strike(game,'club');game.attack(h);
      if(tag)assert.ok(foe[tag]>0,tag);
      else assert.ok(!foe.stun&&!foe.dazed&&!foe.slow&&!foe.fatigue);
      if(tag==='dazed'){const dir=foe.dir;game.enemy(foe,dt);assert.notEqual(foe.dir,dir);}
    }
  }finally{math.random=original;}
});

test('Bleeding, burning and poisoning tick after contact without restarting on each hit',()=>{
  for(const [id,tick] of [['broadsword','bleed'],['sabre','burn'],['katana','toxin']]){
    const events=[];
    const game=new Run(name=>events.push(name),2),h=game.hero;
    const foe=createActor('boss',h.x+90,h.y);game.foes=[foe];
    strike(game,id,2);game.attack(h);foe.stun=8;
    for(let n=0;n<100;n++){
      game.enemy(foe,dt);
      if(n===44)game.attack(h);
    }
    assert.ok(events.includes(tick),id);
  }
});

test('First visits and kills grow awakened schools. The Friend mirrors the progression, without sharing gifts',()=>{
  const game=new Run(()=>{},42),h=game.hero;
  game.pending=[2];
  assert.ok(game.learn(game.offers().find(row=>['heart','riposte','armor'].includes(row[0]))[0]));
  const keys=Object.keys(game.rooms).filter(k=>k!=='cell');
  game.visit(keys[0]);game.visit('cell');game.visit(keys[0]);
  assert.equal(h.schoolPoints.solace,1);assert.equal(h.devotion.solace,1);
  for(const k of keys.slice(1))game.visit(k);
  for(const e of game.foes)game.hit(e,h,9000);
  assert.equal(h.devotion.solace,16);
  const altar=game.points.find(p=>p.room==='solace'&&p.action==='shrine');
  game.visit('solace');h.x=altar.x;h.y=altar.y+76;
  assert.ok(game.pray('grace'));assert.equal(h.devotion.solace,19);
  assert.equal(game.ally.gear.devotion.solace,19);
  assert.equal(game.ally.gear.gifts.length,0);
  assert.equal(h.devotion.spiral+h.devotion.ruin,0);
  for(const list of Object.values(MUTATIONS))assert.equal(new Set(list).size,30);
});

test('Dual wielding keeps reach, effects and damage type tied to the striking hand',()=>{
  const game=new Run(()=>{},1),h=game.hero;
  wield(game,'sabre',2);
  const blade=game.copyItem('rapier',3);
  game.bag.push(blade);assert.ok(game.equip(blade,'off'));
  const foe=createActor('boss',h.x+100,h.y);game.foes=[foe];
  const swing=()=>{
    game.player(dt,{...idle,attack:true,aim:foe});
    game.attack(h);
    h.cd=h.swing=0;
    return h.strike;
  };
  const main=swing();
  assert.equal(main.damageType,'cut');assert.ok(foe.bleed&&foe.burn&&!foe.venom);
  foe.bleed=foe.burn=0;
  const off=swing();
  assert.equal(off.width,13);assert.equal(off.range,blade.range);
  assert.equal(off.damageType,'pierce');assert.ok(foe.venom&&!foe.bleed&&!foe.burn);
  assert.equal(swing().id,'sabre');
});

test('Defensive enchantments trigger on contact, parry, dash and kill',()=>{
  const game=new Run(()=>{},1),h=game.hero;
  const shield=wield(game,'buckler',2),chest=wield(game,'hide',2);
  const boots=wield(game,'boots',2),gloves=wield(game,'mitts',2);
  const foe=game.foes.find(e=>e.home==='cell');
  foe.x=h.x+100;foe.y=h.y;h.dir=0;
  game.hit(h,foe,30);
  assert.equal(foe.hp,foe.max-chest.power);
  const hp=h.hp;
  h.inv=0;h.block=true;h.parry=.18;
  game.hit(h,foe,30);
  assert.equal(h.hp,hp+shield.power);
  game.player(dt,{...idle,dodge:true});
  assert.equal(h.energy,100-22+boots.power);
  const second=game.foes.find(e=>e.home!==foe.home);
  const before=h.hp;
  game.hit(second,h,9999);
  const cleared=game.states[second.home].cleared;
  assert.equal(h.hp,Math.min(h.max,before+gloves.power+(cleared?10:0)));
});

test('Lightning jumps to another target or falls back to the original target',()=>{
  const game=new Run(()=>{},1),h=game.hero,w=game.copyItem('club',3);
  const a=createActor('brute',h.x+100,h.y),b=createActor('guard',h.x+120,h.y);
  game.foes=[a,b];game.enchant(h,a,w);
  assert.equal(a.hp,a.max);assert.equal(b.hp,b.max-w.power);
  game.foes=[a];game.enchant(h,a,w);
  assert.equal(a.hp,a.max-Math.ceil(w.power/2));
});
