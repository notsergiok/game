// Run with Node.js. Keep checks independent from the DOM and audio devices.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const src = fs.readFileSync(path.join(__dirname, '../run.js'), 'utf8');
const { Run, createActor, distance, ISO } = vm.runInNewContext(src + '\n;({Run,createActor,distance,ISO})');
const dt = 1 / 90;
const idle = {x: 0, y: 0};
const simulate = (run, seconds, control = idle) => {
  for (let i=0; i<Math.round(seconds/dt); i++) run.update(dt,control);
};

test('No ambush before the first input, projected diagonal and straight speeds agree', () => {
  const starts = [];
  for(const [x,y] of [[0,1],[1,0],[1,1]]){
    const game = new Run(()=>{});
    const origin = {...game.hero};
    simulate(game, 6);
    assert.equal(game.elapsed,0);
    assert.equal(game.foes.length,3);
    simulate(game,.25,{x,y});
    starts.push(distance(origin, game.hero));
  }
  assert.ok(starts[0]>65);
  assert.ok(Math.max(...starts)-Math.min(...starts)<.001);
  assert.ok(ISO<1);
});

test('All four rooms constrain movement at gates and corners', () => {
  const game = new Run(()=>{});
  for(let i=0;i<4;i++){
    if(i)game.room();
    for(let x=-100; x<1900; x+=17){
      for(const y of [-200,1200]){
        Object.assign(game.hero,{x,y});
        game.constrain(game.hero);
        assert.ok(game.hero.x>0 && game.hero.x<1600);
        assert.ok(game.hero.y>=240 && game.hero.y<850);
      }
    }
  }
});

test('A timed block stuns, a held block costs energy, rear hits bypass both', () => {
  const game=new Run(()=>{}), h=game.hero, e=game.foes[0];
  e.x=h.x+100;e.y=h.y;
  game.player(dt,{...idle,guard:true,aim:e});
  game.hit(h,e,12);
  assert.equal(h.hp,h.max);
  assert.ok(e.stun>0);
  assert.equal(game.parries,1);
  h.inv=h.parry=0;
  game.hit(h,e,12);
  assert.equal(h.energy,82);
  h.inv=0; h.dir=Math.PI;
  game.hit(h,e,12);
  assert.equal(h.hp,h.max-12);
});

test('Dash prevents damage, healing consumes potions only when hurt', () => {
  const game=new Run(()=>{}), h=game.hero;
  game.update(dt,{x:1,y:0,dodge:true,drink:true});
  assert.equal(game.potions,3);
  assert.ok(h.dodge);
  game.hit(h,game.foes[0],22);
  assert.equal(h.hp,h.max);
  simulate(game,.24);
  game.hit(h,game.foes[0],32);
  game.player(dt,{...idle,drink:true});
  assert.equal(h.hp,h.max);
  assert.equal(game.potions,2);
});

test('Rapid ranger hits cannot postpone poison indefinitely', () => {
  const game=new Run(()=>{}), a=game.ally;
  const e=createActor('boss',a.x+60,a.y);
  game.foes=[e];
  e.stun=5;
  a.perks.add('poison');
  for(let frame=0;frame<100;frame++){
    if(frame%45===0)game.shoot(a,0,10);
    game.enemy(e,dt);
    game.arrows(dt);
  }
  assert.equal(e.hp,e.max-38);
});

test('Ranger shoots without input, retreats and recovers after falling', () => {
  const game=new Run(()=>{}), a=game.ally;
  const e=game.foes[0];
  e.x=a.x+130;e.y=a.y;
  game.ranger(dt);
  assert.ok(a.vx<0 && a.swing);
  for(let i=0;i<19;i++)game.ranger(dt);
  assert.ok(game.shots.some(s=>s.ally));
  game.hit(a,e,200);
  assert.equal(a.hp,0);
  for(let i=0;i<820;i++)game.ranger(dt);
  assert.ok(a.hp>0);
});

test('Two upgrade tracks persist between rooms but reset on a new escape', () => {
  const events=[];
  const game=new Run(event=>events.push(event));
  for(let i=0;i<4;i++){
    assert.equal(game.hero.level,i+1);
    assert.equal(game.ally.level,i+1);
    while(game.foes.length){
      for(const foe of game.foes)game.hit(foe,game.hero,2000);
      simulate(game,1.8,{...idle,attack:true});
      if(game.cleared)break;
    }
    if(i===3)break;
    assert.ok(events.includes('reward'));
    const o=game.offers();
    const hero=o.hero[0][0],ally=o.ally[0][0];
    game.advance({hero,ally});
    assert.ok(game.hero.perks.has(hero) && !game.hero.perks.has(ally));
    assert.ok(game.ally.perks.has(ally) && !game.ally.perks.has(hero));
    assert.ok(!game.offers().hero.some(row=>row[0]===hero));
  }
  assert.ok(events.includes('win'));
  assert.equal(new Run(()=>{}).hero.perks.size,0);
});

test('Fatal damage ends combat and emits one loss', () => {
  let losses=0;
  const game=new Run(e=>{if(e==='lose')losses++});
  game.hit(game.hero,game.foes[0],200);
  simulate(game,.7,{x:-1,y:0});
  assert.equal(game.hero.hp,0);
  assert.equal(losses,1);
});
