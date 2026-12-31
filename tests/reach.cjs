// Observe pivots at the point where the real rasterizer hands positions to
// the weapon renderer. This keeps the instrumentation out of the game loop.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const rig={},arms={},weapons={};
const source=fs.readFileSync(require.resolve('../actors.js'),'utf8')
  .replace('hands.push(wrist);','capture(s,shoulder,elbow,wrist);$&')
  .replace('function weaponPose(mesh,weapon,frame,time,attack=0,icon=false){',
    '$& hold(weapon,frame);');
const noop=()=>{};
class ImageData {
  constructor(width,height){
    this.width=width;this.height=height;
    this.data=new Uint8ClampedArray(width*height*4);
  }
}
const canvas={getContext:()=>({putImageData:noop})};
vm.runInNewContext(source,{
  window:rig,ImageData,document:{createElement:()=>({...canvas})},Math,
  capture(s,shoulder,elbow,wrist){arms[s]={shoulder,elbow,wrist};},
  hold(id,frame){weapons[id]=frame;}
});
const ctx={save:noop,restore:noop,drawImage:noop,fillRect:noop,
  createRadialGradient:()=>({addColorStop:noop})};
const hero=(weapon,offhand,twoHanded=false)=>({
  x:60,y:200,kind:'hero',dir:.62,moving:.76,stride:.85,vx:-.3,vy:.9,
  gear:{weapon,offhand,shield:'none',twoHanded,gifts:['longarms']}
});
const between=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);
function extended(s){
  const {shoulder,elbow,wrist}=arms[s];
  const d=between(shoulder,wrist);
  close(d,48.34*1.65);
  close(between(shoulder,elbow)+between(elbow,wrist),d);
}
function grip(s,id){
  const [p,x,y,z]=weapons[id];
  close(between(arms[s].wrist,p),0);
  for(const axis of [x,y,z])close(Math.hypot(...axis),1);
}
test('Irr straightens the striking arm across contact on forward, offhand and paired finishing blows',()=>{
  const a=hero('club','sabre');
  for(const combo of [0,1,2]){
    a.combo=combo;
    for(const swing of [.38,.4,.44]){
      a.swing=swing;
      rig.drawActor(ctx,a);
      grip(1,'club');grip(-1,'sabre');
      if(combo!==1)extended(1);
      if(combo!==0)extended(-1);
    }
    a.swing=.72;
    rig.drawActor(ctx,a);
    const {shoulder,wrist}=arms[combo===1?-1:1];
    assert.ok(between(shoulder,wrist)<70,'retract the wrist in recovery');
  }
});
test('Both extended arms stay on one shaft at the original grip spacing throughout the strike',()=>{
  for(const [id,gap,combo] of [['naginata',22,0],['claymore',14,2],['pike',22,1]]){
    const a=hero(id,null,true);
    a.combo=combo;
    for(const swing of [.13,.26,.38,.4,.44,.54,.7]){
      a.swing=swing;
      rig.drawActor(ctx,a);
      grip(1,id);
      const [p,,,axis]=weapons[id];
      close(between(p.map((v,i)=>v-gap*axis[i]),arms[-1].wrist),0);
      if(swing>=.38&&swing<=.44){extended(1);extended(-1);}
    }
  }
});
test('A thrust tracks the projected point of the rigid spear, including a second tentacle',()=>{
  for(const paired of [false,true]){
    const a=paired?hero('claymore','pike'):hero('pike',null,true);
    if(paired)a.gear.gifts.push('tentacles');
    a.combo=paired?1:0;a.swing=.4;
    assert.equal(rig.weaponTip(a),null);
    for(const dir of [.7,2.2,4.3,5.7]){
      a.dir=dir;
      rig.drawActor(ctx,a);
      grip(paired?-1:1,'pike');extended(paired?-1:1);
      const [p,,,axis]=weapons.pike;
      // The central vertex is at 116. A thin bevel caps the tip.
      const [x,y,z]=p.map((v,i)=>v+116*axis[i]);
      const tip=rig.weaponTip(a),origin=rig.thrustOrigin(a);
      assert.ok(Math.abs(tip.x-(a.x+x*.955*1.12))<.12);
      assert.ok(Math.abs(tip.y-(a.y+(y*.62-z*.785)*.955*1.12))<.12);
      close((tip.x-origin.x)*Math.sin(dir),(tip.y-origin.y)/.62*Math.cos(dir));
    }
    a.swing=0;
    assert.equal(rig.weaponTip(a),null);
  }
});

test('The naginata glint follows the offset point of the curved blade',()=>{
  const a=hero('naginata',null,true);
  a.swing=.4;
  for(const dir of [0,.6,1.4,3.2]){
    a.dir=dir;
    rig.drawActor(ctx,a);
    const [p,edge,,axis]=weapons.naginata;
    const [x,y,z]=p.map((v,i)=>v+99*axis[i]-14*edge[i]);
    const tip=rig.weaponTip(a);
    assert.ok(Math.abs(tip.x-(a.x+x*.955*1.12))<.2);
    assert.ok(Math.abs(tip.y-(a.y+(y*.62-z*.785)*.955*1.12))<.2);
  }
});
