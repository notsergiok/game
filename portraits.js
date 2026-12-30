'use strict';
// Paint only when the party changes. The two small bitmaps are reused by
// the HUD, dialogue, equipment tabs and the transformation preview.
const faceSheet=document.querySelector('#faces');
let faceKey='';
function faceArt(friend,levels,gifts){
  const c=document.createElement('canvas');c.width=c.height=216;
  const p=c.getContext('2d'),size=faceSheet.naturalWidth/2;
  p.scale(2.16,2.16);
  p.drawImage(faceSheet,friend?size:0,0,size,faceSheet.naturalHeight,0,0,100,100);
  const tone=n=>Math.min(1,n/18),late=n=>Math.max(0,(n-18)/12);
  const gold=tone(levels.solace),ash=tone(levels.ruin),voidEye=tone(levels.spiral);
  const eyes=friend?[[34,38],[53,34]]:[[55,31],[75,35]];
  const aura=(x,y,r,color,strength)=>{
    const g=p.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color+'00');
    p.save();p.globalCompositeOperation='lighter';p.globalAlpha=strength;p.fillStyle=g;p.fillRect(x-r,y-r,2*r,2*r);p.restore();
  };
  function path(points,color,width=1,fill=''){
    p.beginPath();for(const [x,y] of points)p.lineTo(x,y);
    if(fill){p.fillStyle=fill;p.fill();}
    p.strokeStyle=color;p.lineWidth=width;p.stroke();
  }
  function gem(x,y,r,color){
    aura(x,y,r*3.4,color,.7);
    p.fillStyle=color;p.beginPath();p.arc(x,y,r,0,Math.PI*2);p.fill();
    p.fillStyle='#fffbda';p.fillRect(x-r*.44,y-r*.72,r*.72,r*.72);
  }
  // The decoration follows the contours of the two faces, in a 100 × 100 grid.
  function curve(points,stroke,width,fill){
    p.beginPath();p.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=6)p.bezierCurveTo(...points.slice(i,i+6));
    if(fill){p.fillStyle=fill;p.fill();}
    p.strokeStyle=stroke;p.lineWidth=width;p.stroke();
  }
  function metal(x,y,w,h,colors){
    const g=p.createLinearGradient(x,y,x+w,y+h);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    return g;
  }
  p.lineCap='round';p.lineJoin='round';
  const warm=!friend&&gifts.includes('grace'),horns=!friend&&gifts.includes('horns');
  if(gold||warm){
    const s=friend?.29:1;
    aura(friend?61:31,15,37,'#ffd688',s*(.23+.46*gold));
    if(warm||gold>.43&&!friend){
      p.save();p.translate(52,13);p.rotate(.14);
      p.strokeStyle='#ffdc7e';p.shadowBlur=10;p.shadowColor='#ffbf4a';
      for(const h of [6,8]){
        p.lineWidth=h===6?1.35:.38;
        p.beginPath();p.ellipse(0,0,h===6?36:39,h,0,0,Math.PI*2);p.stroke();
      }
      p.restore();
    }
    if(!friend){
      for(const side of [-1,1]){
        p.save();p.translate(side<0?51:77,side<0?27:32);p.scale(-side,1);
        p.globalAlpha=.6+.4*gold;
        for(let i=0;i<Math.floor(1+gold*6);i++){
          p.save();p.translate(-i*1.35,i*1.64);
          p.rotate(-.07*i+.12);p.scale(.62+.48*gold-i*.042,1);
          const leaf=metal(-7,-8,-1,7,['#472812','#ffe898','#be7a32','#fcdf8b','#87431d']);
          curve([2,0,-8,-2,-13,0,-23,-15,-21,-4,-16,4,2,0], '#f5cb6f',.42,leaf);
          curve([1,0,-9,-1,-15,-3,-21,-12],'#ffffbf',.45);p.restore();
        }
        p.restore();
      }
      if(gold>.25){
        path([[59,22],[63,14],[66,22],[62,29],[59,22]],'#ffce72',.6,'#74451b');
        gem(62,21,1.3+gold,'#ffd174');
      }
    }else gem(71,45,1+gold*1.4,'#ffd582');
  }
  if(ash||horns){
    aura(friend?20:80,53,39,'#c12611',(friend?.19:1)*(.28+ash*.58));
    if(!friend){
      p.save();p.globalCompositeOperation='multiply';p.globalAlpha=.6*ash;
      p.fillStyle='#dd4731';p.fillRect(0,0,100,100);p.restore();
      for(const side of [-1,1]){
        p.save();p.translate(side<0?44:80,side<0?25:29);p.scale(-side,1);
        for(let i=0;i<Math.ceil(ash*4);i++){
          const y=4+i*4.4;
          const scar=[[1+i*.7,y],[-4,y+2+i*.55],[-5-i,y+6],[-10-i*.65,y+8],[-14-i*2,y+7]];
          path(scar,'#4c100ecc',1.45);
          path(scar,'#ff7b32',.23+ash*.42);
          if(i%2)gem(-5-i,y+6,.62,'#f75129');
        }
        if(horns||ash>=.5){
          p.scale(.42+.64*ash,.42+.64*ash);
          const bone=metal(-15,0,12,-9,['#260c0b','#53211b','#be7041','#561714','#180f11']);
          curve([5,2,-13,9,-26,-8,-13,-23,-15,-9,-6,-10,5,2],'#260e09',1,bone);
          curve([3,3,-14,7,-24,-8,-13,-23],'#f99345',.82);
          for(let i=0;i<8;i++){
            const t=i*.18,x=-14*Math.sin(t),y=-12+15*Math.cos(t);
            curve([x,y,x-2,y-2,x+1,y-6,x+6-i*.2,y-7],'#2c1212',.66);
          }
          aura(1,2,10,'#fa4114',.43);
        }
        p.restore();
      }
    }else gem(25,65,.8+ash*1.4,'#e94519');
  }
  if(voidEye){
    const x=friend?74:61,y=friend?66:20;
    aura(x,y,14+voidEye*12,'#9127e9',friend?.35:.6);
    if(!friend){
      p.save();p.translate(x,y);p.rotate(.14);p.scale(.27+voidEye*.82,.27+voidEye*.82);
      curve([-12,0,-5,-9,5,-9,12,0,5,7,-5,7,-12,0],'#cd90df',.94,'#270c38');
      curve([-12,-1,-5,-12,5,-12,12,0],'#662970',1.35);
      gem(0,0,4.7,'#c468ff');
      p.fillStyle='#27153b';p.beginPath();p.ellipse(0,0,1.45,4.3,0,0,Math.PI*2);p.fill();
      p.fillStyle='white';p.fillRect(-2,-3,1.5,1.5);
      p.restore();
      for(let i=0;i<Math.ceil(voidEye*3);i++){
        const shape=[27+6*i,87,10-i*7,75,10+i*2,64-i*13,23+i,64-i*12,32+i*3,63-i*9,26+i*4,50-i*7,20+i*4,54-i*7];
        curve(shape,'#240c2b',7-i);
        curve(shape,metal(0,48,0,42,['#481556','#9652d5','#491250','#1f0a2e']),4.8-i);
        curve(shape,'#e1a3ff88',.55);
        if(voidEye>.67)gem(20+i*4,54-i*7,1.6,'#d487ff');
      }
    }else for(let i=0;i<1+Math.floor(voidEye*3);i++)gem(74+i*3,56+i*6,.85+voidEye*.69,'#c37aff');
  }
  // Late features frame the face, leaving the eyes and expression legible
  // even when a run takes all three paths to their last step.
  for(const [key,color,pledge] of [['solace','#ffde89','chorus'],['ruin','#ff6f36','cinders'],['spiral','#c68fff','tentacles']]){
    const f=late(levels[key]);
    if(!f&&!gifts.includes(pledge))continue;
    if(friend){
      const x=key==='solace'?72:key==='ruin'?21:82;
      gem(x,key==='solace'?53:key==='ruin'?71:49,.68+f*.7,color);
    }else if(key==='solace'){
      p.save();p.translate(50,14);p.rotate(.14);
      for(const s of [-1,1]){
        p.strokeStyle='#ffcb69';p.lineWidth=.9;
        p.beginPath();p.ellipse(0,0,42,7+s*2+f*2,s*.23,0,Math.PI*2);p.stroke();
        for(let i=0;i<Math.ceil(f*6);i++)gem(s*(19+i*4),10-i*.54,1.06,color);
      }
      p.restore();
    }else if(key==='ruin'){
      for(const x of [26,91]){
        aura(x,18,14,color,.47+f*.32);
        curve([x,21,x-6,13,x,9,x+2,5,x,12,x+6,10,x,21],'#ff752e',.82,'#ffc056');
      }
      for(let i=0;i<Math.ceil(6*f);i++){
        const x=32-i*4;
        path([[x,79+i],[x-11,61+i],[x+5,74+i]],'#60231a',.6,'#c45b33');
      }
    }else{
      const k=12*f;
      const pathA=[67,99,67,86,93,76,90,58-k,87,44-k,76,64-k,86,62-k];
      curve(pathA,'#23112e',7);curve(pathA,metal(70,50,12,43,['#ae7abb','#713bb0','#290c3b']),5.8);
      curve(pathA,'#eeacff99',.63);gem(86,62-k,1.4+f,color);
      for(let i=0;i<Math.ceil(5*f);i++)gem(88-i*2.7,70+i*4,1.06,color);
    }
  }
  if(ash||gold||voidEye){
    const color=ash>gold&&ash>=voidEye?'#ff6337':voidEye>gold?'#d296ff':'#ffdd72';
    for(const [x,y] of eyes){
      const r=(friend?.52:1)*(.76+Math.max(gold,ash,voidEye)*1.31);
      gem(x,y,r,color);
    }
  }
  return c.toDataURL('image/webp',.94);
}
function paintParty(){
  if(!faceSheet.naturalWidth||!run)return;
  const h=run.hero,d=h.devotion;
  const key=[d.solace,d.ruin,d.spiral,...h.gifts].join('/');
  if(key===faceKey)return;
  faceKey=key;
  for(const friend of [false,true]){
    const image=faceArt(friend,d,h.gifts);
    document.documentElement.style.setProperty(friend?'--friend-face':'--hero-face','url("'+image+'")');
  }
}
window.paintFaces=()=>paintParty();
faceSheet.addEventListener('load',()=>{if(typeof run!=='undefined'&&run)paintParty();});
