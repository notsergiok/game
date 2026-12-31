// Follow the real inventory controls through a cancelled binding, a drag
// confirmation, all 40 upgrades and attempts to replace sealed equipment.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const file=path.resolve(process.argv[2]||'../BlackSun-14.html');
const url='http://localhost/BlackSun.html';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',route=>route.request().url()===url?
      route.fulfill({path:file,contentType:'text/html; charset=utf-8'}):route.abort());
    await page.goto(url);
    page.setDefaultTimeout(9000);
    const click=selector=>page.click(selector);
    const text=selector=>page.locator(selector).textContent();
    const count=selector=>page.locator(selector).count();
    await page.waitForFunction(()=>faceSheet.naturalWidth&&Object.values(maps).every(m=>m.naturalWidth));
    await page.evaluate(()=>{
      run=new Run(event,77);Reports.begin();FX.reset();FX.marks=run.marks;
      showMedals();roomUI();closePanel();
      const h=run.hero;
      h.gifts.push('longarms');h.perks.add('reach');h.level=2;
      h.worn.boots=run.copyItem('boots');syncGear(h);
      run.bag.unshift(run.copyItem('ironBriefs'),run.copyItem('naginata'));
      run.praise=1000;
      equipment('hero');
    });
    const reach=()=>text('.inv-stats>div:nth-child(2) dd');
    const before=await reach();
    assert.equal(await count('[data-bless],[data-recycle]'),0);
    assert.equal(await count('[data-drop]'),1);
    await page.hover('[data-equip=legs]');
    assert.notEqual(await reach(),before);
    await click('[data-equip=legs]');
    assert.equal(await count('#inv-confirm[open] [data-bind]'),1);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await reach(),before);
    await page.mouse.move(8,8);
    await page.hover('[data-equip=legs]');
    assert.notEqual(await reach(),before);
    await page.mouse.move(8,8);
    assert.equal(await reach(),before);
    assert.equal(await page.evaluate(()=>run.hero.worn.legs.id),'rags');
    await page.dragAndDrop('[data-bag="0"]','#tryon');
    assert.equal(await page.evaluate(()=>run.hero.worn.legs.id),'rags');
    await click('#inv-confirm [data-bind]');
    assert.deepEqual(await page.evaluate(()=>[ironCore(run.hero)?.rank,run.hero.gifts.length,
      run.bag.some(i=>i.id==='rags')]),[0,0,true]);
    // The companion interrupts the inventory on the first binding.
    assert.equal(await text('.ib-voice span'),'Что? Опять? Второй раз мы это точно не переживем');
    await click('#iron-inv');
    await click('#inv-claim');
    await click('[data-iron-talent=ironGrip]');
    await page.keyboard.press('Escape');
    assert.equal(await count('[data-talent=ironGrip]'),1);
    await click('[data-talent=ironGrip]');
    assert.match(await text('#inv-detail'),/Хватка/);
    await click('[data-slot=legs]');
    assert.equal(await count('[data-remove]'),0);
    assert.match(await text('.inv-growth'),/Тяжёлый шаг/);
    assert.match(await text('.inv-growth'),/Сапоги гонца/);
    await click('[data-bless]');
    const upgrades=await page.evaluate(()=>{
      const results=[];
      for(let rank=2;rank<=IRON_MAX;rank++){
        const core=ironCore(run.hero),cost=run.blessCost(core),before=run.praise;
        if(rank===6)document.querySelector('[data-slot=boots]').click();
        document.querySelector('[data-bless]').click();
        const selected=document.querySelector('[data-slot][aria-pressed=true]').dataset.slot;
        const locks=document.querySelectorAll('.worn-slot .inv-seal').length;
        if(core.rank!==rank||before-run.praise!==cost||locks!==Math.floor(rank/5)+1||
           selected!==(rank<6?'legs':'boots'))results.push(rank);
      }
      return results;
    });
    assert.deepEqual(upgrades,[]);
    assert.match(await text('#inv-detail'),/40\/40/);
    assert.equal(await count('[data-remove],[data-bless]'),0);
    assert.ok(await page.evaluate(()=>run.bag.some(i=>i.id==='boots')));
    await click('[data-bag][title="Нагината"]');
    assert.equal(await count('[data-equip]'),0);
    await click('[data-bag][title="Рваные штаны"]');
    assert.equal(await count('[data-equip]'),0);
    await page.dragAndDrop('[data-bag][title="Рваные штаны"]','[data-slot=legs]');
    assert.equal(await page.evaluate(()=>ironCore(run.hero)?.rank),40);
    await click('[data-iron-path]');
    assert.equal(await count('[data-iron-talent]'),9);
    const beforeTemper=await page.evaluate(()=>run.praise);
    await click('[data-branch=back]');
    assert.match(await text('.ir-stand small'),/Примерка/);
    assert.equal(await page.evaluate(()=>run.hero.gear.back),'cape');
    await click('[data-temper=back]');
    assert.equal(await page.evaluate(()=>run.hero.gear.back),'ravenWings');
    await page.keyboard.press('Escape');
    await click('[data-slot=main]');
    for(let i=0;i<3;i++)await click('[data-temper=main]');
    assert.equal(await reach(),'260');
    assert.equal(await count('[data-temper=main]'),0);
    await click('[data-branch=off]');
    await click('[data-temper=off]');
    assert.deepEqual(await page.evaluate(()=>[run.praise,run.hero.gear.spikes,run.hero.gear.feathers]),
      [beforeTemper-80,1,1]);
    assert.equal(await count('[data-school]'),0);
    assert.deepEqual(errors,[]);
    console.log('Iron inventory, confirmation, locks, progression and branch OK');
  }finally{await browser.close();}
})();
