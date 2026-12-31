const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {test}=require('node:test');
const src=['blessings','dungeon','items','terrain','world','run']
  .map(name=>fs.readFileSync(require.resolve('../'+name+'.js'),'utf8')).join('\n');
const {Run,distance,diff,angle,ISO}=vm.runInNewContext(src+'\n;({Run,distance,diff,angle,ISO})');
const dt=1/90;
const point=(p,dir,d)=>({x:p.x+d*Math.cos(dir),y:p.y+d*Math.sin(dir)*ISO});
function party(event=()=>{}){
  const r=new Run(event,77);
  r.foes=[];r.awake=true;
  return r;
}

test('Tracking the Friend at her feet and torso never moves the Prisoner or reverses the orbit',()=>{
  for(const height of [0,54,93]){
    const r=party(),a=r.ally,h=r.hero,origin={...h};
    let travel=0,net=0;
    for(let i=0;i<720;i++){
      const before=angle(h,a);
      r.update(dt,{x:0,y:0,aim:{x:a.x,y:a.y-height}});
      const step=diff(angle(h,a),before);
      travel+=Math.abs(step);net+=step;
      assert.ok(distance(h,origin)<1e-6);
      assert.ok(distance(h,a)>115&&distance(h,a)<235);
    }
    assert.ok(travel>4*Math.PI,'she keeps moving while being tracked');
    assert.ok(travel-Math.abs(net)<.01,'no repeated left-right changes');
    const fixed=point(h,h.dir,600);
    for(let i=0;i<260;i++)r.update(dt,{x:0,y:0,aim:fixed});
    assert.ok(Math.cos(angle(h,a)-h.dir)<-.7,'she settles behind the Prisoner when tracking stops');
    assert.ok(Math.hypot(a.vx,a.vy)<1);
  }
});

test('The Friend yields to the Prisoner in either collision order, even after a roll',()=>{
  for(const reversed of [true,false]){
    const r=party(),a=r.ally,h=r.hero,home={...h};
    Object.assign(a,{x:h.x+50,y:h.y});
    const group=reversed?[a,h]:[h,a];
    h.dodge=.95;r.separate(group);
    h.dodge=0;r.separate(group);
    assert.ok(distance(h,home)<1e-6);
    assert.ok(distance(h,a)>=h.r+a.r);
  }
});

test('The archer sidesteps a moving Prisoner before their feet can touch',()=>{
  const r=party(),a=r.ally,h=r.hero,origin={...h};
  Object.assign(a,point(h,0,160));
  for(let i=0;i<80;i++){
    r.update(dt,{x:1,y:0});
    assert.ok(distance(a,h)>100);
  }
  assert.ok(h.x-origin.x>297&&h.x>a.x);
});

test('Flanking steers around a pillar and cannot push either character through a closed gate',()=>{
  const r=party(),a=r.ally,h=r.hero,t=r.terrain;
  const col=t.props.find(p=>p.room==='cell'&&p.kind==='column');
  const inward=angle(col,r.area);
  Object.assign(h,point(col,inward,204));
  Object.assign(a,point(h,inward,155));
  for(let i=0;i<450;i++){
    r.update(dt,{x:0,y:0,aim:{x:a.x,y:a.y}});
    assert.ok(distance(a,col)>=a.r+col.r-1e-6);
    assert.ok(!t.hits(a.x,a.y,true));
  }
  const gate=Object.values(r.area.doors).find(d=>!d.open);
  const dir=angle(r.area,gate),pressed=point(gate,dir,-110);
  Object.assign(h,pressed);
  Object.assign(a,point(gate,dir,-102),{vx:0,vy:0});
  for(let i=0;i<180;i++){
    r.update(dt,{x:0,y:0,aim:{x:a.x,y:a.y}});
    assert.ok(!t.hits(a.x,a.y,true));
    assert.ok(distance(h,pressed)<1e-6);
  }
  assert.ok(distance(h,a)>100&&gate.progress===0);
});

test('The Friend aims and shoots independently while circling the Prisoner',()=>{
  const r=new Run(()=>{},77),a=r.ally,h=r.hero;
  const foe=r.foes.find(e=>e.home==='cell');
  Object.assign(foe,{x:h.x+400,y:h.y,stun:20,hp:500,max:500});
  r.foes=[foe];r.awake=true;
  for(let i=0;i<360;i++){
    r.update(dt,{x:0,y:0,aim:{x:a.x,y:a.y-60}});
    assert.ok(Math.abs(diff(a.dir,angle(a,foe)))<.02);
  }
  assert.ok(a.shots>=3&&foe.hp<foe.max);
});
