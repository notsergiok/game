'use strict';
// World art stays at the same scale as collision data. A smaller screen pans
// across it, keeping the player's feet and the nearest threats in sight.
const canvas=document.getElementById('world');
const g=canvas.getContext('2d',{alpha:false});
const maps={};
for(const name of Object.keys(ROOM_ART)){
  maps[name]=new Image();
  maps[name].src='assets/'+name+'.webp';
}
const view={x:0,y:0,s:1,w:0,h:0,dpr:1};
function resize(){
  const v=view;
  v.dpr=Math.min(window.devicePixelRatio || 1,1.65,2160/innerWidth);
  v.w=innerWidth;v.h=innerHeight;
  canvas.width=Math.round(v.w*v.dpr);canvas.height=Math.round(v.h*v.dpr);
  v.s=Math.max(Math.min(v.w/WORLD_W,v.h/736),v.h/WORLD_H);
}
resize();window.addEventListener('resize',resize);
function worldPoint(x,y){
  return {x:x/view.s+view.x,y:y/view.s+view.y};
}
function camera(hero){
  const v=view,w=v.w/v.s,h=v.h/v.s;
  const span=WORLD_W-w;
  const dx=span<0?span/2:clamp(hero.x-w*.5,0,span);
  const dy=clamp(hero.y-h*.59,0,Math.max(0,WORLD_H-h));
  v.x=dx;v.y=dy;
}
function oval(x,y,w,h,fill,stroke,width=1){
  g.beginPath();g.ellipse(x,y,w,h,0,0,TAU);
  if(fill){g.fillStyle=fill;g.fill();}
  if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke();}
}
function glow(x,y,r,col,a){
  const grad=g.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,col);grad.addColorStop(1,'transparent');
  g.save();g.globalAlpha*=a;g.globalCompositeOperation='lighter';
  g.fillStyle=grad;g.fillRect(x-r,y-r,r*2,r*2);g.restore();
}
function line(x,y,ex,ey,c,w){
  g.beginPath();g.moveTo(x,y);g.lineTo(ex,ey);g.strokeStyle=c;g.lineWidth=w;g.stroke();
}
function diamond(x,y,r,fill,stroke){
  g.beginPath();g.moveTo(x-r,y);g.lineTo(x,y-r);g.lineTo(x+r,y);g.lineTo(x,y+r);g.closePath();
  g.fillStyle=fill;g.fill();
  if(stroke){g.strokeStyle=stroke;g.lineWidth=1;g.stroke();}
}
const FX={
  dots:[],waves:[],words:[],marks:[],shake:0,red:0,freeze:0,
  reset(){
    for(const k of ['dots','waves','words','marks'])this[k]=[];
    this.red=this.shake=this.freeze=0;
  },
  burst(a,color,n=15,spd=220,z=52){
    for(let i=0;i<n;i++){
      const dir=rand(0,TAU),v=rand(.2,1)*spd;
      const t=rand(.19,.62);
      this.dots.push({x:a.x,y:a.y,z,dx:Math.cos(dir)*v,dy:Math.sin(dir)*v*ISO,
        dz:rand(0,spd*.95),t,life:t,color,w:rand(1,3.8)});
    }
  },
  wave(a,color,r=120){
    this.waves.push({x:a.x,y:a.y,t:.38,color,r});
  },
  mark(a){
    for(let i=0;i<18;i++){
      const dir=rand(0,TAU),r=rand(4,48);
      this.marks.push([a.x+r*Math.cos(dir),a.y+r*ISO*Math.sin(dir),Math.random()*65/r+1]);
    }
    this.marks.push([a.x,a.y,21]);
  },
  text(a,value,color='#ffe3a2',size=23){
    this.words.push({x:a.x+rand(-19,19),y:a.y-109,c:color,v:value,t:.84,size});
  },
  update(dt){
    this.shake=Math.max(0,this.shake-dt*47);this.red=Math.max(0,this.red-dt*1.6);
    this.dots=this.dots.filter(p=>{
      p.x+=dt*p.dx; p.y+=dt*p.dy;p.z+=dt*p.dz;p.dz-=dt*800;
      p.t-=dt;return p.t>0 && p.z>0;
    });
    this.waves=this.waves.filter(p=>(p.t-=dt)>0);
    this.words=this.words.filter(p=>(p.t-=dt)>0);
  }
};
const dust=Array.from({length:138},()=>[rand(0,WORLD_W),rand(0,WORLD_H),rand(0,TAU),rand(.35,1.4)]);
function ambient(run,t){
  for(const [x,y,size=1] of run.area.fires){
    const flicker=.54+.15*Math.sin(t*7+x)+.13*Math.sin(t*14.9+y)+.16*Math.sin(t*21-x);
    glow(x,y-5,107*size,'#f66010',flicker*.44);
    glow(x,y,29*size,'#ffb22b',flicker*.72);
    for(let j=0;j<10;j++){
      const life=(t*(.35+.23*Math.sin(j))+j*.31+x*.1)%1;
      const px=x+Math.sin(j*23+life*3)*size*(7+life*18);
      const py=y+10-life*120*size;
      g.fillStyle='rgba(255,176,54,'+(1-life)+')';
      g.fillRect(px,py,size*1.45,size*3);
    }
  }
  const snowy=run.map==='court'||run.map==='bridge';
  for(const [x,y,k,r] of dust){
    g.fillStyle='rgba('+(snowy?'221,237,254':'255,216,151')+','+(.32+.26*Math.sin(t*1.55+k))+')';
    const dx=x+Math.sin(k+t*.41)*21;
    const dy=(y+WORLD_H+(snowy?1:-1)*t*(snowy?58:13)*r%WORLD_H)%WORLD_H;
    if(snowy)line(dx,dy,dx-2*r,dy+4*r,g.fillStyle,2);
    else g.fillRect(dx,dy,r*1.55,r*1.55);
  }
}
function ring(a,t,isHero){
  const radius=isHero?48:36, col=isHero?'#ffd780':'#74e6e5';
  g.save();g.translate(a.x,a.y); g.scale(1,.51);
  g.globalCompositeOperation='lighter';
  g.globalAlpha=isHero?.84:.58;
  g.beginPath(); g.arc(0,0,radius,0,TAU);
  g.strokeStyle=col;g.shadowColor=col;g.shadowBlur=6;g.lineWidth=1.65;g.stroke();
  g.shadowBlur=0;g.globalAlpha*=.78;
  if(isHero){
    for(let i=0;i<4;i++){
      const r=i*TAU/4+t*.16;
      g.beginPath();g.arc(0,0,radius+4,r+.1,r+Math.PI*.5-.1);g.lineWidth=1;g.stroke();
      diamond(Math.cos(r)*(radius+3),Math.sin(r)*(radius+3),3.7,col);
    }
  }
  g.restore();
}
function sector(a,progress,r,cone,col){
  g.save();g.translate(a.x,a.y);g.scale(1,ISO);g.rotate(a.dir);
  g.beginPath();g.moveTo(0,0);g.arc(0,0,r,-cone,cone);g.closePath();
  g.fillStyle=col;g.globalAlpha=.13;g.fill();g.strokeStyle=col;g.lineWidth=2;g.globalAlpha=.72;g.stroke();
  g.beginPath();g.moveTo(0,0);g.arc(0,0,r*progress,-cone,cone);g.closePath();
  g.globalAlpha=.28;g.fill();g.restore();
}
function ground(a,t){
  if(!a.hp)return;
  const self=a.kind==='hero',ally=a.kind==='ally';
  if(a.wind){
    const bow=a.kind==='archer';
    if(a.salvo){
      for(let j=-2;j<=2;j++)sector({...a,dir:a.dir+j*.27},1-a.wind/a.prep,860,.023,'#ff6337');
    }else sector(a,1-a.wind/a.prep,bow?840:a.reach,bow?.031:a.spin?Math.PI:1.36,'#ff4829');
  }
  if(a.block)sector(a,1,80,1.6,a.parry?'#fff5b5':'#63bdff');
  if(self||ally){
    glow(a.x,a.y-40,135,self?'#ffb62d':'#3ebcb0',self?.16:.13);
    ring(a,t,self);
  }
  g.save();g.translate(a.x,a.y);
  const r=a.r*1.8;
  g.transform(1,0,0,.49,0,0);
  const grad=g.createRadialGradient(0,0,3,0,0,r*1.45);
  grad.addColorStop(0,'rgba(0,0,0,.94)');grad.addColorStop(.58,'rgba(0,0,0,.55)');grad.addColorStop(1,'transparent');
  oval(0,0,r*1.45,r*1.45,grad);
  g.restore();
}
function swingFX(a){
  const p=a.swing;
  if(a.salvo||p<.19||p>.82||a.kind==='ally'||a.kind==='archer')return;
  const isHero=a.kind==='hero', heavy=a.combo===2;
  const r=isHero?(a.strike?.range||a.stats.range):a.reach;
  const col=isHero?(a.strike?.style==='hell'?'#d935eb':a.strike?.style==='light'?'#fffbd9':heavy?'#ffb236':'#ffdd8e'):'#ff6638';
  g.save();g.translate(a.x,a.y-36);g.scale(1,ISO);
  g.rotate(a.dir);if(a.combo===1)g.scale(1,-1);
  const part=(p-.19)/.63;
  const arc=isHero && p>=.4 && a.arc?a.arc:heavy?(a.spin||a.perks.has('reach')?Math.PI:1.83):1.41;
  const start=-arc+2*arc*Math.max(0,part*1.52-.52), end=-arc+2*arc*Math.min(1,part*1.52);
  g.globalAlpha=Math.sin(part*Math.PI)*.82;
  g.globalCompositeOperation='lighter';
  const grad=g.createRadialGradient(0,0,0,0,0,r);
  grad.addColorStop(0,'transparent');grad.addColorStop(.68,'transparent');grad.addColorStop(.96,col);grad.addColorStop(1,'#ffffde');
  g.fillStyle=grad;g.beginPath();g.arc(0,0,r,start,end);g.arc(0,0,r*.58,end,start,true);g.fill();
  g.beginPath();g.arc(0,0,r+4,start-.1,end);g.lineWidth=2;g.strokeStyle=col;g.stroke();g.restore();
}
function actor(a,t){
  if(!a.hp){
    if(a.kind==='ally'){
      diamond(a.x,a.y-15,18,'#0e2426','#86ccc4');label(Math.ceil(a.revive),a.x,a.y-10,'#bafff8',17);
    }
    return;
  }
  g.save();g.translate(a.x,a.y);
  const hero=a.kind==='hero', friend=hero||a.kind==='ally', boss=a.kind==='boss';
  const scale=hero?1.12:1.08;
  g.scale(scale,scale);
  if(a.entry)g.globalAlpha=Math.max(.08,1-a.entry*2);
  if(a.dodge){
    const dx=Math.cos(a.dir),dy=Math.sin(a.dir)*ISO;
    for(let i=1;i<=5;i++){
      line(-dx*85,-12-i*10-dy*85,0,-12-i*10,'#ffe9b360',i%3+1);
    }
  }
  if(a.wind){
    g.translate(-3*Math.cos(a.dir),0);
    glow(0,-54,87,'#ff4a19',.43);
  }
  drawActor(g,a,t);
  if(a.hurt)glow(0,-54,76,hero?'#ff3e1a':'#fff3d4',.63*a.hurt);
  if(a.slow)glow(0,-34,56,'#67d3ff',.37);
  if(a.burn)glow(0,-29,66,'#ff4400',.63);
  if(a.poison)glow(0,-45,60,'#a4df36',.34);
  g.restore();
  swingFX(a);
  if(!friend){
    const y=a.y-(boss?181:a.kind==='brute'?141:124);
    if(!boss){
      const w=a.kind==='brute'?78:64;
      g.shadowColor='#080504';g.shadowBlur=4;
      g.fillStyle='#160d0a';g.fillRect(a.x-w/2-2,y-2,w+4,9);
      g.shadowBlur=0;
      g.strokeStyle='#98714c';g.lineWidth=1;g.strokeRect(a.x-w/2-1,y-1,w+2,7);
      const blood=g.createLinearGradient(0,y,0,y+5);
      blood.addColorStop(0,'#ff7952');blood.addColorStop(.35,'#d63722');blood.addColorStop(1,'#7f1007');
      g.fillStyle=blood;g.fillRect(a.x-w/2,y,w*a.hp/a.max,5);
    }
    if(a.wind)label('!',a.x,y-6,'#ffc177',28);
    if(a.stun)label('✦',a.x,y-6,'#fff2a1',24);
  }
}
function label(value,x,y,color,size){
  g.save();g.font='600 '+size+'px Spectral, serif';g.textAlign='center';
  g.strokeStyle='#120906cc';g.lineWidth=3.5;g.strokeText(value,x,y);
  g.fillStyle=color;g.fillText(value,x,y);g.restore();
}
// In portrait mode enemies can draw a bow beyond the camera bounds.
function offscreen(a,v){
  const px=(a.x-v.x)*v.s, py=(a.y-54-v.y)*v.s;
  if(px>=0 && px<=v.w) return;
  const left=px<0;
  g.save();
  g.setTransform(v.dpr,0,0,v.dpr,0,0);
  g.translate(left?14:v.w-14,clamp(py,v.h*.26,v.h*.78));
  if(left)g.scale(-1,1);
  const c=a.kind==='ally'?'#65dacf':a.wind?'#ffcd68':'#ff5b36';
  g.beginPath();g.moveTo(-5,-8);g.lineTo(6,0);g.lineTo(-5,8);g.lineTo(-2,0);g.closePath();
  g.fillStyle=c;g.strokeStyle='#190902';g.lineWidth=3;g.stroke();g.fill();
  g.restore();
}
// Keep door buttons inside the screen and away from the narrow enemy
// indicators. Use exactly the same positions for hit testing and rendering.
function edgeDoors(run,v){
  const marks=[];
  if(v.w/v.s>=WORLD_W-80)return marks;
  for(const door of run.doors){
    const x=(door.x-v.x)*v.s;
    if(x>=0&&x<=v.w)continue;
    const left=x<0;
    const px=left?44:v.w-44;
    let py=clamp((door.y-v.y)*v.s,v.h*.29,v.h*.78);
    const step=py>v.h*.54?-45:45;
    while(marks.some(m=>m.px===px&&Math.abs(m.py-py)<44))py+=step;
    marks.push({door,px,py,left});
  }
  return marks;
}
function render(run,t){
  const v=view;
  camera(run.hero);
  const k=v.dpr*v.s;
  g.setTransform(k,0,0,k,k*(-v.x+rand(-1,1)*FX.shake),k*(-v.y+rand(-1,1)*FX.shake));
  if(v.x<0 || FX.shake){g.fillStyle='#070606';g.fillRect(v.x-12,-12,v.w/v.s+24,WORLD_H+24);}
  const map=maps[run.map];
  if(map.complete && map.naturalWidth)g.drawImage(map,0,0,WORLD_W,WORLD_H);
  else {g.fillStyle='#121010';g.fillRect(0,0,WORLD_W,WORLD_H);}
  ambient(run,t);
  for(const [x,y,r] of run.marks)oval(x,y,r,r*.49,'#490709aa');
  for(const trap of run.hazards){
    oval(trap.x,trap.y,trap.r,trap.r*ISO,'#ff351929','#ff5e29',2);
    const r=trap.r*clamp(1-trap.t/1.28,0,1);
    oval(trap.x,trap.y,r,r*ISO,'#ff752977');
  }
  for(const w of FX.waves){
    const r=(1-w.t/.4)*w.r;
    g.globalAlpha=w.t/.4;
    oval(w.x,w.y,r,r*ISO,null,w.color,3);
  }
  g.globalAlpha=1;
  for(const d of run.doors)threshold(d,t,run);
  for(const d of run.points)pointOfInterest(d,t,run);
  for(const d of run.drops)treasure(d,t,run);
  const units=[run.hero,run.ally,...run.foes].sort((a,b)=>a.y-b.y);
  for(const a of units)ground(a,t);
  for(const a of units)actor(a,t);
  for(const s of run.shots){
    const dx=Math.cos(s.dir),dy=Math.sin(s.dir)*ISO,y=s.y-51;
    const col=s.ally?'#9ffdf6':'#ff8250';
    line(s.x,y,s.x-dx*92,y-dy*92,col+'50',2.4);
    line(s.x,y,s.x-dx*46,y-dy*46,col,2.4);
    glow(s.x,y,17,col,.8);
    diamond(s.x,y,4,'#fff9e9');
  }
  if(run.boltTime>0 && run.bolt){
    const from=run.hero,to=run.bolt;
    line(from.x,from.y-78,to.x,to.y-50,'#c4164988',7);
    line(from.x,from.y-78,to.x,to.y-50,'#ff9b61',2);
  }
  for(const p of FX.dots){
    g.globalAlpha=Math.min(1,p.t*5);
    line(p.x,p.y-p.z,p.x-p.dx*.028,p.y-p.z-(p.dy-p.dz)*.028,p.color,p.w);
  }
  for(const p of FX.words){
    g.globalAlpha=Math.min(1,p.t*3);
    label(p.v,p.x,p.y-(1-p.t)*61,p.c,p.size);
  }
  g.globalAlpha=1;
  if(v.w/v.s<WORLD_W-80){
    for(const {door,px,py,left} of edgeDoors(run,v)){
      const dx=v.x+px/v.s,dy=v.y+py/v.s;
      const color=DEITIES[door.to]?.color||(run.visited.has(door.to)?'#99cfdd':'#ffd887');
      diamond(dx,dy,14/v.s,'#24190ef0',color);
      label(left?'‹':'›',dx,dy+5/v.s,color,22/v.s);
    }
    for(const a of units)if(a.hp && a!==run.hero)offscreen(a,v);
  }
  if(FX.red>0){
    g.setTransform(1,0,0,1,0,0);
    const half=canvas.width/2,h=canvas.height/2;
    const grad=g.createRadialGradient(half,h,h*.4,half,h,Math.hypot(half,h));
    grad.addColorStop(0,'transparent');grad.addColorStop(1,'rgba(214,17,0,'+FX.red+')');
    g.fillStyle=grad;g.fillRect(0,0,2*half,2*h);
  }
}

