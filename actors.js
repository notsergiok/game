/*
 * Character workshop. Each attachment is an independent static mesh in local
 * coordinates, posed on the rig at draw time. X points to the wearer's right,
 * Y ahead and Z up. A small depth rasterizer keeps rendering self-contained on
 * file:// and in browsers with hardware acceleration disabled.
 */
(() => {
  'use strict';
  const { cos, sin, sqrt, min, max, abs, PI } = Math;
  const X=[1,0,0], Y=[0,1,0], Z=[0,0,1], O=[0,0,0], tau=PI*2;
  const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
  const sub=(a,b)=>add(a,b,-1);
  const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
  const lerp=(a,b,k)=>add(a,sub(b,a),k);
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const unit=a=>mul(a,1/(sqrt(dot(a,a))||1));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const front=a=>[cos(a),sin(a),0],right=a=>[sin(a),-cos(a),0];
  const sat=t=>min(1,max(0,t));
  const ease=t=>sat(t)**2*(3-2*sat(t));
  function axes(o,z,x) {
    z=unit(z);
    let y=unit(cross(z,x));
    if(!dot(y,y)) y=unit(cross(z,Y));
    return [o,cross(y,z),y,z];
  }
  const pos=([o,x,y,z],i=0,j=0,k=0)=>add(add(add(o,x,i),y,j),z,k);

  // The drawing buffer is shared. Only the occupied scan lines are cleared.
  const S=1.62,W=460,H=420, cx=230,cy=306;
  const sheet=new ImageData(W,H);
  // Positions, rotation input, hit reactions, and attacks are sampled by the
  // simulation every frame. Reuse an actor's pose for tiny changes between
  // animation samples. The bounded pool also works for short-lived afterimages.
  const surfaces=[];
  let serial=0;
  function surface(actor) {
    let slot=surfaces.find(v=>v.actor===actor);
    if(!slot){
      if(surfaces.length<12){
        const bitmap=document.createElement('canvas');
        bitmap.width=208;
        bitmap.height=224;
        slot={bitmap,ctx:bitmap.getContext('2d',{willReadFrequently:true})};
        surfaces.push(slot);
      }else{
        slot=surfaces.reduce((a,b)=>a.touched<b.touched?a:b);
      }
      slot.actor=actor;
      slot.time=-Infinity;
    }
    slot.touched=++serial;
    return slot;
  }
  function paint(c,slot) {
    const {bitmap,x0,y0,w,h,size}=slot;
    c.drawImage(bitmap,2,2,w,h,(x0-cx)*size/S,(y0-cy)*size/S,w*size/S,h*size/S);
  }
  const pixels=new Uint32Array(sheet.data.buffer),depth=new Float32Array(W*H);
  let minX,maxX,minY,maxY;
  const back=-10000;
  depth.fill(back);
  function raster(ax,ay,az,bx,by,bz,dx,dy,dz,rgb) {
    // Triangle scan conversion, sampled at whole pixel centres.
    let f;
    if(ay>by){f=ay;ay=by;by=f; f=ax;ax=bx;bx=f; f=az;az=bz;bz=f}
    if(by>dy){f=by;by=dy;dy=f; f=bx;bx=dx;dx=f; f=bz;bz=dz;dz=f}
    if(ay>by){f=ay;ay=by;by=f; f=ax;ax=bx;bx=f; f=az;az=bz;bz=f}
    const y0=max(0,Math.ceil(ay)), y1=Math.ceil(by), y2=min(H,Math.ceil(dy));
    if(y2<=y0)return;
    const axx=(dx-ax)/(dy-ay),azz=(dz-az)/(dy-ay);
    const dzx=(bz-az-azz*(by-ay))/(bx-ax-axx*(by-ay));
    const a=(bx-ax)/(by-ay), b=(dx-bx)/(dy-by);
    for(let y=y0;y<y2;y++){
      const left=ax+axx*(y-ay),right=y<y1?ax+a*(y-ay):bx+b*(y-by);
      const x0=max(0,Math.ceil(min(left,right))),x1=min(W,Math.ceil(max(left,right)));
      let z=az+azz*(y-ay)+dzx*(x0-left);
      const stop=y*W+x1;
      for(let j=y*W+x0;j<stop;j++,z+=dzx){
        if(z>depth[j]){depth[j]=z;pixels[j]=rgb}
      }
    }
  }

  // Cool ambient, amber left rim, cold reflected skylight, tight metal highlights.
  const pack=(r,g,b)=>0xff000000|min(r,255)|min(g,255)<<8|min(b,255)<<16;
  const material=(rgb,gloss=0,emit=0)=>[rgb>>16,(rgb>>8)&255,rgb&255,gloss,emit];
  const fourth=v=>v*v*v*v;
  function shade(x,y,z,m) {
    const facing=.785*y+.62*z;
    if(facing<0){x=-x;y=-y;z=-z}
    const k=max(0,-.57*x-.245*y+.784*z);
    const fill=max(0,.78*x-.27*y+.56*z);
    const edge=max(0,-.915*x+.1*y+.38*z);
    const down=max(0,.95*y-.32*z);
    const n=max(0,-.35*x+.28*y+.893*z),n4=n*n*n*n;
    const strip=max(0,1-abs(x*.79-z*.6+.22)*6);
    const shine=m[3]*(n4*n4*n4*n4*n4*185+strip*strip*strip*87*k+fourth(fourth(down))*44+fourth(fill)*52);
    const light=.146+.69*k+.25*fill+.172*down*down+m[4];
    const warm=(fourth(edge))*(.33+m[3]),blue=(fourth(fill))*(.28+m[3]);
    return pack(m[0]*light+shine+warm*200+blue*54,
      m[1]*(light+.04)+shine*.97+warm*106+blue*80,
      m[2]*(light+.085)+shine*.97+warm*33+blue*106);
  }
  let verts=new Float32Array(4096);
  function draw(mesh,frame,scale=1) {
    const {v,f}=mesh,[o,u,w,t]=frame;
    const ox=o[0]*S+cx,oy=(o[1]*.62-o[2]*.785)*S+cy,oz=o[1]*.785+o[2]*.62;
    const ax=u[0]*S,ay=(u[1]*.62-u[2]*.785)*S,az=(u[1]*.785+u[2]*.62);
    const bx=w[0]*S,by=(w[1]*.62-w[2]*.785)*S,bz=(w[1]*.785+w[2]*.62);
    const dx=t[0]*S*scale,dy=(t[1]*.62-t[2]*.785)*S*scale,dz=(t[1]*.785+t[2]*.62)*scale;
    if(v.length>verts.length)verts=new Float32Array(v.length);
    let loX=1000,hiX=-1000,loY=1000,hiY=-1000;
    for(let i=0;i<v.length;i+=3){
      const x=v[i],y=v[i+1],z=v[i+2];
      const px=ox+x*ax+y*bx+z*dx,py=oy+x*ay+y*by+z*dy;
      verts[i]=px;verts[i+1]=py;verts[i+2]=oz+x*az+y*bz+z*dz;
      loX=min(loX,px);hiX=max(hiX,px);loY=min(loY,py);hiY=max(hiY,py);
    }
    minX=min(minX,loX);maxX=max(maxX,hiX);minY=min(minY,loY);maxY=max(maxY,hiY);
    for(let i=0;i<f.length;i+=8){
      const a=f[i],b=f[i+1],c=f[i+2],x=f[i+3],y=f[i+4],z=f[i+5];
      if(f[i+7]&&x*az+y*bz+z*dz>0)continue;
      const col=shade(x*u[0]+y*w[0]+z*t[0],x*u[1]+y*w[1]+z*t[1],x*u[2]+y*w[2]+z*t[2],f[i+6]);
      raster(verts[a],verts[a+1],verts[a+2],verts[b],verts[b+1],verts[b+2],verts[c],verts[c+1],verts[c+2],col);
    }
  }
  function finish(c,slot,size) {
    // Depth discontinuities create dark contact seams under overlapping plates.
    const x0=max(0,Math.floor(minX)-1),x1=min(W,Math.ceil(maxX)+1);
    const y0=max(0,Math.floor(minY)-1),y1=min(H,Math.ceil(maxY)+1);
    for(let y=y0;y<y1;y++){
      const height=min(1,max(.64,(cy-y)*.003+.73));
      for(let i=y*W+x0,n=y*W+x1;i<n;i++){
        const z=depth[i];
        if(z===back)continue;
        const d=max(depth[i-W],depth[i+W],depth[i-1],depth[i+1])-z;
        const rgb=pixels[i];
        // Small variations suggest hammered metal, linen, and wear.
        const k=(d>5?.45:d>2?.78:1)*(.82+((i*16571^i*13>>4)&31)*.0117)*height;
        pixels[i]=pack((rgb&255)*k,((rgb>>8)&255)*k,((rgb>>16)&255)*k);
      }
    }
    const w=x1-x0,h=y1-y0;
    // Keep the cached surface compact. A full-size bitmap copy per character
    // is expensive in software-rendered browsers.
    if(slot.bitmap.width<w+4)slot.bitmap.width=w+36;
    if(slot.bitmap.height<h+4)slot.bitmap.height=h+36;
    slot.ctx.putImageData(sheet,2-x0,2-y0,x0-2,y0-2,w+4,h+4);
    Object.assign(slot,{x0,y0,w,h,size});
    paint(c,slot);
    depth.fill(back,y0*W,y1*W);pixels.fill(0,y0*W,y1*W);
  }

  // Mesh construction. A loft ring describes height, side and fore radii,
  // material of the strip below this ring, then optional forward/side offsets.
  class Mesh {
    v=[]; f=[];
    point(p){return this.v.push(...p)-3}
    face(a,b,c,m,cull=false){
      const v=this.v,get=i=>[v[i],v[i+1],v[i+2]],A=get(a);
      const n=unit(cross(sub(get(b),A),sub(get(c),A)));
      this.f.push(a,b,c,...n,m,cull);
    }
    quad(a,b,c,d,m,cull){this.face(a,b,c,m,cull);this.face(c,d,a,m,cull)}
    panel(list,m) {
      const row=list.map(p=>this.point(p));
      for(let j=2;j<row.length;j++)this.face(row[0],row[j-1],row[j],m);
    }
    loft(rows,n=8,frame=[O,X,Y,Z],start=0,stop=tau) {
      let prev,prevR;
      for(const [z,r,d=r,m,oy=0,ox=0] of rows){
        const row=[];
        for(let i=0;i<=n;i++){
          const a=start+(stop-start)*i/n;
          row.push(this.point(pos(frame,r*sin(a)+ox,d*cos(a)+oy,z)));
          if(i&&prev&&m){
            if(prevR)this.face(prev[i-1],prev[i],row[i],m,true);
            if(r)this.face(row[i],row[i-1],prev[i-1],m,true);
          }
        }
        prev=row;prevR=r;
      }
    }
    rod(a,b,r,m,end=r,n=6) {
      const z=sub(b,a),len=sqrt(dot(z,z));
      this.loft([[0,r],[len,end,end,m]],n,axes(a,z,abs(z[0])<len*.9?X:Y));
    }
    bead(x,y,z,r,m,d=r,h=r,n=6) {
      const k=.78;
      this.loft([[-h,0],[-h*.48,r*k,d*k,m],[h*.26,r,d,m],[h,0,0,m]],n,[[x,y,z],X,Y,Z]);
    }
  }
  const cache=new Map();
  function part(id,make){
    if(!cache.has(id)){
      const mesh=new Mesh();make(mesh);cache.set(id,mesh)
    }
    return cache.get(id);
  }
  const silver=material(0xc5d5e0,1),steel=material(0x8996a5,.78),dark=material(0x393e47,.65),
    brass=material(0xbd8242,.63),gold=material(0xf6b955,.86),black=material(0x111016,.03),
    hide=material(0x644338,.21),leather=material(0x976039,.32),iron=material(0x746056,.72),
    bone=material(0xe4c6a0,.18),red=material(0xff3011,.1,1.3),white=material(0xffedd2,.5,.5),
    ruby=material(0xad0610,.68),ice=material(0x32d4dd,.55,.42),wine=material(0x790d16,.06,.14),
    skin=material(0xeeb897,.08,.28),gilt=material(0xf1b863,.71,.26),bladeMetal=material(0xd0e5f9,1,.36);
  const armorColors={silver:[silver,steel,gold],black:[dark,iron,brass],iron:[iron,dark,steel],leather:[leather,hide,brass],gold:[gold,brass,silver]};
  const outfits={
    hero:['salet','sword','heater','silver','#dd2530',true],
    ally:['hood','bow','none','leather','#20a8a9',false],
    guard:['salet','sword','none','iron','#68231d',false],
    archer:['hood','bow','none','black','#773629',false],
    brute:['salet','axe','none','black','#752222',false],
    boss:['crown','mace','none','black','#ab1523',false]
  };
  // A full suit provides defaults. Individual parts can be changed without
  // touching the rig or any other character. For example, a mismatched set:
  // gear = { armor: 'iron', parts: { leftShoulder: 'gold', chest: 'silver' } }
  const twinParts=['shoulder','sleeve','bracer','fist','thigh','shin','boot'];
  const bodyParts=['helmet','chest','skirt'];
  function loadout(kind,gear={}) {
    const suit=equipment(kind,gear);
    if(!gear.parts)return suit;
    const key=suit.key+'|'+JSON.stringify(gear.parts);
    if(cache.has(key))return cache.get(key);
    const dressed={...suit,left:{},right:{}};
    function resolve(name,slot) {
      const armor=gear.parts[slot];
      return armorColors[armor]?equipment(kind,{...gear,armor})[name]:suit[name];
    }
    for(const name of bodyParts)dressed[name]=resolve(name,name);
    for(const side of ['left','right']){
      for(const name of twinParts){
        const slot=side+name[0].toUpperCase()+name.slice(1);
        dressed[side][name]=resolve(name,slot);
      }
    }
    cache.set(key,dressed);
    return dressed;
  }
  function equipment(kind,gear) {
    const base=outfits[kind]||outfits.hero;
    const {helm=base[0],weapon=base[1],shield=base[2],armor=base[3],cape=base[4],plume=base[5]}=gear;
    const key=[kind,helm,weapon,shield,armor,cape,plume].join(':');
    if(cache.has(key))return cache.get(key);
    const player=kind==='hero',ally=kind==='ally',enemy=!player&&!ally,heavy=kind==='boss'||kind==='brute';
    const [main,low,trim]=armorColors[armor]||armorColors.iron;
    const cloth=material(parseInt(cape.slice(1),16),.069,.08);
    const suit={key,kind,helm,weapon,shield,armor,cloth,plume,player,ally,enemy,heavy,main,low,trim};
    const piece=(name,make)=>part(key+name,make);

    suit.helmet=piece('head',m=>{
      if(helm==='hood') {
        m.loft([[-6,13,12],[-3,12,11,cloth],[6,10,10,cloth],[15,9,10,cloth,1],[19,6,6,cloth],[21,0,0,cloth,-4]],10);
        m.panel([[-7,10,-3],[-7.5,10,9],[0,13,16],[7.5,10,9],[7,10,-3],[0,12,-5]],black);
        if(ally) {
          m.loft([[-2,2,2,skin,11],[3,5.8,4,skin,10],[9,6.1,3.8,skin,9],[12,3,2,skin,10]],8);
          m.bead(0,14,4,1.35,skin,1.8,2.1);
        }
        for(const s of [-1,1]) {
          m.rod([0,13,16],[s*7.5,10,10],1.3,cloth,1.8);
          m.rod([s*7.5,10,10],[s*8.2,10,-4],1.8,cloth,2.4);
          if(ally){
            m.rod([.7*s,14,6],[4.4*s,12.5,6.5],.52,black,.72);
            m.rod([0,14.4,16],[s*7.9,11.2,10],.8,gilt,.68);
            m.rod([s*7.9,11.2,10],[s*8.6,11.7,-4],.68,gilt,.45);
            m.rod([s*5,12,8],[s*6,12,-5],1.3,hide,.45);
          }else{
            m.rod([.8*s,12.6,6],[s*4.4,11.9,6.6],.58,red,.76);
          }
        }
        m.loft([[-6,10,12],[-2,11,13,cloth],[1,11,11,cloth]],9);
      }else{
        m.loft([[-6,8,10],[-4,10,12,low],[1,10.5,12,main],[12,10.5,11,low],[17,8,9.3,main],[20,5,6,main],[21,0,0,main]],12);
        // Pointed visor plates, breathing slots and a separate brow.
        const slit=player?black:red;
        for(const s of [-1,1]){
          const a=[0,15,7],b=[s*9.5,8,8.5],c=[s*9,8,.2],d=[0,13,-5];
          m.panel([a,b,c,d],main);
          m.panel([[0,15,7],[0,14.4,10],[s*10,8,11],b],black);
          m.rod([s*.7,15,8.3],[s*8.8,9,9.6],.95,slit,.5);
          m.panel([[0,15.1,10],[s*10.4,8.2,11],[s*9,7.5,15],[0,11.8,17]],main);
          m.rod([0,15.1,10],[s*10.3,8.3,11],.9,trim,.84);
          for(let j=0;j<3;j++){
            const t=.28+j*.21;
            const p=lerp(a,b,t),q=lerp(d,c,t);
            m.rod(add(lerp(p,q,.17),Y,.32),add(lerp(p,q,.73),Y,.32),.43,dark,.31,4)
          }
          m.bead(s*10,4,10,1.85,trim);
          if(enemy&&heavy)m.rod([s*8,0,12],[s*16,-4,25],4,trim,.2);
        }
        m.rod([0,14,-4],[0,15.5,11],.58,trim,1.35);
        m.rod([0,15.4,11],[0,5,21],1.42,trim,1.1);
        m.rod([0,5,21],[0,-9,16],1.1,trim,1.3);
        if(helm==='crown'){
          m.loft([[12,12,13],[15,12,13,gold]],12);
          for(let i=0;i<8;i++){
            const a=i*tau/8,p=[sin(a)*11,cos(a)*12,14];
            m.rod(p,[p[0]*1.3,p[1]*1.3,i%2?25:32],3.8,gold,.12,5);
          }
        }
        if(plume){
          m.rod([0,0,18],[0,0,24],3.2,trim,2.6);
          m.loft([[15,1,0,cloth,-23],[21,4,6,cloth,-21],[25,4.5,14,cloth,-12],[31,6.2,15,cloth,-10],[36,4,8,cloth,-9],[37,0,0,cloth,-10]],8);
          m.rod([0,-20,28],[1,-33,9],5.3,cloth,.12);
          m.rod([0,-19,30],[3,-37,21],4,cloth,.12);
        }
      }
    });
    suit.chest=piece('chest',m=>{
      m.loft([[-6,11,8],[-1,13,9,hide],[6,12,8,dark],[17,17,11,low],[25,19,12,main],[30,17,10,main],[32,9,7,low]],10);
      // A lamellar waist and overlapping breastplate.
      for(let i=0;i<3;i++){
        const w=i*1.35+12,d=9+i;
        m.loft([[5+i*4,w,d],[6+i*4,w+.7,d+.5,trim],[10+i*4,w+.9,d+.6,low]],10);
      }
      m.loft([[14,14,11],[16,17,12,low],[24,19,13.2,main],[29,18,11,main],[31,8,9,low]],12);
      m.loft([[28,11,10],[30,14,11,trim],[33,11,10,low],[35,11,10,trim]],10);
      m.rod([0,12,14],[0,14,27],.45,trim,1.6);
      for(const s of [-1,1]){
        m.rod([0,14,23],[12*s,10,29],1.25,trim,.8);
        m.rod([0,14,19],[9*s,11.8,23],.84,trim,.3);
        m.bead(11*s,10,29,2.4,trim);
      }
      m.bead(0,15,24,2.35,ally?ice:ruby);
      m.loft([[-2,14,10],[1,15,10.5,hide],[5,14,10,hide]],10);
      m.bead(0,11,2,3.8,trim,1.6,3.2);
      m.bead(10,8,2,4,hide,3,4.7);
      if(weapon==='bow'){
        m.rod([-9,11,1],[15,9,29],2.65,hide);
        m.rod([-9,-12,6],[11,-14,34],5,leather,6);
        for(let j=0;j<4;j++){
          const p=[11+j*1.5,-11-j*2.4,31],q=add(p,[8,0,12+j%2*4]);
          m.rod(p,q,.63,hide);
          m.rod(lerp(p,q,.63),q,.74,bone,1.8,4);
        }
      }
    });
    suit.skirt=piece('skirt',m=>{
      m.loft([[-10,17,11],[-1,14,9,low],[1,13,8,hide]],10);
      const t=heavy?23:17;
      m.panel([[-7,10,0],[7,10,0],[5,14,-t+3],[0,14,-t],[-5,14,-t+2]],cloth);
      m.rod([0,11,0],[0,14,-t],.86,trim,.19);
      for(const s of [-1,1])for(let i=0;i<3;i++){
        const a=12*s,b=5*s,h=i*-4;
        m.panel([[a,7,h],[b,10,h],[b,12,h-5],[a*1.3,8,h-6]],i%2?low:main);
        m.rod([b,12,h-5],[a*1.3,8,h-6],.45,trim);
      }
    });
    suit.boot=piece('boot',m=>{
      m.loft([[-10,0,0,null,4],[-10,5.5,10,black,4],[-8,6,11,dark,4],[-5,6,11,low,4],[-2,5.3,8,main,2],[5,5,5.5,hide]],8);
      for(let j=0;j<2;j++)m.rod([-4,8+j*4,-3-j],[4,8+j*4,-3-j],.76,low);
    });
    suit.shin=piece('shin',m=>{
      m.loft([[0,5,5],[4,5.8,5.8,low],[5,5.8,5.8,trim],[13,6.4,6.8,main],[17,7,7,main],[18,7.2,7.2,trim],[19,5.5,5.5,low],[24,5.8,6,dark]]);
      m.rod([0,5,1],[0,7,17],.7,low,1.14);
      m.bead(0,5,23,6.4,main,4.7,7.7);
      m.rod([0,8,18],[0,9,25],.89,trim,1.48);
    });
    suit.thigh=piece('thigh',m=>{
      m.loft([[0,5],[7,6.7,7,dark],[16,8.4,8.6,low],[17,8.4,8.6,hide],[23,7,7,dark]]);
    });
    suit.sleeve=piece('sleeve',m=>{
      m.loft([[0,4],[5,5.7,5.6,low],[8,5.8,5.8,dark],[16,7,7,low],[20,6,6,low]]);
    });
    suit.bracer=piece('bracer',m=>{
      m.loft([[0,4.7],[3,5.2,5.6,hide],[4,5.7,5.7,trim],[11,7,7,main],[12,7,7,trim],[13,5,5,hide],[17,5,5,hide],[20,5.7,5.7,low]]);
      m.bead(0,-2,19,5.9,low);
    });
    suit.fist=piece('fist',m=>{
      m.bead(0,0,0,5.7,low,5.9,6.6);
      m.bead(0,3,-.4,4.9,hide,3,5.4);
    });
    suit.shoulder=piece('pauldron',m=>{
      const w=heavy?15:weapon==='bow'?8:11;
      m.loft([[-11,w,w*.9],[-9,w,w*.92,trim],[-5,w-1,w*.89,low],[-5,w+.8,w+.4,trim],[-1,w+1,w+.8,main],[0,w+1,w+.8,trim],[2,w+1,w+.8,main],[7,w*.66,w*.55,main],[9,0,0,main]],9);
      m.bead(0,w+1,.5,1.5,trim);
      if(weapon!=='bow')for(let j=0;j<6;j++){
        const a=tau*j/6;
        m.rod([0,0,9],[w*.66*cos(a),w*.55*sin(a),7],.78,trim,.59,4);
        m.bead((w+.9)*cos(a),(w+.9)*sin(a),-.25,1.1,trim,1.2,1.2,4);
      }
      if(enemy&&weapon!=='bow')for(let j=-1;j<2;j++){
        m.rod([0,j*w*.52,6],[0,j*w*.96,heavy?18:13],heavy?3.5:2,steel,.1,5);
      }
    });
    suit.offhand=piece('shield',m=>buildShield(m,suit));
    suit.hand=piece('weapon',m=>buildWeapon(m,suit));
    cache.set(key,suit);
    return suit;
  }
  function buildShield(m,{shield,trim,low,cloth}) {
    if(shield==='none')return;
    if(shield==='round'){
      m.loft([[-2,0],[0,20,20,hide],[3,20,20,trim],[4,17,17,gold],[6,7,7,low],[10,4,4,trim],[11,0,0,trim]],16,axes(O,Y,X));
      for(let j=0;j<12;j++)m.bead(18*sin(tau*j/12),3.7,18*cos(tau*j/12),1.35,trim);
      return;
    }
    const p0=[0,5,21],p1=[0,6,-25];
    for(const s of [-1,1]){
      const a=[s*17,0,16],b=[s*15,1,-3],c=[s*9,2.7,-16];
      const edge=[p0,a,b,c,p1];
      m.panel(edge,dark);
      m.panel(edge.map(v=>[v[0]*.78,v[1]*.78+1.6,v[2]*.8]),wine);
      for(let i=0;i<4;i++){
        const from=edge[i],to=edge[i+1];
        m.rod(from,to,1.9,gilt);
        m.bead(...add(from,Y,1.6),1.3,silver);
      }
      m.panel([[0,8,7],[s*10.8,4,10],[s*8.6,5,5],[0,8,3]],gilt);
      m.panel([[0,8,16],[s*4.6,6.8,13],[s*2.7,7.3,4],[s*2,7,-8],[0,8,-17]],gilt);
    }
    m.bead(0,9,5,3.8,trim,2.1,4.6);
    m.bead(0,11,5,2.2,ruby,1.8,2.8);
  }
  function buildWeapon(m,{weapon,enemy,trim,ally}) {
    if(weapon==='bow'){
      for(const s of [-1,1]){
        const arch=[[0,0,0],[0,1,7*s],[0,0,13*s],[0,-4,23*s],[0,-13,32*s],[0,-10,39*s]];
        for(let i=1;i<arch.length;i++)m.rod(arch[i-1],arch[i],i===1?2.45:2.4,i===1?hide:i%2?(ally?gilt:brass):trim,i===5?.26:2.1);
        m.bead(0,-13,32*s,2.3,ally?ice:gilt);
        m.rod([.8,1,13*s],[.8,-3,23*s],.72,ally?gilt:bone,.6);
      }
      return;
    }
    if(weapon==='axe'||weapon==='mace'){
      m.rod([0,0,-20],[0,0,54],2.65,hide);
      for(let i=-20;i<52;i+=8)m.rod([0,0,i],[0,0,i+2],2.9,trim);
      m.bead(0,0,-19,4.5,trim);
      if(weapon==='axe'){
        const blade=[[0,0,53],[0,12,56],[0,18,64],[0,23,53],[0,20,38],[0,12,28],[0,12,39],[0,0,42]];
        for(const s of [-1,1]){
          const center=[s*3,11,48];
          for(let j=0;j<blade.length;j++)m.panel([center,blade[j],blade[(j+1)%blade.length]],iron);
          for(let j=2;j<5;j++)m.panel([blade[j],blade[j+1],lerp(blade[j+1],center,.4),lerp(blade[j],center,.3)],silver);
          m.rod([s*2,0,48],[0,-15,51],5,iron,.2);
        }
        m.rod([0,0,49],[0,0,63],4.7,trim,.1);
      }else{
        m.bead(0,0,48,13,dark,13,16,10);
        m.rod([0,0,35],[0,0,63],6.5,trim);
        for(let j=0;j<8;j++){
          const a=tau*j/8,x=sin(a),y=cos(a);
          m.panel([[x*5,y*5,32],[x*14,y*14,40],[x*16,y*16,50],[x*8,y*8,65],[x*5,y*5,65]],trim);
          m.rod([x*10,y*10,47],[x*22,y*22,49],5,steel,.1,5);
        }
        m.rod([0,0,61],[0,0,76],6,steel,.1);
      }
      return;
    }
    const metal=enemy?steel:bladeMetal;
    m.rod([0,0,-14],[0,0,12],2,hide);
    m.bead(0,0,-14,3.9,trim);
    m.bead(0,0,10,5.4,trim,3.5,5.3);
    m.bead(0,3.2,10,2,ruby,1,2.7);
    for(const s of [-1,1]){
      m.rod([0,0,10],[s*12,0,8],2.8,trim,1.6);
      m.rod([s*12,0,8],[s*15,0,13],2.2,trim,.12);
    }
    const length=enemy?58:70;
    m.loft([[11,4.2,2],[16,5.7,2,metal],[length-12,3.2,1.55,metal],[length,0,0,metal]],4);
    for(const s of [-1,1]){
      m.rod([0,2*s,16],[0,1.6*s,length-16],.81,dark,.3,4);
      m.rod([5.7*s,0,16],[3.2*s,0,length-12],.74,enemy?steel:white,.45,4);
    }
  }

  // The cape trails the direction of travel. The shoulder hem follows the
  // torso, but its free lower edge twists later in the step.
  const clothMesh=new Mesh(),freeMesh=new Mesh();
  function mantle(e,torso,time,running,crouch,turn,travel) {
    const m=clothMesh; m.v.length=0; m.f.length=0;
    const short=e.enemy&&!e.heavy, bow=e.weapon==='bow';
    const len=short?40:bow?53:74;
    const streaming=running*.72+crouch*.24;
    const lateral=dot(torso[1],travel),forward=max(.13,dot(torso[2],travel));
    let prev;
    for(const t of [0,.16,.36,.61,.8,.93,.95,1]){
      const row=[];
      for(let j=0;j<=16;j++){
        const i=j/8-1;
        const wave=sin(j*1.52-t*2+time*2)*2.8;
        const swish=sin(t*3-time*2.84);
        const w=i*(14+t*(short?8:17));
        const trail=t*t*(8*swish-17+turn*22-lateral*streaming*len*.65);
        const ragged=t===1?(j%3===0?8:j%2===1?3:0):0;
        const h=32-len*t*(1-streaming*.38)+ragged+t*t*(6*abs(i)+swish*4);
        const y=-10-9*t-len*t*streaming*.77*forward+wave+t*i*4;
        const q=m.point([w+trail,y,h]);
        if(j&&prev)m.quad(prev[j-1],prev[j],q,row[j-1],t===.95&&!e.enemy?e.trim:e.cloth);
        row.push(q);
      }
      prev=row;
    }
    draw(m,torso);
  }

  function link(mesh,from,to,guide,length) {
    const d=sub(to,from);
    draw(mesh,axes(from,d,guide),sqrt(dot(d,d))/length);
  }
  // Pole vector IK. Both chain ends stay attached through crouching, parrying
  // and lunges. If slightly out of reach, the joint extends along the chain.
  function bend(a,b,pole,len) {
    const d=sub(b,a),axis=unit(d);
    const mid=lerp(a,b,.5);
    const perp=unit(add(pole,axis,-dot(pole,axis)));
    return add(mid,perp,sqrt(max(0,len*len-dot(d,d)*.25)));
  }
  const sizes={hero:1,ally:.88,guard:.94,archer:.88,brute:1.09,boss:1.31};

  /**
   * Draw a modular humanoid, centred between its feet. The pose has no effect
   * on simulation state. Time is in seconds, dir and stride are in radians.
   * Each entry of actor.gear overrides the corresponding default in outfits.
   */
  function drawActor(context,actor,time=0) {
    const {dir:aim=0,kind='hero',stride=0,combo=0,swing:progress=0,moving=0,hurt=0,dodge=0}=actor;
    const e=loadout(kind,actor.gear), slot=surface(actor);
    const running=sat(moving),bow=e.weapon==='bow',blocking=actor.block?1:0;
    const action=progress>0||dodge>0;
    const interval=action?0:(running>.03||hurt>0||actor.wind)?.026:.081;
    const ageSeconds=time-slot.time;
    if(slot.suit===e&&slot.blocking===blocking&&slot.action===action&&
      ageSeconds>=0&&ageSeconds<=interval&&abs(aim-slot.aim)<.055&&
      abs(slot.running-running)<.15&&abs(slot.hurt-hurt)<.18&&
      slot.frozenSwing===progress&&slot.frozenDodge===dodge){
      paint(context,slot);
      return;
    }
    Object.assign(slot,{time,aim,blocking,action,running,hurt,suit:e,
      frozenSwing:progress,frozenDodge:dodge});
    minX=W;maxX=0;minY=H;maxY=0;

    // Enemy tells extend anticipation; the hit remains on frame 40%.
    const wait=bow?.29:.17;
    const wind=actor.wind>0&&actor.prep>0;
    const prepared=e.enemy&&actor.prep>0;
    const swing=wind?wait*ease(1-actor.wind/actor.prep):
      prepared&&progress>0&&progress<.4?wait+(.4-wait)*progress/.4:progress;
    const spinning=actor.spin||combo===2&&actor.perks?.has('reach');
    const dir=aim+(spinning?tau*ease((swing-.17)/.62):0);
    const chop=!bow&&!spinning&&(combo===2||e.heavy);
    const reverse=combo===1&&!chop;
    const hand=reverse?-1:1;
    const arc=ease((swing-.175)/.465);
    const attack=ease(swing/.18)*(1-ease((swing-.67)/.33));
    const launch=sin(PI*arc)*attack, duck=sin(PI*dodge),step=sin(stride)*running;
    const crouch=.32*blocking+duck*.82+.32*launch+.22*hurt;
    const rhythm=sin(time*2.85);
    const inhale=(1-running)*(1-attack)*rhythm;
    const hipHeight=55+inhale*.7-abs(step)*4-13*crouch;
    const facing=front(dir),side=right(dir);
    // Allow attacking across the direction of travel and walking backwards.
    const travel=(!dodge&&running&&(actor.vx||actor.vy))?
      unit([actor.vx||0,actor.vy||0,0]):facing;
    const forwardSpeed=dot(facing,travel),sideSpeed=dot(side,travel);
    const hips=add([0,0,hipHeight],facing,launch*6+duck*5-hurt*4);
    const stance=[hips,side,facing,Z];
    const twist=bow?-.22-attack*.74:chop?-.27*attack:hand*attack*(arc*2-1)*.84;
    const torsoDir=dir+step*.23*forwardSpeed+twist-.42*blocking;
    const lean=duck*.68+launch*.29-hurt*.42+.04*blocking;
    const torso=axes(hips,add(add(Z,facing,lean),travel,running*.23),right(torsoDir));
    const heading=add(pos(torso,0,2,33),Z,inhale*.48);
    const head=axes(heading,add(Z,facing,lean*.41),right(dir+twist*.18+step*.096));
    if(e.kind!=='archer')mantle(e,torso,time,running,duck,twist,travel);
    draw(e.skirt,stance);
    draw(e.chest,torso);
    draw(e.helmet,head);
    for(const s of [-1,1]){
      const leg=(s<0?e.left:e.right)||e;
      const hip=pos(stance,8*s);
      const strideForward=s*(step*21*forwardSpeed-(1-running)*7-launch*6-duck*16);
      const strideSide=s*(12-4*running+3*crouch+step*13*sideSpeed);
      const lift=max(0,cos(stride)*s)*running;
      const ankle=add(add([0,0,10+lift*17+duck*(s===1?10:4)],side,strideSide),facing,strideForward);
      const knee=bend(hip,ankle,add(facing,side,s*.25),24.5);
      const foot=axes(ankle,add(Z,facing,lift*.62),right(dir-s*.21-sideSpeed*.48*running));
      draw(leg.boot,foot);
      link(leg.thigh,knee,hip,side,23);
      link(leg.shin,ankle,knee,side,23);
    }

    // The bow's centre follows the left fist. Its string is pulled to the
    // right cheek and released on the same frame the simulation fires.
    const drawBow=bow?ease(swing/.32)*(1-ease((swing-.39)/.07)):0;
    const age=attack*(arc*2-1);
    const elevation=chop?1.39-1.97*arc:.22-.39*arc;
    const bladeDir=dir+(chop?-.12:hand*(arc*2-1)*1.48);
    const strike=add(mul(front(bladeDir),cos(elevation)),Z,sin(elevation));
    let rightHand,leftHand;
    for(const s of [-1,1]){
      const arm=(s<0?e.left:e.right)||e;
      const shoulder=pos(torso,(e.heavy?19:17)*s,0,27);
      const palm=pos(torso,s*(bow?18:e.heavy?30:25),15-s*step*10*forwardSpeed+(s===-1?(bow?18:6):0),4+s*step*5+inhale*.28);
      let goal,blend=attack;
      if(bow) {
        goal=s===-1?pos(stance,0,52,30):pos(stance,6,27-drawBow*21,30);
      }else if(s===1){
        goal=chop?pos(stance,10,10+35*ease(arc*2),52-40*arc):
          pos(stance,11-hand*age*22,24+20*launch,27-8*age);
      }else{
        goal=pos(torso,-23,10,12);
        if(blocking){goal=pos(stance,-4,36,23);blend=1}
      }
      const wrist=lerp(palm,goal,blend);
      const elbow=bend(shoulder,wrist,pos([O,side,facing,Z],s*.8,-1,-.65),20.5);
      link(arm.sleeve,elbow,shoulder,side,20);
      link(arm.bracer,wrist,elbow,side,20);
      draw(arm.shoulder,axes(shoulder,lerp(unit(sub(shoulder,elbow)),Z,.62),torso[1]));
      draw(arm.fist,[wrist,side,facing,Z]);
      if(s===1)rightHand=wrist;else leftHand=wrist;
    }
    if(bow){
      const tilt=(-.85+.78*attack)+step*.12;
      const bowFrame=axes(leftHand,add(Z,side,-tilt),add(side,Z,tilt));
      draw(e.hand,bowFrame);
      const line=freeMesh;line.v.length=0;line.f.length=0;
      const nock=lerp(pos(bowFrame,0,-10),rightHand,attack);
      for(const s of [-1,1])line.rod(pos(bowFrame,0,-10,39*s),nock,.53,e.ally?white:bone,.5,3);
      if(attack>.04&&swing<.41){
        const tip=add(nock,facing,53);
        line.rod(nock,tip,.78,leather);
        line.rod(tip,add(tip,facing,6),2.2,e.ally?ice:red,.12);
      }
      draw(line,[O,X,Y,Z]);
    }else{
      const rest=pos([O,side,facing,Z],.56,.63-duck*1.6,(e.enemy?-.44:.58)-step*.29+blocking*.32-duck*.65);
      const blade=unit(lerp(rest,strike,attack));
      const guide=unit(lerp(side,right(bladeDir),attack*.75));
      // Present the broad face of the blade in the ready pose, then turn
      // the wrist to bring its edge through the cut.
      const grip=e.weapon==='sword'?add(guide,cross(blade,guide),1.6*(1-attack)):guide;
      draw(e.hand,axes(rightHand,blade,grip));
      if(e.shield!=='none'){
        const angle=torsoDir+(blocking?.42:.43);
        const guard=add(leftHand,front(angle),5);
        draw(e.offhand,axes(guard,add(Z,front(angle),blocking?-.42:-.25),right(angle)));
      }
    }
    finish(context,slot,sizes[kind]||1);
  }
  window.drawActor=drawActor;
})();
