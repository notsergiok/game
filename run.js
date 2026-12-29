'use strict';
// The coordinates of the floor are in the paintings' native pixels. Distances,
// headings, and velocities live in the horizontal plane before projection.
const ISO = .62, WORLD_W = 1672, WORLD_H = 941, TAU = Math.PI * 2;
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
    ['damage','Закалка клинка','Все удары сильнее на 30%.',3],
    ['haste','Буря стали','Серия ударов на 25% быстрее.',3],
    ['drain','Кровная клятва','Каждая гибель врага даёт Эрику 8 здоровья.',6],
    ['heart','Второе дыхание','+40 к максимуму здоровья и полное исцеление.',6],
    ['riposte','Возмездие','Успешный блок ранит врага на 32. Парировать легче.',4],
    ['dash','Порыв ветра','Рывок вдвое чаще. При прорыве наносит 36 урона.',5],
    ['reach','Длинная рука','Дальность ударов +25%. Третий удар круговой.',3],
    ['armor','Каменная кожа','Получаемый урон снижен на 28%.',4]
  ],
  ally:[
    ['twin','Двойная тетива','Вторая стрела наносит 65% урона.',1],
    ['frost','Ледяное жало','Стрелы замедляют врагов на 45% на 2 секунды.',4],
    ['poison','Змеиный яд','Попадание отравляет цель на 3 секунды. 8 урона в секунду.',6],
    ['pace','Быстрая рука','Мира стреляет на 40% чаще.',5],
    ['power','Стальной наконечник','Урон стрел +45%.',3],
    ['salve','Лекарь','Каждая четвёртая попавшая стрела лечит обоих на 6.',6],
    ['pierce','Навылет','Стрелы пробивают всех на пути. Урон +15%.',3],
    ['blast','Гремучая смесь','Стрелы взрываются. Соседние враги получают 14 урона.',7]
  ]
};
const traits = {
  hero:   [120,365,28,165,27],
  ally:   [85,325,24,810,16],
  guard:  [81,174,25,123,14],
  archer: [68,148,23,815,14],
  brute:  [164,138,31,154,24],
  boss:   [2290,215,43,206,37]
};
function createActor(kind,x,y){
  const [hp,speed,r,radius,damage]=traits[kind];
  const gear={};

  return {kind,x,y,r,hp,max:hp,speed,radius,damage,dir:.9,level:1,gear,perks:new Set(),
    stride:0,moving:0,swing:0,combo:0,block:false,dodge:0,hurt:0,stun:0,cd:0,wind:0,
    inv:0,slow:0,poison:0,knockX:0,knockY:0,vx:0,vy:0,attacks:0,shots:0,
    energy:100,wait:0,chain:0,parry:0,rolling:0,break:0};
}