// World interaction targets are rendered at their actual walkable positions.
// Text floats above the marker. It stays out of the way until pointed at.
function threshold(d,t,run){
  const active=run.goal===d || run.hover===d || distance(d,run.hero)<125;
  const visited=run.visited.has(d.to), locked=d.to==='outside'&&!run.hasKey;
  const shrine=DEITIES[d.to],secret=run.rooms[d.to]?.kind==='secret';
  const color=locked?'#f88862':shrine?.color|| (secret?'#90fce6':visited?'#99cfdd':'#ffd887');
  const w=active?36:28, offset=Math.sin(t*2.7+d.x)*3;
  const {x,y}=d;
  g.save();
  glow(x,y-26,65,color,active?.34:.14);
  oval(x,y,w,11,'#18120e5c',color,1.35);
  oval(x,y,w-6,7,null,color+'99',1);
  line(x,y,x,y-34+offset,color+'a0',1);
  g.translate(x,y-42+offset);
  g.shadowColor='#080504';g.shadowBlur=6;
  diamond(0,0,20,'#170f09ec',color);
  diamond(0,0,16,'#251b16',color+'93');
  g.shadowBlur=0;
  if(shrine){
    g.beginPath();
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8, r=i%2?4:i%4?8:12;
      g.lineTo(Math.cos(a)*r,Math.sin(a)*r);
    }
    g.closePath();g.fillStyle=color;g.fill();oval(0,0,2.4,2.4,'#29140a');
    glow(0,0,38,color,.28);
  }else if(locked){
    oval(0,-3,4,5,null,color,2);
    g.fillStyle=color;g.fillRect(-6,-2,12,9);
  }else{
    g.rotate(Math.atan2(y-569,x-836));
    g.strokeStyle=color;g.lineWidth=2.7;
    g.beginPath();g.moveTo(-5,-6);g.lineTo(3,0);g.lineTo(-5,6);g.stroke();
    line(-7,0,4,0,color,1.7);
  }
  g.restore();
  if(active||shrine||secret){
    const title=locked?'Нужен ключ':shrine?'Алтарь · '+shrine.side:run.rooms[d.to]?.short||'На свободу';
    label(title,x,y-70+offset,color,21);
  }
}
const treasureArt=new Map();
function treasure(d,t,run){
  const {x,y,item}=d, color=ratingColors[item.rarity];
  const active=run.hover===d || run.goal===d || run.showNames;
  const rise=Math.sin(t*3+item.uid)*2;
  const opacity=1-d.delay*1.8;
  g.save();
  g.globalAlpha=opacity;
  oval(x,y,24,10,'#0009');
  glow(x,y-15,44,color,.2+item.rarity*.08);
  const pillar=g.createLinearGradient(x,y,x,y-68-item.rarity*15);
  pillar.addColorStop(0,color+'c0');pillar.addColorStop(1,'transparent');
  g.fillStyle=pillar;
  g.beginPath();g.moveTo(x-3,y);g.lineTo(x-10,y-112);g.lineTo(x+10,y-112);g.lineTo(x+3,y);g.fill();
  oval(x,y,19,7,null,color,1.5);
  if(!treasureArt.has(item.id)){
    const c=document.createElement('canvas');c.width=c.height=128;
    const ctx=c.getContext('2d');ctx.translate(64,64);ctx.scale(2,2);
    drawLootIcon(ctx,item);treasureArt.set(item.id,c);
  }
  g.shadowColor='#100802';g.shadowBlur=6;
  g.drawImage(treasureArt.get(item.id),x-24,y-47+rise,48,48);
  g.restore();
  if(active)label(shortName(item),x,y-58,color,18);
}
function shortName(item){
  if(item.id==='hellfire')return 'Огонь преисподней';
  if(item.id==='angelLight')return 'Свет ангелов';
  return item.name;
}
function targetAt(pos){
  const px=(pos.x-view.x)*view.s,py=(pos.y-view.y)*view.s;
  const edge=edgeDoors(run,view).find(m=>Math.abs(m.px-px)<22&&Math.abs(m.py-py)<22);
  if(edge)return edge.door;
  const point=run.points.find(o=>Math.abs(pos.x-o.x)<(o.hidden?43:126)&&pos.y>o.y-(o.hidden?76:250)&&pos.y<o.y+23);
  if(point)return point;
  const targets=[...run.doors,...run.drops];
  return closest(pos,targets.filter(o=>Math.abs(pos.x-o.x)<40&&pos.y>o.y-(o.to?73:54)&&pos.y<o.y+15));
}

