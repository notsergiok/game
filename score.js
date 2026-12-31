'use strict';
// Each chapter has its own synchronized pair. The three solo movements
// have independent downbeats and only load once the secret has been found.
const SCORE_PAIRS={1:['explore','combat'],2:['nave','requiem'],3:['depositions','warrant']};
const POSSESSED_MUSIC=[null,'knife','talons','inferno'];
const SCORE_CHANGE=1.35;
const SCORE_HOLD=1.7;
const SCORE_ACCENTS={
  // gain, time to hold the orchestra back, orchestra gain during the attack
  gift:   [.34,.78,.38],
  level:  [.37,.76,.38],
  warden: [.34,1.66,.25],
  bishop: [.30,2.41,.24]
};
function scoreBlend(x){
  // Close to equal power with a slight dip where both melodies overlap.
  const a=x*Math.PI/2, level=1-.12*Math.sin(a*2);
  return [.33*level*Math.cos(a),.30*level*Math.sin(a)];
}
function scoreEase(x){
  x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);
}
function scoreEnvelope(from,to,start,seconds){
  return t=>from+(to-from)*scoreEase((t-start)/seconds);
}
function scoreDip(name,start,initial){
  const [,hold,depth]=SCORE_ACCENTS[name];
  return t=>{
    const d=t-start;
    if(d<.045)return initial+(depth-initial)*scoreEase(d/.045);
    return depth+(1-depth)*scoreEase((d-hold)/.72);
  };
}
// Web Audio automation runs independently of the game's frame rate. A new
// ramp always starts from the current point, including mid-retreat reversals.
function scoreRamp(param,start,duration,at){
  param.cancelScheduledValues(start);
  param.setValueAtTime(at(start),start);
  const steps=Math.ceil(duration*22);
  for(let i=1;i<=steps;i++){
    const t=start+duration*i/steps;
    param.linearRampToValueAtTime(at(t),t);
  }
}
// One movement can be playing while another decodes. Keep the chapter pair
// running underneath so a retreat never rewinds the dungeon. Share the
// envelopes with the native audio path used in a local source checkout.
function soloScore(ctx,media,decode,report,bus,bed){
  const cache=new Map(),parts=new Map();
  let target=0,playing=0,retired=false,paused=false,room=()=>1;
  function prepare(phase){
    if(!cache.has(phase)){
      const name=POSSESSED_MUSIC[phase];
      cache.set(phase,ctx?decode(name).then(([,buffer])=>buffer).catch(err=>{
        if(!retired)report(err);
        return null;
      }):media[name]);
    }
    return cache.get(phase);
  }
  function preload(){
    if(ctx&&!retired)for(let i=1;i<POSSESSED_MUSIC.length;i++)prepare(i);
  }
  function play(el){
    el.play()?.catch(err=>{
      if(err.name==='AbortError'||retired)return;
      report(err);
      if(parts.get(playing)?.source===el)change(0);
    });
  }
  function enter(phase,t,buffer){
    if(retired||phase!==target||playing===phase)return;
    if(phase&&!buffer){change(0,t);return;}
    const span=phase?.44:1.55;
    room=scoreEnvelope(room(t),phase?0:1,t,span);
    if(ctx)scoreRamp(bed.gain,t,span,room);
    for(const [id,part] of parts){
      if(part.end)continue;
      part.end=t+span;
      part.gain=scoreEnvelope(part.gain(t),0,t,span);
      if(ctx){
        scoreRamp(part.node.gain,t,span,part.gain);
        part.source.stop(part.end+.02);
        parts.delete(id);
      }
    }
    playing=phase;
    if(!phase)return;
    // Let the first stroke of the knife be heard before the strings answer.
    const gain=scoreEnvelope(0,.3,t,phase===1?.085:.19);
    if(ctx){
      const source=ctx.createBufferSource(),node=ctx.createGain();
      source.buffer=buffer;source.loop=true;
      source.connect(node).connect(bus);
      source.onended=()=>{source.disconnect();node.disconnect();};
      scoreRamp(node.gain,t,.22,gain);
      source.start(t);
      parts.set(phase,{source,node,gain});
    }else{
      buffer.currentTime=0;buffer.volume=0;
      parts.set(phase,{source:buffer,gain});
      if(!paused)play(buffer);
    }
  }
  function change(phase,t=ctx?ctx.currentTime:performance.now()/1000){
    if(phase===target||retired)return;
    target=phase;
    if(!phase)enter(0,t);
    else if(ctx)prepare(phase).then(buffer=>enter(phase,ctx.currentTime,buffer));
    else enter(phase,t,prepare(phase));
  }
  return {
    preload,change,
    get playing(){return playing;},
    update(t,scale){
      for(const [id,part] of parts){
        if(part.end&&t>=part.end){part.source.pause();parts.delete(id);}
        else part.source.volume=part.gain(t)*scale;
      }
      return room(t);
    },
    pause(){paused=true;for(const p of parts.values())p.source.pause();},
    resume(){paused=false;for(const p of parts.values())if(p.source.paused)play(p.source);},
    retire(t){
      retired=true;
      for(const {source} of parts.values()){
        if(ctx)source.stop(t+SCORE_CHANGE+.03);
        else source.pause();
      }
      parts.clear();cache.clear();
    }
  };
}
function scoreGraph(ctx,buffers,destination=ctx.destination,fade=.1,soloFactory){
  const stems=[],bus=ctx.createGain(),duck=ctx.createGain(),voices=new Set();
  const start=ctx.currentTime+.025;
  const output=ctx.createGain();
  output.gain.setValueAtTime(0,start);
  output.gain.linearRampToValueAtTime(1,start+fade);
  bus.connect(duck).connect(output).connect(destination);
  const bed=ctx.createGain();bed.connect(bus);
  const solo=soloFactory?.(bus,bed);
  const sources=[];
  const length=Math.min(buffers.explore.duration,buffers.combat.duration);
  for(const name of ['explore','combat']){
    const source=ctx.createBufferSource(),stem=ctx.createGain();
    source.buffer=buffers[name];source.loop=true;source.loopEnd=length;
    stem.gain.value=0;
    source.connect(stem).connect(bed);
    source.start(start);sources.push(source);stems.push(stem);
  }
  return {
    solo,
    retire(t){
      solo?.retire(t);
      // Release both decoded buffers after the crossfade. Start the old
      // pair's fade from its actual gain even on a rapid chapter restart.
      const level=output.gain.value;
      output.gain.cancelScheduledValues(t);
      output.gain.setValueAtTime(level,t);
      output.gain.linearRampToValueAtTime(0,t+SCORE_CHANGE);
      for(const source of sources){
        source.onended=()=>source.disconnect();
        source.stop(t+SCORE_CHANGE+.03);
      }
    },
    blend(t,span,amount){
      stems.forEach((s,i)=>scoreRamp(s.gain,t,span,at=>scoreBlend(amount(at))[i]));
    },
    menu(t,span,level){scoreRamp(bus.gain,t,span,level);},
    accent(t,name,amount){
      const [volume,hold]=SCORE_ACCENTS[name];
      scoreRamp(duck.gain,t,hold+.72,amount);
      const source=ctx.createBufferSource(),gain=ctx.createGain();
      source.buffer=buffers[name];gain.gain.value=volume;
      const voice={source,gain};
      voices.add(voice);
      source.onended=()=>{voices.delete(voice);source.disconnect();gain.disconnect();};
      source.connect(gain).connect(destination);
      source.start(t);
    },
    clear(t){
      for(const {source,gain} of voices){
        gain.gain.setTargetAtTime(0,t,.016);
        source.stop(t+.09);
      }
      duck.gain.cancelScheduledValues(t);
      duck.gain.setTargetAtTime(1,t,.08);
    }
  };
}

