// Probe world-space joints before the rasterizer. The gameplay clock, rigid
// grips and heel positions are more stable assertions than sprite bounds.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../actors.js'),'utf8')
  .replace('hands.push(wrist);','record.arms[s]={shoulder,elbow,wrist};$&')
  .replace('draw(leg.boot,sized(foot,legWidth,.96,1));','record.legs[s]={hip,knee,ankle};$&')
  .replace('const [leftHand,rightHand]=hands;','$&record.axis=mainAxis;record.head=head[0];')
  .replace('draw(line,[O,X,Y,Z]);','record.nock=nock;$&');
const rig={},record={},noop=()=>{};
vm.runInNewContext(source,{
  window:rig,record,
  ImageData:class{constructor(w,h){this.data=new Uint8ClampedArray(w*h*4);}},
  document:{createElement:()=>({getContext:()=>({putImageData:noop})})}
});
const ctx={drawImage:noop,save:noop,restore:noop,fillRect:noop,
  createRadialGradient:()=>({addColorStop:noop})};
const soldiers={guard:'guard',brute:'brute',archer:'archer',monk:'guard',nun:'archer',
  zealot:'guard',eunuch:'brute',tormentor:'brute',piker:'guard',hook:'guard'};
const d=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,x+' vs '+y);
function sample(order,opts){
  Object.assign(record,{arms:{},legs:{},nock:null});
  const kind=soldiers[order];
  const a={kind,gear:kind===order?{}:{order},dir:0,x:0,y:0,prep:1,...opts};
  rig.drawActor(ctx,a,0);
  return {...record,tip:rig.weaponTip(a,1.08)};
}
test('The planted boot stays in world space at pace, when slowed and when backpedalling',()=>{
  const sizes={guard:.905,brute:1.035,archer:.86,piker:.96,tormentor:1.33,hook:1.06};
  const profiles=new Set();
  for(const [role,kind] of Object.entries(soldiers)){
    const scale=1.08*(sizes[role]||sizes[kind]);
    const stance=(x,v)=>sample(role,{stride:x*.055,moving:v>0?1:.6,vx:v}).legs[1].ankle;
    const start=stance(0,1);
    profiles.add(start.join('/'));
    near(start[2],10);
    near((start[0]-stance(17,1)[0])*scale,17);
    near((stance(17,-1)[0]-stance(0,-1)[0])*scale,17);
  }
  assert.equal(profiles.size,Object.keys(soldiers).length);
});
test('Ordinary attackers respect arm lengths on release and recovery, including after a sever',()=>{
  for(const role of Object.keys(soldiers)){
    for(const action of [{wind:.27},{swing:.4},{swing:.76},{swing:.4,lost:1},{swing:.4,lost:2}]){
      const {arms,legs,axis}=sample(role,action);
      for(const {shoulder,elbow,wrist} of Object.values(arms)){
        near(d(shoulder,elbow),24.17);near(d(elbow,wrist),24.17);
      }
      for(const {hip,knee,ankle} of Object.values(legs)){
        near(d(hip,knee),30.33);near(d(knee,ankle),30.33);
      }
      const gap={piker:30,monk:27,eunuch:12}[role];
      if(gap&&!action.lost){
        const rear=arms[1].wrist.map((v,i)=>v-gap*axis[i]);
        near(d(rear,arms[-1].wrist),0);
      }
      if(action.lost)assert.equal(Object.keys(arms).length,1);
    }
  }
});
test('A thrust stops at its warning. The pike withdraws and the injured torturer protects the gash',()=>{
  const pike=swing=>sample('piker',{swing}).tip;
  assert.ok(Math.abs(pike(.4).x-311)<2);
  assert.ok(pike(.4).x-pike(.02).x>50);
  assert.ok(pike(.4).x-pike(.8).x>45);
  const a=sample('tormentor',{}),b=sample('tormentor',{gutted:true});
  assert.ok(d(a.arms[-1].wrist,b.arms[-1].wrist)>18);
  assert.ok(b.head[0]>a.head[0]+7);
});
test('Archers raise, draw to the cheek, then keep the bow still while the fingers recoil',()=>{
  for(const role of ['archer','nun']){
    const early=sample(role,{wind:.48}),aim=sample(role,{swing:.37}),after=sample(role,{swing:.53});
    assert.ok(early.nock[0]>aim.nock[0]+10);
    assert.ok(d(aim.nock,aim.head)<12);
    near(d(aim.nock,aim.arms[1].wrist),0);
    assert.ok(d(after.nock,after.arms[1].wrist)>43);
    assert.ok(d(aim.arms[-1].wrist,after.arms[-1].wrist)<5);
  }
});
