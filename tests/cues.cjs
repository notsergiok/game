const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const code=['blessings','dungeon','items','terrain','world','run','arena'].map(n=>
  fs.readFileSync(require.resolve('../'+n+'.js'),'utf8')).join('\n');
const {Run,attackCue,createActor,parryTime,enemySwingTime,nextWeapon}=
  vm.runInNewContext(code+';({Run,attackCue,createActor,parryTime,enemySwingTime,nextWeapon})');
const idle={x:0,y:0};
function scene(kind='guard'){
  const r=new Run(()=>{},1),h=r.hero,e=createActor(kind,h.x+86,h.y);
  r.awake=true;r.foes=[e];r.ally.hp=0;r.ally.revive=9;
  e.home='cell';e.alert=true;e.dir=Math.PI;e.reach=151;e.prep=.71;
  const cue=()=>attackCue(e,h,r.terrain);
  return {r,h,e,cue};
}

test('The first shield cue leads to a real parry for each loadout and attack speed',()=>{
  for(const kind of ['guard','boss'])for(const rate of [1,.74]){
    for(const long of [false,true])for(const round of [false,true]){
      const {r,h,e,cue}=scene(kind);
      if(round){const shield=r.copyItem('buckler');r.bag.push(shield);r.equip(shield);}
      if(long)h.gifts.push('longarms');
      e.wind=.71;e.attackRate=rate;
      let progress=-1;
      const step=1/90;
      for(let i=0;i<220;i++){
        const signal=cue();
        assert.ok(signal&&signal.progress>=progress);
        progress=signal.progress;
        if(signal.ready)break;
        assert.ok(signal.until>parryTime(h));
        r.enemy(e,step);
      }
      assert.ok(cue().ready);
      assert.ok(Math.abs(cue().until-parryTime(h))<step*1.03);
      r.player(step,{...idle,guard:true,aim:e});
      for(let i=0;i<60&&e.swing<.4;i++){
        r.enemy(e,step);
        h.parry=Math.max(0,h.parry-step);
      }
      assert.equal(r.parries,1);assert.equal(h.hp,h.max);
      assert.equal(e.recoil,1);assert.equal(cue(),null);
      for(let i=0;i<23;i++)r.update(step,idle);
      assert.equal(e.recoil,0);
    }
  }
});

test('A shield requires a reachable melee strike, clear sight, and an available guard',()=>{
  const {e,h,cue}=scene();
  e.swing=.4-.1/enemySwingTime(e);
  assert.ok(cue().ready);
  e.dir=0;assert.ok(!cue().ready);
  e.spin=true;assert.ok(cue().ready);
  e.reach=30;assert.ok(!cue().ready);
  e.reach=151;assert.ok(!attackCue(e,h,{ray:()=>true}).ready);
  e.salvo=true;assert.ok(cue().ranged&&!cue().ready);e.salvo=false;
  h.guardCD=.18;assert.ok(!cue().ready);
  h.block=true;h.parry=.14;assert.ok(cue().ready);
  h.parry=.04;assert.ok(!cue().ready);
  e.stun=.07;assert.equal(cue(),null);
  const archer=scene('archer');archer.e.swing=.32;
  assert.ok(archer.cue().ranged&&!archer.cue().ready);
  archer.e.attackStyle='onehand';assert.ok(archer.cue().ready);
});

test('The HUD predicts the striking hand of a dual sequence and resets after a pause',()=>{
  const {r,h,e}=scene();
  const left=r.copyItem('rapier');r.bag.push(left);assert.ok(r.equip(left,'off'));
  for(const item of [h.worn.main,left,h.worn.main]){
    assert.equal(nextWeapon(h),item);
    r.player(.01,{...idle,attack:true,aim:e});
    assert.equal(h.strike.id,item.id);
    h.swing=h.cd=0;
  }
  h.chain=0;h.combo=0;assert.equal(nextWeapon(h),h.worn.main);
});
