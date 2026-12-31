const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function harness(){
  let now=0;
  const state={performance:{now:()=>now*1000},scoreThreat:run=>run};
  vm.runInNewContext(fs.readFileSync(require.resolve('../score.js'),'utf8'),state);
  const media={};
  for(const name of ['explore','combat','nave','requiem','depositions','warrant','knife','talons','inferno','gift','level','warden','bishop']){
    media[name]={
      paused:true,starts:0,
      play(){this.paused=false;this.starts++;return Promise.resolve();},
      pause(){this.paused=true;}
    };
  }
  const score=state.makeScore(null,media,false,assert.fail);
  function step(time,threat=null){
    now=time;
    score.update(threat);
    return score.status();
  }
  return {media,score,step};
}

test('music holds through a lull, then reverses mid-fade without restarting either theme',()=>{
  const {media,step}=harness();
  assert.equal(step(0).blend,0);
  assert.equal(step(.2,{}).mode,'combat');
  assert.equal(step(1.86,{}).blend,1);
  assert.equal(step(3.43).mode,'combat');
  assert.equal(step(3.61).mode,'explore');
  const middle=step(5.2).blend;
  assert.ok(middle>.45&&middle<.6);
  const turn=step(5.35,{});
  assert.equal(turn.mode,'combat');
  assert.ok(turn.blend<middle&&turn.blend>.4);
  const volume=media.combat.volume;
  step(5.35,{});
  assert.equal(media.combat.volume,volume);
  assert.equal(step(6.7,{}).blend,1);
  assert.equal(media.explore.starts,1);
  assert.equal(media.combat.starts,1);
});

test('native music ducks under a gift, respects the menu and silences active cues on mute',()=>{
  const {media,score,step}=harness();
  const base=media.explore.volume;
  score.menu(true);
  assert.equal(step(.4,{}).mode,'explore');
  assert.ok(media.explore.volume<base);
  const quiet=media.explore.volume;
  score.accent('gift');
  step(.5);
  assert.ok(media.explore.volume<quiet);
  step(2);
  assert.equal(media.explore.volume,quiet);
  score.mute(true);
  assert.ok(Object.values(media).every(el=>el.paused));
  score.accent('level');
  assert.equal(media.level.starts,0);
  score.menu(false);
  score.mute(false);
  step(3);
  assert.equal(media.explore.volume,base);
  assert.equal(media.gift.starts,1);
  assert.ok(media.gift.paused);
});

test('boss warnings survive retreat but reset at the start of another run',()=>{
  const {score,step}=harness();
  const threat={boss:{order:'bishop'}};
  assert.equal(step(0,threat).cues.bishop,1);
  step(2);
  assert.equal(step(6,threat).cues.bishop,1);
  score.reset();
  assert.equal(step(7,threat).cues.bishop,2);
});

test('native chapter changes stop both old tracks and respect silent starts',async()=>{
  const {media,score,step}=harness();
  score.reset(2);await score.ready;
  assert.equal(score.status().playing,2);
  assert.ok(media.explore.paused&&media.combat.paused);
  assert.ok(!media.nave.paused&&!media.requiem.paused);
  step(.1,{});step(2,{});
  assert.ok(media.requiem.volume>media.nave.volume);
  score.mute(true);
  score.reset(1);await score.ready;
  assert.ok(Object.values(media).every(el=>el.paused));
  score.mute(false);step(6);
  assert.equal(media.explore.starts,2);
  assert.ok(media.nave.paused&&media.requiem.paused);
  assert.ok(media.explore.volume>media.combat.volume);
});

test('the three solo movements follow the prisoner in chains, even during fast phase changes',async()=>{
  const {media,score,step}=harness();
  score.reset(3);await score.ready;
  assert.equal(score.status().pair.join('/'),'depositions/warrant');
  assert.equal(step(.1,{}).phase,0);
  assert.equal(media.knife.starts,0);
  const boss={phase:1,hp:3}, encounter={cut:{boss},boss};
  assert.equal(step(.3,encounter).movement,'knife');
  step(.9,encounter);
  assert.equal(media.warrant.volume,0);
  assert.ok(media.knife.volume>0);
  assert.equal(step(1.25).movement,'knife');
  assert.equal(step(1.5,encounter).movement,'knife');
  assert.equal(media.knife.starts,1);
  boss.phase=2;
  assert.equal(step(1.51,encounter).movement,'talons');
  step(1.64,encounter);
  assert.ok(media.knife.volume>0&&media.talons.volume>0);
  score.menu(true);
  step(2,encounter);
  assert.ok(media.knife.paused&&media.talons.volume<.14);
  score.menu(false);
  boss.phase=3;
  assert.equal(step(2.07,encounter).movement,'inferno');
  score.mute(true);assert.ok(Object.values(media).every(el=>el.paused));
  score.mute(false);step(2.6,encounter);
  assert.ok(media.talons.paused&&!media.inferno.paused);
  assert.equal(media.warden.starts,0);
  boss.hp=0;
  assert.equal(step(2.8).phase,0);
  step(4.5);
  assert.ok(media.inferno.paused&&media.depositions.volume>.3);
  assert.equal(media.depositions.starts,2); // initial play and unmute
  assert.equal(media.warrant.starts,2);
  score.reset(1);await score.ready;
  assert.ok(media.warrant.paused&&media.depositions.paused);
});

test('a late decode cannot restart an earlier phase or follow the player out of chapter three',async()=>{
  const state={};
  vm.runInNewContext(fs.readFileSync(require.resolve('../score.js'),'utf8'),state);
  const pending={},started=[];
  const decode=name=>new Promise(resolve=>{pending[name]=()=>resolve([name,{name}]);});
  const node=()=>({connect(dest){return dest;},start(){started.push(this.buffer.name);},stop(){},
    gain:{cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){}}});
  const solo=state.soloScore({currentTime:1,createBufferSource:node,createGain:node},{},decode,assert.fail,node(),node());
  solo.preload();
  solo.change(1);solo.change(2);
  pending.talons();pending.knife();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(solo.playing,2);
  solo.change(3);
  solo.retire(2);
  pending.inferno();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(started,['talons']);
});
