// Exercise the packaged soundtrack through the real browser input/event path.
// Only relocate actors and shorten fights. No audio or game event mocks.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const file=path.resolve(process.argv[2]||'../BlackSun-13.html');
const url='http://localhost/BlackSun.html';

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try{
    const page=await browser.newPage({viewport:{width:980,height:600}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message.slice(0,300)));
    await page.route('**/*',route=>route.request().url()===url?
      route.fulfill({path:file,contentType:'text/html; charset=utf-8'}):route.abort());
    await page.goto(url);
    page.setDefaultTimeout(15000);
    const key=k=>page.keyboard.press(k);
    const status=()=>page.evaluate(()=>score.status());
    const waitMode=name=>page.waitForFunction(target=>score.status().mode===target,name);
    const waitCrossfade=()=>page.waitForFunction(()=>{
      const {blend}=score.status();
      return blend>.1&&blend<.9;
    });
    const waitCue=name=>page.waitForFunction(k=>score.status().cues[k]===1,name);
    const waitTime=async seconds=>page.waitForFunction(t=>mix.currentTime>=t,
      await page.evaluate(()=>mix.currentTime)+seconds);
    const checkErrors=async()=>{
      const diagnostics=await page.evaluate(()=>{
        const {error,log}=JSON.parse(Reports.serialize(run));
        return [error,...log.filter(entry=>/error/i.test(entry.type))]
          .filter(Boolean).map(e=>JSON.stringify(e).slice(0,300));
      });
      assert.deepEqual(diagnostics,[]);
      assert.deepEqual(errors,[]);
    };

    // An ordinary menu gesture should unlock playback without waking enemies.
    await page.click('#pauseBtn');
    await page.waitForFunction(()=>typeof score!=='undefined'&&score&&mix.state==='running');
    await page.evaluate(async()=>{await score.ready;});
    await checkErrors();
    assert.equal((await status()).native,false,'the packaged MP3s should decode in Web Audio');
    assert.equal((await status()).playing,1);
    assert.equal((await status()).blend,0);
    assert.equal((await status()).menu,true);
    assert.equal((await status()).mode,'explore');
    await key('Escape');
    assert.equal((await status()).menu,false);
    await key('n');assert.equal((await status()).muted,true);
    await page.waitForFunction(()=>mix.state==='suspended');
    await key('n');assert.equal((await status()).muted,false);
    await page.waitForFunction(()=>mix.state==='running');

    // Keep two ordinary enemies alive until the fade-in has run.
    await page.evaluate(()=>{
      const guard=run.foes.find(e=>e.home==='cell');
      const other=run.foes.find(e=>e.kind==='guard'&&e!==guard);
      Object.assign(other,{home:'cell',x:run.hero.x+180,y:run.hero.y});
      run.foes=[guard,other,run.foes.find(e=>e.kind==='boss')];
      guard.hp=guard.max=other.hp=other.max=3000;
      run.hero.inv=90;
    });
    await key('j');
    await waitMode('combat');await waitCrossfade();await waitTime(1.7);
    assert.equal((await status()).mode,'combat');
    assert.equal((await status()).blend,1);
    assert.equal((await status()).cues.level,0);
    const release=await page.evaluate(()=>{
      for(const e of run.foes.filter(e=>e.home==='cell'))run.hit(e,run.hero,9999);
      return mix.currentTime;
    });
    assert.equal(await page.evaluate(()=>run.hero.level),2);
    await waitCue('level');
    await waitTime(.6);
    assert.equal((await status()).mode,'combat','a short lull must not drop the combat theme');
    await waitMode('explore');await waitCrossfade();
    await page.waitForFunction(()=>score.status().blend===0);
    assert.ok(await page.evaluate(t=>mix.currentTime-t>4.5,release),'release should include both the hold and fade');
    assert.equal((await status()).mode,'explore');
    await key('u');await page.click('#learn');
    assert.equal(await page.evaluate(()=>run.pending.length),0);
    assert.equal((await status()).cues.level,1,'learning must not replay the level chord');

    const visitAltar=()=>page.evaluate(()=>{
      const p=run.points.find(p=>p.room==='solace'&&p.action==='shrine');
      Object.assign(run.hero,{x:p.x,y:p.y+85});
      run.worldStep(0);run.interact(p);
    });
    await visitAltar();
    await page.click('[data-vow="grace"]');
    assert.equal((await status()).cues.gift,0,'preview must be silent');
    await page.click('.vow .primary');await waitCue('gift');
    await visitAltar();await page.click('#gifts-close');
    assert.equal((await status()).cues.gift,1);
    await waitTime(1.5);
    await checkErrors();

    const placeParty=name=>page.evaluate(key=>{
      const r=run.rooms[key];
      Object.assign(run.hero,{x:r.x,y:r.y+62});
      Object.assign(run.ally,{x:r.x-130,y:r.y+90});
      run.worldStep(0);
    },name);
    for(const cue of ['warden','bishop']){
      const before=await status();
      assert.equal(before.cues[cue],0);
      // Stand one corridor tile outside the arena gate. The warning should
      // start here, before the first telegraph, even if the gate began open.
      await page.evaluate(()=>{
        run.hero.inv=90;
        run.foes=run.foes.filter(e=>e.kind==='boss');
        const room=run.rooms.court;
        const gate=Object.values(room.doors).find(d=>!d.exit&&!d.lock);
        const dx=100*Math.sign(gate.x-room.x),dy=62*Math.sign(gate.y-room.y);
        Object.assign(run.hero,{x:gate.x+dx,y:gate.y+dy});
        Object.assign(run.ally,{x:gate.x+2*dx,y:gate.y+2*dy});
        run.worldStep(0);
        if(!gate.open)run.toggle(gate);
      });
      await key('k');
      await waitCue(cue);
      assert.ok(await page.evaluate(()=>run.inHall&&run.foes[0].attacks===0));
      await placeParty('court');
      await waitMode('combat');
      await page.waitForFunction(()=>run.foes[0].attacks>0);
      await placeParty('cell');await waitMode('explore');
      await placeParty('court');await waitMode('combat');await waitTime(.35);
      assert.equal((await status()).cues[cue],1,'returning to the same boss must not replay the warning');
      await checkErrors();
      if(cue==='warden'){
        await page.evaluate(()=>{
          run.hit(run.foes[0],run.hero,9999);
          const exit=run.doors.find(d=>d.exit);
          Object.assign(run.hero,{x:exit.x,y:exit.y});run.toggle(exit);
        });
        await page.evaluate(()=>score.ready);
        assert.equal((await status()).playing,2);
        assert.equal((await status()).native,false);
        await page.click('#enter-temple');
        assert.equal(await page.evaluate(()=>run.chapter),2);
      }
    }
    await page.evaluate(()=>{startRun(1);return score.ready;});
    assert.equal((await status()).playing,1);
    await page.evaluate(()=>{startRun(2,true);return score.ready;});
    assert.equal((await status()).playing,2);
    assert.equal((await status()).native,false);
    await checkErrors();
    console.log('Passed: audio unlock, mute, menu, combat and release, gift, level, both boss approaches and re-entry.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
