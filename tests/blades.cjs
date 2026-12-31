// Inspect the actual hand and weapon transforms, including the inventory
// path, without adding test branches to the per-frame animation code.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const rig={},arms=new Map(),held=new Map();
const source=fs.readFileSync(require.resolve('../actors.js'),'utf8')
  .replace('hands.push(wrist);','capture(s,shoulder,wrist);$&')
  .replace('function weaponPose(mesh,weapon,frame,time,attack=0,icon=false){',
    '$& hold(weapon,frame,mesh.v,icon);');
class ImageData {
  constructor(width,height){
    this.width=width;this.height=height;
    this.data=new Uint8ClampedArray(width*height*4);
  }
}
function putImageData(sheet,dx,dy,x,y,w,h){
  assert.ok(x>=0&&y>=0&&x+w<=sheet.width&&y+h<=sheet.height,'blade clipped');
}
const noop=()=>{};
const ctx={save:noop,restore:noop,drawImage:noop,fillRect:noop,
  createRadialGradient:()=>({addColorStop:noop})};
vm.runInNewContext(source,{
  window:rig,ImageData,Math,document:{createElement:()=>({getContext:()=>({putImageData})})},
  capture(s,shoulder,wrist){arms.set(s,{shoulder,wrist});},
  hold(id,frame,vertices,icon){held.set(id,{frame,vertices,icon});}
});
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);
const hero=weapon=>({x:30,y:100,kind:'hero',dir:.72,swing:.4,
  gear:{weapon,twoHanded:true,shield:'none',gifts:['longarms']}});
function pose(a){
  arms.clear();held.clear();
  rig.drawActor(ctx,a);
}
function grip(side,id,offset=0){
  const [p,,,axis]=held.get(id).frame;
  const {wrist,shoulder}=arms.get(side);
  close(Math.hypot(...axis),1);
  close(distance(p.map((v,i)=>v-offset*axis[i]),wrist),0);
  return distance(shoulder,wrist);
}
test('Both relics use the same long blade and two-hand hilt in combat and inventory',()=>{
  for(const id of ['hellfire','angelLight']){
    const a=hero(id);
    pose(a);
    const {vertices}=held.get(id);
    const z=vertices.filter((_,i)=>i%3===2);
    assert.ok(Math.max(...z)>=120&&Math.min(...z)<=-30);
    assert.ok(rig.drawItem(ctx,a.gear,'weapon'));
    assert.equal(held.get(id).icon,true);
    assert.equal(held.get(id).vertices,vertices);
  }
});
test('The dark crown preserves Irr’s reach, both grips and the projected blade tip',()=>{
  for(const id of ['hellfire','angelLight','naginata']){
    const a=hero(id);
    pose(a);
    const tip=rig.weaponTip(a);
    a.gear.gifts.push('horns');
    a.gear.devotion={ruin:15,spiral:12};
    pose(a);
    close(grip(1,id),48.34*1.65);
    close(grip(-1,id,id==='naginata'?22:19),48.34*1.65);
    assert.deepEqual(rig.weaponTip(a),tip);
  }
});
test('Each tentacle keeps its own greatsword and reaches full extension on its attack',()=>{
  const a=hero('hellfire');
  Object.assign(a.gear,{twoHanded:false,offhand:'angelLight',
    gifts:['longarms','tentacles','horns'],devotion:{ruin:15,spiral:12}});
  for(const combo of [0,1]){
    a.combo=combo;pose(a);
    const right=grip(1,'hellfire'),left=grip(-1,'angelLight');
    close(combo?left:right,48.34*1.65);
  }
});
const boss={kind:'boss',dir:1.4,gear:{order:'executioner',weapon:'verdict',twoHanded:true,shield:'none'}};
test('Only the long cleave telegraphs an overhead blow',()=>{
  for(const cleave of [false,true]){
    pose({...boss,cleave,wind:.01,prep:1.24});
    const pitch=held.get('verdict').frame[3][2];
    assert.ok(cleave?pitch>.9:pitch<.35);
  }
});
test('The executioner keeps both hands on the hilt, switches sides or loses the sword with her arms',()=>{
  for(const lost of [0,1,2,3,4,8,12,15]){
    for(const swing of [.4,.67]){
      pose({...boss,lost,swing,cleave:!(lost&3)});
      if((lost&3)===3){
        assert.equal(held.size,0);
        assert.equal(arms.size,0);
        continue;
      }
      const {vertices,frame:[p,edge,,axis]}=held.get('verdict');
      assert.ok(Math.max(...vertices.filter((_,i)=>i%3===2))>=145);
      assert.ok(p[2]+axis[2]*147+edge[2]*16>0,'tip buried under floor');
      assert.equal(arms.size,lost&3?1:2);
      assert.ok(grip(lost&2?-1:1,'verdict')<=48.341);
      if(!(lost&3))assert.ok(grip(-1,'verdict',22)<=48.341);
    }
  }
  for(const bit of [1,2,4,8])rig.drawSeveredLimb(ctx,boss,bit);
});
