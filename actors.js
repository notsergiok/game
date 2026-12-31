/*
 * The hero is «Узник», and the ally is «Друг».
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
  let S=1.5,tilt=.62,rise=.785,detail=true;
  const W=1152,H=960,cx=576;
  let cy=670;
  // Position attachments using scaled bones. Keep an orthonormal basis for
  // lighting, so a longer limb does not acquire overexposed highlights.
  function sized(frame,x,y=x,z=x) {
    return [frame[0],mul(frame[1],x),mul(frame[2],y),mul(frame[3],z),frame[4]||frame];
  }
  const sheet=new ImageData(W,H);
  // Positions, rotation input, hit reactions, and attacks are sampled by the
  // simulation every frame. Reuse an actor's pose for tiny changes between
  // animation samples. The bounded pool also works for short-lived afterimages.
  const surfaces=[],portraits=[];
  let serial=0;
  function surface(actor) {
    // A close-up is much bigger than a running sprite. Reuse two dedicated
    // surfaces so inspecting different outfits cannot grow the game pool.
    const pool=actor.inspect?portraits:surfaces;
    let slot=pool.find(v=>v.actor===actor);
    if(!slot){
      if(pool.length<(actor.inspect?2:32)){
        const bitmap=document.createElement('canvas');
        bitmap.width=208;
        bitmap.height=224;
        slot={bitmap,ctx:bitmap.getContext('2d',{willReadFrequently:true})};
        pool.push(slot);
      }else{
        slot=pool.reduce((a,b)=>a.touched<b.touched?a:b);
      }
      slot.actor=actor;
      slot.time=-Infinity;
    }
    slot.touched=++serial;
    return slot;
  }
  function paint(c,slot,fit=0) {
    const {bitmap,x0,y0,w,h,size,scale,lights}=slot;
    const ratio=fit?fit/max(w,h):size/scale;
    const x=fit?-w*ratio/2:(x0-cx)*ratio;
    const y=fit?-h*ratio/2:(y0-cy)*ratio;
    c.save();
    c.imageSmoothingEnabled=true;
    c.imageSmoothingQuality='high';
    c.drawImage(bitmap,2,2,w,h,x,y,w*ratio,h*ratio);
    if(!lights){c.restore();return;}
    c.globalCompositeOperation='lighter';
    for(const [u,v,color,r] of lights){
      const px=x+(u*scale+cx-x0)*ratio,py=y+(v*scale+cy-y0)*ratio;
      // Keep the aura's outer falloff inside the portrait when a new
      // silhouette (halo, horns, crystals) fills the preview all the way up.
      const radius=r*scale*ratio;
      const rad=fit&&(slot.gifts||slot.devotion)?min(radius,max(1,.55*fit-max(abs(px),abs(py)))):radius;
      const gradient=c.createRadialGradient(px,py,0,px,py,rad);
      gradient.addColorStop(0,color+'b9');
      gradient.addColorStop(1,color+'00');
      c.fillStyle=gradient;
      c.fillRect(px-rad,py-rad,2*rad,2*rad);
    }
    c.restore();
  }
  const pixels=new Uint32Array(sheet.data.buffer),depth=new Float32Array(W*H);
  let minX,maxX,minY,maxY;
  // A raised blade, a polearm or a wing can double the bounding box.
  // Shade only the part of each scan line occupied by the silhouette.
  const rowStart=new Uint16Array(H+2),rowEnd=new Uint16Array(H+2);
  rowStart.fill(W);
  const back=-10000;
  depth.fill(back);
  function raster(ax,ay,az,bx,by,bz,dx,dy,dz,rgb,u,v,w,mat) {
    // Triangle scan conversion, sampled at whole pixel centres.
    let f;
    if(ay>by){f=ay;ay=by;by=f; f=ax;ax=bx;bx=f; f=az;az=bz;bz=f; f=u;u=v;v=f}
    if(by>dy){f=by;by=dy;dy=f; f=bx;bx=dx;dx=f; f=bz;bz=dz;dz=f; f=v;v=w;w=f}
    if(ay>by){f=ay;ay=by;by=f; f=ax;ax=bx;bx=f; f=az;az=bz;bz=f; f=u;u=v;v=f}
    const y0=max(0,Math.ceil(ay)), y1=Math.ceil(by), y2=min(H,Math.ceil(dy));
    if(y2<=y0)return;
    const axx=(dx-ax)/(dy-ay),azz=(dz-az)/(dy-ay);
    const den=bx-ax-axx*(by-ay);
    if(abs(den)<1e-7)return;
    const dzx=(bz-az-azz*(by-ay))/den;
    const a=(bx-ax)/(by-ay), b=(dx-bx)/(dy-by);
    // Interpolate the normal across curved surfaces, so the highlight
    // follows the light instead of snapping from one triangle to the next.
    let nx,ny,nz,dx1,dx2,dx3,dy1,dy2,dy3;
    if(mat){
      nx=normals[u];ny=normals[u+1];nz=normals[u+2];
      dy1=(normals[w]-nx)/(dy-ay);
      dy2=(normals[w+1]-ny)/(dy-ay);
      dy3=(normals[w+2]-nz)/(dy-ay);
      dx1=(normals[v]-nx-dy1*(by-ay))/den;
      dx2=(normals[v+1]-ny-dy2*(by-ay))/den;
      dx3=(normals[v+2]-nz-dy3*(by-ay))/den;
    }
    for(let y=y0;y<y2;y++){
      const left=ax+axx*(y-ay),right=y<y1?ax+a*(y-ay):bx+b*(y-by);
      const x0=max(0,Math.ceil(min(left,right))),x1=min(W,Math.ceil(max(left,right)));
      if(x0>=x1)continue;
      if(x0<rowStart[y+1])rowStart[y+1]=x0;
      if(x1>rowEnd[y+1])rowEnd[y+1]=x1;
      let z=az+azz*(y-ay)+dzx*(x0-left);
      const stop=y*W+x1;
      if(mat){
        let u=nx+dy1*(y-ay)+dx1*(x0-left),v=ny+dy2*(y-ay)+dx2*(x0-left),w=nz+dy3*(y-ay)+dx3*(x0-left);
        for(let j=y*W+x0;j<stop;j++,z+=dzx,u+=dx1,v+=dx2,w+=dx3){
          if(z<=depth[j])continue;
          const k=1/(sqrt(u*u+v*v+w*w)||1);
          depth[j]=z;pixels[j]=shade(u*k,v*k,w*k,mat,true);
        }
      }else{
        for(let j=y*W+x0;j<stop;j++,z+=dzx){
          if(z>depth[j]){depth[j]=z;pixels[j]=rgb}
        }
      }
    }
  }

  // Cool ambient, amber left rim, cold reflected skylight, tight metal highlights.
  const pack=(r,g,b)=>0xff000000|min(r,255)|min(g,255)<<8|min(b,255)<<16;
  const material=(rgb,gloss=0,emit=0)=>[rgb>>16,(rgb>>8)&255,rgb&255,gloss,emit];
  const fourth=v=>v*v*v*v;
  function shade(x,y,z,m,smooth=false) {
    const facing=rise*y+tilt*z;
    if(!smooth&&facing<0){x=-x;y=-y;z=-z}
    const k=max(0,-.57*x-.245*y+.784*z);
    const fill=max(0,.78*x-.27*y+.56*z);
    const edge=max(0,-.915*x+.1*y+.38*z);
    const down=max(0,.95*y-.32*z);
    const n=max(0,-.35*x+.28*y+.893*z),n4=n*n*n*n;
    const strip=max(0,1-abs(x*.79-z*.6+.22)*6);
    const shine=m[3]*(n4*n4*n4*n4*137+strip*strip*strip*62*k+fourth(fourth(down))*32+fourth(fill)*39);
    const light=.221+.599*k+.265*fill+.258*down*down+m[4];
    const warm=(fourth(edge))*(.33+m[3]),blue=(fourth(fill))*(.28+m[3]);
    return pack(m[0]*light+shine+warm*165+blue*44,
      m[1]*(light+.04)+shine*.97+warm*94+blue*67,
      m[2]*(light+.085)+shine*.97+warm*31+blue*91);
  }
  let verts=new Float32Array(4096),normals=new Float32Array(4096);
  function draw(mesh,frame,scale=1) {
    const {v,f}=mesh,[o,u,w,t]=frame;
    const [,U,V,N]=frame[4]||frame;
    const ox=o[0]*S+cx,oy=(o[1]*tilt-o[2]*rise)*S+cy,oz=o[1]*rise+o[2]*tilt;
    const ax=u[0]*S,ay=(u[1]*tilt-u[2]*rise)*S,az=(u[1]*rise+u[2]*tilt);
    const bx=w[0]*S,by=(w[1]*tilt-w[2]*rise)*S,bz=(w[1]*rise+w[2]*tilt);
    const dx=t[0]*S*scale,dy=(t[1]*tilt-t[2]*rise)*S*scale,dz=(t[1]*rise+t[2]*tilt)*scale;
    if(v.length>verts.length){verts=new Float32Array(v.length);normals=new Float32Array(v.length);}
    const n=detail&&mesh.normals;
    let loX=W,hiX=-W,loY=H,hiY=-H;
    for(let i=0;i<v.length;i+=3){
      const x=v[i],y=v[i+1],z=v[i+2];
      const px=ox+x*ax+y*bx+z*dx,py=oy+x*ay+y*by+z*dy;
      verts[i]=px;verts[i+1]=py;verts[i+2]=oz+x*az+y*bz+z*dz;
      if(n&&n[i]!=null){
        const a=n[i],b=n[i+1],c=n[i+2];
        normals[i]=a*U[0]+b*V[0]+c*N[0];
        normals[i+1]=a*U[1]+b*V[1]+c*N[1];
        normals[i+2]=a*U[2]+b*V[2]+c*N[2];
      }
      loX=min(loX,px);hiX=max(hiX,px);loY=min(loY,py);hiY=max(hiY,py);
    }
    if(!(hiX>=0&&loX<W&&hiY>=0&&loY<H))return;
    minX=min(minX,loX);maxX=max(maxX,hiX);minY=min(minY,loY);maxY=max(maxY,hiY);
    for(let i=0;i<f.length;i+=8){
      const a=f[i],b=f[i+1],c=f[i+2],x=f[i+3],y=f[i+4],z=f[i+5];
      if(f[i+7]&&x*az+y*bz+z*dz>0)continue;
      const mat=n&&n[a]!=null?f[i+6]:null;
      const col=mat?0:shade(x*U[0]+y*V[0]+z*N[0],x*U[1]+y*V[1]+z*N[1],x*U[2]+y*V[2]+z*N[2],f[i+6]);
      raster(verts[a],verts[a+1],verts[a+2],verts[b],verts[b+1],verts[b+2],verts[c],verts[c+1],verts[c+2],col,a,b,c,mat);
    }
  }
  function finish(c,slot,size,fit) {
    // Depth discontinuities create dark contact seams under overlapping plates.
    const x0=max(0,Math.floor(minX)-1),x1=min(W,Math.ceil(maxX)+1);
    const y0=max(0,Math.floor(minY)-1),y1=min(H,Math.ceil(maxY)+1);
    const gap=Math.round(S*2.57),above=W*gap;
    for(let y=y0;y<y1;y++){
      const height=min(1,max(.77,(cy-y)*.003/S+.8));
      const start=max(x0,min(rowStart[y],rowStart[y+1]-1,rowStart[y+2]));
      const stop=min(x1,max(rowEnd[y],rowEnd[y+1]+1,rowEnd[y+2]));
      for(let i=y*W+start,n=y*W+stop;i<n;i++){
        const z=depth[i];
        // Feather the silhouette on the supersampled surface. Contact seams
        // use depth alone, avoiding noise that crawls over the moving figure.
        const a=depth[i-W],b=depth[i+W],l=depth[i-1],r=depth[i+1];
        if(z===back){
          if(a!==back||b!==back||l!==back||r!==back){
            const near=a!==back?i-W:b!==back?i+W:l!==back?i-1:i+1;
            const alpha=30*((a!==back)+(b!==back)+(l!==back)+(r!==back));
            pixels[i]=alpha<<24|(pixels[near]&0xffffff);
          }
          continue;
        }
        const d=max(a,b,l,r)-z;
        // Wider, soft occlusion under overlapping cloth. Sample in model
        // units to keep creases equally visible in game and in inspection.
        const occ=detail&&y>=gap&&y<H-gap?
          max(0,min(depth[i-above]-z-2,6))+max(0,min(depth[i+above]-z-2,6))+
          max(0,min(depth[i-gap]-z-2,6))+max(0,min(depth[i+gap]-z-2,6)):0;
        const rgb=pixels[i],k=(d>5?.76:d>2?.9:1)*height*(1-.023*occ);
        const alpha=255-30*((a===back)+(b===back)+(l===back)+(r===back));
        pixels[i]=alpha<<24|((rgb&255)*k)|(((rgb>>8)&255)*k)<<8|(((rgb>>16)&255)*k)<<16;
      }
    }
    rowStart.fill(W,y0+1,y1+1);rowEnd.fill(0,y0+1,y1+1);
    const w=x1-x0,h=y1-y0;
    if(w<=0||h<=0)return;
    // Keep the cached surface compact. A full-size bitmap copy per character
    // is expensive in software-rendered browsers.
    if(slot.bitmap.width<w+4)slot.bitmap.width=w+36;
    if(slot.bitmap.height<h+4)slot.bitmap.height=h+36;
    slot.ctx.putImageData(sheet,2-x0,2-y0,x0-2,y0-2,w+4,h+4);
    Object.assign(slot,{x0,y0,w,h,size,scale:S,tilt,lights:lightPoints.length?lightPoints.slice():null});
    paint(c,slot,fit);
    depth.fill(back,y0*W,y1*W);pixels.fill(0,y0*W,y1*W);
  }

  // Mesh construction. A loft ring describes height, side and fore radii,
  // material of the strip below this ring, then optional forward/side offsets.
  class Mesh {
    v=[]; f=[];
    point(p){return this.v.push(p[0],p[1],p[2])-3}
    face(a,b,c,m,cull=false){
      // Animated cloth and bowstrings also use this path every frame.
      const v=this.v;
      const x=v[b]-v[a],y=v[b+1]-v[a+1],z=v[b+2]-v[a+2];
      const u=v[c]-v[a],w=v[c+1]-v[a+1],t=v[c+2]-v[a+2];
      const i=y*t-z*w,j=z*u-x*t,k=x*w-y*u;
      const scale=1/(sqrt(i*i+j*j+k*k)||1);
      this.f.push(a,b,c,i*scale,j*scale,k*scale,m,cull);
    }
    quad(a,b,c,d,m,cull){this.face(a,b,c,m,cull);this.face(c,d,a,m,cull)}
    panel(list,m) {
      const row=list.map(p=>this.point(p));
      for(let j=2;j<row.length;j++)this.face(row[0],row[j-1],row[j],m);
    }
    loft(rows,n=8,frame=[O,X,Y,Z],start=0,stop=tau) {
      // Principal tangent and vertical slope per ring. A split between two
      // lofts preserves sharp edges such as the bevel of a breastplate.
      let prev,prevR,k=0;
      const smooth=this.normals&&n>=8&&rows.length>2;
      for(const [z,r,d=r,m,oy=0,ox=0] of rows){
        const row=[];
        const lo=rows[max(k-1,0)],hi=rows[min(k+1,rows.length-1)];
        for(let i=0;i<=n;i++){
          const a=start+(stop-start)*i/n;
          row.push(this.point(pos(frame,r*sin(a)+ox,d*cos(a)+oy,z)));
          if(smooth){
            const u=d*sin(a),v=r*cos(a);
            const dx=(hi[1]-lo[1])*sin(a)+(hi[5]||0)-(lo[5]||0);
            const dy=((hi[2]??hi[1])-(lo[2]??lo[1]))*cos(a)+(hi[4]||0)-(lo[4]||0);
            const p=r?unit(add(add(mul(frame[1],u),frame[2],v),frame[3],-(dx*u+dy*v)/max(.01,hi[0]-lo[0]))):mul(frame[3],k?1:-1);
            const j=row[i];
            this.normals[j]=p[0];this.normals[j+1]=p[1];this.normals[j+2]=p[2];
          }
          if(i&&prev&&m){
            if(prevR)this.face(prev[i-1],prev[i],row[i],m,true);
            if(r)this.face(row[i],row[i-1],prev[i-1],m,true);
          }
        }
        prev=row;prevR=r;k++;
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
      const mesh=new Mesh();mesh.normals=[];make(mesh);
      if(!mesh.normals.length)mesh.normals=null;
      cache.set(id,mesh);
    }
    return cache.get(id);
  }
  const silver=material(0xc5d5e0,1),steel=material(0x8996a5,.78),dark=material(0x393e47,.65),
    brass=material(0xbd8242,.63),gold=material(0xf6b955,.86),black=material(0x111016,.03),
    hide=material(0x644338,.21),leather=material(0x976039,.32),iron=material(0x746056,.72),
    bone=material(0xe4c6a0,.18),red=material(0xff3011,.1,1.3),white=material(0xffedd2,.5,.5),
    ruby=material(0xad0610,.68),ice=material(0x32d4dd,.55,.42),wine=material(0x790d16,.06,.14),
    skin=material(0xeeb897,.08,.28),gilt=material(0xf1b863,.71,.26),bladeMetal=material(0xd0e5f9,1,.36);
  // The base layer stays clothed if the outer armour is unequipped. Ragged
  // cuffs have different heights on adjacent strips, revealing the shin below.
  const skinMid=material(0xcf895f,.06,.23),skinDark=material(0x99573c,.09,.16);
  const hair=material(0x49271b,.18,.1),hairEdge=material(0x915338,.18,.12);
  const flax=material(0x927862,.025,.08),linen=material(0xb9a58d,.035,.08);
  const bronze=material(0xdd8c45,.73,.08),copper=material(0xae5128,.58,.04);
  const indigo=material(0x253347,.19),lacquer=material(0x8f3326,.56,.09);
  const steelLight=material(0xafbfca,.7,.09),charcoal=material(0x241e28,.25);
  // The Friend keeps her own facial planes under every open-faced helmet.
  const olive=material(0xd89965,.09,.3),warmSkin=material(0xf1bf93,.06,.26),
    umber=material(0x935637,.16,.18),rose=material(0x9f4238,.09,.2),
    midnight=material(0x201922,.11,.14),raven=material(0x392a36,.23,.16),
    homespun=material(0xb0aba5,.04,.23),greyFold=material(0x747378,.06,.11),
    lagoon=material(0x11515a,.09,.16),deepTeal=material(0x0a3341,.07,.12),
    seaGlass=material(0x34e9d8,.16,.95),moonstone=material(0xbaffef,.14,1.03);
  const walnut=material(0x382023,.16,.17),auburn=material(0x6b3821,.23,.11),
    lipLine=material(0x25191e,.16,.12),pewter=material(0x8b8689,.56,.05),
    hazel=material(0x915634,.04,.21),sclera=material(0xf4dbbc,.03,.21),jade=material(0x3fbbad,.12,.52),
    mulberry=material(0x5f4351,.24,.15),blueFold=material(0x12737a,.06,.22),
    scarfEdge=material(0xa5c7bc,.08,.2),thread=material(0xe3be7e,.09,.16),
    umberCloth=material(0x634537,.035,.11),rust=material(0x9e2621,.06,.17);
  // A strip with a raised spine. The ridge catches light along a lock of
  // hair, a fold in cloth or a length of piping without silhouetting rods.
  function fold(m,path,up,base,lit=base,height=.44){
    let a,b,c;
    for(let i=0;i<path.length;i++){
      const p=path[i],n=up[0] instanceof Array?up[i]:up;
      const tangent=sub(path[min(path.length-1,i+1)],path[max(i-1,0)]);
      const across=unit(cross(n,tangent));
      const u=m.point(add(p,across,p[3])),v=m.point(add(p,n,height*p[3])),w=m.point(add(p,across,-p[3]));
      if(i){m.quad(a,b,v,u,base);m.quad(b,c,w,v,lit);}
      a=u;b=v;c=w;
    }
  }
  // Eyes, lips and ears share the same attachment points underneath helmets.
  function face(m,friend){
    const cheek=friend?olive:skinMid,shadow=friend?umber:skinDark,light=friend?warmSkin:skin;
    const brow=friend?midnight:walnut;
    m.loft([[-7,5,5],[-2,4.9,5,shadow],[4,5.2,5.4,cheek]],10);
    m.loft([[.1,1.5,2,null,7.8],[1.6,friend?4.8:5.7,5.2,cheek,5.2],
      [4.5,7.3,7.9,cheek,3],[7.4,8.5,9.4,cheek,1.8],[9.4,8.55,9.3,cheek,1.1],
      [11,8.55,9.75,cheek,1],[15,8.37,10,cheek],[18,6.3,7,cheek],[20,0,0,shadow]],16);
    m.loft([[5.3,1.45,.78,null,11],[6,1.24,1.57,light,11.38],
      [8.8,.87,1.02,cheek,10.7],[11,.65,.67,cheek,10.45]],8);
    for(const s of [-1,1]){
      const p=(x,y,z)=>[x*s,y,z];
      m.bead(8.1*s,2.6,7.1,1.49,cheek,1.92,2.89);
      m.bead(8.7*s,3.67,7.2,.78,shadow,1.06,1.68,5);
      m.rod(p(.03,11.14,3.47),p(2.73,10.4,3.74),.45,friend?rose:lipLine,.19,4);
      m.rod(p(1.62,10.72,10.47),p(4.94,9.37,11.35),friend?.53:.74,brow,.64,5);
      m.rod(p(4.94,9.37,11.35),p(7,7.04,10.95),.67,brow,.09,5);
      const lower=friend?8.14:8.33;
      m.panel([p(1.58,10.74,8.81),p(3.77,10.08,9.86),p(6.25,8.51,9.57),
        p(4.03,10.12,lower-.24)],brow);
      m.panel([p(1.79,10.79,8.64),p(3.7,10.21,9.46),p(5.96,8.89,9.18),
        p(3.87,10.21,lower)],sclera);
      m.bead(3.78*s,10.17,8.87,.98,friend?jade:hazel,.41,friend?.89:.76,7);
      m.bead(3.72*s,10.48,8.92,.49,friend?deepTeal:black,.28,.62,6);
      m.bead(3.72*s-.31,10.72,9.17,.27,friend?moonstone:white,.14,.29,5);
      m.rod(p(3.84,10.04,9.52),p(6.47,8.08,9.71),friend?.37:.27,brow,.07,4);
      m.bead(1.04*s,11.06,5.89,.61,cheek,.49,.47,5);
      if(friend)continue;
      fold(m,[[s*8,5,8,1],[s*6,7.4,4.1,1.37],[s*3.5,9.7,1.14,2.72],[0,10.56,.14,2.5]],Y,walnut,hair);
      m.bead(s*4.06,8.55,1.24,2.27,hair,2.07,2.91,8);
      m.rod(p(.1,11.51,4.2),p(3.73,10.33,3.03),.64,hair,1.03,5);
    }
    if(friend){
      m.bead(0,11.03,3,1.8,rose,.39,.48);
    }else{
      m.loft([[-3.6,.9,.85,null,9.1],[-2,3.75,2.35,walnut,9.34],
        [.2,5,2.75,hair,9.15],[2.22,4.7,1.83,walnut,9.22]],10);
      for(let j=-2;j<=2;j++){
        const x=j*1.47;
        fold(m,[[x,11.58,.95,.89],[x*.8,11.75,-1.3,.97],[x*.7,10.53,-3.92+abs(j),.04]],Y,j%2?hair:walnut,auburn);
      }
      m.rod([-5.3,9.69,12.5],[-4.11,10.62,10],.29,skinDark,.42,4);
      m.rod([-3.93,10.62,8.11],[-2,11.35,5.7],.41,skinDark,.04,4);
    }
  }
  function friendFace(m,covered){
    face(m,true);
    if(covered)return;
    m.loft([[1.5,6.8,6.1,null,-5],[8,9.87,9.2,midnight,-2.5],
      [15.2,10.18,11.3,raven,-.64],[19,9.27,10.7,midnight,-1],
      [22,6.3,7.6,raven,-2.1],[23.2,0,0,midnight,-1.5]],14);
    for(const s of [-1,1]){
      for(let i=0;i<6;i++){
        const u=i*.95;
        fold(m,[[-3,9-u*2.15,16+min(7,u*2.16),1.35],
          [s*6.1,9.17-u*1.62,15.37+u*1.58,2.13],
          [s*(8.8+u*.37),5.07-u*1.34,12.6+u*1.51,2.24],
          [s*8.8,-3.77-u*.6,8+u*2.12,2.51],[s*4,-11.42,9+u*.85,.2]],
          [[0,.48,1],[s*.5,.68,.64],[s,.42,.48],[s,-.42,.7],[s*.6,-.91,.49]],
          i%2?midnight:raven,i===1||i===4?mulberry:raven);
        if(i%2)fold(m,[[.2,10.77-u*1.36,15.69+u*1.53,.11],
          [s*6.26,9.65-u*1.42,16.21+u*1.58,.51],[s*(9.58+u*.28),4.53-u*1.1,13+u*1.54,.12]],
          [[0,.68,1],[s*.72,.89,.61],[s,.52,.4]],mulberry,raven);
      }
      fold(m,[[s*8,5.26,14,2.45],[s*8.35,6.2,8.45,1.67],[s*7.3,6.62,4.5,1.39],
        [s*8.06,7,.56,.91],[s*6.5,7,-2.31,.07]],[s*.65,.84,.3],midnight,mulberry);
    }
    m.bead(0,-8,10,8.8,midnight,6.2,9.2,10);
  }
  function scarf(m){
    m.loft([[26,13,12],[28,15,13,deepTeal],[30,15.6,13.4,lagoon],
      [33,14,11.6,blueFold],[35,9.7,9,lagoon],[35.7,7.4,7.7,deepTeal]],14);
    m.panel([[-15,4,32],[-9,14,20],[7,13.4,27],[13,10,31]],lagoon);
    fold(m,[[-15,8,31,1],[-7,13.49,23,2.84],[5,13.61,27,1.94],[14,8.1,31,1.32]],Y,deepTeal,blueFold,.51);
    fold(m,[[-13,9.45,32,1.84],[-7,13.17,31,2.26],[2,14.33,29,1.86],[8,13.25,28,.22]],Y,lagoon,blueFold);
    fold(m,[[-14,6.4,31,.14],[-8,14.69,21.78,.59],[4,14.4,26,.49],[14,9.73,30,.26]],Y,scarfEdge);
    m.bead(-10.14,11.43,28.66,3.67,deepTeal,2.41,3.14,8);
    disc(m,-10.46,10.56,28.26,2.88,deepTeal,brass);
    m.bead(-10.47,15.53,28.3,1.35,seaGlass,1,1.6);
  }
  function plaitSegment(m){
    m.loft([[-1.5,2.4],[1,3.34,3.56,midnight],[6,3.98,3.94,raven],[11,2.83,2.74,midnight]],7);
    for(const s of [-1,1]){
      m.rod([-s*2.7,s*1.8,1.2],[s*2,s*1.65,7.9],1.91,midnight,1.85,5);
      m.rod([-s*2.46,s*3.26,1],[s*2,s*3.29,8.4],.64,raven,.82,4);
    }
  }
  function friendPortrait(head,torso,e,helm,time,running,levels){
    const covered=!!helm,closed=helm==='salet';
    if(covered)draw(e.helmet,head);
    if(!closed)draw(part('friend-face/'+covered,m=>friendFace(m,covered)),head);
    if(head[2][1]>.06){
      const light=levels&31,dark=(levels>>5)&31,chaos=(levels>>10)&31;
      const tint=light+dark+chaos===0?'#0f5c4c':light>=dark&&light>=chaos?'#786634':dark>=chaos?'#672e24':'#652c82';
      glimmer(pos(head,0,closed?15:11.5,8.85),tint,5.25+Math.max(light,dark,chaos)*.07);
    }
    draw(part('friend-scarf',scarf),torso);
    const sway=sin(time*3.2)*1.1+running*sin(time*9)*2.24;
    const path=[pos(head,4,-10,10),pos(head,9,-10,1),pos(torso,13,-5,34),
      pos(torso,14.31,5.6,34),pos(torso,13.5,12.1,31),pos(torso,12+sway*.34,15.9,24),
      pos(torso,10+sway*.78,16.5,17),pos(torso,7+sway,16.8,11)];
    const knot=part('plait',plaitSegment);
    for(let i=1;i<path.length;i++)link(knot,path[i-1],path[i],torso[1],10,1.06-i*.048);
    const tie=axes(path[7],sub(path[7],path[6]),torso[1]);
    draw(part('plait-tip',m=>{
      m.loft([[-2,2.44],[1.8,2.6,2.64,hide],[2.7,2.7,2.71,leather],[7,3.6,3.5,midnight],[12,0,0,raven]],6);
    }),tie);
    // Small echoes of the schools stay local to ornaments and fabric.
    for(let i=0;i<3;i++){
      const rank=levels>>(i*5)&31;
      if(!rank)continue;
      const anchor=i===0?[pos(torso,2,14,30),torso[1],torso[2],torso[3]]:i===1?[pos(torso,-11,13.65,29),torso[1],torso[2],torso[3]]:tie;
      const stone=[sunlight,bloodfire,lilac][i],tint=['#a26418','#bf1e0e','#8132bf'][i];
      const marks=part('echo/'+i+'/'+rank,m=>{
        const r=1.15+rank*.081;
        m.bead(0,2.35,0,r,stone,r*.84,r*1.23);
        for(let j=0;j<min(18,rank);j++){
          const angle=j*2.39996,rad=3.9+.26*j;
          const x=cos(angle)*rad,z=sin(angle)*rad;
          m.rod([x,2.35,z],[x*1.24,2.61,z*1.24],.61,stone,.09,4);
        }
      });
      draw(marks,anchor);
      if(rank>18){
        // A feather, a tiny spur and a curled braid ornament echo the three
        // ascensions without replacing the Friend's ordinary clothes.
        const ornament=part('echo-tip/'+i+'/'+rank,m=>{
          const h=rank-18,t=[3+h*.55,4,-3-h];
          if(i===0){
            m.panel([[0,3,0],[1,4,-h*.81],t,[6,4,-h*.39]],electrum);
            m.rod([0,4,0],t,.78,alabaster,.21,4);
          }else if(i===1){
            m.rod([0,3,0],[-7,4,h*.58],2.42,coals,1.51,5);
            m.rod([-7,4,h*.58],[-7,5,h],1.61,scarlet,.05,5);
          }else{
            for(let j=0;j<h;j++){
              const p=n=>[4*cos(.5*n),4*sin(.5*n),1.27*n];
              m.rod(p(j),p(j+1),1.27,violet,1.16,4);
            }
          }
        });
        draw(ornament,anchor);
      }
      glimmer(anchor[0],tint,3.76+min(rank,18)*.39+.61*sin(time*3+i));
    }
  }
  function bareHead(m,ally){
    if(ally)return friendFace(m,false);
    face(m,false);
    m.loft([[3,7,7,null,-3.5],[12,10.11,10.75,walnut,-1],[16,10,11,hair],
      [20,8,9.81,hair,-1],[22,4.8,6.5,hair,-2.12],[23,0,0,hair,-3]],14);
    // Tousled off-centre part and uneven fall at the nape.
    for(let i=-4;i<=4;i++){
      const x=i*2.17,t=abs(i),h=23.25-.34*t*t+.56*cos(i*1.72);
      fold(m,[[x+2.34,10.46-t*.61,12.43+t*.31+1.56*sin(i),.09],
        [x+1.34,11.21-t*.81,16.41-t*.42,1.72],[x-1.26,7.55-t*.79,h-1.06,2.17],
        [x+.46,1,h,1.91],[x+1,-6.74,h-1.62,1.67],[x,-11.4+t*.81,h-9.1,.07]],
        [Y,[0,.87,.55],[0,.72,.86],Z,[0,-.65,.77],[0,-1,.1]],
        i%2?walnut:hair,i%3?hair:auburn,.39);
      if(t<4)fold(m,[[x+1.67,11.69-t*.67,15.6,.12],[x-.64,9.76-t*.7,h-1.28,.49],[x-.96,5.28,h+.18,.12]],
        [[0,.87,.55],[0,.72,.86],Z],hair,i%2?auburn:hairEdge);
    }
    for(const s of [-1,1]){
      for(let i=0;i<4;i++){
        fold(m,[[s*(6+i),8.31-2*i,17.08+i,2.61],[s*9.8,4.27-i*2.32,13.36+i,2.12],
          [s*(8.75-i*.38),2-i*3.7,8.23,2.66],
          [s*(8.28-i*.43),4-i*4.63,3.1-1.32*i,.11]],[s,.31,.34],walnut,i%2?hair:auburn);
      }
    }
    for(let i=-2;i<=2;i++){
      const x=i*3;
      fold(m,[[x,-9,17,2.43],[x,-11.62+abs(i),11,2.56],
        [x,-10.77+abs(i),5,2.42],[x+1.1,-11.34+abs(i),-3+1.82*cos(i*2.41),.1]],
        [0,-1,.27],walnut,i%2?auburn:hair);
    }
  }
  // Bias-cut bands wrap curved limbs and cloth. Their tilt varies across
  // the front and back, so a wrapped sleeve doesn't read as a cylinder.
  function swath(m,z,r,d,w,tilt,mat,edge,side=0){
    let a,b,c;
    for(let i=0;i<=12;i++){
      const angle=i*PI/6,x=sin(angle),y=cos(angle),h=z+x*tilt+y*side;
      const u=m.point([(r+.16)*x,(d+.21)*y,h]);
      const v=m.point([r*x,d*y,h+w*.79]),t=m.point([(r+.11)*x,(d+.16)*y,h+w]);
      if(i){m.quad(a,u,v,b,mat,true);m.quad(b,v,t,c,edge,true);}
      a=u;b=v;c=t;
    }
  }
  function linenLayer(m,ally){
    m.loft([[-3,12,9],[5,11.87,8.65,skinMid],[13,13.37,9.3,skinMid],[20,16.8,10.7,skinMid],
      [26,18.6,10.8,skinMid],[30,16,9.2,skinMid],[33,6,6,skinMid]],14);
    if(ally){
      m.loft([[0,13,9],[8,13.7,9.9,flax],[19,17.2,11.6,linen],
        [25,19,12.2,linen],[28,17.8,10.7,hide],[29,16.8,10,flax]],11);
      return;
    }
    for(const s of [-1,1]){
      // Taper each pectoral to the clavicle, and sink the abdominal
      // tendons into the ribcage instead of drawing ridges on the surface.
      m.loft([[17.8,4.9,2.46,null,8.75],[19.1,6.41,3.27,skinMid,8.57],
        [22,8.13,4.18,skinMid,8.37],[25.36,7.78,3.83,skinMid,8.19],
        [28.72,6.2,2.92,skinMid,7.16],[30,0,0,skinMid,6.32]],12,[[s*7.93,0,0],X,Y,Z]);
      m.rod([s*1.3,10.53,28.9],[s*14.27,7.28,30.26],.66,skinMid,.16,5);
      m.bead(s*8,-7,21,8.71,skinMid,4.22,10.6,10);
      for(let row=0;row<3;row++)m.bead(s*3.46,7.69+row*.51,6.49+row*4.5,3.96,skinMid,1.88,3.91,10);
      fold(m,[[s*13.86,6.1,21,.1],[s*10.12,7.27,16.2,2.12],
        [s*8.72,7.11,10,1.79],[s*5.52,8.24,4,.1]],Y,skinMid,skinMid);
      fold(m,[[s*4.47,3.41,33.1,.84],[s*4.38,6.76,31.73,1.37],
        [s*1.1,10.32,28.31,.11]],Y,skinMid,skinMid);
    }
    // Healed lash marks and an oval brass sun on a knotted leather cord.
    fold(m,[[13,10.26,27,.12],[9,12.59,24,.55],[5,12.41,21,.48],[3,11.36,20,.09]],Y,skinDark,skin);
    fold(m,[[-11,-10.6,25,.17],[-5,-11.23,21,.69],[3,-10.8,17,.12]],[0,-1,.23],skinDark,skin);
    fold(m,[[-7,-11.2,25,.12],[-3,-10.41,22,.5],[3,-10.23,19,.11]],[0,-1,.23],skinDark,skin);
    for(const s of [-1,1]){
      m.rod([s*6.79,2,33],[s*7.1,9.6,30.1],.47,umberCloth,.54,4);
      m.rod([s*7.1,9.6,30.1],[s*7.1,12.46,26.4],.53,umberCloth,.54,4);
      m.rod([s*7.1,12.46,26.4],[0,13.8,20],.54,umberCloth,.45,4);
    }
    m.bead(0,13.72,18.27,2.34,brass,.88,2.87,9);
    m.bead(0,14.57,18.27,1.46,indigo,.51,1.87,8);
    m.bead(0,14.98,18.36,.51,gilt,.42,.8);
  }
  function bareLegs(m){
    m.loft([[-8,15.6,9.4],[-5,15.3,10,flax],[1,14,10,flax],
      [3,13.5,10,hide],[4.5,13,10,leather]],12);
    swath(m,-2.4,15.2,11.18,4.51,-1.42,wine,rust,-.45);
    swath(m,.6,14.71,10.98,4.48,1.27,wine,rust,-.87);
    swath(m,.51,15.27,11.17,2.76,-1.17,umberCloth,leather,.47);
    fold(m,[[-11,9.21,2,3.32],[-13,11.61,-6,3.51],[-14,11.56,-15.93,2.78],
      [-17,10.21,-24.55,.12]],Y,wine,rust,.78);
    fold(m,[[-11,9.1,2.46,3.83],[-8,13.25,-5.22,3.24],[-8,11.23,-15.94,1.32]],Y,rust,wine);
    m.bead(-11.58,8.53,.38,4.18,wine,4.2,4.53,8);
    m.rod([-14,9.73,2.56],[-10,12.54,-1.57],.87,rust,1.3);
    for(const s of [-1,1]){
      m.rod([-3,11.71,1+s*1.92],[2,11.71,1+s*1.92],.54,brass,.55,4);
      m.rod([s*2.52-.52,11.71,-1.04],[s*2.52-.52,11.71,2.89],.54,brass,.55,4);
    }
  }
  function barePart(m,slot,ally){
    switch(slot){
      case 'head':return bareHead(m,ally);
      case 'chest':return linenLayer(m,ally);
      case 'skirt':return bareLegs(m);
      case 'boot':
        m.loft([[-9.5,0,0,null,4],[-9,4.7,8,skinDark,4],[-6.5,4.83,8.8,skinMid,4],
          [-3.8,4.17,6.3,skinMid,1.89],[.4,4.26,4.53,skinMid],[4.44,3.41,3.9,skinMid]],10);
        for(let j=0;j<5;j++)m.bead((j-2)*1.82,11.5-abs(j-1)*.42,-7,1.2,skinMid,2.84,1.69,5);
        return;
      case 'shin':
        m.loft([[-1,3.45,3.8],[3,3.54,4.18,skinMid],[7,3.89,4.24,skinMid],
          [12,5.14,5.7,skinMid,-.8],[15,5.91,6.34,skinMid,-1.14],
          [19,5.25,5.7,skinMid],[23,5.43,5.73,skinMid]],12);
        m.bead(0,3.63,22.6,4.42,skinMid,3.46,5.38,10);
        fold(m,[[1,4.19,3,.07],[.47,4.31,9,.77],[-.58,4.89,16,1.18],[0,5.38,19,.29]],Y,skinMid,skinMid);
        swath(m,1.78,3.84,4.41,2.78,-.73,flax,linen);
        swath(m,3.77,4.05,4.54,1.72,1.02,umberCloth,flax);
        return;
      case 'thigh':
        m.loft([[0,5.4,5.5],[4,7.9,7.9,flax],[7,7.1,7.5,flax],
          [10,8.4,8.4,flax],[16,8.9,9.1,flax],[23,7.8,8,flax]],12);
        for(let j=0;j<12;j++){
          const a=j*tau/12,b=(j+1.23)*tau/12,u=(a+b)*.5;
          m.panel([[sin(a)*7.8,cos(a)*7.9,4.53],[sin(b)*7.8,cos(b)*7.9,4.53],
            [sin(u)*7.32,cos(u)*7.31,-(j*7%8)]],j%4===0?linen:flax);
          const x=sin(u),y=cos(u);
          fold(m,[[x*7.6,y*7.78,4,.22],[x*7.45,y*7.86,8.25,1.72],
            [x*8.28,y*8.53,13,1.79],[x*8.13,y*8.76,21.06,.14]],[x,y,0],j%2?flax:umberCloth,flax);
        }
        m.panel([[-3,8.45,5],[2,9.12,6],[3.2,9.37,13],[-2,9.23,12]],umberCloth);
        for(let j=0;j<3;j++){
          m.rod([j*1.68-2.36,9.48,11.47],[j*1.68-1.82,9.46,13.46],.26,thread,.27,4);
          m.rod([j*1.68-2.59,9.17,4.66],[j*1.68-2.12,9.24,6.86],.26,thread,.27,4);
        }
        return;
      case 'sleeve':
        m.loft([[-1,4.42,4.62],[5,5.1,5.36,skinMid],[11,5.89,6.34,skinMid],
          [15,6.23,6.61,skinMid],[20,5.64,6.18,skinMid]],12);
        m.bead(0,3.43,10,4.61,skinMid,3.47,8.51,10);
        m.bead(.21,-3.41,12,4.56,skinMid,3.08,7.11,10);
        return;
      case 'bracer':
        m.loft([[0,3.49,3.75],[4,3.82,4.07,skinMid],[9,4.58,5.13,skinMid],
          [14,5.82,5.63,skinMid],[16,5.97,5.82,skinMid],[20,4.61,4.8,skinMid]],12);
        m.bead(0,-1.22,19.72,4.87,skinMid,5.33,5.25,10);
        // Broken manacles remain until a pair of bracers is equipped.
        m.loft([[2,4.2,4.3],[2.36,5.13,5.44,pewter],[3.1,5.08,5.42,iron],
          [5.95,5.34,5.53,dark],[6.7,5.44,5.66,pewter],[7,4,4.7,iron]],10);
        for(const s of [-1,1])m.bead(s*4,3.46,4.46,.76,brass,.94,.85,5);
        fold(m,[[2.18,4.27,7,.24],[1,5.52,13,1.34],[-1.35,5.45,17,.13]],Y,skinMid,skinMid);
        return;
      case 'fist':
        m.bead(0,0,0,4.36,skinMid,5.12,6.27,9);
        for(let i=-1.5;i<=1.5;i++)m.bead(0,3.82,i*2.37,3.91,skinMid,2.21,1.48,7);
        m.bead(3.04,2.43,2.34,1.98,skinMid,2.71,3.5,8);
        return;
      case 'pauldron':
        m.loft([[-7,4.43,5.29],[-4.37,6.74,6.81,skinMid],[-.82,7.19,7.53,skinMid],
          [2.4,7.03,6.98,skinMid],[4.56,5.63,5.42,skinMid],[5.98,3.56,3.91,skinMid],[6.34,0,0,skinMid]],12);
        return;
    }
  }
  function weave(m,armor){
    // Riveted iron links, horizontal lames, and hammered bronze have different
    // silhouettes as well as distinct metals.
    if(armor==='mail'){
      for(let i=0;i<7;i++){
        const z=6+i*3,r=12+min(i,4)*1.6,d=10+min(i,5)*.67;
        m.loft([[z,r,d],[z+1,r+1,d+.55,steelLight],[z+3,r+1.3,d+.8,dark]],12);
      }
    }else if(armor==='lamellar'){
      for(let i=0;i<4;i++){
        const z=5+i*5.6,r=13+i*1.68,d=10+i*1.38;
        m.loft([[z,r+1,d+.58],[z+.9,r+1,d+.58,brass],[z+5.4,r,d,indigo]],12);
        for(let j=-3;j<=3;j++){
          const x=sin(j*.38),y=cos(j*.38);
          m.rod([x*r,y*(d+1),z+1],[x*(r+1),y*d,z+5.6],.86,lacquer,.6,4);
        }
      }
    }else if(armor==='bronze'){
      for(const s of [-1,1])m.bead(7.3*s,9.4,22,8.5,bronze,5.2,7.6,10);
      m.loft([[26,20,13],[29,20,12,copper],[33,15,10,bronze],[38,12,11,gilt]],11);
    }
  }

  const armorColors={
    bare:[skinMid,skinDark,hide],rags:[flax,linen,hide],bronze:[bronze,copper,gilt],
    lamellar:[indigo,lacquer,brass],mail:[steelLight,steel,dark],
    silver:[silver,steel,gold],black:[dark,iron,brass],iron:[iron,dark,steel],leather:[leather,hide,brass],gold:[gold,brass,silver]};
  const outfits={
    hero:['salet','sword','heater','silver','#dd2530',true],
    ally:['hood','bow','none','leather','#20a8a9',false],
    guard:['salet','sword','none','iron','#68231d',false],
    archer:['hood','bow','none','black','#773629',false],
    brute:['salet','axe','none','black','#752222',false],
    boss:['crown','mace','none','black','#ab1523',false]
  };
  // Different workshops can use the same metal. The template id controls the
  // cut of the piece, independently of the material bound to its skeleton slot.
  function historicHead(m,id,ally,icon){
    const royal=id==='goldUr',sumerian=royal||id==='urHelm';
    const color=royal?gold:sumerian?bronze:steel;
    // The inventory shows an empty helm. The face moves with the head once worn.
    if(icon){
      m.loft([[-3,8,9],[10,9,9,black],[13,8,9,black]],10);
    }else if(!ally)face(m,false);
    const flare=id==='coif'?14:id==='kofun'?12:10;
    m.loft([[-6,flare,12],[-1,10.9,11.3,color],[13,10.5,11.4,color]],
      10,[O,X,Y,Z],.76,tau-.76);
    if(id==='coif'||id==='rusHelm'){
      for(let i=0;i<7;i++){
        const z=i*2-5,r=i<3?flare-i:10.7;
        m.loft([[z,r,12],[z+1,r+.35,12.5,steelLight],[z+2,r,12,dark]],
          12,[O,X,Y,Z],.78,tau-.78);
      }
    }
    if(id==='rusHelm'){
      m.loft([[9,12,12],[12,12,13,gilt],[18,9,10,silver],[23,4,4,steelLight],
        [26,2,2,gilt],[32,0,0,gilt]],10);
      m.rod([0,13,11],[0,13,1.5],1.58,brass,1.02);
      for(const s of [-1,1])m.rod([s*9,9,12],[0,3,24],.79,gold,.59);
    }else if(id==='kofun'){
      m.loft([[10,12,12],[13,12,12,iron],[17,10,11,iron],
        [20,8,8,dark],[21,2,2,iron],[22,0,0,gilt]],10);
      m.panel([[-11,5,12],[-10,15,12],[0,21,11],[10,15,12],[11,5,12]],steelLight);
      m.rod([0,-6,20],[0,12,19],1.43,brass);
      m.rod([0,12,19],[0,14,12],1.58,brass);
      for(let i=0;i<3;i++){
        const z=i*4-5,r=16-i;
        m.loft([[z,r,r],[z+1,r,r,brass],[z+4,r-1,r-1,dark]],10,[O,X,Y,Z],.86,tau-.86);
      }
    }else{
      m.loft([[9,11,11],[10,11.6,12.4,color],[13,11.3,12,color],[18,9,10,color],
        [21,6,6,color],[22,0,0,color]],12);
      if(sumerian){
        for(const s of [-1,1]){
          m.bead(s*10.3,2,5,2.53,royal?gilt:copper,3.7,6.1);
          m.rod([s*9,9,9],[s*7.6,9,-4],1.43,color,1.03);
        }
      }
      if(royal){
        m.bead(0,-12,13,6,gold,5,6);
        for(let i=0;i<16;i++){
          const a=tau*i/16;
          m.bead(11*sin(a),12*cos(a),12,2.05,gilt,1.87,2.45,5);
          m.rod([10*sin(a),10*cos(a),14],[4*sin(a),4*cos(a),21],1.46,bronze,.94,5);
        }
      }
      if(id==='coif'){
        for(let i=0;i<4;i++){
          const z=10+i*2.45,r=11.8-i*.88;
          m.loft([[z,r,r],[z+.8,r+.2,r+.3,steelLight],[z+2.5,r-.8,r-.8,dark]],12);
        }
        m.loft([[-6,15,14],[-3,15,14,dark],[0,10,12,steelLight]],10);
      }
    }
  }
  function disc(m,x,y,z,r,metal,trim){
    const frame=axes([x,y,z],Y,X);
    m.loft([[0,0],[.3,r,r,trim],[1.6,r,r,trim],[2,r*.83,r*.83,metal],
      [4,r*.57,r*.57,metal],[5,0,0,metal]],12,frame);
  }
  function historicChest(m,id){
    const isMail=id==='hauberk'||id==='rusMail',isHide=id==='hide';
    const backing=isHide?hide:isMail?steel:dark;
    const bandColor=id==='keiko'||id==='lacquer'?lacquer:id==='han'?indigo:steel;
    const order=id==='keiko'||id==='rusLam';
    m.loft([[-6,13,10],[5,13,9,backing],[22,18,11,backing],[29,18,10,backing],
      [32,9,8,backing],[36,8,8,backing]],12);
    if(isMail){
      const long=id==='hauberk';
      for(let i=long?-4:-1;i<11;i++){
        const z=i*3,r=14+max(0,min(i,7))*.7,d=11+max(0,min(i,7))*.27;
        m.loft([[z,r,d],[z+.78,r+.24,d+.5,steelLight],[z+2.9,r,d,dark]],14);
      }
      m.loft([[29,16,12],[32,15,12,long?steel:brass],[35,9,9,steelLight]],12);
      if(long)for(const s of [-1,1])m.rod([10*s,6,29],[12*s,8,7],1.52,hide);
      else m.rod([-14,11,26],[10,13,4],2.43,leather);
    }else if(isHide){
      m.loft([[-8,16,11],[0,13,10,leather],[9,14,10,hide],[22,19,12.8,leather],
        [28,18,11,leather],[31,8,8,hide]],10);
      m.rod([1,11,4],[1,13,28],1.24,hide);
      for(let i=0;i<3;i++){
        m.rod([-5,12+i*.52,13+i*5],[5,12+i*.52,13+i*5],1.3,hide);
        m.bead(4,12.9+i*.57,13+i*5,1.39,brass,1,1.31,5);
      }
    }else if(id==='tang'){
      m.loft([[1,14,10],[14,16,11,lacquer],[21,18,12,bronze],[28,17,11,bronze],
        [31,10,9,brass],[35,10,9,gold]],12);
      for(const s of [-1,1]){
        disc(m,8.6*s,11,22,8.5,gilt,gold);
        m.rod([s*16,5,27],[s*11,7,33],3.2,gold);
      }
      for(let j=0;j<4;j++)m.rod([-12,10,j*2.8],[12,10,j*2.8],.9,gold);
    }else if(id==='scale'){
      for(let j=0;j<6;j++){
        const z=6+j*4.5,r=13+j*1.1;
        for(let i=-4;i<=4;i++){
          const a=(i+j%2*.45)*.35;
          const x=sin(a)*r,y=cos(a)*(10+j*.8);
          m.panel([[x-3.2,y,z],[x,y+.94,z-4],[x+3.2,y,z],[x+2.6,y,z+3],[x-2.6,y,z+3]],
            (i+j)%2?bronze:brass);
        }
      }
      m.loft([[27,18,11],[31,15,11,bronze],[32,8,9,gilt]],12);
    }else if(id==='bekhter'||id==='tanko'){
      const blackened=id==='bekhter';
      for(let i=0;i<6;i++){
        const z=4+i*4.4,r=14+min(i,4)*1.21,d=10.32+i*.68;
        m.loft([[z,r,d],[z+1,r+.41,d+.38,blackened?steel:iron],
          [z+4.2,r,d,blackened?dark:iron]],10);
        for(let j=-2;j<=2;j++){
          const x=sin(j*.51)*r,y=cos(j*.51)*d;
          if(blackened)m.rod([x,y,z],[x,y,z+4.1],.84,steelLight,.81,4);
          else m.bead(x,y,z+.92,.91,brass,1.12,.83,5);
        }
      }
      m.rod([0,10,1],[0,14,29],blackened?1:2.34,blackened?steel:bronze);
      if(!blackened){
        for(const s of [-1,1])m.rod([s*15,9,27],[0,14,14],1.35,brass);
      }
    }else{
      const rungs=id==='lacquer'?5:id==='keiko'?4:6;
      for(let i=0;i<rungs;i++){
        const step=24/rungs,z=5+i*step,r=14+i*4.6/rungs,d=11+i*2.8/rungs;
        m.loft([[z,r+1,d+.8],[z+1,r+1,d+.8,order?bronze:iron],[z+step,r,d,bandColor]],12);
        for(let j=-4;j<=4;j++){
          const x=sin(j*.36),y=cos(j*.36);
          m.rod([x*r,y*(d+1),z+1],[x*(r+1),y*d,z+step],.72,order?gilt:hide,.53,4);
        }
      }
      if(id==='han')m.rod([0,11,2],[0,15,28],1.8,gilt);
      if(id==='rusLam')m.rod([-14,8,28],[9,14,4],1.94,leather);
      if(id==='keiko')for(const s of [-1,1])m.rod([s*12,9,18],[s*14,5,33],2.5,indigo);
    }
    m.loft([[-2,15,11],[3,15,11,hide],[4,15,11,brass]],12);
    m.bead(0,11,1,3.21,brass,1.5,2.87);
  }
  // The Friend wears a plain belted tunic under any armour she finds.
  const linenParts={
    chest(m){
      m.loft([[-2,13,9],[3,13,10,greyFold],[7,14.8,11.3,homespun],
        [12,14,10.7,homespun],[21,18.1,13.2,homespun],[27,18.7,11.8,homespun],
        [31,14,10,homespun],[33,6,6,greyFold]],12);
      for(const s of [-1,1]){
        fold(m,[[s*11,7.27,4,1.24],[s*9.2,8.91,10,1.8],[s*12.83,9.35,23,.16]],Y,greyFold,homespun);
        fold(m,[[s*3,10.6,3,.17],[s*6.79,10.15,8,1.56],[s*3.7,12.4,17,.42]],Y,homespun,greyFold);
      }
      swath(m,0,15.2,11.89,4.77,.62,hide,leather,.12);
      for(const s of [-1,1]){
        m.rod([-3,12.31,2+s*2.16],[3,12.31,2+s*2.16],.47,brass,.47,4);
        m.rod([s*3,12.31,-.29],[s*3,12.31,4.14],.47,brass,.47,4);
      }
      // Buttoned belt pouch with a soft turned-over flap.
      m.loft([[-8,3.6,2.1],[-6,5.1,3.6,hide],[-1,5.6,3.67,leather],
        [3,4.55,3.31,hide],[4,0,0,leather]],9,[[-14,6,0],X,Y,Z]);
      m.panel([[-18,8,2],[-10.3,9,2],[-11.4,10.06,-2],[-14,10.52,-3.46],[-17,10.28,-2]],hide);
      m.bead(-14,10.43,-2.28,.79,brass,.79,.79,5);
    },
    skirt(m){
      m.loft([[-13,19,14],[-11,19,14,greyFold],[-4,16,12,homespun],[0,14,10,homespun]],12);
      for(let i=0;i<12;i++){
        const x=sin(i*PI/6),y=cos(i*PI/6);
        fold(m,[[x*19,y*14,-13.26,1.67],[x*17.37,y*13.48,-8,2.29],
          [x*14.47,y*11.08,0,.17]],[x,y,0],i%2?homespun:greyFold,homespun,.68);
      }
      swath(m,-13.34,19.85,14.85,1.92,.19,lagoon,scarfEdge);
    },
    pauldron(m){
      m.loft([[-6,7.1],[-2,7.8,7.92,homespun],[3,7.3,7.41,homespun],
        [6.2,4.4,4.71,homespun],[7.24,0,0,homespun]],11);
      swath(m,-3.2,7.86,8.06,1.34,.38,greyFold,homespun);
    },
    sleeve(m){
      m.loft([[0,5.6],[4,7.3,7.5,greyFold],[6,6.4,6.4,homespun],
        [8,7.7,7.7,homespun],[14,6.8,7.3,homespun],[20,6,6,homespun]],11);
      swath(m,11.29,7.56,7.64,2.51,1.07,lagoon,blueFold,-1.23);
      swath(m,7.51,7.89,7.79,1.34,-.93,greyFold,homespun,.39);
      for(let i=0;i<6;i++){
        const x=sin(i*PI/3),y=cos(i*PI/3);
        fold(m,[[x*7.71,y*7.51,7.12,1.24],[x*7.19,y*7.29,10,1.74],
          [x*6.11,y*6.47,16,.32]],[x,y,0],greyFold,homespun);
      }
    },
    bracer(m){
      m.loft([[0,4.9],[6,5.7,5.8,hide],[9,6,6,leather],[10,5.9,5.9,greyFold],
        [12,7.4,7.4,homespun],[16,7.9,8,homespun],[19,6.71,6.8,greyFold],[21,6,6,homespun]],10);
      swath(m,6.91,6.41,6.47,2.5,.91,hide,leather);
      swath(m,11.53,7.71,7.8,2.23,-1.64,greyFold,homespun);
      swath(m,14.21,8.09,8.1,2.21,1.54,homespun,greyFold);
      for(let i=0;i<2;i++)m.bead(-1.24,5.7+i*.64,3.83+i*2.64,.78,brass,.77,.78,5);
    },
    thigh(m){
      m.loft([[-1,5.9],[6,7.3,7.6,greyFold],[16,8,8.7,greyFold],[23,7.7,7.7,greyFold]],10);
      swath(m,3.21,7.27,7.53,2.31,-1.66,hide,leather,1.45);
      swath(m,5.53,7.58,7.67,1.37,1.34,umberCloth,leather);
    },
    shin(m){
      m.loft([[0,5.2],[12,6.4,6.4,hide],[14,6.9,7,leather],
        [17,6.3,6.4,greyFold],[20,6.9,7.1,greyFold],[24,6.2,6.2,greyFold]],10);
      swath(m,10.31,6.81,6.81,2.41,-1,umberCloth,leather);
      for(const s of [-1,1])m.rod([s*4,5.3,12],[s*3.38,5.28,7],.42,thread,.31,4);
    }
  };
  function relicBoot(m,angel){
    // Both relics use the same ankle pivot and sole height as ordinary boots.
    if(angel){
      m.loft([[-10,0,0,null,4],[-10,6.3,11.6,gilt,4],[-8,6.8,12,gilt,4],
        [-5,6.6,12,alabaster,4],[-1,6,8.3,pearl,2],[5,6.5,6.5,alabaster],
        [9,7.6,7.6,alabaster],[11,8.2,8.2,electrum]],10);
      for(const s of [-1,1]){
        m.rod([0,16,-6],[6*s,6,-3],1.2,gilt,.81);
        const root=[6*s,1,2];
        for(let j=0;j<3;j++){
          const point=[s*(11+j*1.65),-17+j*4,7+j*7];
          const mid=lerp(root,point,.44);
          m.rod(root,mid,1.56,j===1?pearl:alabaster,3.6,5);
          m.rod(mid,point,3.6,alabaster,.1,5);
          m.rod(add(root,X,s),add(point,X,s),.81,electrum,.22,4);
        }
      }
      disc(m,0,6,3,4.16,sunlight,gold);
      return;
    }
    m.loft([[-10,0,0,null,3],[-10,7.5,11.7,black,3],[-8,8,12,scarlet,3],
      [-4,7.8,11.7,obsidian,3],[0,7,8,dark,1],[7,7.1,7.1,basalt],
      [11,8.6,8.6,coals],[12,8.8,8.8,iron]],9);
    for(const s of [-1,1]){
      m.bead(3.75*s,11,-5.1,4.32,dark,6.28,5.1,6);
      m.rod([s*6.3,6,-2],[s*7.2,4,8],1.2,scarlet,.48,4);
      m.rod([s*5,-3,2],[s*9,-16,13],3.45,obsidian,.07,5);
      m.rod([s*6,-5,3],[s*8,-15,12],1.24,scarlet,.14,4);
    }
    m.rod([0,15.5,-9],[0,13.7,-1.4],1.03,coals,.51,4);
    m.rod([0,-5,-2],[0,-19,3],3.58,iron,.14);
    disc(m,0,6,3.68,4.72,bloodfire,basalt);
  }
  function historicLimbs(m,name,id,main,trim){
    if(name==='boot'){
      if(id==='angelStep'||id==='horsemen')return relicBoot(m,id==='angelStep');
      const steelBoot=id==='sabatons';
      m.loft([[-10,0,0,null,5],[-10,6,11,dark,5],[-7,6,11,hide,5],
        [-3,5.9,9,main,4],[0,5.6,6,main],[8,6,6,main],[10,7,7,trim]],10);
      if(steelBoot){
        for(let j=0;j<4;j++)m.rod([-5,6+j*2.8,-1-j],[5,6+j*2.8,-1-j],1.41,steelLight);
      }else{
        swath(m,6.74,6.88,6.8,2.32,.78,hide,leather);
        m.rod([-5,4,-1],[4,6,4],1.03,hide);
        for(let j=0;j<3;j++){
          const y=12-j*2.7,z=-4.15+j*1.56;
          m.rod([-3,y,z],[3,y-2.19,z+1.64],.45,umberCloth,.47,4);
          m.rod([3,y,z],[-3,y-2.19,z+1.64],.45,flax,.47,4);
        }
        m.bead(3,6,3,1.66,brass);
      }
    }else if(name==='fist'){
      m.bead(0,-.3,0,5.9,main,5.5,6.7);
      m.bead(3.3,3,3,2.55,main,2.4,3.43);
      for(let j=-1.5;j<2;j++)m.rod([-4,3.6,j*2.3],[4,3.6,j*2.3],1.22,
        id==='gauntlet'?steelLight:id==='mailMitts'?steel:hide);
      m.loft([[3,5.6],[7,6.29,6.29,main],[8,6.7,6.7,trim]],9);
    }else if(name==='bracer'){
      const rus=id==='rusBracer';
      m.loft([[0,4.66],[3,5.1,5.1,hide],[4,6,6,trim],[13,7.2,7.2,main],
        [17,7,7,main],[18,7.2,7.2,trim],[20,5,5,hide]],9);
      if(rus)m.rod([0,6,4],[0,7,17],1.47,gilt);
      else for(let j=0;j<3;j++){
        m.rod([-5,5,7+j*3],[5,5,7+j*3],1.3,id==='cuir'?hide:steelLight);
      }
    }else if(name==='pauldron'){
      const w=id==='tangArms'?13:id==='milan'?11:9;
      m.loft([[-9,w,w],[-8,w+.2,w,trim],[-1,w+.35,w+.35,main],
        [4,w,w,main],[8,w*.69,w*.69,main],[9,0,0,main]],10);
      if(id!=='cuir')for(let j=0;j<3;j++){
        const z=-7+j*3.56;
        m.loft([[z,w+1,w+1],[z+.9,w+1,w+1,id==='tangArms'?gold:trim],
          [z+3,w,w,id==='tangArms'?lacquer:main]],10);
      }
      if(id==='tangArms')disc(m,0,w,2,6.2,bronze,gold);
    }
  }
  function alternateBow(m,id){
    const star=id==='starBow',horn=id==='hornBow',ebony=id==='ebonyBow';
    const bending=star?6:horn?8:ebony?2:1;
    const wood=star?gilt:horn?lacquer:ebony?dark:ash,ring=star?white:horn?bone:brass;
    m.rod([0,0,-7],[0,0,7],2.74,hide);
    for(const s of [-1,1]){
      const path=[[0,0,6*s],[0,bending,14*s],[0,1,24*s],[0,-11,33*s],[0,-10,39*s]];
      m.rod(path[0],lerp(path[0],path[1],.34),3.32,ring,3.46,7);
      for(let j=1;j<path.length;j++){
        m.rod(path[j-1],path[j],2.94-j*.19,wood,j===4?.54:2.33,8);
        for(const side of [-1,1]){
          const width=j===4?.41:2.23;
          m.rod(add(path[j-1],X,side*2.36),add(path[j],X,side*width),.45,ring,.48,4);
        }
        if(j<3)m.bead(...path[j],3.27,ring);
      }
      if(star){
        m.bead(0,-10,37*s,3.34,aether);
        for(let j=0;j<3;j++)m.rod([0,4,14*s],[0,14-j*4,(16+j*4)*s],2.07,white,.1);
      }
      if(ebony)m.bead(0,3,12*s,2.33,ice);
      if(horn)m.rod([0,-12,32*s],[0,-6,44*s],2.13,bone,.11);
    }
  }
  function sunShield(m){
    m.loft([[-3,0],[0,21,21,iron],[3,21,21,brass],[4,19,19,gilt],
      [5,17,17,dark],[6,0,0,black]],14,axes(O,Y,X));
    for(let i=0;i<12;i++){
      const a=i*tau/12;
      m.rod([6*sin(a),6,6*cos(a)],[17*sin(a),6,17*cos(a)],2.39,gilt,.1,5);
    }
    disc(m,0,5,0,8.6,abyss,gold);
  }

  const armorPosition={head:'helm',chest:'chest',skirt:'legs',boot:'boots',shin:'legs',
    thigh:'legs',sleeve:'arms',bracer:'arms',fist:'gloves',pauldron:'arms'};
  // A full suit provides defaults. Individual parts can be changed without
  // touching the rig or any other character. For example, a mismatched set:
  // gear = { armor: 'iron', parts: { leftShoulder: 'gold', chest: 'silver' } }
  const twinParts=['shoulder','sleeve','bracer','fist','thigh','shin','boot'];
  const bodyParts=['helmet','chest','skirt'];
  // The servants of the Dark Temple share the humanoid skeleton. Their robes
  // drape over both moving knees instead of replacing the leg animation.
  const soot=material(0x252233,.08,.16),wax=material(0xf8ead0,.15,.22),
    ochre=material(0xb75e29,.06,.15),penance=material(0xc20c20,.05,.15),
    violetSilk=material(0x57365d,.23,.18),cadaver=material(0x948d9b,.12,.2);
  // Habit, facing, embroidery, length below waist.
  const templeColors={
    monk:[ochre,hide,bone,45],nun:[soot,wax,steelLight,51],
    zealot:[penance,black,bronze,31],eunuch:[indigo,violetSilk,gilt,33],
    bishop:[violetSilk,wax,gilt,53]
  };
  // Distinct cloth in the shadow of each pleat and a lighter warp along its
  // crest. Bind colours to the garment, so the detail moves with the cloth.
  const habitDyes={
    monk:[material(0x743c26,.08,.14),material(0xd48541,.08,.14)],
    nun:[material(0x121321,.06,.12),material(0x514764,.15,.15)],
    zealot:[material(0x6a1422,.12,.12),material(0xd44c39,.09,.16)],
    eunuch:[material(0x161b30,.09,.12),material(0x455279,.18,.17)]
  };
  // Four raised strips articulate the knuckles closed over the haft.
  function clenchedHand(m,base,edge,r=1){
    m.loft([[-6*r,0],[-4*r,5*r,5*r,base],[2*r,5.6*r,5.9*r,base],
      [5*r,4*r,5*r,base],[6*r,0,0,base]],8);
    for(let i=0;i<4;i++){
      const z=(3.53-i*2.35)*r,b=(i===3?.85:1)*r;
      fold(m,[[-4.7*b,2*b,z,1.08*b],[-3.4*b,5.5*b,z,1.2*b],
        [.1*b,6.14*b,z,1.17*b],[3.1*b,4.96*b,z,.86*b]],Y,base,edge,.57);
    }
    fold(m,[[3.2*r,-.5*r,4*r,1.58*r],[4.4*r,4*r,3.8*r,1.7*r],
      [1*r,6.4*r,1*r,1.25*r]],Y,edge,base,.54);
  }
  // The choir archer wears a dark veil under the white wimple. A monk's
  // tonsure is cut unevenly around the ears, with a split beard below it.
  function templeFace(m,nun){
    const skinTone=nun?linen:skinMid,shade=nun?greyFold:skinDark;
    m.loft([[-8,6,6],[-1,6,7,shade],[3,7.4,8.5,skinTone,2.4],
      [7,8.5,10,skinTone,1.6],[12,9.3,10.4,skinTone,.7],
      [17,9.3,10.2,skinTone],[21,7,7.6,skinTone],[23,0,0,skinTone]],12);
    m.loft([[5.3,1.9,.8,null,11],[6.36,1.36,2.1,skinTone,11.67],
      [10.5,1.04,1.5,skinTone,10.53],[12,1,1,skinTone,10]],8);
    for(const s of [-1,1]){
      const p=(x,y,z)=>[x*s,y,z];
      m.panel([p(1,11.9,9),p(4,11.4,11.7),p(8,7.5,10),p(4,11.6,7)],walnut);
      m.panel([p(1.7,12.1,9.3),p(4.1,11.8,10.23),p(7,9.1,10.45),p(3.69,11.9,8.73)],scarlet);
      m.bead(s*3.93,11.84,9.5,.61,ember,.39,.69,4);
      fold(m,[[s*1.1,11.2,10.68,.74],[s*4.85,10.41,12.33,1.11],[s*8,6.5,11.98,.2]],Y,walnut,hair,.81);
      if(nun){
        fold(m,[[s*9,6.1,9,1.43],[s*5.2,11.3,5.34,1.12],[0,13,5.13,3.41]],Y,soot,sable);
        continue;
      }
      m.bead(9.51*s,1.6,7,1.81,skinMid,2.2,3.59);
      m.bead(10*s,2.3,7.4,1.21,skinDark,1.58,2,4);
      fold(m,[[s*7.3,7.1,8.2,.26],[s*5.15,10.29,6.89,1.14],[s*4,10.85,3.85,.1]],Y,skinDark,skinMid);
      fold(m,[[0,11.56,4.28,.86],[s*3.01,11.28,4.2,1.42],[s*4.8,11,1.17,.71]],Y,hair,walnut,.8);
      for(let i=0;i<3;i++){
        const x=s*(i*2.45+.96),y=11.97-i*.71;
        fold(m,[[x,y,1.59,1.92],[x*.75,y+.1,-2,2.1],
          [x*.48+.5*s,y+1,-9+i*2.17,.16]],Y,i===2?walnut:hair,i===1?hazel:auburn,.64);
      }
    }
    if(nun){
      m.loft([[-6,9,9],[-2,9,11,soot,3],[3,9.4,12,midnight,2],[6,9.5,12,soot,1.4]],9);
      return;
    }
    m.loft([[11.5,10,11],[14,11,12,hair],[17,10.63,11.8,hair],[18.6,8.6,9.21,hair]],14);
    for(let i=0;i<16;i++){
      const a=i*PI/8,x=sin(a),y=cos(a);
      fold(m,[[8*x,8.9*y,18.42,.84],[10.5*x,11.68*y,16.87,2.08],
        [11*x,12*y,14.4,2.15],[9.46*x,10.7*y,10+2.6*y+cos(i*4),.15]],
        [x,y,.46],i%3?hair:walnut,i%3?auburn:hair,.48);
    }
  }
  function templeSuit(kind,gear){
    const order=gear.order,bishop=order==='bishop',nun=order==='nun',
      monk=order==='monk',zealot=order==='zealot',eunuch=order==='eunuch';
    const weapon=bishop?'crozier':kind==='archer'?'bow':gear.weapon||
      (monk?'staff':zealot?'sickleSword':'axe');
    const key='temple/'+order+'/'+kind+'/'+weapon;
    if(cache.has(key))return cache.get(key);
    const [cloth,facing,trim]=templeColors[order];
    const [shadow,lit]=habitDyes[order]||[cloth,cloth];
    const suit={...equipment(kind,{weapon:monk||bishop?'unarmed':weapon}),
      key,order,weapon,cloth,trim,twoHanded:monk||bishop||eunuch,back:bishop?'cape':'none'};
    const piece=(id,build)=>part('vestments/'+order+'/'+id,build);
    if(bishop||monk)suit.hand=piece('staff',m=>{
      woodHilt(m,-51,bishop?64:69,bishop?3.24:2.9,bishop?brass:oak);
      for(const z of [-49,-36,32,48,62])band(m,z,4.21,bishop?gilt:iron,4);
      if(!bishop){
        m.bead(0,0,67,6.4,steel,6.4,8);
        band(m,67,7.6,brass,3);
        for(const s of [-1,1]){
          fold(m,[[s*2.9,0,45,1.56],[s*3.1,0,51,2.4],[s*4.3,0,61,1.2]],
            [s,0,0],brass,gilt);
          m.rod([0,0,67],[s*8.6,0,67],2.42,brass,1.45);
          m.rod([s*8,0,67],[s*2.4,0,77],1.53,gilt,.49);
        }
        return;
      }
      // The bishop carries a cage shaped like the eclipsed sun.
      const rim=a=>[15*cos(a),0,78+15*sin(a)];
      for(let i=0;i<16;i++){
        const a=i*PI/8;
        m.rod(rim(a),rim(a+PI/8),2.1,gilt,2.12,5);
        if(i<10||i>14)m.rod(rim(a),[22*cos(a),0,78+(i===4?28:21)*sin(a)],3.34,gold,.12,5);
      }
      m.bead(0,0,78,10.5,black,9.4,10.5,9);
      for(const s of [-1,1]){
        m.bead(0,s*8.4,78,4.8,scarlet,2.71,7.42);
        m.bead(0,s*10.62,78,1.6,ember,1.61,4.82);
        m.rod([0,0,43],[s*11,0,62],3.4,brass,2.21);
        m.rod([s*11,0,62],[s*14,0,71],2.21,gilt,1.52);
      }
    });
    suit.helmet=piece('cowl',m=>{
      if(monk||nun)templeFace(m,nun);
      else{
        const face=eunuch?cadaver:bishop?bone:black;
        m.loft([[-8,6,6],[-1,6.5,7,face],[3,8.2,9.6,face,2],[11,10,11,face,1],
          [16,9.6,10.4,face],[21,7,7.6,face],[23,0,0,face]],10);
        if(eunuch||bishop){
          m.bead(0,11.4,6.11,1.75,face,2.7,3.19);
          m.rod([-3,11.4,3],[3,11.4,3],.63,black);
          for(const s of [-1,1])m.bead(9.72*s,0,7,1.82,face,2.2,3.8);
        }
      }
      if(monk)return;
      if(eunuch){
        // A heavy, blind brass visor on a shaven head.
        m.loft([[6,10.6,12.7],[7.4,11.5,13.9,gilt],[14,11.6,13.6,brass],[15,11.4,13.5,gilt]],12);
        disc(m,0,13.4,10,4.1,ruby,gold);
        for(const s of [-1,1]){
          m.rod([s*10,0,5],[s*12,1,-1.4],1.6,gilt,2.2);
          fold(m,[[s*5,12,15,2],[s*6,11.9,18,1.87],[s*3,9,20,.14]],Y,bronze,gold);
          m.rod([s*5.2,12.4,5.6],[s*3.81,10.98,1.55],1.42,greyFold,.12,4);
        }
        for(let i=2;i<=14;i++){
          const a=i*PI/8,x=sin(a),y=cos(a);
          fold(m,[[x*11.8,y*14,7.5,.17],[x*11.84,y*14.1,10.73,1.46],
            [x*11.86,y*14.15,13.87,.17]],[x,y,0],walnut,bronze,.42);
        }
        return;
      }
      if(!nun)for(const s of [-1,1]){
        m.rod([1.3*s,12.1,8],[7.5*s,10,10.5],2.35,black,1.65);
        m.rod([1.6*s,13.68,8],[6.4*s,11.3,9.6],1.07,red,.59);
      }
      if(nun){
        m.loft([[-8,18,16],[-3,14,14,wax],[4,12,13,wax],[14,11,13,wax],[20,8,8,wax]],
          12,[O,X,Y,Z],.69,tau-.69);
        m.loft([[12,11.8,14],[16,12,14,wax],[20,10,13,wax],[22,0,0,wax]],12);
        m.loft([[-34,21,17,null,-8],[-30,19,17,greyFold,-9],[0,14,15,soot,-3],
          [17,14,15,soot],[22,11,12,soot],[25,0,0,soot]],12,[O,X,Y,Z],.92,tau-.92);
        m.loft([[17,13.8,15],[19,13,14,soot],[24,10,11,soot],[25,0,0,soot]],12);
        for(const s of [-1,1]){
          fold(m,[[s*9,8,19,.68],[s*9.41,10,14,1.12],[s*9.84,10.53,3,1.5],
            [s*15.51,7.52,-6,2.21]],Y,linen,wax,.51);
          fold(m,[[s*12,7,19,.5],[s*13,8,10,1.73],[s*14.9,8,-4,1.51],
            [s*19,3,-19,.41]],[s,1,0],lit,greyFold,.33);
          for(let j=0;j<3;j++){
            const a=j*.42,x=s*sin(a+.27),y=-cos(a+.27);
            fold(m,[[x*7,y*8,24,.36],[x*13,y*15,18,2.27],[x*15,y*16-3,-1,2.38],
              [x*19,y*18-9,-30+8*sin(j*4),3.71]],[x,y,0],shadow,lit,.64);
          }
        }
        fold(m,[[0,15,16,.47],[0,15,20,1.96],[0,12,23,.32]],Y,steelLight,moonstone,.26);
      }else if(zealot){
        m.loft([[-7,15,13],[8,13,14,cloth],[17,12.7,14,cloth]],
          12,[O,X,Y,Z],.59,tau-.59);
        m.loft([[12,13,14],[19,12.2,14,cloth],[29,8.4,10,cloth,-1],
          [37,6.2,7,cloth,-4],[44,3.1,3.5,cloth,-10],[46,0,0,cloth,-16]],11);
        for(let j=0;j<9;j++){
          const a=j*tau/9,x=sin(a),y=cos(a);
          fold(m,[[x*13,y*14,14,.34],[x*12.23,y*14.36,19,1.75],
            [x*8.9,y*10-1,29,1.94],[x*6.28,y*7-4,37,1.21],[x*2.6,y*3-11,44,.1]],
            [x,y,.54],j%2?shadow:wine,j%2?cloth:lit,.52);
        }
        for(const s of [-1,1]){
          fold(m,[[0,14.4,19,.7],[s*7,12.5,21,1.44],[s*12,2,24,.36]],
            [[0,1,.41],[s*.5,1,.53],[s,0,.4]],bronze,gilt,.57);
          for(let j=0;j<3;j++){
            const x=(j*2+2)*s,y=16.95-j*1.12;
            m.rod([x,y,-.6+j*.92],[x,y-.45,5.5+j*.78],.69,walnut,.41,4);
          }
          m.panel([[0,15,8],[s*8,12,12],[s*9,11,1],[0,16,-3]],brass);
          m.rod([0,16,12],[s*9,11,17],1.28,gilt,1);
        }
        m.rod([0,16,10],[0,17,-4],1.92,gilt,.34);
      }else{
        for(const s of [-1,1]){
          m.rod([s*9,6,9],[s*6,10,-5],2.4,greyFold,4);
          m.rod([s*5,9,1],[s*2,15,-18],5.32,wax,1);
          m.panel([[s*5,-8,14],[s*12,-9,16],[s*17,-22,-29],[s*11,-23,-25]],wine);
        }
        m.loft([[12,13,13],[15,14,15,gilt],[26,17,15,wine],[30,16.8,14,wine]],12);
        for(const s of [-1,1]){
          const a=[-17,0,29],b=[17,0,29],c=[0,s*9,52],d=[0,s*15,26];
          m.panel([a,d,c],wine);m.panel([d,b,c],penance);
          m.rod(a,c,1.76,gilt,1.35);m.rod(b,c,1.76,gilt,1.35);
          m.rod([0,s*15,14],d,2.15,gold);
          m.rod(d,c,2.14,gilt,1.16);
          m.rod([-11,s*10,28],d,1.62,gilt);
          m.rod([11,s*10,28],d,1.62,gilt);
        }
        disc(m,0,16,27,5.27,black,gilt);
      }
    });
    suit.chest=piece('habit',m=>{
      const base=eunuch?cadaver:cloth;
      m.loft([[-3,15,11],[6,15,11,base],[18,19,13,base],
        [26,21,13,base],[32,16,11,base],[35,7,7,base]],10);
      m.loft([[-1,16,12],[2,16,12.3,facing],[5,16,12.2,trim]],10);
      if(!bishop&&!eunuch){
        for(const s of [-1,1]){
          // Surplice and scapular gather into a girdle at the waist.
          fold(m,[[s*13,9.7,22,.95],[s*11,10.64,16,2.41],[s*7,11,8,1.38],
            [s*9,10,3,.78]],Y,shadow,lit,.76);
          fold(m,[[s*13,-10,28,2.29],[s*8,-12,21,2.48],[s*10,-10.54,10,1.67],
            [s*6,-11,3,.57]],[s*.32,-1,0],shadow,lit);
          fold(m,[[s*17,-7,26,.67],[s*9,-13,22,1.43],[0,-14,18,1.34]],
            [s*.38,-1,0],facing,trim,.51);
          if(!nun)fold(m,[[s*3.74,-13.7,19,1.36],[s*3.68,-13.4,13,2.26],
            [s*3.81,-12.1,4,2.16],[s*3.94,-13,-7-s*2,.15]],[0,-1,0],facing,shadow,.19);
        }
        m.loft([[1,16.3,12.57],[3,16.48,12.88,hide],[4,16.41,12.7,leather]],12);
        m.bead(0,12.46,2.58,3.35,trim,1.9,2.73,6);
      }
      if(eunuch){
        for(const s of [-1,1]){
          m.bead(s*9,10,22,11,cadaver,6.21,8);
          for(let j=0;j<3;j++){
            const z=8+3.1*j;
            fold(m,[[s*4,-13,z,.59],[s*9,-11.5,z+2,1.9],[s*16,-7,z+5,.21]],
              [s*.34,-1,0],greyFold,cadaver,.62);
          }
          fold(m,[[s*14,-9,30,1.9],[s*8,-12,23,3.05],[s*2,-13,17,1.75],
            [s*9,-10,4,2.43]],[s*.25,-1,0],violetSilk,slate);
          m.rod([s*13,-10.42,28],[s*5,-14,18],1.07,brass,.58);
          fold(m,[[s*16,10.05,22,.44],[s*10.83,15.77,18,1.08],[s*5,13.43,17,.14]],
            Y,greyFold,ashShade);
          for(let j=0;j<3;j++){
            const z=8+2.72*j;
            fold(m,[[s*10,8.85,z,.27],[s*8,10.6,z+.21,1.21],[s*1.6,12.35,z+1,.04]],
              Y,greyFold,cadaver);
          }
        }
        m.loft([[27,21,15],[30,20,14,gilt],[33,16,12,brass],[35,11,10,gilt]],10);
        m.rod([15,11,31],[-12,17,7],3.82,facing);
      }else{
        m.loft([[24,23,16],[26,24,16,trim],[30,20,14,facing],[34,12,11,facing]],12);
        for(const s of [-1,1]){
          m.panel([[s*15,9,30],[s*7,16.8,29],[0,15,17],[s*9,14.5,20]],facing);
          if(bishop||zealot){
            m.panel([[s*10,14,28],[s*3,17,28],[s*4,13,2],[s*13,9,2]],bishop?wax:soot);
            m.rod([s*4,17,27],[s*5,13,0],1.25,gold);
          }
        }
      }
      if(monk)for(let i=-5;i<=5;i++){
        m.bead(i*2.63,14.9-i*i*.15,16.9+abs(i)*2.72,1.77,black);
      }
      const r=bishop||eunuch?7.2:4.2,y=eunuch?17:15.5,z=eunuch?27:18;
      disc(m,0,y,z,r,black,trim);
      for(let i=0;i<8;i++){
        const a=i*PI/4;
        m.rod([r*.74*sin(a),y+3,z+r*.74*cos(a)],
          [r*1.43*sin(a),y+2,z+r*1.43*cos(a)],1.14,trim,.14,4);
      }
      m.bead(0,y+5,z,r*.23,scarlet,1.2,r*.45,5);
    });
    suit.shoulder=piece('mantle',m=>{
      const r=eunuch?12:bishop?14:9,base=eunuch?cadaver:cloth;
      m.loft([[-8,r,r],[-6,r+1,r+1,trim],[0,r,r,base],
        [5,r*.89,r*.89,base],[10,0,0,base]],9);
      if(!bishop&&!eunuch)for(let i=0;i<8;i++){
        const a=i*PI/4,x=sin(a),y=cos(a);
        fold(m,[[x*3,y*3,8,.35],[x*7.9,y*7.9,5,1.97],
          [x*9.3,y*9.3,.24,1.82],[x*9.54,y*9.54,-6,.43]],[x,y,.43],shadow,lit,.52);
      }
      if(bishop){
        m.loft([[1,15],[3,15,15,gilt],[7,11,11,wax],[10,4,4,gilt],[11,0,0,gilt]],9);
        m.bead(0,0,11,3.64,ruby,3.64,2.82);
      }
      if(eunuch){
        for(let j=0;j<3;j++)m.rod([-7+j*4.2,10.2,4],[-1+j*4.2,11,-4],.87,blood,.28,4);
        m.loft([[-8,12.7],[-6,13,13,gilt],[-3,12.84,12.84,brass]],10);
        for(let i=0;i<8;i++){
          const a=i*PI/4,x=sin(a),y=cos(a);
          fold(m,[[x*13.4,y*13.4,-5,.9],[x*13.2,y*13.2,-1,2.13],
            [x*11.4,y*11.4,4,.18]],[x,y,.26],brass,gilt);
        }
      }
    });
    suit.sleeve=piece('sleeve',m=>{
      const base=eunuch?cadaver:cloth;
      if(bishop)m.loft([[-3,8],[-1,9,9,trim],[3,9,9,base],[16,8.5,8.5,base],[20,7,7,base]],8);
      else if(eunuch){
        m.loft([[-3,7],[-1,7.7,7.7,brass],[3,7.2,7.2,greyFold],
          [10,8.71,9.3,base],[16,8.3,8.62,base],[20,7,7,base]],9);
        fold(m,[[1,7.78,1,.6],[2,9.7,8,2.53],[1,8.41,16,.47]],Y,greyFold,cadaver);
      }else{
        m.loft([[-2,7],[0,8,8,shadow],[3,8.4,8.4,cloth],[5,7.43,7.43,lit],
          [7,7.29,7.29,shadow],[14,8.45,8.45,cloth],[20,7,7,base]],8);
        for(const s of [-1,1])fold(m,[[s*6,5,11,.48],[s*7.6,1,9,1.86],[s*6,-4,7,.6]],
          [s,0,.33],shadow,lit,.61);
      }
    });
    suit.bracer=piece('cuff',m=>{
      const base=eunuch?cadaver:cloth;
      m.loft([[0,5],[4,6,6,facing],[7,7,7,trim],[16,8,8,base],[21,7.3,7.3,base]],8);
      if(!bishop)for(let i=0;i<6;i++){
        const a=i*PI/3,x=sin(a),y=cos(a);
        fold(m,[[x*6.86,y*6.86,7,.35],[x*7.64,y*7.64,13,1.52],
          [x*7.9,y*7.9,18,.48]],[x,y,0],eunuch?greyFold:shadow,eunuch?cadaver:lit);
      }
    });
    if(!bishop){
      suit.fist=piece('fingers',m=>clenchedHand(m,eunuch?greyFold:walnut,eunuch?cadaver:leather));
      suit.shin=piece('wraps',m=>{
        const dye=eunuch?slate:shadow;
        m.loft([[0,5],[3,5.7,5.7,hide],[5,5.91,5.91,leather],[12,6.8,6.8,dye],
          [17,6.92,6.92,dye],[18,6.85,6.85,trim],[24,5.93,6,dye]],8);
        for(const s of [-1,1]){
          fold(m,[[s*5.65,0,4,.79],[s*4.27,4.84,7,1.02],[0,6.76,10,1.37],
            [-s*5.17,4.39,13,1.14],[-s*6.99,0,15,.71]],Y,hide,leather,.38);
        }
      });
    }
    cache.set(key,suit);
    return suit;
  }
  // The lower folds follow the knee and the ankle or the remaining thigh.
  const pleats=Array.from({length:25},(_,i)=>{
    const a=PI*i/12,x=sin(a),y=cos(a);
    return {x,y,k:sat(.5+x*1.5),rise:cos(3*a),swing:sin(3*a),fold:cos(8*a),side:sin(8*a)};
  });
  function choirHem(e,stance,legs,time,running){
    const [cloth,facing,trim,length]=templeColors[e.order],[shadow,lit]=habitDyes[e.order];
    const m=clothMesh;m.v.length=m.f.length=0;
    const [,side,front]=stance,twist=sin(time*2.9),sway=cos(time*2.9);
    const bend=min(.58,29/length),thread=e.order==='nun'?wine:trim;
    // The lozenge is woven into both centre strips. Each half follows its
    // own knee in a lunge or a one-legged hop.
    const blendPoint=(a,b,f)=>{
      const v=m.v,t=1-f;
      return v.push(v[a]*t+v[b]*f,v[a+1]*t+v[b+1]*f,v[a+2]*t+v[b+2]*f)-3;
    };
    function stitch(tip,edge,centre,hem){
      const base=blendPoint(centre,hem,.32),inner=blendPoint(centre,hem,.54);
      const outer=blendPoint(centre,hem,.78),mid=blendPoint(centre,tip,.36);
      const high=blendPoint(centre,tip,.69);
      m.face(mid,centre,base,thread);
      m.face(mid,base,inner,facing);
      m.face(mid,inner,high,facing);
      m.face(high,inner,outer,thread);
      m.face(high,outer,tip,thread);
      m.face(tip,outer,edge,facing);
      m.face(edge,outer,hem,facing);
    }
    let prev;
    for(const t of [0,.24,bend,.84,.9,.946,1]){
      const l=legs[0],r=legs[1],h=t*length/29;
      const left=h<=1?lerp(l[0],l[1],h):lerp(l[1],l[2],h-1);
      const right=h<=1?lerp(r[0],r[1],h):lerp(r[1],r[2],h-1);
      const row=[];
      for(let i=0;i<=24;i++){
        const {x,y,k,rise,swing,fold,side:ridge}=pleats[i];
        const crease=(fold+.27*ridge*twist*t)*(.93+t*1.34);
        const travel=t*t*(swing*sway+rise*twist);
        const a=x*(9.26+5.33*t+crease),b=y*(12.42+4.4*t+crease)-running*t*t*1.92;
        const lift=3.16-2*t+1.6*travel+running*t*t*1.5;
        const q=m.v.push(left[0]*(1-k)+right[0]*k+side[0]*a+front[0]*b,
          left[1]*(1-k)+right[1]*k+side[1]*a+front[1]*b,
          left[2]*(1-k)+right[2]*k+side[2]*a+front[2]*b+lift)-3;
        row.push(q);
        if(!prev||!i)continue;
        const j=min(i,25-i);
        const mat=t===.946?trim:t===.9?shadow:j<=2?facing:
          j===3&&t<.84?shadow:i%3===2?shadow:i%3===0?cloth:lit;
        if(j===1&&(t===bend||t===.84)){
          const u=i===1?0:24,v=i===1?1:23;
          const start=t===bend?prev:row,end=t===bend?row:prev;
          stitch(start[u],start[v],end[u],end[v]);
          continue;
        }
        if(j===2||j===11){
          // A single woven thread along each side of the panel.
          const inner=j===2?i>12:i<12;
          const u=inner?i-1:i,v=inner?i:i-1;
          const a=blendPoint(prev[u],prev[v],.23),b=blendPoint(row[u],row[v],.23);
          m.quad(prev[u],a,b,row[u],trim);
          m.quad(a,prev[v],row[v],b,mat);
        }else m.quad(prev[i-1],prev[i],q,row[i-1],mat);
      }
      prev=row;
    }
    draw(m,[O,X,Y,Z]);
  }
  function robe(e,stance,legs,time,running){
    if(habitDyes[e.order])return choirHem(e,stance,legs,time,running);
    const [cloth,facing,trim,length]=templeColors[e.order];
    const m=clothMesh;m.v.length=m.f.length=0;
    const [,side,front]=stance;
    let prev;
    for(const t of [0,.48,.88,.94,1]){
      const row=[];
      const [l,r]=legs.map(([hip,knee,ankle])=>{
        const h=t*length/29;
        const p=h<=1?lerp(hip,knee,h):lerp(knee,ankle,h-1);
        return add(p,Z,-2*t);
      });
      for(let i=0;i<=16;i++){
        const a=i*PI/8,x=sin(a),y=cos(a);
        const folds=sin(7*a+t*1.5)*1.6;
        const centre=lerp(l,r,sat(.5+x*1.33));
        const p=add(add(centre,side,x*(8.9+5*t+folds)),front,y*(12+3*t+folds));
        p[2]+=3.2+t*t*(1.51*sin(a*3+time*3)+running*1.54);
        const q=m.point(p);
        if(i&&prev){
          const mat=t===.94?trim:i===1||i===16?facing:cloth;
          m.quad(prev[i-1],prev[i],q,row[i-1],mat);
        }
        row.push(q);
      }
      prev=row;
    }
    draw(m,[O,X,Y,Z]);
  }
  // The tribunal. A single articulated body survives the loss of a limb.
  // Cache only fixed shapes. The wound, manacles, jaw and chain are posed below.
  const tribunalWeapons={tormentor:'cleaver',piker:'pike',hook:'chainDagger',
    possessed:'knife',flayed:'talons',infernal:'hellblade'};
  const bruise=material(0xb27967,.14,.22),blubber=material(0xd69d7f,.13,.23),
    ashen=material(0xe4d2ab,.08,.23),oxblood=material(0x951b21,.24,.14),
    tendon=material(0xf19e87,.14,.31),lava=material(0xff630c,.18,1.14);
  function tribunalSuit(kind,order){
    const key='trial/'+order;
    if(cache.has(key))return cache.get(key);
    const weapon=tribunalWeapons[order],large=order==='tormentor',pike=order==='piker',
      judge=pike||order==='hook',captive=order==='possessed',demon=order==='infernal';
    const suit={...equipment(kind,{armor:captive?'rags':'black',helm:captive?'bare':'salet',
      weapon:'unarmed',shield:'none',back:'none'}),key,weapon,order,
      heavy:large||demon,twoHanded:pike};
    const piece=(id,fn)=>part(key+'/'+id,fn);
    if(judge){
      const lining=pike?oxblood:ashen,trim=pike?oldGold:pewter;
      suit.back='cape';suit.cloth=pike?oxblood:greyFold;suit.trim=trim;
      suit.helmet=piece('mask',m=>{
        // A monolithic beaked visor under a hat or a padded hood.
        m.loft([[-8,14,13],[0,13,13,funeral],[11,12,13,funeral],
          [18,11,11,lining],[25,0,0,lining]],10);
        if(pike){
          m.loft([[11,11,12],[12,24,24,funeral],[14,24,24,trim],[17,12,12,funeral],
            [20,12,12,lining],[21,12,12,trim],[31,8,8,funeral],[32,0,0,slate]],12);
          disc(m,0,10,23,4.2,ruby,gilt);
          // A split black feather bound into the hatband catches the light
          // when the pikeman lowers the shaft and turns his head.
          for(let j=0;j<3;j++){
            const t=j*2.7;
            fold(m,[[-11,1,18,1.35],[-16,1-t,26,2.14],[-20,1-t*2,36-t,4.43],
              [-22,-10-t*2,43-t,3.83],[-25-t,-24-t,39-t,.07]],
              [[-1,.54,0],[-1,.61,.14],[-1,.69,.32],[-1,.23,.7],Z],
              j===0?oxblood:sable,j===0?rust:slate,.37);
          }
          m.rod([-12,2,20],[-22,0,36],.94,oldGold,.23,4);
          for(let j=0;j<8;j++){
            const a=j*PI/4,x=sin(a),y=cos(a);
            fold(m,[[x*11.83,y*11.83,17,.74],[x*23.4,y*23.4,14,.32]],[x,y,1],walnut,brass);
            fold(m,[[x*11.84,y*11.84,20,.62],[x*8,y*8,31,1.17],[0,0,32,.1]],
              [x,y,.78],maskBlack,slate);
          }
        }else{
          m.loft([[-8,17,17],[2,14,16,lining],[15,14,17,lining],[21,13,14,lining],
            [24,11,11,lining,-2],[28,0,0,lining,-6]],12,[O,X,Y,Z],.6,tau-.6);
          m.loft([[12,14,16],[18,14,17,lining],[24,11,13,lining,-2],[28,0,0,lining,-6]],12);
          for(const s of [-1,1]){
            fold(m,[[s*9,13,10,.5],[s*9,12,17,1.8],[s*6,8,23,1.3],
              [s*2,-1,28,1],[s*6,-15,21,.14]],[[s,.82,0],[s,.8,.25],[s,.54,.56],Z,[s,-.8,.53]],
              linen,wax,.47);
            m.rod([s*8,13,16],[s*11,14,4],.66,oldGold,.52);
          }
          // A double row of padded folds frames the hood, down to the
          // neck. Raised darts in the back keep it off the shoulder caps.
          for(let j=0;j<9;j++){
            const a=(j-4)*.49,x=sin(a),y=-cos(a);
            fold(m,[[x*15,y*16,-6,.43],[x*14.36,y*16.85,3,2.16],
              [x*14,y*17.11,15,2.59],[x*11.32,y*13.4-2,24,1.62],
              [x,y-6,28,.32]],[x,y,.46],linen,j%2?wax:ashen,.6);
          }
          m.rod([0,17,13],[0,13,22],2,oxblood,1.7);
          m.rod([-4,15,19],[4,15,19],1.3,oxblood);
        }
        for(const s of [-1,1]){
          const a=[s*10,10,13],b=[s*9,11,1],c=[0,24,-7],d=[0,17,14];
          const cheek=[s*4.85,18.34,3];
          m.panel([a,b,cheek],pike?iron:pewter);
          m.panel([a,d,cheek],pike?bronze:steelLight);
          m.panel([b,c,cheek],dark);
          m.panel([d,c,cheek],pike?brass:steel);
          m.rod([s*2,18.94,8],[s*9,12.3,10],2,black,1.6);
          m.rod([s*2,20.23,8],[s*8,13.4,10],.97,scarlet,.68);
          fold(m,[[s*1.17,20.09,10.05,.41],[s*6,16.75,11.44,1.61],[s*10.4,9.43,13.86,.52]],
            [s*.6,1,.4],trim,pike?gilt:silver);
          for(let i=0;i<3;i++){
            const x=6.9-i*1.4,y=16.95+i*1.56;
            m.rod([s*x,y,2.04-i*1.05],[s*x,y+.41,4.74-i*.86],.6,black,.71,4);
          }
          m.rod(b,c,.9,trim);
        }
        m.rod([0,17,14],[0,24,-7],1.2,trim,.44);
      });
      suit.chest=piece('coat',m=>{
        m.loft([[-5,15,11],[4,16,12,funeral],[17,18,14,slate],[26,22,14,dark],
          [32,19,12,lining],[34,14,12,lining],[36,9,10,trim]],10);
        for(const s of [-1,1]){
          m.panel([[s*15,10,30],[s*5,15,26],[s*6,13,1],[s*12,10,1]],lining);
          m.rod([s*12,12,31],[s*4,15,21],1.4,trim);
          m.rod([s*4,15,21],[s*4,13,0],.85,trim);
          for(let j=0;j<3;j++)m.bead(s*7,14,7+j*5,1.16,gilt);
        }
        for(const s of [-1,1]){
          fold(m,[[s*20,5,28,.18],[s*17,12,24,3.43],[s*12,13,15,2.31],
            [s*12,11,7,.35]],Y,slate,funeral,.68);
          fold(m,[[s*16,-6,26,.36],[s*20,1,34,2.9],[s*14,7,37,3.72],
            [s*10,8,35,.18]],[[s,-1,0],[s,0,.7],[s,.4,1],Z],funeral,lining,.66);
          m.rod([s*19,3,36],[s*8,12,32],1.17,trim,.54,4);
          // A pair of engraved edges follows the full cut of each lapel.
          fold(m,[[s*14,12,30,1.31],[s*9.6,14.22,23,1.89],[s*9.5,13.51,14,1.63],
            [s*10.1,12.45,3,.18]],Y,pike?wine:linen,lining,.63);
        }
        m.loft([[-1,17,13],[1,17.41,13.61,leather],[4,17.16,13.57,hide],[5,16,13,trim]],10);
        disc(m,0,15,22,5,black,trim);
        m.rod([0,20,17],[0,20,26],.94,oldGold);
        m.rod([-3,20,23],[3,20,23],.97,oldGold);
      });
      suit.skirt=piece('tails',m=>{
        m.loft([[-7,18,14],[0,17,12,funeral],[4,16,12,hide],[5,15,12,trim]],10);
        for(const s of [-1,1]){
          fold(m,[[s*9,11,1,6],[s*14,13,-12,6],[s*17,10,-29,3.8],[s*16,9,-33,.2]],Y,lining,lining,.15);
          fold(m,[[s*13,10,0,.91],[s*19,12,-12,1.46],[s*21.2,9,-28,.75]],Y,trim,trim,.73);
          fold(m,[[s*5,12,1,.52],[s*9,14,-12,1.12],[s*15,11,-29,.61]],Y,trim,trim,.73);
          fold(m,[[s*14,14,-13,.71],[s*16,13,-21,2.15],[s*17,11,-26,.21]],Y,funeral,pike?brass:oxblood);
          m.rod([s*12,13.66,-17],[s*19,13.3,-17],.94,pike?brass:oxblood,.64,4);
        }
        disc(m,0,12,1,4,oxblood,trim);
      });
      suit.shoulder=piece('scales',m=>{
        for(let i=0;i<3;i++){
          const z=i*5-9,r=9+i;
          m.loft([[z,r,r],[z+1.6,r+.4,r+.4,trim],[z+5,r-1,r-1,i===2?lining:slate],
            [z+9,0,0,i===2?lining:slate]],9);
        }
      });
      suit.fist=piece('fingers',m=>clenchedHand(m,walnut,iron));
      suit.bracer=piece('vambrace',m=>{
        m.loft([[0,4.8],[3,5.3,5.3,hide],[4,5.49,5.49,trim],[14,7.23,7.23,slate],
          [15,7.38,7.38,trim],[18,6.41,6.41,lining],[21,6,6,funeral]],9);
        for(let i=0;i<6;i++){
          const a=i*PI/3,x=sin(a),y=cos(a);
          fold(m,[[x*5.58,y*5.58,4,.41],[x*7,y*7,12,2.36],[x*7.32,y*7.32,14,.06]],
            [x,y,0],dark,trim,.42);
        }
      });
      if(pike)suit.hand=piece('lancet',m=>{
        woodHilt(m,-48,171,2.4,funeral);
        for(const z of [-38,20,60,100,140,165])band(m,z,3.2,trim,4.5);
        profileBlade(m,[[169,0,3.8],[175,0,7.8],[188,0,4.1],[219,0,0]],steelLight,white,gilt);
        for(const s of [-1,1]){
          m.rod([0,0,168],[s*10,0,175],2.65,brass,1.8);
          m.rod([s*10,0,175],[s*8,0,184],1.9,gilt,.09);
          m.panel([[0,0,164],[-13,s*4,155],[-9,s*4,130],[0,0,148]],oxblood);
        }
      });
    }else if(large){
      suit.helmet=piece('muzzle',m=>{
        m.loft([[-11,11,11],[-1,13,13,bruise],[6,13,13,blubber],[14,12,13,blubber],
          [21,8,9,blubber],[23,0,0,blubber]],12);
        m.loft([[8,14,16],[10,15,17,brass],[17,15,16,dark],[19,14,15,brass],
          [23,11,12,slate],[26,4,6,dark],[27,0,0,brass]],12);
        for(let i=-2;i<=2;i++){
          const x=i*4;
          m.rod([x,14-i*i*.58,-5],[x,17-i*i*.57,10],1.26,pewter);
          m.rod([x,17-i*i*.57,11],[x,16.3-i*i*.57,16],1.42,black);
        }
        m.loft([[-6,13,14],[-4,14,15,brass],[-1,14,15,dark]],10);
        for(const s of [-1,1]){
          m.bead(15*s,0,12,3,oldGold);
          m.rod([s*11.5,11,8],[s*14,1,-4],1.66,iron,1.21,5);
          m.rod([s*2.8,17.54,12],[s*6.66,16.43,13],.86,scarlet,.28,4);
          m.rod([s*13,9,4],[s*10,13,-2],1.2,brass,.6,5);
          for(let j=0;j<3;j++){
            const x=j*2.76+1.1,y=14.26-j*.46,z=j-2.73;
            m.panel([[s*(x-1.42),y,z],[s*(x+1.47),y,z+.6],[s*x,y+1,z+4]],bone);
          }
        }
        for(let i=0;i<10;i++){
          const x=sin(i*PI/5),y=cos(i*PI/5);
          fold(m,[[x*14.8,y*16,17,.58],[x*11.26,y*12.23,23,1.52],
            [x*3,y*4,26,.17]],[x,y,.78],dark,pewter,.52);
          if(i%2===0)m.bead(x*14.7,y*16,18.8,1.44,pewter,1.44,1.3,4);
        }
      });
      suit.chest=piece('harness',m=>{
        m.loft([[-13,14,14],[-7,25,24,bruise,4],[2,29,25,blubber,5],
          [12,28,23,blubber,5],[21,25,21,bruise,3],[29,27,17,blubber,1],
          [34,20,14,bruise],[36,9,10,bruise]],16);
        for(const s of [-1,1]){
          const p=(x,y,z)=>[x*s,y,z];
          m.bead(s*11,15,22,13,bruise,9,8,10);
          m.bead(s*9,23,22,2.6,rose,1.4,2);
          const path=[p(16,-12,31),p(14,0,36),p(15,13,31),p(16,23,20),
            p(22,22,6),p(21,19,-9)];
          for(let j=1;j<path.length;j++){
            m.rod(path[j-1],path[j],3.44,hide,3.71);
            m.bead(...add(path[j],Y,3.63),1.2,brass);
          }
          m.rod(p(16,-12,31),p(19,-17,2),3.7,hide);
          m.rod(p(19,-17,2),p(22,-6,-10),3.7,hide);
          disc(m,...p(16,25,21),4.4,hide,brass);
        }
        m.bead(0,30,1,1.73,skinDark,1.2,1.4);
        // Old scars disappear into the harness, away from the live wound.
        for(const s of [-1,1]){
          fold(m,[[s*18,20.86,13,.44],[s*11,26.4,13.2,1.36],[s*5,28,13.8,.22]],
            Y,walnut,bruise,.37);
          fold(m,[[s*23,17,5,.46],[s*19,23.79,4,2.38],[s*13,27.78,1,1.87],
            [s*10,29.3,-1,.21]],Y,bruise,blubber,.55);
          fold(m,[[s*20,20.89,1,.21],[s*16,25.89,-4,1.58],[s*9,28.24,-6,1.82],
            [0,29.76,-5,.46]],Y,bruise,blubber,.48);
          for(let j=0;j<3;j++){
            const x=8+j*2.32,y=27.47-j*.81;
            m.rod([s*x,y,11.87],[s*(x-1.6),y-.24,15.08],.39,rose,.17,4);
          }
          // Crossed back straps, with a scarred ridge at each shoulder blade.
          fold(m,[[s*15,-11.3,30,3.4],[s*14,-15.86,24,3.76],[s*6,-18.95,17,2.89],
            [0,-19.62,13,3.3],[-s*9,-19.33,6,3.24],[-s*20,-15.34,-3,3.31]],
            [0,-1,0],walnut,hide,.42);
          for(let i=0;i<3;i++){
            const x=(4+i*3.06)*s,y=-16.83+i*.67;
            m.rod([x,y,23],[x-s*2.87,y+.54,28],.75,rose,.13,4);
          }
          for(let i=0;i<4;i++){
            const z=-2+i*4.68;
            fold(m,[[s*22,-12.1,z,.16],[s*19,-15.15,z+1,2.38],
              [s*13,-17.29,z+2,.28]],[s*.54,-1,0],bruise,blubber,.81);
          }
          fold(m,[[s*25.55,11,4,.26],[s*26.7,9,10,1.43],[s*24.4,4,21,.18]],
            [s,.29,0],rose,bruise);
        }
        m.loft([[0,4.71],[2,5.4,5.4,oldGold],[3,3.6,3.6,pewter],[4,0,0,iron]],
          10,axes([0,-20,13],[0,-1,0],X));
      });
      suit.gash=piece('gash',m=>{
        // Follow the curvature of the exposed belly, with a split flap on
        // either side of the cut and dark stitches pulled out of the apron.
        const cut=[[-20,24,-3],[-13,28,-1],[-5,31,1],[2,31,4],[11,29,7],[20,23,11]];
        for(const s of [-1,1]){
          const line=cut.map(([x,y,z],i)=>[x,y-.2,z+s*(i&&i<5?5:0),i&&i<5?2.54:.36]);
          for(let i=1;i<cut.length;i++)m.panel([line[i-1],cut[i-1],cut[i],line[i]],blood);
          fold(m,line,Y,sinew,bruise,.88);
          for(let i=1;i<5;i++){
            const [x,y,z]=line[i];
            m.rod([x,y+1,z],[x+s*3,y,z+s*4],.85,oxblood,.22);
          }
        }
        for(let i=0;i<4;i++){
          const x=-9+i*6,y=31-.035*x*x,z=x*.31+1;
          fold(m,[[x,y,z+1,1.25],[x-3,y+3,z-6,2.5],[x-1,y+4,z-10+i%2*4,2.5],
            [x+3,y+4,z-9+i%2*4,2.51],[x+5,y+1,z+2,1.4]],Y,blood,sinew,.69);
        }
      });
      suit.skirt=piece('apron',m=>{
        m.loft([[-17,23,18],[-10,25,20,hide],[-8,26,23,dark],[-4,26,23,hide]],12);
        for(let j=-2;j<=2;j++){
          const x=j*7,y=22-j*j*1.6;
          fold(m,[[x,y,-8,4.3],[x,y,-19,4.6],[x*1.11,y-1,-31+2*sin(j*3),4.4],
            [x*1.16,y,-39+6*cos(j*4),3.3]],Y,j%2?hide:walnut,leather,.21);
          m.bead(x,y+1,-13,1.3,brass);
        }
        for(let i=0;i<4;i++)m.rod([11+i*2,22,-16],[8+i*2,22,-30+i*3],1,wine,.14);
        // Steel hooks hanging from the belt and crossed repairs in the hide.
        for(let i=0;i<3;i++){
          const x=-19+i*4.23,y=18+i*2.21,z=-19-i*2.56;
          m.rod([x,y,-11],[x-1,y+1,z],1,pewter,.81);
          m.rod([x-1,y+1,z],[x+1,y+1.6,z-1.3],.93,iron,.94);
          m.rod([x+1,y+1.6,z-1.3],[x+2.42,y+2.3,z+2.41],1,silver,.07);
        }
        for(let j=0;j<4;j++)m.rod([-5,23.2,-17-j*3],[1,23.6,-19-j*3],.62,flax,.26,4);
      });
      suit.shoulder=piece('shoulder',m=>{
        m.loft([[-9,12],[-6,14,14,bruise],[1,15,15,blubber],[9,9,9,bruise],[11,0,0,bruise]],10);
        m.loft([[-5,15],[-3,15.5,15.5,brass],[2,15.5,15.5,hide],[4,15,15,brass]],10);
        for(let i=0;i<8;i++){
          const x=sin(i*PI/4),y=cos(i*PI/4);
          m.bead(x*15,y*15,0,1.84,steel);
          fold(m,[[x*14.6,y*14.6,4,.54],[x*9,y*9,9,1.56],[x*3,y*3,11,.16]],
            [x,y,.73],bruise,blubber,.37);
        }
      });
      suit.sleeve=piece('biceps',m=>{
        m.loft([[-1,8],[4,10,10,bruise],[10,12,13,blubber],
          [16,12,12,bruise],[21,9,9,bruise]],10);
        for(let i=0;i<3;i++){
          const x=4-i*3;
          fold(m,[[x+2,10.81,5,.24],[x,13.2,10,1.18],[x-3,11.75,16,.03]],
            Y,rose,bruise,.43);
        }
      });
      suit.bracer=piece('mitt',m=>{
        m.loft([[0,6],[4,8,8,dark],[6,8,8,brass],[14,11,11,hide],[15,11,11,brass],
          [16,11,11,bruise],[20,9,9,blubber]],10);
        for(let j=0;j<3;j++)band(m,7+j*2.7,9+j,iron,1.3);
      });
      suit.fist=piece('grip',m=>clenchedHand(m,bruise,blubber,1.36));
      suit.hand=piece('cleaver',m=>{
        woodHilt(m,-17,24,3.25);
        bevel(m,[[21,-9,4],[26,-12,15],[62,-12,16],[70,-8,16],[76,-12,16],
          [83,-12,13],[84,9,9]],iron,silver,3.4);
        for(const s of [-1,1]){
          m.bead(-6,s*3.5,76,3.7,black,1.1,3.7,9);
          for(let i=0;i<5;i++)m.rod([13,3.6*s,35+i*8],[i*2-2,3.7*s,31+i*8],1.8,blood,.16);
        }
      });
    }else if(captive){
      suit.helmet=piece('shorn',m=>{
        face(m,false);
        // Long, wet remnants of black hair on a shaved scalp.
        for(const s of [-1,1])for(let j=0;j<5;j++){
          const x=s*(4+j*.95);
          fold(m,[[x,2,18-j*.9,2.1],[s*8.5,4-j*2,11,2.34],[s*9,2-j*2,4,2.1],
            [s*(9+j*.51),6-j*3,-10+4*cos(j),.13]],[s,.5,0],black,raven,.52);
        }
        m.rod([1,4,19],[1,10,13],.99,wine,.41);
      });
      suit.bracer=piece('manacle',m=>{
        barePart(m,'bracer',false);
        m.loft([[0,5],[1,6,6,pewter],[7,6,6,dark],[8,6,6,brass]],10);
        for(let i=0;i<6;i++)m.bead(6*sin(i*PI/3),6*cos(i*PI/3),4,1.3,pewter);
      });
      suit.chest=piece('captive',m=>{
        m.loft([[-2,13,10],[6,12,9,skinDark],[19,17,11,skinMid],[26,18,11,skinMid],
          [32,14,9,skinMid],[35,5,6,skinDark]],12);
        for(const s of [-1,1]){
          for(let i=0;i<4;i++)m.rod([s*4,10,8+i*3],[s*(10+i),6,11+i*3],1.14,skin,.69);
          m.bead(8*s,8,24,9,skinMid,4,6,10);
          m.rod([s*3,11,29],[s*16,5,30],1.43,skin,.74);
          m.rod([s*11,-8,28],[-s*6,-11,11],.89,wine,.14);
        }
        m.loft([[31,10,10],[32,11,11,pewter],[36,10,10,dark],[37,10,10,pewter]],12);
        disc(m,0,10,32,3.2,iron,brass);
        m.rod([-9,11,26],[6,12,12],.81,wine,.37);
        for(let i=0;i<4;i++){
          const x=i*3-8;
          m.rod([x-1,12,24-i*3],[x+2,12.41,26-i*3],.53,walnut,.53,4);
        }
      });
    }else dreadSuit(suit,piece,demon);
    if(captive||order==='hook')suit.hand=piece('dagger',m=>{
      woodHilt(m,-10,8,2.34);
      quillons(m,captive?7:11,captive?1:5,brass);
      profileBlade(m,[[10,0,3.6],[17,0,5.2],[32,1,3],[captive?46:57,3,0]],silver,white);
      if(!captive)band(m,-9,4.4,oldGold,3.4);
    });
    cache.set(key,suit);
    return suit;
  }
  // Two very different anatomies share the rib-to-sternum motif. The first
  // has exposed bone and a hinged jaw, the last glowing cracks in basalt.
  function dreadSuit(suit,piece,demon){
    const meat=demon?coals:sinew,shade=demon?obsidian:blood,light=demon?lava:tendon;
    suit.chest=piece('torso',m=>{
      m.loft([[-6,14,10],[4,12,10,shade],[12,14,10,meat],[19,19,12,shade],
        [25,22,12,meat],[31,19,10,meat],[35,9,8,shade]],12);
      for(const s of [-1,1]){
        m.bead(10*s,8,25,11,meat,7,9,9);
        for(let i=0;i<5;i++){
          const z=4+i*3.4;
          const rib=[[2*s,11,z,1.3],[s*(9+i),9+i*.6,z+3,1.54],
            [s*(13+i),2,z+5,1.7],[s*(9+i),-9,z+8,.72]];
          fold(m,rib,[s,0,.7],demon?basalt:bone,demon?obsidian:tusk,.84);
          m.rod([s*3,11,z+2],[s*(9+i),9+i*.6,z+5],1,light,.12);
        }
        m.rod([s,11,31],[s*18,6,30],1.45,light,.58);
      }
      for(let j=0;j<7;j++){
        const z=3+j*4.4,y=-11-2*sin(j*.47);
        m.bead(0,y+1,z,3.8,demon?basalt:bone,4,3.6);
        m.rod([0,y,z],[0,y-3-j*(demon?3:1.04),z+2+j],3.24,shade,.24);
      }
      if(demon){
        disc(m,0,14,22,6,basalt,brass);
        m.bead(0,18,22,2.4,flame,1.56,6);
      }else m.rod([0,13,28],[0,11,12],1.8,bone,.62);
    });
    suit.helmet=piece('top',m=>{
      m.loft([[-8,6,6],[1,8,9,shade],[7,11,12,meat],[14,12,13,meat],
        [20,10,11,shade],[24,4,7,meat],[25,0,0,shade]],12);
      m.loft([[4,10,10,null,9],[7,11,10,demon?basalt:bone,8],
        [12,9,7,demon?shade:tendon,7],[20,5,4,meat,7]],10);
      for(const s of [-1,1]){
        m.rod([s*2,16,10],[s*10,10,13],3.22,black,2.68);
        m.rod([s*2,19,10],[s*10,12,13],1.92,demon?ember:scarlet,.81);
        m.rod([s*2,17,13],[s*12,7,18],2.65,demon?basalt:bone,3);
        m.rod([s*8,3,7],[s*19,-6,16],3.65,shade,.2);
        // Unequal canines stand out against the open mouth in profile.
        for(let j=0;j<4;j++){
          const x=s*(1.55+j*2.52),y=18-j*j*.63;
          m.rod([x,y,6],[x*1.1,y+1,j===2?(demon?-4:-12):-2+(j%2)*2],2,tusk,.1);
        }
        if(!demon){
          m.rod([s*9,8,15],[s*10,-4,23],2.8,bone,1.31);
          m.rod([s*10,-4,23],[s*6,-15,21],1.4,bone,.18);
          continue;
        }
        // Swept forward tips on two wide, fluted ox horns. Each ring is
        // normal to its segment, with the overlap hiding the return curve.
        const h=[[8,1,13,9],[21,0,20,8],[32,-8,24,7],[40,-14,34,6],
          [41,-13,46,4.7],[35,-4,56,3],[28,10,63,0]].map(([x,y,z,r])=>[x*s,y,z,r]);
        for(let i=1;i<h.length;i++){
          const a=h[i-1],b=h[i];
          m.rod(a,b,a[3],i<3?oxblood:scarlet,b[3],9);
          m.bead(...a.slice(0,3),a[3],i<3?coals:scarlet,a[3],a[3],8);
          m.rod(lerp(a,b,.24),lerp(a,b,.47),a[3]+.28,i<2?brass:sinew,a[3]-.24,9);
          m.rod(add(a,Y,a[3]),add(b,Y,b[3]),1.2,scarlet,.6,4);
        }
        m.rod([s*7,-7,14],[s*18,-24,36],6,coals,.12);
      }
      if(demon){
        m.rod([0,17,12],[0,6,30],3.62,basalt,.11);
        m.rod([0,18,14],[0,11,25],1.57,flame,.11);
      }
    });
    suit.jaw=piece('jaw',m=>{
      m.loft([[-7,1,3,null,9],[-4,8,11,shade,7],[0,11,11,meat,7],
        [2,10,11,black,7],[2,0,0,blood,7]],10);
      m.bead(0,9,4,7.1,black,7.8,5.4,8);
      for(const s of [-1,1]){
        for(let j=0;j<4;j++){
          const x=s*(1.52+j*2.66),y=17-j*j*.64;
          m.rod([x,y,1],[x*1.34,y+2,j===3?14:7+(j%2)*2],2.12,tusk,.08);
        }
        m.rod([s*9,7,2],[s*5,16,-5],2.72,demon?basalt:bone,1.2);
      }
    });
    suit.shoulder=piece('shoulder',m=>{
      m.bead(0,0,0,demon?14:9,meat,11,10,10);
      if(demon){
        m.loft([[-6,15],[-3,16,16,gilt],[4,17,17,basalt],[7,14,14,obsidian],
          [11,7,7,basalt],[12,0,0,basalt]],10);
        for(let i=0;i<8;i++){
          const x=sin(i*PI/4),y=cos(i*PI/4);
          m.rod([x*12,y*12,6],[x*22,y*22,17+6*cos(i*PI/2)],3.91,coals,.09);
          m.bead(x*16,y*16,1,1.7,lava);
        }
      }else for(let j=0;j<3;j++)
        m.rod([-4+j*4,7,1],[-4+j*4,-7,8],1.66,bone,1.07);
    });
    const radius=demon?1.26:.81;
    function segment(m,upper){
      const r=radius;
      m.loft([[-1,r*5],[2,r*5,r*5,shade],[6,r*5,r*5,meat],[13,r*7,r*7,meat],
        [17,r*7,r*7,shade],[21,r*6,r*6,meat]],9);
      for(const s of [-1,1]){
        m.rod([s*r*4,3,1],[s*r*5,5,16],r*1.19,light,r*.65);
        m.rod([s*r*4,-2,7],[s*r*5,-3,19],r*2,shade,r);
      }
      if(!upper){
        m.loft([[1,r*5],[2,r*6,r*6,iron],[5,r*6,r*6,basalt],[6,r*6,r*6,iron]],8);
        m.rod([0,-6,11],[0,-14,23],2.74,demon?basalt:bone,.23);
      }
    }
    suit.sleeve=piece('upper',m=>segment(m,true));
    suit.bracer=piece('fore',m=>segment(m,false));
    suit.thigh=suit.sleeve;suit.shin=suit.bracer;
    suit.skirt=piece('waist',m=>{
      m.loft([[-10,16,12],[-4,17,13,hide],[0,16,13,demon?brass:hide],
        [5,15,12,basalt],[6,14,12,brass]],10);
      for(let j=-2;j<=2;j++){
        const y=13-j*j*.82,x=j*6;
        fold(m,[[x,y,2,3.4],[x,y+1,-9,4],[x*1.5,y+5,-20+abs(j)*3,3.8],
          [x*1.36,y+6,-31+abs(j)*6,.04]],Y,demon?basalt:hide,demon?obsidian:walnut);
      }
      disc(m,0,13,0,5,demon?lava:hide,brass);
    });
    suit.boot=piece('feet',m=>{
      m.loft([[-10,0],[-10,7,9,basalt,2],[-5,7,10,shade,3],[1,6,6,meat],[6,4,5,shade]],9);
      for(let j=-1;j<=1;j++)m.rod([j*4,7,-4],[j*7,19-abs(j)*4,-9],3,demon?obsidian:tusk,.11);
    });
    suit.fist=piece('fist',m=>{
      m.bead(0,0,0,6.6,shade,7,7,9);
      if(!demon)for(let i=-1.5;i<2;i++){
        const p=[i*4.7,14-abs(i)*2,4],q=[i*7,24-abs(i)*2,1];
        m.rod([i*3,1,0],p,2.72,meat,2.08);
        m.rod(p,q,2.09,bone,1.2);
        m.rod(q,[i*8,32-abs(i)*3,-11],1.21,tusk,.18);
      }
    });
    if(!demon)return;
    suit.hand=piece('fire',m=>{
      longHilt(m,basalt,oldGold,lava);
      bevel(m,[[12,-9,9],[21,-16,16],[32,-8,8],[70,-9,11],[99,-12,9],
        [112,-9,7],[127,-5,6],[142,3,3]],oxblood,ember,3.1);
      for(const s of [-1,1]){
        m.rod([0,0,13],[s*24,0,25],6.9,obsidian,4.6);
        m.rod([s*24,0,25],[s*29,0,43],4.7,coals,.13);
        m.rod([0,4*s,21],[0,4*s,124],2.61,flame,.45);
        for(let i=0;i<5;i++)m.rod([0,4*s,26+17*i],[s*9,3*s,38+17*i],1.4,ember,.2);
        m.bead(0,s*4,15,6.6,oldGold,2.4,8);
        m.bead(0,s*6,15,3.8,scarlet,2,7);
      }
    });
  }

  function furnaceFlame(frame,time,attack){
    const m=freeMesh;m.v.length=m.f.length=0;
    for(let i=0;i<20;i++){
      const s=i%2?1:-1,z=30+i*5.25,pulse=sin(i*3.71+time*11);
      const root=pos(frame,s*(7+2*pulse),0,z);
      const wind=sin(i*1.7-time*9);
      const curl=add(mul(frame[3],6+4*pulse),frame[1],s*(5+4*wind));
      const mid=add(add(root,curl),Z,4+4*pulse+4*attack);
      const tip=add(add(mid,frame[2],6*wind+4*attack),Z,6+6*pulse+6*attack);
      m.rod(root,mid,5.1,i%3?flame:lava,3.2,5);
      m.rod(mid,tip,3.2,i%3?lava:scarlet,.05,4);
      m.rod(root,mid,3.8,ember,.09,4);
      if(i%3===0)m.bead(...add(tip,Z,4+5*wind),1.02,ember,.95,1.8,4);
    }
    draw(m,[O,X,Y,Z]);
    for(let i=0;i<5;i++)glimmer(pos(frame,0,0,31+i*25),'#ff5603',23+4*sin(time*7+i));
  }
  function castDagger(mesh,frame,actor,time,launch,attack){
    const hand=frame[0],dir=actor.dir||0;
    // The shackle is reeled out from the fist. The leading steel point
    // crosses the full attack distance at contact, then drops on return.
    const distance=(actor.castRange??actor.reach??410)/(sizes.hook*1.08);
    const stop=add([0,0,70],front(dir),max(12,distance-57));
    const grip=lerp(hand,stop,launch);
    const aim=unit(lerp(frame[3],front(dir),launch));
    const dagger=axes(grip,aim,frame[1]);
    draw(mesh,dagger);
    const m=freeMesh;m.v.length=m.f.length=0;
    const end=pos(dagger,0,0,-10),axis=sub(end,hand),slack=1-launch;
    const n=max(7,Math.ceil(sqrt(dot(axis,axis))/9)),side=right(dir);
    let last=hand;
    for(let i=1;i<=n;i++){
      const u=i/n,k=sin(u*PI)*slack;
      const p=add(add(lerp(hand,end,u),Z,-k*(33+launch*40)),side,k*(12+6*sin(3*time+u*5)+attack*9));
      p[2]=max(3,p[2]);
      const mid=lerp(last,p,.5);
      for(const s of [-1,1]){
        const v=add(mid,i%2?Z:side,1.8*s);
        m.rod(last,v,1.16,i%3?steelLight:brass,1.14,4);
        m.rod(v,p,1.13,s>0?steel:silver,1.11,4);
      }
      last=p;
    }
    draw(m,[O,X,Y,Z]);
    return bladeTip(mesh,dagger);
  }
  // Two strips of the captive's skin peel away with the wrists. They
  // uncurl downward as the longer skeleton rises between them.
  function shedSkin(torso,hands,amount){
    const m=freeMesh;m.v.length=m.f.length=0;
    for(const s of [-1,1]){
      const wrist=hands[s===1?1:0];if(!wrist)continue;
      let a,b;
      for(let j=0;j<=9;j++){
        const t=j/9,k=sat(3*t),drop=amount*amount*114;
        const p=lerp(pos(torso,s*3,12,32),wrist,k);
        p[0]+=s*t*8;p[1]+=sin(t*12)*3;p[2]-=t*t*62+drop;
        const w=(9+2*cos(t*16))*(1-t*t)*(1-amount**4);
        const u=add(p,torso[1],w),v=add(add(p,torso[1],-w),torso[2],4*cos(t*18));
        u[2]=max(2,u[2]);v[2]=max(2,v[2]);
        if(j)m.panel([a,b,v,u],j%4?skinMid:tendon);
        a=u;b=v;
      }
    }
    draw(m,[O,X,Y,Z]);
  }

  // The executioner's armour is built on the same shoulder, elbow and knee
  // sockets as other fighters. The mask, vambraces and boots can come off
  // with their respective bones without replacing the living actor.
  const funeral=material(0x161522,.21,.08),slate=material(0x423e53,.47,.12),
    maskBlack=material(0x0b0910,.1,.09),ironHem=material(0x9494a6,.67,.12),
    oldGold=material(0xb87544,.68,.28),corded=material(0x48141b,.05,.22),
    plaitAsh=material(0xe4dcd2,.19,.28),ashShade=material(0x897d81,.12,.17),
    sable=material(0x282433,.21,.14),umberSkin=material(0xbe7653,.08,.23);
  function headsmanMask(m){
    m.loft([[-11,6,6],[-1,6.6,6.6,umberSkin],[6,7,8,umberSkin]],10);
    // Silver hair, fastened above the mask with a blood-red iron clasp.
    m.loft([[-3,6,7,null,-3],[3,10.6,12,ashShade,-1],[12,12,13,plaitAsh,-1],
      [19,10.5,11,plaitAsh,-1],[23,4,7,ashShade,-3],[25,0,0,ashShade,-3]],14);
    for(const s of [-1,1]){
      for(let j=0;j<4;j++){
        const d=j*2.7;
        fold(m,[[s*1.1,10-d*.5,17+d*.67,.38],[s*7,8-d*.59,17+d*.63,2.1],
          [s*(9.6-d*.52),-2,19+d*.56,2.55],[s*3,-11,19+d*.63,.86]],
          [[0,.82,.8],[s*.7,.6,.51],[s*.71,-.29,.79],[s*.51,-.89,.59]],j%2?plaitAsh:ashShade,wax);
      }
      fold(m,[[s*9,8.2,15,2.92],[s*11.83,6.69,8.52,2.18],[s*10.77,6.8,-1.7,2.4],
        [s*12.7,8.1,-13.1,.14]],[s*.51,.8,.2],plaitAsh,wax);
    }
    m.bead(0,-11,22,6.7,wine,8,7.8,9);
    m.rod([0,-11,21],[0,-15,24],7.28,oldGold,7.68,10);
    // A hard, unbroken black face against the hair. Narrow eye openings
    // are physically recessed between the brow and the angular jaw.
    m.loft([[-4.8,0,0,null,8.3],[-1,6.2,8.5,maskBlack,4.7],
      [6,10.2,11.9,maskBlack,1.31],[14,11.22,11.72,maskBlack,1.46],[16,8,9,maskBlack,1]],12);
    m.bead(0,13.2,14.4,1.7,oldGold,1.22,2.86,5);
    for(const s of [-1,1]){
      const p=(x,y,z)=>[s*x,y,z];
      const chin=p(0,13.71,-5.7),jaw=p(7.5,11.2,1.33),cheek=p(10.43,7.04,8.9);
      const up=p(0,15.46,6.9),bridge=p(0,15.92,10.3),brow=p(9.68,8.27,13);
      m.panel([up,cheek,jaw,chin],maskBlack);
      m.panel([bridge,brow,p(6.7,9.43,16.56),p(0,13.83,18.3)],funeral);
      m.panel([up,bridge,brow,cheek],black);
      m.rod(p(1.33,15.9,8.42),p(8.81,9.36,10.94),1.22,red,.27,5);
      m.rod(p(2.83,14.91,8.53),p(5.1,13.29,9.69),.69,ember,.38,4);
      m.rod(bridge,brow,.76,slate,1.28,4);
      m.rod(p(10,7.8,7.28),chin,.93,slate,.46,4);
      m.rod(p(10.41,7.63,10.93),p(11.9,-6,9),1.73,maskBlack,1.34);
      m.bead(s*10,8.5,10.6,1.63,oldGold);
      m.rod(p(11,4,7.12),p(11,4,.34),.83,oldGold,.57,4);
      m.bead(s*11,4,-1.3,1.31,ruby,1.67,3.54);
    }
    m.rod([0,15.86,10],[0,16.33,4],1.28,funeral,1.94,4);
    m.rod([0,16.33,4],[0,13.91,-5.74],1.94,funeral,.14,4);
  }
  function headsmanHair(head,torso,time,running,whip){
    const sway=sin(time*2.58)*2.8+running*sin(time*8.46)*4.7;
    const plume=part('headsman/tail',m=>{
      for(const s of [-1,1])for(let i=0;i<4;i++){
        const h=i*2.09;
        fold(m,[[s*1.1,0,0,2.69],[s*(4.73+h*.57),1-h*.4,9+h*.7,3.83],
          [s*(6.39+h*.38),2-h*.65,24+h*.52,3.96],[s*(5-h*.26),7-h*.97,42-h*.58,2.81],
          [s*(8-h*.4),11-h*.97,55-h*2.1,.11]],[s*.77,.68,0],i%2?ashShade:plaitAsh,plaitAsh);
      }
      m.loft([[0,4.6],[10,7.39,6.1,ashShade],[24,7.41,6.86,plaitAsh],[44,3.2,2,ashShade,4],[53,0,0,plaitAsh,7]],9);
    });
    const base=pos(head,0,-13,23);
    const end=pos(torso,sway+whip*7,-27-18*running-whip*10,16+running*14+cos(time*3.2)+whip*17);
    draw(plume,axes(base,sub(end,base),head[1]));
    if(head[2][1]>0)glimmer(pos(head,0,15,9),'#bc2608',9);
  }
  function executionerSuit(){
    const key='executioner';
    if(cache.has(key))return cache.get(key);
    const base=equipment('boss',{weapon:'verdict',twoHanded:true,shield:'none',cape:'#711125'});
    const suit={...base,key,order:key,helm:'mask',trim:oldGold};
    const piece=(id,fn)=>part('headsman/'+id,fn);
    suit.helmet=piece('mask',headsmanMask);
    suit.chest=piece('cuirass',m=>{
      m.loft([[-6,14,9],[1,15,10,funeral],[8,12.42,9,sable],[17,15.4,10.22,funeral],
        [24,19,12,slate],[29,19,10,slate],[33,11,8,sable],[34,7,7,funeral]],14);
      // The plackart overlaps a fitted cuirass, tapering to a laced waist.
      for(let i=0;i<3;i++){
        const z=4+i*3.86,w=13+i*.83,d=9.76+i*.62;
        m.loft([[z,w,d],[z+.88,w+.34,d+.34,oldGold],[z+4.32,w+1,d+.74,funeral]],12);
      }
      m.loft([[12,15,11],[16,17.4,13.1,slate],[22,19,15.3,sable,1],
        [26,19,14.3,slate,1],[29,18,11,sable],[33,11,9,funeral]],14);
      for(const s of [-1,1]){
        const p=(x,y,z)=>[s*x,y,z];
        const collar=p(14.86,10.78,30.47),peak=p(7.4,16.87,22.72);
        m.panel([p(0,16,19.5),p(2.65,15.8,26.8),peak,p(6.8,12.6,14.9)],funeral);
        m.panel([peak,p(2.65,15.8,26.8),collar,p(17,9,21)],sable);
        m.panel([peak,p(17,9,21),p(6.8,12.6,14.9)],slate);
        m.rod(p(0,13.65,13.19),peak,.71,oldGold,1.19,4);
        m.rod(peak,collar,1.13,oldGold,.55,4);
        m.rod(p(0,16,20.22),p(8.81,13.97,27),.72,ironHem,1.48,4);
        m.bead(s*12.12,12.83,28.76,1.44,oldGold);
      }
      m.loft([[27,17,14],[29,19,14.91,wine],[31,17,14.5,penance],[33,13,10.8,wine],[35.5,10,10,corded]],12);
      fold(m,[[-16,9,32,1.47],[-6,15,30.37,2.48],[6,15.1,31.43,2.11],[14,10.97,31,.74]],Y,corded,penance,.68);
      disc(m,0,14.62,25,4.8,maskBlack,oldGold);
      m.bead(0,19.31,25,1.62,scarlet,1.32,2.67,6);
      m.loft([[-2,16,11],[3.57,15.17,10.62,corded],[4.4,14.36,10,oldGold]],12);
      m.bead(0,11.4,1.18,4,oldGold,2.27,3.57,5);
    });
    suit.skirt=piece('tassets',m=>{
      m.loft([[-13,21.3,14],[-7,19.6,13.6,sable],[-3,16.9,12.86,slate],[1.84,14.37,11,funeral]],12);
      for(const s of [-1,1]){
        const p=(x,y,z)=>[s*x,y,z];
        m.panel([p(0,11.4,-1),p(7,11.48,-1),p(6,16,-24),p(0,18,-32)],s<0?wine:penance);
        m.rod(p(7,11.86,-1),p(6.05,16,-24),.83,oldGold,.57,4);
        for(let i=0;i<3;i++){
          const z=-2-i*5,x=13+i*2.65;
          const a=p(7+i,11.4+i,z),b=p(x+4,2,z),c=p(x+6,3,z-6.74),d=p(8+i,12.3+i,z-8);
          m.panel([a,b,c,d],i===1?slate:funeral);
          m.rod(c,d,1.05,oldGold,.83,4);
          m.bead(s*(11+i*1.6),10.75+i,z-3.54,1.32,ironHem);
        }
      }
      m.rod([0,14.52,-10],[0,18.8,-29],1.47,oldGold,.12,4);
    });
    suit.shoulder=piece('pauldron',m=>{
      m.loft([[-9,10,10],[-8,10.48,10.58,oldGold],[-3,10,10,slate],
        [-2,11.92,11.58,ironHem],[3,11.42,11.6,funeral],[8,7,8,slate],[10,0,0,funeral]],10);
      for(let j=0;j<7;j++){
        const a=tau*j/7;
        m.bead(11.47*cos(a),11.47*sin(a),-.2,1.32,oldGold);
      }
    });
    suit.sleeve=piece('arm',m=>{
      m.loft([[-1,5,5],[2,5.92,6,umberSkin],[9,7.63,7.69,umberSkin],[15,7.6,7.2,umberSkin],
        [18,6.37,6.13,skinDark],[21,5.42,5.36,umberSkin]],12);
      for(let j=0;j<3;j++)m.loft([[4+j*2,7+j*.32],[5.16+j*2,7.39+j*.37,7.47+j*.33,j===2?oldGold:corded]],9);
    });
    suit.bracer=piece('brace',m=>{
      m.loft([[-1,5],[3,6,6.14,funeral],[4.68,6.06,6.2,oldGold],
        [13,8,8,slate],[14.68,8.4,8.2,ironHem],[17.86,7,7,funeral],[22,6.11,6.58,corded]],9);
      m.rod([0,6.4,5],[0,8.39,13],.72,oldGold,1.68,5);
      m.bead(0,8.06,14,2.68,ruby,1.17,3.43,5);
    });
    suit.fist=piece('glove',m=>{
      m.bead(0,0,0,6.46,funeral,6.91,6.92,9);
      for(let i=-1;i<3;i++)m.rod([-4.4,4.6,2.09*i],[4.91,3.81,2.09*i],1.41,slate,1.29,5);
    });
    suit.shin=piece('greave',m=>{
      m.loft([[0,5.39],[5,6,6,funeral],[14,7.63,7.2,sable],[18,7.29,7.38,slate],
        [19,7.89,7.64,oldGold],[23,5.72,6,funeral]],12);
      m.bead(0,4.72,23,7.08,slate,5.52,7.64,9);
      m.rod([0,5.68,3],[0,8,17],.33,ironHem,1.8,4);
      m.rod([0,9.73,20],[0,8.7,30],1.07,oldGold,2.48,4);
    });
    cache.set(key,suit);
    return suit;
  }
  // The travelling seal. A split ember set in cold iron is repeated from
  // the first buckle to the visor, shield boss and both faces of the sword.
  const ferric={
    core:material(0x10121b,.19,.09),plate:material(0x222836,.43,.13),
    ridge:material(0x424957,.55,.13),edge:material(0x95a3af,.62,.2),
    oxide:material(0x985032,.34,.18),inlay:material(0xd38f55,.48,.21),
    coal:material(0xc5300a,.06,.77),fire:material(0xff5915,.1,1.19),
    shroud:material(0x241d2c,.09,.13),hem:material(0x622827,.21,.17)
  };
  function seal(m,y,z,r,side=1){
    const {core,plate,ridge,oxide,inlay,fire}=ferric;
    m.loft([[-.62*r,1.02*r],[0,r,r,ridge],[.12*r,.88*r,.88*r,oxide],
      [.17*r,.79*r,.79*r,inlay],[.2*r,.69*r,.69*r,core],
      [.28*r,.48*r,.48*r,fire],[.32*r,0,0,plate]],8,axes([0,y,z],mul(Y,side),X));
    m.bead(0,y+.34*r*side,z,r*.18,fire,r*.13,r*.8,4);
  }
  function ironPiece(m,name){
    const {core,plate,ridge,edge,oxide,inlay,coal,fire}=ferric;
    switch(name){
      case 'skirt':
        // Radii fall off toward the crotch. Keep both leg openings free
        // through a full stride and terminate the rolled edges at the hips.
        m.loft([[-10.6,0],[-9.5,4.6,8.2,core],[-8,7.4,10.8,ridge],
          [-4,15.4,11.9,plate],[0,16.3,11.6,plate],[3.5,14.4,10.4,ridge],
          [4,13.7,10,edge],[3.9,12.5,8,core]],12);
        swath(m,-.55,16.2,11.74,4.42,-.33,core,oxide,-.8);
        for(const s of [-1,1]){
          for(const d of [-1,1]){
            const out=[0,d,0];
            fold(m,[[s*3,d*10.4,-9,.58],[s*7,d*10.8,-6.8,1.5],
              [s*13,d*7.7,-3.7,1.38],[s*16.1,d*.1,-3,.41]],out,ridge,edge);
            fold(m,[[s*2,d*12.1,-1,.4],[s*8.6,d*10.48,-.5,.76],[s*14,d*6.38,1,.41]],out,coal,oxide);
            m.bead(s*10.8,d*8.8,.7,1.13,inlay,.94,1.19,5);
          }
          m.bead(s*15.65,.45,-.86,1.9,plate,4.3,4.67,7);
          fold(m,[[s*1.6,10,-8.6,.38],[s*3,11.86,-4,2.1],[s*5.7,10.94,1,.36]],Y,ridge,plate);
        }
        seal(m,13,.4,4.48);
        return;
      case 'thigh':
        m.loft([[-1,4.9,5.08],[2,5.72,5.87,skinMid],[7,6.7,7.25,skinMid],
          [14,7.74,8.33,skinMid],[20.7,7.5,7.78,skinMid],[23.36,5,6,skinDark]],12);
        fold(m,[[-2,5.08,1,.25],[-1.36,7.21,7,1.7],[.67,8.04,13,2.6],[2,7.57,18,.24]],Y,skinMid,skinMid,.23);
        return;
      case 'cuisses':
        m.loft([[0,5.7],[4,6.7,6.87,core],[10,7.3,8.1,core],[17,8,8.6,plate],[24,7,7,core]]);
        for(let i=0;i<3;i++){
          const z=4+i*4.9,r=7.6+i*.8;
          m.loft([[z,r,r+.7],[z+.68,r,r+.7,i===2?oxide:ridge],[z+5,r-.15,r,plate]],8,[O,X,Y,Z],-2,2);
        }
        fold(m,[[0,8.61,4,.1],[0,9.43,12,1.86],[0,9.23,17,1.5]],Y,ridge,core);
        return;
      case 'boot':
        m.loft([[-10,0,0,null,5],[-10,6,11.73,core,5],[-8.75,6.3,12.12,ridge,5],
          [-6,6.4,12.42,core,5],[-2,6,8.74,plate,2],[4,5.25,5.71,plate],[6,5.6,6.1,oxide]]);
        for(let i=0;i<3;i++){
          const y=7+i*3.47,z=-.35-i*1.94,w=5.81-i*.38;
          fold(m,[[-w,y-1,z-3,.6],[-3,y,z-1,2.14],[0,y+1,z,2.3],[3,y,z-1,2.14],[w,y-1,z-3,.6]],Z,ridge,plate);
        }
        m.rod([0,5,.3],[0,16,-5.7],.89,coal,.33,4);
        return;
      case 'shin':
        m.loft([[-1,4.7],[4.6,5.72,6.13,core],[6.3,6.24,6.54,oxide],[7,6,6,ridge],
          [15,7.14,7.55,plate],[17,7.3,7.52,ridge],[19,6,6,core],[24,5.7,6,core]]);
        fold(m,[[0,6,3,.32],[0,6.38,10,2.31],[0,7.6,16,3.8],[0,6,20,2]],Y,ridge,core);
        m.bead(0,5,22,6.93,plate,5.56,8.68,7);
        for(const s of [-1,1]){
          fold(m,[[0,9.32,19,.93],[s*4,9.28,23,1.12],[s*6,7,26,.1]],Y,oxide,inlay);
          m.rod([0,7.5,15],[s*4.5,5.6,18],.65,coal,.33,4);
        }
        m.bead(0,10.42,23,1.08,fire,.73,2.48,4);
        return;
      case 'chest':
        m.loft([[-3,12,9],[5,13,10.06,core],[13,15,11.1,plate],[21,19.5,13.35,plate],
          [27,19.4,13,plate],[31,16,11.6,ridge],[33,11.5,10,plate],[35.8,12.8,11.33,ridge],
          [36.46,12.82,11.4,inlay],[36.46,8,7,core]],12);
        for(const s of [-1,1]){
          for(let i=0;i<4;i++){
            const z=5+i*4.75,y=10.4+i*.99,x=14+i*1.46;
            fold(m,[[0,y,z,1.18],[s*7,y-.9,z+2,2.6],[s*(x-3),y-3.57,z+5.9,2.22],
              [s*x,1.9,z+7,.48]],Y,core,ridge,.65);
            m.rod([s*3,y+.61,z+1],[s*10,y-.98,z+4.5],.47,i%2?oxide:coal,.22,4);
          }
          fold(m,[[s*2,14,24,1.28],[s*9,12.24,28,2.94],[s*17,6.4,30,1.43]],Y,ridge,edge);
          fold(m,[[0,-11,11,.59],[s*11,-10.93,23,3.37],[s*17,-7,29,1.81]],[0,-1,0],ridge,core);
          fold(m,[[0,-13,22,.95],[s*7,-12.88,26,1.17],[s*15,-8.23,29,.27]],[0,-1,0],oxide,inlay);
        }
        fold(m,[[0,11,3,1.18],[0,14.16,19,3.57],[0,13.8,29,2.84],[0,11,34,.5]],Y,ridge,core);
        m.rod([0,11.65,4.6],[0,15.76,21],.28,fire,.94,5);
        seal(m,16,23,6.25);
        seal(m,-13.1,24,4.76,-1);
        return;
      case 'sleeve':
        m.loft([[0,4.86],[4,5.6,5.6,core],[4.4,6,6,oxide],[9.77,6.6,6.92,plate],
          [10.33,6.83,6.92,ridge],[15,7.4,7.4,core],[21,6,6,core]]);
        return;
      case 'pauldron':
        for(let i=0;i<3;i++){
          const z=-12+i*5.71,w=10.4+i*1.72;
          m.loft([[z,w-1,w-.97],[z+.8,w,w-.38,i===2?inlay:ridge],[z+5,w-1,w-1.6,plate],
            [z+8,w-5,w-4.9,ridge],[z+10,0,0,plate]],9);
        }
        for(const s of [-1,1]){
          fold(m,[[0,s*13.35,1,1.46],[0,s*10.9,7,3.31],[0,s*4.6,10,3.17],
            [0,s*2.7,14,.12]],[[0,s,0],[0,s,.6],[0,s,.83],Z],ridge,core);
          m.rod([0,s*14.14,2],[0,s*10.76,8],.85,fire,.24,4);
          for(const d of [-1,1]){
            m.rod([s*3,d*11.21,2.5],[s*8.86,d*8.49,5.89],.93,oxide,.51,4);
            m.bead(s*8.8,d*8.7,5.76,1.39,inlay);
          }
        }
        return;
      case 'bracer':
        m.loft([[0,4.64],[3,5.22,5.27,core],[4,5.72,5.79,inlay],[11,7,7,plate],
          [12,7.18,7.28,ridge],[16,5.21,5.32,core],[20,5.61,5.65,plate]]);
        m.bead(0,-2.61,19,6.42,plate,6.46,7.54);
        for(const s of [-1,1]){
          fold(m,[[0,s*5.8,2,.8],[0,s*6.8,10,3.7],[0,s*6.43,16,.21]],[0,s,0],ridge,core);
          m.rod([0,s*6.26,4],[0,s*8.43,11],.38,coal,.8,4);
        }
        return;
      case 'fist':
        m.loft([[-6.93,0],[-4.8,5.1,4.61,ridge],[-.5,5.74,5.7,core],[4,5,5.4,plate],
          [7,6.15,6.5,ridge],[8.46,6.31,6.74,oxide],[8.52,4,4,core],[6.62,0,0,core]]);
        m.bead(-4.6,2.1,1.16,2.89,plate,3.8,4.61,8);
        m.rod([-4.9,4.1,2.82],[-2.8,5.6,-1.23],1.45,ridge,.53,5);
        for(let i=-1.5;i<2;i++){
          const x=i*2.48;
          fold(m,[[x,4.66-i*i*.45,-5,1.03],[x,5.24-i*i*.45,-.36,1.38],
            [x,5.23-i*i*.45,3,1.22]],Y,ridge,plate,.91);
          m.bead(x,5.94-i*i*.45,.45,1.03,i===.5||i===-.5?fire:oxide,1,1.5,5);
        }
        return;
      case 'head':
        m.loft([[-6,0],[-4.47,8.19,10.5,core],[-2.2,9.5,12.8,ridge],[6.5,11,13,plate],
          [10,11.7,12.86,core],[15,11.4,12.82,plate],[21,9,10.4,plate],
          [23,5.81,7,plate],[24,0,0,ridge]],12);
        for(const s of [-1,1]){
          // Sloping brow and two deep cuts in a solid, bolted faceplate.
          fold(m,[[s*.21,14.8,9,.9],[s*5.46,12.73,10.94,1.9],[s*10.64,6.34,13,.89]],
            Y,oxide,ridge);
          m.rod([s*.98,14.38,7.59],[s*5.7,12.74,9],1.09,fire,.89,5);
          m.rod([s*5.7,12.74,9],[s*9.29,8,10.21],.89,coal,.19,4);
          fold(m,[[s*.72,12.7,-3,.46],[s*2.93,14.22,3.2,2.67],
            [s*8.23,10,7,3],[s*10.21,5,8,.28]],Y,ridge,plate);
          fold(m,[[s*9,6.53,7,1.18],[s*11.31,2,14,3.42],[s*11,-2.41,23,2.61],
            [s*12.41,-5.34,30,.19]],[s,.5,0],plate,ridge,.63);
          m.rod([s*10.7,5.7,11],[s*11.56,-2,25],.89,oxide,.52,5);
          m.bead(s*10.62,5.6,4.25,1.48,inlay);
          for(let i=0;i<2;i++)m.rod([s*(1.59+i*2.39),13-i,-2.73],
            [s*(2.61+i*2.32),14.7-i,4.74+i*.62],.54,core,.83,4);
        }
        fold(m,[[0,13,-4,.59],[0,15.31,6,1.39],[0,14.48,11,1.6],
          [0,12.6,17,3.53],[0,7,24,2.31],[0,-3,27,1.49],[0,-11.2,18,.39]],
          [Y,Y,Y,Y,[0,.82,.62],Z,[0,-1,.49]],ridge,core,.84);
        m.rod([0,14,-1],[0,16.45,7],.23,coal,.57,4);
        seal(m,14.81,16.85,3.17);
        return;
    }
  }
  function reliquary(m,spikes){
    const {core,plate,ridge,edge,oxide,inlay,coal,fire}=ferric;
    // The tall centre rib ends in the same angle as the helm's brow.
    for(const s of [-1,1]){
      const rim=[[0,6,27],[s*9,2,21],[s*18,0,23],[s*16,1,-2],[s*10,3,-17],[0,6,-31]];
      const inner=rim.map(([x,y,z])=>[.83*x,y+1,z*.87]);
      for(let i=1;i<rim.length;i++){
        m.panel([rim[i-1],rim[i],[0,8,2]],plate);
        m.panel([rim[i-1],rim[i],inner[i],inner[i-1]],ridge);
        m.rod(rim[i-1],rim[i],1.29,core,1.31,5);
        m.rod(inner[i-1],inner[i],.75,i%2?edge:inlay,.72,4);
        m.bead(...add(rim[i],Y,.82),1.48,oxide,1.38,1.66,5);
      }
      for(let i=0;i<3;i++){
        const z=15-8*i,x=s*(15-i*1.78);
        fold(m,[[0,8.52,z-10,2.4],[s*8,6.42,z-5,3],[x,3.8,z+1,.31]],Y,core,ridge,.65);
        m.rod([0,8.74,z-8],[x,4.27,z],.83,i===1?fire:coal,.37,4);
      }
      fold(m,[[s*6,7,9,1.75],[s*11,5.1,14,2.83],[s*17,2,22,.12]],Y,oxide,inlay);
    }
    fold(m,[[0,6.6,-29,.2],[0,8.8,-11,3.58],[0,9,5,4.5],[0,6.2,25,.5]],Y,ridge,edge);
    m.rod([0,8,-23],[0,11.3,-1],.19,fire,.86,4);
    m.rod([0,11.3,9],[0,7.44,23],.84,fire,.16,4);
    seal(m,11.7,4,9.12);
    if(!spikes)return;
    const tooth=(x,y,z,reach,dx,dz)=>{
      const axis=axes([x,y,z],[dx,reach,dz],X);
      m.loft([[-2,5],[0,5,5,ridge],[1,4.2,4.2,inlay],
        [4,3.7,3.7,core],[6,3,3,oxide],[reach,0,0,edge]],5,axis);
    };
    tooth(0,14,4,18+spikes*5,0,0);
    for(const side of [-1,1])for(let i=0;i<spikes;i++){
      const z=15-12*i;
      tooth(side*(12-i),5,z,12+spikes*3,side*9,(z-3)*.65);
    }
  }
  function sealBlade(m,rank=0){
    // Leave the pommel, grip and guard fixed. Extend only the forged edge.
    const extra=rank*24/(1.12*.955);
    const {core,plate,ridge,edge,oxide,inlay,coal,fire}=ferric;
    m.loft([[-16,0],[-13,3.86,3.86,ridge],[-9.5,4,4,oxide],
      [-8,2.67,2.67,ridge],[10,2.67,2.67,core],[13,5,4,inlay]]);
    for(let i=0;i<5;i++)band(m,-7+3.4*i,2.73,ridge,.94);
    bevel(m,[[12,-4,4],[22,-8.51,8.51],[30,-5.27,5.27],
      [34,-6.84,6.84],[68+extra,-5.1,5.1],[82+extra,-4.71,4.71],[95+extra,0,0]],plate,edge,1.78);
    for(const s of [-1,1]){
      m.rod([0,0,12],[s*13,0,8],4,oxide,2.79,6);
      m.rod([s*13,0,8],[s*18.6,0,15],2.91,ridge,.08,4);
      const n=[0,s,0];
      fold(m,[[0,1.78*s,19,4.76],[0,1.78*s,29,2.63],[0,1.78*s,70+extra,2.1],
        [0,1.78*s,86+extra,.15]],n,ridge,core);
      fold(m,[[0,4*s,19,1],[0,3.12*s,30,1.14],[0,2.88*s,53+extra,.81],[0,2.77*s,75+extra,.09]],n,fire,coal);
      for(const d of [-1,1]){
        fold(m,[[d*3,3*s,12,2.72],[d*9,2.9*s,10,1.9],[d*14,2.88*s,8,.37]],n,core,ridge);
        fold(m,[[d*3,3*s,14,2.3],[d*8,2*s,20,2.2],[d*11,0,26,.1]],n,oxide,inlay);
        for(let i=0;i<3;i++)m.rod([0,s*3,32+i*5],[3.3*d,s*1.96,34+i*5],.53,coal,.33,4);
        for(let i=0;i<rank;i++){
          const z=55+i*21;
          m.rod([d*4.2,s*2,z],[0,3.7*s,z+7],.78,fire,.46,4);
          m.rod([0,s*3.7,z+7],[d*4.2,2*s,z+12],.67,coal,.27,4);
        }
      }
      seal(m,4.13*s,14.6,6.05,s);
    }
  }
  function shroudClasp(m){
    const {core,ridge,oxide,inlay}=ferric;
    for(const s of [-1,1]){
      fold(m,[[s*17,-7,31,2.2],[s*11,-12.86,27,3.7],[0,-14.92,21,3.4],
        [s*2,-16,10,.1]],[0,-1,0],core,ridge,.71);
      m.rod([s*16,-9.6,31],[0,-17.5,21],.95,oxide,.72,4);
      for(let i=0;i<3;i++)m.bead(s*(11-3*i),-15+i*1.27,28-i*2.39,1.22,inlay);
    }
    seal(m,-17.8,22,6.4,-1);
  }
  const sealStyles={legs:'ironBriefs',boots:'ironBoots',helm:'ironHelm',
    chest:'ironChest',arms:'ironArms',gloves:'ironGloves'};
  // Prison uniforms. Tailor the panels in bone coordinates so hems, folds
  // and rivets stay fixed to the wearer even in a detached limb or a turn.
  const watchIron=material(0x75818b,.66,.08),blued=material(0x3f495a,.62,.08),
    oxhide=material(0x59322b,.135,.09),buff=material(0xbf8047,.24,.14),
    madder=material(0xa43927,.055,.14),wineWool=material(0x5c1f23,.045,.09),
    moss=material(0x666346,.04,.16),fern=material(0x42422f,.045,.13),
    hessian=material(0xc1aa80,.05,.22),stubble=material(0x4a3830,.06,.12);
  function watchHead(m,kind,main,trim){
    const brute=kind==='brute',bow=kind==='archer',darkHelm=main===dark;
    const plate=main===iron?watchIron:main,edge=darkHelm?brass:steelLight;
    const p=(s,x,y,z)=>[x*s,y,z];
    // Faces below an open kettle hat or hood. The brow sits well inside the
    // opening. Shadow, cheek and nose have their own planes in profile.
    if(!brute){
      m.loft([[-6,6,6],[1,6,6,skinDark],[2,5.7,6,skinDark,4.4],
        [6,8.5,8.8,olive,2.4],[9,8.6,9,olive,1.4],[14,8.5,10,olive,.3],[18,0,0,umber]],12);
      for(const s of [-1,1]){
        m.panel([p(s,1.25,10.42,9.45),p(s,7.1,7.99,10.84),p(s,5.62,9.24,7.49),p(s,2.8,10.47,7.89)],umber);
        m.panel([p(s,1.8,10.55,8.65),p(s,4.3,9.96,9.27),p(s,6.1,9.15,9.41),p(s,4.1,10.18,8.14)],sclera);
        m.bead(3.96*s,10.16,8.68,.78,lipLine,.39,.79,4);
        fold(m,[[s*.97,10.56,9.79,.74],[s*4.25,9.86,10.58,.99],[s*7,8.13,10.58,.28]],Y,walnut,stubble);
        m.panel([p(s,.07,13.23,5.52),p(s,1.9,11.4,5.84),p(s,.62,10.53,10.67)],s<0?warmSkin:skinMid);
        if(!bow){
          m.bead(8.13*s,3.8,7.1,1.7,skinDark,1.68,2.87,4);
          fold(m,[[s*8.15,4.81,10.6,1.38],[s*7,7.54,4.63,1.52],[s*4.7,9.12,.5,2.3],[s*.14,11.03,-1,2.71]],Y,stubble,walnut);
          fold(m,[[s*.08,11.67,4.37,.79],[s*2.7,10.91,4.1,1.23],[s*4.56,9.7,1.7,.26]],Y,walnut,auburn);
        }
      }
      if(!bow){
        m.loft([[-3.4,1.52,1.53,null,8.54],[.18,5.13,3.41,stubble,8.7],[2.5,4.84,2.82,walnut,8.7]],8);
        for(let i=-1;i<=1;i++)fold(m,[[i*2.5,11.25,1.7,1.41],[i*1.1,11.06,-3+i%2,.07]],Y,stubble,hairEdge);
      }
    }
    if(bow){
      // A folded wool hood with a trailing point, stitched brow and a wrap
      // gathered over the mouth. The scooped front leaves the eyes visible.
      m.loft([[-6,14.4,13],[-3,13,13,fern],[6,11.6,12,moss],[13,11.3,12,moss,-1],
        [19,10.2,12,moss,-3],[22,6,9,fern,-6],[23,1.7,2,moss,-11]],12,undefined,.81,tau-.81);
      m.loft([[15,1,1,null,-7],[17,10.88,13.71,moss,.14],[21,9.24,13.63,moss,-2],[23.36,5,7.61,moss,-6],[24.48,0,0,moss,-10]],10);
      fold(m,[[0,14.4,16,.47],[0,8.75,22.17,.54],[0,-9,24.49,.62],[0,-16,20.11,.57],[0,-13.3,1,.42]],
        [Y,Z,Z,[0,-1,0],[0,-1,0]],fern,leather,.4);
      for(const s of [-1,1]){
        const rim=[[0,14.86,16,1.29],[s*6,13.45,14.63,1.51],[s*9.18,10,10.16,2],[s*9.42,9.78,.6,2.11],[s*12.7,9.82,-4.4,2.6]];
        fold(m,rim,Y,fern,moss,.8);
        fold(m,rim.map(([x,y,z])=>[x,y+1.67,z,.48]),Y,buff,hessian);
        fold(m,[[s*1,-10,24,.21],[s*6,-15,19,1.92],[s*9.11,-9,12,1.03],[s*11.7,-8,-3,.29]],[0,-1,0],fern,moss);
        m.panel([[0,15,16],p(s,9.61,10.35,10.5),p(s,10.74,5,17),[0,9.4,21.87]],moss);
        m.panel([p(s,9.12,10.11,-3.3),p(s,9.6,10.06,10.42),p(s,10.74,5,17),p(s,11.91,2.1,-3)],moss);
        fold(m,[[s*9.71,10,9.34,.53],[s*11.41,5,6.51,1.15],[s*12.23,-4.1,1.6,.37]],[s,0,0],fern,moss,.65);
        for(let i=0;i<5;i++){
          const x=s*(i*.98+.3),z=16.78-.24*i;
          m.panel([[x,14.71,z],[x+.26*s,14.89,z+.44],[x+.5*s,14.71,z-.28]],hessian);
        }
      }
      m.loft([[-5,12,13],[-1.4,11.2,13.75,wineWool],[4.1,10.1,13,madder],[6.76,9.7,12.58,wineWool]],8,undefined,-1.34,1.34);
      fold(m,[[-9.26,9.1,1.87,.63],[0,13.8,3.89,1.61],[8.8,9.43,5.93,.44]],Y,wineWool,madder,.45);
      fold(m,[[-10.21,7.89,3.17,.65],[-1,14.12,.75,1.36],[8.88,10.71,-2.62,.49]],Y,madder,wineWool);
      return;
    }
    if(!brute){
      m.loft([[-5.7,10,11],[-3.8,10.5,11.92,edge],[4.5,10.79,11.54,blued],[13,10.9,11.72,plate]],10,undefined,1.06,tau-1.06);
      m.loft([[10,10.77,12],[11.79,15.46,16.9,dark],[12.72,15.61,16.98,edge],
        [14,10.86,11.67,plate],[15.9,10.6,11.65,darkHelm?madder:wineWool],[19,9.61,11,plate],
        [22.2,6.71,7.87,plate],[23.41,0,0,plate]],14);
      fold(m,[[0,16.81,12.58,1.7],[0,11.8,14.63,1.38],[0,11.48,18,1.32],[0,6.33,22.64,1.15],[0,0,23.71,1.26],
        [0,-8,21.98,1.46],[0,-12.07,15.2,1.79],[0,-16.46,12.42,1.3]],[Z,Y,Y,Z,Z,[0,-1,0],[0,-1,0],Z],edge,trim,.84);
      if(darkHelm)fold(m,[[0,13.8,4.52,1.65],[0,13.35,9.73,1.41],[0,14.82,12.19,1.97]],Y,steel,brass);
      for(const s of [-1,1]){
        if(darkHelm){
          m.panel([p(s,10.1,6,9),p(s,7,9,7.31),p(s,4.87,9.86,-1.7),p(s,8.4,7.25,-3.31)],plate);
          fold(m,[[s*7,9.09,7.31,.48],[s*4.87,10.13,-1.7,.63],[s*8.4,7.42,-3.31,.51]],Y,brass,iron);
        }
        m.bead(10.43*s,4.8,8.78,1.53,brass,1.5,1.8,5);
        fold(m,[[s*10.26,4.9,9,1.21],[s*9.3,6.09,2.1,1.18],[s*5.1,9.21,-2.4,.74]],[s,0,0],hide,leather);
        for(const z of [1,4,7])m.panel([[s*3,-11.74,z],[s*8,-8.2,z+1.28],[s*3,-11.88,z+1.5]],dark);
      }
      return;
    }
    // The axe carrier looks through the bars of a bolted iron muzzle.
    m.loft([[-6,9,11],[-3,11.6,12.6,plate],[.35,11.63,13.44,blued],[10,11,12,black],[14,11.9,12.9,plate],
      [20,9.46,10.84,plate],[22.46,4.48,6.21,plate],[23.7,0,0,blued]],12);
    m.loft([[.1,12,13],[7.38,12.32,13.4,plate],[8.46,12.7,13.5,blued],[10.35,12.4,13.74,plate]],
      10,undefined,.87,tau-.87);
    m.loft([[10,13,14],[12,13.4,14.7,edge],[13,13,14.4,plate]],12);
    m.loft([[-4.5,12,15],[-2.2,12.7,16,edge],[-1,12.3,15.43,dark]],12);
    for(const s of [-1,1]){
      fold(m,[[0,15.4,8.89,1.03],[s*7,12.6,10.66,1.48],[s*12.11,4.3,12,1.86]],Y,brass,plate);
      m.panel([p(s,1.18,13.21,7.02),p(s,5,12,6.41),p(s,7.7,10,8.17),p(s,4.61,12.45,8.17)],red);
      m.bead(s*11.69,3.67,10,2.13,steel,2.38,2.43);
      for(let j=1;j<=3;j++){
        const a=.31*j;
        m.rod(p(s,12*sin(a),15.65*cos(a),-2.6),p(s,11.9*sin(a),15.14*cos(a),j===3?10:4.71),1,plate,1.23,4);
      }
      const root=p(s,9,0,15),tip=p(s,15,-3,21);
      m.rod(root,tip,4.1,iron,3.18,7);
      m.rod(tip,p(s,18,-9,29.3),3.18,buff,.1,7);
      m.rod(root,p(s,11,-1,17),4.63,edge,4.5);
    }
    m.rod([0,16,-3],[0,15.32,10],1.27,steel,2.1,4);
    fold(m,[[0,14.42,12,1.38],[0,10.57,19,1.41],[0,0,23.83,1.71],[0,-10.61,19,1.41],[0,-14,11,1.6]],
      [Y,Y,Z,[0,-1,0],[0,-1,0]],brass,iron,.81);
  }
  function watchCoat(m,kind,main){
    const brute=kind==='brute',bow=kind==='archer';
    const plate=main===iron?watchIron:main,edge=brute?brass:steelLight;
    const leatherCoat=bow?oxhide:brute?indigo:wineWool;
    m.loft([[-5,12,8],[-1,14,9,hide],[6,13,9,leatherCoat],
      [20,brute?20:17,11.67,leatherCoat],[26,brute?20:18,11.45,leatherCoat],[31,14,10,leatherCoat],[32,8,7,leatherCoat]],10);
    if(bow){
      // Alternating quilt panels of a buff jack, cross-laced with a cord.
      for(let j=-4;j<4;j++){
        const a=tau*j/15,b=tau*(j+1)/15;
        const path=(t,r,d,z)=>[r*sin(t),d*cos(t),z];
        const dy=j%2?hide:leather;
        const panels=[[13.2,9.28,5,2.7],[15,11.41,12,3.21],[18.31,12.49,22,3.5],[17.31,11.28,29,3.44]];
        fold(m,panels.map(([r,d,z,w])=>[...path((a+b)*.5,r,d,z),w]),[sin(a),cos(a),0],dy,leather,.27);
        for(const z of [11,21,26]){
          const r=z===11?15.6:18.46,d=z===11?12:12.9;
          m.panel([path(a,r,d,z),path(a+.08,r,d,z+1.23),path(a+.16,r,d,z-.19),path(a+.08,r,d,z-.92)],buff);
        }
      }
      for(const s of [-1,1]){
        fold(m,[[s*12.98,7.99,29,2.29],[s*7,12.6,22,1.08],[s*1.24,13.13,18,1.62],[s*1.62,10.8,5,.83]],Y,hide,buff);
        for(const z of [9,13,17]){
          const y=10.6+z*.17;
          m.rod([s*2.35,y,z],[-s*2.44,y+.37,z+2.6],.42,hessian,.37,4);
        }
      }
      m.loft([[25,15,12],[28.24,16,13.1,fern],[31.2,15,13,moss],[34,10,11,fern]],12);
      fold(m,[[-12,8,30,1.49],[0,13.94,28.96,2.11],[12,8,27.88,1.12]],Y,moss,fern);
    }else if(brute){
      // A black brigandine. Brass studs sit on the individual lames.
      for(let row=0;row<4;row++){
        const z=5.1+row*5.82,w=15.16+1.88*row,d=10.86+1.03*row;
        m.loft([[z,w,d],[z+1.1,w+.29,d+.23,row===2?edge:iron],[z+5.88,w+.58,d+.25,plate]],12);
        for(let i=-3;i<=3;i++){
          const a=i*.46,x=sin(a),y=cos(a);
          m.panel([[x*(w+1),y*(d+.82),z+1.91],[x*(w+1)-1,y*(d+.82),z+3.44],
            [x*(w+1),y*(d+.82),z+4.78],[x*(w+1)+1,y*(d+.82),z+3.44]],edge);
        }
      }
      for(const s of [-1,1]){
        fold(m,[[s*14.19,7.61,30,3.22],[s*10.67,12.78,22.07,2.77],[s*6.32,12.87,14.22,2.35],[0,11.57,5,2.39]],Y,oxhide,leather,.43);
        m.rod([s*6.8,14.41,21.32],[s*12.93,12.61,19.41],.86,brass,.94,4);
        m.rod([s*4.86,14.41,18.3],[s*11.23,12.99,16.33],.86,brass,.94,4);
        m.panel([[0,15,26],[s*6,14.86,28],[s*4.6,15,21],[0,15.44,15.12]],iron);
        m.panel([[0,15.44,25],[s*3.71,15.13,26.7],[s*3.47,15.44,21],[0,15.93,18.13]],wineWool);
      }
      m.bead(0,16.2,23.5,2.34,brass,.7,2.46,6);
      m.loft([[27.36,20.56,14],[30.13,20.11,14.97,iron],[32.31,16,13,plate],[33,13.94,13,edge],[34,12,12,oxhide]],12);
    }else{
      // Fluted plate with an embossed prison key. Keep strong vertical
      // ridges readable at the default isometric projection.
      m.loft([[6.1,12,9.9],[8,14,10.57,edge],[12.4,14.5,10.8,blued],
        [13.52,15.14,11.36,iron],[15.27,15,11.74,blued],[22.75,18.8,13.85,plate],
        [28.2,19.46,12.31,plate],[30.1,16.73,11.92,blued],[31.69,9.8,10.08,blued]],12);
      for(const s of [-1,1]){
        for(let j=1;j<=3;j++){
          const a=.317*j;
          fold(m,[[s*2.04*j,11.41-.34*j,10,.21],[s*13.8*sin(a),12.32*cos(.7*a),16.7,.74],
            [s*19.2*sin(a),13.58*cos(a),23.31,.87],[s*18.72*sin(a),12.21*cos(a),28.3,.09]],[s*sin(a),cos(a),0],blued,steelLight,.63);
        }
        m.rod([s*2.9,14.51,25],[s*12.67,10,28.48],.97,brass,.64,5);
        m.bead(11.13*s,10.77,27.91,1.54,brass,.8,1.66,5);
        m.panel([[0,14.29,27],[s*5.56,13.66,24.26],[s*4,13.65,18.3],[0,13.15,13.62]],wineWool);
        fold(m,[[0,14.62,27,.56],[s*5.51,13.99,24,.61],[s*3.87,13.83,18.43,.57],[0,13.26,13.49,.18]],Y,iron,brass);
      }
      m.bead(0,14.56,23.38,2.6,gilt,.65,2.27);
      m.bead(0,15.28,23.38,1.17,wineWool,.22,1.03);
      m.rod([0,14.13,16.57],[0,14.71,21.84],.68,brass,.84,4);
      m.rod([0,14.13,17.41],[2.12,14.13,17.41],.62,gilt,.87,4);
      m.loft([[27,12,11],[30.87,14.71,12.8,wineWool],[33.4,12.16,11.65,madder],[34.8,10.5,10.3,wineWool]],10);
    }
    // A broad belt, an offset purse and a ring of keys on the sword side.
    m.loft([[-1.42,14,10.14],[-.56,15,11.46,buff],[4.67,15.36,11.54,oxhide],[5.49,14.91,11.34,leather]],12);
    for(const s of [-1,1]){
      m.rod([-4,11.94,2+s*2.57],[4,11.94,2+s*2.57],.66,brass,.69,4);
      m.rod([s*3.6,11.94,-.44],[s*3.6,11.94,4.52],.72,brass,.74,4);
    }
    m.rod([-3.64,12.4,1.86],[1.82,12.4,1.86],.51,edge,.57,4);
    m.loft([[-6,3.67,2.13,null,7.13,-13.6],[-4.31,4.79,4.17,hide,7.41,-13.56],
      [1.71,4.27,3.71,leather,7.79,-13.73],[4,3.19,3.21,hide,7.13,-13.41]],6);
    m.panel([[-18,10.71,3.73],[-9.14,11.81,3.73],[-13.65,12.43,-1.47]],buff);
    m.bead(-13.65,12.31,-.48,.93,brass,.82,1,4);
    if(kind==='guard'){
      for(let i=0;i<8;i++){
        const q=t=>[12.64+2.68*cos(t),10.63,-1+2.68*sin(t)];
        m.rod(q(i*PI*.25),q((i+1)*PI*.25),.52,brass,.52,3);
      }
      for(let i=0;i<3;i++){
        const x=10.57+i*2.08,z=-11.22-i%2*2.23;
        m.rod([x,10.88,-1.9],[x+i,11.37,z],.61,steelLight,.74,4);
        m.rod([x+i,11.37,z+1.1],[x+i-1.6,11.37,z+1.1],.71,steelLight,.96,4);
      }
    }
  }
  function watchLoft(rows,n=8,frame,start,stop){
    const sides=n<=4?n:n<=7?4:n<=10?6:8;
    Mesh.prototype.loft.call(this,rows,sides,frame,start,stop);
  }
  function watchPart(m,name,kind,main,trim){
    const brute=kind==='brute',bow=kind==='archer';
    const plate=main===iron?watchIron:main,edge=main===gold?gold:brute?brass:steelLight;
    const wool=bow?fern:brute?indigo:wineWool,seam=bow?moss:brute?blued:madder;
    switch(name){
      case 'head':return watchHead(m,kind,main,trim);
      case 'chest':return watchCoat(m,kind,main);
      case 'skirt':{
        const len=bow?19:brute?18:14;
        m.loft([[-len,19,12],[-len+1.6,18.86,12.41,seam],[-6,16,11,wool],[1,14,9,oxhide]],12);
        for(let i=0;i<12;i++){
          const a=tau*i/12,x=sin(a),y=cos(a);
          fold(m,[[14*x,10*y,0,.2],[17.31*x,11.42*y,-8,2.1],[19.71*x,13.4*y,-len-i%2*1.6,2.99]],[x,y,0],wool,seam,.26);
        }
        if(bow)return;
        for(const s of [-1,1]){
          const a=brute?15:13;
          for(let j=0;j<3;j++){
            const x=a+1.48*j,y=8.12+.78*j,z=-5.4*j;
            m.panel([[x*s,y,z],[(x+1.44)*s,y+.83,z-5.3],[6.4*s,13.74,z-3.54],[6.4*s,11.87,z+1.67]],j%2?blued:plate);
            fold(m,[[(x+1.7)*s,y+.83,z-5.3,.52],[6.4*s,13.87,z-3.54,.56]],Y,edge,iron);
          }
          m.panel([[0,11.7,1.3],[s*7,11,1.41],[s*6,14,-len-3],[0,14.62,-len-8]],wineWool);
          fold(m,[[s*6.37,11.66,.3,.62],[s*5.73,14.25,-len-3,.71],[0,14.7,-len-8,.74]],Y,brass,buff,.64);
        }
        fold(m,[[0,11.75,0,.54],[0,13.97,-len+1,2.67],[0,14.73,-len-6,.03]],Y,madder,wineWool);
        return;
      }
      case 'pauldron':{
        if(bow){
          m.loft([[-7.7,7.36,8.17],[-6.3,7.73,8.21,leather],[-4.3,8.17,8.57,moss],[-1.3,8.83,8.84,fern],
            [2.91,8.37,8.54,moss],[6.12,5.86,6.12,fern],[7.74,0,0,moss]],10);
          for(let i=0;i<8;i++){
            const a=tau*i/8,x=sin(a),y=cos(a);
            fold(m,[[0,0,7.97,.41],[x*7,y*7,5.26,1.11],[x*8.94,y*8.94,1.23,.81],[x*8.44,y*8.44,-5.7,.26]],[x,y,.33],moss,fern,.52);
          }
          return;
        }
        const w=brute?13.5:10,h=brute?10:7;
        m.loft([[-11,w,w*.89],[-10,w,w*.91,edge],[-6,w-1,w*.86,blued],
          [-5.47,w+1,w,iron],[-1.43,w,w-.58,plate],[-.54,w+1.52,w+1.21,edge],
          [1.32,w+1.41,w+1.2,plate],[h*.76,w*.78,w*.73,plate],[h+1.43,0,0,plate]],10);
        for(let j=0;j<8;j++){
          const a=tau*j/8,x=sin(a),y=cos(a);
          fold(m,[[0,0,h+1.69,.06],[x*w*.84,y*w*.8,h*.74,1.03],[x*(w+1.56),y*(w+1.41),.75,.41]],
            [x,y,.36],blued,edge,.49);
          m.bead(x*(w+1.17),y*(w+1.17),.88,1.02,brass,1.07,1.25,4);
        }
        if(brute)for(let j=-1;j<2;j++){
          const root=[0,j*7,7];
          m.rod(root,[0,j*8,10.44],3.54,brass,3.18,5);
          m.rod([0,j*8,10.44],[0,j*13,20-abs(j)*3],3.21,steel,.14,5);
        }
        return;
      }
      case 'sleeve':
      case 'thigh':{
        const r=(name==='sleeve'?5.64:6.62)+(brute?.46:0);
        m.loft([[0,r*.81],[2,r,r,wool],[6,r+.37,r+.32,seam],[7,r+.22,r+.24,wool],
          [9,r+.87,r+.76,seam],[15,r+1.21,r+1.26,wool],[21,r+.37,r+.46,wool],[24,r,r,wool]],7);
        for(const s of [-1,1]){
          fold(m,[[-r*.67,r*.78*s,7.5,.23],[0,(r+.71)*s,5.77,.94],[r*.77,r*.63*s,3.83,.24]],[0,s,0],wool,seam,.61);
          fold(m,[[-r*.82,r*.74*s,9.43,.17],[0,(r+1)*s,10.85,1.1],[r*.81,r*.73*s,11.76,.21]],[0,s,0],seam,wool,.48);
        }
        return;
      }
      case 'fist':
        m.bead(0,0,0,5.37,oxhide,5.87,6.34);
        m.bead(0,2.23,1.42,5.71,bow?hide:plate,3.82,5.44);
        for(let i=0;i<4;i++){
          const x=(i-1.5)*2.22;
          m.rod([x,4.91,2.84],[x,4.93,-3.3+abs(x)*.25],1.28,bow?leather:iron,1.11,4);
        }
        m.rod([4.34,2,2.7],[1.87,6.46,-.17],1.97,hide,1.61,4);
        return;
      case 'boot':
        m.loft([[-10,0,0,null,4],[-10,5.61,10.62,black,4],[-8.23,5.85,11.78,oxhide,4],
          [-6.83,5.89,11.57,hide,4],[-4.42,5.72,10.62,bow?hide:plate,4],[-2,5.12,8.21,hide,2],[5,4.91,5,oxhide]],8);
        fold(m,[[-5,4.3,-4,.64],[0,8.3,-2.14,1.27],[5,4.3,-4,.74]],Z,leather,buff,.33);
        return;
      case 'bracer':
      case 'shin':{
        const shin=name==='shin',r=shin?5.12:4.71,h=shin?17:13;
        const leatherBand=bow?leather:edge;
        m.loft([[0,r],[2,r+.36,r+.4,hide],[3.3,r+.62,r+.6,leatherBand],
          [7,r+1,r+1,bow?oxhide:blued],[h-1,r+1.71,r+1.63,bow?hide:plate],
          [h,r+1.91,r+1.96,leatherBand],[h+1,r+.91,r+.92,hide],[shin?24:20,r+.29,r+.34,wool]],8);
        for(const s of [-1,1]){
          fold(m,[[s*2.88,4.68,3.3,.46],[s*2.86,5.51,7.66,.64],[s*1.24,r+1.74,h-.46,.73]],Y,bow?leather:blued,leatherBand);
          fold(m,[[s*4.74,-2.74,3.2,.62],[s*5.14,-4.88,9,.84],[s*5.64,-3.35,h,.61]],[s,-.28,0],hide,leather);
        }
        if(shin){
          m.bead(0,4.71,22.07,6.23,bow?hide:plate,4.83,7.65,7);
          fold(m,[[0,8.03,16.33,.23],[0,9.72,22.84,1.8],[0,7.57,27.75,.44]],Y,bow?oxhide:blued,leatherBand,.68);
        }else m.bead(0,-2.32,18.77,5.21,bow?hide:plate);
      }
    }
  }
  function loadout(kind,gear={}) {
    if(tribunalWeapons[gear.order]&&kind!=='hero'&&kind!=='ally')return tribunalSuit(kind,gear.order);
    if(kind==='boss'&&gear.order==='executioner')return executionerSuit();
    if(templeColors[gear.order]&&kind!=='hero'&&kind!=='ally')return templeSuit(kind,gear);
    const watch=(kind==='guard'||kind==='brute'||kind==='archer')?(S>1.5?'inspect':'field'):null;
    const suit=equipment(kind,gear,watch);
    if(!gear.parts)return suit;
    const key=suit.key+'|'+JSON.stringify(gear.parts);
    if(cache.has(key))return cache.get(key);
    const dressed={...suit,key,left:{},right:{}};
    function resolve(name,slot) {
      const armor=gear.parts[slot];
      if(slot==='helmet'&&armor==='bare')return equipment(kind,{...gear,helm:'bare'})[name];
      return armorColors[armor]?equipment(kind,{...gear,armor},watch)[name]:suit[name];
    }
    for(const name of bodyParts)dressed[name]=resolve(name,name);
    if(suit.relic)dressed.left.relic=dressed.right.relic=suit.relic;
    for(const side of ['left','right']){
      for(const name of twinParts){
        const slot=side+name[0].toUpperCase()+name.slice(1);
        dressed[side][name]=resolve(name,slot);
      }
    }
    cache.set(key,dressed);
    return dressed;
  }
  function equipment(kind,gear,watch=false) {
    const base=outfits[kind]||outfits.hero;
    const {helm=base[0],weapon=base[1],shield=base[2],armor=base[3],cape=base[4],plume=base[5]}=gear;
    const backType=gear.back||(cape==='none'||kind==='archer'?'none':'cape');
    const twoHanded=!!gear.twoHanded&&!gear.gifts?.includes('tentacles');
    const offhandKey=gear.offhand&&gear.offhand!=='none'&&!twoHanded?gear.offhand:null;
    const style=gear.styles||{};
    const {spikes=0,bladeRank=0,feathers=0}=gear;
    const key=[kind,helm,weapon,shield,armor,cape,plume,backType,offhandKey,twoHanded,spikes,bladeRank,feathers,watch,JSON.stringify(style)].join(':');
    if(cache.has(key))return cache.get(key);
    const player=kind==='hero',ally=kind==='ally',enemy=!player&&!ally,heavy=kind==='boss'||kind==='brute';
    const [main,low,trim]=armorColors[armor]||armorColors.iron;
    const dye=cape&&cape[0]==='#'?cape:base[4];
    const cloth=material(parseInt(dye.slice(1),16),.069,.08);
    const suit={key,kind,helm,weapon,shield,armor,cloth,plume,player,ally,enemy,heavy,main,low,trim,watch};
    Object.assign(suit,{back:backType,offhandKey,twoHanded,spikes,bladeRank,feathers,shroud:style.back==='ironBack'});
    // A change to the weapon does not rebuild the whole wardrobe.
    const bare=armor==='bare'||armor==='rags';
    const piece=(name,make)=>{
      const slot=armorPosition[name],id=style[slot];
      // The briefs leave bare legs. The greaves grow with the boots and
      // the thigh plates hang from the cuirass, even on a mixed outfit.
      if(name==='shin'&&style.boots===sealStyles.boots)return part('seal/shin',m=>ironPiece(m,'shin'));
      if(id&&id===sealStyles[slot]){
        if(name==='shin')return part('skin/'+ally+'/shin',m=>barePart(m,name,ally));
        const shape=name==='thigh'&&style.chest===sealStyles.chest?'cuisses':name;
        return part('seal/'+shape,m=>ironPiece(m,shape));
      }
      if(name==='head'?helm==='bare':bare){
        return part('skin/'+ally+'/'+name,m=>barePart(m,name,ally));
      }
      if(ally&&armor==='leather'&&(!id||id==='hide'||id==='linen')&&linenParts[name]){
        return part('linen/'+name,linenParts[name]);
      }
      if(watch&&!id&&(name!=='head'||helm===base[0])){
        return part('watch/'+watch+'/'+kind+'/'+armor+'/'+name,m=>{
          // Small sprites keep the same folds and silhouette. Tessellate
          // unseen round surfaces less densely, once per cached attachment.
          if(watch==='field')m.loft=watchLoft;
          watchPart(m,name,kind,main,trim);
        });
      }
      const variant=name==='head'?[helm,plume,dye]:
        name==='skirt'?[dye]:['chest','pauldron'].includes(name)?[weapon==='bow']:[];
      return part(['body',kind,armor,name,id,...variant].join('/'),m=>{
        if(name==='head'&&id&&id!=='salet')return historicHead(m,id,ally,false);
        if(name==='chest'&&id&&id!=='gothic')return historicChest(m,id);
        if(id&&['boot','fist','bracer','pauldron'].includes(name)){
          return historicLimbs(m,name,id,main,trim);
        }
        make(m);
        if(name==='shin'&&armor==='mail')for(let i=0;i<7;i++){
          const z=i*2.45+2,r=6+i*.17;
          m.loft([[z,r,r],[z+.74,r+.18,r+.34,steelLight],[z+2.2,r,r,dark]],9);
        }
        if(name==='shin'&&armor==='lamellar')for(let i=-2;i<=2;i++){
          const a=i*.54,s=sin(a),c=cos(a);
          m.rod([6*s,6*c,3],[7*s,7*c,18],1.42,iron,1.74,4);
        }
      });
    };

    suit.relic=style.boots==='angelStep'||style.boots==='horsemen'?style.boots:null;
    suit.helmet=piece('head',m=>{
      if(helm==='hood') {
        const hood=ally?material(0x147782,.1,.16):cloth;
        m.loft([[-6,13,12],[-3,12,11,hood],[6,10,10,hood],[15,9,10,hood,1],[19,6,6,hood],[21,0,0,hood,-4]],10);
        m.panel([[-7,10,-3],[-7.5,10,9],[0,13,16],[7.5,10,9],[7,10,-3],[0,12,-5]],black);
        for(const s of [-1,1]) {
          m.rod([0,13,16],[s*7.5,10,10],1.3,hood,1.8);
          m.rod([s*7.5,10,10],[s*8.2,10,-4],1.8,hood,2.4);
          if(ally){
            m.rod([0,14.4,16],[s*7.9,11.2,10],.8,gilt,.68);
            m.rod([s*7.9,11.2,10],[s*8.6,11.7,-4],.68,gilt,.45);
            m.rod([s*5,12,8],[s*6,12,-5],1.3,hide,.45);
          }else{
            m.rod([.8*s,12.6,6],[s*4.4,11.9,6.6],.58,red,.76);
          }
        }
        m.loft([[-6,10,12],[-2,11,13,hood],[1,11,11,hood]],9);
      }else{
        m.loft([[-6,8,10],[-4,10,12,low],[1,10.5,12,main],[12,10.5,11,low],[17,8,9.3,main],[20,5,6,main],[21,0,0,main]],12);
        // Pointed visor plates, breathing slots and a separate brow.
        const slit=player?black:ally?ice:red;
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
      weave(m,armor);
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
    suit.offhand=part('shield/'+shield+'/'+style.off+'/'+spikes,m=>{
      if(style.off==='ironShield')reliquary(m,spikes);
      else if(style.off==='sunShield')sunShield(m);
      else buildShield(m,{shield,trim:brass,low:steel});
    });
    function held(type){
      if(type==='bow'&&style.main){
        return part('bow/'+style.main,m=>alternateBow(m,style.main));
      }
      if(type==='ironSword'&&bladeRank)return part('seal/blade/'+bladeRank,m=>sealBlade(m,bladeRank));
      const variant=enemy?'guard':ally?'ally':'hero';
      return part('weapon/'+variant+'/'+type,m=>buildWeapon(m,{
        weapon:type,enemy,trim:enemy?brass:gold,ally
      }));
    }
    suit.hand=held(weapon);
    suit.secondary=offhandKey?held(offhandKey):null;
    cache.set(key,suit);
    return suit;
  }
  function buildShield(m,{shield,trim,low}) {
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
  // Bend the outer limbs of each bow around its rigid handle. Reuse nine
  // shapes per model, keeping both the original mesh and the icon untouched.
  const bentBows=new WeakMap();
  function drawnBow(mesh,step){
    if(!step)return mesh;
    let poses=bentBows.get(mesh);
    if(!poses){poses=[];bentBows.set(mesh,poses);}
    if(poses[step])return poses[step];
    const v=mesh.v.slice(),amount=step/8;
    for(let i=0;i<v.length;i+=3){
      const u=sat((abs(v[i+2])-7)/32);
      v[i+1]-=amount*u*u*14;
      v[i+2]*=1-amount*u*.216;
    }
    return poses[step]={v,f:mesh.f,normals:mesh.normals};
  }
  // Weapon construction convention: hand at the origin, blade along local Z,
  // cutting edge along X. Long grips continue below zero for the second hand.
  const oak=material(0x8d542e,.08,.15),ash=material(0xc88c50,.12,.23);
  const flame=material(0xff4b09,.07,1.75),ember=material(0xffb021,.19,1.9);
  const holy=material(0xffed9b,.56,1.3),aether=material(0x75e7ff,.6,.8);
  const abyss=material(0x261232,.5,.18),hell=material(0xe438b0,.22,.9);
  const thrusts=new Set(['pike','trident','pitchfork','rapier','boarspear']);
  const chains=new Set(['flail','kisten']);
  const swordTypes=new Set(['sword','ironSword','broadsword','shashka','sabre','katana','claymore',
    'flamberge','falchion','yataghan','sickleSword','rapier','bastard','hellfire','angelLight']);
  const shaftTypes=new Set(['shovel','bardiche','halberd','pike','scythe','trident',
    'glaive','boarspear','pitchfork','naginata','lucerne']);
  function profileBlade(m,rows,metal=bladeMetal,edge=white,fuller=dark) {
    // Samples: distance from the grip, offset, half-width, depth.
    m.loft(rows.map(([z,x,r,d=1.72])=>[z,r,r?d:0,metal,0,x]),4);
    for(let i=1;i<rows.length;i++){
      const [z,x,r,d=1.72]=rows[i-1],[z1,x1,r1,d1=1.72]=rows[i];
      m.rod([x+r,0,z],[x1+r1,0,z1],.65,edge,r1?.65:.11,4);
      if(!r1||!fuller)continue;
      for(const s of [-1,1])m.rod([x,s*d,z],[x1,s*d1,z1],.56,fuller,.51,4);
    }
  }
  function facePlate(m,points,mid,metal,thick=3){
    for(let i=0;i<points.length;i++){
      const [x,z]=points[i],[xx,zz]=points[(i+1)%points.length];
      for(const s of [-1,1])m.panel([[x,0,z],[xx,0,zz],[mid[0],s*thick,mid[1]]],metal);
    }
  }
  function band(m,z,w=4,material=brass,h=2){
    m.loft([[z-h*.5,0],[z-h*.5,w,w,material],[z+h*.5,w,w,material],[z+h*.5,0,0,material]],8);
  }
  function woodHilt(m,start,stop,r=2.8,wood=oak,wrap=hide){
    m.rod([0,0,start],[0,0,stop],r,wood,r*.85,8);
    if(wrap)m.rod([0,0,max(start,-17)],[0,0,min(11,stop)],r+.3,wrap,r+.3,7);
    band(m,start,r+1.1,iron,3.65);
    band(m,stop,r+1.3,brass,3);
  }
  function quillons(m,w,raise,metal=gold) {
    m.bead(0,0,10,5.2,metal,4,5);
    for(const s of [-1,1]){
      const p=[s*w,0,10+raise];
      m.rod([0,0,10],p,2.55,metal,1.43);
      m.bead(...p,2.06,metal);
    }
  }
  function spikedBall(m,z,r,tip){
    m.bead(0,0,z,r,iron,r,r*1.15,11);
    for(let j=0;j<8;j++){
      const a=j*tau/8,v=[sin(a),cos(a),j%2?-.3:.3];
      m.rod(add([0,0,z],v,r*.55),add([0,0,z],v,r+tip),r*.35,silver,.12,5);
    }
    m.rod([0,0,z+r*.85],[0,0,z+r+tip],r*.37,silver,.05);
  }
  function toolMesh(m,weapon){
    switch(weapon){
      case 'unarmed':
      case 'none':return;
      case 'club':
        // An uneven, split length of hardwood, improvised as a weapon.
        m.loft([[-12,0],[-10,4.2,4.2,oak],[-7,3.3,3.1,ash],[11,3.1,3,oak],
          [28,5.4,5.3,oak,0,2],[42,7.8,7.4,oak,2,1],[51,8.7,8.1,ash,2,2],
          [55,7.9,7.8,oak,2,2],[56,0,0,ash,2,2]],9);
        for(let j=0;j<6;j++){
          const a=j*tau/6;
          m.rod([2+4*sin(a),4*cos(a),23],[2+8.2*sin(a),2+8*cos(a),54],.61,j%2?ash:hide,.9,4);
        }
        for(let i=0;i<9;i++){
          const a=i*tau/9,x=sin(a),y=cos(a);
          fold(m,[[1.87+x*4.92,y*4.83,23,.12],[1.8+x*6.63,1.07+y*6.42,34,1.15],
            [1.75+x*7.99,2+y*7.62,43,.72],[2+x*8.83,2+y*8.37,51,.19]],[x,y,0],hide,i%2?ash:oak);
        }
        m.rod([1.16,2,43],[1.56,2,46.4],8.64,umberCloth,8.81,12);
        m.rod([1.39,2,45.2],[1.67,2,46.4],8.83,pewter,8.87,12);
        m.rod([2,2,56.3],[7,1,55.6],.58,hide,.25,4);
        m.rod([2,2,56.3],[-1,5,55.8],.48,hide,.19,4);
        m.rod([3,2,32],[11,2,38],3.4,oak,2.45);
        m.rod([-.1,-1,43],[-8,-5,48],2.8,oak,1.45);
        for(let i=0;i<3;i++)band(m,-7+i*3,3.72,hide,2);
        return;
      case 'torch':
        woodHilt(m,-15,36,3.25,ash);
        m.loft([[24,3],[30,6,6,iron],[39,7,7,black],[42,0,0,flame]],9);
        for(let i=0;i<3;i++)band(m,31+i*3,6.5+i*.7,i===2?flame:hide,2);
        return;
      case 'morningstar':
        woodHilt(m,-14,44);
        band(m,35,5.3,iron,5);
        spikedBall(m,48,11.5,10);
        return;
      case 'cudgel':
        woodHilt(m,-18,43,3.6,ash);
        m.loft([[17,3.4],[31,7.4,7.4,oak],[49,10.4,10.4,ash],[57,9.6,9.6,oak],[59,0,0,ash]],9);
        band(m,32,8.3,iron,4);
        band(m,50,11,iron,5);
        band(m,56,10.3,brass,2.5);
        for(let i=0;i<7;i++)m.bead(9*sin(i*tau/7),9*cos(i*tau/7),43,2.45,silver);
        return;
      case 'flail':
      case 'kisten':
        woodHilt(m,weapon==='flail'?-30:-15,40,2.9);
        for(const z of [16,29,35,40])band(m,z,3.92,weapon==='flail'?brass:steel);
        m.bead(0,0,42,3.9,gold);
        return;
      case 'shovel':
        woodHilt(m,-34,48,3.18,ash);
        m.rod([0,0,-30],[0,0,-38],3.6,oak);
        m.rod([-9,0,-38],[9,0,-38],2.6,oak);
        facePlate(m,[[-13,42],[13,42],[12,62],[8,67],[0,71],[-8,67],[-12,62]],[0,55],steelLight);
        m.rod([0,0,42],[0,0,64],3.8,iron,.7);
        m.rod([-13,0,42],[13,0,42],1.35,iron);
        return;
      case 'bronzeAxe':
        woodHilt(m,-18,55,3.1,ash);
        facePlate(m,[[-4,46],[20,31],[24,46],[21,62],[-4,52]],[14,47],bronze);
        m.rod([20,0,31],[24,0,46],1,gilt);
        m.rod([24,0,46],[21,0,62],1,gilt);
        for(const z of [44,48,52])band(m,z,4,hide,3);
        return;
      case 'bardiche':
        woodHilt(m,-45,66,3.1);
        facePlate(m,[[0,23],[10,37],[8,55],[2,66],[14,92],[23,77],[27,57],[21,40],[8,24]],[16,56],steelLight);
        m.rod([14,0,92],[23,0,77],1.4,white,.7);
        m.rod([23,0,77],[27,0,57],.9,white,.75);
        m.rod([27,0,57],[21,0,40],.9,white,.75);
        for(const z of [22,64])band(m,z,4.66,copper,4.2);
        return;
      case 'halberd':
        woodHilt(m,-43,62,3.22);
        facePlate(m,[[0,52],[16,39],[24,51],[20,70],[0,64]],[12,55],steelLight);
        m.rod([0,0,60],[-17,0,53],5.3,steel,.12);
        profileBlade(m,[[61,0,3],[73,0,5.5],[98,0,0]]);
        m.rod([16,0,39],[24,0,51],.71,white);
        m.rod([24,0,51],[20,0,70],.71,white);
        band(m,61,5,gold,5);
        return;
      case 'pike':
        woodHilt(m,-53,85,2.9,ash);
        m.rod([0,0,57],[0,0,84],3.3,steel);
        profileBlade(m,[[83,0,3.8],[88,0,5.16],[116,0,0]]);
        m.panel([[0,0,78],[-19,1,68],[-12,1,82],[0,0,83]],ruby);
        return;
      case 'boarspear':
        woodHilt(m,-44,56,3.6,oak);
        profileBlade(m,[[55,0,3.5],[63,0,8.8],[73,0,7.6],[93,0,0]],silver);
        m.rod([-14,0,55],[14,0,55],2.33,steel);
        for(const s of [-1,1])m.rod([s*13,0,55],[s*15,0,62],2.25,steel,.24);
        return;
      case 'pitchfork':
      case 'trident': {
        const fork=weapon==='pitchfork',metal=fork?iron:gold;
        woodHilt(m,-44,53,2.95,fork?ash:dark);
        m.rod([-11,0,57],[11,0,57],2.45,metal);
        for(const s of [-1,0,1]){
          const a=[s*11,0,57],b=[s*14,0,64];
          m.rod(a,b,2.61,metal,2.12);
          m.rod(b,[s*14,0,87],2.04,metal,fork?.11:1.7);
          if(!fork){
            const z=s?91:100;
            facePlate(m,[[s*14-5,z-14],[s*14,z],[s*14+5,z-14],[s*14,z-11]],[14*s,z-9],gilt,1.45);
          }
        }
        m.rod([0,0,49],[0,0,59],4.15,metal,3.59);
        return;
      }
      case 'naginata':
        woodHilt(m,-50,51,2.78,dark);
        for(let i=0;i<6;i++)band(m,i*6+14,3,brass,1.4);
        band(m,49,7,gilt,2);
        profileBlade(m,[[51,0,3.6],[66,0,4],[80,-3,4.5],[91,-7,3],[99,-14,0]],silver,white,steel);
        return;
      case 'glaive':
        woodHilt(m,-49,49,3.14);
        for(const z of [34,39,44,49])band(m,z,4.31,copper);
        profileBlade(m,[[49,0,3],[52,4,8],[66,6,9],[79,5,8],[97,-4,0]]);
        m.rod([-1,0,60],[-12,0,52],3.6,steel,.08);
        return;
      case 'scythe':
        woodHilt(m,-42,72,2.96,ash);
        m.rod([0,0,24],[0,-13,24],2.78,oak);
        facePlate(m,[[-5,66],[3,80],[26,75],[45,65],[59,45],[44,56],[24,63]],[17,69],steelLight);
        m.rod([59,0,45],[44,0,56],.55,white,1.18);
        m.rod([44,0,56],[24,0,63],1.18,white,1.18);
        m.rod([24,0,63],[0,0,66],1.18,white,.45);
        band(m,68,5.1,iron,6);
        return;
      case 'lucerne':
      case 'warhammer': {
        const pole=weapon==='lucerne',z=pole?68:45;
        woodHilt(m,pole?-46:-21,z,3.2);
        m.rod([-5,0,z],[14,0,z],6.6,steel,6.9,8);
        m.rod([-4,0,z],[-21,0,z-6],6.9,steelLight,.18);
        if(pole){
          for(let i=-1;i<=1;i++)m.rod([12,0,z+i*5],[22,0,z+i*6],3,steelLight,.58);
          m.rod([0,0,z+3],[0,0,96],4.2,silver,.11);
        }else{
          m.rod([11,0,z],[21,0,z],10.7,silver,10.4,6);
          m.rod([14,0,z],[18,0,z],11.4,brass,11.4,6);
          m.bead(0,0,z+7,5,gold);
        }
        band(m,z-8,5.6,gilt,4.4);
        return;
      }
      default:return false;
    }
  }
  // Each cross section has a flat raised face and a pair of honed bevels,
  // letting the blade turn edge-on during an actual two-handed cut.
  function bevel(m,rows,core,honed,depth){
    let prev;
    for(const [z,left,right] of rows){
      const inset=min((right-left)*.29,3.83),d=left===right?0:depth;
      const strip=[[left,0,z],[left+inset,d,z],[right-inset,d,z],[right,0,z],
        [right-inset,-d,z],[left+inset,-d,z]].map(p=>m.point(p));
      if(prev)for(let i=0;i<6;i++){
        const j=(i+1)%6;
        m.quad(prev[i],prev[j],strip[j],strip[i],i===1||i===4?core:honed);
      }
      prev=strip;
    }
  }
  function longHilt(m,base,trim,jewel){
    m.loft([[-34,0],[-30,4.52,4.52,trim],[-26,4.28,4.28,base],[-23,3.13,3.13,trim],
      [10,3.07,3.07,base],[13,5.8,5.8,trim]],9);
    for(let i=0;i<9;i++)band(m,-22.2+i*3.48,3.19,i%3===0?trim:hide,1.04);
    for(const y of [-1,1])m.bead(0,y*3.76,-29,2.95,jewel,1.81,3.53,5);
  }
  function verdict(m){
    longHilt(m,corded,oldGold,scarlet);
    // An offset drop point, riveted spine and gold inlay echo the mask.
    // The recesses along the spine are cuts in the profile on both faces.
    const rows=[[11,-8,8],[18,-13,13],[25,-18,18],[35,-18,18],[39,-14,18]];
    for(let i=0;i<5;i++){
      const z=45+i*13;
      rows.push([z,-14,18],[z+2,-9,18],[z+6,-14,18]);
    }
    rows.push([112,-14,18],[121,-19,18],[133,-7,18],[147,16,16]);
    bevel(m,rows,funeral,ironHem,3.61);
    for(const s of [-1,1]){
      const p=(x,z)=>[x,s*3.82,z];
      m.rod(p(9,24),p(9,134),1.1,slate,.91,4);
      m.rod(p(10,25),p(10,133),.62,oldGold,.31,4);
      m.rod(p(0,39),p(0,99),1.72,sable,2.38,4);
      for(let j=0;j<5;j++){
        const z=46+13*j;
        m.rod(p(-3,z),p(4,z+5),.84,oldGold,.96,4);
        m.rod(p(4,z+5),p(-2,z+9),.94,j===2?scarlet:oldGold,.3,4);
      }
      m.bead(0,s*4,28,8.2,oldGold,1.74,9.42,8);
      m.bead(0,s*5.45,28,6.8,funeral,1.44,7.4,8);
      m.bead(0,s*6.6,28,2.58,scarlet,1.32,5.48,6);
      m.rod(p(-7,109),p(5,121),1.86,oldGold,.15,4);
      m.rod(p(-7,115),p(5,127),1.86,oldGold,.15,4);
      m.bead(0,s*4.12,12,10.12,slate,2.71,7.1,7);
      m.rod([0,0,13],[s*23,0,9],4.6,ironHem,3.11,5);
      m.rod([s*23,0,9],[s*28,0,14],4.12,oldGold,.36,5);
    }
  }
  function divineSword(m,shadow){
    longHilt(m,shadow?abyss:indigo,shadow?ruby:gilt,shadow?hell:aether);
    if(shadow){
      bevel(m,[[12,-8,8],[24,-10,10],[34,-8,8],[39,-15,14],[46,-10,11],[61,-9,8],
        [73,-10,10],[85,-7,7],[95,-8,8],[112,-5,4],[126,0,0]],abyss,hell,2.36);
    }else{
      bevel(m,[[12,-5,5],[27,-10.51,10.51],[38,-8.5,8.5],[84,-6.8,6.8],
        [104,-5,5],[128,0,0]],holy,bladeMetal,2.17);
    }
    for(const s of [-1,1]){
      if(shadow){
        m.rod([0,0,12],[s*17,0,16],5.83,obsidian,4.46,6);
        m.rod([s*17,0,16],[s*24,0,29],5.06,abyss,2.19,6);
        m.rod([s*24,0,29],[s*21,0,38],2.42,hell,.14,5);
        for(let i=0;i<3;i++){
          const z=16+i*19;
          m.rod([s*7,0,z],[s*(17-i),0,z+13],3.71,abyss,.12);
          m.rod([s*7,0,z+2],[s*(17-i),0,z+13],1.61,scarlet,.12);
        }
        m.rod([0,2.53*s,20],[0,2.53*s,114],1.66,scarlet,.16,4);
        for(let j=0;j<5;j++){
          const z=30+j*14;
          m.rod([0,2.79*s,z],[j%2?-6:6,2.66*s,z+9],1.33,hell,.15,4);
        }
      }else{
        m.rod([0,0,13],[s*24,0,19],4.78,gilt,1.73,6);
        for(let j=0;j<4;j++){
          const x=s*(6+4*j),z=18+j*1.52;
          facePlate(m,[[x-s*2,z-6],[x+s*4,z-4],[x+s*11,z+17-2*j],[x,z+4]],[x+s*2,z],j%2?white:holy,2.38);
        }
        m.rod([0,2.3*s,17],[0,2.3*s,114],2.17,veinGold,.12,4);
        for(let i=0;i<4;i++)for(const d of [-1,1]){
          const z=35+13*i;
          m.rod([0,s*2.39,z],[d*(7-i*.59),s*2.36,z+8],1.09,gilt,.16,4);
        }
      }
      m.bead(0,3.33*s,15,7.91,shadow?blood:gilt,3.41,9.37,7);
      m.bead(0,6.74*s,15,4.74,shadow?hell:aether,2.14,6.53,6);
      m.bead(0,8.25*s,15,1.75,shadow?abyss:white,1.1,4.33,5);
    }
  }
  function edgedWeapon(m,weapon) {
    if(weapon==='hellfire'||weapon==='angelLight')return divineSword(m,weapon==='hellfire');
    const long=['bastard','katana','flamberge','claymore'].includes(weapon);
    const hilt=long?-23:-13;
    woodHilt(m,hilt,10,2.34,hide,weapon==='yataghan'?bone:hide);
    m.bead(0,0,hilt,3.7,weapon==='katana'?dark:gold);
    switch(weapon){
      case 'broadsword':
        quillons(m,13,-3,brass);
        for(const side of [-1,1])m.rod([side*12,0,7],[side*6,0,-10],1.12,brass);
        profileBlade(m,[[11,0,6],[47,0,6],[64,0,5.3],[73,0,0]],steelLight,white,brass);
        return;
      case 'shashka':
        m.rod([0,0,hilt],[-6,0,hilt-4],3.6,brass,2.7);
        band(m,10,3.84,gilt,2.4);
        profileBlade(m,[[10,0,3.2],[35,0,3.7],[55,-5,3.9],[65,-9,3],[71,-15,0]],silver);
        return;
      case 'sabre':
        quillons(m,11,0,gilt);
        m.rod([11,0,10],[10,0,-7],1.63,brass);
        m.rod([10,0,-7],[0,0,hilt],1.63,brass);
        profileBlade(m,[[11,0,3.52],[33,-2,4.16],[49,-8,4.18],[60,-16,4.74],[70,-28,0]]);
        return;
      case 'yataghan':
        for(const s of [-1,1])m.rod([0,0,hilt],[s*6,0,hilt-6],3.6,bone,2.27);
        profileBlade(m,[[10,0,4],[27,-4,3.4],[43,-6,5.6],[55,-2,6],[65,8,0]],steelLight,white,bronze);
        return;
      case 'sickleSword':
        band(m,10,5,gold,3.2);
        profileBlade(m,[[10,0,3],[26,0,3.2],[32,8,6],[42,17,7.1],
          [55,18,7.4],[67,12,5.1],[78,0,0]],bronze,gilt,copper);
        return;
      case 'falchion':
        quillons(m,11,-4,brass);
        profileBlade(m,[[11,0,4.4],[34,1,5.4],[51,3,9.3],[58,2,6.2],[67,-6,0]],steelLight);
        return;
      case 'katana':
        for(let i=0;i<7;i++)band(m,-18+i*4,2.77,linen,1.1);
        band(m,10,8.2,brass,2.43);
        band(m,7,7.2,dark,1.75);
        profileBlade(m,[[11,0,3.6],[36,-.4,3.7],[60,-4,3.18],[74,-8,2.8],[81,-13,0]],silver,white,steel);
        return;
      case 'claymore':
        quillons(m,19,10,brass);
        for(const s of [-1,1])m.bead(s*19,0,20,3.9,gilt);
        profileBlade(m,[[11,0,5.8],[27,0,5.5],[75,0,3.7],[93,0,0]]);
        return;
      case 'flamberge': {
        quillons(m,18,-4,steelLight);
        for(const s of [-1,1])m.rod([0,0,26],[s*10,0,32],2.34,silver,.1);
        const waves=[[12,0,3],[27,0,4.4]];
        for(let j=1;j<=14;j++)waves.push([27+4*j,sin(j*1.4)*3.1,4.6-j*.07]);
        waves.push([93,0,0]);
        profileBlade(m,waves,bladeMetal,white,bronze);
        return;
      }
      case 'rapier':
        quillons(m,14,1,silver);
        m.loft([[-1,4],[4,9.5,9.5,brass],[8,7,7,gilt],[11,2,2,gold]],9);
        m.rod([11,0,11],[8,0,-7],1.1,brass);
        m.rod([8,0,-7],[0,0,-13],1.1,gilt);
        profileBlade(m,[[10,0,2.23],[53,0,1.43],[87,0,0]],silver,white,null);
        return;
      case 'bastard':
        quillons(m,14,3,steelLight);
        m.bead(0,4,10,2.54,ruby);
        profileBlade(m,[[11,0,5.2],[20,0,5.3],[54,0,4.26],[82,0,0]]);
        return;
    }
  }

  function buildWeapon(m,{weapon,enemy,trim,ally}) {
    if(weapon==='ironSword')return sealBlade(m);
    if(weapon==='verdict')return verdict(m);
    if(toolMesh(m,weapon)!==false)return;
    if(swordTypes.has(weapon)&&weapon!=='sword')return edgedWeapon(m,weapon);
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
        const blade=[[0,0,53],[12,0,56],[18,0,64],[23,0,53],[20,0,38],[12,0,28],[12,0,39],[0,0,42]];
        for(const s of [-1,1]){
          const center=[11,s*3,48];
          // Share the bevel boundary. Two coplanar faces flicker as the
          // axe swings, especially at the closer viewing angle.
          for(let j=0;j<blade.length;j++){
            const a=blade[j],b=blade[(j+1)%blade.length];
            if(j<2||j>=5){m.panel([center,a,b],iron);continue;}
            const u=lerp(a,center,.35),v=lerp(b,center,.35);
            m.panel([center,u,v],iron);
            m.panel([a,b,v,u],silver);
          }
          m.rod([0,s*2,48],[-15,0,51],5,iron,.2);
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
    const len=short?40:bow?53:e.shroud?82:74;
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
        const ragged=e.shroud?abs(i)*t*t*10:t===1?(j%3===0?8:j%2===1?3:0):0;
        const h=32-len*t*(1-streaming*.38)+ragged+t*t*(6*abs(i)+swish*4);
        const y=e.watch&&!t?-9.62+3.16*i*i:-10-9*t-len*t*streaming*.77*forward+wave+t*i*4-(e.watch?5.8:0);
        const q=m.point([w+trail,y,h]);
        row.push(q);
        if(!j||!prev)continue;
        let dye=t===.95&&!e.enemy?e.trim:e.cloth;
        if(e.watch){
          const rib=abs(j-8.5);
          if(rib===7.5||t===.95)dye=wineWool;
          else if(rib===6.5||t===.93)dye=madder;
          else if(t===.16&&rib<2)dye=brass;
        }
        if(e.shroud){
          const n=abs(j-8.5);
          if(t>.61&&n===4.5)continue;
          dye=t===.95?ferric.oxide:n===7.5?ferric.core:n===6.5||n===.5?ferric.hem:ferric.shroud;
        }
        m.quad(prev[j-1],prev[j],q,row[j-1],dye);
      }
      prev=row;
    }
    draw(m,torso);
    if(e.shroud){
      draw(part('shroud-clasp',shroudClasp),torso);
      if(torso[2][1]<-.23)glimmer(pos(torso,0,-18,22),'#c94106',10+sin(time*2.7));
    }
  }

  // Back attachments. Each wing has a live root pivot on the shoulder blade.
  // Overlapping black flight feathers and two shorter rows of coverts.
  // The vanes share a raised spine so glints travel as the wing turns.
  const ravenInk=material(0x080a13,.24,.13),ravenBlue=material(0x242940,.43,.15),
    ravenOil=material(0x483855,.53,.14),ravenShaft=material(0x68718b,.55,.16);
  function ravenMesh(m,s,n){
    const p=(x,z,d=0)=>[x*s,d,z];
    const wrist=p(42,25),elbow=p(17,17);
    m.rod(O,elbow,6.6,ravenInk,5.1,7);
    m.rod(elbow,wrist,5.3,ravenBlue,3.8,7);
    for(let i=0;i<11;i++){
      const u=i/10,t=.18+u*1.52;
      const endX=5+(69+8*n)*sin(t)*(.68+.32*u);
      const endZ=-48+72*u*u+7*u+(i%2?3:0);
      for(let j=0;j<3;j++){
        const d=1.6*j+u*3,tipX=5+38*u+(endX-5-38*u)*[1,.67,.39][j];
        const from=p(3+u*37,2+u*(31-7*u),d+.4*j);
        const tip=p(tipX,from[2]+(endZ-from[2])*[1,.68,.39][j],d-12+j*4);
        const w=unit(cross(sub(tip,from),Y)),half=7.6-j*.68;
        const bend=add(lerp(from,tip,.45),w,2.1*s);
        const quill=add(bend,Y,2.5);
        // Uneven barbs at the end of each feather leave a serrated contour.
        for(const v of [-1,1]){
          const shoulder=add(bend,w,v*half),notch=add(lerp(bend,tip,.55),w,v*half*.57);
          const shade=v===s?(j===2&&i%2?ravenOil:ravenBlue):ravenInk;
          m.panel([from,shoulder,quill],shade);
          m.panel([quill,shoulder,notch,tip],shade);
          if(!j&&v===s)m.rod(shoulder,notch,.59,ravenShaft,.12,4);
        }
        m.rod(quill,tip,j===2?.76:.51,j===2?ravenOil:ravenBlue,.06,4);
      }
    }
    for(let i=0;i<5;i++){
      const q=p(5+8*i,7+i*(7.5-.55*i),4);
      m.rod(add(q,Z,-4),add(q,[s*8,0,4]),3.4,ravenBlue,1.58,5);
      if(i<n)m.rod(q,add(q,[s*7,.3,3]),.96,ferric.fire,.23,4);
    }
  }
  function ravenWings(e,torso,time,running,duck,guard){
    draw(part('shroud-clasp',shroudClasp),torso);
    const open=guard?ease(guard/.28):0;
    for(const s of [-1,1]){
      const root=pos(torso,s*9,-11,22);
      const tilt=-.36+sin(time*2.7+.13*s)*.08+.3*running+.69*open;
      const sweep=.72+.34*running+.58*duck-.61*open;
      const edge=unit(add(torso[1],torso[2],-s*sweep));
      const axis=add(mul(torso[3],cos(tilt)),edge,-s*sin(tilt));
      const frame=axes(root,axis,edge);
      draw(part('raven/'+s+'/'+e.feathers,m=>ravenMesh(m,s,e.feathers)),frame);
      if(open)glimmer(pos(frame,31*s,2,18),'#c57747',25*open);
    }
  }
  function wingMesh(m,side,demon) {
    const point=(x,y,z)=>[x*side,y,z];
    if(demon){
      const shoulder=point(0,0,0),wrist=point(27,-12,29),elbow=point(14,-3,22);
      m.rod(shoulder,elbow,4.9,abyss,4.1);
      m.rod(elbow,wrist,4.3,ruby,2.8);
      m.rod(wrist,point(29,-12,40),3.42,bone,.12);
      const tips=[point(70,-26,5),point(57,-29,-20),point(39,-22,-35),
        point(21,-18,-39),point(2,-8,-22)];
      for(let j=0;j<tips.length;j++){
        const cur=tips[j],next=tips[(j+1)%tips.length];
        const mid=add(lerp(cur,next,.49),Z,11);
        if(j<tips.length-1){
          m.panel([wrist,cur,mid],wine);
          m.panel([wrist,mid,next],j%2?ruby:lacquer);
        }else m.panel([wrist,cur,shoulder],wine);
        m.rod(wrist,cur,3.1,abyss,.59);
        m.rod(cur,add(cur,[side*3,-2,-5]),1.52,bone,.18);
      }
      return;
    }
    m.rod(point(0,0,0),point(22,-9,26),5.2,gold,4.3);
    m.rod(point(22,-9,26),point(50,-15,34),4.24,gilt,1.25);
    for(let tier=0;tier<2;tier++)for(let i=0;i<10;i++){
      const t=i/9, a=t*1.58;
      const root=point(5+t*33,-4-9*t+tier*3,3+t*27);
      const tip=point(12+(tier?46:62)*sin(a),-22+4*t+tier*7,
        -42+81*t+(tier?17*(1-t):0));
      const mid=lerp(root,tip,.58);
      const d=unit(cross(sub(tip,root),Y));
      const left=add(mid,d,6.7),right=add(mid,d,-6.6),ridge=add(mid,Y,2.92);
      m.panel([root,left,tip,ridge],i%2?bone:white);
      m.panel([root,ridge,tip,right],i%2?white:silver);
      m.rod(root,tip,1.13,tier?gilt:bone,.29,4);
    }
  }
  function familiarMesh(m,demon){
    const dress=demon?abyss:bone;
    m.loft([[-13,5],[-9,6,5,dress],[-2,4,4,dress],[3,5.6,5.3,dress],[7,3,3,gold]],8);
    m.bead(0,0,11,7.1,demon?ruby:skin,6.7,8.7,9);
    m.bead(0,-1,15,7.4,demon?abyss:gilt,6.9,6.2,9);
    for(const s of [-1,1]){
      m.rod([s*4,0,3],[s*10,3,-3],2.4,dress,1.85);
      m.bead(s*2.6,6.2,11,1.4,demon?flame:aether);
      if(demon)m.rod([s*4,0,14],[s*10,-.5,24],2.9,bone,.27);
      m.rod([s*3,0,-11],[s*4,0,-17],1.87,dress,.7);
    }
    if(demon){
      m.rod([0,-4,-9],[9,-7,-22],1.45,ruby,.9);
      m.rod([9,-7,-22],[17,-10,-15],.91,ruby,.79);
      m.rod([17,-10,-15],[13,-10,-10],2.39,red,.25);
    }else{
      for(let i=0;i<12;i++){
        const a=tau*i/12,b=tau*(i+1)/12;
        m.rod([10*sin(a),10*cos(a),23],[10*sin(b),10*cos(b),23],1.2,holy,1.2,4);
      }
    }
  }
  const lightPoints=[];
  function glimmer(p,color,r){
    lightPoints.push([p[0],p[1]*tilt-p[2]*rise,color,r]);
  }
  function backPiece(e,torso,time,running=0,duck=0,twist=0,travel=Y,headroom=false,golden=0,guard=0){
    const type=e.back;
    const hasWings=type==='angelWings'||type==='demonWings';
    if(golden&&!hasWings){
      for(const s of [-1,1]){
        const sweep=sin(time*2.83)*.18+running*.21;
        const base=pos(torso,s*9,-13,22);
        const axis=add(torso[1],torso[2],-s*sweep);
        const frame=axes(base,add(torso[3],torso[1],s*sweep*.39),axis);
        const extent=.25+golden*.125;
        const fan=sized(frame,extent);
        draw(part('quills/'+s+'/'+golden,m=>sunQuills(m,s,false,golden)),fan);
        glimmer(pos(fan,s*38,-12,31),'#de7a12',23*extent);
      }
    }
    if(type==='none')return;
    if(type==='ravenWings')return ravenWings(e,torso,time,running,duck,guard);
    if(type==='cape'){
      mantle(e,torso,time,running,duck,twist,travel);
      return;
    }
    const demon=type==='demon'||type==='demonWings';
    const familiar=type==='angel'||type==='demon';
    let root=torso;
    if(familiar){
      // Keep the familiar beside a halo or horns, even in a side view.
      const z=43+5*sin(4*time);
      const origin=golden?add(pos(torso,0,7,z+2),X,-63):
        headroom?add(pos(torso,0,-8,z),X,-57):pos(torso,-43,-23,z);
      root=[origin,torso[1],torso[2],Z];
      draw(part('sprite-'+type,m=>familiarMesh(m,demon)),root);
      glimmer(pos(root,0,2,11),demon?'#ff4d21':'#ffe699',23);
    }
    for(const s of [-1,1]){
      const stroke=sin(time*(familiar?10:3)+s*.13)*.26+(running?.28:0);
      const base=pos(root,s*(familiar?4:8),familiar?-2:-10,familiar?3:24);
      const axis=add(root[1],root[2],-s*stroke);
      const frame=axes(base,add(root[3],root[1],s*stroke*.32),axis);
      if(familiar)for(let i=1;i<4;i++)frame[i]=mul(frame[i],.34);
      draw(part('wing-'+s+'-'+demon,m=>wingMesh(m,s,demon)),frame);
      if(golden&&hasWings)draw(part('quill-tips/'+s+'/'+golden,m=>sunQuills(m,s,true,golden)),frame);
    }
  }

  // Chains have a pivot at the end of the handle. Their weight trails the
  // acceleration of the strike instead of staying fixed to the hilt.
  function chainMesh(m,kisten){
    const n=kisten?5:4;
    for(let j=0;j<n;j++){
      const z=5.3*j;
      const d=j%2?X:Y;
      for(const s of [-1,1]){
        const mid=add([0,0,z+2.7],d,1.85*s);
        m.rod([0,0,z],mid,.83,silver,.81,4);
        m.rod(mid,[0,0,z+5.5],.81,steelLight,.87,4);
      }
    }
    const end=5.3*n;
    if(kisten){
      m.bead(0,0,end+6.6,6.72,bronze,7,10.4,9);
      band(m,end+7,7.4,iron,2);
      band(m,end+1.8,4.57,gold,2);
    }else{
      m.rod([0,0,end],[0,0,end+21],3.4,iron,4.4);
      for(const z of [end+4,end+11,end+18]){
        band(m,z,4.24,steel,2.3);
        for(const s of [-1,1])m.rod([0,0,z],[s*9,0,z+3],2.36,silver,.09);
      }
    }
  }
  function fireMesh(m){
    m.bead(0,0,4,6.52,flame,6.34,9);
    for(let i=0;i<7;i++){
      const a=tau*i/7,v=[5*sin(a),5*cos(a),2];
      const tip=[9*sin(a),7*cos(a),11+i%3*5];
      m.rod(v,tip,3.32,i%3?flame:ember,.1);
    }
    m.rod([0,0,4],[-3,0,26],5.54,ember,.24);
    m.rod([0,3,1],[2,5,17],3.34,holy,.16);
  }
  function weaponPose(mesh,weapon,frame,time,attack=0,icon=false){
    if(weapon==='unarmed'||weapon==='none')return;
    draw(mesh,frame);
    if(weapon==='ironSword')glimmer(pos(frame,0,0,18),'#e04808',13+attack*7);
    if(chains.has(weapon)){
      const start=pos(frame,0,0,42);
      const rest=icon?unit(add(frame[1],frame[3],-.34)):
        unit(add(add(mul(Z,-1),frame[1],.34+sin(time*3)*.36),frame[2],-.25));
      const swing=unit(add(frame[3],frame[1],-.29));
      const tail=axes(start,lerp(rest,swing,attack),frame[2]);
      draw(part(weapon+'-chain',m=>chainMesh(m,weapon==='kisten')),tail);
    }
    if(weapon==='torch'){
      const top=pos(frame,0,0,39.5);
      const wind=[.14*sin(time*17),.17*cos(time*13),1];
      const up=icon?frame[3]:add(wind,frame[3],.35);
      draw(part('torch-flame',fireMesh),axes(top,up,frame[1]),.93+.16*sin(time*23));
      glimmer(add(top,up,6),'#ff7213',41);
    }
    if(weapon==='hellfire'||weapon==='angelLight'){
      const shadow=weapon==='hellfire';
      const fx=freeMesh;fx.f.length=fx.v.length=0;
      for(let j=0;j<9;j++){
        const s=j%2?1:-1,z=28+9*j;
        const flicker=sin(time*8+j*1.3);
        const p=[s*(shadow?8:5),0,z];
        if(shadow){
          fx.rod(p,[s*(9+flicker*4),flicker*4,z+13+flicker*7],3.6,j%3?abyss:hell,.05);
          fx.rod(p,[s*(6+flicker*4),flicker*3,z+8],1.59,red,.09);
        }else{
          fx.rod(p,[s*(7+flicker*2),flicker*4,z+7],1.44,j%3?holy:aether,.06);
        }
      }
      draw(fx,frame);
      glimmer(pos(frame,0,0,16),shadow?'#ad115e':'#ffdf69',23);
      glimmer(pos(frame,0,0,87),shadow?'#d41878':'#ffdf69',29);
    }
  }

  function link(mesh,from,to,guide,length,width=1) {
    const d=sub(to,from),frame=axes(from,d,guide);
    draw(mesh,width===1?frame:sized(frame,width,width,1),sqrt(dot(d,d))/length);
  }
  // Pole vector IK. Both chain ends stay attached through crouching, parrying
  // and lunges. If slightly out of reach, the joint extends along the chain.
  function bend(a,b,pole,len) {
    const d=sub(b,a),axis=unit(d);
    const mid=lerp(a,b,.5);
    const perp=unit(add(pole,axis,-dot(pole,axis)));
    return add(mid,perp,sqrt(max(0,len*len-dot(d,d)*.25)));
  }
  // A mask keeps pose invalidation independent of wardrobe changes.
  const gift={grace:1,marble:2,horns:4,claws:8,longarms:16,blink:32,
    chorus:64,mirror:128,cinders:256,bloodbond:512,tentacles:1024,rift:2048};
  function giftMask(actor){
    if((actor.kind??'hero')!=='hero'||!actor.gear?.gifts)return 0;
    let mask=0;
    for(const id of actor.gear.gifts)mask|=gift[id]||0;
    return mask;
  }
  const sunlight=material(0xffbc39,.36,1.13),sunEdge=material(0xffe8a1,.25,1.34),
    alabaster=material(0xfff7e5,.25,.55),pearl=material(0xc5ced7,.38,.48),
    veinGold=material(0xf0a931,.71,.26),goldShadow=material(0x965008,.4,.19),
    basalt=material(0x190d1c,.28,.18),obsidian=material(0x31091a,.46,.12),
    coals=material(0x98061c,.5,.28),scarlet=material(0xf31a0b,.34,.83),
    bloodfire=material(0xff4219,.2,1.55),violet=material(0x7117d0,.33,.52),
    lilac=material(0xc88cff,.38,.98),iris=material(0x572eba,.54,.71);

  function solarDisc(m){
    // Open hoops and alternating spear rays keep the bright centre hollow.
    const point=(r,a,z=0)=>[r*cos(a),r*sin(a),z];
    for(let i=0;i<32;i++){
      const a=tau*i/32,b=a+tau/32;
      m.rod(point(17,a),point(17,b),1.22,sunEdge,1.22,4);
      m.rod(point(20,a),point(20,b),.62,sunlight,.62,4);
      if(i%2)continue;
      const tip=i%4?24:i%8?29:33;
      m.panel([point(18,a-.092),point(tip,a,.8),point(18,a+.092)],sunlight);
      m.rod(point(17.5,a),point(tip,a,.8),.72,sunEdge,.05,4);
    }
  }
  function grace(head,time,lift){
    const origin=add(head[0],Z,lift+1.46*sin(2.54*time));
    const ring=axes(origin,[0,-.18+.056*cos(2.12*time),1],front(.46*time));
    draw(part('solar-disc',solarDisc),ring);
    glimmer(origin,'#b56b10',39);
    for(const s of [-1,1])glimmer(pos(ring,s*18,0,0),'#ffa21a',16+3*sin(4.3*time+s));
    const sparks=freeMesh;sparks.v.length=0;sparks.f.length=0;
    for(let i=0;i<12;i++){
      const a=i*2.4+time*.91;
      const t=(20+time*.62+i*.618)%1;
      const r=21+sin(5*a)*5;
      const p=pos(ring,cos(a)*r,sin(a)*r,t*29-15);
      const size=sin(PI*t)*(i%3===0?1.62:.89);
      sparks.bead(...p,size,sunEdge,size,1.95*size,4);
      if(i%3===0)sparks.rod(add(p,X,-size*1.8),add(p,X,size*1.8),.49,sunlight,.39,4);
    }
    draw(sparks,[O,X,Y,Z]);
  }
  function infernalHorns(m){
    for(const s of [-1,1]){
      // Obsidian annuli sweep away from the temples before hooking forward.
      const rows=[
        [9,4,5,null,1,8],[13,7,8,basalt,0,12],[15,8,9,coals,-1,15],
        [16,8,9,bloodfire,-2,16],[21,7.6,8.5,basalt,-4,21],
        [22,7.4,8.4,scarlet,-5,22],[26,6.9,8.1,obsidian,-7,24],
        [30,6.5,7.6,basalt,-9,26],[31,6.7,7.1,scarlet,-9,26],
        [37,5.3,6.4,obsidian,-9,25.5],[41,4.1,5.3,basalt,-7,24],
        [42,4,5,coals,-6.5,23.5],[46,3,4,basalt,-3,21],
        [52,1.4,2,coals,2.8,18.7],[57,0,0,scarlet,9,17.5]
      ];
      m.loft(rows.map(([z,x,y,layer,v,u])=>[z,x,y,layer,v,s*u]),9);
      const ridge=[[10,7,12],[20,4,19],[24,1,26],[26,-1,32],[25,-2.2,37],[20,1,47]];
      for(let i=1;i<ridge.length;i++){
        const p=arr=>[s*arr[0],arr[1],arr[2]];
        m.rod(p(ridge[i-1]),p(ridge[i]),1.03,i<3?scarlet:coals,.64,4);
      }
      // A short rear barb and black ridges remain visible in profile.
      m.rod([13*s,-5,14],[19*s,-20,20],5.25,basalt,2.52,7);
      m.rod([19*s,-20,20],[18*s,-27,29],2.52,coals,.12);
    }
  }
  function infernalEyes(m,visor){
    const y=visor?15.7:11.9,z=visor?8.4:7.6;
    for(const s of [-1,1]){
      const edge=[s*7.1,y-2.1,z+1.86];
      m.rod([s*1.25,y,z],edge,1.42,scarlet,.68,5);
      m.bead(s*3.59,y-.28,z+.66,1.28,bloodfire,1.24,1.12);
    }
  }
  function horns(head,e,time,masked){
    draw(part('infernal-horns',infernalHorns),head);
    const visor=e.helm!=='bare';
    if(!masked)draw(part('ember-eyes-'+visor,m=>infernalEyes(m,visor)),head);
    for(const s of [-1,1]){
      if(!masked&&head[2][1]*.9+s*head[1][1]*.3>.03)
        glimmer(pos(head,4*s,visor?15:12,8),'#ff1306',8.3+sin(11*time));
      glimmer(pos(head,s*23,-7,30),'#a10014',13.2+sin(5*time));
    }
  }

  // Jagged metallic inlay set into the upper surfaces of the white stone.
  function goldSeam(m,line,width=.77){
    for(let j=1;j<line.length;j++){
      const r=width*(1-.41*j/line.length);
      m.rod(line[j-1],line[j],r,goldShadow,r*.76,4);
      m.rod(add(line[j-1],Z,.28),add(line[j],Z,.28),r*.74,veinGold,r*.54,4);
    }
  }
  function marbleChest(m){
    m.loft([[5,13,11],[8,15.7,13.4,veinGold],[15,17.6,14.7,pearl],
      [16,18.4,15.2,veinGold],[22,20.4,16.4,alabaster],[26,20.1,15.2,alabaster],
      [30,17.6,13.8,pearl],[33,11,10,alabaster],[34,11.1,10.5,veinGold]],12);
    for(const s of [-1,1]){
      m.bead(s*8.1,12.4,23,10.5,alabaster,6.6,8.87,9);
      m.rod([s*13,13.8,27],[0,18.3,17],1.27,veinGold,1.17);
      m.rod([s*15,11,18],[0,16,9],1.06,veinGold,.82);
      goldSeam(m,[[s*6,15,30],[s*4,18.6,26],[s*7,19.5,24],[s*6,19,20]],1.15);
      goldSeam(m,[[s*4,18.6,26],[s*9,19.3,25],[s*13,18.2,23]]);
    }
    m.bead(0,18.3,22,4.51,veinGold,3.13,6.19);
    m.bead(0,21,22,2.18,sunEdge,1.92,3.61);
  }
  function marbleShoulder(m,s){
    const pivot=[[s*2.6,0,0],X,Y,Z];
    m.loft([[-10,13,12.6],[-8,14.7,13.45,veinGold],[-5,13.4,13.5,pearl],
      [-3,15,14,veinGold],[3,15.8,14.85,alabaster],[7,14.5,13.1,alabaster],
      [11,10,10.6,pearl],[13,5,6.25,alabaster],[13.8,0,0,alabaster]],10,pivot);
    const point=(x,y,z)=>[x*s,y,z];
    goldSeam(m,[point(-4,-7,12),point(0,-2,14),point(6,2,14),
      point(5,5,13.8),point(10,7,11.6),point(12,10,8.6),point(13,10,3)],1.31);
    goldSeam(m,[point(5,5,14),point(3,8,12.8),point(5,10,11.7),
      point(0,13,8),point(1,15,4)],.91);
    goldSeam(m,[point(0,-2,14),point(7,-4,13.6),point(11,-7,11.3),point(16,-5,8)],.96);
    m.rod(point(11,3,9),point(20,1,15),3.82,veinGold,.1,6);
    m.rod(point(13,-3,8),point(21,-7,12),3.44,alabaster,.12,6);
    m.bead(s*4,14.6,.6,2.86,veinGold,1.62,3.85);
  }

  function clawBracer(m,s){
    m.loft([[-1,6,6],[2,8,8,coals],[3.25,8,8,scarlet],
      [11,10.2,10.1,obsidian],[14,11.1,10,coals],[16,10.75,10,basalt],
      [18,9.1,8.9,scarlet],[22,6,6,obsidian]],8);
    for(let i=-1;i<=1;i++){
      const root=[8.2*s,4.1*i,12];
      m.rod(root,[s*(i?14:18),i*8,21+i*3],3.5,basalt,.24);
      m.rod([s*5,i*3,3],root,1.34,coals,2.8);
    }
    m.rod([0,8.1,3],[0,10.8,14],1.16,scarlet,.72,4);
    m.bead(0,10.4,12,2.2,bloodfire,1.5,3.45,6);
  }
  function talons(m,s){
    m.bead(0,0,0,8.12,coals,7.4,8.48,8);
    m.bead(s*3.4,1.2,3.1,6.25,obsidian,6.42,5.83);
    for(let i=0;i<4;i++){
      const x=(i-1.5)*3.52*s;
      const knuckle=[x,5.3,1.8-abs(i-1.5)];
      const joint=[x*1.27,10.5,-3.3];
      const tip=[x*1.48,13.2,-14+abs(i-1.5)*3.4];
      m.rod(knuckle,joint,2.45,coals,1.91);
      m.rod(joint,tip,2.12,basalt,.43);
      m.rod(tip,add(tip,[0,-2,-4]),.99,scarlet,.09);
      m.bead(...knuckle,1.47,scarlet,1.42,1.35,5);
    }
    m.rod([s*6,1,-3],[s*12,4,-11],3.5,obsidian,1.32);
    m.rod([s*12,4,-11],[s*11,6,-14],1.44,scarlet,.14);
  }

  function crystals(m,s){
    m.loft([[1,6.3,6.5],[3.2,7.45,8.1,iris],[4,7.8,8.1,lilac],
      [9,8.3,8.2,violet],[10,8.2,8.24,lilac],[13,7.2,7,iris]],8);
    for(const [x,y,z,rx,ry,rz,r] of [
      [5,1,3,16,0,22,4.82],[4,-4,4,11,-12,17,3.66],
      [0,5,6,3,10,22,3.91],[-4,2,4,-8,5,13,2.63],[3,1,11,9,-1,28,3.05]
    ]){
      const delta=[(rx-x)*s,ry-y,rz-z],length=sqrt(dot(delta,delta));
      const axis=axes([x*s,y,z],delta,X);
      m.loft([[-1,0],[length*.18,r,r,iris],[length*.48,r*.93,r*.9,violet],
        [length*.69,r*.67,r*.63,lilac],[length,0,0,lilac]],5,axis);
      m.rod(pos(axis,r*.34,r*.86,length*.19),pos(axis,r*.42,r*.71,length*.59),.46,white,.17,4);
    }
  }
  function blink(ankle,guide,knee,s,travel,running,t){
    const lower=axes(ankle,sub(knee,ankle),guide);
    draw(part('blink-'+s,m=>crystals(m,s)),lower);
    glimmer(pos(lower,s*5,3,9),'#942cf9',18.4+2.44*cos(t*8+s));
    const fx=freeMesh;fx.v.length=fx.f.length=0;
    const lateral=[travel[1],-travel[0],0];
    for(let j=0;j<3;j++){
      const root=pos(lower,s*(5+j*2),-3,j*2);
      const d=(10+running*26)*(1.12+.18*cos(t*17+j*5));
      const tail=add(add(root,travel,-d),lateral,s*(j-1)*3.5);
      tail[2]=max(1,root[2]-(3+j));
      fx.rod(root,tail,j===1?1.58:1,j===1?lilac:violet,.09,4);
      const dot=lerp(root,tail,(t*3+j*.37)%1);
      fx.bead(dot[0],dot[1],dot[2]+j*2.6,.97,lilac,.78,1.28,4);
    }
    draw(fx,[O,X,Y,Z]);
  }

  // The Prisoner's body changes independently of the gifts and equipment.
  // Each school occupies five bits in the pose key, so even an in-place change
  // to gear.devotion invalidates a still frame without rebuilding a suit.
  function devotionKey(actor){
    const d=actor.gear?.devotion;
    if(!d||actor.kind&&actor.kind!=='hero'&&actor.kind!=='ally')return 0;
    const rank=n=>min(30,max(0,n|0));
    return rank(d.solace)|(rank(d.ruin)<<5)|(rank(d.spiral)<<10);
  }
  const electrum=material(0xffbd39,.83,.46),amber=material(0xcb6713,.57,.38),
    aurora=material(0xffca53,.3,.92),starlight=material(0xfff9c7,.1,1.36),
    sinew=material(0xc42721,.21,.21),blood=material(0x84101c,.18,.2),
    sear=material(0xf7451f,.23,.49),tusk=material(0xfee0b1,.35,.36),
    chitin=material(0x33135b,.48,.41),mauve=material(0x9a3cee,.26,.57),
    otherworld=material(0xf8afff,.22,1.06),voidEye=material(0x140622,.17,.09);

  // Solace. A sculpted face set over the frontal planes of the actual helm.
  // A separate jaw is left open if the prisoner has also grown tusks.
  function sunMask(m,fiery,fangs,stage,bare){
    for(const s of [-1,1]){
      const p=(x,y,z)=>[s*x,y,z];
      const brow=p(0,17,11),ridge=p(8,13.5,12),temple=p(11,5,13),
        malar=p(8.7,12,4),nose=p(0,18.6,5),mouth=p(0,16.4,2);
      if(stage<4){
        const y=bare?12:15.85;
        const from=p(1.35,y,8.2),to=p(3.9+stage*1.09,y-1.36,9.57);
        m.rod(from,to,.76+stage*.23,fiery?bloodfire:starlight,.74,6);
        if(stage>1)m.rod(p(7.8,11,10),p(11.8,2,12),.9,electrum,1.71);
        if(stage>2){
          m.rod(p(7.8,11,10),p(.6,y,11.6),1.24,gilt,.61);
          m.bead(s*10,5.8,12,2.54,amber,2.53,3.5);
        }
        continue;
      }
      if(stage>4)m.panel([brow,ridge,temple,p(7,8,19),p(0,12.3,21)],electrum);
      m.panel([brow,ridge,temple,malar,nose],obsidian);
      m.panel([nose,malar,mouth],electrum);
      m.panel([nose,p(1,16.8,13),p(2.2,16.9,6)],electrum);
      m.panel([temple,malar,p(9,5,.5),p(11,-2,10)],amber);
      m.rod(brow,ridge,.93,amber,1.54,4);
      m.rod(ridge,temple,1.18,amber,1.1,4);
      m.rod(p(.9,17.8,8.09),p(8.44,14.56,10),2.65,obsidian,1.81,5);
      m.rod(p(1.84,19.5,8.84),p(8.01,15.92,10.36),1.54,fiery?bloodfire:starlight,.93,5);
      m.rod(p(1.82,17.1,6.5),p(9.2,12.2,8.2),.54,electrum,1.76,4);
      m.rod(p(9,8,13),p(12,-3,10),2.2,electrum,2.7,5);
      m.rod(p(12,-3,10),p(0,-11.9,9),2.7,amber,1.8,5);
      m.rod(p(11,-2,10),p(7,-11,1),2.16,sunlight,.2,4);
      m.bead(s*11,1,11,2.7,sunEdge,2.73,3.8);
    }
    if(stage<4)return;
    if(stage>=6&&!fangs){
      m.loft([[-4,0,0,null,12],[0,5,3.45,electrum,12.8],
        [2,7.2,4.1,sunlight,12],[6,8.8,4,amber,10.8]],8);
      m.rod([-3,16.1,1],[3,16.1,1],.53,goldShadow);
    }
    if(stage===6)m.bead(0,15.2,14.3,2.44,amber,1.9,4.3);
    m.bead(0,-12,10,3.1,sunlight,2.1,4.52);
  }
  function rayCrown(m,stage){
    // A swept fan attached to the brow, distinct from the floating halo.
    m.loft([[11,11.5,13],[13,12.1,13.6,amber],[15,11.9,13.4,sunlight]],12);
    for(let i=-5;i<=5;i++){
      if(abs(i)<6-stage)continue;
      const a=i*.311,x=sin(a),z=cos(a),length=(i%2?25:34)*(.52+.08*stage);
      const root=[x*9.5,12-abs(i)*1.7,11+z*2];
      const tip=[x*length,9-abs(i)*1.55,9+z*length*.91];
      const center=lerp(root,tip,.39),normal=[z,0,-x],peak=add(center,Y,2.2);
      const width=i%2?2.7:3.62;
      m.panel([root,add(center,normal,-width),tip,peak],i%2?amber:electrum);
      m.panel([root,peak,tip,add(center,normal,width)],i%2?electrum:aurora);
      if(!(i%2))m.rod(peak,tip,1.06,starlight,.18,4);
    }
  }
  function radiantHead(head,time,level,fiery,fangs,bare){
    const stage=min(6,level);
    const variant='mask/'+fiery+'/'+fangs+'/'+stage+'/'+(bare&&stage<4);
    draw(part(variant,m=>sunMask(m,fiery,fangs,stage,bare)),head);
    if(head[2][1]>-.08){
      glimmer(pos(head,0,bare&&stage<4?12:16,9),fiery?'#ec0a02':'#a9570d',10.6+1.5*sin(time*4.3));
    }
    if(level>6){
      const crown=min(6,level-6);
      draw(part('rays/'+crown,m=>rayCrown(m,crown)),head);
      glimmer(pos(head,0,5,24),'#8f4108',8+1.67*crown);
    }
  }

  // Tall, backswept primaries. With wings already equipped, golden quills
  // follow their moving leading edge instead of adding a second whole wing.
  function sunQuills(m,s,overlay,stage){
    const p=(x,y,z)=>[s*x,y,z];
    const tip=overlay?p(29,-10,28):p(31,-11,30);
    m.rod(O,p(14,-5,21),5.3,amber,4.3);
    m.rod(p(14,-5,21),tip,4.6,electrum,3.12);
    const count=overlay?stage+1:stage*2;
    for(let i=0;i<count;i++){
      const t=i/(count-1),u=overlay?.46+.54*t:t;
      const start=p(3+26*u,-4-7*u,3+24*u);
      const end=overlay?p(26+44*t,-18-6*t,41+stage*2.33-20*t):
        p(16+52*sin(u*2.22),-14-6*u,-20+76*u);
      const mid=lerp(start,end,.46),delta=unit(cross(sub(end,start),Y));
      const a=add(mid,delta,-5),b=add(mid,delta,4.9),ridge=add(mid,Y,2.9);
      m.panel([start,a,end,ridge],i%2?electrum:amber);
      m.panel([start,ridge,end,b],i%2?aurora:electrum);
      m.rod(ridge,end,1.2,sunEdge,.22,4);
      if(!overlay){
        const covert=add(mid,Y,3.5);
        m.panel([start,add(covert,delta,5.4),add(covert,Z,-7),add(covert,delta,-5.1)],electrum);
      }
    }
  }

  // Ruin. Share the original vertices, and replace just the flesh materials
  // on a private copy of the triangle list. Never tint items or bystanders.
  const fleshStages=[
    [material(0xc86c47,.12,.22),material(0x914329,.11,.2),material(0xed9254,.13,.26)],
    [material(0xc64633,.15,.22),material(0x8c2121,.15,.2),material(0xef5f35,.15,.42)],
    [sinew,blood,sear]
  ].map(colors=>({colors,cache:new WeakMap()}));
  function demonicBody(suit,level){
    const {colors,cache:crimson}=fleshStages[min(3,level)-1];
    if(crimson.has(suit))return crimson.get(suit);
    function flesh(mesh){
      if(crimson.has(mesh))return crimson.get(mesh);
      let copy;
      for(let i=6;i<mesh.f.length;i+=8){
        const src=mesh.f[i];
        const dye=src===skinMid?colors[0]:src===skinDark?colors[1]:src===skin?colors[2]:null;
        if(dye){
          copy??={v:mesh.v,normals:mesh.normals,f:mesh.f.slice()};
          copy.f[i]=dye;
        }
      }
      crimson.set(mesh,copy||mesh);
      return copy||mesh;
    }
    const body={...suit};
    for(const id of bodyParts)body[id]=flesh(suit[id]);
    function limbs(parts){
      for(const id of twinParts)parts[id]=flesh(parts[id]);
    }
    if(suit.left){
      body.left={...suit.left};
      body.right={...suit.right};
      limbs(body.left);
      limbs(body.right);
    }else limbs(body);
    crimson.set(suit,body);
    return body;
  }
  function redMaw(m,stage){
    if(stage>3){
      m.loft([[-7,0,0,null,10],[-4,7,6,blood,11],[1,9,6.1,sinew,10],
        [4,8,5.6,blood,9]],9);
      m.bead(0,15.7,1.6,6.7,basalt,2.1,3.5,8);
    }
    for(const s of [-1,1]){
      const p=(x,y,z)=>[s*x,y,z];
      if(stage>3){
        const growth=(stage-3)/3;
        const base=p(4,15,-2.2),elbow=p(6+growth*3.6,17.5,.1+growth*1.9);
        m.rod(base,elbow,3.18,tusk,2.36,6);
        m.rod(elbow,p(8+growth*3.6,15.7,1+growth*9.6),2.36,tusk,.08);
        m.rod(p(3.4,17.5,4.5),p(3.1,18.7,4.5-4.1*growth),1.43,tusk,.21,5);
      }
      const scale=stage/6;
      m.rod(p(8,4,6),p(10+scale*5,-5,10),3.1+scale*1.5,sinew,3.31,5);
      m.rod(p(10+scale*5,-5,10),p(11+scale*9,-6-6*scale,10+6*scale),3.32,sear,.08,5);
      m.rod(p(7,-8,2),p(12,-14,9),4.31,blood,.68);
      m.rod(p(8,-8,2),p(4,-14,-4),3.09,sinew,2.53);
    }
  }
  function shoulderThorns(m,s,stage){
    let count=stage>=3?4:stage;
    for(const [x,y,z,dx,dy,dz,r] of [[6,-3,5,16,-15,28,5.9],[10,1,3,30,-5,17,6.5],
      [9,4,-1,28,8,3,5.3],[4,-9,0,14,-24,11,5.2]]){
      if(!count--)break;
      const root=[s*x,y,z],growth=stage>3?1+.061*(stage-3):.4+stage*.2;
      const tip=lerp(root,[dx*s,dy,dz],growth),knob=lerp(root,tip,.43);
      m.rod(root,knob,r+1.56,blood,r,6);
      const point=lerp(knob,tip,.42);
      m.rod(knob,point,r,obsidian,r*.63,6);
      m.rod(point,tip,r*.63,tusk,.12,6);
      m.rod(add(knob,Y,r*.8),tip,1.8,sear,.14,4);
      const collar=lerp(knob,tip,.22);
      m.rod(knob,collar,r+.52,coals,r*.87);
      m.rod(collar,lerp(knob,tip,.3),r*.88,scarlet,r*.79,5);
    }
    // Barbs run forward from the spine as well as down the back. Even in
    // a frontal preview, another vertebra can be seen at every new rank.
    for(let i=3;i<stage;i++){
      const origin=[s*(4+i),9.5,10-(i-3)*4.7];
      m.rod(origin,[s*(11+i),17.2,origin[2]+3.2],2.4,tusk,.13,5);
      m.bead(...origin,2.31,scarlet,2.48,2.21,5);
    }
  }
  function dorsalThorns(m,stage){
    for(let i=0;i<2+stage;i++){
      const p=[0,-(11+i),5+6*i],k=add(p,Y,-6);
      const tip=add(k,[0,-10-i,5+i*1.69],.31+stage*.23);
      m.rod(p,k,5.85,sinew,5.22);
      const point=lerp(k,tip,.52);
      m.rod(k,point,5.27,basalt,2.7);
      m.rod(point,tip,2.7,tusk,.1);
      m.rod(add(k,X,3.4),tip,1.54,coals,.14);
    }
  }

  // Anchored articulated tails and tentacles. Rounded overlapping segments
  // conceal the joints as the curves flex. Their topology is compiled once.
  function tendrilJoint(m,r,sucker,barb){
    const shell=sucker?chitin:blood,edge=sucker?mauve:sinew;
    m.loft([[-2,r*.79],[-.2,r*1.08,r*1.08,shell],[2,r*1.08,r*1.08,edge],
      [8,r*.94,r*.94,shell],[11.7,r*.89,r*.89,edge]],5);
    if(sucker){
      m.rod([0,r*.71,-.8],[0,r*.75,10],r*.46,violet,r*.42,4);
      m.bead(r*.8,r*.28,5,r*.42,lilac,r*.44,2.62,4);
    }else if(barb){
      m.rod([r*.7,0,3],[r*2.45,0,8],r*.64,obsidian,.13,5);
      m.rod([r,1,3],[r*2.45,0,8],r*.47,scarlet,.08,4);
    }
  }
  function tendril(points,sucker,guide){
    for(let i=1;i<points.length;i++){
      const r=sucker?(i<3?5:i<6?4.5:3.6):max(2.75,7-i*.5);
      const barb=!sucker&&i%2===1;
      const mesh=part('segment/'+r+'/'+sucker+'/'+barb,m=>tendrilJoint(m,r,sucker,barb));
      link(mesh,points[i-1],points[i],guide,10);
    }
  }
  function barbTip(m){
    m.loft([[-1,3.25],[6,8.1,5.7,obsidian],[9,7.2,5.5,scarlet],[23,0,0,coals]],6);
    for(const s of [-1,1]){
      m.rod([4*s,0,8],[11*s,0,1],4.51,basalt,.11);
      m.rod([0,4*s,7],[0,0,22],2.25,bloodfire,.18,4);
    }
  }
  function whipTail(stance,time,running,duck,level){
    const stage=min(level,6);
    const points=[],beat=time*3.75+running*1.5,stream=running+duck;
    const steps=4+stage;
    for(let j=0;j<=steps;j++){
      const u=j*.1,sway=sin(beat-4.2*u),curl=sin(beat*.73-u*2.65);
      const x=-u*(60+10*sway+6*curl)+20*sin(PI*u);
      const y=-7-u*(104+stream*15)+u**4*58;
      const z=1-38*sin(u*2.63)-u*4+u*u*u*(3+7*curl)+10*stream*u;
      const p=pos(stance,x,y,z);
      p[2]=max(6,p[2]);points.push(p);
    }
    tendril(points,false,Z);
    if(level>6)branchTail(points,stance,time,min(3,level-6));
    const tip=axes(points[steps],sub(points[steps],points[steps-1]),stance[1]);
    if(stage<4){
      draw(part('tail-nub',m=>m.rod([0,0,-2],[0,0,11],4.44,coals,.13)),tip);
    }else{
      const stinger=sized(tip,.28+.24*(stage-3));
      draw(part('barbed-tip',barbTip),stinger);
      glimmer(pos(stinger,0,0,9),'#ef2910',4+3*(stage-3));
    }
  }

  // Spiral. The central eye grows between the ribs. The smaller eyes on
  // the upper tentacles independently scan the space above the shoulders.
  function irisShell(m){
    m.bead(0,0,0,12.8,chitin,7.7,11.6,10);
    m.bead(0,4,0,10.3,mauve,5.7,9.45,10);
    m.bead(0,6,0,9,otherworld,5.6,7.35,10);
    for(const s of [-1,1]){
      m.rod([-11,4,0],[0,5,s*9.3],2.29,violet,1.84,5);
      m.rod([11,4,0],[0,5,s*9.3],2.29,violet,1.84,5);
    }
  }
  function irisPupil(m){
    m.bead(0,0,0,5.43,violet,1.81,6.9,8);
    m.bead(0,1.51,0,2.64,voidEye,1.5,6.6,7);
    m.bead(1.68,2.77,3.7,1.57,starlight,1.32,1.63,5);
  }
  function livingEye(frame,time,scale){
    const [o,x,y,z]=frame;
    const eye=[o,mul(x,scale),mul(y,scale),mul(z,scale)];
    const focus=pos(eye,1.73*sin(time*1.72)+.9*cos(time*3.61),10.66,.72*cos(time*2.8));
    draw(part('eye-shell',irisShell),eye);
    draw(part('eye-pupil',irisPupil),[focus,eye[1],eye[2],eye[3]]);
    glimmer(o,'#7314c9',19*scale);
  }
  function eyeRoots(m){
    for(const s of [-1,1]){
      const p=(x,y,z)=>[s*x,y,z];
      m.rod(p(4,16,16),p(13,12,9),3.8,chitin,2.31);
      m.rod(p(13,12,9),p(18,2,13),2.31,mauve,1.46);
      m.rod(p(18,2,13),p(15,-10,25),1.48,violet,2.47);
      m.rod(p(15,-10,25),p(7,-16.6,23),2.93,mauve,2.51);
      m.rod(p(7,-16.6,23),p(4,-17,14),2.51,violet,1.32);
      m.rod(p(7,-16.6,23),p(1,-17,27),2.8,chitin,1.83);
      m.bead(s*7,-17,23,2.31,lilac,1.81,2.56);
      m.rod(p(6,16,23),p(15,11,31),3.19,violet,1.69);
      m.rod(p(15,11,31),p(17,5,37),1.69,lilac,.12);
      m.rod(p(4,-17,14),p(0,-16,9),1.48,lilac,1.19);
    }
  }
  function chaosLimbs(stance,torso,time,running,level,marble){
    const organ=pos(torso,0,marble?20:14.4,20);
    const frame=axes(organ,add(torso[3],torso[2],-.4),torso[1]);
    if(level<4){
      draw(part('seal/'+level,m=>{
        const r=level*2.54+2.3;
        m.bead(0,0,0,r,chitin,4,r,7);
        for(let i=0;i<level*3;i++){
          const a=tau*i/(level*3);
          m.rod([r*sin(a),1,r*cos(a)],[0,5,0],1.08,mauve,1.56,4);
        }
        m.bead(0,4.86,0,r*.39,lilac,2.3,r*.51);
      }),frame);
      glimmer(organ,'#811edb',6+level*3);
      return;
    }
    if(level>4)draw(part('eye-roots',eyeRoots),torso);
    livingEye(frame,time,min(1,.4+.2*(level-3)));
    if(level<7)return;
    for(const s of [-1,1])for(let tier=0;tier<(level>12?2:1);tier++){
      const phaseRank=min(6,level-6-tier*6),steps=phaseRank+2;
      const points=[pos(torso,s*10,-6,tier?18:7)];
      const phase=time*(tier?3.24:4.31)+s*1.68+(tier?0:2.45);
      for(let j=1;j<=steps;j++){
        const u=j/8,pulse=sin(phase-u*4.34),curl=cos(phase*.84-u*5);
        const x=10+u*(tier?62:58)+6*u*pulse+(tier?8:5)*sin(8.75*u)-(tier?0:13*u**7);
        const y=-6+u*((tier?9:-19)+u*(tier?14:23)+12*curl-running*27);
        const z=tier?16+u*(17+9*curl)-13*sin(u*4.47):
          5-u*25+sin(u*5.39)*10+u*(10*pulse)+14*u**7;
        const p=pos(stance,s*x,y,z);
        p[2]=max(7,p[2]);points.push(p);
      }
      tendril(points,true,Z);
      const last=points[steps];
      if(tier&&phaseRank>=4){
        const gaze=axes(last,[.16*sin(phase),-.58,1],X);
        livingEye(gaze,time*1.29+s,.18+.2*(phaseRank-3));
      }else{
        const tip=axes(last,sub(last,points[steps-1]),Z);
        draw(part('whorl-tip',m=>{
          m.loft([[-1,3.6],[3,4.2,4.2,mauve],[9,2.4,2.4,iris,1],[16,0,0,lilac,5]],6);
        }),tip);
      }
    }
  }

  // The second prayer changes each gift at its original attachment points.
  function chorus(head,time,lift){
    const small=part('choir',m=>{
      for(let j=0;j<12;j++){
        const a=tau*j/12,b=a+tau/12;
        m.rod([cos(a)*10,sin(a)*10,0],[cos(b)*10,sin(b)*10,0],.99,sunEdge,.99,4);
        if(j%3===0)m.bead(cos(a)*10,sin(a)*10,0,1.76,sunlight,1.76,3.54,4);
      }
    });
    for(let i=0;i<3;i++){
      const a=i*tau/3+time*1.63;
      const p=add(head[0],[44*cos(a),44*sin(a),lift-4+7*sin(a*2)]);
      draw(small,axes(p,[.55*cos(a),.55*sin(a),1],X));
      glimmer(p,'#ffb537',16);
    }
  }
  function mirrorScales(m,s){
    for(let i=0;i<3;i++){
      const a=i*.87-.44,base=[cos(a)*s*15,sin(a)*16,5.63];
      const frame=axes(base,[s*.62*cos(a),.74*sin(a),1],[-s*sin(a),cos(a),0]);
      const tip=pos(frame,0,0,i===1?25:18),tail=pos(frame,0,2,-13);
      const left=pos(frame,-9,0,4),right=pos(frame,9,0,4),ridge=pos(frame,0,-5,4);
      m.panel([left,tail,ridge],steelLight);m.panel([right,tail,ridge],pearl);
      m.panel([left,tip,ridge],silver);m.panel([right,tip,ridge],alabaster);
      m.rod(left,tip,.8,starlight,.15,4);m.rod(right,tip,.85,white,.24,4);
      m.rod(ridge,tail,1.12,veinGold,.4,4);
    }
  }
  function hornFire(head,time,s){
    const base=pos(head,18.3*s,4,50);
    const flicker=sin(21*time+s)+.6*cos(13*time-s);
    const axis=axes(base,add(add(Z,head[1],s*.18*flicker),head[2],.37),head[1]);
    draw(part('cinders',m=>{
      m.loft([[-3,0],[3,4.6,4.6,bloodfire],[9,3.1,3.1,flame,.6,1],[18,0,0,ember,-2,-2]],6);
      m.rod([-1,1,1],[-7,1,10],3.24,scarlet,.05,4);
      m.rod([1,1,1],[6,2,13],3.21,flame,.06,4);
      m.bead(1,0,23,1.42,ember,.98,2.4,4);
    }),axis,.96+.23*flicker);
    glimmer(pos(axis,0,0,7),'#ff460a',19+2.6*flicker);
  }
  function bloodWrap(m){
    for(let j=0;j<15;j++){
      const point=k=>[9.6*cos(k*.78),9.6*sin(k*.78),k*1.18+1];
      m.rod(point(j),point(j+1),1.71,j%2?sear:blood,1.86,5);
    }
    m.bead(0,9.7,13,2.4,bloodfire,1.52,3.21,5);
  }
  function riftShards(ankle,time,s){
    const shard=part('rift-ring',m=>{
      for(let i=0;i<9;i++){
        const a=i*tau/9,r=18+i%2*4;
        const frame=axes([r*cos(a),r*sin(a),0],[.28*cos(a),.28*sin(a),1],X);
        m.loft([[-4,0],[1,2.83,2.83,i%2?violet:lilac],[i%2?12:7,0,0,otherworld]],4,frame);
      }
    });
    const center=add(ankle,Z,6+3*sin(time*6+s));
    draw(shard,axes(center,[.09,.18*s,1],front(time*3.6*s)));
  }

  // Flexible arms terminate at the very same weapon grips as the ordinary
  // IK rig. As a strike extends, the loose S-curve straightens into a whip.
  // The coiled tip turns around the weapon axis with the actual cutting edge.
  function grasp(s,shoulder,wrist,side,facing,axis,edge,time,reach,gifts,free){
    const phase=time*4.38+s*1.49;
    const points=[shoulder],slack=1-reach;
    const bloodied=gifts&gift.bloodbond;
    for(let i=1;i<10;i++){
      const u=i*.1,falloff=sin(u*PI)*slack;
      const sway=sin(phase-u*6.28),curl=cos(phase*.83-u*4.82);
      let p=lerp(shoulder,wrist,u);
      p=add(p,side,s*falloff*(23+10*sway));
      p=add(p,facing,falloff*(12*curl-19*sin(u*tau)));
      p[2]+=falloff*(12*cos(u*PI)+8*curl-3);
      points.push(p);
    }
    points.push(wrist);
    if(free){
      // A spare tentacle curls back on itself, away from a polearm's butt.
      for(let j=1;j<=9;j++){
        const a=j*.61,r=11-.79*j;
        let p=add(wrist,side,s*(r*cos(a)-11));
        p=add(p,Z,-r*sin(a));p=add(p,facing,j*.55);
        points.push(p);
      }
    }
    // Carry a continuous frame along the centreline. Adjacent rings share
    // vertices, so a sharp bend at the shoulder cannot open up a gap.
    const tube=freeMesh;tube.v.length=tube.f.length=0;
    let radial=unit(add(facing,Z,.28)),prev;
    for(let i=0;i<points.length;i++){
      const tangent=unit(sub(points[min(i+1,points.length-1)],points[max(i-1,0)]));
      radial=unit(add(radial,tangent,-dot(tangent,radial)));
      const v=cross(tangent,radial),r=i>10?max(.01,4.87-.54*(i-10)):
        9.35-i*.44+.48*sin(i*2.7+phase);
      const ring=[];
      for(let j=0;j<=9;j++){
        const a=tau*j/9+.083*i;
        const p=add(add(points[i],radial,r*cos(a)),v,r*sin(a));
        ring.push(tube.point(p));
        if(prev&&j){
          const dark=j>2&&j<7;
          const pigment=bloodied&&(j+i)%3===0?sear:dark?chitin:j===1||j===8?mauve:violet;
          tube.quad(ring[j-1],prev[j-1],prev[j],ring[j],pigment);
        }
      }
      prev=ring;
      if(i===0||i>=10)continue;
      const axis=unit(add(radial,v,(i%2?.38:-.38)-.22));
      const root=add(points[i],axis,r-.71),rim=add(root,axis,1.52);
      tube.rod(root,rim,2.29,lilac,2.85,6);
      tube.rod(rim,add(rim,axis,.61),2.95,otherworld,1.69,6);
      tube.rod(add(rim,axis,.59),add(rim,axis,.78),1.69,chitin,.05,6);
    }
    draw(tube,[O,X,Y,Z]);
    if(free)return points[6];
    const grip=axes(wrist,axis,edge);
    draw(part('coiled-grip/'+s,m=>{
      m.bead(0,0,0,6.45,chitin,6.45,7.15);
      for(let i=0;i<14;i++){
        const p=j=>[cos(j*.73)*6,s*sin(j*.73)*6,6-j*.91];
        m.rod(p(i),p(i+1),3.12-i*.18,i%2?mauve:lilac,2.96-i*.18,5);
      }
      for(const sign of [-1,1]){
        const base=[0,5*s,sign*3],hook=[3,12*s,sign*7];
        m.rod(base,hook,2.4,violet,1.73,5);
        m.rod(hook,[10,7*s,sign*9],1.73,lilac,.04,5);
      }
    }),grip);
    glimmer(wrist,'#651dba',14+2.8*sin(phase));
    return points[6];
  }

  // Successive ranks after 18 build out the existing silhouette one feature
  // at a time. Mesh keys only contain finite stages, never the current time.
  function pinion(m,s,stage,temple){
    for(let i=0;i<stage*2;i++){
      const u=i/5,tip=[s*(22+27*sin(PI*u*.8)),-12-9*u,temple?-6+47*u:-14-38*u];
      const root=[0,0,0],mid=lerp(root,tip,.49);
      const normal=unit(cross(tip,Y)),ridge=add(mid,Y,2.4);
      m.panel([root,add(mid,normal,-5),tip,ridge],electrum);
      m.panel([root,ridge,tip,add(mid,normal,5)],sunEdge);
      m.rod(ridge,tip,1.12,alabaster,.13,4);
    }
  }
  function solarWheel(m,rank){
    const p=(a,r,y=0)=>[cos(a)*r,y,sin(a)*r];
    for(let j=0;j<36;j++){
      const a=j*tau/36,b=a+tau/36;
      if(j%3>=rank)continue;
      m.rod(p(a,71),p(b,71),1.46,aurora,1.46,4);
      m.rod(p(a,78),p(b,78),.97,sunEdge,.97,4);
      if(j%3===0){
        m.rod(p(a,68),p(a,81),1.71,electrum,.43,4);
        m.panel([p(a-.05,73),p(a,79),p(a+.05,73)],starlight);
        if(rank>=4){
          m.rod(p(a,56),p(a,88),1.31,sunEdge,.3,4);
          if(rank>=5)m.rod(p(a,39),p(a,56),1.41,electrum,.86,4);
          if(rank>=6)m.panel([p(a-.06,77),p(a,103),p(a+.06,77),p(a,85,-2)],sunlight);
        }
      }
    }
  }
  function seraph(torso,head,level,time){
    for(const s of [-1,1]){
      const stage=min(3,level-18);
      const fan=axes(pos(torso,s*12,-10,11),add(Z,torso[2],.22*sin(time*2.9)),torso[1]);
      draw(part('lower-wing/'+s+'/'+stage,m=>pinion(m,s,stage,false)),fan);
      if(level>21){
        const ears=min(3,level-21);
        const frame=axes(pos(head,12*s,-3,13),head[3],head[1]);
        draw(part('upper-wing/'+s+'/'+ears,m=>pinion(m,s,ears,true)),sized(frame,.61+.05*ears));
      }
    }
    if(level>24){
      const theta=time*.27,edge=add(mul(torso[1],cos(theta)),Z,sin(theta));
      const frame=axes(pos(torso,0,-32,23),add(mul(Z,cos(theta)),torso[1],-sin(theta)),edge);
      draw(part('sun-wheel/'+level,m=>solarWheel(m,level-24)),frame);
    }
  }
  function branchTail(chain,stance,time,stage){
    if(stage===1){
      // A second barb buds at the first stinger before the tail forks.
      const last=chain[chain.length-1];
      const axis=axes(add(last,Z,-3),add(sub(last,chain[chain.length-2]),Z,-17),stance[1]);
      draw(part('barbed-tip',barbTip),sized(axis,.78));
      glimmer(pos(axis,0,0,9),'#dc240a',8);
      return;
    }
    const points=[chain[5]],pulse=time*3.86;
    for(let j=1;j<=stage+2;j++){
      const u=j/5;
      const p=pos(stance,-13+u*(80+15*sin(pulse-u*4)),-48-u*9,-38+u*u*(29+9*cos(pulse*.7-u)));
      p[2]=max(6,p[2]);
      points.push(p);
    }
    tendril(points,false,Z);
    const tip=points[points.length-1],axis=axes(tip,sub(tip,points[points.length-2]),stance[1]);
    draw(part('barbed-tip',barbTip),sized(axis,.25+.21*stage));
    glimmer(tip,'#dc240a',7+stage*3);
  }
  function greaveSpikes(m,s,stage){
    for(let i=0;i<stage;i++){
      const base=[s*5,-3,9+i*8],tip=[s*(17+i*3),-13-i*4,19+i*11];
      m.rod(base,tip,4.34,obsidian,.04,6);
      m.rod(add(base,Z,2),tip,1.47,scarlet,.03,4);
      m.bead(...base,4.32,coals);
    }
  }
  function bloodWing(m,s,stage){
    const p=(x,z,y=-19)=>[x*s,y,z],base=p(0,0,0),joint=p(27,48,-10),crest=p(60,61);
    const fingers=[p(16,-9),p(42,-12),p(73,-19),p(92,-3)];
    m.rod(base,joint,5.45,obsidian,4.4);
    m.rod(base,add(joint,Z,8),2.1,sinew,.34);
    m.rod(joint,p(18,69,-14),4.6,scarlet,.06);
    m.bead(...joint,6.15,basalt);
    m.rod(joint,crest,4.21,obsidian,2.97);
    m.rod(add(joint,Z,2.62),crest,1.42,bloodfire,.46,4);
    for(let i=0;i<=min(stage,3);i++){
      const tip=fingers[i],knee=lerp(joint,crest,.13+i*.29);
      const knuckle=add(lerp(knee,tip,.48),[s*8,-7,7]);
      m.rod(knee,knuckle,3.91,coals,2.34);
      m.rod(knuckle,tip,2.56,obsidian,.08,5);
      m.rod(add(knee,Y,1.1),knuckle,1.04,scarlet,.34,4);
      if(stage>3&&i){
        const prev=fingers[i-1],scallop=add(lerp(prev,tip,.5),Z,14);
        const spread=(stage-3)/3;
        const b=lerp(joint,prev,spread),c=lerp(joint,tip,spread),arc=lerp(joint,scallop,spread);
        m.panel([joint,b,arc],blood);m.panel([joint,arc,c],sinew);
        m.panel([joint,c,knee],blood);
        m.rod(joint,arc,1.18,sear,.22,4);
      }
    }
  }
  function basilisk(head,level,time){
    const stage=min(3,level-21),locks=min(3,max(0,level-24));
    for(const s of [-1,1]){
      const pace=sin(time*2.74+s*1.6),curl=cos(time*3+s*2.1);
      const crown=[pos(head,s*7,-6,16)];
      for(let i=1;i<=stage+2;i++){
        const u=i/5;
        crown.push(pos(head,s*(9+25*u+8*sin(u*5.7+pace)),2+6*u*curl,14+39*u+5*pace*u));
      }
      tendril(crown,true,head[1]);
      if(locks){
        const strand=[pos(head,s*9,-3,18)];
        for(let i=1;i<=locks+2;i++){
          const u=i/5;
          strand.push(pos(head,s*(12+13*sin(PI*u)+7*u*pace),u*(14+5*curl),17-33*u-4*curl));
        }
        tendril(strand,true,head[2]);
      }
    }
    if(level>27){
      const frame=axes(pos(head,0,13,16),add(head[3],head[2],-.29),head[1]);
      livingEye(frame,time,.19+.24*(level-27));
    }
  }

  // Damage masks use the wearer's left/right (1/2 for arms, 4/8 for legs).
  // The cut belongs to the skeleton. Swapping the weapon or dropping a shield
  // must not mutate a shared outfit or another member of the same order.
  const oneHanded=new WeakMap();
  function singleGrip(suit){
    if(oneHanded.has(suit))return oneHanded.get(suit);
    const held={...suit,shield:'none',twoHanded:false};
    if(suit.weapon==='bow'){
      held.weapon='dirk';
      held.hand=part('dirk',m=>{
        woodHilt(m,-10,8,2.4);
        m.bead(0,0,-10,3.8,brass);
        quillons(m,9,2,brass);
        profileBlade(m,[[8,0,3.5],[13,0,4.2],[32,.9,2.4],[44,3,0]],steelLight,white);
      });
    }
    oneHanded.set(suit,held);
    return held;
  }
  function tornCuff(m){
    m.loft([[-3,7.8],[2,8.4,8.4,blood],[5,7.2,7.2,coals],[6,0,0,sinew]],7);
    for(let i=0;i<5;i++){
      const x=6*cos(i*tau/5),y=6*sin(i*tau/5);
      m.rod([x,y,1],[x,y,7+i%3],1.9,blood,.92,4);
    }
  }
  // The air phase starts and ends with a planted foot. The unloaded leg
  // tucks under the pelvis mid-hop, then extends to catch the falling torso.
  function injuryPose(actor,swing,lost,running){
    const legs=lost&12,crawl=legs===12,hop=legs&&!crawl;
    const phase=actor.hopPhase||0,air=hop?sin(phase*.5):0;
    const support=hop?(legs===4?1:-1):0;
    const crawlStep=crawl?sin(phase)*min(1,running*3):0;
    const kick=actor.attackStyle==='kick'&&!legs?(actor.kickSide||1):0;
    const butt=actor.attackStyle==='headbutt';
    // Enemy preparation occupies 0–.17, with contact at .40 and a longer
    // recovery so the back foot is down by the time pursuit resumes.
    const cock=ease(swing/.17)*(1-ease((swing-.17)/.23));
    const snap=ease((swing-.17)/.23)*(1-ease((swing-.44)/.28));
    const raise=kick?ease(swing/.17)*(1-ease((swing-.56)/.38)):0;
    const load=hop?max(air,min(1,running*1.6)):0;
    const bounce=load*(-8+22*air*air);
    const roll=hop?support*(.09+.12*sin(phase)):crawl?crawlStep*.17:-kick*raise*.28;
    const lean=butt?snap*(crawl?1.12:1.75)-cock*.48:kick?-.66*snap-.18*raise:0;
    return {crawl,hop,support,crawlStep,air,kick,butt,cock,snap,raise,bounce,roll,lean};
  }
  function pivotLeg(pose,s,hip,side,facing,dir,ankle){
    const {support,air,kick,raise,snap}=pose;
    if(support){
      // Slide the ankle relative to the moving pelvis only while airborne.
      ankle=add(add([0,0,10+air*air*27],side,s*4),facing,air*(12-29*air));
    }else if(kick===s){
      const chamber=add(add([0,0,43],side,s*10),facing,13);
      const impact=add(add([0,0,78],side,s*4),facing,73);
      ankle=lerp(lerp(ankle,chamber,raise),impact,snap);
    }else if(kick)ankle=lerp(ankle,add([0,0,10],side,s*5),raise);
    const pole=kick===s?add(facing,Z,raise*1.5):add(facing,side,s*.25);
    const knee=bend(hip,ankle,pole,30.33);
    const pitch=kick===s?-snap*1.23:.86*air;
    const foot=axes(ankle,add(mul(Z,cos(pitch)),facing,sin(pitch)),right(dir-s*(.21+raise*.53)));
    return {ankle,knee,foot};
  }
  // Detached pieces are small, rigid meshes reusing the actual sleeves and
  // boots. Their trajectories and floor rotation belong to the world renderer.
  const fragments=new WeakMap();
  window.drawSeveredLimb=(context,actor,bit)=>{
    const suit=loadout(actor.kind,actor.gear),leg=!!(bit&12);
    const limb=((bit&5)?suit.left:suit.right)||suit;
    let pair=fragments.get(limb);
    if(!pair){pair=[];fragments.set(limb,pair);}
    const index=leg?1:0;
    if(pair[index]){paint(context,pair[index]);return;}
    detail=false;
    const bitmap=document.createElement('canvas');
    bitmap.width=118;bitmap.height=62;
    const slot={bitmap,ctx:bitmap.getContext('2d',{willReadFrequently:true})};
    minX=W;maxX=0;minY=H;maxY=0;lightPoints.length=0;
    const start=[leg?-23:-18,-3,0],joint=[0,5,0],tip=[leg?26:19,-1,0];
    const lateral=leg?Z:Y;
    link(leg?limb.thigh:limb.sleeve,joint,start,lateral,leg?27:24,.92);
    link(leg?limb.shin:limb.bracer,tip,joint,lateral,leg?23:20,.95);
    draw(leg?limb.boot:limb.fist,axes(tip,mul(X,-1),lateral));
    draw(part('torn-cuff',tornCuff),axes(start,sub(start,joint),lateral));
    finish(context,slot,sizes[suit.order]||sizes[actor.kind]||1,0);
    pair[index]=slot;
  };

  const sizes={tormentor:1.33,piker:.96,hook:1.06,possessed:1.045,flayed:1.24,infernal:1.64,
    executioner:1.58,hero:.955,ally:.907,guard:.905,archer:.86,brute:1.035,boss:1.23};
  // Share the same lateral offset and height between the gripping hand and
  // the weapon trail. The gameplay footprint stays centred on the floor.
  const thrustLine=(twoHanded,left)=>twoHanded?[-13.5,90]:[left?-11:11,94];
  // Measure each rigid point once, in weapon space. The grip and the tip are
  // transformed by the same unit frame that draws the weapon, even mid-swing.
  const bladeTips=new WeakMap();
  function bladeTip(mesh,frame){
    if(!mesh.v.length)return null;
    let tip=bladeTips.get(mesh);
    if(!tip){
      // Curved blades end off the shaft axis. Of several equally far
      // points (e.g. on a trident), prefer the one nearest the centre.
      const v=mesh.v;
      let best=0;
      for(let i=3;i<v.length;i+=3){
        if(v[i+2]>v[best+2]||v[i+2]===v[best+2]&&
           v[i]**2+v[i+1]**2<v[best]**2+v[best+1]**2)best=i;
      }
      tip=v.slice(best,best+3);
      bladeTips.set(mesh,tip);
    }
    return pos(frame,...tip);
  }
  function drawnTip(actor){
    const slot=surfaces.find(s=>s.actor===actor);
    return slot&&slot.frozenSwing===actor.swing&&slot.aim===(actor.dir??0)?slot.tip:null;
  }
  // The floor trace follows the same eased swing as the actual shoulders.
  window.swingPose=actor=>{
    const slot=surfaces.find(s=>s.actor===actor);
    return slot&&slot.frozenSwing===actor.swing?slot.sweep:null;
  };
  // Anchor the broken chains and the rift to the last projected skeleton.
  window.prisonRig=(actor,scale=1.08)=>{
    const slot=surfaces.find(v=>v.actor===actor);
    if(!slot?.rig)return null;
    const project=p=>p&&({x:actor.x+p[0]*scale*slot.size,y:actor.y+(p[1]*.62-p[2]*.785)*scale*slot.size});
    return {left:project(slot.rig[0]),right:project(slot.rig[1]),chest:project(slot.rig[2])};
  };
  window.weaponTip=(actor,scale=1.12)=>{
    const p=drawnTip(actor);
    if(!p)return null;
    const k=scale*(sizes[actor.gear?.order]||sizes[actor.kind]||1);
    return {x:actor.x+p[0]*k,y:actor.y+(p[1]*.62-p[2]*.785)*k};
  };
  // Project the actual point of contact using the same axes as the model.
  // A guard may be raised before the first rendered frame of a parry.
  window.guardContact=(actor,scale=1.12)=>{
    if(!actor.block)return null;
    const slot=surfaces.find(s=>s.actor===actor);
    if(!slot?.guard||abs(slot.aim-(actor.dir??0))>=.055)return null;
    const [x,y,z]=slot.guard,k=scale*(sizes[actor.kind]||1);
    return {x:actor.x+x*k,y:actor.y+(y*.62-z*.785)*k};
  };
  window.thrustOrigin=(actor,scale=1.12)=>{
    const {x,y,dir=0,gear={},kind='hero',combo=0}=actor;
    const tip=drawnTip(actor);
    if(tip){
      // A shifting shoulder changes the height of the spear. Back-project
      // from the drawn point, keeping the streak on the shaft as it moves.
      const k=scale*(sizes[gear.order]||sizes[kind]||1),offset=dot(tip,right(dir));
      return {x:x+k*offset*sin(dir),y:y-k*(offset*cos(dir)*.62+tip[2]*.785)};
    }
    const left=gear.offhand&&gear.offhand!=='none'&&(combo===1||gear.weapon==='unarmed');
    const [offset,height]=thrustLine(gear.twoHanded&&!gear.gifts?.includes('tentacles'),left);
    const k=scale*(sizes[kind]||1);
    return {x:x+k*offset*sin(dir),y:y-k*(offset*cos(dir)*.62+height*.785)};
  };

  // The upper hand is farther along a two-handed weapon. Turn the chest
  // until the shoulders lead one another by that same projected distance.
  // Then the two fully extended arms can hold a single rigid shaft together.
  function shoulderLead(body,drive,axis,gap,width,amount){
    const up=body[3],ahead=unit(add(drive,up,-dot(drive,up)));
    const lead=min(.99,gap*dot(axis,drive)/(34*width*max(.01,dot(ahead,drive))));
    const line=add(mul(cross(ahead,up),sqrt(1-lead*lead)),ahead,lead);
    return axes(body[0],up,lerp(body[1],line,amount));
  }
  function gripGap(weapon){
    if(weapon==='verdict'||shaftTypes.has(weapon))return 22;
    if(weapon==='angelLight'||weapon==='hellfire')return 19;
    return swordTypes.has(weapon)?14:12;
  }
  function pairedGrip(torso,grip,drive,axis,gap,length,amount,shoulder){
    const center=add(pos(torso,0,0,27),axis,gap/2);
    const offset=add(mul(torso[1],shoulder),axis,-gap/2);
    const reach2=length*length-dot(offset,offset);
    const target=add(center,drive,sqrt(reach2));
    // During wind-up and recovery clamp the pair as a unit to the two
    // overlapping reach spheres, never sliding either hand off the grip.
    const d=sub(lerp(grip,target,amount),center);
    const q=abs(dot(d,offset)),r=dot(d,d);
    return add(center,d,r+2*q>reach2?reach2/(q+sqrt(q*q+r*reach2)):1);
  }
  function strikingHand(shoulder,wrist,aim,facing,length,amount){
    let v=sub(wrist,shoulder);
    if(amount){
      // Preserve the attack line and height. Advance only along the strike
      // until the elbow is open, including when strafing across the target.
      const target=sub(aim,shoulder),side=add(target,facing,-dot(target,facing));
      const forward=sqrt(max(0,length*length-dot(side,side)));
      v=lerp(v,add(side,facing,forward),amount);
    }
    // Leave a slight bend for the resting arm in the running cycle.
    const limit=length*(.92+.08*amount),d2=dot(v,v);
    return add(shoulder,v,d2>limit*limit?limit/sqrt(d2):1);
  }

  // Distances in unscaled skeleton units. The same guard can appear in the
  // prison or on the arena. Never use a room number to select a walk.
  //                 cycle, support, lift, sway, lean, stance width, arm swing
  const marches={
    guard:     [90,.54,12,2.4,.11,10, .96],
    brute:     [84,.60,10,4.7,.19,13, .73],
    archer:    [86,.54,12,2.7,.13,10, .82],
    monk:      [89,.56, 9,1.9,.05,11, .46],
    nun:       [77,.55, 9,2.2,.06, 9, .61],
    zealot:   [106,.46,19,3.8,.34,10,1.35],
    eunuch:    [91,.57,13,3.9,.16,13, .59],
    tormentor: [74,.63, 8,6.6,.15,18, .64],
    piker:     [96,.53,10,1.9,.07,12, .43],
    hook:      [88,.52,15,3.1,.19,11,1.08]
  };
  // Run.move advances enemy stride by .055 radians per world unit. During
  // support the sole retreats at exactly floor speed, even when slowed.
  // A cubic return matches that velocity at toe-off and at heel contact.
  function marchingFoot(gait,cycle,s,travel,running,foot,dir,backward){
    const [length,support,height]=gait;
    const u=(cycle+(s<0?.5:0))%1;
    const lift=sat((u-support)/(1-support));
    const swing=sin(PI*lift),swing2=swing*swing;
    const along=length*(support*.5-u+ease(lift));
    const pitch=swing*(.14+.43*cos(PI*lift))*backward*running;
    const ankle=add(foot,travel,along*running);
    ankle[2]+=running*(height*swing2+5*swing);
    const toes=right(dir-s*.13);
    return {ankle,foot:axes(ankle,add(Z,front(dir),pitch),toes)};
  }
  // Keep the sole planted also at the corners of a wide combat stance.
  // Crouch the pelvis just far enough for both leg chains to close.
  function supportHeight(hips,side,spread,feet){
    let z=hips[2];
    for(let i=0;i<2;i++){
      const {ankle}=feet[i];
      const delta=sub(add(hips,side,spread*(2*i-1)),ankle);
      z=min(z,ankle[2]+sqrt(max(0,60.5**2-delta[0]**2-delta[1]**2)));
    }
    return z;
  }
  /**
   * Draw a modular humanoid, centred between its feet. The pose has no effect
   * on simulation state. Time is in seconds, dir and stride are in radians.
   * Each entry of actor.gear overrides the corresponding default in outfits.
   */
  function drawActor(context,actor,time=0,fit=0) {
    const {dir:targetDir=0,kind='hero',stride=0,combo=0,swing:progress=0,moving=0,hurt=0,dodge=0}=actor;
    const aim=actor.bodyDir??targetDir;
    const devotion=devotionKey(actor),levels=kind==='hero'?devotion:0;
    const solace=levels&31,ruin=levels>>5&31,spiral=levels>>10;
    const suit=loadout(kind,actor.gear),slot=surface(actor);
    const lost=suit.enemy?actor.lost&15:0,arms=lost&3,legs=lost&12;
    const e=arms?singleGrip(suit):ruin?demonicBody(suit,ruin):suit;
    const armless=arms===3,crawl=legs===12;
    const style=actor.attackStyle,kickSide=actor.kickSide,phase=actor.hopPhase||0;
    const executioner=e.order==='executioner';
    const role=e.order||kind,gait=marches[role];
    const march=gait&&!legs&&!(style==='kick'&&(progress||actor.wind||actor.recoil));
    const cycle=march?stride/(.055*1.08*(sizes[role]||sizes[kind])*gait[0])%1:0;
    const bracing=role==='piker',zealot=role==='zealot',monk=role==='monk';
    const captive=e.order==='possessed',flayed=e.order==='flayed',demon=e.order==='infernal',
      large=e.order==='tormentor',bound=captive&&actor.bound,hook=e.order==='hook';
    const growth=flayed?ease(actor.emerge??1):0;
    const riseOut=demon?1-ease(actor.emerge??1):0,pickup=captive?ease(actor.pickup||0):0;
    const trialPose=(bound?1:0)|(actor.unarmed?2:0)|(actor.gutted?4:0)|(actor.bite?8:0);
    const width=large?1.12:demon?1.18:executioner?.96:e.heavy?.98:(e.ally||e.order==='nun')?.8:.9;
    const legWidth=large?1.36:demon?1.13:e.heavy?.98:e.ally?.89:.95;
    const headSize=large||demon?.98:flayed?1.14:executioner?.94:e.ally?.895:e.player?.89:.806;
    // Slowing a pursuer alters cadence, not the distance under a planted
    // foot. Blend out a partial step only as the actor comes to rest.
    const running=march?ease(moving/.4):sat(moving),bow=e.weapon==='bow',blocking=actor.block?1:0;
    const gifts=giftMask(actor);
    const grasping=!!(gifts&gift.tentacles);
    const extended=grasping||!!(gifts&gift.longarms);
    const armLength=flayed?1+growth*1.07:extended?1.65:1,armSpan=48.34*armLength;
    const casting=e.order==='bishop'&&actor.casting>0?ease((1.32-actor.casting)/.31)*ease(actor.casting/.22):0;
    const recoil=e.enemy?sat(actor.recoil||0):0;
    const winding=actor.wind>0&&actor.prep>0;
    const action=progress>0||dodge>0||casting>0||recoil>0||actor.wingGuard>0;
    const selected=combo===1&&e.offhandKey?e.offhandKey:e.weapon;
    const stab=!bow&&!armless&&(hook||captive||(actor.strike?actor.strike.style==='thrust':thrusts.has(selected)));
    const interval=action?0:(running>.03||hurt>0||actor.wind)?(gait?.024:e.enemy?.035:.026):
      (gifts||devotion)?.042:e.enemy?.102:.081;
    const ageSeconds=time-slot.time;
    if(slot.trialPose===trialPose&&slot.growth===growth&&slot.riseOut===riseOut&&slot.pickup===pickup&&slot.winding===winding&&slot.recoil===recoil&&slot.lost===lost&&slot.style===style&&slot.kickSide===kickSide&&
      (!legs||abs(slot.phase-phase)<.19)&&slot.suit===e&&slot.devotion===devotion&&slot.gifts===gifts&&slot.scale===S&&slot.tilt===tilt&&slot.blocking===blocking&&slot.action===action&&
      ageSeconds>=0&&ageSeconds<=interval&&abs(aim-slot.aim)<.055&&
      (!march||abs(slot.cycle-cycle)<.04)&&
      abs(slot.running-running)<.15&&abs(slot.hurt-hurt)<.18&&
      slot.combo===combo&&slot.stab===stab&&slot.frozenSwing===progress&&slot.frozenDodge===dodge){
      paint(context,slot,fit);
      return;
    }
    Object.assign(slot,{time,aim,lost,trialPose,growth,riseOut,pickup,rig:null,style,kickSide,phase,blocking,action,running,hurt,suit:e,gifts,devotion,tip:null,guard:null,winding,recoil,cycle,
      combo,stab,frozenSwing:progress,frozenDodge:dodge});
    // Keep the cost of large encounters bounded. The party, bosses and
    // all close-ups get curved lighting, rank-and-file keep flat shading.
    detail=!e.enemy||kind==='boss'||S>1.5;
    minX=W;maxX=0;minY=H;maxY=0;
    lightPoints.length=0;

    // Enemy tells extend anticipation; the hit remains on frame 40%.
    const wait=bow?.29:.17;
    const wind=winding&&!recoil;
    // A parry cancels the simulation swing. Start at contact nevertheless,
    // kick the weapon up and settle back to guard over the stun's first .24s.
    const deflect=recoil?ease((1-recoil)/.31)*ease(recoil/.69):0;
    const prepared=e.enemy&&actor.prep>0;
    const swing=recoil?.4+.6*(1-recoil):wind?wait*ease(1-actor.wind/actor.prep):
      prepared&&progress>0&&progress<.4?wait+(.4-wait)*progress/.4:progress;
    const pose=lost?injuryPose(actor,swing,lost,running):null;
    const spinning=!stab&&(actor.spin||actor.strike?.arc>=PI||combo===2&&(e.weapon==='angelLight'||actor.perks?.has('reach')));
    // Reserve her overhead wind-up for the long, narrow shockwave.
    const chop=!bow&&!spinning&&!stab&&!armless&&!demon&&!flayed&&(combo===2||e.heavy&&!arms&&(!executioner||actor.cleave));
    const mainSide=arms===2?-1:1;
    const reverse=mainSide<0||combo===1&&!chop;
    const hand=reverse?-1:1;
    const both=e.twoHanded&&!bow;
    const overhead=executioner&&both&&chop;
    // More weight delays the blade behind the step. All paths cross the
    // target at .40, even if a companion buff changes the swing's duration.
    const weight=bow||armless?0:executioner?1:e.heavy?.85:stab?(both?.46:.15):
      both||actor.strike?.style==='crush'||chains.has(selected)?.74:.29;
    const arc=recoil?.5:ease((swing-.4)/(.5-.143*weight)+.5);
    slot.sweep=!bow&&progress?{arc,chop,reverse}:null;
    // A thrust chambers along the weapon axis, extends at contact (40%),
    // then withdraws along the same line before easing back to guard.
    const attack=ease(swing/.18)*(1-ease((swing-(stab?.76:.67))/(stab?.24:.33)));
    // Split the circle between the pivoting hips and the arms. Both pass
    // through the aim direction on the simulation's 40% contact frame.
    const dir=aim+(spinning?hand*(arc-.5)*PI*attack:0);
    const launch=bow?0:stab?ease((swing-.18)/.22)*(1-ease((swing-.44)/.3)):sin(PI*arc)*attack;
    // The hips lead the blade, the shoulders follow through and the knees
    // absorb the remaining momentum. Hold the front foot until the body has
    // passed over it. Injuries keep their own locomotion and support leg.
    const footwork=!legs&&!armless&&!bow&&attack>0;
    const load=footwork?ease(swing/.16)*(1-ease((swing-.16)/.21)):0;
    const plant=footwork?ease((swing-.16)/.21)*(1-ease((swing-.64)/.34)):0;
    const press=plant*(1-deflect);
    const settle=footwork?ease((swing-.30)/.16)*(1-ease((swing-.50)/.34))*(1-deflect):0;
    const brace=overhead?1:weight*.53;
    const drawBow=bow?ease((swing-(gait?.105:.04))/(gait?.18:.255)):0;
    const nocking=bow&&gait?ease((swing-.075)/.04):attack;
    const release=bow?ease((swing-.4)/.13):0;
    const duck=sin(PI*dodge);
    const tread=march?(cycle-gait[1]*.5)*tau:0;
    const step=crawl?pose.crawlStep:legs?-.7*pose.air:march?-sin(tread)*running:sin(stride)*running;
    const sway=march?cos(tread)*running:0;
    const shift=march?gait[3]*sway:0;
    // The wounded torturer curls around the gash while recovering the blade.
    const wounded=large&&actor.gutted&&!crawl?1-attack*.78:0;
    const lunge=stab?launch:0;
    const crouch=.32*blocking+duck*.82+.32*launch+.22*hurt;
    const rhythm=sin(time*(gait?zealot?4.7:large?2.05:2.55:2.85));
    const inhale=(1-running)*(1-attack)*rhythm;
    const bite=flayed&&actor.bite?launch:0;
    const hipHeight=crawl?13+2*abs(pose.crawlStep)+inhale*.6-3*launch:
      68+growth*29-17*bite-32*pickup-14*riseOut+(bound?-8:0)+inhale*.7-abs(step)*4-14*crouch-4*lunge+(pose?pose.bounce:0)
      +brace*((overhead?2:-6)*load-6*plant-6*settle)
      +(march?(zealot?4.5:2.2)*sway*sway-2*(e.heavy?1:0)-4*wounded:0);
    const facing=front(dir),side=right(dir);
    // Allow attacking across the direction of travel and walking backwards.
    const travel=(!dodge&&running&&(actor.vx||actor.vy))?
      unit([actor.vx||0,actor.vy||0,0]):facing;
    const forwardSpeed=dot(facing,travel),sideSpeed=dot(side,travel);
    const ram=pose?.butt?pose.snap*28-pose.cock*8:0;
    const transfer=(stab?.7:brace)*(-7*load+5*press+6*settle)-deflect*9;
    const hips=add([0,0,hipHeight],facing,launch*6+lunge*9+duck*5-hurt*4+ram-(crawl?13:0)+transfer+(armless?10:43)*bite+growth*launch*15);
    let feet;
    if(march){
      for(let i=0;i<2;i++)hips[i]+=side[i]*(shift+(load-press)*3*hand);
      // Plant the lead foot before contact. Keep the rear foot where it
      // started, transferring weight over the new base of support.
      feet=[];
      for(const s of [-1,1]){
        const lead=s===(mainSide<0?1:-1);
        const travelStep=lead?plant*(1-running):0;
        const length=stab?28:monk?21:zealot?24:11+brace*14;
        const advance=-s*mainSide*(1-running)*(bow?12:8)+travelStep*length;
        const out=s*(gait[5]-running*2+travelStep*(e.heavy?5:3));
        const height=10+travelStep*(1-travelStep)*31;
        const foot=add(add([0,0,height],facing,advance),side,out);
        feet.push(marchingFoot(gait,cycle,s,travel,running,foot,dir,forwardSpeed<0?-1:1));
      }
      hips[2]=supportHeight(hips,side,large?12:7.55,feet);
    }
    const stance=[hips,side,facing,Z];
    const twist=armless?pose.kick*(pose.cock*.51-pose.snap*.33):
      bow?-.31-attack*(.42+.45*drawBow+.15*release):
      stab?hand*(.73*lunge-.26*attack):chop?-.27*attack-.18*load+.59*settle:
      hand*(attack*(arc*2-1)*.84+.23*press-.19*deflect);
    const torsoDir=dir+step*(march?.19*gait[6]:.23)*forwardSpeed+twist-.42*blocking;
    const lean=pickup*1.52+riseOut*.71+(bound?.4:large?.11:flayed?.42*growth+1.32*bite:0)+duck*.68+launch*.29-hurt*.42+.04*blocking+(pose?pose.lean:0)
      +brace*(-.24*load+.42*settle)-deflect*.48
      +(crawl?.49+.58*running-attack*.22:0)
      +(gait&&!armless?(zealot?.17+.29*launch:monk?-.055:hook?-.21*load+.22*launch:bracing?.12*launch:0)+.33*wounded:0);
    const upright=pose?add(Z,side,pose.roll):march?add(Z,side,shift*.017-wounded*.14):Z;
    const dual=!!e.secondary&&!bow,empty=e.weapon==='unarmed';
    const strikesLeft=dual&&(empty||reverse);
    const rightSwing=strikesLeft&&!chop?0:attack;
    const leftSwing=strikesLeft||chop&&!grasping?attack:0;
    // Keep the blade's offset point just above the stone at impact.
    // On the way back the guard comes towards the hip before the tip rises.
    const descent=overhead?ease((swing-.18)/.21):0;
    const drawBack=overhead?ease((swing-.56)/.26):0;
    const cleaveGrip=overhead?pos(stance,5+14*drawBack,16+41*descent-21*drawBack,68-56*descent+6*drawBack):null;
    // Rotate a wrist in yaw, pitch and roll. Blending two direction vectors
    // makes an almost antipodal recovery (notably the backhand) snap through
    // the body. The frame's +X is the working edge, +Z the shaft.
    function bladePose(s,type,drive){
      const torch=type==='torch',staff=type==='crozier';
      const paired=grasping&&dual;
      const raised=actor.inspect&&e.bladeRank;
      const heldHigh=raised?.76+e.bladeRank*.13:torch||staff?1.56:demon?.5-riseOut*.4:captive?-.44+.51*pickup:executioner?(both?.75:.31):bracing?.21:monk?1.19:zealot?.72:both?.91:paired?1.49:grasping?.93:crawl?.41:large?-.24:e.enemy?-.44:.58;
      const outward=raised?.61:(torch||staff)?.36:paired?1:dual?.84:bracing?.15:monk?.45:.56;
      const trailing=dual&&!drive&&!blocking?attack:0;
      const parry=blocking&&e.shield==='none';
      const x=parry?-s*(both?1:.6):s*outward;
      const y=parry?.06:staff?.21:(paired?.16:.63)-duck*1.6-trailing*.92;
      const z=parry?.92:heldHigh-step*s*(march?bracing?.042:.21*gait[6]:.29)+blocking*.32-duck*.65-trailing*.48;
      const restYaw=-Math.atan2(x,y);
      const restPitch=Math.atan2(z,sqrt(x*x+y*y))+(staff?casting*.14:0);
      const span=spinning?PI/2:min(1.78,actor.strike?.arc||1.48);
      const yawAim=overhead?-.76*drawBack:stab?0:chop?(dual?-s*.095:0):hand*(arc*2-1)*span;
      // The executioner's long edge would bury itself in the floor on
      // recovery, particularly when she is fighting from her knees.
      const sweep=executioner&&crawl?.085:.26;
      let pitchAim=stab?0:chop?1.36-1.92*ease(arc*1.49):sweep*(1-2*arc);
      if(e.bladeRank&&chop)pitchAim=max(pitchAim,-.5+.05*e.bladeRank);
      if(overhead){
        // The offset point of Verdict is 147 along the shaft and 16 along
        // the cutting edge. Its height is gripZ + 147 sin(p) - 16 cos(p).
        const bounce=6*ease((swing-.4)/.05)*(1-ease((swing-.45)/.09));
        const ground=Math.asin((2+bounce-cleaveGrip[2])/147.87)+.1084;
        const fall=ease((swing-.235)/.165);
        pitchAim=1.83+(ground-1.83)*fall;
      }
      pitchAim+=deflect*(overhead?1.32:.92);
      const yaw=dir+restYaw+(yawAim-restYaw)*drive;
      // Lower the point below the cut before crossing back to guard.
      // Otherwise the return looks like a second, untelegraphed blow.
      const returnLow=gait&&!stab&&!chop?.51*ease((swing-.57)/.17)*(1-ease((swing-.76)/.24)):0;
      const pitch=restPitch+(pitchAim-restPitch)*drive-returnLow;
      const axis=add(mul(front(yaw),cos(pitch)),Z,sin(pitch));
      // The derivative of front(yaw) is -right(yaw). Follow that tangent
      // during a sweep and turn the same blade down for an overhead blow.
      const lateral=right(yaw),down=cross(axis,lateral);
      const rake=Math.atan2(sweep,span*cos(pitch));
      const lead=stab?.52:chop?PI/2:hand>0?PI-rake:rake;
      const restRoll=staff?.15:executioner?.45:PI/2-s*.23;
      const roll=restRoll+(lead-restRoll)*drive;
      return [axis,add(mul(lateral,cos(roll)),down,sin(roll))];
    }
    const [mainAxis,mainEdge]=bladePose(mainSide,e.weapon,rightSwing);
    const [otherAxis,otherEdge]=dual?bladePose(-1,e.offhandKey,leftSwing):[null,null];
    // Hold the full extension across the 40% hit frame, long enough for a
    // fast weapon to show the open elbow even at a modest frame rate.
    const extension=(extended||gait)&&!armless&&!bow?ease((swing-.18)/.19)*(1-ease((swing-.445)/.21)):0;
    const gap=both?(monk?27:bracing?30:gripGap(e.weapon)):0;
    const shoulderOffset=large?25:demon?20:e.heavy?19:17;
    let body=axes(hips,add(add(upright,facing,lean),travel,running*(march?gait[4]:.2)),right(torsoDir));
    const drive=(extended||gait)&&both?unit(add(facing,mainAxis,.52)):null;
    if(drive&&extension)body=shoulderLead(body,drive,mainAxis,gap,width,extension);
    const torso=sized(body,width,e.ally?.883:.94,1.14);
    const heading=add(pos(torso,0,2,e.ally?35.5:33.8),Z,inhale*.48);
    const liftGaze=bound?-.42:flayed?.42+.67*bite:demon?.24:pose?.butt?.1-pose.snap*1.52:tilt<.3?.095:e.ally?.36:e.player?.31:.1;
    const gazeLead=aim===targetDir?0:max(-.56,min(.56,Math.atan2(sin(targetDir-aim),cos(targetDir-aim))));
    const gaze=axes(heading,add(Z,facing,lean*(march?.17:.33)-liftGaze),right(dir+gazeLead+twist*(gait&&bow?.06:.18)+step*(march?.033:.096)));
    const head=sized(gaze,headSize);
    if(!crawl)backPiece(e,torso,time,running,duck,twist,travel,
      solace>6||ruin>6||gifts&(gift.grace|gift.horns),min(6,max(0,solace-12)),actor.wingGuard);
    if(solace>18)seraph(torso,head,solace,time);
    if(ruin>24)for(const s of [-1,1]){
      const root=pos(torso,11*s,-9,21),beat=sin(time*2.7)*.23+running*.32;
      const frame=axes(root,torso[3],add(torso[1],torso[2],-s*beat));
      draw(part('blood-wing/'+s+'/'+ruin,m=>bloodWing(m,s,ruin-24)),frame);
    }
    if(ruin>9){
      const stage=min(3,ruin-9);
      draw(part('spine/'+stage,m=>dorsalThorns(m,stage)),torso);
    }
    if(demon&&!crawl)whipTail(stance,time,running,duck,6);
    if(ruin>12)whipTail(stance,time,running,duck,ruin-12);
    const robes=templeColors[e.order]?[]:null;
    if(!robes)draw(e.skirt,sized(stance,legWidth,.94,crawl?.51:1.13));
    draw(e.chest,torso);
    if(large&&actor.gutted){
      const shake=sin(time*10+step)*.04;
      draw(e.gash,sized(torso,1,1+abs(shake),1+shake));
    }
    if(demon)glimmer(pos(torso,0,18,22),'#ff5015',23+4*rhythm);
    if(actor.gear?.styles?.chest===sealStyles.chest&&torso[2][1]>.23){
      glimmer(pos(torso,0,18,23),'#c94106',11+sin(time*2.7));
    }
    if(gifts&gift.marble)draw(part('marble-heart',marbleChest),torso);
    if(spiral)chaosLimbs(stance,torso,time,running,spiral,gifts&gift.marble);
    // The quiver belongs to the bow, independently of the Friend's body armour.
    if(bow)draw(part('quiver',m=>{
      fold(m,[[-11,8.9,3,1.56],[-5.64,11.77,9,2.12],[1,13.74,17,2.26],
        [9,12.48,25,2.19],[14,8.84,29,2.92]],Y,leather,hide,.24);
      m.rod([.38,14.52,13.87],[3.8,14.51,16.72],.53,brass,.46,4);
      m.rod([-9,-12,6],[11,-14,34],5,hide,6,10);
      m.rod([6,-13.52,27],[8,-13.68,30],6.21,leather,6.21,10);
      m.rod([9,-14,31],[11,-14,34],6.42,gilt,6.38);
      for(let j=0;j<4;j++){
        const p=[11+j*1.5,-11-j*2.4,31],q=add(p,[8,0,12+j%2*4]);
        m.rod(p,q,.63,hide);
        m.rod(lerp(p,q,.63),q,.74,bone,1.8,4);
      }
    }),torso);
    if(e.ally)friendPortrait(head,torso,e,actor.gear?.styles?.helm,time,running,devotion);
    else draw(e.helmet,head);
    if(e.jaw){
      const open=demon?.47+.38*launch:.76+.13*rhythm+.72*attack-1.11*bite;
      draw(e.jaw,axes(pos(head,0,1,1),add(head[3],head[2],open),head[1]));
      if(demon)for(const s of [-1,1])glimmer(pos(head,s*5,16,11),'#ff4608',13+2*rhythm);
    }
    if(executioner)headsmanHair(head,torso,time,running,settle-.48*load-.71*deflect);
    if(ruin){
      const stage=min(6,ruin);
      draw(part('maw/'+stage,m=>redMaw(m,stage)),head);
    }
    if(solace)radiantHead(head,time,solace,!!(gifts&gift.horns),ruin>3,e.helm==='bare');
    if(gifts&gift.horns)horns(head,e,time,solace);
    if(spiral>21)basilisk(head,spiral,time);
    if(gifts&gift.cinders)for(const s of [-1,1])hornFire(head,time,s);
    if(gifts&gift.grace){
      const lift=gifts&gift.horns?66:solace>6||spiral>21?55:e.plume?51:40;
      grace(head,time,lift);
      if(gifts&gift.chorus)chorus(head,time,lift);
    }
    for(const s of [-1,1]){
      const leg=(s<0?e.left:e.right)||e;
      const hip=pos(stance,(large?12:demon?10:7.55)*s);
      if(legs&(s<0?4:8)){
        const end=pos(stance,12*s,-6-pose.air*7,crawl?-5:-14);
        link(leg.thigh,end,hip,side,23,legWidth);
        draw(part('torn-cuff',tornCuff),axes(end,sub(end,hip),side));
        // A torn hem follows the short thigh, never an invisible shin.
        if(robes)robes.push([hip,lerp(hip,end,.43),end]);
        continue;
      }
      let ankle,knee,foot;
      if(feet){
        ({ankle,foot}=feet[s<0?0:1]);
        knee=bend(hip,ankle,add(facing,side,s*(e.heavy?.39:.18)),30.33);
      }else{
        const leading=s===(reverse&&e.offhandKey?1:-1);
        const advance=plant*(1-running);
        const emergeStep=sin(PI*riseOut);
        const strideForward=s*(step*25*forwardSpeed-(1-running)*8-(footwork?0:launch*6)-duck*18)
          +advance*(leading?(stab?28:6+13*brace):-3)+s*(riseOut*14-13*pickup);
        const strideSide=s*((large?16:demon?14:10.25)-3*running+3*crouch+step*14*sideSpeed+advance*brace*4);
        const lift=max(0,cos(stride)*s)*running+(leading?.44*plant*(1-plant)*4*(1-running):0);
        ankle=add(add([0,0,10+lift*17+duck*(s===1?10:4)+(s===1?18*emergeStep:0)],side,strideSide),facing,strideForward);
        if(pose&&(pose.hop||pose.kick)){
          ({ankle,knee,foot}=pivotLeg(pose,s,hip,side,facing,dir,ankle));
        }else{
          knee=bend(hip,ankle,add(facing,side,s*.23),30.33+growth*16);
          foot=axes(ankle,add(Z,facing,lift*.62),right(dir-s*.21-sideSpeed*.48*running));
        }
      }
      if(robes)robes.push([hip,knee,ankle]);
      draw(leg.boot,sized(foot,legWidth,.96,1));
      if(leg.relic)glimmer(pos(foot,0,0,4),leg.relic==='angelStep'?'#c3831e':'#a21c10',14);
      link(leg.thigh,knee,hip,side,23,legWidth);
      link(leg.shin,ankle,knee,side,23,legWidth);
      if(gifts&gift.blink)blink(ankle,side,knee,s,travel,max(duck,running),time);
      if(gifts&gift.rift)riftShards(ankle,time,s);
      if(spiral>18){
        const gaze=axes(add(knee,facing,6.1),add(Z,facing,-.38),side);
        livingEye(gaze,time+s,.18+min(3,spiral-18)*.17);
      }
      if(ruin>21){
        const stage=min(3,ruin-21);
        const mesh=part('spur/'+s+'/'+stage,m=>greaveSpikes(m,s,stage));
        draw(mesh,axes(ankle,sub(knee,ankle),side));
      }
    }

    if(robes)robe(e,stance,robes,time,running);

    // On polearms and long swords the second palm is constrained to the same
    // shaft. Ordinary paired weapons descend together on the finisher. With
    // independent tentacles, the idle weapon stays clear of the active one.
    const age=attack*(arc*2-1);
    function thrustGrip(){
      // Extension is measured in the floor plane. Compensate the shifting
      // hips vertically, so the spear point remains on the target line.
      // Leave the rear hand room to fold beside the chest as the spear
      // withdraws. The full thrust is solved from the shoulders below.
      const start=extended?(both?42:25):(both?24:15);
      const reach=start+lunge*((both?56:58)-start);
      const [offset,height]=thrustLine(both,strikesLeft);
      const p=pos(stance,extended&&both?5:bracing&&both?-21:offset,reach,0);
      p[2]=bracing?81:height;
      return p;
    }
    const hands=[];
    let upperGrip,lowerGrip;
    if(both){
      const held=e.order==='bishop'?pos(torso,21-12*casting,24,8+45*casting):
        bracing?pos(torso,16,43-step,19+step*1.6):
        monk?pos(torso,14,30,31+step*2):pos(torso,10,30-step*3,14+step*2);
      let aim;
      if(overhead)aim=cleaveGrip;
      else if(stab)aim=thrustGrip();
      else if(chop)aim=pos(stance,2,19+26*ease(arc*2),49-(extended?43:35)*arc);
      else aim=pos(stance,4*(1-launch)-hand*age*18,26+16*launch,27-6*age);
      upperGrip=blocking?pos(stance,-3,35,34):lerp(held,aim,attack);
      if(extended&&stab){
        const longRest=lerp(pos(torso,0,0,27),held,armLength);
        longRest[2]-=13;
        upperGrip=lerp(longRest,aim,attack);
      }else if(extended){
        // Advance both contact points together. Stretching each arm from its
        // own shoulder would pull the lower palm away from the weapon shaft.
        upperGrip=lerp(pos(torso,0,0,27),upperGrip,armLength);
        upperGrip[2]-=13*(1-attack);
      }
      if(extended||executioner||blocking||gait){
        // The long pike already spans the lane. Hold the rear elbow bent
        // so the point stops at the marked range when the step lands.
        upperGrip=pairedGrip(torso,upperGrip,drive||facing,mainAxis,gap,armSpan,bracing?.14*extension:extension,shoulderOffset);
      }
      lowerGrip=add(upperGrip,mainAxis,-gap);
    }
    const pendulum=march?-gait[6]*sin(tread-.29)*running:step;
    for(const s of [-1,1]){
      const arm=(s<0?e.left:e.right)||e;
      const shoulder=pos(torso,shoulderOffset*s,0,27);
      if(arms&(s<0?1:2)){
        const end=pos(torso,(large?36:e.heavy?28:23)*s,1,18);
        link(arm.sleeve,end,shoulder,side,20,width);
        draw(part('torn-cuff',tornCuff),axes(end,sub(end,shoulder),side));
        hands.push(null);
        continue;
      }
      const palm=bow?
        pos(torso,s*20,s===-1?30+pendulum*5:11-pendulum*12,s===-1?4+pendulum*3:-6+pendulum*4):
        pos(torso,s*(large?39:e.heavy?30:25),17-s*pendulum*12*forwardSpeed+(s===-1?6:0),-4+s*pendulum*5+inhale*.28);
      if(gait&&!crawl){
        if(zealot&&s===mainSide)palm[2]+=17;
        if(hook&&s===mainSide)palm[2]+=11;
        if(large&&s!==mainSide&&wounded){
          const wound=pos(torso,-11,32,-1);
          for(let i=0;i<3;i++)palm[i]+=(wound[i]-palm[i])*wounded;
        }
      }
      if(crawl){
        // Palms plant alternately. The supporting hand pulls the body through,
        // the other reaches forward and gets out of the way of a cut.
        const cycle=phase+(s>0?PI:0),pull=min(1,running*3);
        const point=pos(stance,24*s,22+20*sin(cycle)*pull,0);
        point[2]=6+(bow&&s<0?14:s===mainSide?8:0)+14*max(0,cos(cycle))*pull;
        for(let i=0;i<3;i++)palm[i]=point[i];
      }
      if(arms&&casting){
        const spell=pos(torso,9*s,24,51);
        for(let i=0;i<3;i++)palm[i]+=(spell[i]-palm[i])*casting;
      }
      let goal,blend=attack;
      const striking=s===(strikesLeft?-1:mainSide)||(dual&&chop&&!grasping);
      if(pickup){
        const graspPoint=add(add([0,0,6],facing,12),side,10);
        goal=s===1?graspPoint:pos(stance,-31,-17,13);
        blend=pickup;
      }else if(bound){
        goal=pos(stance,s*56,-9,45+1.3*rhythm);blend=1;
      }else if(flayed&&!armless){
        const peel=1-growth;
        const hang=pos(torso,s*(37+8*cos(time*3+s)),18-step*s*26,-37+step*13*s);
        const sweep=pos(stance,s*(15+39*(1-launch)),12+launch*93,22-14*age);
        const spread=pos(stance,s*66,-13,1);
        const handsUp=pos(torso,s*(8+23*growth),29,31-growth*28);
        goal=lerp(lerp(hang,actor.bite?spread:striking?sweep:spread,attack),handsUp,peel);
        goal=strikingHand(shoulder,goal,goal,facing,armSpan,striking&&!actor.bite?launch:0);
        blend=1;
      }else if(bow&&gait){
        // Raise the bow, draw to the cheek, then let the fingers trail
        // behind while the bow hand holds its line a little longer.
        const nock=pos(stance,7,8,39);
        goal=s<0?pos(stance,7,47+12*drawBow,39-4*release):
          add(add(nock,facing,28*(1-drawBow)-13*release),side,8*release);
        blend=ease(swing/.115)*(1-ease((swing-(s<0?.65:.54))/(s<0?.35:.46)));
      }else if(bow){
        // The bow hand points downrange, the drawing hand anchors beside
        // the jaw. After release the fingers follow the cheek backwards.
        goal=s<0?pos(stance,6,49+10*drawBow,39-3*release):
          pos(stance,9+5*release,28-21*drawBow-13*release,39-4*release);
      }else if(both){
        goal=s===1?upperGrip:lowerGrip;
        // A crawling monk plants his left hand, then takes a second
        // grip on the staff for the strike or the Bishop's spell.
        blend=crawl&&s<0?max(attack,casting):1;
      }else if(blocking){
        if(e.shield==='none')goal=pos(stance,s*13,27,22+s*3);
        else goal=s===1?pos(stance,24,9,12):pos(stance,-4,36,23);
        blend=1;
      }else if(striking){
        if(hook){
          // Cock the casting arm high. The leash hand braces by the hip as
          // the dagger reaches full travel, then rises to gather slack.
          const recoil=ease((swing-.45)/.22);
          goal=pos(stance,s*(27-17*launch),-11+18*recoil+54*launch,43-23*launch-25*recoil);
        }else if(stab)goal=thrustGrip();
        else if(empty&&!dual)goal=pos(stance,9*s,17+37*launch,30);
        else if(chop&&gait){
          const drop=ease((swing-.18)/.35);
          goal=pos(stance,s*(large?27:18),3+39*ease(arc*2),61-56*drop);
        }else if(chop)goal=pos(stance,s*((dual?14:6)+10*(1-ease(arc*2))),10+35*ease(arc*2),52-40*arc);
        else goal=pos(stance,11*s*(1-launch)-hand*age*25,24+20*launch,27-8*age);
      }else{
        // Counterbalance with the free arm. Keep the other weapon outside
        // the cut, including when a long forearm would fold up past the ear.
        goal=hook?pos(torso,s*25,22-19*launch,17-19*launch):
          large?pos(torso,s*39,19-24*launch,5+7*load):
          pos(torso,(dual?29+6*plant:23)*s,dual?11-13*plant:10-21*lunge,dual?3+11*load:8);
        if(dual)blend=ease(swing/.14)*(1-ease((swing-.5)/.4));
      }
      let wrist=lerp(palm,goal,blend);
      if(gait&&(!both||blend<1)){
        // A straight arm still has a little give. In particular a monk
        // losing a hand can no longer reach past the end of his forearm.
        if(striking&&!bow&&!armless&&extension){
          const push=add(add(shoulder,facing,armSpan),Z,chop?-9:hook?-4:0);
          wrist=lerp(wrist,push,extension*(chop?.72:1));
        }
        const d=sub(wrist,shoulder);
        if(dot(d,d)>armSpan*armSpan)wrist=add(shoulder,unit(d),armSpan);
      }
      if(e.spikes&&dodge&&s<0)wrist=lerp(wrist,pos(stance,-2,49,12),ease(duck*1.8));
      if(extended&&!both&&!bow){
        wrist=striking&&!blocking?lerp(lerp(shoulder,palm,armLength),goal,attack):
          lerp(shoulder,wrist,armLength);
        const hang=blocking?0:1-attack;
        wrist=add(wrist,side,s*5.8*hang);
        wrist[2]=max(16,wrist[2]+(grasping?11:-11)*hang);
        if(grasping){
          const drive=s===1?rightSwing:leftSwing;
          wrist[2]+=(dual?19:7)*(1-drive);
          wrist=add(wrist,side,s*(dual?15:8)*(1-drive));
          if(dual&&!blocking)wrist=add(wrist,facing,-17*(1-drive));
        }
        wrist=strikingHand(shoulder,wrist,goal,facing,armSpan,striking?extension:0);
      }
      let pole=add(add(mul(body[1],s*.94),body[2],-.78),Z,-.9);
      if(bow&&s>0)pole=lerp(pole,add(add(mul(facing,-.75),side,1),Z,-.03),attack);
      let elbow;
      if(grasping){
        const second=s===-1&&dual;
        const axis=second?otherAxis:s===1?mainAxis:Z;
        const edge=second?otherEdge:s===1?mainEdge:side;
        const tension=striking?extension:0;
        const free=s===1?empty:!dual&&e.shield==='none';
        if(free&&!blocking){
          wrist=add(add(wrist,side,s*(18+4*sin(time*3.13))),facing,-21);
          wrist[2]+=7*cos(time*2.58+s);
        }
        elbow=grasp(s,shoulder,wrist,side,facing,axis,edge,time,tension,gifts,free);
      }else{
        elbow=bend(shoulder,wrist,pole,armSpan/2);
        link(arm.sleeve,elbow,shoulder,side,20,width);
        link(arm.bracer,wrist,elbow,side,20,width);
      }
      const cap=sized(axes(shoulder,lerp(unit(sub(shoulder,elbow)),Z,.62),torso[1]),width);
      const grip=gait&&!bow&&!armless&&(both||striking);
      const fist=sized(grip?axes(wrist,mainAxis,body[1]):[wrist,side,facing,Z],legWidth);
      draw(arm.shoulder,cap);
      if(!grasping)draw(arm.fist,fist);
      if(ruin>6){
        const stage=min(6,ruin-6);
        draw(part('spikes/'+s+'/'+stage,m=>shoulderThorns(m,s,stage)),cap);
      }
      if(gifts&gift.marble)draw(part('marble-cap-'+s,m=>marbleShoulder(m,s)),cap);
      if(gifts&gift.mirror)draw(part('mirror-'+s,m=>mirrorScales(m,s)),cap);
      if(gifts&gift.bloodbond&&!grasping){
        const wrap=part('blood-wrap',bloodWrap);
        link(wrap,wrist,elbow,side,20);link(wrap,elbow,shoulder,side,20);
        glimmer(elbow,'#b20f02',19+2.18*cos(time*8+s));
      }
      if(gifts&gift.claws){
        if(!grasping)link(part('claw-bracer-'+s,m=>clawBracer(m,s)),wrist,elbow,side,20);
        draw(part('talons-'+s,m=>talons(m,s)),fist);
        glimmer(lerp(wrist,elbow,.44),'#9e0d05',13+1.69*sin(time*8+s));
      }
      hands.push(wrist);
    }
    const [leftHand,rightHand]=hands;
    if(captive||flayed)slot.rig=[leftHand,rightHand,pos(torso,0,12,22)];
    if(flayed&&growth<1)shedSkin(torso,hands,growth);
    if(bow){
      const tilt=(-.85+.78*attack)+step*.12-(crawl?1.87*(1-attack):0);
      const bowFrame=axes(leftHand,add(Z,side,-tilt),add(side,Z,tilt));
      const bendStep=Math.round(8*drawBow*(1-ease((swing-.4)/.055)));
      draw(drawnBow(e.hand,bendStep),bowFrame);
      const line=freeMesh;line.v.length=0;line.f.length=0;
      // The bowstring leaves the fingers. It overshoots the brace height
      // once, while the elbow is still travelling away from the bow.
      const snap=max(0,swing-.4);
      const vibration=sin(snap*58)*4*(1-ease(snap/.25));
      const nock=lerp(pos(bowFrame,0,-10+vibration),rightHand,nocking*(1-ease(snap/.055)));
      for(const s of [-1,1]){
        const tip=pos(bowFrame,0,-10-14*bendStep/8,39*s*(1-.216*bendStep/8));
        line.rod(tip,nock,.59,e.ally?white:bone,.5,3);
      }
      if(nocking>.04&&swing<.4){
        const tip=add(nock,facing,53);
        line.rod(nock,tip,.78,leather);
        line.rod(tip,add(tip,facing,6),2.2,e.ally?ice:red,.12);
      }
      draw(line,[O,X,Y,Z]);
    }else if(armless){
      if(casting){
        const focus=add(head[0],Z,53);
        draw(part('sermon-flame',fireMesh),axes(focus,Z,side),casting*.53);
        glimmer(focus,'#ff401e',43*casting);
      }
    }else{
      const primary=mainSide===1?rightHand:leftHand;
      const weaponFrame=axes(primary,mainAxis,mainEdge);
      const offFrame=dual?axes(leftHand,otherAxis,otherEdge):null;
      if(e.player&&progress&&!chains.has(strikesLeft?e.offhandKey:e.weapon))slot.tip=strikesLeft?
        bladeTip(e.secondary,offFrame):bladeTip(e.hand,weaponFrame);
      if(blocking){
        if(!empty)slot.guard=pos(weaponFrame,0,0,both?19:24);
        else if(dual)slot.guard=pos(offFrame,0,0,24);
      }
      if(hook)slot.tip=castDagger(e.hand,weaponFrame,actor,time,launch,attack);
      else if(!flayed&&!(captive&&(bound||actor.unarmed))){
        weaponPose(e.hand,e.weapon,weaponFrame,time,rightSwing);
        if(demon)furnaceFlame(weaponFrame,time,attack);
        if(tribunalWeapons[e.order])slot.tip=bladeTip(e.hand,weaponFrame);
      }
      if(executioner&&both&&actor.cleave&&(wind||progress>0&&progress<.63)){
        const charge=wind?ease(1-actor.wind/actor.prep):1-ease((progress-.4)/.23);
        if(charge)glimmer(pos(weaponFrame,0,0,28),'#ff3e0d',37*charge);
        for(let i=0;i<5;i++){
          const heat=sat(charge*5-i);
          if(heat)glimmer(pos(weaponFrame,0,0,50+13*i),'#ff420d',heat*15);
        }
      }
      if(e.order==='bishop'){
        const orb=add(primary,mainAxis,78);
        glimmer(orb,'#ff3612',14+casting*34+sin(time*8)*2);
        if(casting)glimmer(add(orb,mainAxis,27),'#ffa020',26*casting);
      }
      if(dual)weaponPose(e.secondary,e.offhandKey,offFrame,time,leftSwing);
      else if(!both&&e.shield!=='none'){
        const charge=e.spikes?ease(duck*1.8):0;
        const angle=torsoDir+(blocking?.42:.43)*(1-charge);
        const guard=add(leftHand,front(angle),5);
        const frame=axes(guard,add(Z,front(angle),blocking?-.42:-.25*(1-charge)),right(angle));
        draw(e.offhand,frame);
        if(blocking)slot.guard=pos(frame,0,10,e.shield==='round'?0:5);
      }
    }
    finish(context,slot,sizes[e.order]||sizes[kind]||1,fit);
  }
  // Inventory and world drops use the same meshes as the live actor. Frame
  // each isolated item at higher resolution for small previews and the codex.
  const iconSlots=new Map();
  function drawItem(context,gear,key){
    if(!gear||!key)return false;
    const kind=gear.kind||(gear.weapon==='bow'?'ally':'hero');
    const suit=loadout(kind,gear);
    const id=suit.key+'/'+key;
    if(iconSlots.has(id)){
      paint(context,iconSlots.get(id),58);
      return true;
    }
    const surfaceScale=S,oldTilt=tilt,oldRise=rise;
    try {
      detail=true;
      S=key==='weapon'?2.1:key==='back'?2.6:4.6;
      minX=W;maxX=0;minY=H;maxY=0;
      lightPoints.length=0;
      const bitmap=document.createElement('canvas');
      const slot={bitmap,ctx:bitmap.getContext('2d',{willReadFrequently:true})};
      // Look straight into the visor and belt, not down into the
      // empty shells. The shared field projection is restored below.
      if(gear.styles?.[key]===sealStyles[key]&&sealStyles[key]){
        tilt=key==='boots'?.37:.22;rise=sqrt(1-tilt*tilt);
      }
      const gearAxis=key==='boots'?1.03:1.34;
      const frontView=(x=0,y=0,z=0)=>axes([x,y,z],Z,right(gearAxis));
      const left=suit.left||suit,rightSide=suit.right||suit;
      switch(key){
        case 'weapon':{
          if(suit.weapon==='unarmed')draw(rightSide.fist,frontView());
          else{
            const upright=unit([1,-.62,.785]);
            const wide=unit([1,.62,-.785]);
            const hint=suit.weapon==='bow'?Y:wide;
            const frame=axes([0,0,14],upright,hint);
            weaponPose(suit.hand,suit.weapon,frame,.62,0,true);
            if(suit.weapon==='bow'){
              const string=part('bow-string',m=>m.rod([0,-10,-39],[0,-10,39],.51,white));
              draw(string,frame);
            }
          }
          break;
        }
        case 'shield':draw(suit.offhand,frontView());break;
        case 'helm':{
          const id=gear.styles?.helm;
          const mesh=id&&id!=='salet'&&id!==sealStyles.helm?
            part('helm-icon/'+id,m=>historicHead(m,id,false,true)):suit.helmet;
          draw(mesh,frontView());
          break;
        }
        case 'chest':draw(suit.chest,frontView());break;
        case 'legs':
          if(gear.styles?.legs===sealStyles.legs){draw(suit.skirt,frontView());break;}
          for(const [s,leg] of [[-1,left],[1,rightSide]]){
            draw(leg.thigh,frontView(s*8,0,0));
            if(gear.parts?.leftThigh!=='rags'&&gear.armor!=='rags'){
              draw(leg.shin,frontView(s*9,0,-19),.85);
            }
          }
          draw(suit.skirt,frontView(0,0,23));
          break;
        case 'boots':
          for(const [s,leg] of [[-1,left],[1,rightSide]]){
            draw(leg.boot,frontView(s*9,0,s*3));
            draw(equipment(kind,{...gear,armor:gear.parts?.leftBoot||gear.armor}).shin,
              frontView(s*9,0,s*3),.67);
          }
          break;
        case 'arms':
          for(const [s,arm] of [[-1,left],[1,rightSide]]){
            draw(arm.bracer,frontView(12*s,0,-16));
            draw(arm.sleeve,frontView(12*s));
            draw(arm.shoulder,frontView(12*s,0,20));
          }
          break;
        case 'gloves':
          for(const [s,arm] of [[-1,left],[1,rightSide]]){
            if(gear.styles?.gloves!==sealStyles.gloves){
              draw(equipment(kind,{...gear,armor:gear.parts?.leftFist||gear.armor}).bracer,
                frontView(s*8,0,0),.53);
            }
            draw(arm.fist,frontView(s*8,0,-1));
          }
          break;
        case 'back':
          if(suit.back==='cape')mantle(suit,axes([0,0,35],Z,right(-1.38)),.47,0,0,0,Y);
          else backPiece(suit,frontView(),.38);
          break;
        default:return false;
      }
      if(minX>=maxX||minY>=maxY)return false;
      finish(context,slot,1,58);
      if(iconSlots.size>=120)iconSlots.delete(iconSlots.keys().next().value);
      iconSlots.set(id,slot);
      return true;
    }finally{
      S=surfaceScale;tilt=oldTilt;rise=oldRise;
    }
  }
  window.drawItem=drawItem;
  window.drawModel=(context,actor,time=0,size=196)=>{
    const previous=S,oldTilt=tilt,oldRise=rise,oldOrigin=cy;
    try{
      // Inspect the outfit closer to eye level. Lights and the depth test
      // share the projection, so a halo cannot drift away from the head.
      if(actor.inspect){tilt=.23;rise=.9732;}
      // Larger sample buffers for inventory previews. Keep the safe field of
      // view for moving characters and extended polearms.
      if(!actor.swing&&!actor.moving&&!actor.dodge){
        S=actor.gear?.twoHanded||shaftTypes.has(actor.gear?.weapon)?2.82:3.88;
        if(giftMask(actor)&(gift.longarms|gift.tentacles))S=min(S,2.82);
        if(actor.gear?.devotion?.solace>24||actor.gear?.devotion?.ruin>24)S=min(S,2.79);
        if(actor.gear?.order==='bishop'||actor.gear?.order==='executioner')S=2.04;
        if(actor.gear?.bladeRank)S=min(S,3.37-.27*actor.gear.bladeRank);
        if(actor.inspect&&S===3.88){
          // Guard raises the long single-handed blade above the helmet.
          const highGuard=actor.block&&actor.gear?.weapon==='ironSword';
          S=highGuard||giftMask(actor)||devotionKey(actor)?3.54:4.48;
        }
      }else S=1.82;
      // In the study, keep one resolution through anticipation, contact
      // and recovery. Leave headroom for the staff and overhead strikes.
      if(actor.study)S=actor.study.resolution;
      // Keep the entire length of a thrown dagger inside the rasterizer.
      if(actor.gear?.order==='hook')S=actor.swing?1.5:3.88;
      if(actor.gear?.order==='flayed')S=min(S,3.15);
      if(actor.gear?.order==='piker')S=1.72;
      if(actor.gear?.order==='infernal')S=min(S,2.1);
      // The shoulder view crops the legs outside the visible area. Use
      // the entire depth buffer for the upper body, down to the belt.
      if(actor.closeUp){S=6.5;cy=937;}
      drawActor(context,actor,time,size);
    }finally{
      S=previous;cy=oldOrigin;tilt=oldTilt;rise=oldRise;
    }
  };
  window.drawActor=drawActor;
})();
