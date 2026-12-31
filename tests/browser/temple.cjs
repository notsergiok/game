// Test the offline build. Move between locations without bypassing the
// shrine, equipment, combat, chapter-transition or rendering code.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const file=path.resolve(process.argv[2]||'../BlackSun-11.html');
const url='http://localhost/BlackSun.html';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>route.request().url()===url?
      route.fulfill({path:file,contentType:'text/html; charset=utf-8'}):route.abort());
    await page.goto(url);
    page.setDefaultTimeout(13000);
    const shot=async label=>{
      if(!process.env.CAPTURE)return;
      await page.waitForTimeout(330);
      await page.screenshot({path:path.join(process.env.CAPTURE,label+'.png')});
    };
    const click=selector=>page.click(selector),key=button=>page.keyboard.press(button);
    await page.waitForFunction(()=>faceSheet.naturalWidth&&Object.values(maps).every(m=>m.naturalWidth));
    const shrine=async(name,gift)=>{
      await page.evaluate(k=>{
        const shrine=run.points.find(p=>p.room===k&&p.action==='shrine');
        Object.assign(run.hero,{x:shrine.x,y:shrine.y+85});
        run.worldStep(0);run.interact(shrine);
      },name);
      if(!gift)return;
      await click('[data-vow="'+gift+'"]');
      if(gift==='tentacles')await shot('prayer');
      await click('.vow .primary');
      assert.equal(await page.evaluate(()=>run.states[run.map].gift),gift);
    };
    // Visit all six altars in the natural order of the two chapters.
    await shrine('spiral','longarms');
    await shrine('ruin','horns');
    await shrine('solace','grace');
    await page.evaluate(()=>{
      const w=run.copyItem('naginata');run.bag.push(w);run.equip(w);
      run.bag.push(run.copyItem('claymore'));
      const boss=run.foes.find(a=>a.kind==='boss');
      run.hit(boss,run.hero,9999);
      const gate=run.doors.find(d=>d.exit);
      Object.assign(run.hero,{x:gate.x,y:gate.y});run.toggle(gate);
    });
    await click('#enter-temple');
    await shrine('spiral','tentacles');
    await shrine('ruin','cinders');
    await shrine('solace','chorus');
    await shrine('spiral');
    assert.equal(await page.evaluate(()=>mode),'gifts');
    assert.equal(await page.locator('.ev-gift').count(),2);
    await click('[data-milestone="30"]');
    assert.match(await page.locator('.ev-caption').textContent(),/Взгляд бездны/);
    await shot('gifts');
    await click('.ev-swap');await click('[data-turn="1"]');await click('.ev-swap');
    await click('#gifts-close');
    await key('i');
    await click('[data-bag][title="Клеймор"]');await click('[data-equip="off"]');
    const weapons=()=>page.evaluate(()=>[run.hero.worn.main?.id,run.hero.worn.off?.id]);
    assert.deepEqual(await weapons(),['naginata','claymore']);
    await shot('gear');
    await click('[data-slot="off"]');await click('[data-remove="off"]');
    assert.deepEqual(await weapons(),['naginata',undefined]);
    const src=await page.locator('[data-bag][title="Клеймор"]').boundingBox();
    const dest=await page.locator('[data-slot="off"]').boundingBox();
    await page.mouse.move(src.x+src.width/2,src.y+src.height/2);
    await page.mouse.down();
    await page.mouse.move(dest.x+dest.width/2,dest.y+dest.height/2,{steps:10});
    await page.mouse.up();
    assert.deepEqual(await weapons(),['naginata','claymore']);
    await key('Escape');
    await page.evaluate(()=>{
      const r=run.rooms.cell;
      Object.assign(run.hero,{x:r.x-130,y:r.y+65,inv:90});
      const e=run.foes.find(e=>e.home==='cell');
      Object.assign(e,{x:r.x+85,y:r.y+65,hp:3000,max:3000,dir:Math.PI});
      run.sever(e,4);
      run.worldStep(0);
    });
    await page.keyboard.down('j');
    await page.waitForFunction(()=>run.hero.combo===1&&run.hero.swing>.15);
    assert.equal(await page.evaluate(()=>run.hero.strike.id),'claymore');
    await page.keyboard.up('j');
    await key('k');
    assert.equal(await page.evaluate(()=>mode),'');
    const report=await page.evaluate(()=>JSON.parse(Reports.serialize(run)));
    assert.ok(report.log.some(e=>e.type==='sever'&&e.detail.limb==='leftLeg'));
    assert.equal(report.state.hero.gifts.length,6);
    assert.equal(report.error,null);
    await page.setViewportSize({width:390,height:844});
    await key('g');await click('[data-school="spiral"]');await click('[data-milestone="30"]');
    await shot('mobile');
    await click('#gifts-close');
    await page.setViewportSize({width:844,height:390});
    await key('Escape');await click('#act-two');await click('#skip-irr');
    await shrine('spiral','tentacles');await key('i');
    await click('[data-equip="off"]');
    assert.deepEqual(await weapons(),['naginata','claymore']);
    await key('Escape');await key('g');await click('[data-milestone="30"]');
    await shot('horizontal');await click('#gifts-close');
    assert.deepEqual(errors,[]);
    console.log('Passed: six prayers, repeated shrine, dual two-handers via click and drag, attack with second arm, preset and both phone layouts.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
