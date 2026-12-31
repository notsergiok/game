'use strict';
// World art stays at the same scale as collision data. A smaller screen pans
// across it, keeping the player's feet and the nearest threats in sight.
const canvas=document.getElementById('world');
const g=canvas.getContext('2d',{alpha:false});
const maps={};
for(const name of ['stone','brick','relics','props','solace','ruin','spiral','crypt','archive']){
  maps[name]=new Image();
  maps[name].src='assets/'+name+'.webp';
}
const view={x:0,y:0,s:1,w:0,h:0,dpr:1,zoom:0};
const cameraScales=[1,1.28,1.62,2];
function cameraZoom(change){
  const next=change?clamp(view.zoom+change,0,cameraScales.length-1):0;
  if(view.zoom===next)return;
  view.zoom=next;view.s=view.base*cameraScales[next];camera(run.hero);
}
function resize(){
  const v=view;
  v.dpr=Math.min(window.devicePixelRatio || 1,1.65,2160/innerWidth);
  v.w=innerWidth;v.h=innerHeight;
  canvas.width=Math.round(v.w*v.dpr);canvas.height=Math.round(v.h*v.dpr);
  v.base=Math.max(.38,Math.min(v.w/2320,v.h/1260),v.h/1910,v.w/3280);
  v.s=v.base*cameraScales[v.zoom];
}
resize();window.addEventListener('resize',resize);
function worldPoint(x,y){
  return {x:x/view.s+view.x,y:y/view.s+view.y};
}
function camera(hero){
  const v=view,w=v.w/v.s,h=v.h/v.s;
  v.x=hero.x-w*.5;v.y=hero.y-h*.55;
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
  dots:[],waves:[],words:[],marks:[],pieces:[],shake:0,red:0,freeze:0,
  reset(){
    for(const k of ['dots','waves','words','marks','pieces'])this[k]=[];
    this.clash=this.thread=null;this.flash=this.red=this.shake=this.freeze=0;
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
    // The archer and the hero often land hits together. Give each number
    // its own line above the health bar, leaving room for the injury badge.
    const foe=a.kind&&a.kind!=='hero'&&a.kind!=='ally';
    const x=a.x+rand(-19,19);
    let y=foe?healthBarY(a)-43:a.y-109;
    for(let i=this.words.length-1;i>=0;i--){
      const other=this.words[i];
      if(Math.abs(other.x-x)>60)continue;
      const top=other.y-(.84-other.t)*61-other.size;
      if(y>top&&y<top+other.size+size)y=top-3;
    }
    this.words.push({x,y,c:color,v:value,t:.84,size});
  },
  sever(a,bit,dir){
    const arm=!!(bit&3),side=bit&5?-1:1;
    const bearing=dir+side*rand(.72,1.30),speed=rand(202,267);
    const z=((a.lost&12)===12&&arm)?35:arm?65:29;
    const p={x:a.x+side*Math.sin(a.dir)*15,y:a.y-side*Math.cos(a.dir)*15*ISO,z,
      vx:Math.cos(bearing)*speed,vy:Math.sin(bearing)*speed*ISO,vz:rand(198,241),spin:rand(6,11)*side,
      rot:bearing,bit,a,t:10,bounce:false,notice:1.85};
    for(const part of this.pieces)if(part.a===a)part.notice=0;
    this.burst(p,'#9b251e',12,168,z);
    this.pieces.push(p);
    if(this.pieces.length>14)this.pieces.shift();
  },
  update(dt){
    if(this.clash&&(this.clash.life-=dt)<=0)this.clash=null;
    if(this.flash)this.flash=Math.max(0,this.flash-dt);
    if(this.thread&&(this.thread.life-=dt)<=0)this.thread=null;
    this.shake=Math.max(0,this.shake-dt*47);this.red=Math.max(0,this.red-dt*1.6);
    this.dots=this.dots.filter(p=>{
      p.x+=dt*p.dx; p.y+=dt*p.dy;p.z+=dt*p.dz;p.dz-=dt*800;
      p.t-=dt;return p.t>0 && p.z>0;
    });
    if(this.pieces.length)this.pieces=this.pieces.filter(p=>{
      if((p.t-=dt)<=0)return false;
      if(p.notice>0)p.notice-=dt;
      if(p.z<=0)return true;
      const x=p.x+p.vx*dt,y=p.y+p.vy*dt;
      if(run.terrain.hits(x,y,false,3)){p.vx*=-.23;p.vy*=-.23;}
      else {p.x=x;p.y=y;}
      p.rot+=p.spin*dt;p.z+=dt*p.vz;p.vz-=772*dt;
      if(!p.bounce&&Math.floor(p.t*16)!==Math.floor((p.t+dt)*16)){
        this.dots.push({x:p.x,y:p.y,z:p.z,dx:p.vx*.34,dy:p.vy*.34,dz:-32,t:.4,color:'#bc3731',w:4});
      }
      if(p.z<=0){
        if(p.bounce){p.z=0;return true;}
        p.bounce=true;p.z=1;p.vz=-p.vz*.23;p.spin*=.53;p.vx*=.4;p.vy*=.4;
        this.marks.push([p.x,p.y,11]);this.burst(p,'#782324',6,88,3);
      }
      return true;
    });
    this.waves=this.waves.filter(p=>(p.t-=dt)>0);
    this.words=this.words.filter(p=>(p.t-=dt)>0);
  }
};
// Resolve the attachment on the first rendered frame of the block, after
// the hands and the held item have moved. The sparks then stay in world space.
function guardFlash(h){
  const hit=FX.clash;
  if(!hit.point){
    hit.point=guardContact(h)||{x:h.x+42*Math.cos(h.dir),y:h.y-55+42*ISO*Math.sin(h.dir)};
    FX.burst(hit.point,hit.perfect?'#fff2c1':'#ffb66c',hit.perfect?17:7,hit.perfect?275:159,1);
  }
  const {x,y}=hit.point,p=hit.life/hit.duration;
  g.save();g.translate(x,y);g.rotate(-.21);
  glow(0,0,hit.perfect?96:51,hit.perfect?'#9cdbff':'#ff9944',.73*p);
  g.globalCompositeOperation='lighter';g.globalAlpha=p;
  for(let i=0;i<8;i++){
    g.rotate(Math.PI/4);
    const l=(i%2?13:i%4?32:46)*(hit.perfect?1:.53)*p;
    g.fillStyle=i%2?'#ffbe67':'#fff5dc';
    g.beginPath();g.moveTo(0,-3);g.lineTo(l,0);g.lineTo(0,3);g.fill();
  }
  g.restore();
}
function ring(a,t,isHero){
  const radius=isHero?48:36, col=isHero?'#ffd780':'#74e6e5';
  g.save();g.translate(a.x,a.y); g.scale(1,.51);
  g.globalCompositeOperation='lighter';
  g.rotate(a.dir);
  const drawn=!isHero&&a.swing&&a.swing<CONTACT;
  g.globalAlpha=isHero?.77:drawn?.72:.38;
  g.beginPath();g.arc(0,0,radius,.18,TAU-.18);
  g.strokeStyle=col;g.lineWidth=1.65;g.stroke();
  if(isHero||drawn){
    g.beginPath();g.moveTo(radius+12,0);g.lineTo(radius-2,8);
    g.lineTo(radius+2,0);g.lineTo(radius-2,-8);g.closePath();
    g.fillStyle=col;g.fill();
    if(drawn)line(radius+16,0,radius+29+49*a.swing/CONTACT,0,col,2.3);
  }
  g.restore();
}
function sector(a,progress,r,cone,col){
  g.save();g.translate(a.x,a.y);g.scale(1,ISO);g.rotate(a.dir);
  g.beginPath();g.moveTo(0,0);g.arc(0,0,r,-cone,cone);g.closePath();
  g.fillStyle=col;g.globalAlpha=.12;g.fill();
  g.strokeStyle=col;g.lineWidth=2;g.globalAlpha=.72;g.stroke();
  const front=r*clamp(progress,0,1);
  g.beginPath();g.moveTo(0,0);g.arc(0,0,front,-cone,cone);g.closePath();
  g.globalAlpha=.09+.14*progress;g.fill();
  g.beginPath();g.arc(0,0,front,-cone,cone);
  g.strokeStyle=a.block?'#fffad7':'#ffab68';g.lineWidth=3;g.globalAlpha=.94;g.stroke();
  g.restore();
}
function ground(a,t,cue){
  if(!a.hp)return;
  const self=a.kind==='hero',ally=a.kind==='ally';
  if(cue){
    const bow=a.kind==='archer'&&!a.attackStyle;
    if(a.salvo){
      for(let j=-2;j<=2;j++)sector({...a,dir:a.dir+j*.27},cue.progress,860,.023,'#ff6337');
    }else sector(a,cue.progress,bow?840:a.thrust?a.castRange:a.reach,bow?.031:a.spin?Math.PI:(a.arc??1.36),'#ff4829');
  }
  if(a.prep&&run.braced(a,run.hero)){
    g.save();g.translate(a.x,a.y-40);g.scale(1,ISO);g.rotate(a.dir);
    g.strokeStyle='#120e0a';g.lineWidth=9;
    g.beginPath();g.arc(0,0,a.r+37,-1.36,1.36);g.stroke();
    g.strokeStyle='#d5dae7';g.lineWidth=4;g.stroke();g.restore();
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
const magicColors={fire:'#ff8648',venom:'#a5dc74',frost:'#8adff0',lightning:'#b0bdff',siphon:'#fd8280'};
function thrustFX(a,p,col){
  const s=a.strike;
  const extend=1-(1-clamp((p-.16)/.24,0,1))**2;
  const opacity=clamp((.81-p)/.36,0,1);
  const reach=s.range;
  const end={x:a.x+Math.cos(a.dir)*reach,y:a.y+Math.sin(a.dir)*reach*ISO};
  const obstacle=run.terrain.ray(a,end);
  const length=obstacle?distance(a,obstacle):reach;
  const tip=length*extend;
  if(tip<15)return;
  g.save();g.translate(a.x,a.y);g.scale(1,ISO);g.rotate(a.dir);
  // A narrow footprint on the ground, with the same width as the hit test.
  const w=s.width;
  g.globalAlpha=opacity*.54;
  const ground=g.createLinearGradient(0,0,length,0);
  ground.addColorStop(0,col+'00');ground.addColorStop(.8,col+'50');ground.addColorStop(1,col+'92');
  g.fillStyle=ground;g.fillRect(0,-w,tip,w*2);
  for(const sign of [-1,1])line(tip*.54,sign*w,tip,sign*w,col,1.8);
  line(tip,-w,tip,w,col,2);
  g.restore();
  // The floor projects the full hit test. Keep airborne light on the actual
  // steel, including off-hand thrusts, so a reach bonus cannot stretch it.
  const point=weaponTip(a);
  if(!point)return;
  const origin=thrustOrigin(a);
  const x=(point.x-origin.x)*Math.cos(a.dir)+(point.y-origin.y)/ISO*Math.sin(a.dir);
  if(x<18||x>length+8)return;
  g.save();g.translate(point.x,point.y);g.scale(1,ISO);g.rotate(a.dir);
  g.globalCompositeOperation='lighter';
  const trail=g.createLinearGradient(-43,0,0,0);
  trail.addColorStop(0,col+'00');trail.addColorStop(1,'#ffedb8');
  g.globalAlpha=opacity*extend*.73;
  line(-43,0,0,0,trail,3);
  glow(0,0,17,col,.41);g.restore();
}
function swingFX(a){
  const p=a.swing;
  if(a.recoil||a.salvo||p<.19||p>.82||a.kind==='ally'||(a.kind==='archer'&&!a.attackStyle))return;
  if(a.attackStyle==='kick'||a.attackStyle==='headbutt'||a.bite)return;
  if(a.thrust||a.order==='possessed'){
    const tip=weaponTip(a,1.08);
    if(tip)glow(tip.x,tip.y,26,'#ffbb67',.76);
    return;
  }
  if(a.cleave){
    // Unlike a sweeping cut the sword strikes straight down. The glowing
    // fissure follows the narrow floor warning, up to the nearest obstacle.
    if(p<.4)return;
    const dx=Math.cos(a.dir),dy=Math.sin(a.dir)*ISO;
    const end={x:a.x+dx*a.reach,y:a.y+dy*a.reach};
    const stop=run.terrain.ray(a,end)||end;
    const len=distance(a,stop),fade=(.82-p)/.42;
    g.save();g.globalCompositeOperation='lighter';g.globalAlpha=fade;
    g.translate(a.x,a.y);g.scale(1,ISO);g.rotate(a.dir);
    for(let i=0;i<16;i++){
      const x=len*i/16,y=Math.sin(i*26)*8;
      line(x,y,x+len/16,Math.sin((i+1)*26)*8,'#ff401e',24*fade);
      line(x,y,x+len/16,Math.sin((i+1)*26)*8,'#ffd688',4);
    }
    g.restore();return;
  }
  const isHero=a.kind==='hero', heavy=a.combo===2;
  const r=isHero?(a.strike?.range||a.stats.range):a.reach;
  const col=isHero?magicColors[a.strike?.effect]||(a.strike?.style==='hell'?'#d935eb':a.strike?.style==='light'?'#fffbd9':heavy?'#ffb236':'#ffdd8e'):'#ff6638';
  if(isHero&&a.strike?.style==='thrust'){thrustFX(a,p,col);return;}
  // Separate the floor arc from the tiny glint at the physical blade tip.
  const physical=isHero&&!['light','hell'].includes(a.strike?.style);
  const point=physical&&weaponTip(a);
  if(point)glow(point.x,point.y,16,col,Math.sin((p-.19)/.63*Math.PI)*.44);
  const pose=swingPose(a);
  const arc=isHero&&a.strike?a.strike.arc:a.spin?Math.PI:a.arc??1.36;
  const phase=pose?.arc??clamp((p-.2)/.4,0,1);
  const chop=pose?.chop;
  // A downward blow sends a symmetrical ripple out from the point of
  // contact. A cross-cut leaves a short trail behind the moving edge.
  if(chop&&p<CONTACT)return;
  const pulse=clamp((p-CONTACT)/.25,0,1);
  const spread=chop?Math.sqrt(pulse)*arc:0;
  const fade=clamp((p-.58)/.24,0,1);
  const start=chop?-spread:-arc+2*arc*Math.max(0,phase-.32*(1-fade));
  const end=chop?spread:-arc+2*arc*phase;
  if(end<=start)return;
  g.save();g.translate(a.x,a.y);g.scale(1,ISO);
  g.rotate(a.dir);if(pose?.reverse)g.scale(1,-1);
  g.globalAlpha=(1-fade)*(chop?1-pulse*.62:Math.min(1,phase*4))*(physical?.41:.64);
  g.globalCompositeOperation='lighter';
  const grad=g.createRadialGradient(0,0,0,0,0,r);
  grad.addColorStop(0,'transparent');grad.addColorStop(.68,'transparent');grad.addColorStop(.96,col);grad.addColorStop(1,'#ffffde');
  g.fillStyle=grad;g.beginPath();g.arc(0,0,r,start,end);g.arc(0,0,r*.58,end,start,true);g.fill();
  g.beginPath();g.arc(0,0,r+4,start-.1,end);g.lineWidth=2;g.strokeStyle=col;g.stroke();g.restore();
}
function healthBarY(a){
  const boss=a.kind==='boss';
  const height={executioner:220,infernal:265,flayed:182,possessed:137,piker:153,hook:153,tormentor:171}[a.order];
  if(height)return a.y-height*((a.lost&12)===12?.575:1);
  return a.y-((a.lost&12)===12?(boss?106:82):boss?181:a.kind==='brute'?141:124);
}
function combatMark(a,cue){
  // Keep cues above the light mask, loot and particles, including at far zoom.
  const k=clamp(view.s,.61,.98)/view.s;
  const ink='#171110',col=cue.ready?'#bcffff':'#ffc171';
  let x=a.x,y=healthBarY(a)-26*k;
  const screenY=(y-view.y)*view.s;
  const hudHeight=view.h<=490?100:Math.max(113,view.h*.14);
  if((a.y-view.y)*view.s<0)return;
  if(screenY<hudHeight&&Math.abs((x-view.x)*view.s-view.w*.5)<view.w*.24){
    // On a short screen, move the warning next to the shoulder, clear
    // of the boss health bar. Anchor it on the side away from the player.
    x=clamp(x+(x>run.hero.x?1:-1)*(a.r+28*k),view.x+32*k,view.x+view.w/view.s-32*k);
    y=Math.max(y,view.y+hudHeight/view.s);
  }
  g.save();g.translate(x,y);g.scale(k,k);
  const outer=18+(1-cue.progress)*10;
  if(cue.ready){
    glow(0,0,39,'#5ee9fc',.55);
    diamond(0,0,21,ink,col);diamond(0,0,17,col);
    g.lineWidth=2.8;g.strokeStyle='#12343c';g.lineJoin='round';
    g.beginPath();g.moveTo(0,10);g.quadraticCurveTo(-7,6,-7,-6);
    g.lineTo(0,-8);g.lineTo(7,-6);g.quadraticCurveTo(7,6,0,10);g.stroke();
    for(const s of [-1,1])line(24*s,0,31*s,0,col,2.6);
  }else{
    diamond(0,0,16,ink,col);
    g.strokeStyle=col;g.lineWidth=2;
    for(const s of [-1,1]){
      g.beginPath();g.moveTo((outer-9)*s,-9);g.lineTo(outer*s,0);
      g.lineTo((outer-9)*s,9);g.stroke();
    }
    if(cue.ranged){
      line(-7,7,7,-7,col,2);line(-8,3,-3,8,col,2);
      g.beginPath();g.moveTo(7,-7);g.lineTo(5,2);g.lineTo(-2,-5);
      g.fillStyle=col;g.fill();
    }else{
      line(0,-9,0,2,col,3.8);oval(0,7,2.1,2.1,col);
    }
  }
  if(a.attackStyle==='kick'||a.attackStyle==='headbutt')
    label(a.attackStyle==='kick'?'Ногой':'Головой',0,-27,col,17);
  g.restore();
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
    if(boss)g.translate(-3*Math.cos(a.dir),0);
    glow(0,-54,87,'#ff4a19',.43);
  }
  drawActor(g,a,t);
  if(a.hurt)glow(0,-54,76,hero?'#ff3e1a':'#fff3d4',.63*a.hurt);
  if(a.slow)glow(0,-34,56,'#67d3ff',.37);
  if(a.burn)glow(0,-29,66,'#ff4400',.63);
  if(a.venom||a.poison)glow(0,-45,60,'#a4df36',.34);
  g.restore();
  swingFX(a);
  if(!friend&&!run.cut){
    const y=healthBarY(a);
    if(!boss){
      const w=a.kind==='brute'?63:51;
      g.shadowColor='#080504';g.shadowBlur=4;
      g.fillStyle='#160d0a';g.fillRect(a.x-w/2-2,y-2,w+4,9);
      g.shadowBlur=0;
      g.strokeStyle='#98714c';g.lineWidth=1;g.strokeRect(a.x-w/2-1,y-1,w+2,7);
      const blood=g.createLinearGradient(0,y,0,y+5);
      blood.addColorStop(0,'#ff7952');blood.addColorStop(.35,'#d63722');blood.addColorStop(1,'#7f1007');
      g.fillStyle=blood;g.fillRect(a.x-w/2,y,w*a.hp/a.max,5);
    }
    if(a.brand)glow(a.x,a.y-86,64,'#df80ff',.6);
    if((a.order||a.brandTime!==undefined)&&!boss&&!a.wind&&!a.stun&&(!a.swing||a.swing>=.4))
      label(a.name,a.x,y-8,a.attackRate<1?'#e79a7b':'#e0caba',Math.max(14,10/view.s));
    if(a.attackRate<1)label('↓',a.x+42,y+5,'#ff9947',18);
    if(a.stun)label('✦',a.x,y-6,'#fff2a1',24);
    if(a.dazed)for(let i=0;i<3;i++)diamond(a.x+Math.cos(i*TAU/3+t*6)*22,y-12+Math.sin(i*TAU/3+t*6)*5,4,'#e1c4ff');
    if(a.bleed)for(let i=0;i<3;i++)oval(a.x+Math.sin(i*14)*13,a.y-52+((t+i*.3)%1)*43,2.2,4.2,'#be3a37');
    if(a.fatigue)label('↓',a.x-44,y+6,'#ecd194',19);
  }
}
function label(value,x,y,color,size){
  g.save();g.font='600 '+size+'px Spectral, serif';g.textAlign='center';
  g.strokeStyle='#120906cc';g.lineWidth=3.5;g.strokeText(value,x,y);
  g.fillStyle=color;g.fillText(value,x,y);g.restore();
}
function scorchedStep(p,t){
  const age=1.55-p.t,fade=Math.min(1,p.t*2);
  g.save();g.translate(p.x,p.y);g.scale(1,ISO);g.rotate(p.dir);
  g.globalAlpha=fade;
  oval(-2,0,20,11,'#1b100dbd');
  for(const s of [-1,1]){
    oval(1,5*s,14,4.7,'#090605ed');
    if(age<.71){
      g.globalAlpha=(1-age/.71)*fade;
      line(-12,5*s,9,7*s,'#ed5f18',2);line(9,7*s,13,3*s,'#fff08c',2);
    }
  }
  g.restore();
  for(let i=0;i<3;i++){
    const r=5+age*7;
    g.save();g.globalAlpha=fade*(.21-age*.07);
    oval(p.x+Math.sin(4*t+i*.93)*age*11,p.y-7-age*(25+8*i),r,r*1.17,'#918d8c');g.restore();
  }
}
function paintPiece(p){
  g.save();g.globalAlpha=Math.min(1,p.t);
  oval(p.x,p.y,21,6,'#0c0505aa');
  g.translate(p.x,p.y-p.z);if(!p.z)g.scale(1,.8);
  if(p.z&&!p.bounce)glow(0,0,51,'#ef351b',.5);
  g.scale(1.08,1.08);
  g.rotate(p.rot);drawSeveredLimb(g,p.a,p.bit);g.restore();
}
const limbNames={1:'Левая рука',2:'Правая рука',4:'Левая нога',8:'Правая нога'};
// Keep the injury readable alongside the health bar, away from damage
// numbers and the parry signal. The silhouette persists until death.
function woundStatus(a,p){
  const fresh=p?.notice>0;
  if(!a.hp&&!fresh)return;
  const margin=a.fatigue||a.attackRate<1?53:a.kind==='brute'?34:28;
  const offset=margin*view.s+14;
  const x=(a.x-view.x)*view.s;
  let side=x<view.w/2?-1:1;
  if(Math.min(x,view.w-x)<offset+108)side*=-1;
  g.save();
  g.translate(a.x,healthBarY(a)+2);
  g.scale(1/view.s,1/view.s);
  g.translate(side*offset,0);
  if(!a.hp)g.globalAlpha=Math.min(1,p.notice*3);
  if(fresh){
    const paired=p.bit&3?(a.lost&3)===3:(a.lost&12)===12;
    const text=paired?(p.bit&3?'Без рук':'Без ног'):'− '+limbNames[p.bit];
    g.save();g.globalAlpha=Math.min(1,p.notice*3);
    g.font='bold 13px PT,sans-serif';
    const w=g.measureText(text).width+22;
    g.fillStyle='#210c08ed';g.fillRect(0,-9,side*w,18);
    line(0,-9,side*w,-9,'#b65037',1);
    line(0,9,side*w,9,'#763122',1);
    g.textAlign=side>0?'left':'right';
    g.fillStyle='#ffc3a4';g.fillText(text,side*14,4.5);g.restore();
  }
  const bone='#f3dec0';
  oval(0,0,10,10,'#210c08',fresh?'#ff9f72':'#b65037',1.2);
  g.lineCap='round';
  oval(0,-5.5,1.7,1.7,bone);
  line(0,-2.5,0,2,bone,2.4);
  for(const sign of [-1,1]){
    // Facing the player, a fighter's own left appears on the right.
    if(a.lost&(sign>0?1:2))line(3*sign,-3,5*sign,0,'#ff4b32',2.4);
    else line(0,-2.5,5*sign,0,bone,1.7);
    if(a.lost&(sign>0?4:8))line(3*sign,3,5*sign,5,'#ff4b32',2.4);
    else line(0,2,3*sign,6,bone,1.8);
  }
  g.restore();
}
function render(run,t){
  const v=view;
  if(run.cut)chamberCamera(run.cut);
  else{v.s=v.base*cameraScales[v.zoom];camera(run.hero);}
  const k=v.dpr*v.s;
  g.setTransform(k,0,0,k,k*(-v.x+rand(-1,1)*FX.shake),k*(-v.y+rand(-1,1)*FX.shake));
  const onScreen=p=>p.x>v.x-145&&p.x<v.x+v.w/v.s+145&&p.y>v.y-150&&p.y<v.y+v.h/v.s+265;
  const f=run.terrain,shown=p=>visibleTile(run,f.grid[p.id]);
  const props=f.props.filter(p=>onScreen(p)&&shown(p));
  const doors=run.doors.filter(d=>onScreen(d)&&shown(d));
  const lights=f.lights.filter(p=>Math.abs(p.x-run.hero.x)<v.w/v.s/2+570&&Math.abs(p.y-run.hero.y)<v.h/v.s/2+570&&shown(p));
  landscape(run);
  if(run.arena)drawLifts(run);
  for(const p of props)if(['bones','trap','debris'].includes(p.kind))drawProp(g,p,t);
  for(const [x,y,r] of run.marks)oval(x,y,r,r*.49,'#490709aa');
  for(const p of FX.pieces)if(onScreen(p)&&!p.z)paintPiece(p);
  for(const foot of run.steps)scorchedStep(foot,t);
  for(const trap of run.hazards){
    if(trap.seal){
      const frac=1-trap.t/trap.life;
      g.save();g.translate(trap.x,trap.y);g.scale(1,ISO);g.rotate(.26*t);
      oval(0,0,trap.r,trap.r,'#9329ef35','#efc2ff',3);
      oval(0,0,trap.r*frac,trap.r*frac,'#b44aed55','#ffd4ff',1.8);
      for(let j=0;j<8;j++){g.rotate(Math.PI/4);line(0,-trap.r,trap.r*.72,trap.r*.72,'#e5b3ff9c',2);}
      g.restore();continue;
    }
    oval(trap.x,trap.y,trap.r,trap.r*ISO,'#ff351929','#ff5e29',2);
    const r=trap.r*clamp(1-trap.t/(trap.life||1.28),0,1);
    oval(trap.x,trap.y,r,r*ISO,'#ff752977');
  }
  for(const w of FX.waves){
    const r=(1-w.t/.4)*w.r;
    g.globalAlpha=w.t/.4;
    oval(w.x,w.y,r,r*ISO,null,w.color,3);
  }
  g.globalAlpha=1;
  const units=[run.hero,run.ally,...run.foes].filter(p=>!p.morph&&onScreen(p));
  const warnings=[];
  for(const a of units)footLight(a,lights,t);
  for(const a of units){
    const cue=a!==run.hero&&a!==run.ally?attackCue(a,run.hero,f):null;
    if(cue)warnings.push([a,cue]);
    ground(a,t,cue);
  }
  const things=props.filter(p=>!['bones','trap','debris'].includes(p.kind));
  for(const p of [...things,...doors,...units].sort((a,b)=>a.y-b.y)){
    if(p.gear){actor(p,t);continue;}
    g.save();
    if(['column','gate','relic'].includes(p.kind)&&units.some(u=>Math.abs(u.x-p.x)<82&&p.y>u.y&&p.y-u.y<202))g.globalAlpha=.41;
    if(p.kind==='relic')relic(p);
    else drawProp(g,p,t);
    g.restore();
  }
  for(const p of FX.pieces)if(onScreen(p)&&p.z)paintPiece(p);
  illuminance(run,t,lights);
  if(run.cut)chamberCast(run.cut,t);
  if(FX.flash){
    const h=run.hero,f=FX.flash/.37,r=1-f;
    glow(h.x,h.y-14,280+160*r,'#ffef9f',f*.88);
    glow(h.x,h.y-26,130,'#fffbea',f);
    g.save();g.translate(h.x,h.y-26);g.globalAlpha=f;
    for(let i=0;i<16;i++){
      g.rotate(Math.PI/8);
      line(24,0,(i%2?108:192)*(1+r),0,'#fffcdd',2.7*f);
    }
    g.restore();
  }
  if(FX.thread){
    const {from,to,life}=FX.thread;
    g.save();g.globalAlpha=life/.45;
    line(from.x,from.y-61,to.x,to.y-50,'#c4fff3',3);glow(to.x,to.y-53,89,'#7effda',.6);g.restore();
  }
  for(const d of doors)threshold(d,t,run);
  for(const d of run.points)if(onScreen(d)&&(d.hidden||shown(d)))pointOfInterest(d,t,run);
  const labels=[];
  for(const d of run.drops)if(onScreen(d))treasure(d,t,run,warnings,labels);
  for(const tag of labels)lootLabel(tag);
  for(const s of run.shots){
    const dx=Math.cos(s.dir),dy=Math.sin(s.dir)*ISO,y=s.y-51;
    const col=s.ally?'#9ffdf6':'#ff8250';
    line(s.x,y,s.x-dx*92,y-dy*92,col+'50',2.4);
    line(s.x,y,s.x-dx*46,y-dy*46,col,2.4);
    glow(s.x,y,17,col,.8);
    diamond(s.x,y,4,'#fff9e9');
  }
  if(run.arcEnd&&run.arcUntil>t){
    const from=run.arcFrom,to=run.arcEnd;
    let x=from.x,y=from.y-61;
    for(let i=1;i<=8;i++){
      const u=from.x+(to.x-from.x)*i/8,v=from.y-61+(to.y-from.y)*i/8+(i<8?Math.sin(i*78)*14:0);
      line(x,y,u,v,'#8ba4fb70',9);line(x,y,u,v,'#d7eaff',2.4);x=u;y=v;
    }
  }
  if(run.boltTime>0 && run.bolt){
    const from=run.hero,to=run.bolt;
    line(from.x,from.y-78,to.x,to.y-50,'#c4164988',7);
    line(from.x,from.y-78,to.x,to.y-50,'#ff9b61',2);
  }
  if(FX.clash)guardFlash(run.hero);
  for(const p of FX.dots){
    g.globalAlpha=Math.min(1,p.t*5);
    line(p.x,p.y-p.z,p.x-p.dx*.028,p.y-p.z-(p.dy-p.dz)*.028,p.color,p.w);
  }
  for(const p of FX.words){
    g.globalAlpha=Math.min(1,p.t*3);
    label(p.v,p.x,p.y-(.84-p.t)*61,p.c,p.size);
  }
  g.globalAlpha=1;
  if(run.cut)return;
  for(const a of units)if(a.lost)woundStatus(a,FX.pieces.find(p=>p.a===a&&p.notice>0));
  for(const p of FX.pieces)if(!p.a.hp&&p.notice>0&&onScreen(p.a))woundStatus(p.a,p);
  for(const [a,cue] of warnings)combatMark(a,cue);
  // A small pointer keeps threats and the destination legible on narrow screens.
  for(const a of [run.ally,run.rider,...run.foes.filter(u=>u.alert&&(u.wind||run.arena)),run.goal]){
    if(!a||a.hp===0)continue;
    const dx=(a.x-run.hero.x)*v.s,dy=(a.y-run.hero.y)*v.s;
    const factor=Math.min((v.w*.5-23)/Math.abs(dx),(v.h*.38-24)/Math.abs(dy));
    if(factor>=1)continue;
    const col=a===run.ally?'#88dfda':a===run.goal?'#ffe39a':'#ff8159';
    g.save();g.translate(run.hero.x+factor*dx/v.s,run.hero.y+factor*dy/v.s);
    g.rotate(Math.atan2(dy,dx));g.scale(1/v.s,1/v.s);
    g.beginPath();g.moveTo(-6,-8);g.lineTo(9,0);g.lineTo(-6,8);g.lineTo(-2,0);g.closePath();
    g.strokeStyle='#140c07';g.lineWidth=2;g.stroke();g.fillStyle=col;g.fill();g.restore();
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
function gateName(d){
  return d.exit?(run.inquisition?'Покинуть застенки':run.temple?'В застенки инквизиции':'В Тёмный храм'):d.open?'Закрыть решётку':'Открыть решётку';
}
function threshold(d,t,run){
  const active=run.hover===d||run.goal===d||run.showNames;
  const {x,y}=d;
  const forward=run.inHall?d.to===run.map:d.room===run.map;
  const dest=run.inHall?d.room:d.to;
  const god=DEITIES[dest],color=god?.color||(run.visited.has(dest)?'#9ed9e7':'#ffd78d');
  if(!active&&!forward&&!d.exit)return;
  const top=y-174+Math.sin(t*2.7)*3;
  const title=d.exit?(run.hasKey?gateName(d):run.temple?'Нужна печать':'Нужен ключ'):god?'Алтарь · '+god.side:run.rooms[dest].short;
  glow(x,top,53,color,.24);
  diamond(x,top,14,'#211711',color);
  diamond(x,top,6,d.open?color:'#d8a56064',color);
  if(active||d.exit||forward){
    const high=top<view.y+view.h/view.s*.24;
    label(title,x,high?y+42:top-22,color,Math.max(17,11/view.s));
  }
}
const treasureArt=new Map();
function treasure(d,t,run,warnings,labels){
  const {x,y,item}=d, color=ratingColors[item.rarity];
  const active=run.hover===d || run.goal===d || run.showNames;
  const danger=warnings.some(([a])=>Math.abs(a.x-x)<260&&Math.abs(a.y-y)<200);
  if(danger&&!active){
    oval(x,y,14,6,'#100b0a',color,1.6);
    diamond(x,y-7,6,color,'#221914');return;
  }
  const rise=Math.sin(t*3+item.uid)*2;
  const opacity=1-d.delay*1.8;
  g.save();
  g.globalAlpha=opacity;
  oval(x,y,24,10,'#0009');
  glow(x,y-15,44,color,.2+item.rarity*.08);
  if(!danger&&(active||item.rarity>=2)){
    const height=36+item.rarity*26;
    const pillar=g.createLinearGradient(x,y,x,y-height);
    pillar.addColorStop(0,color+'ce');pillar.addColorStop(1,color+'00');
    g.fillStyle=pillar;
    g.beginPath();g.moveTo(x-3,y);g.lineTo(x-8,y-height);g.lineTo(x+8,y-height);g.lineTo(x+3,y);g.fill();
    line(x,y-20,x,y-height,pillar,2.1);
  }
  oval(x,y,19,7,null,color,1.5);
  if(!treasureArt.has(item.id)){
    const c=document.createElement('canvas');c.width=c.height=128;
    const ctx=c.getContext('2d');ctx.translate(64,64);ctx.scale(2,2);
    drawLootIcon(ctx,item);treasureArt.set(item.id,c);
  }
  g.shadowColor='#100802';g.shadowBlur=6;
  g.drawImage(treasureArt.get(item.id),x-19,y-38+rise,38,38);
  g.restore();
  if(active){
    const size=Math.max(19,13/view.s),text=shortName(item);
    g.save();g.font='600 '+size+'px Spectral, serif';
    const w=g.measureText(text).width/2+size*.45;g.restore();
    const left=view.x+w,right=view.x+view.w/view.s-w;
    const cx=clamp(x,left,right),row=size*1.42;
    let cy=y-58;
    // Pack nearby drops into rows. Move away from the weapon, not across
    // the winding enemy's head. Never search indefinitely on a full screen.
    const rows=Math.ceil(view.h/(row*view.s));
    for(let i=0;i<=rows*2;i++){
      const candidate=y-58+(i%2?1:-1)*Math.ceil(i/2)*row;
      if(candidate<view.y+row||candidate>view.y+view.h/view.s-row)continue;
      if(warnings.some(([a])=>Math.abs(a.x-cx)<w+66&&candidate>healthBarY(a)-row*2&&candidate<a.y+row))continue;
      if(!labels.some(o=>Math.abs(o.cx-cx)<o.w+w&&Math.abs(o.cy-candidate)<row-.01)){
        cy=candidate;break;
      }
    }
    labels.push({cx,cy,x,y,text,w,size,color});
  }
}
function lootLabel({cx,cy,x,y,text,w,size,color}){
  if(Math.abs(cy-y+58)>1||Math.abs(cx-x)>1)line(x,y-24,cx,cy,color+'90',1.4);
  g.fillStyle='#110e0ce6';g.fillRect(cx-w,cy-size*.68,w*2,size*1.3);
  line(cx-w,cy+size*.62,cx+w,cy+size*.62,color+'90',1.3);
  label(text,cx,cy+size*.33,color,size);
}
function shortName(item){
  const name=({horsemen:'Копыта всадников',angelStep:'Поступь ангела',hellfire:'Огонь преисподней',angelLight:'Свет ангелов'})[item.id]||item.name;
  return name+(item.rank?' +'+item.rank:'');
}
function targetAt(pos){
  if(run.foes.some(e=>Math.abs(e.x-pos.x)<48&&pos.y>healthBarY(e)&&pos.y<e.y+12))return null;
  const point=run.points.find(o=>(o.room===run.map||o.hidden&&run.discovered.has(o.room))&&
    Math.abs(pos.x-o.x)<(o.hidden?62:93)&&pos.y>o.y-(o.hidden?90:245)&&pos.y<o.y+23);
  if(point)return point;
  const targets=[...run.doors.filter(d=>!d.lock||d.lock.open),...run.drops];
  return closest(pos,targets.filter(o=>Math.abs(pos.x-o.x)<(o.to?69:40)&&pos.y>o.y-(o.to?229:54)&&pos.y<o.y+15));
}

function pointLabel(d,run){
  const done=run.resolved(d.room);
  switch(d.action){
    case 'inspect':return 'Осмотреть трещину';
    case 'shrine':return ironCore(run.hero)?'Боги молчат':done?'Вспомнить дар':prayerChoices(run.hero,d.room).length?'Помолиться':'Оба дара приняты';
    case 'scene':return done?'Вспомнить встречу':d.room==='archive'?'Прочесть книгу':'Осмотреть гробницу';
    case 'secret':return d.room==='well'?(done?'Источник иссяк':'Испить воды'):(done?'Сундук пуст':'Открыть сундук');
  }
}
function pointOfInterest(d,t,run){
  const {x,y}=d;
  const selected=d===run.hover||d===run.goal,near=distance(d,run.hero)<240;
  const secret=d.action==='inspect',done=!secret&&run.resolved(d.room);
  const c=secret?'#8ff5df':done?'#d8cbb1':DEITIES[d.room]?.color||(d.room==='well'||d.room==='crypt'?'#9ff3f8':'#ffce77');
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
    if(!done||near||selected){
      for(let i=0;i<10;i++){
        const life=(i*.27+t*.37)%1;
        g.globalAlpha=Math.sin(life*Math.PI)*.82;
        diamond(x+Math.sin(i*9+t)*82,y-12-life*154,2.7,c);
      }
    }
  }
  g.globalAlpha=1;
  if(!done||selected||near||run.showNames){
    const top=y-(secret?67:DEITIES[d.room]?248:188);
    label(pointLabel(d,run),x,top,c,Math.max(18,11/view.s));
  }
  g.restore();
}
