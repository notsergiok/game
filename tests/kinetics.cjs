// Read the real pose transforms before projection. No test-only branches are
// needed in the renderer, and these checks work with the offline build too.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../actors.js'),'utf8')
  .replace('weaponPose(e.hand,e.weapon,weaponFrame,time,rightSwing);',
    'record({blade:weaponFrame,hips,head:head[0],leftHand,rightHand});$&')
  .replace('draw(line,[O,X,Y,Z]);','record({nock,head:head[0],leftHand,rightHand});$&');
const game={},noop=()=>{};
let pose;
vm.runInNewContext(source,{
  window:game,record:data=>pose=data,
  ImageData:class{constructor(w,h){this.data=new Uint8ClampedArray(w*h*4);}},
  document:{createElement:()=>({getContext:()=>({putImageData:noop})})}
});
const ctx={drawImage:noop,save:noop,restore:noop,fillRect:noop,
  createRadialGradient:()=>({addColorStop:noop})};
function sample(actor,swing,options){
  pose=null;
  game.drawActor(ctx,{...actor,swing,...options},1);
  return pose;
}
const executioner={kind:'boss',gear:{order:'executioner'},prep:1.24,cleave:true};
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
function height({blade:[grip,edge,,axis]}){
  return grip[2]+147*axis[2]+16*edge[2];
}
test('Verdict reaches the floor on the shockwave frame and rebounds before recovery',()=>{
  const high=sample(executioner,0,{wind:.01});
  const impact=sample(executioner,.4);
  assert.ok(height(high)>245);
  assert.ok(height(sample(executioner,.35))>16);
  assert.ok(height(impact)>0&&height(impact)<5);
  assert.ok(impact.hips[2]<high.hips[2]-14);
  assert.ok(impact.head[0]>high.head[0]+32);
  assert.ok(height(sample(executioner,.45))>height(impact)+4);
  assert.ok(height(sample(executioner,.63))<12);
  assert.ok(height(sample(executioner,.9))>100);
});
test('A parry starts on the contact pose after stun clears the enemy swing',()=>{
  const foe={...executioner,cleave:false};
  const hit=sample(foe,.4);
  const start=sample(foe,0,{recoil:1});
  const raised=sample(foe,0,{recoil:.69});
  assert.ok(distance(hit.rightHand,start.rightHand)<1e-6);
  assert.ok(raised.blade[3][2]>.6);
  assert.ok(raised.head[0]+12<start.head[0]);
});
test('The bowstring rests at the cheek, then recoils separately from the fingers',()=>{
  const friend={kind:'ally',gear:{weapon:'bow',styles:{main:'shortBow'}}};
  const draw=sample(friend,.31),release=sample(friend,.4),after=sample(friend,.48);
  assert.ok(distance(draw.nock,draw.head)<12);
  assert.ok(distance(draw.nock,release.nock)<.01);
  assert.ok(distance(release.rightHand,release.nock)<.01);
  assert.ok(distance(after.rightHand,after.nock)>46);
  assert.ok(after.rightHand[0]<release.rightHand[0]-5);
});
test('Block sparks follow the held shield or weapon, and disappear when guard drops',()=>{
  for(const gear of [{shield:'round'},{weapon:'claymore',twoHanded:true,shield:'none'},
    {weapon:'sabre',offhand:'club',shield:'none'}]){
    const hero={x:110,y:200,kind:'hero',dir:.6,gear,block:true};
    assert.equal(game.guardContact(hero),null);
    game.drawActor(ctx,hero);
    const hit=game.guardContact(hero);
    assert.ok(Number.isFinite(hit.x+hit.y)&&hit.y<hero.y);
    hero.x+=10;hero.y-=7;
    const moved=game.guardContact(hero);
    assert.ok(Math.hypot(moved.x-hit.x-10,moved.y-hit.y+7)<1e-6);
    hero.block=false;
    assert.equal(game.guardContact(hero),null);
  }
});
