'use strict';
// Static masonry is cached around the camera. All moving objects and lighting
// remain in world space, including while the camera crosses a threshold.
const masonry=document.createElement('canvas'),lightMap=document.createElement('canvas');
let scenery=null;
function visibleTile(run,t){
  if(!t||t.link?.lock&&!t.link.lock.open)return false;
  return !t.room||run.rooms[t.room].kind!=='secret'||run.discovered.has(t.room);
}
const floorTint={crypt:'#2022483d',prison:'#27181726',arsenal:'#3b1a0b26',chapel:'#430d1b3d',
  forge:'#74240733',cistern:'#05414142',ossuary:'#44431e30',court:'#19284347',bridge:'#1a335c42',
  solace:'#ffe5791a',spiral:'#7025bb25',ruin:'#8916112a',well:'#11666847',archive:'#69311427'};
function pennant(c,room){
  const hue=room==='spiral'?'#573366':room==='solace'?'#2d5471':room==='cistern'?'#1a4949':'#781e1c';
  c.fillStyle='#100806cc';c.fillRect(10,-143,83,7);
  c.fillStyle='#bf9860';c.fillRect(10,-144,83,3);
  c.beginPath();c.moveTo(20,-142);c.lineTo(80,-142);c.lineTo(79,-54);
  c.lineTo(65,-64);c.lineTo(51,-28);c.lineTo(32,-62);c.lineTo(20,-50);c.closePath();
  const folds=c.createLinearGradient(18,0,81,0);
  [hue,'#180f0f',hue,'#271213',hue].forEach((col,i)=>folds.addColorStop(i/4,col));
  c.fillStyle=folds;c.fill();c.strokeStyle='#c39855';c.lineWidth=1.5;c.stroke();
  c.save();c.translate(50,-98);c.fillStyle='#c99f50';
  c.beginPath();
  for(let n=0;n<24;n++){
    const r=n%2?10:n%6?18:23;c.lineTo(r*Math.cos(n*TAU/24),r*Math.sin(n*TAU/24));
  }
  c.fill();c.fillStyle='#1f1013';c.beginPath();c.arc(0,0,7,0,TAU);c.fill();c.restore();
}
function wall(c,t,side,pit=false){
  const [x,y,skew,back]=[[0,62,-.62,false],[-100,0,.62,false],[-100,0,-.62,true],[0,-62,.62,true]][side];
  const h=pit?47:back?164:36;
  c.save();
  c.translate(t.x+x,t.y+y);
  c.transform(1,skew,0,1,0,0);
  if(pit)c.translate(0,h);
  c.fillStyle='#504d49';c.fillRect(-.7,-h,101,h);
  const img=maps.brick;
  if(img.naturalWidth)c.drawImage(img,(t.variant%6)*241,t.variant%5*60,249,h*2.35,-.8,-h,101.6,h);
  const shade=c.createLinearGradient(0,-h,0,0);
  shade.addColorStop(0,pit?'#09070b70':'#01030a40');
  shade.addColorStop(.4,skew>0?'#17192414':'#080a1128');
  shade.addColorStop(1,pit?'#02030aff':'#08060490');
  c.fillStyle=shade;c.fillRect(-1,-h,102,h+1);
  function stripe(offset,size,fill){c.fillStyle=fill;c.fillRect(-.5,offset,101,size);}
  if(!pit&&back){
    stripe(-19,18,'#211d1abb');stripe(-20,3,'#9b8b73');
    stripe(-16,3,'#4e473d');stripe(-12,10,'#19191967');
    stripe(-h+13,5,'#100e0cb0');
    stripe(-h+11,3,'#837664');
    if(t.room&&t.variant%6===0){
      pennant(c,t.room);
    }else if(t.variant%5===1){
      // Small barred embrasures recessed in the rear wall.
      c.fillStyle='#100f0d';c.strokeStyle='#756f64';c.lineWidth=5;
      c.beginPath();c.arc(50,-92,26,Math.PI,0);c.lineTo(76,-44);c.lineTo(24,-44);c.closePath();c.stroke();c.fill();
      for(let u=32;u<=68;u+=12){
        c.fillStyle='#4b4b49';c.fillRect(u,-108,4,64);
        c.fillStyle='#91836c';c.fillRect(u,-108,1,64);
      }
      stripe(-45,2,'#787061');
    }
  }
  if(!pit){
    stripe(-h-11,13,back?'#4b4b49':'#646059');
    stripe(-h-11,2,'#958a78');stripe(-h,2,'#181820');
    c.fillStyle='#191919';c.fillRect(0,-h-11,1.8,12);
    if(t.variant%3===0&&back){
      c.fillStyle='#1513147a';c.fillRect(-14,-h-10,32,h+10);
      c.fillStyle='#4f4b43';c.fillRect(-9,-h-9,15,h+9);
      c.fillStyle='#837967';c.fillRect(3,-h-9,3,h+9);
      for(let z=20;z<h;z+=39){
        c.fillStyle='#22211e';c.fillRect(-10,-z,17,2);
      }
    }
  }else{
    stripe(-h,4,'#736454');stripe(-h+4,3,'#181111');
  }
  c.restore();
}
function sigil(c,a){
  c.save();c.translate(a.x,a.y);c.scale(1,.62);
  const god=DEITIES[a.key];
  const r=god?323:255;
  c.globalAlpha=god?.46:.31;
  c.fillStyle='#211918';c.strokeStyle=god?.color||'#b8a073';
  for(let n=0;n<4;n++){
    c.beginPath();c.arc(0,0,[r+13,r,r-28,r*.48][n],0,TAU);
    if(!n)c.fill();c.lineWidth=n===1?6:2;c.stroke();
  }
  c.lineWidth=2;
  for(let n=0;n<32;n++){
    c.rotate(TAU/32);
    c.beginPath();c.moveTo(-6,r-9);c.lineTo(0,r-21);c.lineTo(6,r-9);
    if(n%2===0){c.moveTo(-13,99);c.lineTo(0,n%4?161:r-40);c.lineTo(13,99);}
    c.stroke();
  }
  c.restore();
}
function landscape(run){
  const f=run.terrain,v=view,ww=v.w/v.s,hh=v.h/v.s;
  const ready=!!(maps.stone.naturalWidth&&maps.brick.naturalWidth);
  if(!scenery||scenery.f!==f||scenery.revision!==f.revision||scenery.ready!==ready||
    scenery.ww!==ww||scenery.hh!==hh||Math.abs(scenery.cx-v.x)>375||Math.abs(scenery.cy-v.y)>302){
    const x=Math.floor(v.x-440),y=Math.floor(v.y-369);
    scenery={x,y,ww,hh,cx:v.x,cy:v.y,revision:f.revision,ready,f};
    const scale=Math.min(1,Math.max(.7,v.s*v.dpr)),w=ww+880,h=hh+738;
    masonry.width=Math.ceil(w*scale);masonry.height=Math.ceil(h*scale);
    const c=masonry.getContext('2d',{alpha:false});
    c.setTransform(scale,0,0,scale,-x*scale,-y*scale);
    c.fillStyle='#090c12';c.fillRect(x,y,w+2,h+2);
    const cells=f.tiles.filter(t=>t.x>x-180&&t.x<x+w+180&&t.y>y-140&&t.y<y+h+270&&visibleTile(run,t)).sort((a,b)=>a.y-b.y);
    const edges=[],pits=[];
    c.save();c.transform(1,ISO,-1,ISO,0,0);
    c.beginPath();
    for(const t of cells){
      if(t.pit){pits.push(t);continue;}
      c.rect(t.i*100-50.4,t.j*100-50.4,100.8,100.8);
      axes.forEach(([di,dj],side)=>{
        const n=f.tile(t.i+di,t.j+dj);
        if(!visibleTile(run,n))edges.push([t,side]);
      });
    }
    const texture=ready?c.createPattern(maps.stone,'repeat'):null;
    if(texture)texture.setTransform(new DOMMatrix().scale(.54));
    c.fillStyle=texture||'#565357';c.fill();
    c.clip();
    for(const t of cells){
      if(t.pit)continue;
      const u=t.i*100,v=t.j*100;
      if(floorTint[t.room]){
        c.fillStyle=floorTint[t.room];c.fillRect(u-50,v-50,100,100);
      }
      if(t.variant%4===0){
        c.fillStyle=t.variant%8?'#23181014':'#16151912';c.fillRect(u-50,v-50,100,100);
      }
      if(t.variant%3===1){
        c.fillStyle='#211c181c';
        for(let i=1;i<=6;i++){
          const r=1+(i*t.variant)%4;
          c.fillRect(u-40+t.variant*i*7%83,v-40+t.variant*i*13%81,r,r*.75);
        }
      }
      if(!t.room){
        c.fillStyle='#1618244f';c.fillRect(u-50,v-50,100,100);
      }
    }
    for(const [t,side] of edges){
      c.save();c.translate(t.i*100,t.j*100);c.rotate(side*Math.PI/2);
      const shadow=c.createLinearGradient(-53,0,50,0);
      shadow.addColorStop(0,'#00000000');shadow.addColorStop(.69,'#08080649');shadow.addColorStop(1,'#000008d0');
      c.fillStyle=shadow;c.fillRect(-53,-50,103,100);
      c.fillStyle='#8c827442';c.fillRect(29,-50,3,100);c.restore();
    }
    c.restore();
    for(const a of Object.values(run.rooms))if(a.kind==='shrine'||['cell','court','chapel'].includes(a.key))sigil(c,a);
    for(const t of pits){
      c.save();c.beginPath();c.moveTo(t.x-100,t.y);c.lineTo(t.x,t.y-62);
      c.lineTo(t.x+100,t.y);c.lineTo(t.x,t.y+62);c.closePath();
      c.fillStyle='#03040a';c.fill();c.clip();
      for(const side of [2,3]){
        const [di,dj]=axes[side];
        if(!f.tile(t.i+di,t.j+dj)?.pit)wall(c,t,side,true);
      }
      c.restore();
    }
    // Project the silhouettes of heavy cover away from its closest flame.
    for(const p of f.props){
      if(!['column','barrel','crate'].includes(p.kind)||p.x<x-200||p.x>x+w+200||p.y<y-210||p.y>y+h+210||!visibleTile(run,f.grid[p.id]))continue;
      const light=closest(p,f.lights.filter(q=>q.room===p.room));if(!light)continue;
      const facing=angle(light,p),column=p.kind==='column';
      c.save();c.translate(p.x,p.y);c.scale(1,ISO);c.rotate(facing);
      const len=column?268:124,shade=c.createLinearGradient(-24,0,len,0);
      shade.addColorStop(0,'#0c090ede');shade.addColorStop(.52,'#0b070a48');shade.addColorStop(1,'#0b070a00');
      c.fillStyle=shade;c.beginPath();c.ellipse(len*.43,0,len*.66,column?57:39,0,0,TAU);c.fill();c.restore();
    }
    for(const [t,side] of edges)wall(c,t,side);
    // Soften the local stone texture before dynamic shadows and light pools.
    c.fillStyle='#847f791d';c.fillRect(x,y,w,h);
    scenery.scale=scale;
  }
  const {x,y,scale}=scenery;
  g.drawImage(masonry,x,y,masonry.width/scale,masonry.height/scale);
}
function illuminance(run,t,lights){
  const v=view,h=run.hero,f=run.terrain,k=v.s*.32;
  const w=Math.ceil(v.w*.32),height=Math.ceil(v.h*.32);
  if(lightMap.width!==w||lightMap.height!==height){lightMap.width=w;lightMap.height=height;}
  const c=lightMap.getContext('2d');
  c.resetTransform();c.fillStyle='#4b546b';c.fillRect(0,0,w,height);
  c.setTransform(k,0,0,k,-v.x*k,-v.y*k);c.globalCompositeOperation='lighter';
  function pool(x,y,r,col,a){
    c.save();c.translate(x,y);c.scale(1,.74);
    const grad=c.createRadialGradient(0,0,0,0,0,r);
    grad.addColorStop(0,col);grad.addColorStop(.24,col+'da');grad.addColorStop(1,col+'00');
    c.globalAlpha=a;c.fillStyle=grad;c.fillRect(-r,-r,r*2,r*2);c.restore();
  }
  pool(h.x,h.y-50,606,'#e4d7b6',.65);
  // Clip a broad directional light to the first solid along each ray.
  c.save();c.beginPath();c.moveTo(h.x,h.y);
  for(let n=-60;n<=60;n++){
    const theta=h.dir+n*.0215,r=1030-245*(n/60)**6;
    const dest={x:h.x+r*Math.cos(theta),y:h.y+r*ISO*Math.sin(theta)};
    const end=f.ray(h,dest)||dest;c.lineTo(end.x,end.y);
  }
  c.closePath();c.clip();
  pool(h.x,h.y,1140,'#fff5da',.61);c.restore();
  pool(run.ally.x,run.ally.y-38,258,'#72d5ec',.33);
  for(const p of lights){
    const torch=p.kind==='torch';
    const color=torch?'#ffb567':DEITIES[p.room]?.color||(p.room==='well'?'#86f9ff':'#ffb858');
    pool(p.x,p.y-52,torch?525+Math.sin(t*9+p.y)*23:415,color,.92);
  }
  for(const u of run.foes)if(u.wind||u.swing)pool(u.x,u.y-55,181,'#ffb06e',.38);
  c.globalCompositeOperation='source-over';
  g.save();g.resetTransform();g.globalCompositeOperation='multiply';
  g.drawImage(lightMap,0,0,canvas.width,canvas.height);g.restore();
  for(const p of lights){
    if(p.kind==='torch'){
      glow(p.x,p.y-97,190,'#ff842f',.255+.04*Math.sin(t*18+p.x));
      glow(p.x,p.y-95,81,'#ffa35c',.32);
      for(let n=0;n<8;n++){
        const life=(t*.45+n/8)%1;
        const x=p.x+Math.sin(n*7+t*2+life)*life*44;
        g.fillStyle='#ffd994';g.fillRect(x,p.y-100-life*132,2.4,2.4);
      }
    }else glow(p.x,p.y-78,163,DEITIES[p.room]?.color||'#ffcb84',.22);
  }
}
function relic(p){
  const sheet=maps.relics;
  if(!sheet.naturalWidth)return;
  const n=['solace','ruin','spiral','archive','crypt','vault','well','outside','forge'].indexOf(p.room);
  const src=sheet.width/3,r=n<3?249:191;
  oval(p.x,p.y,85,40,'#0804007d');
  g.drawImage(sheet,(n%3)*src,Math.floor(n/3)*src,src,src,p.x-r/2,p.y-r+26,r,r);
}
