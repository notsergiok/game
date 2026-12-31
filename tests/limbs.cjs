const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const source=['blessings','dungeon','items','terrain','world','run'].map(name=>
  fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8')).join('\n');
const {Run,createActor,distance,math}=vm.runInNewContext(source+
  '\n;({Run,createActor,distance,math:Math})');
const dt=1/90, idle={x:0,y:0};
function encounter(kind='brute',range=78){
  const events=[];
  const game=new Run((...args)=>events.push(args),1),h=game.hero;
  const e=createActor(kind,h.x+range,h.y);
  e.home='cell';e.dir=Math.PI;
  game.foes=[e];game.awake=true;
  game.ally.hp=0;game.ally.revive=99;
  const sword=game.copyItem('sabre',0);
  game.bag.push(sword);assert.ok(game.equip(sword));
  game.player(dt,{...idle,attack:true,aim:e});
  h.swing=0;
  return {game,h,e,events};
}
function rolls(values,action){
  const previous=math.random;
  math.random=()=>values.shift()??0;
  try{action();}finally{math.random=previous;}
}
test('Four surviving cuts remove four distinct limbs without awarding a kill',()=>{
  const {game,h,e,events}=encounter();
  rolls([],()=>{
    for(let i=0;i<5;i++)game.attack(h);
  });
  assert.equal(e.lost,15);assert.ok(e.hp>0);
  assert.equal(game.kills,0);assert.ok(!game.states.cell.cleared);
  const parts=events.filter(([id])=>id==='sever');
  assert.deepEqual(parts.map(row=>row[2]),[1,2,4,8]);
  assert.ok(parts.every(([,target,,dir])=>target===e&&dir===0));
  assert.ok(!game.sever(h,1)&&!game.sever(game.ally,2));
  game.hit(e,h,999);
  assert.equal(game.kills,1);assert.ok(game.states.cell.cleared);
});
test('Only clean contacts qualify. Cut type, finishing swing and exposed side affect loss',()=>{
  const {game,h,e}=encounter();
  rolls([],()=>{
    e.wind=.5;game.attack(h); // front guard
    e.wind=0;e.inv=.5;game.attack(h);
    e.inv=0;game.hit(e,h,12,0,'burn');
    assert.equal(e.lost,0);
  });
  rolls([.20,.40],()=>{
    game.trySever(e,h,'pierce',false);
    game.trySever(e,h,'cut',false);
    assert.equal(e.lost,0);
  });
  rolls([.4],()=>game.trySever(e,h,'cut',true));
  assert.equal(e.lost,1);
  e.dir=1.5*Math.PI;
  rolls([.34,.5,.9],()=>game.trySever(e,h,'cut',false));
  assert.equal(e.lost,1|8); // flank, right leg
});
test('A strong hit improves the first wound roll. Three misses carry across opponents',()=>{
  const {game,h,e}=encounter();
  rolls([.27],()=>game.trySever(e,h,'pierce',false,e.max*.2));
  assert.equal(e.lost,1);
  const targets=Array.from({length:5},()=>createActor('guard',h.x+80,h.y));
  for(const target of targets){
    target.home='cell';target.dir=Math.PI;
    game.foes=[target];
    rolls([.99,.8,.9],()=>game.attack(h));
    assert.ok(target.hp>0&&target.hp<target.max);
  }
  assert.deepEqual(targets.map(a=>a.lost),[0,0,0,8,0]);
});
test('A killing blow is never downgraded to produce a sever, even after three misses',()=>{
  const {game,h,e,events}=encounter();
  rolls([.99,.99,.99],()=>{for(let i=0;i<3;i++)game.attack(h);});
  e.hp=1;
  game.attack(h);
  assert.equal(e.hp,0);
  assert.equal(game.kills,1);
  assert.ok(!events.some(([name])=>name==='sever'));
});
test('A real cell guard survives a club wound and begins a one-handed counterattack',()=>{
  const events=[];
  const game=new Run((...args)=>events.push(args),52),h=game.hero;
  const e=game.foes.find(a=>a.home==='cell');
  Object.assign(e,{x:h.x+120,y:h.y,dir:Math.PI});
  rolls(Array(100).fill(.08),()=>{
    game.update(dt,{...idle,attack:true,aim:e});
    for(let i=0;i<90&&!e.wind;i++)game.update(dt,idle);
  });
  assert.equal(h.worn.main.id,'club');
  assert.equal(e.lost,1);assert.ok(e.hp>0&&e.hp<e.max);
  assert.ok(e.wind>0&&e.attackStyle==='onehand');
  assert.ok(events.some(([name,a])=>name==='sever'&&a===e));
});
test('Only an explosive arrow can take the first limb, without spending melee progress',()=>{
  const {game,h,e}=encounter();
  const a=game.ally;
  Object.assign(a,{x:e.x-40,y:e.y,hp:a.max});
  const fire=()=>{game.shoot(a,0,8);game.arrows(dt);};
  rolls([],()=>{
    fire();assert.equal(e.lost,0);
    a.perks.add('blast');
    fire();assert.equal(e.lost,1);
    fire();assert.equal(e.lost,1);
  });
  assert.ok(!h.woundMisses);
});
test('A disarmed archer cancels the draw and closes to land a dagger strike with the surviving arm',()=>{
  const {game,h,e}=encounter('archer',212);
  for(let i=0;i<120&&e.swing<.2;i++)game.update(dt,idle);
  assert.ok(e.swing>=.2&&e.swing<.4);
  assert.ok(game.sever(e,2));
  assert.equal(e.swing+e.wind,0);
  assert.equal(e.attackStyle,'onehand');
  for(let i=0;i<450&&h.hp===h.max;i++){
    game.update(dt,idle);
    assert.equal(game.shots.length,0);
  }
  assert.equal(e.combo,1);
  assert.ok(e.reach<120&&distance(h,e)<e.reach+h.r);
  assert.equal(h.max-h.hp,Math.round(e.damage*.85));
});
test('A hop peaks in mid-air and lands at rest. Crawling slows down further',()=>{
  const {game}=encounter();
  const speed=[];
  for(const mask of [0,4,12,15]){
    const e=createActor('guard',0,0);
    e.lost=mask;
    let midair=0,touchdown=0;
    for(let i=0;i<360;i++){
      game.move(e,0,e.speed,dt);
      assert.ok(e.hopPhase>=0&&e.hopPhase<2*Math.PI);
      if(Math.abs(e.hopPhase-Math.PI)<.15)midair=e.vx;
      if(e.hopPhase<.15)touchdown=e.vx;
    }
    if(mask===4)assert.ok(midair>touchdown*3);
    speed.push(e.x/4);
    for(let j=0;j<35;j++)game.move(e,0,0,dt);
    assert.equal(e.hopPhase,0);
  }
  assert.ok(speed[0]>speed[1]&&speed[1]>speed[2]&&speed[2]>speed[3]&&speed[3]>0);
});
test('Without arms a fighter alternates kicks and headbutts. Loss of a supporting leg rules out kicking',()=>{
  const {game,e,h}=encounter('guard');
  game.sever(e,1);game.sever(e,2);
  function attack(style){
    e.stun=e.cd=h.inv=0;
    const before=h.hp;
    game.enemy(e,dt);
    assert.equal(e.attackStyle,style);
    assert.ok(e.wind>0&&!game.braced(e,h));
    for(let j=0;j<200&&(e.wind||e.swing);j++)game.enemy(e,dt);
    assert.equal(before-h.hp,Math.round(e.damage*(style==='kick'?.68:.55)));
  }
  attack('kick');const side=e.kickSide;
  attack('headbutt');attack('kick');
  assert.equal(e.kickSide,-side);
  game.sever(e,4);
  attack('headbutt');attack('headbutt');
});
test('Unarmed strikes lock a narrower angle, can be sidestepped and can still be parried',()=>{
  const {game,e,h,events}=encounter('guard');
  game.sever(e,1);game.sever(e,2);e.stun=0;
  game.enemy(e,dt);
  assert.ok(e.arc<1&&e.wind>0);
  h.x=e.x-42;h.y=e.y+39; // same range, outside the locked kick arc
  for(let i=0;i<180&&(e.wind||e.swing);i++)game.enemy(e,dt);
  assert.ok(events.some(([name])=>name==='kick'));
  assert.equal(h.hp,h.max);
  h.x=e.x-78;h.y=e.y;h.dir=0;h.block=true;h.parry=.2;
  e.cd=0;
  for(let i=0;i<180&&!game.parries;i++)game.enemy(e,dt);
  assert.ok(events.some(([name])=>name==='headbutt'));
  assert.equal(game.parries,1);assert.equal(h.hp,h.max);
});
test('Every enemy class can still reach the contact frame in every limb state',()=>{
  const {game,h}=encounter();
  for(const kind of ['guard','brute','archer','boss'])for(let lost=0;lost<16;lost++){
    const e=createActor(kind,h.x+78,h.y);
    game.foes=[e];game.shots.length=0;h.hp=h.max;h.inv=0;
    for(const bit of [1,2,4,8])if(bit&lost)game.sever(e,bit);
    e.stun=0;
    game.enemy(e,dt);
    assert.ok(e.wind>0);
    for(let frame=0;frame<180&&e.swing<.4;frame++){
      assert.equal(h.hp,h.max);assert.equal(game.shots.length,0);
      game.enemy(e,dt);
    }
    if(kind==='archer'&&!(lost&3))assert.equal(game.shots.length,1);
    else assert.ok(h.hp<h.max,kind+' mask '+lost);
  }
});
test('Boss losses unlock in stages. The bishop can chant seals even after losing both arms',()=>{
  const game=Run.templeStart(()=>{},1),h=game.hero;
  const e=game.foes.find(a=>a.order==='bishop');
  rolls([],()=>{
    for(const [fraction,mask] of [[1,0],[.8,1],[.7,1],[.56,3],[.33,7],[.14,15]]){
      e.hp=e.max*fraction;
      game.trySever(e,h,'cut',true);
      assert.equal(e.lost,mask);
    }
  });
  h.x=e.x+128;h.y=e.y;e.stun=e.sermon=0;
  game.enemy(e,dt);
  assert.ok(e.casting>0&&game.hazards.some(f=>f.seal));
  assert.ok(!e.spin&&!e.salvo);
});
