'use strict';
// The cutaway uses the same actors, floor and particle pass as live combat.
// Only the camera and the actors in the shot move. Keep the chosen zoom
// intact when returning to the player, even after a screen rotation.
function chamberCamera(s){
  const v=view,b=s.boss,escape=s.kind==='escape';
  const pivot=escape?run.rooms.vault:b;
  v.s=Math.min(v.w/(escape?948:650),v.h/(escape?510:630),2.1);
  v.x=pivot.x-v.w/v.s*.5;
  v.y=pivot.y-v.h/v.s*(escape?.51:.65);
}
function fetters(s){
  const rig=prisonRig(s.boss),r=run.rooms.vault,fall=clamp((s.t-.88)/.56,0,1);
  for(const sign of [-1,1]){
    const anchor={x:r.x+sign*263,y:r.y-178};
    const wrist=sign<0?rig?.left:rig?.right;
    const hand=s.boss.bound&&wrist?wrist:{x:r.x+sign*(50+fall*181),y:r.y-112+147*fall*fall};
    const a=anchor;
    oval(a.x,a.y,14,10,'#191519','#ae7551',2);
    oval(a.x,a.y,7,5,null,'#4e4040',4);
    for(let i=0;i<20;i++){
      const u=i/19;
      const x=a.x+(hand.x-a.x)*u,y=a.y+(hand.y-a.y)*u+Math.sin(u*Math.PI)*(11+fall*26);
      const bend=(hand.y-a.y)+Math.cos(u*Math.PI)*Math.PI*(11+fall*26);
      g.save();g.translate(x,y);g.rotate(Math.atan2(bend,hand.x-a.x));
      oval(0,0,7,i%2?1.7:4,null,'#130f12',4.4);
      oval(0,-.6,7,i%2?1.7:4,null,i%2?'#977662':'#cfad86',1.64);
      g.restore();
    }
  }
  if(s.boss.unarmed){
    const {x,y}=s.knife;
    glow(x,y,36,'#ffb156',.72);
    line(x-21,y+9,x-3,y+1,'#291717',6);
    line(x-8,y-6,x-1,y+9,'#ffb965',3);
    line(x-4,y,x+22,y-13,'#fff8cd',5);
    line(x-3,y+3,x+23,y-13,'#89b9c9',2);
    diamond(x+22,y-13,5,'#ffffe5');
  }
}
function drawCaptives(s,t){
  for(const guard of s.guards){
    if(guard.hp){actor(guard,t);continue;}
    const f=clamp((s.t-guard.fell)/.36,0,1);
    // Keep the fallen guards visible throughout the exchange.
    g.save();g.translate(guard.x,guard.y);
    oval(0,0,f*76,f*28,'#580d09bb');
    g.rotate((guard.order==='piker'?1:-1)*1.51*f);g.globalAlpha=1-.32*f;
    drawActor(g,guard,t);g.restore();
  }
  actor(s.boss,t);fetters(s);
}
// Widen the split in the host's chest. Lit fragments rotate in different
// directions around the aperture. The second body emerges through the seam.
function rift(s,t){
  const b=s.boss,u=s.t,host=s.host;
  if(u<1.6){
    g.save();g.globalAlpha=clamp((1.6-u)/.6,0,1);
    actor(host,t);g.restore();
  }
  if(!s.center)s.center=prisonRig(host)?.chest||{x:b.x,y:b.y-96};
  const p=s.center;
  const radius=clamp((u-.12)/.97,0,1)*clamp((2.24-u)/.72,0,1);
  if(!radius)return;
  g.save();g.translate(p.x,p.y-12*radius);
  glow(0,0,348*radius,'#eb2112',.53);
  g.scale(radius**1.25*.73,radius);
  oval(0,0,151,154,'#210204','#ef4112',6);
  oval(0,0,140,147,'#080305','#ffc77a',2);
  for(let k=0;k<4;k++){
    g.save();g.rotate(u*(k%2?1:-1)*(2+k*.18));
    g.globalCompositeOperation='lighter';
    for(let i=0;i<31;i++){
      const d=132+k*7+Math.sin(i*k*2+u*5)*9;
      const l=7+(i*97%39);
      g.rotate(TAU/31);
      line(d,0,d+Math.cos(i*9)*l,l,k%2?'#ef321693':'#ffaf528a',k%3+1);
      if(!k&&i%2)line(d-64,28,d,0,'#ff351c6a',1.7);
      if(k===2&&i%3)diamond(d+23,2,2+i%4,'#ffdb84');
    }
    g.restore();
  }
  g.restore();
  if(b.emerge>0){
    const q=b.emerge;
    g.save();g.translate(b.x,b.y);
    const scale=.22+.78*q;
    g.scale(scale,scale);g.translate(-b.x,-b.y-97*(1-q));
    g.globalAlpha=Math.min(1,q*2.7);actor(b,t);g.restore();
  }
}
function chamberCast(s,t){
  ground(s.boss,t);
  if(s.guards)for(const e of s.guards)if(e.hp)ground(e,t);
  if(s.kind==='escape')drawCaptives(s,t);
  else if(s.kind==='portal')rift(s,t);
  else{
    const b=s.boss;
    if(s.t<.22)actor(s.host,t);
    else actor(b,t);
    glow(b.x,b.y-71,148,'#cf2013',.51*Math.sin(s.t*2.42));
  }
}
function cinematicHud(s){
  const box=$('#chamber');
  const key=s?s.kind+s.line:'';
  if(box.dataset.shot===key)return;
  box.dataset.shot=key;box.hidden=!s;
  document.body.classList.toggle('cutaway',!!s);
  if(!s)return;
  const line=s.line;
  const caption=line?'Одержимый':s.kind==='escape'?'Камера без номера':s.kind==='portal'?'III · Врата из плоти':'II · Под кожей';
  setText($('#chamber-title'),caption);
  setText($('#chamber-voice'),line===1?'Тааак, тааак, тааааааак. Ты тоже из инквизиции?':
    line===2?'Врёшь. Здесь только они гуляют на свободе. Остальные умирают.':'');
  $('#chamber-answer').hidden=!line;
  setText($('#chamber-answer span'),line===1?'Узник · Нет.':'К бою');
  $('#chamber-skip').hidden=!!line||s.kind!=='escape';
}
