// The third chapter via both doors, a late-game kit, the secret, and the final gate.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const file=path.resolve(process.argv[2]||'../BlackSun-14.html');
const url='http://localhost/BlackSun.html';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:768}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>route.request().url()===url?
      route.fulfill({path:file,contentType:'text/html; charset=utf-8'}):route.abort());
    await page.goto(url);page.setDefaultTimeout(15000);
    const click=selector=>page.click(selector),key=k=>page.keyboard.press(k);
    const exit=async()=>page.evaluate(()=>{
      const e=run.foes.find(e=>e.home==='court');
      if(e)run.hit(e,run.hero,99999);
      const gate=run.doors.find(d=>d.exit);
      Object.assign(run.hero,{x:gate.x,y:gate.y});
      return run.toggle(gate);
    });
    await key('j');
    assert.ok(await exit());await click('#enter-temple');
    const victory=await page.evaluate(()=>{
      run.hit(run.foes.find(e=>e.home==='court'),run.hero,99999);
      const report=JSON.parse(Reports.serialize());
      report.state.ended=true; // The temple used to be the campaign finale.
      return JSON.stringify(report);
    });
    assert.ok(await exit());await click('#enter-tribunal');
    await page.evaluate(()=>score.ready);
    assert.deepEqual(await page.evaluate(()=>[run.chapter,run.previous.chapters,score.status().playing]),[3,2,3]);
    await key('m');assert.equal(await page.textContent('#panel h2'),'Карта застенков');
    await key('Escape');
    await key('Escape');await click('#act-three');
    await page.setInputFiles('#past-file',{name:'victory.json',mimeType:'application/json',buffer:Buffer.from(victory)});
    await page.waitForSelector('#past-enter');
    await page.setInputFiles('#past-file',{name:'old.json',mimeType:'application/json',buffer:Buffer.from('{}')});
    await page.waitForFunction(()=>document.querySelector('#past-error').textContent.includes('Не удалось'));
    assert.equal(await page.isVisible('#past-enter'),false);
    await click('#start-relics');
    assert.deepEqual(await page.evaluate(()=>[run.hero.worn.main.id,run.hero.worn.off.id]),['hellfire','angelLight']);
    await key('Escape');await click('#act-three');await click('#start-iron');
    await key('g');
    for(const slot of ['main','off','back']){
      await click('[data-branch='+slot+']');await click('[data-temper='+slot+']');
    }
    await key('Escape');
    const begin=async()=>page.evaluate(()=>{
      run.awake=true;run.revealSecret('vault');
      const room=run.rooms.vault;
      Object.assign(run.hero,{x:room.x-210,y:room.y+142});
      Object.assign(run.ally,{x:room.x-310,y:room.y+188});
      run.worldStep(.01);
    });
    await page.evaluate(()=>score.ready);
    const music=()=>page.evaluate(()=>score.status());
    const before=await music();
    assert.deepEqual(before.pair,['depositions','warrant']);
    assert.equal(before.native,false);
    assert.equal(before.phase,0);
    const checkMovement=async phase=>{
      await page.waitForFunction(n=>score.status().phase===n,phase);
      const state=await music();
      assert.equal(state.movement,[null,'knife','talons','inferno'][phase]);
      assert.equal(state.cues.warden,before.cues.warden);
    };
    await begin();
    await page.waitForSelector('#chamber-skip');
    await checkMovement(1);
    await page.setViewportSize({width:390,height:844});
    await page.waitForSelector('#chamber-answer');
    assert.match(await page.textContent('#chamber-voice'),/Ты тоже из инквизиции/);
    const stat=()=>page.evaluate(()=>JSON.parse(Reports.serialize()).state);
    const report=await stat();
    assert.equal(report.cut.line,1);assert.equal(report.hero.worn.back.temper,1);
    assert.equal(report.kills,0);
    await click('#chamber-answer');
    assert.match(await page.textContent('#chamber-voice'),/Врёшь/);
    await page.setViewportSize({width:844,height:390});
    await key('e');await page.waitForSelector('#boss');
    const kill=async()=>page.evaluate(()=>{
      const b=run.foes.find(e=>e.phase);
      run.hit(b,run.hero,99999);
    });
    for(const phase of [2,3]){
      await kill();
      await page.waitForSelector('#chamber');
      assert.equal((await stat()).cut.boss.phase,phase);
      await checkMovement(phase);
      await page.waitForFunction(()=>run.cut===null);
      await page.waitForFunction(phase=>document.querySelector('#boss>span').textContent.includes(phase),phase===2?'Клыки':'Демон');
      assert.equal((await stat()).hasKey,false);
    }
    await kill();await begin();
    await checkMovement(0);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(Reports.serialize()).log.filter(e=>e.type==='audioError')),[]);
    const after=await stat();
    assert.ok(after.states.vault.defeated);assert.equal(after.cut,null);
    assert.equal(after.kills,1);assert.equal(after.hasKey,false);
    assert.ok(await exit());await page.waitForSelector('#retry');
    assert.equal(await page.textContent('#panel h2'),'За эшафотом');
    assert.deepEqual(errors,[]);
    console.log('Passed third chapter, dialogue, phases, bounty, gate, browser audio and responsive UI.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