function pointLabel(d,run){
  const done=run.resolved(run.map);
  switch(d.action){
    case 'inspect':return 'Осмотреть трещину';
    case 'shrine':return done?'Вспомнить дар':'Помолиться';
    case 'scene':return done?'Вспомнить встречу':run.map==='archive'?'Прочесть книгу':'Осмотреть гробницу';
    case 'secret':return run.map==='well'?(done?'Источник иссяк':'Испить воды'):(done?'Сундук пуст':'Открыть сундук');
  }
}
function pointOfInterest(d,t,run){
  const {x,y}=d;
  const selected=d===run.hover||d===run.goal,near=distance(d,run.hero)<240;
  const secret=d.action==='inspect',done=!secret&&run.resolved(run.map);
  const c=secret?'#8ff5df':done?'#d8cbb1':DEITIES[run.map]?.color||(run.map==='well'||run.map==='crypt'?'#9ff3f8':'#ffce77');
  g.save();
  if(secret){
    // Gaps in the stone emit pale wisps. The passage itself only appears
    // after examination, even on a previously cleared floor.
    const bright=selected||near||run.showNames;
    glow(x,y-8,43,c,bright?.42:.15);
    g.strokeStyle=c;g.lineWidth=bright?2.3:1.55;
    g.beginPath();g.moveTo(x-25,y-3);g.lineTo(x-9,y-7);g.lineTo(x-3,y);g.lineTo(x+8,y-6);g.lineTo(x+24,y-6);g.stroke();
    for(let i=0;i<11;i++){
      const u=(t*.57+i*.273)%1;
      g.globalAlpha=Math.sin(u*Math.PI);
      diamond(x+Math.sin(i*67+u*5)*17,y-5-u*48,1+i%3*.65,c);
    }
    if(!bright){g.restore();return;}
  }else{
    const wave=2+Math.sin(t*2.7)*1.6;
    const r=selected?53:43;
    glow(x,y-46,100,c,done?.12:.35);
    oval(x,y,r,13,c+'19',c+'c0',1.85);
    oval(x,y,r+wave+4,15+wave*.3,null,c+'85');
    if(!done)for(let i=0;i<20;i++){
      const u=(i*.352+t*.33)%1;
      g.globalAlpha=Math.sin(u*Math.PI)*.82;
      diamond(x+Math.sin(i*67+u)*56,y-u*112,1.3+i%3*.7,c);
    }
    g.globalAlpha=1;
    g.translate(x,y-51+wave*1.6);
    line(0,20,0,43,c,.93);
    diamond(0,0,23,'#0c0907e8',c);
    diamond(0,0,18,'#21160e',c+'8c');
    if(done){
      line(-7,1,-2,6,c,2.3);line(-2,6,8,-6,c,2.3);
    }else if(d.action==='shrine'){
      oval(0,0,4.7,4.7,c);
      for(let j=0;j<8;j++){g.rotate(Math.PI/4);line(7,0,j%2?12:10,0,c,1.5);}
    }else if(d.action==='scene'){
      line(0,-6,0,8,c,1.7);
      for(const sign of [-1,1]){
        g.beginPath();g.moveTo(0,-5);g.lineTo(9*sign,-8);g.lineTo(9*sign,5);g.lineTo(0,8);g.strokeStyle=c;g.stroke();
      }
    }else{diamond(0,0,8,c);diamond(0,0,5,'#2d1f19');}
    g.translate(-x,51-y-wave*1.6);
  }
  g.globalAlpha=1;
  if(!done){
    const caption=pointLabel(d,run);
    const size=Math.max(21,Math.min(27,16/view.s));
    g.font='600 '+size+'px Spectral,serif';
    const width=g.measureText(caption).width+36;
    const ty=y-(secret?65:92);
    const cx=clamp(x,view.x+width/2+8,view.x+view.w/view.s-width/2-8);
    if(Math.abs(x-cx)<width*.75){
      g.fillStyle='#0c0806e3';g.fillRect(cx-width/2,ty-size-4,width,size+15);
      line(cx-width/2,ty+10,cx+width/2,ty+10,c+'98',1.15);
      label(caption,cx,ty,c,size);
    }
  }
  g.restore();
}
