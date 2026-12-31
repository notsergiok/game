'use strict';
// Snapshot only. The mixer owns the hold/release times and remembers which
// boss has already been announced. Enemy.alert on its own lasts indefinitely.
function scoreThreat(run){
  if(!run?.awake||run.ended||run.hero.hp<=0)return null;
  if(run.cut)return {boss:run.cut.boss};
  if(run.arena){
    if(run.rider?.kind==='boss')return {boss:run.rider};
    const live=run.foes.find(e=>e.hp>0);
    return live?{boss:live.kind==='boss'?live:null}:null;
  }
  const {hero,ally,terrain}=run;
  const friend=ally.hp>0&&distance(hero,ally)<950;
  const arena=run.rooms.court;
  // Each corridor has two gates. Wait for the gate at the *arena* end to
  // open, even when the prisoner opened the far gate much earlier.
  function approachingArena(){
    if(!run.inHall)return run.map==='court';
    const link=run.link;
    if(!link||link.a!=='court'&&link.b!=='court')return false;
    const door=arena.doors[link.a==='court'?link.b:link.a];
    return door?.open&&!door.exit&&distance(hero,door)<3*CELL;
  }
  function engaged(e,actor,activeRange,noticeRange){
    const d=distance(e,actor);
    if(d>=activeRange)return false;
    if(e.alert||e.wind||e.swing||e.hurt){
      // A pillar can block sight while the enemy circles it. Check the
      // physical tiles, not the room where this enemy originally spawned.
      const here=terrain.at(actor.x,actor.y),there=terrain.at(e.x,e.y);
      if(here&&there&&((here.room&&here.room===there.room)||
          (here.link&&here.link===there.link)))return true;
      // Across a threshold a shut door must actually end a pursuit.
      return !terrain.ray(e,actor);
    }
    // A companion can begin drawing her bow before the target wakes up.
    return d<noticeRange&&!terrain.ray(e,actor);
  }
  let combat=false;
  for(const e of run.foes){
    const boss=e.kind==='boss';
    if(e.hp<=0||e.entry||combat&&!boss)continue;
    if(boss&&terrain.at(e.x,e.y)?.room==='court'&&approachingArena())return {boss:e};
    if(engaged(e,hero,1800,850)||friend&&engaged(e,ally,950,ally.radius)){
      if(boss)return {boss:e};
      combat=true;
    }
  }
  if(combat)return {boss:null};
  // Damage can still arrive after the shooter or caster dies.
  for(const f of run.hazards){
    if(f.t>0&&(distance(f,hero)<f.r+CELL||friend&&distance(f,ally)<f.r+CELL))return {boss:null};
  }
  function incoming(s,a){
    const x=a.x-s.x,y=(a.y-s.y)/ISO;
    const c=Math.cos(s.dir),d=Math.sin(s.dir),along=x*c+y*d;
    return along>=0&&along<s.speed*s.life+CELL&&Math.abs(x*d-y*c)<CELL&&!terrain.ray(s,a);
  }
  for(const s of run.shots){
    if(!s.ally&&s.life>0&&(incoming(s,hero)||friend&&incoming(s,ally)))return {boss:null};
  }
  return null;
}
