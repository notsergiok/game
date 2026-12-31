// Compare a second weapon, a shield and armour using real equipment actions.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const file=path.resolve(process.argv[2]||'../BlackSun-12.html');
const url='http://localhost/BlackSun.html';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:810},hasTouch:true});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',r=>r.request().url()===url?
      r.fulfill({path:file,contentType:'text/html; charset=utf-8'}):r.abort());
    await page.goto(url);
    page.setDefaultTimeout(12000);
    const text=selector=>page.locator(selector).textContent();
    const tap=selector=>page.locator(selector).tap();
    const active=()=>page.locator('[data-compare][aria-pressed=true]').getAttribute('data-compare');
    await page.waitForFunction(()=>faceSheet.naturalWidth&&Object.values(maps).every(m=>m.naturalWidth));
    await page.evaluate(()=>{
      run=new Run(event,77);Reports.begin();FX.reset();FX.marks=run.marks;
      showMedals();roomUI();closePanel();run.praise=50;
      const h=run.hero;
      h.worn.main=run.copyItem('rapier');h.worn.off=run.copyItem('buckler');
      h.gifts.push('longarms');syncGear(h);
      run.bag=['warhammer','hellfire','ironBriefs','kite'].map(id=>run.copyItem(id));
      equipment('hero');
    });
    assert.equal(await active(),'main');
    assert.equal(await text('[data-before=range]'),'302');
    assert.equal(await text('[data-stat=range]'),'225');
    const solo=await text('[data-stat=interval]');
    const location=await page.locator('[data-equip=off]').boundingBox();
    await page.hover('[data-equip=off]');
    assert.equal(await active(),'off');
    assert.equal((await page.locator('[data-equip=off]').boundingBox()).y,location.y);
    assert.equal(await text('[data-stat=parry]'),'0,066 с');
    assert.equal(await text('[data-before=parry]'),'0,096 с');
    await page.mouse.move(2,2);
    assert.equal(await active(),'main');
    await tap('[data-compare=off]');
    const paired=await text('[data-stat=interval]');
    assert.notEqual(paired,solo);
    await page.hover('[data-equip=main]');
    assert.equal(await active(),'main');
    await page.mouse.move(2,2);
    assert.equal(await active(),'off');
    assert.equal(await page.evaluate(()=>run.hero.worn.off.id),'buckler');
    const upgraded=await text('[data-gain=interval] b');
    await tap('[data-bless]');
    assert.equal(await active(),'off');
    assert.equal(await text('[data-stat=interval]'),upgraded);
    const block=await text('[data-stat=block]');
    await tap('[data-equip=off]');
    assert.equal(await text('[data-stat=interval]'),upgraded);
    assert.equal(await page.evaluate(()=>String(run.hero.stats.block)),block);
    await tap('[data-bag][title="Чёрные железные трусы"]');
    assert.equal(await text('[data-stat=range]'),'201');
    assert.equal(await text('[data-before=range]'),'302');
    assert.equal(await page.evaluate(()=>run.hero.gifts.includes('longarms')),true);
    await tap('[data-bag][title*="ПРЕИСПОДНЕЙ"]');
    assert.match(await text('.inv-duet>small'),/Боевой молот/);
    for(const [width,height] of [[900,650],[680,360],[393,852],[320,568]]){
      await page.setViewportSize({width,height});
      assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelectorAll('#panel,#inv-detail,.inv-duet,.inv-controls'))
        .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className)),[]);
    }
    await tap('[data-equip=main]');
    assert.equal(await page.evaluate(()=>run.hero.worn.main.id),'hellfire');
    await tap('[data-bag][title="Каплевидный щит"]');
    assert.equal(await text('[data-before=range]'),'335');
    assert.equal(await text('[data-stat=range]'),'—');
    await tap('[data-equip=off]');
    assert.equal(await page.evaluate(()=>run.hero.worn.main),null);
    assert.deepEqual(errors,[]);
    console.log('Hand selection, hover, actual stats, binding and mobile comparison OK');
  }finally{await browser.close();}
})();
