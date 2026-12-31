const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const src = ['blessings', 'dungeon', 'items', 'terrain', 'world', 'run']
  .map(name => fs.readFileSync(path.join(__dirname, '..', name+'.js'), 'utf8')).join('\n');
const { Run, axes, angle, distance } = vm.runInNewContext(src+'\n;({Run,axes,angle,distance})');
const dt=1/90;

test('Every open cell connects to the room centre after all props are placed',()=>{
  const sizes=new Set(),shapes=new Set();
  for(let seed=0;seed<48;seed++){
    const game=new Run(()=>{},seed),floor=game.terrain;
    assert.equal(game.foes.filter(e=>e.kind==='archer').length,2);
    for(const a of Object.values(game.rooms)){
      shapes.add(a.shape);sizes.add(a.tiles.length);
      const known=new Set([floor.at(a.x,a.y)]);
      for(const t of known)for(const [di,dj] of axes){
        const next=floor.tile(t.i+di,t.j+dj);
        if(next?.room===a.key&&!floor.blocked(next))known.add(next);
      }
      for(const t of a.tiles)if(!floor.blocked(t))assert.ok(known.has(t));
      for(const p of a.starts)assert.ok(known.has(floor.at(p.x,p.y)));
      for(const p of game.points.filter(p=>p.room===a.key)){
        const t=floor.at(p.x,p.y);
        assert.ok(axes.some(([di,dj])=>known.has(floor.tile(t.i+di,t.j+dj))));
      }
      for(const d of Object.values(a.doors)){
        if(d.exit)continue;
        if(!d.lock)assert.ok(floor.path(a,game.rooms[d.to],true).length);
      }
    }
  }
  assert.equal(shapes.size,5);assert.ok(sizes.size>60);
});

test('A column stops a live arrow. A pursuing guard walks around it and then attacks',()=>{
  const events=[];
  const game=new Run(k=>events.push(k),1);
  const floor=game.terrain,h=game.hero,enemy=game.foes.find(e=>e.home==='cell');
  const pair=floor.props.filter(p=>p.room==='cell'&&p.kind==='column').map(c=>floor.grid[c.id])
    .flatMap(c=>[[1,0],[0,1]].map(([i,j])=>[floor.tile(c.i-i,c.j-j),floor.tile(c.i+i,c.j+j)]))
    .find(pair=>pair.every(t=>!floor.blocked(t)&&!t.trap));
  const place=(actor,p)=>{actor.x=p.x;actor.y=p.y;};
  place(h,pair[0]);place(enemy,pair[1]);
  game.ally.hp=0;game.ally.revive=10;game.awake=true;game.foes=[enemy];
  game.shoot(enemy,angle(enemy,h),50);
  for(let i=0;i<90;i++)game.arrows(dt);
  assert.ok(events.includes('impact'));assert.equal(h.hp,h.max);
  assert.ok(floor.ray(h,enemy));
  for(let i=0;i<800&&h.hp===h.max;i++)game.update(dt,{x:0,y:0});
  assert.ok(h.hp<h.max);assert.ok(events.includes('warn'));
  assert.ok(distance(h,enemy)<enemy.radius+h.r+25);
});

test('Approaching a clicked gate changes its state once, without an automatic second toggle',()=>{
  const gates=[];
  const game=new Run((k,p)=>{if(k==='gate')gates.push(p);},77);
  game.foes=[];const door=Object.values(game.area.doors).find(d=>!d.open);
  game.goal=door;
  for(let i=0;i<500;i++)game.update(dt,{x:0,y:0});
  assert.equal(gates.length,1);assert.equal(gates[0],door);
  assert.equal(door.progress,1);assert.equal(game.map,'cell');assert.equal(game.goal,null);
});

test('Stepping behind a braced guard bypasses the frontal defence. Trading blows breaks a combo',()=>{
  const game=new Run(()=>{},1),h=game.hero,e=game.foes.find(u=>u.home==='cell');
  e.x=h.x+100;e.y=h.y;e.dir=Math.PI;e.wind=.57;
  game.player(dt,{x:0,y:0,attack:true,aim:e});
  game.attack(h);
  assert.equal(e.hp,e.max-Math.round(h.strike.damage*(1-e.armor/100)*.32));
  const hp=e.hp;
  e.dir=0;game.attack(h);
  assert.equal(e.hp,hp-Math.round(h.strike.damage*(1-e.armor/100)));
  const energy=h.energy;
  game.hit(h,e,20);
  assert.equal(h.max-h.hp,30);
  assert.equal(h.energy,energy-23);
  assert.equal(h.swing,0);assert.equal(h.chain,0);assert.ok(h.break>0);
});

test('A reversing guard pivots into a turn but commits to the exact attack bearing',()=>{
  const game=new Run(()=>{},31);
  const h=game.hero,guard=game.foes.find(e=>e.home==='cell');
  game.foes=[guard];game.awake=true;
  game.ally.hp=0;game.ally.revive=99;
  Object.assign(guard,{x:h.x+76,y:h.y,dir:0,cd:1,alert:true});
  game.update(dt,{x:0,y:0});
  assert.ok(Math.abs(guard.bodyDir)>0&&Math.abs(guard.bodyDir)<=dt*12);
  assert.ok(Math.abs(guard.dir)>3);
  guard.cd=0;
  game.update(dt,{x:0,y:0});
  assert.ok(guard.wind>0);
  assert.equal(guard.bodyDir,guard.dir);
});