// A source checkout opened as file:// can't fetch its neighbouring MP3s.
// Native media also covers browsers without an AudioContext.
function nativeScore(media,report,solo){
  const loops=[media.explore,media.combat],ones=Object.keys(SCORE_ACCENTS).map(k=>media[k]);
  let blend=()=>0,menu=()=>1,dip=()=>1;
  const play=el=>el.play()?.catch(e=>{if(e.name!=='AbortError')report(e);});
  return {
    solo,
    blend(t,span,fn){blend=fn;},
    menu(t,span,fn){menu=fn;},
    accent(t,name,fn){
      dip=fn;
      const el=media[name];el.volume=SCORE_ACCENTS[name][0];el.currentTime=0;play(el);
    },
    update(t){
      const levels=scoreBlend(blend(t)),scale=menu(t)*dip(t);
      const bed=solo?.update(t,scale)??1;
      loops.forEach((el,i)=>{el.volume=levels[i]*scale*bed;});
    },
    clear(){ones.forEach(el=>el.pause());dip=()=>1;},
    retire(t){solo?.retire(t);loops.forEach(el=>{el.pause();el.currentTime=0;});},
    pause(){solo?.pause();loops.forEach(el=>el.pause());},
    resume(){solo?.resume();loops.forEach(el=>{if(el.paused)play(el);});}
  };
}

