'use strict';

// Each drawing is anchored at the centre of its footprint. The cursor, lights
// and collision shapes use the same ground point as this renderer.
window.drawProp=(()=>{
  const iso=.62, tau=Math.PI*2;
  const {sin,cos}=Math;
  const cache=new Map();
  const clamp=n=>Math.max(0,Math.min(1,n));
  const ease=n=>clamp(n)**2*(3-2*clamp(n));

  function tile(c,key,x,y,w,h,paint,scale=1.5){
    let image=cache.get(key);
    if(!image){
      image=document.createElement('canvas');
      image.width=Math.ceil(w*scale); image.height=Math.ceil(h*scale);
      const s=image.getContext('2d');
      s.scale(image.width/w,image.height/h);
      s.translate(-x,-y);
      s.lineJoin=s.lineCap='round';
      paint(s);
      if(cache.size>=156)cache.delete(cache.keys().next().value);
      cache.set(key,image);
    }
    c.drawImage(image,x,y,w,h);
  }
  function dice(seed){
    return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  }
  function poly(c,pts,fill,stroke,width=1){
    c.beginPath();
    for(const [x,y] of pts)c.lineTo(x,y);
    if(fill){c.closePath();c.fillStyle=fill;c.fill();}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
  }
  function oval(c,x,y,w,h,fill,stroke,width=1){
    c.beginPath();c.ellipse(x,y,w,h,0,0,tau);
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
  }
  function stops(gradient,colors){
    colors.forEach((col,i)=>gradient.addColorStop(i/(colors.length-1),col));
    return gradient;
  }
  const linear=(c,x,y,u,v,...colors)=>stops(c.createLinearGradient(x,y,u,v),colors);
  function haze(c,x,y,w,h,...colors){
    c.save();c.translate(x,y);c.scale(w,h);
    c.fillStyle=stops(c.createRadialGradient(0,0,0,0,0,1),colors);
    c.fillRect(-1,-1,2,2);c.restore();
  }
  function shadow(c,rx,ry){
    haze(c,rx*.23,ry*.22,rx*1.62,ry*1.52,'#040508da','#06070987','#09090c00');
    haze(c,0,0,rx*1.16,ry*1.1,'#020203ed','#050403d8','#06060700');
  }

  // Atlas rectangles and destinations, both in pixels. The base of the
  // upright objects sits a little below the origin due to foreshortening.
  const atlas={
    tower:[108,0,205,418,-64,-226,128,262],
    gargoyle:[106,834,207,420,-65,-226,130,262],
    barrel:[480,18,298,392,-45,-87,90,111],
    crate:[868,8,346,411,-55,-96,110,130],
    clean:[9,423,408,399,-82,-102,164,155],
    ragged:[841,843,411,409,-82,-102,164,155],
    torch:[514,416,227,425,-39,-134,78,155],
    bones:[842,454,401,342,-44,-32,88,64],
    debris:[419,879,416,334,-66,-41,132,82]
  };
  function fragments(c,variant,wood){
    const rnd=dice(41+variant);
    for(let j=0;j<(wood?42:22);j++){
      const a=rnd()*tau,r=30+rnd()*51;
      c.save();c.translate(cos(a)*r,sin(a)*r*iso);c.rotate(rnd()*tau);
      const h=.6+rnd()*1.15, w=1+rnd()*(j%5?4:13);
      poly(c,[[-w,h],[w,-h],[w*.6,h*1.6]],'#0b0907d9','#100b08ab',1.5);
      poly(c,[[-w,0],[w,-h],[w*.54,h*.65]],wood?'#795033':'#968367',wood?'#322216':'#453727',.5);
      poly(c,[[-w,0],[w,-h]],null,wood?'#bb9164':'#cebb95',.65);
      c.restore();
    }
    if(wood)return;
    // A few long bones around the skull, with worn ends and cast shadows.
    for(let j=0;j<3;j++){
      const a=variant*2.6+j*2.1;
      c.save();c.translate(55*cos(a),35*sin(a));c.scale(1,iso);c.rotate(a+1.05+rnd());
      const w=12+rnd()*10;
      poly(c,[[-w,2],[0,3],[w,2]],null,'#090606ad',7);
      const bone=linear(c,0,-2,0,3,'#f2ddad','#aa9166','#4c3722');
      poly(c,[[-w,0],[0,.5],[w,0]],null,bone,3.8);
      for(const side of [-1,1]){
        oval(c,w*side,-1,3.3,2.2,bone,'#3b241590',.6);
        oval(c,w*side,2,2.9,2.55,'#907753','#36251977',.7);
        oval(c,w*side,1,2.4,1.1,'#ceb38b');
      }
      c.restore();
    }
  }
  function still(c,kind,variant,rim){
    const src=atlas[kind];
    const rubble=kind==='bones'||kind==='debris',bed=kind==='clean'||kind==='ragged';
    const column=kind==='tower'||kind==='gargoyle';
    const box=column?[-106,-232,228,304]:bed?[-100,-108,214,180]:
      rubble?[-102,-62,204,124]:kind==='torch'?[-48,-138,110,174]:
      kind==='barrel'?[-62,-90,144,139]:[-76,-100,176,158];
    tile(c,kind+variant+rim,...box,s=>{
      if(rubble)fragments(s,variant,kind==='debris');
      else{
        const radius=column?64:bed?60:kind==='torch'?31:kind==='crate'?51:42;
        shadow(s,radius,radius*iso);
      }
      s.save();
      if(variant&2)s.scale(-1,1);
      if(rubble){
        s.scale(1,iso);s.rotate(variant*.89);s.scale(1,1/iso);
      }
      // A tight contact shadow follows the silhouette of scattered objects.
      if(rubble||bed){
        s.shadowColor='#080605ed';s.shadowOffsetX=2;s.shadowOffsetY=4;s.shadowBlur=4;
      }
      s.imageSmoothingQuality='high';
      s.drawImage(maps.props,...src);
      s.restore();
      if(variant&1){
        s.globalCompositeOperation='source-atop';
        s.fillStyle=variant===1?'#25170f26':'#0a172435';
        s.fillRect(...box);
      }
      if(column)edgeLight(s,rim);
    });
  }

  // Metal colours progress from the unlit return face to the shiny bevel.
  const iron=['#0a0a0c','#1e2023','#3a393a','#666466','#a39e90','#e5d8bb'];
  const bronze=['#190f0c','#392218','#613e26','#936138','#c69a5e','#ffdaa0'];
  const gold=['#251309','#553117','#985723','#c2883c','#edbd64','#fff1b6'];
  const stone=['#0c0b0b','#282628','#464344','#605b54','#8e887a','#afa58e'];
  let oxide;
  function grain(c,x,y,w,h,strength=.21){
    // Share one fine grain map between all the metal parts.
    if(!oxide){
      const rnd=dice(1587);
      oxide=document.createElement('canvas');
      oxide.width=288;oxide.height=348;
      const s=oxide.getContext('2d');
      s.scale(1.5,1.5);
      for(const [colour,count] of [['#fff5e564',2200],['#b35a2985',2200],['#07070a8e',4400]]){
        s.fillStyle=colour;
        for(let i=0;i<count;i++){
          s.fillRect(rnd()*192,rnd()*232,.35+rnd()*1.17,.45+(i%13?1.2:4.2)*rnd());
        }
      }
    }
    c.save();c.globalCompositeOperation='source-atop';c.globalAlpha=strength;
    c.drawImage(oxide,0,0,w*1.5,h*1.5,x,y,w,h);
    c.restore();
  }
  function rivet(c,x,y,r,p=bronze){
    oval(c,x+.5,y+.8,r*1.17,r*1.16,'#070504dc');
    oval(c,x,y,r,r,linear(c,x-r,y-r,x+r,y+r,p[4],p[2],p[1]));
    oval(c,x-.31*r,y-.42*r,r*.39,r*.27,p[5]);
  }

  // Along the door +s runs to the right and +d towards the camera. Mirroring
  // this entire assembly exchanges the two isometric axes.
  const railPoint=(s,z,d=0)=>[s-d,(s+d)*iso-z];
  function block(c,s,z,w,h,d,p,offset=0){
    const l=s-w/2,r=s+w/2,f=offset+d/2,b=offset-d/2;
    const A=railPoint(l,z+h,b),B=railPoint(r,z+h,b),C=railPoint(r,z+h,f),D=railPoint(l,z+h,f);
    const front=railPoint(l,z,f),corner=railPoint(r,z,f),end=railPoint(r,z,b);
    poly(c,[D,C,corner,front],linear(c,D[0],D[1],D[0]-h*.45,D[1]+h*.73,p[3],p[2],p[1]),p[0],.85);
    poly(c,[C,B,end,corner],p[1],p[0],.8);
    poly(c,[A,B,C,D],linear(c,A[0],A[1],B[0],B[1],p[4],p[3],p[2]),p[0],.6);
    poly(c,[A,D,C],null,p[4],.92);
    poly(c,[D,front],null,p[4],.58);
    poly(c,[C,corner],null,p[3],.82);
  }
  function rod(c,x,z,h,r,p=iron){
    const y=x*iso-z;
    const g=linear(c,x-r,y,x+r,y,p[0],p[4],p[3],p[2],p[1],p[0]);
    c.fillStyle=g;c.fillRect(x-r,y-h,r*2,h);
    poly(c,[[x-r,y],[x-r,y-h],[x+r,y-h],[x+r,y]],null,p[0],.76);
  }
  function point(c,x,y,r,h,p){
    const tip=[x,y-h];
    poly(c,[[x-r,y],tip,[x+r,y],[x,y+r*.65]],p[2],p[0],.97);
    poly(c,[[x-r,y],tip,[x-1,y+1]],linear(c,x,y-h,x,y,p[5],p[3],p[1]));
    poly(c,[[x-1,y+1],tip,[x+1.6,y+r*.5]],p[4]);
    poly(c,[[x+1,y+2],tip,[x+r,y]],p[2]);
    poly(c,[[x-r,y],tip],null,p[5],.6);
  }
  function post(c,x,p){
    block(c,x,0,15,7,15,stone);
    block(c,x,7,12,16,12,iron);
    block(c,x,23,14,3,14,p);
    block(c,x,26,9,100,9,iron);
    rod(c,x-4,32,87,1.6,p);
    rod(c,x+3,33,87,1.6,p);
    block(c,x,58,12,4,12,p);
    block(c,x,119,12,6,12,p);
    block(c,x,125,14,14,14,iron);
    block(c,x,139,16,4,16,p);
    point(c,x,x*iso-143,7,13,p);
    for(const z of [16,133])rivet(c,...railPoint(x,z,7),2.6,p);
  }
  function chain(c,start,end,sag,p){
    const [x1,y1]=start,[x2,y2]=end,steps=Math.ceil(Math.hypot(x1-x2,y1-y2)/3.9);
    for(let i=0;i<=steps;i++){
      const f=i/steps;
      c.save();c.translate(x1+(x2-x1)*f,y1+(y2-y1)*f+sag*4*f*(1-f));
      c.rotate(Math.atan2(y2-y1+4*sag*(1-2*f),x2-x1));
      const ry=i%2?1.65:.7;
      oval(c,0,.36,3,ry,null,p[0],2);
      oval(c,0,0,3,ry,null,p[3],1.2);
      poly(c,[[-1,-ry],[1,-ry]],null,p[5],.64);
      c.restore();
    }
  }
  function lock(c,exit){
    const p=exit?gold:bronze;
    c.save();c.transform(.93,iso*.93,0,1,-7,-67);
    const rays=[];
    for(let j=0;j<24;j++){
      const a=j*tau/24,r=j%2?15:j%6?20:23;
      rays.push([r*cos(a),r*sin(a)]);
    }
    poly(c,rays,linear(c,0,-22,0,22,p[5],p[2],p[4],p[1]),p[0],1.35);
    for(let j=0;j<12;j++){
      const a=j*tau/12;
      poly(c,[[12*cos(a),12*sin(a)],rays[j*2]],null,p[4],.7);
    }
    oval(c,0,0,14,14,linear(c,0,-14,0,14,p[5],p[2],p[4]),p[0],1.7);
    oval(c,0,0,11,11,'#20130e',p[1],1);
    oval(c,0,0,9,9,linear(c,0,-9,0,9,'#cf7044','#5c1b10','#2a1009'),p[4],1);
    oval(c,0,-2,3.5,3.5,'#080505',p[5],.6);
    poly(c,[[-1.5,0],[1.5,0],[2.7,6.3],[-2.7,6.3]],'#080505');
    c.restore();
  }
  function portcullis(c,bars,exit,variant){
    const p=exit?gold:bronze;
    for(let k=-3;k<=3;k++){
      const x=k*12;
      rod(c,x,2,132,bars?2.45:2.83);
      if(!bars)point(c,x,x*iso-129,5.2,k%2?16:22,p);
      else if(k%2===0)block(c,x,14,6,5,6,p);
    }
    if(bars){
      for(const s of [-48,48])block(c,s,0,7,147,8,iron);
    }
    c.save();c.transform(1,iso,0,-1,0,0);
    for(let x=-48;x<48;x+=12){
      for(const side of [-1,1]){
        const a=x+6+6*side;
        c.beginPath();c.moveTo(a,90);c.bezierCurveTo(a,106,a-side*2,110,x+6,115);
        for(const [width,color] of [[4.6,iron[0]],[2.7,iron[3]],[.85,p[3]]]){
          c.lineWidth=width;c.strokeStyle=color;c.stroke();
        }
      }
      if(!bars)poly(c,[[x+3,112],[x+6,105],[x+9,112],[x+6,116]],p[4],p[1],.8);
    }
    c.restore();
    const rails=bars?[8,62,116,134]:[8,21,67,111,121];
    for(const z of rails){
      block(c,0,z,99,z===67?8:5,7,iron);
      for(let k=-3;k<=3;k++)rivet(c,...railPoint(k*12,z+2.5,3.6),1.45,bars?iron:p);
    }
    if(!bars){
      for(const x of [-43,43])chain(c,railPoint(x,104,6),railPoint(0,70,7),16,p);
      lock(c,exit);
    }else if(variant&1){
      const end=railPoint(8,67,5);
      chain(c,railPoint(-36,118,5),end,21,iron);
      chain(c,end,railPoint(36,118,5),20,iron);
    }
    grain(c,-57,-189,114,231);
  }
  function gate(c,p,bars,variant){
    const exit=!!p.exit,opening=bars?0:clamp(p.progress||0);
    if(p.axis==='i')c.scale(-1,1);
    if(!bars){
      // A narrow stripe shines through the teeth of the portcullis.
      // Its interrupted shadow retracts with the gate.
      c.save();c.transform(1,iso,-1,iso,0,0);
      c.globalCompositeOperation='lighter';
      tile(c,'doorlight',-55,-85,110,170,s=>{
        haze(s,0,0,55,85,'#ffce73bc','#ff9c3e52','#e6762000');
      });
      if(opening<1){
        c.globalCompositeOperation='source-over';c.scale(1,1-opening);
        tile(c,'doorteeth',-51,-76,102,152,s=>{
          s.fillStyle=linear(s,0,-76,0,76,'#100a0700','#140a09a1','#100a0700');
          for(let i=-3;i<=3;i++)s.fillRect(i*12-2,-76,4,152);
        });
      }
      c.restore();
    }
    if(opening===0||opening===1){
      // Only moving gates need multiple layers and the clipped pit.
      const key=bars?'fixed'+(variant&1):'idle'+exit+opening;
      tile(c,key,-84,-198,168,260,s=>gateLayers(s,bars,exit,variant,opening));
    }else gateLayers(c,bars,exit,variant,opening);
  }
  function gateLayers(c,bars,exit,variant,opening){
    const id=exit?'gold':'iron',trim=exit?gold:bronze;
    tile(c,bars?'sill':'far'+id,-84,-198,168,260,s=>{
      s.save();s.transform(1,iso,0,1,0,0);shadow(s,44,11);s.restore();
      block(s,0,-1,110,3,16,stone);
      block(s,0,1,97,1.5,8,iron);
      poly(s,[railPoint(-48,3.7),railPoint(48,3.7)],null,'#040405',3.7);
      if(bars)return;
      post(s,-50,trim);grain(s,-68,-191,38,184);
    });
    if(opening<1){
      c.save();
      if(opening>0){
        c.beginPath();c.moveTo(-64,-203);c.lineTo(64,-203);
        c.lineTo(64,64*iso+3);c.lineTo(-64,-64*iso+3);c.closePath();c.clip();
        c.translate(0,158*opening);
      }
      tile(c,bars?'bars'+(variant&1):'door'+id,-68,-194,136,242,
        s=>portcullis(s,bars,exit,variant));
      c.restore();
    }else{
      poly(c,[railPoint(-43,3.5),railPoint(43,3.5)],null,exit?'#fae3a995':'#acc9ca8c',1.8);
    }
    if(!bars)tile(c,'near'+id,30,-136,44,192,s=>{
      post(s,50,trim);grain(s,32,-127,36,179);
    });
  }

  // The square trap occupies almost an entire tile. Holes and moving tips
  // share this sorted list, so the visible point always comes out of its socket.
  const sockets=[];
  for(let i=-30;i<=30;i+=20)for(let j=-30;j<=30;j+=20){
    sockets.push({x:i-j,y:(i+j)*iso-2,h:43+Math.sin(i*17+j*4)*4});
  }
  sockets.sort((a,b)=>a.y-b.y);
  function trapBed(c){
    c.save();c.transform(1,iso,-1,iso,0,-2);
    const rect=(r,fill,stroke,width=1)=>{
      if(fill){c.fillStyle=fill;c.fillRect(-r,-r,r*2,r*2);}
      c.strokeStyle=stroke;c.lineWidth=width;c.strokeRect(-r,-r,r*2,r*2);
    };
    rect(47,'#100f0f','#0b0908',2);
    rect(46,linear(c,-46,-46,46,46,'#6d655a','#382d24','#564332','#27211e'),'#9e866b');
    rect(43,'#332a23','#0c0907');
    rect(41,linear(c,-42,-43,41,42,'#343436','#4e4742','#282624'),'#847260');
    for(let j=-20;j<=20;j+=20){
      for(let i=0;i<2;i++){
        poly(c,[[j,-40],[j,40]],null,'#120e0d',2);
        poly(c,[[j+1.2,-40],[j+1.2,40]],null,'#73655b',.58);
        c.rotate(Math.PI/2);
      }
    }
    for(let j=0;j<4;j++){
      c.rotate(Math.PI/2);
      for(const x of [-44,-20,0,20,44])rivet(c,x,-44,1.24,iron);
      for(const x of [-36,-31,-26,26,31,36]){
        poly(c,[[x-1,-45.5],[x+1,-43]],null,'#251810',2);
      }
    }
    c.restore();
    for(const {x,y} of sockets){
      oval(c,x,y+1.4,10,6.4,'#0a0706');
      oval(c,x,y,10,6.4,linear(c,x-8,y-5,x+8,y+5,'#9b8876','#3d3530','#786351'),'#18130f',.8);
      oval(c,x,y,7.4,4.6,'#070607','#241c16',1.3);
      oval(c,x,y-.9,5.8,2.4,'#0f0c0b');
    }
    grain(c,-96,-62,192,124,.19);
  }
  function trapHeat(c){
    c.save();c.transform(1,iso,-1,iso,0,-2);
    c.lineWidth=2.1;c.strokeStyle='#ff531ccd';c.strokeRect(-41,-41,82,82);
    c.lineWidth=.7;c.strokeStyle='#ffcf82';c.strokeRect(-41,-41,82,82);
    for(let j=0;j<4;j++){
      c.rotate(Math.PI/2);
      for(const x of [-36,-31,-26,26,31,36]){
        poly(c,[[x-1,-45.5],[x+1,-43]],null,'#ff7436',1.45);
      }
    }
    c.restore();
    for(const {x,y} of sockets){
      haze(c,x,y,18,10,'#fe4c1fb8','#ff170600');
      oval(c,x,y,6.9,4.15,'#731804','#ff5927',.7);
      oval(c,x,y+.55,5.5,3.3,'#fd511e');
      oval(c,x,y+.7,3.1,2.4,'#ffbd70');
    }
  }
  function spikes(c,rise){
    for(const {x,y,h} of sockets){
      const base=5.8*rise;
      point(c,x,y,base,h*rise,iron);
      poly(c,[[x-base,y],[x-.55*base,y-11*rise],[x,y+base*.53]],'#7f3d28b0');
      poly(c,[[x,y+base*.5],[x+base,y]],null,'#ef894d',1);
      poly(c,[[x-1.1,y-rise*(h-9)],[x,y-rise*h]],null,'#fff0c9',.83);
    }
  }
  function trap(c,phase){
    tile(c,'panel',-101,-65,202,128,trapBed);
    if(phase<=0)return;
    c.save();
    c.globalAlpha*=phase>=.7?.66:clamp(.32+.74*phase+.2*sin(phase*34));
    tile(c,'fire',-101,-65,202,128,trapHeat);
    c.restore();
    if(phase>=.7){
      const lift=Math.round(8*ease((phase-.7)/.078));
      if(lift>0)tile(c,'spikes'+lift,-74,-90,148,140,s=>spikes(s,lift/8));
    }
  }

  // A periodic flow field feeds a short, reusable animation. The flame itself
  // is translucent. Light falling on the walls and actors belongs to the room.
  const noise=Float32Array.from({length:32*16},dice(5579));
  function flow(x,y){
    const i=Math.floor(x),j=Math.floor(y);
    const a=(j&15)*32,b=((j+1)&15)*32,u=i&31,v=(i+1)&31;
    const dx=x-i,dy=y-j;
    return (noise[a+u]*(1-dx)+noise[a+v]*dx)*(1-dy)
      +(noise[b+u]*(1-dx)+noise[b+v]*dx)*dy-.5;
  }
  function flame(c,color,frame){
    const image=c.createImageData(80,103);
    const pixels=image.data,hex=Number.parseInt(color.slice(1),16);
    const r=hex>>16,g=hex>>8&255,b=hex&255;
    const t=frame/24,wind=sin(t*tau),lean=cos(2*t*tau);
    for(let j=0;j<103;j++){
      const h=(90-j)/90;
      const drift=h*(9*wind+5*lean+5*sin(h*9+t*tau*2));
      const width=26-17*h;
      for(let i=0;i<80;i++){
        const x=i-40+drift;
        const a=flow(x/15+15,h*5-t*16);
        const u=x+a*(9+18*h);
        const detail=flow((x+a*6)/6+6,h*7-t*16);
        const heat=(1-Math.abs(u)/width)*(.97-h*.5)-h*.62
          +a*.54+detail*.78+flow(x/3,h*13-t*32)*.22;
        const alpha=clamp(heat*4.2)*clamp(1+h*8-x*x*.0014)*clamp((1-h)*6);
        if(alpha===0)continue;
        const white=ease((heat-.13)*1.08);
        const k=(j*80+i)*4;
        pixels[k]=r+(255-r)*white;
        pixels[k+1]=g+(255-g)*white;
        pixels[k+2]=b+(226-b)*white*white;
        pixels[k+3]=255*alpha;
      }
    }
    c.putImageData(image,0,0);
  }
  function fire(c,color,t){
    const frame=Math.floor(t*24)%24;
    c.translate(0,-94);
    c.save();c.globalCompositeOperation='lighter';c.globalAlpha*=.55+.08*sin(17*t)+.05*cos(29*t);
    haze(c,0,-20,48,54,color+'d5',color+'00');
    haze(c,0,0,33,10,color,color+'00');
    c.restore();
    tile(c,color+frame,-40,-90,80,103,s=>flame(s,color,frame),1);
    c.save();c.globalCompositeOperation='lighter';
    const opacity=c.globalAlpha;
    for(let j=0;j<11;j++){
      const u=(t*(.92+.32*sin(j*31))+j*.31)%1;
      const x=sin(j*5+u)*17+sin(3.8*t+j*17)*8*u;
      c.globalAlpha=opacity*(1-u);
      c.fillStyle=j%2?color:'#ffe89c';
      c.fillRect(x,-7-u*(94+17*sin(j)),1.3,1.55+u*2.2);
    }
    c.restore();
  }

  const onyx=['#101020','#201d30','#37364a','#656379','#a6a5ac','#e3d6bb'];
  const ivory=['#171326','#3d3745','#74697a','#998f99','#cbc6bd','#f2dbc3'];
  function candle(c,x,y,h){
    const top=y-h;
    oval(c,x,y+1,6.2,2.6,'#291822','#e9c580');
    c.fillStyle=linear(c,x-3,y,x+3,y,'#9d6038','#fff4bf','#f5b878','#995637');
    c.fillRect(x-3,top,6,h);
    oval(c,x,top,3.2,1.55,'#ffe4a4');c.fillStyle='#7c451e';c.fillRect(x-.56,top-4,1.1,4);
    haze(c,x,top-7,20,22,'#ffce69ec','#ff862969','#ff4e0c00');
    c.fillStyle='#ffcc63';
    c.beginPath();c.moveTo(x,top-2);c.bezierCurveTo(x-6,top-3,x-1,top-11,x+1,top-15);
    c.bezierCurveTo(x-1,top-8,x+7,top-5,x,top-2);c.fill();
    oval(c,x,top-5,1.55,3.6,'#fff9d4');
  }
  function candelabrum(c,t){
    tile(c,'candelabrum',-67,-166,134,203,s=>{
      shadow(s,36,16);
      for(const [z,w,h,p] of [[0,21,6,bronze],[6,19,3,gold],[9,14,8,iron],[17,11,3,gold]])block(s,0,z,w,h,w,p);
      rod(s,0,20,68,4.3,gold);
      for(const y of [22,31,62,79,88])oval(s,0,-y,7,3.8,linear(s,-6,0,7,0,gold[1],gold[4],gold[2]),gold[0]);
      for(const side of [-1,1]){
        for(const n of [1,2]){
          const x=side*(n===1?18:34),y=n===1?-78:-68;
          s.beginPath();s.moveTo(0,n===1?-58:-43);
          s.bezierCurveTo(x*.65,-33,x*1.22,-47,x,y);
          for(const [w,col] of [[5.8,gold[0]],[4,gold[3]],[1.4,gold[5]]]){
            s.lineWidth=w;s.strokeStyle=col;s.stroke();
          }
          point(s,x*.58,-41,3,10,gold);
          oval(s,x,y,8,3.5,gold[2],gold[4]);candle(s,x,y-1,20);
        }
      }
      candle(s,0,-89,27);
    });
    c.save();c.globalCompositeOperation='lighter';c.globalAlpha*=.46+.13*sin(14*t);
    haze(c,0,-99,68,48,'#ffbc5abb','#eb672c00');c.restore();
  }
  // The nearest lamp grazes one side of the shaft. Tint its own alpha
  // mask once per facing, so the return face stays cool even near the fire.
  function edgeLight(s,dir){
    if(!dir)return;
    s.save();s.globalCompositeOperation='source-atop';s.scale(dir,1);
    s.fillStyle=linear(s,-42,0,45,0,'#0c132565','#12172a2e','#fff2b700','#ff7c2126','#ffa54887');
    // The contact shadow is part of the cached sprite, so taper the
    // light before the base instead of colouring the shadow itself.
    s.fillRect(-70,-232,140,185);
    for(let n=0;n<7;n++){s.globalAlpha=1-n/7;s.fillRect(-70,-47+n*5,140,5);}
    s.restore();
  }
  function shrinePillar(c,v,rim){
    const p=v&1?ivory:onyx,light=v&1?'#81eaff':'#e896ff';
    tile(c,'choir'+(v&1)+rim,-92,-255,184,314,s=>{
      shadow(s,68,39);
      for(const [z,w,h,m] of [[0,53,7,onyx],[7,51,5,p],[12,47,3,bronze],[15,44,16,p],[31,45,3,gold],[34,40,5,onyx]]){
        block(s,0,z,w,h,w,m);
      }
      const flutes=[];
      for(let i=0;i<12;i++){
        const a=i*tau/12;
        flutes.push([cos(a)*25,sin(a)*15.5]);
      }
      for(let i=0;i<6;i++){
        const [x,y]=flutes[i],[u,w]=flutes[i+1];
        const lit=i>2?4:3;
        poly(s,[[x,y-39],[u,w-39],[u,w-160],[x,y-160]],
          linear(s,x,0,u,0,p[2],p[lit],p[2],p[1]),p[1],.64);
        poly(s,[[x,y-44],[x,y-155]],null,p[4],1.2);
        const a=(x+u)/2,b=(y+w)/2;
        poly(s,[[a,b-54],[a,b-142]],null,p[1],1.8);
      }
      for(const [y,w,col] of [[-42,29,p[2]],[-47,28,bronze[3]],[-151,28,bronze[3]],[-156,31,p[2]]]){
        s.beginPath();s.ellipse(0,y,w,w*iso,0,0,Math.PI);
        s.strokeStyle=col;s.lineWidth=5;s.stroke();s.lineWidth=1;s.strokeStyle=gold[4];s.stroke();
      }
      for(const x of [-22,0,22]){
        const y=x?-128:-119;
        point(s,x,y,6,18,bronze);
        poly(s,[[x,y-4],[x,y+27],[x+1,y+38],[x+2,y+4]],gold[3],gold[1],.84);
        rivet(s,x,y+2,3.2,gold);
      }
      block(s,0,157,43,10,43,p);block(s,0,167,50,5,50,bronze);block(s,0,172,52,6,52,p);
      for(const x of [-37,37]){
        point(s,x,-172,8,31,p);point(s,x,-180,4.6,24,gold);
      }
      for(let j=0;j<10;j++){
        const a=j*tau/10;oval(s,18*cos(a),-182+11*sin(a),3.7,2.5,gold[3]);
      }
      point(s,0,-177,18,55,onyx);
      poly(s,[[-12,-185],[0,-226],[12,-185],[0,-166]],'#231f46',gold[4],2);
      poly(s,[[-9,-185],[0,-219],[1,-188],[0,-171]],light);
      poly(s,[[8,-185],[0,-217],[2,-188],[0,-171]],'#634280');
      s.save();s.globalCompositeOperation='lighter';
      haze(s,0,-190,33,43,light+'69',light+'00');s.restore();
      grain(s,-59,-194,118,215,.18);edgeLight(s,rim);
    });
  }
  function votive(c){
    tile(c,'votive',-82,-136,164,194,s=>{
      shadow(s,65,31);
      block(s,0,0,76,8,45,onyx);block(s,0,8,69,38,38,ivory);
      block(s,0,46,72,4,42,bronze);block(s,0,50,77,7,47,onyx);
      const cloth=[railPoint(-15,58,-21),railPoint(15,58,-21),railPoint(15,58,24),
        railPoint(15,22,24),railPoint(0,10,24),railPoint(-15,22,24),railPoint(-15,58,24)];
      poly(s,cloth,linear(s,-38,0,-8,0,'#69102c','#b7384d','#450f25'),'#dcb86b',1.45);
      s.save();s.translate(-24,-22);s.transform(1,iso,0,1,0,0);
      point(s,0,2,4,11,gold);s.restore();
      for(const side of [-1,1]){
        const x=side*29,y=x*iso-58;
        candle(s,x+10,y-6,26);candle(s,x,y,18);candle(s,x-10,y+6,13);
      }
      s.transform(1,iso,-1,iso,0,-61);
      s.fillStyle='#593021';s.fillRect(-20,-14,40,28);
      for(const side of [-1,1]){
        s.save();s.scale(side,1);
        s.fillStyle=linear(s,0,0,19,0,'#714029','#ffedb6','#d7b689');
        s.fillRect(0,-13,18,25);s.fillStyle='#793e2e';
        for(let y=-9;y<=8;y+=3)s.fillRect(4,y,y===-9?7:11,.83);
        s.restore();
      }
    });
  }
  function offerings(c,v){
    tile(c,'votiveGroup'+v,-52,-69,104,99,s=>{
      shadow(s,33,11);
      for(let i=0;i<5;i++){
        const x=i*12-24;
        candle(s,x,x*iso,11+(i*19+v*7)%21);
      }
    });
  }
  // Iron gibbets and their posts occupy the same cover footprint as columns.
  const blued=['#0a0a13','#1e202d','#333340','#646374','#9193a0','#ede4d4'];
  const oak=['#160f10','#2f1e1b','#563528','#754932','#ab7f5a','#dbb380'];
  function pillory(c,v,rim){
    tile(c,'gibbet/'+(v%2)+rim,-95,-259,190,314,s=>{
      shadow(s,61,34);
      for(const [z,w,h,p] of [[0,52,9,blued],[9,48,3,bronze],[12,44,13,iron],[25,46,5,bronze],[30,35,135,blued],[165,46,7,bronze],[172,47,10,iron]]){
        block(s,0,z,w,h,w,p);
      }
      for(const z of [40,51,142,153]){
        block(s,0,z,38,5,38,iron);
        for(const i of [-13,13])rivet(s,...railPoint(i,z+2,19),1.85);
      }
      if(v%2){
        // The turning wheel. A second rim catches the light on the teeth.
        s.save();s.translate(-22,-81);s.transform(.78,.45,0,1.18,0,0);
        for(let i=0;i<12;i++){
          s.rotate(tau/12);
          s.fillStyle='#2c1614';s.fillRect(-3,-34,6,34);
          s.fillStyle='#965d40';s.fillRect(-2,-34,2,34);
          point(s,0,-33,3,8,iron);
        }
        oval(s,0,0,32,32,null,iron[0],8);
        oval(s,0,0,32,32,null,bronze[3],4);
        oval(s,0,0,34,34,null,bronze[4],1);
        rivet(s,0,0,8);s.restore();
      }else{
        chain(s,[-32,-145],[-9,-69],10,iron);
        chain(s,[-3,-126],[-31,-76],8,bronze);
        oval(s,-31,-69,7,9,null,blued[0],5);
        oval(s,-31,-69,7,9,null,blued[4],2);
      }
      chain(s,[-33,-125],[32,-131],30,iron);
      chain(s,[-32,-90],[34,-119],13,bronze);
      block(s,0,181,70,12,14,oak);
      for(const x of [-35,35]){
        const y=x*iso-178;
        block(s,x,178,10,18,17,iron);
        rivet(s,x-8,y+1,2.4);
        chain(s,[x,y],[x,y+34],0,iron);
        // Open hooks face inwards.
        const sign=Math.sign(x);
        const hook=[[x,y+35],[x+5*sign,y+44],[x+3*sign,y+50],[x-5*sign,y+51],[x-9*sign,y+45],[x-8*sign,y+39]];
        poly(s,hook,null,blued[0],5);poly(s,hook,null,blued[4],1.9);
      }
      for(const x of [-20,20])point(s,x,x*iso-193,6,23,iron);
      point(s,0,-193,13,47,bronze);
      poly(s,[[0,-191],[0,-235],[7,-194]],'#c79159');
      grain(s,-47,-205,94,224,.25);edgeLight(s,rim);
    });
  }
  function rack(c){
    tile(c,'rack',-116,-191,232,257,s=>{
      shadow(s,84,38);
      for(const side of [-1,1]){
        for(const d of [-17,17])block(s,side*40,0,10,41,9,oak,d);
        block(s,0,26,106,12,6,oak,side*20);
      }
      for(let i=-5;i<=5;i++)block(s,i*9,38,8.5,5,49,oak);
      for(const side of [-1,1]){
        block(s,side*47,43,8,19,49,iron);
        block(s,side*47,62,11,5,50,bronze);
        for(let d=-18;d<=18;d+=12){
          const [x,y]=railPoint(side*47,68,d);
          rivet(s,x,y,2.4);
        }
        const [x,y]=railPoint(side*47,53,27);
        for(let n=0;n<6;n++){
          const a=tau*n/6;
          poly(s,[[x,y],[x+15*cos(a),y+22*sin(a)]],null,iron[4],2.2);
        }
        oval(s,x,y,12,18,null,bronze[3],3);rivet(s,x,y,4);
        for(const d of [-14,14]){
          const end=railPoint(side*23,48,d);
          chain(s,railPoint(side*44,67,d),end,5,iron);
          oval(s,...end,7,6,null,blued[1],5);
          oval(s,...end,7,6,null,blued[4],1.5);
        }
      }
      for(let i=0;i<30;i++)oval(s,Math.sin(i*9)*13,-43+Math.cos(i*17)*11,2+i%4,1+i%3,'#38080ad2');
      grain(s,-83,-116,166,171,.32);
    });
  }
  function brazier(c,t){
    tile(c,'braziers',-61,-153,122,191,s=>{
      shadow(s,29,18);
      for(const [z,r,h,p] of [[0,25,5,blued],[5,21,6,bronze],[11,14,54,iron],[65,20,7,bronze],[72,27,6,iron]])block(s,0,z,r,h,r,p);
      for(const x of [-10,10])rod(s,x,14,51,2,bronze);
      poly(s,[[-31,-94],[31,-94],[14,-67],[-14,-67]],linear(s,-31,0,31,0,bronze[2],iron[3],iron[1],bronze[3]));
      oval(s,0,-94,31,15,'#ed4d18',bronze[4],3);
      for(let i=0;i<10;i++)oval(s,16*cos(4*i),-93+10*sin(3*i),5,3,i%3?'#ffc132':'#4a1f15');
    });
    c.save();fire(c,'#ff460a',t);c.restore();
    tile(c,'rim',-39,-135,78,87,s=>{
      for(let n=0;n<=6;n++){
        const x=31*cos(n*Math.PI/6),y=-94+15*sin(n*Math.PI/6);
        poly(s,[[x*.55,-69],[x,y],[x,y-9]],null,iron[1],5);
        point(s,x,y-6,4,13,bronze);
      }
      s.beginPath();s.ellipse(0,-94,32,15,0,0,Math.PI);
      s.lineWidth=5;s.strokeStyle=iron[1];s.stroke();
      s.lineWidth=1.6;s.strokeStyle=gold[4];s.stroke();
    });
  }
  return function drawProp(ctx,p,t=0,temple=typeof scenery!=='undefined'&&scenery?.temple){
    const v=p.variant&3;
    const rim=p.kind==='column'&&typeof scenery!=='undefined'?scenery?.sources?.get(p)?.rim||0:0;
    ctx.save();
    ctx.translate(p.x,p.y);
    const trial=typeof scenery!=='undefined'&&scenery?.f?.inquisition;
    if(trial&&p.kind==='torch')brazier(ctx,t+Math.abs(p.x*.013+p.y*.017));
    else if(trial&&p.kind==='column')pillory(ctx,v,rim);
    else if(trial&&p.kind==='bed')rack(ctx);
    else if(temple&&p.kind==='torch')candelabrum(ctx,t+p.x*.07);
    else if(temple&&p.kind==='column')shrinePillar(ctx,v,rim);
    else if(temple&&p.kind==='bed')votive(ctx);
    else if(temple&&p.kind==='bars')offerings(ctx,v);
    else if(temple&&p.kind==='relic'){
      for(const side of [-1,1]){
        ctx.save();ctx.translate(side*75,10);ctx.scale(side,1);offerings(ctx,side+1);ctx.restore();
      }
    }else if(p.kind==='gate'||p.kind==='bars')gate(ctx,p,p.kind==='bars',v);
    else if(p.kind==='trap')trap(ctx,p.phase||0);
    else if(typeof maps!=='undefined'&&maps.props?.complete&&maps.props.naturalWidth){
      const key=p.kind==='column'?(v&1?'gargoyle':'tower'):
        p.kind==='bed'?(v&1?'ragged':'clean'):p.kind;
      if(atlas[key])still(ctx,key,v,rim);
      if(key==='torch')fire(ctx,p.color||'#ff6019',t+Math.abs(p.x*.013+p.y*.017));
    }
    ctx.restore();
  };
})();
