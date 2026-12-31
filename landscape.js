'use strict';
// Static masonry is cached around the camera. All moving objects and lighting
// remain in world space, including while the camera crosses a threshold.
const lightMap=document.createElement('canvas');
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
      const sky=c.createLinearGradient(0,-119,0,-44);
      sky.addColorStop(0,'#182137');sky.addColorStop(1,'#83b6cc');
      c.fillStyle=sky;c.strokeStyle='#756f64';c.lineWidth=5;
      c.beginPath();c.arc(50,-92,26,Math.PI,0);c.lineTo(76,-44);c.lineTo(24,-44);c.closePath();c.stroke();c.fill();
      for(let u=32;u<=68;u+=12){
        c.fillStyle='#27242b';c.fillRect(u,-109,5,65);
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
// Small reusable pieces for the temple. Marble veins, leaded panes and
// the rose inlay are drawn once, never in the frame-by-frame lighting pass.
const sanctuary=new Map();
function panelArt(key,w,h,paint){
  let image=sanctuary.get(key);
  if(!image){
    image=document.createElement('canvas');
    image.width=w;image.height=h;
    const c=image.getContext('2d');
    paint(c);sanctuary.set(key,image);
  }
  return image;
}
function marble(t,pale){
  const seed=t.variant%4;
  // Both colours share the same relief. Stone veins are low frequency:
  // sample a smaller field and keep the inlaid bevels at full resolution.
  const relief=panelArt('veins'+seed,96,96,c=>{
    const im=c.createImageData(96,96),pixels=im.data;
    let state=seed;
    for(let j=0;j<96;j++)for(let i=0;i<96;i++){
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      const x=i*5/3,y=j*5/3,f=x*.019-y*.016+seed*5;
      const u=x+y*.72+11*Math.sin(f*2)+5*Math.sin(f*6)+Math.sin(f*21)+seed*74;
      const v=Math.sin(u*.039+Math.sin(f*3)*.28);
      const vein=Math.abs(v)*24;
      const tone=(state>>>28)-8+8*v+3*Math.sin(u*.135)+34/(1+vein*vein)-12/(1+Math.abs(vein-3));
      const k=(i+96*j)*4;
      pixels[k]=57+tone;pixels[k+1]=63+tone;pixels[k+2]=82+tone;pixels[k+3]=255;
    }
    c.putImageData(im,0,0);
  });
  return panelArt('slab'+pale+seed,160,160,c=>{
    c.drawImage(relief,0,0,160,160);
    if(pale){
      c.globalCompositeOperation='lighter';c.fillStyle='#393631';c.fillRect(0,0,160,160);
      c.globalCompositeOperation='source-over';
    }
    c.strokeStyle='#181328';c.lineWidth=2.6;c.strokeRect(1,1,158,158);
    c.strokeStyle='#cfc6b289';c.lineWidth=1.5;c.strokeRect(3,3,154,154);
    if(!pale){
      c.strokeStyle='#d5ad6048';c.lineWidth=1.1;c.strokeRect(9,9,142,142);
      c.fillStyle='#c3a26a';
      for(let n=0;n<4;n++){
        c.beginPath();c.moveTo(5,5);c.lineTo(20,5);c.lineTo(5,20);c.fill();
        c.translate(160,0);c.rotate(Math.PI/2);
      }
    }
  });
}
function naveStone(c,t,rooms,u,v){
  const a=rooms[t.room]||rooms[t.link.a],di=t.i-a.i,dj=t.j-a.j;
  const across=t.room?a.w>=a.h:rooms[t.link.b]&&rooms[t.link.b].i!==a.i;
  const n=across?dj:di;
  const runner=!n&&(!t.room||['cell','prison','court','chapel'].includes(t.room)||a.kind==='shrine');
  const pale=!!t.room&&((di+dj)&1)===0&&n!==0;
  c.drawImage(marble(t,pale),u-51,v-51,102,102);
  if(!runner){
    if(floorTint[t.room]){c.fillStyle=floorTint[t.room];c.fillRect(u-50,v-50,100,100);}
    return;
  }
  const carpet=panelArt('velvet',156,156,s=>{
    const silk=s.createLinearGradient(0,0,0,156);
    ['#4b1528','#9c3141','#631128','#88253d','#4d0d21'].forEach((col,i)=>silk.addColorStop(i/4,col));
    s.fillStyle=silk;s.fillRect(0,0,156,156);
    for(const y of [3,10,25,130,145,152]){
      s.fillStyle='#d2ac69';s.fillRect(0,y,156,1.5);
    }
    for(let x=0;x<156;x+=12)for(const y of [18,138]){
      s.beginPath();s.moveTo(x,y);s.lineTo(x+6,y-5);s.lineTo(x+12,y);s.lineTo(x+6,y+5);s.closePath();
      s.fillStyle='#c8954c';s.fill();
    }
    s.translate(78,78);s.strokeStyle='#d9a55b9c';s.lineWidth=1.4;
    for(let i=0;i<8;i++){
      s.rotate(Math.PI/4);s.beginPath();s.moveTo(0,5);s.quadraticCurveTo(12,16,0,39);
      s.quadraticCurveTo(-12,16,0,5);s.stroke();
    }
  });
  c.save();c.translate(u,v);if(!across)c.rotate(Math.PI/2);
  c.fillStyle='#120407ad';c.fillRect(-51,-43,102,88);
  c.drawImage(carpet,-51,-42,102,84);c.restore();
}
function lancet(c,x,y,r,h){
  c.beginPath();c.moveTo(x-r,y);c.lineTo(x-r,y-h+r*1.6);
  c.quadraticCurveTo(x-r,y-h+r*.62,x,y-h);
  c.quadraticCurveTo(x+r,y-h+r*.62,x+r,y-h+r*1.6);
  c.lineTo(x+r,y);c.closePath();
}
const windowGlass=[
  ['#27487c','#54dbf6','#b4e6ff','#9156db'],
  ['#561a50','#e93872','#ffb754','#9462ff'],
  ['#343580','#9f77ff','#f1cbff','#328ac1']
];
function choirTrim(fill,levels){
  for(const y of levels){
    fill(-1,y,102,8,'#191520');fill(-1,y,102,5,'#554c55');fill(-1,y,102,1.6,'#c3aa7f');
  }
}
function glassBay(index){
  return panelArt('glass'+index,240,500,c=>{
    c.scale(2,2);c.translate(10,246);
    const fill=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
    fill(-1,-230,102,232,'#343047');
    c.globalAlpha=.28;c.drawImage(maps.brick,310,80,285,595,0,-229,100,229);c.globalAlpha=1;
    const glass=windowGlass[index%3];
    for(const [r,h,width,col] of [[42,177,6,'#13121c'],[40,175,3,'#a69b8b'],[36,169,3,'#5f5e78'],[32,163,2,'#ab895c']]){
      lancet(c,50,-36,r,h);
      c.fillStyle='#181526';c.fill();c.lineWidth=width;c.strokeStyle=col;c.stroke();
    }
    for(const x of [35,65]){
      lancet(c,x,-43,12,103);c.strokeStyle='#a69277';c.lineWidth=2;c.stroke();
      c.save();c.clip();
      fill(x-12,-149,24,108,'#111328');
      for(let n=0;n<12;n++)for(const k of [-1,0,1]){
        const u=x+k*10,v=-45-10*n-(k?5:0);
        c.beginPath();c.moveTo(u,v-9);c.lineTo(u+5,v);c.lineTo(u,v+9);c.lineTo(u-5,v);
        c.fillStyle=index===3?'#283047':glass[(n+Math.abs(k)+Number(x===65))%4];c.fill();
        c.lineWidth=1.5;c.strokeStyle='#21192c';c.stroke();
      }
      c.restore();
    }
    c.save();c.translate(50,-158);
    for(let i=0;i<8;i++){
      c.rotate(TAU/8);lancet(c,0,-3,5,16);
      c.fillStyle=index===3?'#322939':glass[i%3+1];c.fill();
      c.lineWidth=1.2;c.strokeStyle='#af936e';c.stroke();
    }
    c.beginPath();c.arc(0,0,4,0,TAU);c.fillStyle='#fee2a4';c.fill();c.restore();
    if(index!==3){
      c.globalCompositeOperation='lighter';
      const light=c.createRadialGradient(50,-113,1,50,-113,82);
      light.addColorStop(0,glass[1]+'52');light.addColorStop(1,glass[1]+'00');
      fill(0,-208,100,180,light);c.globalCompositeOperation='source-over';
    }
    choirTrim(fill,[-230,-222,-33,-17,-8]);
    for(const x of [0,100]){
      fill(x-7,-230,14,230,'#100f1d');fill(x-5,-228,10,228,'#403a52');
      fill(x-3,-219,3,199,'#7a7081');fill(x+2,-216,1,201,'#d0b47d');
      for(const y of [-225,-210,-46,-37,-17,-9]){
        fill(x-9,y,18,7,'#332938');fill(x-9,y,18,3,'#aca28f');
      }
    }
  });
}
const glassTints={ruin:1,solace:0,spiral:2,court:1,cistern:0,chapel:2};
// A gate runs through the centre of its diamond. Its far post stands
// against masonry. Across the near post the next diamond (+1,+1) shares
// its screen x, so a tall bay there would hide the open passage.
function choirFace(run,t,side){
  if(side<2)return 'parapet';
  if(t.gate)return t.gate.exit&&side===3?'exit':'jamb';
  const behind=run.terrain.tile(t.i-1,t.j-1);
  if(behind?.link&&visibleTile(run,behind))return 'parapet';
  // A full-height window also reaches the flanks of the hall, where
  // floor props and feet would otherwise appear to float on the glass.
  const corner=run.terrain.tile(t.i-1+axes[side][0],t.j-1+axes[side][1]);
  if(corner?.link&&visibleTile(run,corner))return 'rail';
  const hall=run.terrain.tile(t.i-2,t.j-2);
  return hall?.link&&visibleTile(run,hall)?'rail':'glass';
}
function chapelRail(){
  return panelArt('rail',240,212,c=>{
    c.scale(2,2);c.translate(10,102);
    const fill=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
    fill(-1,-93,102,94,'#2b283c');
    for(let n=0;n<3;n++){
      const x=18+32*n;
      lancet(c,x,-16,12,59);
      c.fillStyle='#141120';c.fill();c.strokeStyle='#a6947d';c.lineWidth=1.5;c.stroke();
      lancet(c,x,-20,9,51);c.strokeStyle='#504859';c.stroke();
      c.fillStyle='#c19f6b';c.beginPath();c.arc(x,-56,2,0,TAU);c.fill();
    }
    choirTrim(fill,[-96,-87,-11]);
  });
}
function gateBay(exit){
  return panelArt(exit?'portal':'jamb',240,500,c=>{
    c.scale(2,2);c.translate(10,246);
    const fill=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
    fill(-1,-230,102,232,'#302b40');
    c.globalAlpha=.44;c.drawImage(maps.brick,310,80,285,595,0,-229,100,229);c.globalAlpha=1;
    if(exit){
      for(const [r,h,width,col] of [[45,208,6,'#161421'],[43,205,3,'#b6905f'],[38,198,5,'#61586a'],[35,193,2,'#bda983']]){
        lancet(c,50,0,r,h);
        c.fillStyle='#0a0914';c.fill();c.lineWidth=width;c.strokeStyle=col;c.stroke();
      }
      for(let n=0;n<6;n++){
        fill(15+4*n,-9*n-7,70-8*n,7,'#191725');
        fill(15+4*n,-9*n-7,70-8*n,1.5,'#605468');
      }
    }else{
      // The portcullis slides against a grooved pier between both halls.
      for(const x of [0,50,100]){
        fill(x-9,-219,18,219,'#181725');fill(x-6,-219,12,219,'#403950');
        fill(x-5,-219,2,219,'#7f7280');fill(x+2,-219,2,219,'#282339');
        for(const y of [-216,-206,-24,-14]){
          fill(x-10,y,20,7,'#181625');fill(x-10,y,20,4,'#615767');fill(x-10,y,20,1.5,'#c1a470');
        }
      }
    }
    choirTrim(fill,[-230,-222]);
  });
}
const glassTone=t=>t.variant%4===3?3:glassTints[t.room]??t.variant%3;
function choirWall(c,t,side,face){
  const [x,y,skew]=[[0,62,-ISO],[-100,0,ISO],[-100,0,-ISO],[0,-62,ISO]][side];
  c.save();c.translate(t.x+x,t.y+y);c.transform(1,skew,0,1,0,0);
  if(face==='jamb'||face==='exit'){
    c.drawImage(gateBay(face==='exit'),-10,-246,120,250);
  }else if(face==='rail'){
    c.drawImage(chapelRail(),-10,-102,120,106);
  }else if(face==='glass'){
    const hue=glassTone(t);
    c.drawImage(glassBay(hue),-10,-246,120,250);
    if(hue!==3){
      c.globalCompositeOperation='lighter';
      const col=windowGlass[hue][1],beam=c.createLinearGradient(0,-136,0,106);
      beam.addColorStop(0,col+'34');beam.addColorStop(.61,col+'12');beam.addColorStop(1,col+'00');
      c.fillStyle=beam;c.beginPath();c.moveTo(23,-132);c.lineTo(76,-132);
      c.lineTo(115,112);c.lineTo(21,112);c.fill();
    }
  }else{
    c.fillStyle='#232239';c.fillRect(-1,-44,102,45);
    for(const y of [-44,-39,-11]){c.fillStyle='#91846c';c.fillRect(-1,y,102,2);}
    c.fillStyle='#696378';c.fillRect(0,-36,100,4);
    c.fillStyle='#191927';c.fillRect(0,-44,4,44);
    c.fillStyle='#c1a470';c.fillRect(4,-44,1.5,44);
  }
  c.restore();
}
function roseFloor(c,a){
  const tint=DEITIES[a.key]?.color||(a.key==='court'?'#c84d5c':'#bda478');
  const rose=panelArt('rose'+tint,600,600,s=>{
    s.translate(300,300);
    const ring=(r,w,col,fill)=>{
      s.beginPath();s.arc(0,0,r,0,TAU);
      if(fill){s.fillStyle=fill;s.fill();}
      s.strokeStyle=col;s.lineWidth=w;s.stroke();
    };
    ring(292,6,'#796345','#302e45');
    ring(281,3,'#c2b087');ring(257,2,'#ba9656');ring(248,5,'#77768a','#191932');
    for(let i=0;i<24;i++){
      s.rotate(TAU/24);
      lancet(s,0,-64,21,167);
      s.fillStyle=i%2?'#5b304b':'#343c67';s.fill();s.lineWidth=3;s.strokeStyle='#b8a47e';s.stroke();
      lancet(s,0,-87,10,112);s.fillStyle='#22213a';s.fill();s.lineWidth=1.5;s.stroke();
      s.beginPath();s.moveTo(0,265);s.lineTo(28,270);s.lineTo(0,275);s.lineTo(-28,270);
      s.fillStyle=i%2?'#998269':'#c6a472';s.fill();
    }
    ring(122,4,'#b8a277','#28253c');ring(115,2,'#796239');
    for(let i=0;i<16;i++){
      s.rotate(TAU/16);s.beginPath();s.moveTo(-10,39);s.lineTo(0,i%2?69:106);s.lineTo(10,39);
      s.fillStyle=tint;s.fill();
    }
    ring(47,4,tint,'#171724');ring(33,1,tint);
  });
  c.save();c.translate(a.x,a.y);c.scale(1,ISO);c.globalAlpha=.89;
  c.drawImage(rose,-280,-280,560,560);c.restore();
}

// Window patterns, torchlight on the ground and cast shadows are all
// painted into the same page as the floor, before the props and figures.
function windowSpill(tone){
  return panelArt('spill'+tone,248,100,s=>{
    const glass=windowGlass[tone],hue=glass?glass[1]:'#85c8fc';
    s.translate(0,50);
    const pool=s.createRadialGradient(118,0,6,118,0,135);
    pool.addColorStop(0,hue+'30');pool.addColorStop(1,hue+'00');
    s.fillStyle=pool;s.fillRect(0,-50,248,100);
    if(glass){
      for(const side of [-1,1])for(let n=0;n<8;n++)for(let i=-1;i<=1;i++){
        const x=58+n*17+(i?8:0),y=side*19+i*9;
        const col=glass[(n+Math.abs(i)+Number(side>0))%4];
        s.beginPath();s.moveTo(x-15,y);s.lineTo(x,y-5);s.lineTo(x+15,y);s.lineTo(x,y+5);
        s.fillStyle=col+'2f';s.fill();
      }
      s.save();s.translate(211,0);
      for(let j=0;j<8;j++){
        s.rotate(TAU/8);s.beginPath();s.ellipse(13,0,10,4,0,0,TAU);
        s.fillStyle=glass[j%3+1]+'38';s.fill();
      }
      s.restore();
    }else{
      const bars=s.createLinearGradient(0,0,223,0);
      for(const [k,a] of [[0,'00'],[.35,'45'],[.77,'2e'],[1,'00']])bars.addColorStop(k,hue+a);
      s.fillStyle=bars;
      for(let j=-2;j<=2;j++)s.fillRect(0,j*12-4,224,8);
    }
    const soft=s.createLinearGradient(0,-50,0,50);
    for(const [k,a] of [[0,0],[.2,1],[.8,1],[1,0]])soft.addColorStop(k,'rgba(0,0,0,'+a+')');
    s.globalCompositeOperation='destination-in';s.fillStyle=soft;s.fillRect(0,-50,248,100);
  });
}
function floorLight(c,run,edges,cells,x,y,w,h){
  const temple=run.temple;
  c.save();c.beginPath();
  for(const t of cells){
    if(t.pit||t.x<x-102||t.x>x+w+102||t.y<y-64||t.y>y+h+64)continue;
    c.moveTo(t.x-101,t.y);c.lineTo(t.x,t.y-63);c.lineTo(t.x+101,t.y);c.lineTo(t.x,t.y+63);c.closePath();
  }
  c.clip();c.globalCompositeOperation='lighter';
  const ember=panelArt('ember',320,200,s=>{
    s.translate(160,100);s.scale(1,ISO);
    const fire=s.createRadialGradient(0,0,4,0,0,160);
    fire.addColorStop(0,'#ffab52a1');fire.addColorStop(.24,'#ff852258');
    fire.addColorStop(.65,'#eb5c0920');fire.addColorStop(1,'#cf4e0000');
    s.fillStyle=fire;s.fillRect(-160,-160,320,320);
  });
  for(const p of run.terrain.lights){
    if(p.kind!=='torch'||p.x<x-264||p.x>x+w+264||p.y<y-165||p.y>y+h+165||!visibleTile(run,run.terrain.grid[p.id]))continue;
    const r=temple?197:264;
    c.drawImage(ember,p.x-r,p.y-r*ISO,2*r,2*r*ISO);
  }
  for(const [t,side] of edges){
    if(side<2||t.gate)continue;
    if(temple){
      if(choirFace(run,t,side)!=='glass'||glassTone(t)===3)continue;
    }else if(t.variant%5!==1||t.room&&t.variant%6===0)continue;
    // Project inward along the room's own axes. The sill, shafts and
    // reflected lattice meet at the same coordinates on either wall.
    const dir=side===2?1:-1;
    c.save();c.transform(dir,ISO,-dir,ISO,t.x-dir*50,t.y-31);
    c.drawImage(windowSpill(temple?glassTone(t):'bars'),0,-50);c.restore();
  }
  c.restore();
}

// Four pixels of bleed on each side keep strokes continuous at the seams.
function paintPage(run,page,ox,oy){
  const {scale,edge,ready,tiles,temple}=scenery,f=run.terrain;
  const x=(ox-4)/scale,y=(oy-4)/scale,w=(edge+8)/scale,h=w;
  const cells=[],edges=[],pits=[];
  // A secret hall replaces windows up to two diamonds in front of it.
  // Include every source whose projected footprint reaches this page,
  // and hidden neighbours which may suppress a window on discovery.
  const topMargin=temple?2*124+180:244;
  page.blocks=[];page.secrets=[];
  for(const t of tiles){
    if(t.x<x-370||t.x>x+w+370||t.y<y-topMargin||t.y>y+h+316)continue;
    if(!visibleTile(run,t)){page.secrets.push(t);continue;}
    if(t.y>=y-180&&t.x>=x-264&&t.x<=x+w+264)cells.push(t);
  }
  if(!cells.length){page.empty=true;return;}
  page.empty=false;
  const image=page.image||(page.image=document.createElement('canvas'));
  if(image.width!==edge+8)image.width=image.height=edge+8;
  const c=image.getContext('2d',{alpha:false});
  c.setTransform(scale,0,0,scale,4-ox,4-oy);
  c.fillStyle=temple?'#0a0a17':'#101217';c.fillRect(x-1,y-1,w+2,h+2);
  c.save();c.transform(1,ISO,-1,ISO,0,0);
  for(const t of cells){
    if(t.pit){pits.push(t);continue;}
    const u=t.i*100,v=t.j*100;
    for(let side=0;side<4;side++){
      const [di,dj]=axes[side];
      if(!visibleTile(run,f.tile(t.i+di,t.j+dj)))edges.push([t,side]);
    }
    if(t.x<x-103||t.x>x+w+103||t.y<y-65||t.y>y+h+65)continue;
    if(temple&&ready){naveStone(c,t,run.rooms,u,v);continue;}
    // Transform only the individual stone instead of clipping a giant
    // repeating texture against hundreds of overlapping diamonds.
    if(ready){
      const step=maps.stone.naturalWidth/7;
      c.drawImage(maps.stone,(t.i%7)*step,(t.j%7)*step,step,step,u-51,v-51,102,102);
    }else{
      c.fillStyle='#565357';c.fillRect(u-51,v-51,102,102);
    }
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
    if(!t.room){c.fillStyle='#1618244f';c.fillRect(u-50,v-50,100,100);}
  }
  for(const [t,side] of edges){
    if(t.x<x-104||t.x>x+w+104||t.y<y-65||t.y>y+h+65)continue;
    c.save();c.translate(t.i*100,t.j*100);c.rotate(side*Math.PI/2);
    const shadow=c.createLinearGradient(-53,0,50,0);
    shadow.addColorStop(0,'#00000000');shadow.addColorStop(.69,'#08080649');shadow.addColorStop(1,'#000008d0');
    c.fillStyle=shadow;c.fillRect(-53,-50,103,100);
    c.fillStyle='#8c827442';c.fillRect(29,-50,3,100);c.restore();
  }
  c.restore();
  if(run.arena)arenaFloor(c,run.area);
  else for(const a of Object.values(run.rooms)){
    if(a.x<x-340||a.x>x+w+340||a.y<y-210||a.y>y+h+210)continue;
    if(temple&&a.kind!=='secret')roseFloor(c,a);
    else if(a.kind==='shrine'||['cell','court','chapel'].includes(a.key))sigil(c,a);
  }
  if(ready)floorLight(c,run,edges,cells,x,y,w,h);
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
    const column=p.kind==='column',range=column?303:140;
    if(!column&&p.kind!=='barrel'&&p.kind!=='crate')continue;
    if(p.x<x-range||p.x>x+w+range||p.y<y-range*ISO||p.y>y+h+range*ISO||!visibleTile(run,f.grid[p.id]))continue;
    let source=scenery.sources.get(p);
    if(!source){
      const light=closest(p,f.lights.filter(q=>q.room===p.room));if(!light)continue;
      source={facing:angle(light,p),rim:Math.sign(light.x-p.x)};
      scenery.sources.set(p,source);
    }
    if(!column)page.blocks.push(p);
    c.save();c.translate(p.x,p.y);c.scale(1,ISO);c.rotate(source.facing);
    const cast=panelArt('occlusion',308,204,s=>{
      // Contact is sharp. The shadow broadens and fades away from the base.
      const shade=s.createLinearGradient(0,0,308,0);
      shade.addColorStop(0,'#07050dd6');shade.addColorStop(.53,'#0907126a');shade.addColorStop(1,'#08071400');
      s.translate(0,102);s.fillStyle=shade;
      for(let i=0;i<5;i++){
        const width=79+i*5;
        s.globalAlpha=.32;s.beginPath();s.moveTo(0,-49);s.lineTo(308,-width);
        s.lineTo(308,width);s.lineTo(0,49);s.fill();
      }
    });
    if(column)c.drawImage(cast,0,-94,280,188);else c.drawImage(cast,0,-69,112,138);
    c.restore();
  }
  for(const [t,side] of edges){
    if(t.x<x-116||t.x>x+w+116||t.y<y-123||t.y>y+h+(temple?296:238))continue;
    if(temple&&ready)choirWall(c,t,side,choirFace(run,t,side));else wall(c,t,side);
  }
  // Soften the local stone texture before dynamic shadows and light pools.
  if(!temple){c.fillStyle='#60567412';c.fillRect(x,y,w,h);}
}
// Cache a small moving neighbourhood. Warm a single unseen page per
// frame, prioritising the border closest to entering the viewport.
function landscape(run){
  const f=run.terrain,v=view,ww=v.w/v.s,hh=v.h/v.s;
  const ready=!!(maps.stone.complete&&maps.brick.complete&&maps.stone.naturalWidth&&maps.brick.naturalWidth);
  const temple=!!run.temple,scale=v.s*v.dpr,edge=Math.ceil(512*scale),span=edge/scale;
  if(!scenery||scenery.f!==f||scenery.ready!==ready||scenery.temple!==temple||scenery.scale!==scale){
    scenery={f,ready,temple,scale,edge,revision:f.revision,tiles:f.tiles.slice().sort((a,b)=>a.y-b.y),
      pages:new Map(),sources:new WeakMap(),spares:[],tick:0};
  }
  const {pages,spares}=scenery;
  if(scenery.revision!==f.revision){
    scenery.revision=f.revision;
    for(const [id,p] of pages){
      if(p.blocks.some(b=>b.kind==='debris')||p.secrets.some(t=>visibleTile(run,t))){
        pages.delete(id);spares.push(p);
      }
    }
  }
  const tick=++scenery.tick;
  function obtain(id,i,j){
    // Recycle canvases instead of reallocating backing stores on a long run.
    if(!spares.length&&pages.size>=capacity){
      let oldest;
      for(const entry of pages.values())if(!oldest||entry.used<oldest.used)oldest=entry;
      pages.delete(oldest.id);spares.push(oldest);
    }
    const p=spares.pop()||{};
    p.id=id;p.used=tick;
    paintPage(run,p,i*edge,j*edge);
    pages.set(id,p);
    return p;
  }
  const left=v.x-12,top=v.y-12,right=v.x+ww+12,bottom=v.y+hh+12;
  const i0=Math.floor(left/span),j0=Math.floor(top/span);
  const i1=Math.floor(right/span),j1=Math.floor(bottom/span);
  const capacity=Math.max((i1-i0+3)*(j1-j0+3),Math.min(88,Math.floor(15e6/((edge+8)**2))));
  // A 1:1 blit avoids resampling the entire viewport on every step.
  // Keep the original transform for actors, particles and light.
  const matrix=g.getTransform(),dx=Math.round(matrix.e),dy=Math.round(matrix.f);
  g.save();g.resetTransform();
  let missing=0,near=Infinity,next;
  for(let i=i0-1;i<=i1+1;i++)for(let j=j0-1;j<=j1+1;j++){
    const id=i+j*128,x=i*span,y=j*span;
    let p=pages.get(id);
    if(i<i0||j<j0||i>i1||j>j1){
      if(p)p.used=tick;
      else{
        const gap=Math.max(left-x-span,top-y-span,x-right,y-bottom);
        if(gap<near){near=gap;next={id,i,j};}
      }
      continue;
    }
    if(!p){p=obtain(id,i,j);missing++;}
    p.used=tick;
    if(p.empty){
      g.fillStyle=temple?'#0a0a17':'#16171e';g.fillRect(dx+i*edge-3,dy+j*edge-3,edge+6,edge+6);
    }else g.drawImage(p.image,dx+i*edge-4,dy+j*edge-4);
  }
  g.restore();
  if(!missing&&next)obtain(next.id,next.i,next.j);
}
// Baked floor lighting stays still. These small reflections belong to the
// moving figures and are painted under them, before the attack indicators.
const carriedFire={torch:'#ff852f',angelLight:'#ffe38c',hellfire:'#f02d93',ironSword:'#f75e1b'};
function footLight(a,lights,t){
  if(!a.hp)return;
  if(a.kind==='hero')for(const side of [1,-1]){
    const id=side>0?a.gear.weapon:a.gear.offhand,hue=carriedFire[id];
    if(!hue)continue;
    const active=a.combo===1&&a.gear.offhand?-1:1;
    const attack=a.swing&&side===active?Math.sin(Math.PI*a.swing):0;
    const reach=51+attack*57,spread=side*(34-attack*21);
    const x=Math.cos(a.dir),y=Math.sin(a.dir);
    const lamp=panelArt('carry'+id,160,112,s=>{
      s.translate(80,56);s.scale(1,.7);
      const grad=s.createRadialGradient(0,0,0,0,0,80);
      grad.addColorStop(0,hue+'7e');grad.addColorStop(.5,hue+'2a');grad.addColorStop(1,hue+'00');
      s.fillStyle=grad;s.fillRect(-80,-80,160,160);
    });
    const r=(id==='torch'?215:133)+attack*45;
    g.save();g.globalCompositeOperation='lighter';
    g.globalAlpha=.47+.24*attack+.048*Math.sin(t*14+side);
    g.drawImage(lamp,a.x+reach*x+spread*y-r,a.y+ISO*(reach*y-spread*x)-.7*r,2*r,1.4*r);g.restore();
  }
  // Blend shadows when passing between neighbouring lamps, so crossing
  // their midpoint does not suddenly flip a figure's shadow.
  for(const light of lights){
    const dx=a.x-light.x,dy=(a.y-light.y)/ISO,d2=dx*dx+dy*dy;
    if(d2>480**2||d2<20**2)continue;
    const d=Math.sqrt(d2),size=a.kind==='boss'?1.45:1;
    const shadow=panelArt('walker',160,54,s=>{
      s.translate(63,27);s.scale(1,.28);
      const ink=s.createRadialGradient(0,0,6,0,0,96);
      ink.addColorStop(0,'#120909');ink.addColorStop(.54,'#0908169d');ink.addColorStop(1,'#06061a00');
      s.fillStyle=ink;s.fillRect(-63,-96,160,192);
    });
    g.save();g.translate(a.x,a.y);g.scale(size,size*ISO);g.rotate(Math.atan2(dy,dx));
    g.globalAlpha=.58*(1-d/480);
    g.drawImage(shadow,-11,-27,82+d*.25,54);g.restore();
  }
}
function illuminance(run,t,lights){
  // An integer upscaling ratio keeps light edges still while moving, and
  // avoids a second costly interpolation across the full-size scene.
  const v=view,h=run.hero,f=run.terrain,divisor=v.dpr>1.25?3:2,k=v.s*v.dpr/divisor;
  const w=Math.ceil(canvas.width/divisor),height=Math.ceil(canvas.height/divisor);
  if(lightMap.width!==w||lightMap.height!==height){lightMap.width=w;lightMap.height=height;}
  const c=lightMap.getContext('2d',{alpha:false});
  c.resetTransform();c.fillStyle=run.temple?'#505680':'#48546c';c.fillRect(0,0,w,height);
  c.setTransform(k,0,0,k,-v.x*k,-v.y*k);c.globalCompositeOperation='lighter';
  function pool(x,y,r,col,a){
    const disc=panelArt('light'+col,192,192,s=>{
      const grad=s.createRadialGradient(96,96,0,96,96,96);
      grad.addColorStop(0,col);grad.addColorStop(.24,col+'da');grad.addColorStop(1,col+'00');
      s.fillStyle=grad;s.fillRect(0,0,192,192);
    });
    c.globalAlpha=a;c.drawImage(disc,x-r,y-r*.74,r*2,r*1.48);c.globalAlpha=1;
  }
  pool(h.x,h.y-50,606,run.temple?'#e2daff':'#ede7d0',.64);
  // Clip a broad directional light to the first solid along each ray.
  c.save();c.beginPath();c.moveTo(h.x,h.y);
  for(let n=-60;n<=60;n++){
    const theta=h.dir+n*.0215,r=1030-245*(n/60)**6;
    const dest={x:h.x+r*Math.cos(theta),y:h.y+r*ISO*Math.sin(theta)};
    const end=f.ray(h,dest)||dest;c.lineTo(end.x,end.y);
  }
  c.closePath();c.clip();
  // Fade the lateral boundaries of sight, not the silhouettes of cover.
  // A single feathered mask turns with the hero, independent of the seed.
  const sight=panelArt(run.temple?'naveSight':'torchSight',256,512,s=>{
    s.translate(0,256);
    const grad=s.createRadialGradient(0,0,45,0,0,256);
    const hue=run.temple?'#c4e2ff':'#ffedcd';
    grad.addColorStop(0,hue);grad.addColorStop(.36,hue+'e8');grad.addColorStop(1,hue+'00');
    s.fillStyle=grad;s.fillRect(0,-256,256,512);
    if(!s.createConicGradient)return;
    const edge=s.createConicGradient(0,0,0);
    for(const [pos,alpha] of [[0,1],[.126,1],[.17,.5],[.205,0],[.795,0],[.83,.5],[.874,1],[1,1]]){
      edge.addColorStop(pos,'rgba(0,0,0,'+alpha+')');
    }
    s.globalCompositeOperation='destination-in';s.fillStyle=edge;s.fillRect(0,-256,256,512);
  });
  c.translate(h.x,h.y);c.scale(1,ISO);c.rotate(h.dir);
  c.globalAlpha=.57;c.drawImage(sight,0,-1235,1235,2470);c.restore();
  pool(run.ally.x,run.ally.y-38,258,'#72d5ec',.33);
  if(run.arena)pool(run.area.x,run.area.y-80,820,'#cad6ff',.28);
  if(run.rider)pool(run.rider.x,run.rider.y-42,420,'#ff843a',.82);
  for(const d of run.doors){
    if(Math.abs(d.x-h.x)>v.w/v.s/2+240||Math.abs(d.y-h.y)>v.h/v.s/2+315||!visibleTile(run,f.grid[d.id]))continue;
    pool(d.x,d.y-65,205,d.exit?'#ffa42c':'#ffdc9c',.42+.26*d.progress);
  }
  for(const p of lights){
    const torch=p.kind==='torch';
    const color=torch?'#ff9c47':DEITIES[p.room]?.color||(p.room==='well'?'#86f9ff':'#ffb858');
    const flicker=.042*Math.sin(t*9+p.y)+.025*Math.sin(t*17+p.x);
    pool(p.x,p.y-64,torch?(run.temple?340:438)*(1+flicker):415,color,.95+flicker*.6);
  }
  for(const u of run.foes)if(u.wind||u.swing)pool(u.x,u.y-55,181,'#ffb06e',.38);
  c.globalCompositeOperation='source-over';
  g.save();g.resetTransform();g.globalCompositeOperation='multiply';
  g.imageSmoothingEnabled=false;g.drawImage(lightMap,0,0,w*divisor,height*divisor);g.restore();
  for(const p of lights){
    if(p.kind==='torch'&&run.temple){
      glow(p.x,p.y-111,138,'#f9a33e',.24+.041*Math.sin(t*12+p.x));
      glow(p.x,p.y-120,53,'#ffd196',.21);
    }else if(p.kind==='torch'){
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
  if(scenery?.temple)drawProp(g,p,0,true);
  g.drawImage(sheet,(n%3)*src,Math.floor(n/3)*src,src,src,p.x-r/2,p.y-r+26,r,r);
}
