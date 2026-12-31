// Feed the real item catalogue through the actor renderer. Fingerprint the
// rendered pixels at the canvas boundary, before any browser scaling.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

class ImageData {
  constructor(width,height){
    this.width=width;this.height=height;
    this.data=new Uint8ClampedArray(width*height*4);
  }
}
function createElement(){
  const image={getContext:()=>({
    putImageData(sheet,dx,dy,x,y,w,h){
      const pixels=new Uint32Array(sheet.data.buffer);
      assert.ok(x>=0&&y>=0&&x+w<=sheet.width&&y+h<=sheet.height,'clipped model');
      let hash=0,area=0;
      for(let j=y;j<y+h;j++){
        for(let i=j*sheet.width+x;i<j*sheet.width+x+w;i++){
          if(!pixels[i])continue;
          hash=Math.imul(hash,31)+pixels[i]|0;area++;
        }
      }
      assert.ok(area>160,'empty model');
      image.hash=hash;
    }
  })};
  return image;
}
const ctx={
  drawImage(bitmap){this.hash=bitmap.hash;},
  save(){},restore(){},fillRect(){},createRadialGradient(){return {addColorStop(){}}}
};
const rig={};
const {stages,gearFromSlots,drawLootIcon}=vm.runInNewContext(
  ['items','actors'].map(name=>fs.readFileSync(require.resolve('../'+name+'.js'),'utf8')).join('\n')+
  '\n;({stages:IRON_STAGES.map(s=>IRON_PARTS[s.id]),gearFromSlots,drawLootIcon})',
  {window:rig,ImageData,document:{createElement},Math});
const at=index=>gearFromSlots(Object.fromEntries(stages.slice(0,index+1).map(it=>[it.slot,it])));
function render(paint){
  ctx.hash=null;paint();
  assert.ok(Number.isInteger(ctx.hash));
  return ctx.hash;
}

test('Each new seal changes the cached Prisoner and has an individual inventory icon',()=>{
  const models=new Set(),icons=new Set(),actor={kind:'hero',dir:1.32};
  for(const [index,item] of stages.entries()){
    actor.gear=at(index);
    const model=()=>render(()=>rig.drawActor(ctx,actor,.2));
    const hash=model();
    models.add(hash);
    icons.add(render(()=>drawLootIcon(ctx,item)));
    // A lower camera for the icon must not affect the field camera.
    assert.equal(render(()=>rig.drawActor(ctx,{...actor},.2)),hash);
  }
  assert.equal(icons.size,9);
  assert.equal(models.size,9);
});

test('The sealed visor, cloak, guard and sword fit all sides of the inspection buffer',()=>{
  const hero={inspect:true,kind:'hero',gear:at(8)};
  for(let i=0;i<16;i++){
    hero.dir=i*Math.PI/8;
    for(const block of [false,true]){
      hero.block=block;
      render(()=>rig.drawModel(ctx,hero,.5,0));
    }
  }
  Object.assign(hero,{x:0,y:0,swing:.4,inspect:false,block:false,dir:.51});
  for(let combo=0;combo<3;combo++){
    hero.combo=combo;
    render(()=>rig.drawActor(ctx,hero,.52));
    const tip=rig.weaponTip(hero);
    assert.ok(tip&&Number.isFinite(tip.x+tip.y));
  }
});

test('Tempered pieces have independent meshes. The tip, shield and raven wings respond to combat',()=>{
  const worn=Object.fromEntries(stages.map(it=>[it.slot,{...it}]));
  const actor={kind:'hero',x:0,y:0,dir:0,swing:.4};
  let baseTip;
  const icons={main:new Set(),off:new Set(),back:new Set()};
  for(let n=0;n<=3;n++){
    for(const slot of Object.keys(icons)){
      const item=worn[slot];item.temper=n;
      if(slot==='back'&&n)item.back='ravenWings';
      icons[slot].add(render(()=>drawLootIcon(ctx,item)));
    }
    actor.gear=gearFromSlots(worn);
    render(()=>rig.drawActor(ctx,actor,.4));
    const tip=rig.weaponTip(actor);
    if(!n)baseTip=tip;
    assert.ok(Math.abs((tip.x-baseTip.x)-24*n)<.1);
  }
  for(const set of Object.values(icons))assert.equal(set.size,4);
  actor.swing=0;actor.dir=-Math.PI/2;
  const idle=render(()=>rig.drawActor(ctx,actor,1));
  actor.wingGuard=.36;
  assert.notEqual(render(()=>rig.drawActor(ctx,actor,1)),idle);
  actor.wingGuard=0;
  for(let i=0;i<8;i++){
    actor.dir=i*Math.PI/4;
    render(()=>rig.drawModel(ctx,{...actor,inspect:true},1,0));
    render(()=>rig.drawActor(ctx,{...actor,dodge:.5},1));
  }
});
