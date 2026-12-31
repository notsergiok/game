'use strict';
// A completed temple report can cross the new threshold. Only bounded
// numbers and catalogue IDs travel. No old events, text, HTML, AI state,
// effective stats, or geometry are used to reconstruct the party.
function continueTemple(report,event){
  const check=ok=>{if(!ok)throw Error('Нужен отчёт о победе в Тёмном храме.');};
  const int=(value,max,min=0)=>{
    check(Number.isInteger(value)&&value>=min&&value<=max);
    return value;
  };
  const list=(items,max)=>{
    check(Array.isArray(items)&&items.length<=max);
    return items;
  };
  const known=(id,catalog)=>typeof id==='string'&&Object.hasOwn(catalog,id);
  const s=report?.state;
  check(report?.game==='Black Sun'&&report.format===1&&s?.chapter===2&&s.ended===true&&
    s.hasKey===true&&!s.arena&&s.hero?.hp>0&&s.states?.court?.cleared);
  const seed=(Math.imul(int(s.seed,0xffffffff),1664525)+1013904223)>>>0;
  const game=new Run(()=>{},seed,3),h=game.hero,a=game.ally;
  game.practice=true;game.imported=true;
  game.found=new Set(list(s.found,512).filter(id=>known(id,CATALOG)));
  const item=(saved,slot)=>{
    const id=saved?.id;
    const sealed=known(id,IRON_PARTS)&&id!=='ironBriefs';
    check(sealed?!!slot:known(id,CATALOG));
    const obj=sealed?{...IRON_PARTS[id]}:craftItem(id,int(saved.quality,3),int(saved.rank,id==='ironBriefs'?IRON_MAX:5));
    check(!slot||obj.slot===slot||(slot==='off'&&obj.slot==='main'&&obj.weapon));
    game.found.add(id);return {...obj,uid:++game.serial};
  };
  for(const u of [h,a]){
    const old=s[u.kind];
    u.max=int(old.max,2000,1);
    u.hp=Math.min(u.max,int(old.hp,u.max)+Math.round(.35*u.max));
    u.level=int(old.level,10,1);u.shots=int(old.shots||0,10000000);
    u.worn={};
    for(const slot of Object.keys(SLOTS))if(old.worn[slot]){
      const piece=item(old.worn[slot],slot);
      check(!piece.iron||u===h);
      if(piece.weapon)check(!!piece.ally===(u===a));
      u.worn[slot]=piece;
    }
    const tree=u===h&&ironCore(h)?IRON_TALENTS:growth[u.kind];
    u.perks=new Set(list(old.perks,9).filter(id=>tree.some(row=>row[0]===id)));
  }
  check(a.worn.main?.ally);
  const rank=ironCore(h)?.rank??-1;
  for(const stage of IRON_STAGES){
    const piece=h.worn[stage.slot];
    check(stage.rank<=rank?piece?.id===stage.id:!piece?.iron);
  }
  h.gifts=list(s.hero.gifts,6).filter(id=>known(id,GIFTS));
  check(rank<0||!h.gifts.length);
  for(const key of Object.keys(DEITIES)){
    h.devotion[key]=int(s.hero.devotion[key],30);
    h.schoolPoints[key]=int(s.hero.schoolPoints[key],2);
  }
  h.woundMisses=int(s.hero.woundMisses||0,1000);
  game.bag=list(s.inventory,1024).map(obj=>item(obj,null));
  game.praise=int(s.praise,100000);game.kills=int(s.kills,100);
  game.parries=int(s.parries,1000000);game.potions=Math.min(4,int(s.potions,4)+1);
  game.pending=list(s.pending,9).map(n=>int(n,10,2));
  for(const k of ['barrel','crate'])game.broken[k]=int(s.broken[k],500);
  check(Number.isFinite(s.elapsed)&&s.elapsed>=0&&s.elapsed<1e8);
  game.elapsed=s.elapsed;
  game.previous={seed:s.seed,chapters:s.previous?2:1,visited:list(s.visited,16).length+int(s.previous?.visited??0,16),
    secrets:['well','vault'].filter(k=>s.discovered.includes(k)).length+int(s.previous?.secrets??0,2),
    time:game.elapsed,kills:game.kills};
  syncGear(h);syncGear(a);game.event=event;
  return game;
}
function bindReportPicker(){
  const field=$('#past-file'),error=$('#past-error'),button=$('#past-select'),enter=$('#past-enter');
  button.onclick=()=>field.click();
  field.onchange=async()=>{
    const file=field.files[0];if(!file)return;
    enter.hidden=true;enter.onclick=null;
    error.textContent='Чтение отчёта…';
    let game;
    try{
      if(file.size>2*1024*1024)throw Error();
      const text=await file.text();
      if(!field.isConnected||field.files[0]!==file)return;
      game=continueTemple(JSON.parse(text),event);
    }catch{
      if(!field.isConnected||field.files[0]!==file)return;
      error.textContent='Не удалось прочитать победный отчёт. Выберите JSON, сохранённый после выхода из Тёмного храма.';
      field.value='';return;
    }
    const h=game.hero;
    error.textContent='Узник · ур. '+h.level+' · '+(ironCore(h)?'Чёрный доспех +'+ironCore(h).rank:'Даров '+h.gifts.length)+
      ' · Похвала '+game.praise+' · В рюкзаке '+game.bag.length;
    enter.hidden=false;
    enter.onclick=()=>installRun(game);
  };
}
