'use strict';
// Positions use projected pixels. Angles, velocities and distances use the floor plane.
const ISO=.62, TAU=Math.PI*2;
const clamp = (n,l,h) => Math.min(h, Math.max(l,n));
const rand = (l,h) => l + (h-l)*Math.random();
const pick = arr => arr[Math.floor(Math.random()*arr.length)];
const shuffled = arr => {
  const copy = arr.slice();
  for(let i=copy.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]] = [copy[j],copy[i]];
  }
  return copy;
};
const distance = (a,b) => Math.hypot(b.x-a.x,(b.y-a.y)/ISO);
const angle = (a,b) => Math.atan2((b.y-a.y)/ISO,b.x-a.x);
const diff = (a,b) => Math.atan2(Math.sin(a-b),Math.cos(a-b));
const closest = (from, list) => list.reduce((best,p) => !best || distance(from,p)<distance(from,best)?p:best,null);
const growth = {
  hero: [
    ['fury','Печать палача','Завершающий удар серии сильнее на 35%.',3],
    ['damage','Закалка клинка','Все удары сильнее на 30%.',3],
    ['haste','Буря стали','Серия ударов на 25% быстрее.',3],
    ['drain','Кровная клятва','Каждая гибель врага даёт Узнику 8 здоровья.',6],
    ['heart','Второе дыхание','+40 к максимуму здоровья и полное исцеление.',6],
    ['riposte','Возмездие','Успешный блок ранит врага на 32. Парировать легче.',4],
    ['dash','Порыв ветра','Рывок вдвое чаще. При прорыве наносит 36 урона.',5],
    ['reach','Длинная рука','Дальность ударов +25%. Третий взмах круговой, выпад шире.',3],
    ['armor','Каменная кожа','Получаемый урон снижен на 28%.',4]
  ],
  ally:[
    ['twin','Двойная тетива','Вторая стрела наносит 65% урона.',1],
    ['frost','Ледяное жало','Стрелы замедляют врагов на 45% на 2 секунды.',4],
    ['poison','Змеиный яд','Попадание отравляет цель на 3 секунды. 8 урона в секунду.',6],
    ['pace','Быстрая рука','Друг стреляет на 40% чаще.',5],
    ['power','Стальной наконечник','Урон стрел +45%.',3],
    ['salve','Лекарь','Каждая четвёртая попавшая стрела лечит обоих на 6.',6],
    ['pierce','Навылет','Стрелы пробивают всех на пути. Урон +15%.',3],
    ['blast','Гремучая смесь','Стрелы взрываются. Соседние враги получают 14 урона.',7]
  ]
};
const traits = {
  hero:   [120,365,28,165,27],
  ally:   [85,325,24,810,16],
  guard:  [108,165,25,138,20],
  archer: [85,148,23,815,22],
  brute:  [185,139,31,166,27],
  boss:   [1530,199,43,206,49]
};
// Anatomical sides match the rig. The low two bits are arms (left, right),
// followed by the two legs. Hero and companion are never dismembered.
const severChance={cut:.34,arcane:.22,blunt:.18,pierce:.14,blast:.10};
const bossLimbThresholds=[.82,.57,.34,.15];
const CONTACT=.4,GUARD_DELAY=.55,COUNTER_TIME=1.35;
function enemySwingTime(e){return e.phase===1?.44:e.phase===2?.55:e.kind==='boss'?.78:.64;}
function enemyWindTime(e){
  return e.bite?.74:e.phase===1?.34:e.phase===2?.46:e.thrust?.68:e.cleave?1.24:
    e.attackStyle==='kick'?.58:e.attackStyle==='headbutt'?.51:e.spin?1.05:e.salvo?.88:
    e.kind==='archer'&&!(e.lost&3)?.92:e.kind==='brute'?.96:.71;
}
function nextWeapon(h,combo=h.chain?(h.combo+1)%3:0){
  return combo===1&&h.worn.off?.weapon?h.worn.off:h.worn.main||naturalAttack;
}
function meleeReaches(e,b){
  return distance(b,e)<e.reach+b.r &&
    (e.spin||Math.abs(diff(angle(e,b),e.dir))<(e.arc??1.36));
}
// Keep the warning in simulation time. A held guard cannot start another
// perfect block until released, but its original window may still be live.
function attackCue(e,h,terrain){
  if(!e.hp||e.stun||!(e.wind>0||e.swing>0&&e.swing<CONTACT))return null;
  const duration=enemySwingTime(e);
  const until=(e.wind+(CONTACT-e.swing)*duration)/(e.attackRate||1);
  const ranged=!!e.salvo||e.kind==='archer'&&!e.attackStyle;
  const parry=h.block?h.parry:(h.guardCD||h.break||h.dodge)?0:parryTime(h);
  const ready=!ranged&&until<=parry&&meleeReaches(e,h)&&!terrain.ray(e,h);
  return {until,ready,ranged,progress:clamp(1-until*(e.attackRate||1)/((e.prep||0)+CONTACT*duration),0,1)};
}
function attackStyleFor(e){
  const arms=e.lost&3;
  if(arms!==3)return arms?'onehand':null;
  return !(e.lost&12)&&e.attacks%2===0?'kick':'headbutt';
}
function createActor(kind,x,y){
  const [hp,speed,r,radius,damage]=traits[kind];
  const gear={};
  const armor=({guard:16,brute:26,boss:32,archer:8})[kind]||0;

  return {kind,x,y,r,hp,armor,max:hp,speed,radius,damage,dir:.9,level:1,gear,perks:new Set(),
    stride:0,moving:0,swing:0,combo:0,block:false,dodge:0,hurt:0,stun:0,cd:0,wind:0,
    inv:0,slow:0,poison:0,knockX:0,knockY:0,vx:0,vy:0,attacks:0,shots:0,
    energy:100,wait:0,chain:0,parry:0,rolling:0,break:0,
    lost:0,hopPhase:0,attackStyle:null,kickSide:1};
}

