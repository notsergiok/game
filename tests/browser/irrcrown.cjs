// Compare the inspector, equipment preview and actual attacks across both chapters.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const file=path.resolve(process.argv[2]||'../BlackSun-13.html');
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
    const inventory=()=>page.keyboard.press('i');
    await page.waitForFunction(()=>faceSheet.naturalWidth&&Object.values(maps).every(m=>m.naturalWidth));
    await page.evaluate(()=>{
      run=new Run(event,77);Reports.begin();FX.reset();FX.marks=run.marks;
      showMedals();roomUI();closePanel();
      const blade=run.copyItem('naginata');run.bag.push(blade);run.equip(blade);run.praise=10;
    });
    const pray=async(room,id)=>{
      await page.evaluate(room=>{
        const altar=run.points.find(p=>p.action==='shrine'&&p.room===room);
        Object.assign(run.hero,{x:altar.x,y:altar.y+70});
        run.worldStep(0);run.interact(altar);
      },room);
      await click('[data-vow="'+id+'"]');await click('.vow .primary');
    };
    const strike=async()=>{
      const result=await page.evaluate(()=>{
        const r=run,h=r.hero,c=r.rooms.cell;
        Object.assign(h,{x:c.x,y:c.y,swing:0,chain:0,cd:0});r.worldStep(0);
        const e=createActor('brute',h.x+322,h.y);e.home='cell';r.foes=[e];
        const idle={x:0,y:0,aim:e};
        r.player(1/90,{...idle,attack:true});
        for(let i=0;h.swing<.4&&i<90;i++)r.player(1/90,idle);
        render(r,.2);
        const tip=weaponTip(h);
        h.swing=0;r.awake=false;
        return {reach:h.strike.range,hit:e.hp<e.max,tip:tip.x-h.x,damage:Math.round(h.strike.damage)};
      });
      await inventory();await click('[data-slot=main]');
      assert.equal(await text('[data-stat=range]'),String(Math.round(result.reach)));
      assert.equal(await text('[data-stat=damage]'),String(result.damage));
      if(result.hit)assert.match(await text('.inv-attributes'),/\+50%/);
      await inventory();
      return result;
    };
    const base=await strike();
    await pray('spiral','longarms');const irr=await strike();
    await pray('ruin','horns');const both=await strike();
    assert.ok(!base.hit&&irr.hit&&both.hit&&both.damage>irr.damage);
    assert.equal(irr.reach,base.reach*1.5);assert.equal(both.reach,irr.reach);
    assert.ok(irr.tip>base.tip&&Math.abs(irr.tip-both.tip)<.01);
    await page.evaluate(()=>{run.hasKey=true;run.enterTemple();run.bag.push(run.copyItem('pike'));});
    await click('#enter-temple');await pray('spiral','tentacles');await inventory();
    await click('[data-bag][title="Пика"]');
    const solo=await text('[data-stat=interval]');
    await page.hover('[data-equip=off]');
    const paired=await text('[data-stat=interval]');
    assert.notEqual(paired,solo);
    assert.ok((await text('[data-gain=interval]')).includes(paired));
    assert.equal(await text('.inv-stats div:nth-child(2) dd'),'338 / 446');
    await click('[data-equip=off]');
    assert.equal(await text('[data-stat=interval]'),paired);
    assert.equal(await text('[data-stat=range]'),'446');
    const blessed=await text('[data-gain=damage] b');
    await click('[data-bless]');
    assert.equal(await text('[data-stat=damage]'),blessed);
    await click('[data-person=book]');await click('[data-catalog=pike]');
    assert.equal(await text('[data-stat=range]'),'297');
    assert.deepEqual(errors,[]);
    console.log('Passed both gifts, projected reach, offhand preview, blessing and codex.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
