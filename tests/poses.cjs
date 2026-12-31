// Exercise the real depth rasterizer in Node. Only the Canvas handoff is a
// stub, so these checks also catch broken pose caching and lost attachments.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

class ImageData {
  constructor(width,height){
    this.width=width;this.height=height;
    this.data=new Uint8ClampedArray(width*height*4);
  }
}
function canvas(){
  const bitmap={getContext:()=>({
    putImageData(sheet,dx,dy,x,y,w,h){
      const pixels=new Uint32Array(sheet.data.buffer);
      assert.ok(x>=0&&y>=0&&x+w<=sheet.width&&y+h<=sheet.height,'pose clipped');
      let area=0,hash=0;
      for(let j=y;j<y+h;j++){
        for(let i=j*sheet.width+x;i<j*sheet.width+x+w;i++){
          if(!pixels[i])continue;
          area++;
          hash=Math.imul(hash,31)+pixels[i]|0;
        }
      }
      assert.ok(area>150,'empty pose');
      bitmap.hash=hash;
    }
  })};
  return bitmap;
}
const rig={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','actors.js'),'utf8'),
  {window:rig,ImageData,document:{createElement:canvas},Math});
const ctx={
  drawImage(bitmap,x,y,w,h,dx,dy,width,height){
    assert.ok(Number.isFinite(dx+dy+width+height));
    this.frame={hash:bitmap.hash,top:dy,bottom:dy+height};
  },
  save(){},restore(){},fillRect(){},createRadialGradient(){return {addColorStop(){}}}
};
function pose(actor){
  ctx.frame=null;
  rig.drawActor(ctx,actor,.2);
  assert.ok(ctx.frame);
  return ctx.frame;
}

test('A changing injury mask updates the same cached actor immediately',()=>{
  const foe={kind:'guard',gear:{order:'monk'},dir:.6,moving:.72};
  const frames=new Set();
  for(let lost=0;lost<16;lost++){
    foe.lost=lost;
    frames.add(pose(foe).hash);
  }
  assert.equal(frames.size,16);
  foe.lost=4;
  foe.hopPhase=0;
  const planted=pose(foe);
  foe.hopPhase=Math.PI;
  assert.ok(pose(foe).bottom<planted.bottom-8);
  foe.lost=12;
  assert.ok(pose(foe).top>planted.top+20);
  foe.lost=3;foe.swing=.4;foe.attackStyle='headbutt';
  const head=pose(foe);
  foe.attackStyle='kick';
  assert.notEqual(pose(foe).hash,head.hash);
  for(const bit of [1,2,4,8]){
    ctx.frame=null;
    rig.drawSeveredLimb(ctx,foe,bit);
    assert.ok(ctx.frame);
  }
});

test('The second prayer changes each gift and the tentacles can grip two polearms',()=>{
  const gear={weapon:'naginata',shield:'none',twoHanded:true};
  const hero={kind:'hero',gear,dir:.94};
  for(const [gift,next] of [['grace','chorus'],['marble','mirror'],['horns','cinders'],
    ['claws','bloodbond'],['longarms','tentacles'],['blink','rift']]){
    gear.gifts=[gift];
    const first=pose(hero);
    gear.gifts.push(next);
    assert.notEqual(pose(hero).hash,first.hash,next);
  }
  gear.gifts=['longarms','tentacles'];
  const free=pose(hero);
  gear.offhand='pike';
  assert.notEqual(pose(hero).hash,free.hash);
  hero.swing=.4;
  const first=pose(hero);
  hero.combo=1;
  assert.notEqual(pose(hero).hash,first.hash);
});

test('All twelve higher ranks grow distinct attachments on each path',()=>{
  for(const school of ['solace','ruin','spiral']){
    const actor={kind:'hero',gear:{devotion:{}},dir:1.26};
    const frames=new Set();
    for(let n=18;n<=30;n++){
      actor.gear.devotion[school]=n;
      frames.add(pose(actor).hash);
    }
    assert.equal(frames.size,13,school);
  }
});

