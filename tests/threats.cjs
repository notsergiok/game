const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const src=['blessings','dungeon','items','terrain','world','run','threats'].map(n=>
  fs.readFileSync(path.join(__dirname,'..',n+'.js'),'utf8')).join('\n');
const {Run,scoreThreat}=vm.runInNewContext(src+'\n;({Run,scoreThreat})');
function place(a,p,dx=0,dy=0){a.x=p.x+dx;a.y=p.y+dy;}
function enter(r,p){
  place(r.hero,p);place(r.ally,p);
  r.worldStep(0);
}
function encounter(r){
  const boss=r.foes.find(e=>e.kind==='boss');
  const arena=r.rooms.court;
  const gate=Object.values(arena.doors).find(d=>!d.exit);
  const x=Math.sign(gate.x-arena.x)*100,y=Math.sign(gate.y-arena.y)*62;
  const outside=n=>({x:gate.x+n*x,y:gate.y+n*y});
  return {boss,arena,gate,outside};
}
test('The starting guard becomes a threat only after input, in both chapters',()=>{
  const r=new Run(()=>{},13);
  for(const chapter of [1,2]){
    assert.equal(r.chapter,chapter);
    assert.equal(scoreThreat(r),null);
    r.update(.01,{x:1,y:0});
    assert.equal(scoreThreat(r).boss,null);
    r.hit(r.foes.find(e=>e.home==='cell'),r.hero,5000);
    assert.equal(scoreThreat(r),null);
    r.hasKey=true;
    if(chapter===1)assert.ok(r.enterTemple());
  }
});
test('Both bosses are announced at the inner gate, from either end of the dungeon graph',()=>{
  const starts=new Set();
  for(let seed=1;seed<=12;seed++)for(const temple of [false,true]){
    const r=new Run(()=>{},seed,temple);
    const {boss,arena,gate,outside}=encounter(r);
    r.awake=true;r.foes=[boss];
    const other=r.rooms[gate.to].doors.court;
    starts.add(gate.open);
    other.open=true;other.progress=1;
    enter(r,other);
    assert.equal(scoreThreat(r),null,'opening the far door alone does not start the fight');
    enter(r,outside(2));
    assert.equal(r.inHall,true);
    assert.equal(scoreThreat(r)?.boss,gate.open?boss:undefined);
    enter(r,outside(1));
    if(!gate.open){
      assert.ok(r.toggle(gate));assert.equal(gate.progress,0);
    }
    assert.equal(scoreThreat(r).boss,boss);
    r.worldStep(.52);
    enter(r,arena);
    assert.equal(scoreThreat(r).boss,boss);
    boss.hp=0;
    assert.equal(scoreThreat(r),null);
  }
  assert.equal(starts.size,2);
});
test('A chase follows the actors through a passage and ends behind a shut door',()=>{
  const r=new Run(()=>{},4),{gate,outside}=encounter(r);
  const e=r.foes.find(e=>e.home==='cell');
  e.alert=true;r.foes=[e];r.awake=true;
  place(e,outside(-1));enter(r,outside(1));
  assert.equal(scoreThreat(r),null);
  gate.open=true;gate.progress=1;
  assert.equal(scoreThreat(r).boss,null);
  place(e,outside(2));enter(r,outside(3));
  assert.equal(scoreThreat(r).boss,null);
  enter(r,r.rooms.cell);
  assert.equal(scoreThreat(r),null);
});
test('An approaching boss takes priority over an existing pursuit, even after leaving the arena',()=>{
  const r=new Run(()=>{},1),{boss,outside}=encounter(r);
  const e=r.foes.find(e=>e.home==='cell');
  r.foes=[e,boss];r.awake=true;
  boss.alert=e.alert=true;
  enter(r,outside(1));place(e,outside(2));place(boss,outside(3));
  assert.equal(scoreThreat(r).boss,boss);
  boss.hp=0;
  assert.equal(scoreThreat(r).boss,null);
  r.ended=true;
  assert.equal(scoreThreat(r),null);
});
test('The companion can engage first. Remote fights and old alert flags stay quiet',()=>{
  const r=new Run(()=>{},1),e=r.foes.find(e=>e.home==='cell');
  r.foes=[e];r.awake=true;
  const a=r.rooms.court;
  place(r.hero,a,-400,248);place(r.ally,a,-100,62);place(e,a,300,-186);
  assert.equal(scoreThreat(r).boss,null);
  r.ally.hp=0;assert.equal(scoreThreat(r),null);
  r.ally.hp=3;place(r.hero,r.rooms.cell);e.alert=true;
  assert.equal(scoreThreat(r),null);
});
test('Hostile arrows and live seals can outlast their caster. Stray or allied shots do not count',()=>{
  const r=new Run(()=>{},1),source=r.foes[0];
  r.foes=[];r.awake=true;r.ally.hp=0;
  place(source,r.hero,190);
  r.shoot(source,Math.PI,12);
  assert.equal(scoreThreat(r).boss,null);
  r.shots[0].dir=0;
  assert.equal(scoreThreat(r),null);
  r.shots[0].ally=true;r.shots[0].dir=Math.PI;
  assert.equal(scoreThreat(r),null);
  const f={x:r.hero.x,y:r.hero.y,t:.4,r:119,seal:true};
  r.hazards.push(f);
  assert.equal(scoreThreat(r).boss,null);
  f.t=0;
  assert.equal(scoreThreat(r),null);
  f.t=1;place(f,r.rooms.court);
  assert.equal(scoreThreat(r),null);
});
test('Scoring an idle room or local pursuit does not raycast the whole floor',()=>{
  const r=new Run(()=>{},44);r.awake=true;
  const ray=r.terrain.ray.bind(r.terrain);
  let count=0;r.terrain.ray=(...args)=>{count++;return ray(...args);};
  const guard=r.foes.find(e=>e.home==='cell');guard.alert=true;
  assert.equal(scoreThreat(r).boss,null);assert.equal(count,0);
  guard.hp=0;
  assert.equal(scoreThreat(r),null);assert.equal(count,0);
});
