const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const src=['blessings','dungeon','items','terrain','world','run'].map(name=>
  fs.readFileSync(require.resolve('../'+name+'.js'),'utf8')).join('\n');
const {Run,createActor,weaponStats,parryTime}=vm.runInNewContext(src+
  '\n;({Run,createActor,weaponStats,parryTime})');
const dt=1/90;
function equip(r,id,slot,quality){
  const item=r.copyItem(id,quality);
  r.bag.push(item);assert.ok(r.equip(item,slot));
  return item;
}
function pray(r,id){
  const room=id==='horns'?'ruin':'spiral';
  const altar=r.points.find(p=>p.action==='shrine'&&p.room===room);
  Object.assign(r.hero,{x:altar.x,y:altar.y+70});
  r.worldStep(0);assert.ok(r.examine(altar));assert.ok(r.pray(id));
}
function swing(r,distance,chain=false){
  const h=r.hero,cell=r.rooms.cell;
  Object.assign(h,{x:cell.x,y:cell.y,swing:0,cd:0});
  if(!chain)h.chain=0;
  r.worldStep(0);
  const e=createActor('brute',h.x+distance,h.y);
  e.home='cell';r.foes=[e];
  const controls={x:0,y:0,aim:e};
  r.player(dt,{...controls,attack:true});
  assert.ok(h.swing);
  for(let n=0;h.swing<.4&&n<90;n++)r.player(dt,controls);
  assert.ok(h.swing>=.4);
  return e;
}
for(const gifts of [['longarms','horns'],['horns','longarms']]){
  test('Naginata contact and parry through both prayers: '+gifts.join(' then '),()=>{
    const r=new Run(()=>{},77),h=r.hero,blade=equip(r,'naginata');
    const normal=parryTime(h);
    for(const id of [null,...gifts]){
      if(id)pray(r,id);
      const irr=h.gifts.includes('longarms'),crown=h.gifts.includes('horns');
      const reach=irr?337.5:225,damage=blade.damage*(crown?1.4:1);
      const e=swing(r,322);
      assert.equal(h.strike.range,reach);
      assert.equal(h.strike.damage,damage);
      assert.equal(h.stats.range,Math.round(reach));
      assert.equal(parryTime(h),normal*(irr?.3:1));
      assert.equal(e.max-e.hp,irr?Math.round(damage*(1-e.armor/100)):0);
      assert.equal(h.gear.gifts.includes('longarms'),irr);
      assert.equal(h.gear.gifts.includes('horns'),crown);
      assert.equal(r.inStrike(h,{x:h.x+reach+.01,y:h.y}),false);
    }
    assert.equal(blade.range,225);
  });
}
test('A blessed offhand thrust, counter and finisher each use the attacking weapon',()=>{
  const r=new Run(()=>{},77);
  pray(r,'longarms');pray(r,'horns');
  r.hasKey=true;assert.ok(r.enterTemple());pray(r,'tentacles');
  const h=r.hero,main=equip(r,'naginata'),off=equip(r,'rapier','off',2);
  for(const talent of ['reach','haste']){
    r.pending.push(h.level+1);r.talentChoices=[[talent]];
    assert.ok(r.learn(talent));
  }
  r.praise=10;
  const preview=weaponStats(h,r.blessPreview(off));
  assert.ok(r.bless(off));
  assert.deepEqual(weaponStats(h,off),preview);
  const foe=createActor('brute',h.x+100,h.y);
  r.player(dt,{x:0,y:0,guard:true,aim:foe});r.hit(h,foe,10);
  assert.equal(r.parries,1);
  for(const [combo,weapon] of [main,off,main].entries()){
    const e=swing(r,200,combo>0),s=h.strike;
    assert.equal(h.combo,combo);
    for(const key of ['id','style','damageType','effect','power'])assert.equal(s[key],weapon[key]);
    assert.equal(s.range,weapon.range*1.875);
    assert.equal(s.damage,weapon.damage*(1.4*.55)*(combo===0?1.75:1));
    assert.equal(h.duration,weapon.interval*.76*.8*(combo===2?1.31:1));
    if(combo===1){
      assert.equal(s.width,13);assert.equal(e.venomPower,off.power);
      assert.equal(s.damage,preview.damage);assert.equal(h.duration,preview.interval);
    }else assert.ok(e.slow>=main.power);
  }
});