class Run extends Expedition {
  // Scripted figures are kept out of the combat roster until control returns.
  // Time, projectiles, and AI stop together during the conversation.
  startBreakout(){
    const room=this.rooms.vault, state=this.states.vault;
    if(!this.inquisition||state.started||this.ended)return;
    const boss=tribunalActor('possessed',room.x,room.y-38,'vault');
    Object.assign(boss,{bound:true,unarmed:true,dir:Math.PI/2});
    const guards=room.orders.map((id,i)=>{
      const p=room.starts[i],e=tribunalActor(id,p.x,p.y,'vault');
      e.dir=angle(e,boss);return e;
    });
    this.cut={kind:'escape',boss,guards,t:0,line:0,knife:{x:room.x+92,y:room.y+22}};
    state.started=true;
    this.goal=null;this.hero.swing=this.hero.dodge=this.hero.chain=0;
    this.hero.block=false;this.hero.dir=angle(this.hero,boss);
    this.event('breakout',boss);
  }
  advanceDialogue(){
    const scene=this.cut;
    if(scene?.kind!=='escape'||!scene.line)return false;
    if(scene.line<2){scene.line++;return true;}
    const b=scene.boss;
    this.foes.push(b);this.finishChange(b);
    return true;
  }
  beginChange(e){
    // Retain the same target identity for the archer and any piercing arrows.
    const host={...e,hp:1,wind:0,swing:0,hurt:0,moving:0,recoil:0,lost:0};
    const kind=e.phase===1?'skin':'portal';
    const fresh=tribunalActor(kind==='skin'?'flayed':'infernal',e.x,e.y,e.home);
    const dir=angle(e,this.hero);
    // Discard all status effects, stance and severed limbs from the old body.
    for(const key of Object.keys(e))delete e[key];
    Object.assign(e,fresh,{dir,alert:true,inv:10,morph:true,emerge:0});
    this.cut={kind,t:0,line:0,boss:e,host};
    this.event(kind,e);
  }
  finishChange(e){
    this.cut=null;this.goal=null;
    Object.assign(e,{inv:0,emerge:1,morph:false,alert:true,cd:.64,dir:angle(e,this.hero),
      swing:0,hurt:0,stun:0,bleed:0,slow:0,burn:0,poison:0,venom:0,fatigue:0,dazed:0});
    this.constrain(e);
    this.hero.inv=Math.max(this.hero.inv,.38);
    this.event('manifest',e,e.phase);
  }
  cutStep(dt,c){
    const s=this.cut,b=s.boss;
    if(s.line){if(c.use)this.advanceDialogue();return;}
    const t=s.t+=dt;
    if(s.kind!=='escape'){
      const skin=s.kind==='skin';
      b.emerge=clamp((t-(skin?.22:.95))/(skin?.7:.84),0,1);
      if(!s.open&&b.emerge>0){s.open=true;this.event('breach',b);}
      if(t>=(skin?1.26:2.24))this.finishChange(b);
      return;
    }
    const room=this.rooms.vault;
    if(t>=.88&&b.bound){b.bound=false;this.event('snap',b);}
    if(t>=1.54&&b.unarmed){b.unarmed=false;this.event('knife',b);}
    // Each dash ends within one knife length. The attack lands on the
    // contact frame and fallen escorts never give the player experience.
    const [right,left]=s.guards;
    const path=[[.88,room.x,room.y-38],[1.46,s.knife.x-15,s.knife.y],
      [1.73,s.knife.x-15,s.knife.y],[2.12,right.x-62,right.y+12],
      [2.67,right.x-62,right.y+12],[3.32,left.x+65,left.y+9],
      [3.89,left.x+65,left.y+9],[4.54,room.x,room.y+45]];
    const i=path.findIndex(row=>row[0]>=t);
    if(i>0){
      const [start,x,y]=path[i-1],[end,ex,ey]=path[i];
      const u=(t-start)/(end-start),q=u*u*(3-2*u);
      b.x=x+(ex-x)*q;b.y=y+(ey-y)*q;
      b.moving=(x!==ex||y!==ey)?Math.sin(u*Math.PI):0;
      if(b.moving){b.stride+=b.moving*dt*21;b.dir=angle(b,{x:ex,y:ey});}
    }
    b.pickup=Math.max(0,1-Math.abs(t-1.54)/.23);
    b.swing=0;
    for(const [j,g] of s.guards.entries()){
      const strike=(t-2.08-j*1.2)/.54;
      if(strike>0&&strike<1){b.swing=strike;b.dir=angle(b,g);}
      if(!g.hp)continue;
      g.dir=angle(g,b);
      if(strike>=CONTACT){
        g.hp=0;g.fell=t;this.event('execute',g);
      }
    }
    if(t>=4.54){
      b.moving=0;b.dir=angle(b,this.hero);s.line=1;
      this.event('accuse',b);
    }
  }
  move(a,dir,speed,dt,acc=15){
    if(a.lost&12){
      // Sync floor velocity to the rig. Land before winding up a strike.
      const crawl=(a.lost&12)===12;
      const cadence=TAU*(crawl?1.32:1.75);
      if(speed)a.hopPhase=(a.hopPhase+dt*cadence)%TAU;
      else if(a.hopPhase)a.hopPhase=Math.min(TAU,a.hopPhase+dt*TAU*3.4)%TAU;
      const push=Math.sin(a.hopPhase*.5);
      if(crawl)speed*=(.11+.28*push*push)*((a.lost&3)===3?.55:1);
      else speed*=.84*push;
      acc=29;
    }
    const factor=1-Math.exp(-dt*acc);
    a.vx+=(Math.cos(dir)*speed-a.vx)*factor;
    a.vy+=(Math.sin(dir)*speed-a.vy)*factor;
    a.x+=a.vx*dt; a.y+=a.vy*dt*ISO;
    const mag=Math.hypot(a.vx,a.vy);
    a.moving=clamp(mag/Math.min(a.speed*.8,180),0,1);
    // The forward foot contacts the floor at the crest of sin(stride).
    // Keep the runner's cadence below 4.6 steps/s even with speed bonuses.
    const step=Math.floor(a.stride/Math.PI+.5);
    a.stride+=dt*(a===this.hero?Math.min(14.4,mag*.037):mag*.055);
    if(a===this.hero && a.moving>.4 && Math.floor(a.stride/Math.PI+.5)!==step){
      this.event('step',a);
      if(a.worn.boots?.id==='horsemen'){
        const d=Math.atan2(a.vy,a.vx),s=step%2?11:-11;
        const foot={x:a.x-Math.sin(d)*s,y:a.y+Math.cos(d)*s*ISO,dir:d,t:1.55};
        this.steps.push(foot);if(this.steps.length>4)this.steps.shift();
        this.event('hoof',foot);
      }
    }
  }
  // Body overlaps separate along the floor, with heavier opponents yielding less.
  separate(units){
    for(let i=0;i<units.length;i++){
      const a=units[i];
      if(a.hp<=0 || a.dodge) continue;
      for(let j=i+1;j<units.length;j++){
        const b=units[j], overlap=a.r+b.r+6-distance(a,b);
        if(overlap<=0 || b.hp<=0 || b.dodge)continue;
        // The Friend yields all of the overlap. If pressed against a closed
        // gate, slide sideways instead of forcing either body through it.
        if((a===this.hero&&b===this.ally)||(b===this.hero&&a===this.ally)){
          const ally=this.ally,away=angle(this.hero,ally),side=ally.flank||1;
          for(const offset of [0,side*1.46,-side*1.46]){
            const step=Math.min(overlap,offset?6:14);
            const x=ally.x+step*Math.cos(away+offset),y=ally.y+step*Math.sin(away+offset)*ISO;
            if(this.terrain.hits(x,y,true,ally.r-.5))continue;
            ally.x=x;ally.y=y;
            break;
          }
          continue;
        }
        const t=angle(a,b), k=a===this.hero?.18:b.kind==='boss'?.84:.5;
        const dx=Math.cos(t)*overlap,dy=Math.sin(t)*overlap*ISO;
        a.x-=dx*k;a.y-=dy*k;b.x+=dx*(1-k);b.y+=dy*(1-k);
      }
    }
    units.forEach(a=>this.constrain(a));
  }
  heal(a,n){
    if(!n||a.hp<=0||a.hp>=a.max)return;
    const amount=Math.min(n,a.max-a.hp);
    a.hp+=amount;this.event('heal',a,amount);
  }
  ironPulse(center,radius,power){
    this.event('ironPulse',center,radius);
    for(const e of this.foes)if(e.hp>0&&distance(center,e)<=radius+e.r&&!this.terrain.ray(center,e))
      this.hit(e,center,power,160,'arc');
  }
  hit(target,source,amount,push=0,type='hit',shotDir=null){
    const a=target,h=this.hero,buddy=this.ally;
    if(a.hp<=0||a.inv>0||a.dodge||a.entry>0||a.morph)return;
    const dir=shotDir??angle(source,a);
    if(a===h && h.block && type!=='fire' && Math.abs(diff(h.dir,dir+Math.PI))<1.6){
      const perfect=h.parry>0, cost=h.stats.block;
      if(perfect || h.energy>=cost){
        h.energy=perfect?Math.min(100,h.energy+23):h.energy-cost;
        h.wait=.55; h.inv=.13;
        if(perfect){
          this.parries++;h.counter=COUNTER_TIME;h.cd=0;
          if(h.perks.has('ironBlood')){this.heal(h,9);this.heal(buddy,9);}
          if(h.worn.arms?.iron)this.ironPulse(h,195,32);
          const light=ascent('solace',h.devotion.solace);
          if(light){this.heal(h,light);this.heal(buddy,light);this.event('radiance',h);}
          this.heal(h,effectPower(h,'refuge')+effectPower(buddy,'refuge'));
          if(source.hp>0&&!source.morph&&type!=='arrow'){
            source.stun=source.kind==='boss'?.88:1.52;
            source.recoil=1;
          }
        }
        this.event(perfect?'parry':'block',h);
        if(h.worn.off?.iron&&source.hp>0&&this.foes.includes(source)){
          this.event('lightning',h,source);this.hit(source,h,amount,130,'arc');
        }
        if(type!=='arrow'&&(h.perks.has('riposte') || perfect))this.hit(source,h,(perfect?18:0)+(h.perks.has('riposte')?32:0),190);
        return;
      }
      h.break=.65; h.block=false;
    }
    if(a===h){
      const cloak=h.worn.back;
      // Use the incoming trajectory even if the archer moved or died after
      // firing. Ground hazards have no incoming direction to deflect.
      if(cloak?.temper&&!h.wingCD&&(type==='hit'||type==='arrow')&&
          Math.abs(diff(h.dir,dir+Math.PI))>=1.6){
        h.wingGuard=.36;h.wingCD=cloak.wingDelay;
        this.event('wingGuard',h,source);
        return;
      }
      if(hasGift(h,'marble')&&h.ward<=0){
        const mirror=hasGift(h,'mirror');
        h.ward=mirror?10:7;h.inv=.34;this.event('ward',h);
        if(mirror&&source.hp>0&&this.foes.includes(source)){
          this.event('lightning',h,source);
          this.hit(source,h,Math.min(100,amount*2),100,'arc');
        }
        return;
      }
      if(source.order==='eunuch'&&type==='hit'){h.energy=Math.max(0,h.energy-16);h.wait=.85;}
      if(h.swing&&type!=='fire'){
        // A hit during a committed attack breaks the combo. The guard input
        // can cancel the swing before contact to avoid this penalty.
        amount*=1.5;h.energy=Math.max(0,h.energy-23);
        h.swing=0;h.chain=0;h.wait=.85;h.break=.47;
        this.event('interrupt',h);
      }
      if(h.worn.chest?.iron&&h.hp<=h.max/2)amount*=.75;
      amount*=1-h.stats.armor/100;
      h.inv=.34;
    }
    if(a===buddy){amount*=1-a.stats.armor/100;a.inv=.4;}
    amount=Math.round(amount);
    a.hp=Math.max(0,a.hp-amount); a.hurt=1;
    const k=push*(a.kind==='boss'?.09:a.kind==='brute'?.48:1);
    a.knockX+=Math.cos(dir)*k;a.knockY+=Math.sin(dir)*k;
    this.event(a===h?'hurt':type,a,amount,dir);
    if(a.hp>0){
      if((a===h||a===buddy)&&source.hp>0&&type==='hit'){
        const thorns=effectPower(a,'thorns');
        if(thorns)this.hit(source,a,thorns,0,'arc');
      }
      return;
    }
    if(a===h){this.ended=true;this.event('lose',h);return;}
    if(a===buddy){
      a.revive=9; a.moving=0;this.event('down',a);return;
    }
    if(a.phase&&a.phase<3){this.beginChange(a);return;}
    this.kills++;this.event('death',a,0,dir);this.rewardFor(a);
    if(!this.foes.some(u=>u.home===a.home&&u.hp>0))this.clearRoom(a.home);
    if(h.perks.has('drain'))this.heal(h,8);
    for(const u of [h,buddy])this.heal(u,effectPower(u,'vigor'));
    this.schoolExperience();
  }
  braced(e,attacker){
    return (e.lost&3)!==3&&e.kind!=='archer'&&!e.salvo&&!e.stun&&(e.wind>0||e.swing>0&&e.swing<.4)&&
      Math.abs(diff(e.dir,angle(e,attacker)))<1.36;
  }
  // Damage geometry and the renderer share a range, arc and thrust width.
  inStrike(h,target){
    const s=h.strike,d=distance(h,target),r=target.r||0;
    if(d>s.range+r)return false;
    const theta=diff(angle(h,target),h.dir);
    if(s.style==='thrust'){
      if(Math.cos(theta)<0||Math.abs(d*Math.sin(theta))>s.width+r)return false;
    }else if(Math.abs(theta)>s.arc)return false;
    return !this.terrain.ray(h,target,'shot',0,target);
  }
  injure(e,injury=pick(['fatigue','slow','stun','dazed'])){
    const duration={fatigue:5,slow:3,stun:1.04,dazed:1.65}[injury]*(e.kind==='boss'?.48:1);
    e[injury]=Math.max(e[injury]||0,duration);
    if(injury==='fatigue')e.cd=Math.max(e.cd,.85);
    if(injury==='stun'||injury==='dazed'){e.wind=e.swing=0;e.salvo=false;}
    this.event('injury',e,injury);
  }
  sever(e,bit,dir=angle(this.hero,e)){
    if(e.hp<=0||e.morph||e.kind==='hero'||e.kind==='ally'||(e.lost&bit)||![1,2,4,8].includes(bit))return false;
    e.lost|=bit;
    // Cancel even a released swing that has not reached its contact frame.
    // Projectiles already in flight and previously summoned seals persist.
    e.wind=e.swing=e.prep=e.combo=0;
    e.spin=e.salvo=e.cleave=false;
    // Enough time to recoil, then try the new stance before the next blow.
    // An existing stun, e.g. from a parry or hammer, still runs its course.
    e.stun=Math.max(e.stun,.16);
    e.cd=Math.min(e.cd,.24);
    e.attackStyle=attackStyleFor(e);
    if(bit&12)e.hopPhase=0;
    this.event('sever',e,bit,dir);
    return true;
  }
  trySever(e,h,damageType,finisher,damage=0){
    const lost=e.lost,base=severChance[damageType];
    if(!base||lost===15||e.hp<=0)return;
    if(e.kind==='boss'){
      const count=(lost&1)+(lost>>1&1)+(lost>>2&1)+(lost>>3&1);
      if(e.hp>e.max*bossLimbThresholds[count])return;
    }
    // Aim into the exposed side of the defender. A second cut on the
    // same side can only take a remaining limb.
    const dir=angle(h,e),side=diff(dir+Math.PI,e.dir);
    // Count only clean, surviving melee contacts against intact opponents.
    // Powerful weapons often get just one such contact per fight, so the
    // guarantee follows the wielder between fights, not the target.
    const fresh=!lost&&h===this.hero,misses=h.woundMisses||0;
    const guaranteed=fresh&&misses>=3;
    const impact=fresh&&damage>=e.max*.2 ? .15 : 0;
    const chance=(base+impact)*(finisher?1.65:1)*(Math.abs(side)>1.36?1.24:1);
    if(!guaranteed&&Math.random()>=chance){
      if(fresh)h.woundMisses=misses+1;
      return;
    }
    if(fresh)h.woundMisses=0;
    const left=Math.random()<.5+.45*Math.sin(side);
    const arm=(lost&12)===12||((lost&3)!==3&&Math.random()<.60);
    const bit=arm?(left?1:2):(left?4:8);
    this.sever(e,lost&bit?bit^(arm?3:12):bit,dir);
  }
  enchant(source,target,weapon){
    if(!weapon?.effect)return;
    const n=weapon.power;
    switch(weapon.effect){
      case 'fire':this.ignite(target,n);break;
      case 'frost':target.slow=Math.max(target.slow,n);break;
      case 'siphon':this.heal(source,n);break;
      case 'venom':
        if(!target.venom)target.venomTick=.93;
        target.venom=4.02;target.venomPower=n;break;
      case 'lightning':{
        const other=closest(target,this.foes.filter(u=>u!==target&&u.hp&&distance(u,target)<392&&!this.terrain.ray(target,u)));
        if(other){
          this.hit(other,source,n,70,'arc');
          this.event('lightning',target,other);
        }else if(target.hp)this.hit(target,source,Math.ceil(n/2),0,'arc');
        break;
      }
    }
  }
  attack(h){
    const finisher=h.combo===2;
    const s=h.strike,{style,range,damage,damageType}=s;
    const barriers=this.terrain.props.filter(p=>(p.kind==='crate'||p.kind==='barrel')&&this.inStrike(h,p));
    let landed=false;
    for(const e of this.foes){
      if(!e.hp||e.morph||!this.inStrike(h,e))continue;
      landed=true;
      let amount=damage*(finisher&&h.perks.has('fury')?1.35:1)*(finisher?(style==='edge'?2:1.75):1);
      if(style==='thrust'&&distance(h,e)>range*2/3)amount*=1.4;
      if(damageType!=='pierce'&&damageType!=='arcane')amount*=1-e.armor/100;
      if(this.braced(e,h)){
        this.event('brace',e);this.hit(e,h,amount*(h.perks.has('ironBreach')?.85:.32));continue;
      }
      if(style==='chain')e.slow=Math.max(e.slow,1);
      if(style==='crush'&&finisher&&e.kind!=='boss')e.stun=Math.max(e.stun,.38);
      if(style==='hell'||style==='burn')this.ignite(e,style==='hell'?14:5);
      if(style==='light'&&finisher&&e.hp<e.max*.18)amount=e.hp;
      if(finisher&&hasGift(h,'claws'))this.heal(h,8);
      if(hasGift(h,'bloodbond')){this.heal(h,4);this.heal(this.ally,4);}
      const hpBefore=e.hp;
      this.hit(e,h,amount,(finisher?430:145)*(style==='crush'?1.45:1));
      if(e.morph)continue;
      if(e.hp&&e.order==='tormentor'&&!e.gutted&&(damageType==='cut'||damageType==='pierce')&&
          (finisher||e.hp<=e.max*.64)){
        e.gutted=true;e.speed*=.65;e.armor=Math.max(0,e.armor-16);
        e.stun=Math.max(e.stun,.49);e.wind=e.swing=0;
        this.event('gut',e);
      }
      if(e.hp&&damageType==='blunt'&&Math.random()<.42)this.injure(e);
      if(e.hp&&e.hp<hpBefore)this.trySever(e,h,damageType,finisher,hpBefore-e.hp);
      if(e.hp&&(damageType==='cut'||e.gutted)){
        if(!e.bleed)e.bleedTick=.93;
        e.bleed=e.gutted?6.02:3.02;e.bleedPower=Math.max(e.gutted?21:3,Math.round(damage*.12));
      }
      this.enchant(h,e,s);
      if(e.hp&&hasGift(h,'cinders'))this.ignite(e,Math.max(e.burn?e.firePower:0,12));
    }
    for(const p of barriers)this.smash(p);
    if(finisher&&h.worn.main?.iron)this.ironPulse(h,255,75);
    if(landed&&finisher&&h.worn.gloves?.iron)this.heal(h,12);
    const fire=landed&&finisher&&ascent('ruin',h.devotion.ruin);
    if(fire){
      this.event('pyre',h,240);
      for(const e of this.foes)if(e.hp&&distance(h,e)<=240+e.r&&!this.terrain.ray(h,e))
        this.hit(e,h,fire,80,'burn');
    }
    if(landed&&finisher&&style==='light'){this.heal(h,5);this.heal(this.ally,5);}
    if(style==='hell'||style==='light')this.event(style,h,range);
    this.event(finisher?'heavy':'sword',h);
  }
  ignite(e,damage){
    if(!e.burn)e.flame=.96;
    e.burn=2.06;e.firePower=damage;
  }
  spikeRush(h,shield,start){
    // Sweep the actual segment instead of testing one sample at the end
    // of the frame. Each enemy can be struck only once per dash.
    const dx=h.x-start.x,dy=(h.y-start.y)/ISO,len2=dx*dx+dy*dy;
    if(!len2)return;
    for(const e of this.foes){
      if(e.hp<=0||e.inv>0||e.entry>0||h.passed.has(e))continue;
      const ex=e.x-start.x,ey=(e.y-start.y)/ISO;
      const t=(dx*ex+dy*ey)/len2;
      if(t<0)continue;
      const k=Math.min(1,t);
      if(Math.hypot(ex-k*dx,ey-k*dy)>h.r+e.r+6||this.terrain.ray(start,e))continue;
      h.passed.add(e);
      // A detached limb can still fly free on a lethal hit. Keep the
      // original health thresholds for bosses, including phase changes.
      if(e.kind!=='boss'&&e.lost!==15){
        const bits=[1,2,4,8].filter(bit=>!(e.lost&bit));
        this.sever(e,pick(bits),h.ddir);
      }
      this.hit(e,h,shield.spikeDamage,90,'hit',h.ddir);
      if(e.kind==='boss'&&e.hp>0&&!e.inv)this.trySever(e,h,'cut',true,shield.spikeDamage);
    }
  }
  player(dt,controls){
    const h=this.hero;
    if(h.wingCD)h.wingCD=Math.max(0,h.wingCD-dt);
    if(h.wingGuard)h.wingGuard=Math.max(0,h.wingGuard-dt);
    const {x,y,aim,guard,attack,dodge,drink}=controls;
    const walking=Math.hypot(x,y)>.01, mdir=walking?Math.atan2(y,x):h.dir;
    let enemy;
    if(!aim&&(guard||attack)){
      enemy=closest(h,this.foes.filter(e=>e.hp&&distance(h,e)<850&&!this.terrain.ray(h,e)));
      if(attack&&(!enemy||distance(h,enemy)>h.stats.range+50)){
        enemy=closest(h,this.terrain.props.filter(p=>(p.kind==='barrel'||p.kind==='crate')&&distance(h,p)<h.stats.range+70))||enemy;
      }
    }
    const looking=aim?angle(h,aim):enemy?angle(h,enemy):mdir;
    if(drink){
      if(this.potions && h.hp<h.max){
        this.potions--;
        if(h.perks.has('ironBond'))this.heal(this.ally,40);
        this.heal(h,potionPower(h));this.event('potion',h);
      }else this.event('hint',h,this.potions?'Здоровье полное':'Зелья закончились');
    }
    const cost=dashCost(h);
    if(dodge && !h.rolling && !h.dodge && h.energy>=cost){
      h.dodge=.001; h.ddir=walking?mdir:aim?looking:h.dir;
      h.rolling=dashDelay(h);
      if(hasGift(h,'rift')){
        this.event('blink',h);
        for(const e of this.foes)if(e.hp&&distance(h,e)<=192+e.r&&!this.terrain.ray(h,e)){
          e.slow=Math.max(e.slow,2);this.hit(e,h,45,125);
        }
      }
      h.energy-=Math.max(1,cost-effectPower(h,'haste')-effectPower(this.ally,'haste'));h.wait=.48;h.block=false;h.swing=0;h.passed=new Set();
      this.event('dash',h);
    }
    if(h.dodge){
      const shield=h.worn.off,start=shield?.spikeDamage?{x:h.x,y:h.y}:null;
      h.dodge+=dt/.20;
      const ds=dt*(1330-670*h.dodge);
      h.x+=Math.cos(h.ddir)*ds; h.y+=Math.sin(h.ddir)*ds*ISO;
      if(start){
        this.constrain(h);
        h.passed??=new Set();
        this.spikeRush(h,shield,start);
      }
      if(h.perks.has('dash')||h.gear.back==='demonWings')for(const e of this.foes){
        if(!h.passed.has(e)&&distance(h,e)<85){h.passed.add(e);
          if(h.gear.back==='demonWings')this.ignite(e,14);
          if(h.perks.has('dash'))this.hit(e,h,36,200);}
      }
      h.dir=h.ddir;
      const voidRadius=h.worn.back?.iron?220:ascent('spiral',h.devotion.spiral);
      if(voidRadius&&this.shots.length){
        this.shots=this.shots.filter(s=>{
          if(s.ally||distance(h,s)>voidRadius||this.terrain.ray(h,s))return true;
          this.event('swallow',s);return false;
        });
      }
      if(h.dodge>=1){
        h.dodge=0;
        if(h.worn.boots?.iron){this.constrain(h);this.ironPulse(h,165,24);}
        if(h.worn.boots?.id==='angelStep'){
          this.constrain(h);
          this.event('flash',h,h.worn.boots.radius);
          for(const e of this.foes)if(e.hp>0&&distance(h,e)<=h.worn.boots.radius+e.r&&!this.terrain.ray(h,e)){
            e.stun=Math.max(e.stun,h.worn.boots.power);e.swing=e.wind=0;e.salvo=false;
          }
        }
        if(hasGift(h,'blink')){
          this.constrain(h);
          this.event('blink',h);
          for(const e of this.foes)if(distance(h,e)<=192+e.r&&!this.terrain.ray(h,e))this.hit(e,h,45,210);
        }
      }
      return;
    }
    if(!h.wait)h.energy=Math.min(100,h.energy+dt*(h.block?2:24)*(hasGift(h,'chorus')?.75:1));
    if(guard && !h.break){
      if(!h.block){
        if(h.swing)this.event('cancelStrike',h,h.swing);
        h.parry=h.guardCD?0:parryTime(h);
        h.guardCD=GUARD_DELAY;
        h.swing=0;
      }
      h.block=true;
    }else if(!h.parry||attack)h.block=false;
    if(h.swing){
      const before=h.swing; h.swing+=dt/h.duration;
      if(before<CONTACT && h.swing>=CONTACT)this.attack(h);
      if(h.swing>=1)h.swing=0;
    }
    if(!h.swing){
      if(h.block || attack || aim)h.dir=looking;
      else if(walking)h.dir=mdir;
      if(!h.block && attack && !h.cd && h.energy>=swingCost(h)&&!h.break){
        h.combo=h.chain?(h.combo+1)%3:0;
        const weapon=nextWeapon(h,h.combo);
        const {damage,range,interval}=weaponStats(h,weapon);
        const {id,style,damageType,effect,power}=weapon;
        const finisher=h.combo===2,trained=finisher&&h.perks.has('reach');
        const circle=style!=='thrust'&&(trained||(finisher&&style==='light')||style==='hell');
        const arc=circle?Math.PI:(style==='sweep'?1.92:1.41)+(finisher?.39:0);
        const width=(id==='trident'||id==='pitchfork'?32:id==='rapier'?13:19)*(trained?1.6:1);
        h.strike={id,style,damageType,effect,power,width,arc,
          damage:damage*(h.counter?(h.perks.has('ironRevenge')?3:1.75):1),range};
        this.event('strikeStart',h,{...h.strike,combo:h.combo,dir:h.dir});
        h.duration=interval*(finisher?1.31:1);
        h.counter=0;h.energy-=swingCost(h);h.wait=.6;
        h.swing=.001;h.chain=h.duration+.52;h.cd=h.duration+(h.combo===2?.22:0);
      }
    }
    const speed=h.speed*(1+h.stats.speed/100);
    this.move(h,mdir,walking?speed*(h.block?.48:h.swing?.49:1):0,dt,26);
  }
  shoot(a,dir,power){
    const ally=a===this.ally;
    const speed=ally?1030:650;
    this.shots.push({a,weapon:ally?a.worn.main:null,x:a.x,y:a.y,dir,power,ally,speed,life:1.56,seen:new Set()});
    this.event('bow',a);
  }
  // The hero can unlatch a door while following a marked route. Pursuers must
  // wait outside a closed gate. All three use the same path and body clearance.
  steer(a,target,doors=false){
    const floor=this.terrain,end=floor.at(target.x,target.y);
    const straight=!floor.ray(a,target,'walk',a.r+3);
    if(straight){a.route=null;return angle(a,target);}
    if(!a.route||a.endTile!==end||this.elapsed>=a.repath){
      a.route=floor.path(a,target,doors);a.endTile=end;a.repath=this.elapsed+.47;
    }
    const route=a.route;
    while(route.length&&distance(a,route[0])<27)route.shift();
    const next=route[0],here=floor.at(a.x,a.y);
    if(!next){
      // A blocked goal (an exit, closed gate, altar) ends A* one cell
      // short. Walk to that cell's centre even from its far corner.
      if(here&&end&&Math.abs(here.i-end.i)+Math.abs(here.j-end.j)===1&&floor.blocked(end,doors)&&distance(a,here)>12)
        return angle(a,here);
      if(straight||end&&distance(a,target)<200)return angle(a,target);
      return null;
    }
    const d=next.gate;
    if(d&&d.progress<.85){
      if(doors&&d!==target&&!d.open&&distance(a,d)<199)this.toggle(d);
      if(distance(a,d)<137)return null;
    }
    // A diagonal line to the next centre can be blocked if the actor is
    // touching a corner. Re-centre first in that case.
    if(here&&!here.block&&here!==next&&distance(a,here)>24&&floor.ray(a,next,'walk',a.r-1)&&!d)
      return angle(a,here);
    return angle(a,next);
  }
  ranger(dt,aim){
    const a=this.ally,h=this.hero;
    if(a.hp<=0){
      a.revive-=dt;
      if(a.revive<=0){a.hp=Math.round(a.max*.5);a.inv=2;this.event('heal',a,a.hp);}
      return;
    }
    const e=closest(h,this.foes.filter(u=>u.hp>0 && distance(u,a)<a.radius && !u.entry&&!this.terrain.ray(a,u)));
    const d=distance(h,a);
    let dir=a.dir,speed=0;
    // Keep the catch-up speed until she rejoins the party. A single
    // threshold would make her switch between running and braking.
    if(d>324||(a.following&&d>210)||(d>104&&this.terrain.ray(a,h,'walk',a.r-1))){
      a.following=true;
      a.flank=0;
      const bearing=this.steer(a,h);
      if(bearing!==null){dir=bearing;speed=a.speed*1.37;}
    }else{
      a.following=false;
      // Move around the Prisoner in floor coordinates. A straight line to a
      // spot behind him would run through him whenever he turned to face her.
      const bearing=angle(h,a),turn=diff(h.dir+Math.PI,bearing);
      const cos=Math.cos(bearing),sin=Math.sin(bearing);
      const hover=aim&&Math.abs(aim.x-a.x)<41&&aim.y>a.y-111&&aim.y<a.y+14;
      const crossing=d<200&&h.vx*cos+h.vy*sin>100&&Math.abs(h.vx*sin-h.vy*cos)<175;
      const yieldWay=hover||crossing||Math.abs(turn)>2.7;
      // Remember the chosen side through the +/- pi discontinuity. A
      // cursor tracking her torso should produce one smooth continuous arc.
      if(!yieldWay&&Math.abs(turn)<1.1)a.flank=0;
      const side=a.flank||Math.sign(turn)||1;
      if(yieldWay||Math.abs(turn)>1.9)a.flank=side;
      let out=(158-d)*4;
      let across=side*(yieldWay?360:Math.min(338,Math.max(0,Math.abs(turn)-.39)*490));
      // Blend an evasive step into the orbit instead of alternating between
      // two opposite commands on the boundary of an enemy's reach.
      const near=!yieldWay&&closest(a,this.foes);
      const danger=near&&clamp((260-distance(a,near))/110,0,1);
      if(danger){
        const away=angle(near,a)+.55-bearing;
        out+=Math.cos(away)*danger*390;
        across=across*(1-danger*.7)+Math.sin(away)*danger*390;
        if(d<112)out=Math.max(out,120);
      }
      const clear=(forward,across)=>{
        const scale=Math.min(.38,73/Math.max(1,Math.hypot(forward,across)));
        const goal={x:a.x+scale*(forward*cos-across*sin),y:a.y+scale*(forward*sin+across*cos)*ISO};
        return !this.terrain.ray(a,goal,'walk',a.r-1);
      };
      if(!clear(out,across)){
        if(across&&clear(0,across))out=0;
        else if((yieldWay||Math.abs(turn)>2.38)&&clear(0,-across)){
          a.flank=-side;out=0;across=-across;
        }else{
          a.flank=0;across=0;
          if(!clear(out,0))out=0;
        }
      }
      dir=bearing+Math.atan2(across,out);
      speed=Math.min(a.speed*1.19,Math.hypot(out,across));
      if(speed<8)speed=0;
    }
    this.move(a,dir,speed*(1+a.stats.speed/100),dt,14);
    a.dir=e?angle(a,e):speed?dir:h.dir;
    if(!a.cd && e){
      a.swing=.001;
      a.cd=a.stats.interval;
    }
    if(a.swing){
      const prev=a.swing;a.swing+=dt/.33;
      if(e && prev<CONTACT && a.swing>=CONTACT){
        const power=a.stats.damage;
        this.shoot(a,a.dir,power);
        if(a.perks.has('twin')){
          const next=closest(a,this.foes.filter(f=>f!==e && f.hp>0 && distance(a,f)<a.radius&&!this.terrain.ray(a,f)));
          this.shoot(a,next?angle(a,next):a.dir+.025,power*.65);
        }
      }
      if(a.swing>=1)a.swing=0;
    }
  }
  arrows(dt){
    const a=this.ally;
    for(const s of this.shots){
      s.life-=dt;s.x+=Math.cos(s.dir)*s.speed*dt;s.y+=Math.sin(s.dir)*s.speed*dt*ISO;
      if(this.terrain.hits(s.x,s.y,false,4)){
        s.life=0;this.event('impact',s);continue;
      }
      for(const b of s.ally?this.foes:[this.hero,a]){
        if(b.hp<=0 || b.morph || s.seen.has(b) || distance(s,b)>b.r+12 || b.entry>0 || b.dodge)continue;
        const before=b.hp;
        s.seen.add(b);this.hit(b,s.a,s.power,50,'arrow',s.dir);
        if(s.ally&&!b.morph){
          this.enchant(a,b,s.weapon);
          if(a.perks.has('frost'))b.slow=Math.max(b.slow,2);
          if(a.perks.has('poison')){if(!b.poison)b.tick=.92;b.poison=3.02;}
          if(this.hero.perks.has('ironHunt'))this.hero.energy=Math.min(100,this.hero.energy+5);
          if(++a.shots%4===0&&this.hero.perks.has('ironEcho')){
            this.ironPulse(this.hero,190,36);
            if(a.hp>0)this.ironPulse(a,190,36);
          }
          if(a.shots%4===0 && a.perks.has('salve')){this.heal(a,6);this.heal(this.hero,6);}
          if(a.perks.has('blast')){
            if(b.hp&&b.hp<before&&!b.lost)this.trySever(b,a,'blast',false);
            this.event('blast',b);
            for(const other of this.foes) if(other!==b && distance(b,other)<150&&!this.terrain.ray(b,other))this.hit(other,a,14,100);
          }
          if(a.perks.has('pierce'))continue;
        }
        s.life=0;break;
      }
    }
    this.shots=this.shots.filter(s=>s.life>0);
  }
  enemy(e,dt){
    if(e.morph)return;
    if(e.burn && (e.flame-=dt)<=0){e.flame+=1;this.hit(e,this.hero,e.firePower,0,'burn');}
    if(e.poison && (e.tick-=dt)<=0){e.tick=1;this.hit(e,this.ally,8,0,'toxin');}
    if(e.bleed&&(e.bleedTick-=dt)<=0){e.bleedTick+=1;this.hit(e,this.hero,e.bleedPower,0,'bleed');}
    if(e.venom&&(e.venomTick-=dt)<=0){e.venomTick+=1;this.hit(e,this.hero,e.venomPower,0,'toxin');}
    if(e.hp<=0 || e.entry || e.morph)return;
    if(e.dazed){
      e.dir+=dt*3.1;this.move(e,e.dir,e.speed*.35,dt);return;
    }
    if(e.stun){e.wind=0; e.swing=0;this.move(e,0,0,dt);return;}
    const arms=e.lost&3,legs=e.lost&12;
    const h=this.hero, a=this.ally, bow=e.kind==='archer'&&!arms, boss=e.kind==='boss';
    const target=a.hp>0 && !boss&&!this.terrain.ray(e,a) && distance(e,a)<distance(e,h)*(bow?.85:.57)?a:h;
    const d=distance(e,target), dir=angle(e,target);
    const beat=dt*(e.attackRate||1);
    // A sister mends the most wounded member of the choir while she has line of sight.
    if(e.order==='nun'&&(e.chant-=beat)<=0){
      const patient=this.foes.find(u=>u!==e&&u.hp>0&&u.hp<u.max&&distance(u,e)<580&&!this.terrain.ray(e,u));
      if(patient){this.heal(patient,32);this.event('chant',e,patient);}
      e.chant=patient?6:1;
    }
    if(e.order==='bishop'&&(e.sermon-=beat)<=0&&d<1050){
      // A sequence of seals across the aisle, with time to step between them.
      const offsets=e.rage?[-2,-1,0,1,2]:[-1,0,1];
      for(const i of offsets){
        const x=target.x-Math.sin(dir)*i*218,y=target.y+Math.cos(dir)*i*218*ISO;
        if(!this.terrain.hits(x,y,true))
          this.hazards.push({x,y,t:1.32+Math.abs(i)*.27,life:1.32+Math.abs(i)*.27,r:119,seal:true,candle:i});
      }
      e.casting=1.32;e.swing=e.wind=0;e.salvo=false;this.event('sermon',e);e.sermon=e.rage?5:7;
    }
    if(e.casting>0){e.casting=Math.max(0,e.casting-dt);this.move(e,0,0,dt);return;}
    if(boss && (!e.phase||e.phase===3) && e.hp<e.max*.57 && !e.rage){
      e.rage=true; e.speed*=1.22;
      this.event('rage',e);
      if(e.order==='bishop')e.sermon=.4;
      else if(e.order!=='executioner')for(const b of [h,a])this.hazards.push({x:b.x,y:b.y,t:1.28,r:158});

    }
    if(e.wind>0){
      // A wind-up can end between ticks. Dropping that fraction made the
      // first "parry now" frame too early, especially with a round shield.
      const remaining=e.wind-beat;
      e.wind=Math.max(0,remaining);this.move(e,0,0,dt);
      if(!e.wind)e.swing=Math.max(Number.EPSILON,-remaining/enemySwingTime(e));
      return;
    }
    if(e.swing){
      const prev=e.swing;e.swing+=beat/enemySwingTime(e);
      if(prev<CONTACT && e.swing>=CONTACT){
        if(e.salvo){
          // A fan of iron bolts closes the safe gap outside melee reach.
          for(let j=-2;j<=2;j++)this.shoot(e,e.dir+j*.27,e.damage*.82);
          this.event('shock',e);
        }else if(bow)this.shoot(e,e.dir,e.damage);
        else{
          const power=e.bite?1.45:e.cleave?1.38:e.attackStyle==='kick'?.68:e.attackStyle==='headbutt'?.55:
            e.attackStyle==='onehand'?.85:e.spin?1.18:1;
          this.event(arms===3&&!e.bite?e.attackStyle:e.spin?'heavy':'sword',e);
          for(const b of [h,a]){
            if(!meleeReaches(e,b)||this.terrain.ray(b,e))continue;
            const before=b.hp;
            this.hit(b,e,e.damage*power*(e.rage?1.2:1),e.thrust&&e.order==='hook'?-740:boss?470:185);
            if(e.bite&&!e.morph&&e.hp>0&&b.hp<before)this.heal(e,Math.min(75,(before-b.hp)*2));
            if(e.stun||e.morph||!e.hp)break; // parry or lethal retaliation
          }
          if(e.phase===3&&!arms&&!e.morph&&e.hp&&!e.stun){
            // Delayed flames follow the sword cut, ending at the first wall.
            for(let i=1;i<=5;i++){
              const dir=e.spin?e.dir+i*TAU/5:e.dir,r=e.spin?272:116*i;
              const p={x:e.x+r*Math.cos(dir),y:e.y+ISO*r*Math.sin(dir)};
              if(this.terrain.ray(e,p)){if(e.spin)continue;break;}
              const delay=.86+i*.1;
              this.hazards.push({...p,r:e.spin?102:84,t:delay,life:delay});
            }
          }
          if(e.cleave)this.event('cleave',e);
          if(e.spin)this.event('shock',e);
        }
      }
      if(e.swing>=1){
        e.swing=0;e.cd=(e.phase===1?.14:e.phase===2?.29:boss?.48:bow?1.52:e.order==='zealot'?.37:rand(.64,1.04))*(e.fatigue?1.9:1);
        e.salvo=false;
      }
      return;
    }
    e.dir=dir;
    const clear=!this.terrain.ray(e,target);
    const style=attackStyleFor(e);
    // One arm can still grip a weapon. Bow users must draw a short blade
    // and close the distance instead of retreating to their firing range.
    const radius=style==='kick'?110:style==='headbutt'?81:
      style==='onehand'?(e.kind==='archer'?94:e.radius*.84):e.radius;
    const executioner=e.order==='executioner';
    const canVolley=boss&&!arms&&!executioner&&!e.phase;
    const cleave=executioner&&!arms&&e.attacks%3===0;
    if(d<=(cleave?560:canVolley?680:radius) && !e.cd&&clear){
      e.attackStyle=style;
      if(style==='kick')e.kickSide=e.attacks&2?-1:1;
      e.attacks++;
      e.salvo=canVolley && (d>radius || e.attacks%3===0);
      e.cleave=cleave;
      e.thrust=arms!==3&&(e.order==='piker'||e.order==='hook');
      e.bite=e.phase===2&&(arms===3||e.attacks%3===0);
      if(e.bite)e.attackStyle=null;
      e.spin=boss && (!e.phase||e.phase===3) && !cleave && !arms && !legs && !e.salvo && e.attacks%2===0;
      e.combo=e.spin?2:arms===2?1:0;
      // Short unarmed lunges let the player sidestep once direction locks.
      // Their trigger distance already includes the edge of the target.
      e.reach=e.thrust?radius:cleave?610:radius+(arms===3?-13:e.spin?66:14);
      if(e.thrust){
        const edge={x:e.x+e.reach*Math.cos(e.dir),y:e.y+e.reach*ISO*Math.sin(e.dir)};
        const stop=this.terrain.ray(e,edge);
        e.castRange=stop?distance(e,stop):e.reach;
      }
      e.arc=e.bite?.58:e.thrust?(e.order==='hook'?.14:.18):e.phase===1?.88:cleave?.24:style==='kick'?.68:style==='headbutt'?.55:1.36;
      e.wind=e.prep=enemyWindTime(e)*(e.rage?.78:1)*(e.fatigue?1.5:1);
      this.event('warn',e);
    }
    let speed=e.speed*(e.slow?.55:1);
    const stay=bow?432:radius*.7;
    if(clear&&d<stay)speed=bow && d<280?-speed*.6:0;
    if(e.wind)speed=0;
    const bearing=speed>0?this.steer(e,target):dir;
    if(bearing!==null&&speed&&!e.wind)e.dir=bearing;
    this.move(e,bearing??dir,bearing===null?0:speed,dt);
  }
  // The warden's enrage spell is an active attack, independent of floor traps.
  bossFire(dt){
    this.hazards=this.hazards.filter(f=>{
      f.t-=dt;
      if(f.t>0)return true;
      this.event(f.seal?'seal':'fire',f);
      for(const b of [this.hero,this.ally,...this.foes]){
        if(distance(f,b)<f.r && b.kind!=='boss' && (!f.seal||b===this.hero||b===this.ally))this.hit(b,f,f.seal?34:40,150,'fire');
      }
      return false;
    });
  }
  update(dt,c){
    if(this.ended)return;
    if(this.cut){this.cutStep(dt,c);return;}
    const h=this.hero;
    if(h.ward>0)h.ward=Math.max(0,h.ward-dt);
    if(hasGift(h,'grace')&&(h.graceTick-=dt)<=0){
      h.graceTick+=1;
      const chorus=hasGift(h,'chorus');
      this.heal(h,chorus?4:2);if(chorus)this.heal(this.ally,2);
    }
    if(c.x||c.y||c.attack||c.guard||c.dodge)this.goal=null;
    if(c.use){this.goal=null;if(this.interact())return;}
    if(this.goal){
      const p=this.goal;
      if(p.item&&!this.drops.includes(p)||p.hidden&&p.lock.open)this.goal=null;
      else if(distance(h,p)<(p.item?86:p.to&&!p.action?182:p.action?156:65)){
        this.goal=null;
        if(!p.key&&this.interact(p))return;
      }else{
        const dir=this.steer(h,p,true);
        if(dir!==null)c={...c,x:Math.cos(dir),y:Math.sin(dir),aim:null};
        else if(!this.doors.some(d=>d.open&&d.progress<.85)){
          this.goal=null;this.event('hint',h,'Путь преграждает завал');
        }
      }
    }
    if(!this.awake){
      if(!this.goal&&!c.x&&!c.y&&!c.attack&&!c.guard&&!c.dodge&&!c.drink)return;
      this.awake=true;
    }
    if(!this.hero.hp)return;
    this.elapsed+=dt; this.age+=dt;
    for(const step of this.steps)step.t-=dt;
    while(this.steps[0]?.t<=0)this.steps.shift();
    const hooves=h.worn.boots?.id==='horsemen'?h.worn.boots:null;
    const active=this.arena?this.foes:this.foes.filter(e=>distance(h,e)<1800||distance(this.ally,e)<950||e.burn||e.poison||e.venom||e.bleed);
    const units=[this.hero,this.ally,...active];
    for(const u of units){
      if(u!==h&&u!==this.ally)u.attackRate=hooves&&distance(h,u)<=hooves.radius&&!this.terrain.ray(h,u) ? 1-hooves.power : 1;
      for(const field of ['cd','counter','guardCD','parry','inv','rolling','chain','wait','stun','slow','poison','burn','bleed','venom','dazed','fatigue','entry','break']){
        if(u[field]>0)u[field]=Math.max(0,u[field]-dt*(field==='cd'?(u.attackRate||1):1));
      }
      if(u.recoil)u.recoil=Math.max(0,u.recoil-dt/.24);
      u.hurt=Math.max(0,u.hurt-dt*5);
      u.x+=dt*u.knockX;u.y+=dt*u.knockY*ISO;
      u.knockX*=Math.exp(-dt*10);u.knockY*=Math.exp(-dt*10);
    }
    this.player(dt,c);
    if(this.cut)return;
    this.ranger(dt,c.aim);
    for(const e of active)if(e.hp>0){
      if(this.map===e.home&&!this.inHall||e.hurt||distance(e,h)<850&&!this.terrain.ray(h,e))e.alert=true;
      if(e.alert){
        const prev=e.bodyDir??e.dir;
        this.enemy(e,dt);
        // Follow a winding passage with the body while looking ahead. The
        // locked wind-up, hit test and trail always share the exact aim.
        if(e.kind!=='boss'){
          const turn=dt*(e.kind==='brute'?8.5:e.order==='zealot'?16:12);
          const delta=diff(e.dir,prev);
          e.bodyDir=e.wind||e.swing||e.stun||e.dazed||Math.abs(delta)<=turn?e.dir:
            prev+Math.sign(delta)*turn;
        }
      }
      if(this.cut)return;
    }
    this.arrows(dt);
    if(this.cut)return;
    this.bossFire(dt);
    this.separate(units);
    for(let i=this.foes.length-1;i>=0;i--)if(!this.foes[i].hp)this.foes.splice(i,1);
    if(!this.hero.hp)return;
    this.worldStep(dt);
  }
}
