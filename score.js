'use strict';
// Each chapter has its own synchronized pair. Only decode the pair for the
// current floor. While entering the temple let the last prison chord decay.
const SCORE_PAIRS={1:['explore','combat'],2:['nave','requiem'],3:['explore','combat']};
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
function scoreGraph(ctx,buffers,destination=ctx.destination,fade=.1){
  const stems=[],bus=ctx.createGain(),duck=ctx.createGain(),voices=new Set();
  const start=ctx.currentTime+.025;
  const output=ctx.createGain();
  output.gain.setValueAtTime(0,start);
  output.gain.linearRampToValueAtTime(1,start+fade);
  bus.connect(duck).connect(output).connect(destination);
  const sources=[];
  const length=Math.min(buffers.explore.duration,buffers.combat.duration);
  for(const name of ['explore','combat']){
    const source=ctx.createBufferSource(),stem=ctx.createGain();
    source.buffer=buffers[name];source.loop=true;source.loopEnd=length;
    stem.gain.value=0;
    source.connect(stem).connect(bus);
    source.start(start);sources.push(source);stems.push(stem);
  }
  return {
    retire(t){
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
function nativeScore(media,report){
  const loops=[media.explore,media.combat],ones=Object.keys(SCORE_ACCENTS).map(k=>media[k]);
  let blend=()=>0,menu=()=>1,dip=()=>1;
  const play=el=>el.play()?.catch(e=>{if(e.name!=='AbortError')report(e);});
  return {
    blend(t,span,fn){blend=fn;},
    menu(t,span,fn){menu=fn;},
    accent(t,name,fn){
      dip=fn;
      const el=media[name];el.volume=SCORE_ACCENTS[name][0];el.currentTime=0;play(el);
    },
    update(t){
      const levels=scoreBlend(blend(t)),scale=menu(t)*dip(t);
      loops.forEach((el,i)=>{el.volume=levels[i]*scale;});
    },
    clear(){ones.forEach(el=>el.pause());dip=()=>1;},
    retire(){loops.forEach(el=>{el.pause();el.currentTime=0;});},
    pause(){loops.forEach(el=>el.pause());},
    resume(){loops.forEach(el=>{if(el.paused)play(el);});}
  };
}

function makeScore(ctx,media,initialMenu,report,initialChapter=1){
  let chapter=initialChapter,playing,ready,request=0,accents;
  let current='explore',menu=initialMenu,muted=false,graph;
  let amount=()=>0,trim=()=>menu?.42:1,dip=()=>1;
  let lastCheck=-Infinity,lastThreat=-Infinity,boss,queued;
  const cues={gift:0,level:0,warden:0,bishop:0};
  const clock=()=>ctx?ctx.currentTime:performance.now()/1000;
  function switchTo(next,t){
    if(current===next)return;
    const goal=next==='combat'?1:0;
    current=next;
    const from=amount(t);
    const duration=Math.max(.35,Math.abs(goal-from)*(goal?1.65:3.35));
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
        connect(scoreGraph(ctx,buffers,ctx.destination,graph?SCORE_CHANGE:.1));
        return;
      }catch(err){if(token!==request)return;report(err);}
    }
    connect(nativeScore({...media,explore:media[explore],combat:media[combat]},report));
  }
  ready=load().catch(report);
  return {
    get ready(){return ready;},
    status(){
      return {mode:current,chapter,playing,muted,menu,cues:{...cues},blend:amount(clock()),native:!!graph?.update};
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
      if(menu||t-lastCheck<.105)return;
      lastCheck=t;
      const threat=scoreThreat(run);
      if(threat){
        lastThreat=t;
        if(threat.boss&&threat.boss!==boss){
          boss=threat.boss;
          accent(boss.order==='bishop'?'bishop':'warden');
        }
        switchTo('combat',t);
      }else if(t-lastThreat>=SCORE_HOLD)switchTo('explore',t);
    }
  };
}