function makeScore(ctx,media,initialMenu,report,initialChapter=1){
  let chapter=initialChapter,playing,ready,request=0,accents;
  let current='explore',menu=initialMenu,muted=false,graph;
  let amount=()=>0,trim=()=>menu?.42:1,dip=()=>1;
  let lastCheck=-Infinity,lastThreat=-Infinity,boss,queued,phase=0,prepared=false;
  const cues={gift:0,level:0,warden:0,bishop:0};
  const clock=()=>ctx?ctx.currentTime:performance.now()/1000;
  function switchTo(next,t,span){
    if(current===next)return;
    const goal=next==='combat'?1:0;
    current=next;
    const from=amount(t);
    const duration=span??Math.max(.35,Math.abs(goal-from)*(goal?1.65:3.35));
    amount=scoreEnvelope(from,goal,t,duration);
    graph?.blend(t,duration,amount);
  }
  function accent(name){
    if(muted)return;
    const t=clock();
    if(!graph){queued={name,t};return;}
    dip=scoreDip(name,t,dip(t));
    graph.accent(t,name,dip);cues[name]++;
  }
  function connect(output){
    const t=clock();
    graph?.retire(t);
    graph=output;
    playing=chapter;
    prepared=false;
    if(muted)graph.pause?.();
    graph.solo?.change(phase,t);
    graph.blend(t,3.35,amount);graph.menu(t,.3,trim);
    graph.update?.(t);
    if(!muted)graph.resume?.();
    if(queued&&t-queued.t<1)accent(queued.name);
    queued=null;
  }
  async function decode(name){
    const response=await fetch(media[name].src);
    if(!response.ok)throw Error('Music asset '+name+' · HTTP '+response.status);
    return [name,await ctx.decodeAudioData(await response.arrayBuffer())];
  }
  async function load(){
    const token=++request;
    if(playing===chapter)return;
    const [explore,combat]=SCORE_PAIRS[chapter];
    if(ctx&&!(location.protocol==='file:'&&media.explore.src.startsWith('file:'))){
      try{
        accents??=Promise.all(Object.keys(SCORE_ACCENTS).map(decode));
        const [voices,a,b]=await Promise.all([accents,decode(explore),decode(combat)]);
        if(token!==request)return;
        const buffers={...Object.fromEntries(voices),explore:a[1],combat:b[1]};
        const factory=chapter===3?(bus,bed)=>soloScore(ctx,media,decode,report,bus,bed):null;
        connect(scoreGraph(ctx,buffers,ctx.destination,graph?SCORE_CHANGE:.1,factory));
        return;
      }catch(err){if(token!==request)return;report(err);}
    }
    const solo=chapter===3?soloScore(null,media,null,report):null;
    connect(nativeScore({...media,explore:media[explore],combat:media[combat]},report,solo));
  }
  ready=load().catch(report);
  return {
    get ready(){return ready;},
    status(){
      const movement=graph?.solo?.playing||0;
      return {mode:current,chapter,playing,muted,menu,cues:{...cues},blend:amount(clock()),native:!!graph?.update,
        pair:SCORE_PAIRS[playing],phase:movement,movement:POSSESSED_MUSIC[movement]};
    },
    accent,
    menu(open){
      if(menu===open)return;
      const t=clock(),from=trim(t);
      menu=open;
      trim=scoreEnvelope(from,open?.42:1,t,.28);
      graph?.menu(t,.28,trim);
    },
    mute(value){
      if(muted===value)return;
      muted=value;
      if(value){
        queued=null;graph?.clear(clock());graph?.pause?.();dip=()=>1;
      }else{
        lastCheck=-Infinity;graph?.update?.(clock());graph?.resume?.();
      }
    },
    reset(nextChapter=chapter){
      const t=clock();
      lastThreat=lastCheck=-Infinity;boss=queued=null;
      phase=0;graph?.solo?.change(0,t);
      switchTo('explore',t);dip=()=>1;graph?.clear(t);
      if(nextChapter!==chapter){
        chapter=nextChapter;
        ready=load().catch(report);
      }
    },
    update(run){
      if(muted)return;
      const t=clock();
      graph?.update?.(t);
      if(menu||t-lastCheck<.105&&(!run?.cut||run.cut.boss.phase===phase))return;
      lastCheck=t;
      if(!prepared&&graph?.solo&&chapter===3&&run?.discovered?.has('vault')){
        prepared=true;graph.solo.preload();
      }
      const threat=scoreThreat(run);
      const next=chapter===3?threat?.boss?.phase||0:0;
      // Short sight breaks don't repeat the opening bar. On death or a
      // completed retreat let the quiet chapter theme return directly.
      if(phase&&!next&&!threat&&boss?.hp>0&&t-lastThreat<SCORE_HOLD)return;
      if(next!==phase){
        if(!next&&!threat)switchTo('explore',t,.82);
        phase=next;graph?.solo?.change(phase,t);
      }
      if(threat){
        lastThreat=t;
        if(next)boss=threat.boss;
        else if(threat.boss&&threat.boss!==boss){
          boss=threat.boss;
          accent(boss.order==='bishop'?'bishop':'warden');
        }
        switchTo('combat',t);
      }else if(t-lastThreat>=SCORE_HOLD)switchTo('explore',t);
    }
  };
}
