const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const src=['blessings','dungeon','items','terrain','world','run','arena'].map(name=>
  fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8')).join('\n');
const {Run,ArenaRun,createActor,IRON_TALENTS,IRON_STAGES,prayerChoices,parryTime,swingCost}=
  vm.runInNewContext(src+'\n;({Run,ArenaRun,createActor,IRON_TALENTS,IRON_STAGES,prayerChoices,parryTime,swingCost})');
const make=()=>new Run(()=>{},77);
function equip(game,id,slot){
  const item=game.copyItem(id);
  game.bag.push(item);assert.ok(game.equip(item,slot));return item;
}
function advance(g,to){
  const core=g.hero.worn.legs;
  while(core.rank<to){
    const rank=core.rank;
    assert.ok(g.bless(core));assert.equal(core.rank,rank+1);
  }
}
function target(g,x=75){
  const h=g.hero,e=createActor('brute',h.x+x,h.y);
  e.hp=e.max=2000;e.home='cell';e.armor=0;g.foes=[e];return e;
}
test('Only the first enemy drops the relic. Picking it up leaves the original game and worship intact',()=>{
  for(const g of [make(),Run.templeStart(()=>{},1),new ArenaRun(()=>{},12)]){
    const initial=g.hero.worn.legs;
    for(let i=0;i<2;i++)g.hit(target(g),g.hero,5000);
    const drops=g.drops.filter(d=>d.item.iron);
    assert.equal(drops.length,1);const [loot]=drops;
    g.hero.x=loot.x;g.hero.y=loot.y;assert.ok(g.collect(loot));
    assert.equal(g.hero.worn.legs,initial);
    g.praise=100;assert.equal(g.bless(loot.item),false);assert.equal(g.recycle(loot.item),false);
    g.recycleAll();assert.ok(g.bag.includes(loot.item));
    assert.ok(prayerChoices(g.hero,'solace').length);
    assert.ok(g.offers().length);assert.ok(g.offers().every(([id])=>!id.startsWith('iron')));
    assert.ok(g.equip(loot.item));const before=g.praise;
    g.hit(target(g),g.ally,5000);assert.equal(g.praise,before+1);
  }
});
test('Binding removes mutations and training, restores spent points and preserves well health and companion perks',()=>{
  const g=make(),h=g.hero,base=h.max;
  h.max+=20;h.level=5;g.pending=[2,3,4,5];g.talentChoices=[['heart']];g.learn('heart');
  g.ally.perks.add('pace');g.receiveGift('ruin','horns');g.receiveGift('ruin','bloodbond');
  g.receiveGift('spiral','longarms');g.receiveGift('spiral','tentacles');g.receiveGift('solace','grace');
  const main=equip(g,'naginata'),off=equip(g,'claymore','off');
  const item=g.copyItem('ironBriefs');g.bag.push(item);const before=h.hp;
  assert.equal(g.preview(item).off,null);
  assert.equal(h.worn.off,off);assert.equal(h.gifts.length,5);
  assert.ok(g.equip(item));assert.equal(h.worn.main,main);assert.equal(h.worn.off,null);
  assert.ok(h.gear.twoHanded);assert.ok(g.bag.includes(off));assert.ok(g.bag.some(i=>i.id==='rags'));
  assert.equal(h.max,base+20);assert.equal(h.hp,before);
  assert.equal(h.gifts.length,0);assert.equal(h.perks.size,0);
  assert.ok(g.ally.perks.has('pace'));assert.equal(g.pending.length,4);
  assert.equal(g.learn('heart'),false);assert.equal(g.learn('ironBreach'),false);
  assert.equal(g.offers().length,3);assert.ok(g.learn('ironGrip'));assert.ok(g.learn('ironEdge'));
  assert.equal(g.learn('ironGrip'),false);assert.equal(g.pending.length,2);
  assert.equal(h.stats.damage,Math.round(main.damage*1.25));assert.equal(swingCost(h),8);
  assert.equal(g.receiveGift('ruin','horns'),false);
  g.raiseSchool('solace',7);g.schoolExperience();
  assert.ok(Object.values(h.devotion).every(n=>n===0));
  assert.equal(g.ally.gear.devotion,h.devotion);
});
test('All nine pieces are sealed. Each replacement returns the original item and ignores individual blessings',()=>{
  const g=make(),h=g.hero;
  const old=['boots','hide','mitts','rusHelm','redCape','naginata'].map(id=>equip(g,id));
  const core=equip(g,'ironBriefs');g.praise=75;
  for(let rank=0;rank<=40;rank++){
    advance(g,rank);
    const parts=Object.values(h.worn).filter(i=>i?.iron);
    assert.equal(parts.length,1+Math.floor(rank/5));assert.equal(h.gear.ironRank,rank);
    for(const part of parts){
      assert.equal(g.unequip(part.slot),false);
      if(part!==core)assert.equal(g.blessCost(part),null);
      assert.equal(g.drop(part),false);
      assert.equal(g.recycle(part),false);
    }
    if(rank===35){
      assert.equal(g.equip(old.at(-1)),false);
      assert.equal(g.equip(old.at(-1),'off'),false);
      old.push(equip(g,'sabre'));
    }
  }
  assert.equal(g.praise,0);g.praise=100;assert.equal(g.bless(core),false);
  assert.equal(g.blessPreview(core),null);
  for(const obj of old)assert.equal(g.bag.filter(i=>i===obj).length,1);
  for(const s of IRON_STAGES)assert.equal(h.worn[s.slot].id,s.id);
  for(const item of g.bag)assert.equal(g.equip(item),false);
  const items=[...Object.values(h.worn),...g.bag];
  assert.equal(items.length,new Set(items.map(i=>i.uid)).size);
  assert.ok(g.hero.stats.damage>=90);
});
test('Seals survive chapter change. Neither fresh nor previously used shrines can offer gifts',()=>{
  const messages=[],g=new Run((...args)=>messages.push(args),22);
  g.states.ruin.gift='horns';g.receiveGift('ruin','horns');g.hero.level=3;
  const core=equip(g,'ironBriefs');g.praise=100;advance(g,25);assert.ok(g.learn('ironBond'));
  for(const chapter of [1,2]){
    assert.equal(g.chapter,chapter);assert.equal(g.hero.worn.legs,core);
    assert.equal(g.unequip('helm'),false);assert.equal(g.pending.length,1);
    assert.ok(g.hero.perks.has('ironBond'));assert.equal(g.hero.gifts.length,0);
    for(const pt of g.points.filter(p=>p.action==='shrine')){
      g.visit(pt.room);g.hero.x=pt.x;g.hero.y=pt.y;
      const before=g.states[pt.room].gift;
      assert.ok(g.examine(pt));assert.equal(messages.at(-1)[0],'hint');
      assert.equal(prayerChoices(g.hero,pt.room).length,0);assert.equal(g.pray('grace'),false);
      assert.equal(g.states[pt.room].gift,before);
    }
    if(chapter===1){g.hasKey=true;assert.ok(g.enterTemple());}
  }
});
test('Arena altars can be left without a reward. A smith advances a seal once and upgrades the displaced item',()=>{
  const g=new ArenaRun(()=>{},42),a=g.arena;
  const boots=equip(g,'boots'),core=equip(g,'ironBriefs');g.praise=50;advance(g,4);
  Object.assign(a,{phase:'rest',prize:'altar',god:'solace',claimed:false});
  assert.equal(g.pray('grace'),false);const before=g.praise;
  assert.ok(g.declineGift());assert.equal(g.praise,before);assert.ok(g.nextLevel());
  Object.assign(a,{phase:'rest',prize:'smith',claimed:false});assert.ok(g.smith());
  assert.equal(g.hero.worn.boots.id,'ironBoots');assert.equal(core.rank,5);
  assert.equal(boots.rank,1);assert.ok(g.bag.includes(boots));assert.equal(g.praise,before);
  assert.equal(g.smith(),false);assert.ok(g.nextLevel());
  advance(g,20);assert.equal(g.smithItems().filter(i=>i.iron).length,1);
});
test('Perfect guard, reflected arrows, counterattack, healing and the final seal are active in combat',()=>{
  const g=make(),h=g.hero;h.level=10;
  equip(g,'ironBriefs');g.praise=100;advance(g,40);
  for(const [id] of IRON_TALENTS)assert.ok(g.learn(id));
  assert.equal(g.pending.length,0);assert.equal(h.stats.block,6);assert.equal(parryTime(h),.32);
  const e=target(g);h.block=true;h.dir=0;h.parry=.2;h.hp-=60;g.ally.hp-=60;
  g.hit(h,e,20,0,'arrow',Math.PI);assert.equal(e.hp,e.max-52);
  assert.equal(h.hp,h.max-51);assert.equal(g.ally.hp,g.ally.max-51);
  g.player(.01,{x:0,y:0,attack:true,aim:e});assert.equal(h.strike.damage,h.worn.main.damage*1.25*3);
  h.combo=2;const other=createActor('guard',h.x-80,h.y);g.foes.push(other);
  g.attack(h);assert.equal(h.hp,h.max-39);assert.equal(other.hp,other.max-75);
  g.player(.01,{x:0,y:0,drink:true});assert.equal(g.ally.hp,g.ally.max-11);
});
test('Boots finish a dash, the cloak swallows only hostile arrows and the chest protects low health',()=>{
  const g=make(),h=g.hero;equip(g,'ironBriefs');g.praise=100;advance(g,30);
  const e=target(g);
  h.hp=60;const loss=Math.round(100*.75*(1-h.stats.armor/100));
  g.hit(h,e,100);assert.equal(h.hp,60-loss);
  h.ddir=0;h.dodge=.99;
  g.shots=[true,false].map(ally=>({ally,x:h.x+50,y:h.y}));
  g.player(.01,{x:0,y:0});
  assert.equal(g.shots.length,1);assert.ok(g.shots[0].ally);assert.equal(e.hp,e.max-24);
});
