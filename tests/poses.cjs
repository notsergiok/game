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
