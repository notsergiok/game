'use strict';
// The brass and stone are baked once. Moving parts are separate from the
// terrain cache, so changing a lift never rebuilds a landscape page.
function arenaRing(c,r,ink,width){
  c.strokeStyle=ink;c.lineWidth=width;c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
}
function arenaFloor(c,a){
  const seal=panelArt('arena-seal',1060,670,p=>{
    p.translate(530,335);p.scale(1,ISO);
    const brass='#c29961b0',edge='#281e1ac9',light='#ecd29394';
    for(const r of [131,178,361,437,476]){
      arenaRing(p,r,edge,15);arenaRing(p,r,brass,8);arenaRing(p,r-3,light,2);
    }
    arenaRing(p,457,'#35201d93',29);
    arenaRing(p,457,brass,4);
    arenaRing(p,266,'#261e20a1',166);
    arenaRing(p,262,'#8152364b',152);
    for(let i=0;i<32;i++){
      p.rotate(TAU/32);
      const h=i%2?272:348;
      p.beginPath();p.moveTo(-26,-141);p.lineTo(0,-h);p.lineTo(26,-141);p.closePath();
      p.strokeStyle=edge;p.lineWidth=6;p.stroke();p.fillStyle=i%2?'#aa734386':'#b4935aa1';p.fill();
      p.beginPath();p.moveTo(0,-151);p.lineTo(0,-h);p.lineTo(23,-151);p.fillStyle='#422b23a8';p.fill();
      p.fillStyle=brass;p.fillRect(-3,-471,6,27);
      p.save();p.rotate(TAU/64);p.beginPath();p.moveTo(-13,-390);p.lineTo(0,-423);
      p.lineTo(13,-390);p.lineTo(0,-373);p.closePath();p.fill();p.strokeStyle=edge;p.lineWidth=3;p.stroke();
      p.restore();
    }
    const shadow=p.createRadialGradient(0,0,0,0,0,136);
    shadow.addColorStop(0,'#0e1117de');shadow.addColorStop(.82,'#141115c9');shadow.addColorStop(1,'#60351cff');
    p.beginPath();p.arc(0,0,127,0,TAU);p.fillStyle=shadow;p.fill();
    arenaRing(p,119,light,2);arenaRing(p,105,edge,4);
    for(let i=0;i<16;i++){
      p.rotate(TAU/16);p.fillStyle=brass;p.fillRect(-3,-113,6,12);
    }
  });
  c.drawImage(seal,a.x-530,a.y-335);
  // Guide rails disappear below the grates.
  c.save();c.translate(a.x,a.y);c.scale(1,ISO);
  for(const p of a.lifts){
    c.save();c.rotate(Math.atan2((p.y-a.y)/ISO,p.x-a.x));
    for(const offset of [-46,46]){
      c.fillStyle='#1f1816a8';c.fillRect(485,offset-6,485,12);
      c.fillStyle='#ce976d82';c.fillRect(485,offset-3,480,3);
    }
    c.restore();
  }
  c.restore();
}
function liftArt(open){
  return panelArt('lift-'+open,340,220,c=>{
    c.translate(170,110);c.scale(1,ISO);
    c.beginPath();c.arc(0,0,152,0,TAU);c.fillStyle='#100e0e';c.fill();
    arenaRing(c,148,'#655244',11);arenaRing(c,146,'#d4ad75',2);
    arenaRing(c,130,'#392b24',23);arenaRing(c,119,open?'#ffa551':'#96744d',6);
    arenaRing(c,114,open?'#f54612':'#15110f',4);
    c.save();
    for(let i=0;i<24;i++){
      c.rotate(TAU/24);
      c.fillStyle=i%3?'#443a35':'#806347';c.fillRect(-13,-145,26,22);
      c.fillStyle=i%3?'#867058':'#dfaa6c';c.fillRect(-13,-145,26,2);
      c.beginPath();c.arc(0,-134,4,0,TAU);c.fillStyle=open?'#ffd180':'#ae895e';c.fill();
    }
    c.restore();
    const shade=c.createLinearGradient(0,-118,0,118);
    shade.addColorStop(0,'#080606');shade.addColorStop(.65,open?'#5c160e':'#170f0b');
    shade.addColorStop(1,open?'#ff7b26':'#402217');
    c.beginPath();c.arc(0,0,112,0,TAU);c.clip();c.fillStyle=shade;c.fillRect(-120,-120,240,240);
    for(let i=-5;i<=5;i++){
      c.fillStyle=open?'#160a0788':'#4a4240';c.fillRect(21*i-6,-115,12,230);
      c.fillStyle=open?'#ff65254f':'#867468';c.fillRect(21*i-6,-115,2,230);
    }
    if(!open){
      for(const y of [-68,-7,54]){
        c.fillStyle='#241e19';c.fillRect(-150,y,300,18);
        c.fillStyle='#6b594a';c.fillRect(-150,y,300,13);
        c.fillStyle='#99826c';c.fillRect(-150,y,300,3);
        for(let x=-84;x<=84;x+=42)c.fillRect(x-3,y+4,6,6);
      }
      arenaRing(c,48,'#29201c',15);arenaRing(c,48,'#a47b52',6);
    }
  });
}
function drawLifts(run){
  const a=run.arena,t=run.elapsed;
  run.area.lifts.forEach((p,i)=>{
    const active=run.rider&&i===a.lift;
    g.drawImage(liftArt(!!active),p.x-170,p.y-110);
    if(!active)return;
    const rise=clamp(1-a.delay/LIFT_TIME,0,1);
    const lift=rise*rise*(3-2*rise),drop=238*(1-lift);
    g.save();g.translate(p.x,p.y);
    // Light reflected along the two guide rails leads to the active lift.
    g.save();g.scale(1,ISO);g.rotate(angle(p,run.area));g.globalCompositeOperation='lighter';
    const rail=panelArt('rail-glow',272,40,c=>{
      c.scale(1,.15);
      const fire=c.createRadialGradient(133,133,1,133,133,132);
      fire.addColorStop(0,'#ffb243');fire.addColorStop(.27,'#ff6512b0');fire.addColorStop(1,'#fd421000');
      c.fillStyle=fire;c.fillRect(0,0,272,267);
    });
    g.globalAlpha=.68+.12*Math.sin(t*7);
    for(const d of [-46,46])g.drawImage(rail,102,d-20);
    g.restore();
    glow(0,-26,266,'#ff4510',.6+.1*Math.sin(t*7));
    oval(0,0,155,155*ISO,null,'#ffad54',4);
    for(let j=0;j<20;j++){
      const h=(j*.37+t*.87)%1,x=105*Math.sin(42*j);
      line(x,-h*165,x,-h*165-12,'rgba(255,169,72,'+(1-h)+')',3);
    }
    if(rise>0){
      g.save();
      g.beginPath();g.ellipse(0,0,114,114*ISO,0,0,Math.PI);
      g.lineTo(-290,0);g.lineTo(-290,-355);g.lineTo(290,-355);g.lineTo(290,0);g.closePath();g.clip();
      g.translate(0,drop);
      g.drawImage(liftArt(false),-170,-110);
      g.scale(1.08,1.08);drawActor(g,run.rider,t);
      g.restore();
    }
    g.restore();
  });
}