test('Inspecting both party members changes the camera and restores the game projection',()=>{
  const party=[
    {kind:'hero',gear:{weapon:'club',shield:'none',helm:'bare',armor:'rags',cape:'none'}},
    {kind:'ally',gear:{weapon:'bow',armor:'leather',styles:{main:'shortBow',chest:'hide'}}}
  ];
  for(const actor of party){
    actor.dir=1.48;
    const live=pose(actor);
    rig.drawModel(ctx,actor,.2,0);
    const iso=ctx.frame;
    actor.inspect=true;
    rig.drawModel(ctx,actor,.2,0);
    assert.notEqual(ctx.frame.hash,iso.hash);
    assert.ok(ctx.frame.top<iso.top,'lower camera keeps the full height of the body');
    assert.deepEqual(pose(actor),live,'the next game frame uses the original projection');
  }
});

test('Turning an ascended character with two polearms keeps the inspection buffer intact',()=>{
  const actor={inspect:true,kind:'hero',gear:{
    gifts:['longarms','tentacles','grace','horns'],devotion:{solace:30,ruin:30,spiral:30},
    helm:'bare',armor:'rags',weapon:'pike',offhand:'naginata',shield:'none'
  }};
  for(const dir of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
    actor.dir=dir;
    rig.drawModel(ctx,actor,.2,420);
    assert.ok(ctx.frame.top<0&&ctx.frame.bottom>0);
  }
});

test('Tribunal wounds stay local to their owner and leave every rig drawable',()=>{
  const make=(order,kind='boss')=>({kind,gear:{order},dir:1.04});
  const large=make('tormentor','brute'),other=make('tormentor','brute');
  const first=pose(large).hash;
  large.gutted=true;
  assert.notEqual(pose(large).hash,first);
  assert.equal(pose(other).hash,first);
  for(const enemy of [large,make('hook','guard'),make('piker','guard'),
    make('possessed'),make('flayed'),make('infernal')]){
    for(let lost=0;lost<16;lost++){
      Object.assign(enemy,{lost,swing:.4,prep:.74,dir:lost*Math.PI/8,
        attackStyle:(lost&3)===3?'headbutt':null});
      pose(enemy);
    }
    for(const dir of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
      Object.assign(enemy,{dir,lost:0,attackStyle:null,inspect:true,swing:0});
      rig.drawModel(ctx,enemy,1,260);
    }
  }
});

test('The cast stiletto reaches contact at 40% then reels back in',()=>{
  const hook={x:0,y:0,dir:0,kind:'guard',gear:{order:'hook'},prep:.75,reach:410};
  const tip=(swing,castRange=410)=>{
    Object.assign(hook,{swing,castRange});
    pose(hook);
    return rig.weaponTip(hook,1.08).x;
  };
  assert.ok(tip(.02)<150);
  assert.ok(Math.abs(tip(.4)-410)<1);
  assert.ok(tip(.9)<150);
  assert.ok(Math.abs(tip(.4,185)-185)<1);
  hook.lost=3;
  pose(hook);
  assert.equal(rig.weaponTip(hook),null);
});

test('The captive breaks free, reaches down and changes without stale attachments',()=>{
  const b={x:20,y:140,swing:0,kind:'boss',gear:{order:'possessed'},dir:Math.PI/2,bound:true,unarmed:true};
  pose(b);
  const bound=rig.prisonRig(b);
  assert.ok(bound.right.x-bound.left.x>100);
  assert.ok(bound.chest.y<b.y&&bound.left.y<bound.chest.y);
  assert.equal(rig.weaponTip(b),null);
  b.bound=false;
  pose(b);
  const free=rig.prisonRig(b);
  assert.ok(free.right.x<bound.right.x&&free.left.x>bound.left.x);
  b.pickup=1;pose(b);
  assert.ok(rig.prisonRig(b).right.y>free.right.y+22);
  b.unarmed=false;b.pickup=0;pose(b);assert.ok(rig.weaponTip(b));
  b.gear={order:'flayed'};b.dir=0;b.emerge=0;
  const start=pose(b);
  b.emerge=1;
  assert.ok(pose(b).top<start.top-15);
  b.swing=.4;const claws=pose(b).hash;
  b.bite=true;assert.notEqual(pose(b).hash,claws);
  b.gear={order:'infernal'};b.bite=false;pose(b);
  assert.equal(rig.prisonRig(b),null);
  assert.ok(rig.weaponTip(b));
});