class Run extends Expedition {
  move(a,dir,speed,dt,acc=15){
    const factor=1-Math.exp(-dt*acc);
    a.vx+=(Math.cos(dir)*speed-a.vx)*factor;
    a.vy+=(Math.sin(dir)*speed-a.vy)*factor;
    a.x+=a.vx*dt; a.y+=a.vy*dt*ISO;
    const mag=Math.hypot(a.vx,a.vy);
    a.moving=clamp(mag/Math.min(a.speed*.8,180),0,1);
    const step=Math.floor(a.stride/Math.PI);
    a.stride+=mag*.055*dt;
    if(a===this.hero && a.moving>.4 && Math.floor(a.stride/Math.PI)!==step)this.event('step',a);
  }
  // Body overlaps separate along the floor, with heavier opponents yielding less.
  separate(units){
    for(let i=0;i<units.length;i++){
      const a=units[i];
      if(a.hp<=0 || a.dodge) continue;
      for(let j=i+1;j<units.length;j++){
        const b=units[j], overlap=a.r+b.r+6-distance(a,b);
        if(overlap<=0 || b.hp<=0 || b.dodge)continue;
        const t=angle(a,b), k=a===this.hero?.18:b.kind==='boss'?.84:.5;
        const dx=Math.cos(t)*overlap,dy=Math.sin(t)*overlap*ISO;
        a.x-=dx*k;a.y-=dy*k;b.x+=dx*(1-k);b.y+=dy*(1-k);
      }
    }
    units.forEach(a=>this.constrain(a));
  }
  heal(a,n){
    if(a.hp<=0||a.hp>=a.max)return;
    const amount=Math.min(n,a.max-a.hp);
    a.hp+=amount;this.event('heal',a,amount);
  }
  hit(target,source,amount,push=0,type='hit'){
    const a=target,h=this.hero,buddy=this.ally;
    if(a.hp<=0||a.inv>0||a.dodge||a.entry>0)return;
    const dir=angle(source,a);
    if(a===h && h.block && type!=='fire' && Math.abs(diff(h.dir,dir+Math.PI))<1.6){
      const perfect=h.parry>0, cost=h.stats.block;
      if(perfect || h.energy>=cost){
        h.energy=perfect?Math.min(100,h.energy+23):h.energy-cost;
        h.wait=.55; h.inv=.13;
        if(perfect){
          this.parries++;
          if(source.hp>0)source.stun=source.kind==='boss'?.6:1.28;
        }
        this.event(perfect?'parry':'block',h);
        if(h.perks.has('riposte') || perfect)this.hit(source,h,(perfect?18:0)+(h.perks.has('riposte')?32:0),190);
        return;
      }
      h.break=.65; h.block=false;
    }
    if(a===h){
      if(hasGift(h,'marble')&&h.ward<=0){
        h.ward=7;h.inv=.34;this.event('ward',h);return;
      }
      amount*=1-h.stats.armor/100;
      h.inv=.34;
    }
    if(a===buddy){amount*=1-a.stats.armor/100;a.inv=.4;}
    amount=Math.round(amount);
    a.hp=Math.max(0,a.hp-amount); a.hurt=1;
    const k=push*(a.kind==='boss'?.09:a.kind==='brute'?.48:1);
    a.knockX+=Math.cos(dir)*k;a.knockY+=Math.sin(dir)*k;
    this.event(a===h?'hurt':type,a,amount,dir);
    if(a.hp>0)return;
    if(a===h){this.ended=true;this.event('lose',h);return;}
    if(a===buddy){
      a.revive=9; a.moving=0;this.event('down',a);return;
    }
    this.kills++;this.event('death',a,0,dir);this.rewardFor(a);
    if(h.perks.has('drain'))this.heal(h,8);
  }
  attack(h){
    const finisher=h.combo===2;
    const {style,range,damage}=h.strike;
    const circle=(finisher&&(h.perks.has('reach')||style==='light'))||style==='hell';
    const arc=circle?Math.PI:(style==='thrust'?.65:style==='sweep'?1.92:1.41)+(finisher?.39:0);
    h.arc=arc;
    let landed=false;
    for(const e of this.foes){
      const d=distance(h,e);
      if(!e.hp || d>range+e.r || Math.abs(diff(h.dir,angle(h,e)))>arc)continue;
      landed=true;
      let amount=damage*(finisher?(style==='edge'?2:1.75):1);
      if(style==='thrust' && d>range*.65)amount*=1.4;
      if(style==='chain')e.slow=1;
      if(style==='crush' && finisher && e.kind!=='boss')e.stun=.38;
      if(style==='hell'||style==='burn')this.ignite(e,style==='hell'?14:5);
      if(style==='light'&&finisher&&e.hp<e.max*.18)amount=e.hp;
      if(finisher&&hasGift(h,'claws'))this.heal(h,8);
      this.hit(e,h,amount,(finisher?430:145)*(style==='crush'?1.45:1));
    }
    if(landed && finisher && style==='light'){this.heal(h,5);this.heal(this.ally,5);}
    if(style==='hell'||style==='light')this.event(style,h,range);
    this.event(finisher?'heavy':'sword',h);
  }
  ignite(e,damage){
    if(!e.burn)e.flame=.96;
    e.burn=2.06;e.firePower=damage;
  }
  player(dt,controls){
    const h=this.hero;
    const {x,y,aim,guard,attack,dodge,drink}=controls;
    const walking=Math.hypot(x,y)>.01, mdir=walking?Math.atan2(y,x):h.dir;
    const enemy=closest(h,this.foes);
    const looking=aim?angle(h,aim):enemy?angle(h,enemy):mdir;
    if(drink){
      if(this.potions && h.hp<h.max){
        this.potions--;this.heal(h,potionPower(h));this.event('potion',h);
      }else this.event('hint',h,this.potions?'Здоровье полное':'Зелья закончились');
    }
    const cost=dashCost(h);
    if(dodge && !h.rolling && !h.dodge && h.energy>=cost){
      h.dodge=.001; h.ddir=walking?mdir:aim?looking:h.dir;
      h.rolling=h.perks.has('dash')?.46:.92;
      h.energy-=cost;h.wait=.48;h.block=false;h.swing=0;h.passed=new Set();
      this.event('dash',h);
    }
    if(h.dodge){
      h.dodge+=dt/.20;
      const ds=dt*(1330-670*h.dodge);
      h.x+=Math.cos(h.ddir)*ds; h.y+=Math.sin(h.ddir)*ds*ISO;
      if(h.perks.has('dash')||h.gear.back==='demonWings')for(const e of this.foes){
        if(!h.passed.has(e)&&distance(h,e)<85){h.passed.add(e);
          if(h.gear.back==='demonWings')this.ignite(e,14);
          if(h.perks.has('dash'))this.hit(e,h,36,200);}
      }
      h.dir=h.ddir;
      if(h.dodge>=1){
        h.dodge=0;
        if(hasGift(h,'blink')){
          this.constrain(h);
          this.event('blink',h);
          for(const e of this.foes)if(distance(h,e)<=192+e.r)this.hit(e,h,45,210);
        }
      }
      return;
    }
    if(!h.wait)h.energy=Math.min(100,h.energy+dt*(h.block?7:29));
    if(guard && !h.break){
      if(!h.block){
        h.parry=parryTime(h);
        h.swing=0;
      }
      h.block=true;
    }else h.block=false;
    if(h.swing){
      const before=h.swing; h.swing+=dt/h.duration;
      if(before<.4 && h.swing>=.4)this.attack(h);
      if(h.swing>=1)h.swing=0;
    }
    if(!h.swing){
      if(h.block || attack || aim)h.dir=looking;
      else if(walking)h.dir=mdir;
      if(!h.block && attack && !h.cd){
        h.combo=h.chain?(h.combo+1)%3:0;
        const second=h.worn.off?.weapon;
        const weapon=second && h.combo===1?h.worn.off:h.worn.main||naturalAttack;
        const factors=strikeFactors(h);
        h.strike={style:weapon.style,damage:weapon.damage*factors.force,range:weapon.range*factors.reach};
        h.duration=weapon.interval*(second?.76:1)*(h.perks.has('haste')?.80:1)*(h.combo===2?1.31:1);
        h.swing=.001;h.chain=h.duration+.39;h.cd=h.duration*.83;
      }
    }
    const speed=h.speed*(1+h.stats.speed/100);
    this.move(h,mdir,walking?speed*(h.block?.57:h.swing?.78:1):0,dt,26);
  }
  shoot(a,dir,power){
    const ally=a===this.ally;
    const speed=ally?1030:650;
    this.shots.push({a,x:a.x,y:a.y,dir,power,ally,speed,life:1.56,seen:new Set()});
    this.event('bow',a);
  }
  ranger(dt){
    const a=this.ally,h=this.hero;
    if(a.hp<=0){
      a.revive-=dt;
      if(a.revive<=0){a.hp=Math.round(a.max*.5);a.inv=2;this.event('heal',a,a.hp);}
      return;
    }
    const e=closest(h,this.foes.filter(u=>u.hp>0 && distance(u,a)<a.radius && !u.entry));
    const near=closest(a,this.foes);
    const desired={x:h.x-Math.cos(h.dir)*155, y:h.y-Math.sin(h.dir)*90+52};
    const danger=near&&distance(a,near)<205;
    let dir=angle(a,desired), speed=0;
    if(distance(a,h)>370) { dir=angle(a,h);speed=a.speed*1.35; }
    else if(danger){dir=angle(near,a)+.55;speed=a.speed*.84;}
    else if(distance(a,desired)>100){ speed=Math.min(a.speed,distance(a,desired)*1.25); }
    this.move(a,dir,speed*(1+a.stats.speed/100),dt,9);
    a.dir=e?angle(a,e):speed?dir:h.dir;
    if(!a.cd && e){
      a.swing=.001;
      a.cd=a.stats.interval;
    }
    if(a.swing){
      const prev=a.swing;a.swing+=dt/.33;
      if(e && prev<.4 && a.swing>=.4){
        const power=a.stats.damage;
        this.shoot(a,a.dir,power);
        if(a.perks.has('twin')){
          const next=closest(a,this.foes.filter(f=>f!==e && f.hp>0 && distance(a,f)<a.radius));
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
      for(const b of s.ally?this.foes:[this.hero,a]){
        if(b.hp<=0 || s.seen.has(b) || distance(s,b)>b.r+12 || b.entry>0 || b.dodge)continue;
        s.seen.add(b); this.hit(b,s.a,s.power,50,'arrow');
        if(s.ally){
          if(a.perks.has('frost'))b.slow=2;
          if(a.perks.has('poison')){if(!b.poison)b.tick=.92;b.poison=3.02;}
          if(++a.shots%4===0 && a.perks.has('salve')){this.heal(a,6);this.heal(this.hero,6);}
          if(a.perks.has('blast')){
            this.event('blast',b);
            for(const other of this.foes) if(other!==b && distance(b,other)<150)this.hit(other,a,14,100);
          }
          if(a.perks.has('pierce'))continue;
        }
        s.life=0;break;
      }
    }
    this.shots=this.shots.filter(s=>s.life>0);
  }
  enemy(e,dt){
    if(e.burn && (e.flame-=dt)<=0){e.flame+=1;this.hit(e,this.hero,e.firePower,0,'burn');}
    if(e.poison && (e.tick-=dt)<=0){e.tick=1;this.hit(e,this.ally,8,0,'toxin');}
    if(e.hp<=0 || e.entry)return;
    if(e.stun){e.wind=0; e.swing=0;this.move(e,0,0,dt);return;}
    const h=this.hero, a=this.ally, bow=e.kind==='archer', boss=e.kind==='boss';
    const target=a.hp>0 && !boss && distance(e,a)<distance(e,h)*(bow?.85:.57)?a:h;
    const d=distance(e,target), dir=angle(e,target);
    if(boss && e.hp<e.max*.57 && !e.rage){
      e.rage=true; e.speed*=1.22;
      this.event('rage',e);
      for(const b of [h,a])this.hazards.push({x:b.x,y:b.y,t:1.28,r:158});
      this.hazardCD=2.35;
    }
    if(e.wind>0){
      e.wind=Math.max(0,e.wind-dt);this.move(e,0,0,dt);
      if(!e.wind){e.swing=.001;}
      return;
    }
    if(e.swing){
      const prev=e.swing;e.swing+=dt/(boss?.48:.35);
      if(prev<.4 && e.swing>=.4){
        if(e.salvo){
          // A fan of iron bolts closes the safe gap outside melee reach.
          for(let j=-2;j<=2;j++)this.shoot(e,e.dir+j*.27,e.damage*.82);
          this.event('shock',e);
        }else if(bow)this.shoot(e,e.dir,e.damage);
        else{
          this.event(e.spin?'heavy':'sword',e);
          for(const b of [h,a]){
            if(distance(b,e)<e.reach+b.r && (e.spin||Math.abs(diff(angle(e,b),e.dir))<1.36))
              this.hit(b,e,e.damage*(e.spin?1.18:1),boss?470:185);
          }
          if(e.spin)this.event('shock',e);
        }
      }
      if(e.swing>=1){
        e.swing=0;e.cd=boss?.34:bow?1.04:rand(.57,.87);
        e.salvo=false;
      }
      return;
    }
    e.dir=dir;
    if(d<=(boss?680:e.radius) && !e.cd){
      e.attacks++;
      e.salvo=boss && (d>e.radius || e.attacks%3===0);
      e.spin=boss && !e.salvo && e.attacks%2===0;
      e.combo=e.spin?2:0;
      e.reach=e.radius+(e.spin?66:14);
      e.wind=e.prep=(e.spin?.8:e.salvo?.65:bow?.55:e.kind==='brute'?.66:.43)*(e.rage?.78:1);
      this.event('warn',e);
    }
    let speed=e.speed*(e.slow?.55:1);
    const stay=bow?432:e.radius*.7;
    if(d<stay)speed=bow && d<280?-speed*.6:0;
    if(e.wind)speed=0;
    this.move(e,dir,speed,dt);
  }
  traps(dt){
    this.hazardCD-=dt;
    if(this.hazardCD<0 && (this.map==='forge' || this.foes.some(e=>e.kind==='boss'))){
      this.hazardCD=this.map==='court'?1.97:2.72;
      this.hazards.push({x:this.hero.x,y:this.hero.y,r:146,t:1.23});
    }
    this.hazards=this.hazards.filter(f=>{
      f.t-=dt;
      if(f.t>0)return true;
      this.event('fire',f);
      for(const b of [this.hero,this.ally,...this.foes]){
        if(distance(f,b)<f.r && b.kind!=='boss')this.hit(b,f,this.map==='court'?40:29,150,'fire');
      }
      return false;
    });
  }
  update(dt,c){
    if(this.ended)return;
    const h=this.hero;
    if(h.ward>0)h.ward=Math.max(0,h.ward-dt);
    if(hasGift(h,'grace')&&(h.graceTick-=dt)<=0){h.graceTick+=1;this.heal(h,2);}
    if(c.x||c.y||c.attack||c.guard||c.dodge)this.goal=null;
    if(this.goal && !this.drops.includes(this.goal) && !this.doors.includes(this.goal) && !this.points.includes(this.goal))this.goal=null;
    if(c.use || (this.goal && distance(this.hero,this.goal)<98)){
      const target=c.use?this.nearest():this.goal;
      this.goal=null;
      if(this.interact(target))return;
    }
    if(this.goal){
      const dir=angle(this.hero,this.goal);
      c={...c,x:Math.cos(dir),y:Math.sin(dir),aim:null};
    }
    if(!this.awake){
      if(!c.x&&!c.y&&!c.attack&&!c.guard&&!c.dodge&&!c.drink)return;
      this.awake=true;
    }
    if(!this.hero.hp)return;
    this.elapsed+=dt; this.age+=dt;
    const units=[this.hero,this.ally,...this.foes];
    for(const u of units){
      for(const field of ['cd','parry','inv','rolling','chain','wait','stun','slow','poison','burn','entry','break']){
        if(u[field]>0)u[field]=Math.max(0,u[field]-dt);
      }
      u.hurt=Math.max(0,u.hurt-dt*5);
      u.x+=dt*u.knockX;u.y+=dt*u.knockY*ISO;
      u.knockX*=Math.exp(-dt*10);u.knockY*=Math.exp(-dt*10);
    }
    this.player(dt,c);
    this.ranger(dt);
    for(const e of this.foes)if(e.hp>0)this.enemy(e,dt);
    this.arrows(dt);
    if(this.foes.length)this.traps(dt);
    this.separate(units);
    // Retain the identity of this room's array on every tick.
    for(let i=this.foes.length-1;i>=0;i--)if(!this.foes[i].hp)this.foes.splice(i,1);
    if(!this.hero.hp)return;
    this.worldStep(dt);
    if(this.area.kind==='combat' && !this.foes.length && !this.states[this.map].cleared)this.clearRoom();
  }
}
