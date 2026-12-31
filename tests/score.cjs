const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function harness(){
  let now=0;
  const state={performance:{now:()=>now*1000},scoreThreat:run=>run};
  vm.runInNewContext(fs.readFileSync(require.resolve('../score.js'),'utf8'),state);
  const media={};
  for(const name of ['explore','combat','nave','requiem','gift','level','warden','bishop']){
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
