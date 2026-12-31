// Optional Chromium smoke test. Run after building the single-file game.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const file=path.resolve(process.argv[2]||'../BlackSun-12.html');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try{
    const page=await browser.newPage({viewport:{width:1100,height:690},acceptDownloads:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const url='http://localhost/BlackSun.html';
    await page.route('**/*',route=>route.request().url()===url?
      route.fulfill({path:file,contentType:'text/html; charset=utf-8'}):route.abort());
    await page.goto(url);
    const ready=async()=>page.waitForFunction(()=>faceSheet.naturalWidth&&Object.values(maps).every(m=>m.naturalWidth));
    const getReport=async action=>{
      const wait=page.waitForEvent('download');
      await action();
      const download=await wait;
      return JSON.parse(await fs.readFile(await download.path(),'utf8'));
    };
    await ready();
    await page.evaluate(()=>{
      const h=run.hero,w=run.copyItem('naginata');
      run.bag.push(w);run.equip(w);
      h.gifts=['longarms','grace'];run.raiseSchool('solace',5);run.raiseSchool('spiral',12);syncGear(h);
      h.inv=40;
    });
    const k=page.keyboard;
    await k.down('j');
    await page.waitForFunction(()=>run.hero.swing>0);
    await k.down('k');
    await page.waitForFunction(()=>run.hero.block&&!run.hero.swing);
    await k.up('j');await k.up('k');
    const active=await getReport(()=>k.press('F8'));
    assert.equal(active.version,'0.12');
    assert.equal(active.state.hero.worn.main.id,'naginata');
    assert.deepEqual(active.state.hero.gifts,['longarms','grace']);
    assert.ok(active.log.some(e=>e.type==='input'&&e.block&&e.attack));
    assert.ok(active.log.some(e=>e.type==='cancelStrike'));
    assert.equal(active.error,null);
    // Simulate an exception inside a single draw. The next frame must still run.
    await page.evaluate(()=>{
      const previous=render;
      render=()=>{render=previous;throw Error('test frame exception');};
    });
    await page.waitForSelector('#fault-save');
    const stopped=await getReport(()=>page.click('#fault-save'));
    assert.equal(stopped.error.stage,'render');
    assert.match(stopped.error.message,/test frame exception/);
    await page.click('#recover');
    await page.waitForFunction(at=>!mode&&run.elapsed>at+.05,stopped.state.elapsed);
    await page.reload();await ready();await k.press('Escape');
    await page.click('#log-menu');
    const last=await getReport(()=>page.click('#report-old'));
    assert.equal(last.state.seed,active.state.seed);
    assert.equal(last.error.message,stopped.error.message);
    await page.click('#report-back');await page.click('#act-two');await page.click('#skip');
    assert.equal(await page.evaluate(()=>run.temple&&run.practice),true);
    assert.deepEqual(errors,[]);
    console.log('Passed: interrupted attack, report download, render error, recovery, previous snapshot and chapter start.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
