// Validate the world-to-map projection and both ways to inspect the party.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const file=path.resolve(process.argv[2]||'../BlackSun-12.html');
const url='http://localhost/BlackSun.html';

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:760}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',route=>route.request().url()===url?
      route.fulfill({path:file,contentType:'text/html; charset=utf-8'}):route.abort());
    await page.goto(url);
    page.setDefaultTimeout(8000);
    const key=k=>page.keyboard.press(k);
    const checkMap=async hall=>{
      const stats=await page.evaluate(()=>{
        const a=run.hero,map=$('#dungeon'),pointer=$('#atlas-hero');
        const rect=map.getBoundingClientRect(),r=pointer.getBoundingClientRect();
        const ti=run.terrain.at(a.x,a.y);
        // Project relative to an actual floor tile, deliberately off centre.
        const x=rect.left+(ti.i+(a.x-ti.x)/200+(a.y-ti.y)/124)*rect.width/88;
        const y=rect.top+(ti.j-(a.x-ti.x)/200+(a.y-ti.y)/124)*rect.height/88;
        const dx=(Math.cos(a.dir)+Math.sin(a.dir))*rect.width;
        const dy=(Math.sin(a.dir)-Math.cos(a.dir))*rect.height;
        const m=new DOMMatrix(getComputedStyle(pointer.firstChild).transform);
        const overlap=Array.from(map.querySelectorAll('.room-name')).some(el=>{
          const b=el.getBoundingClientRect();
          return r.top<b.bottom&&r.bottom>b.top&&r.left<b.right&&r.right>b.left;
        });
        return {error:Math.hypot(r.left+r.width/2-x,r.top+r.height/2-y),overlap,
          alignment:(m.a*dx+m.b*dy)/Math.hypot(dx,dy),here:!!map.querySelector('.here'),
          block:getComputedStyle(pointer).pointerEvents,legend:$('.map-key b').textContent};
      });
      assert.ok(stats.error<1,JSON.stringify(stats));
      assert.ok(stats.alignment>.9999,JSON.stringify(stats));
      assert.equal(stats.block,'none');
      assert.equal(stats.here,!hall);
      assert.equal(stats.overlap,false);
      assert.match(stats.legend,hall?/Тюремный ход|Крытая галерея/:/Вы здесь/);
    };
    await page.evaluate(()=>{
      run=new Run(event,3246);Reports.begin();FX.reset();FX.marks=run.marks;
      showMedals();roomUI();closePanel();
      run.hero.x+=43;run.hero.y-=27;run.hero.dir=.27;
    });
    await key('m');await checkMap(false);
    await page.evaluate(()=>{
      closePanel();
      const d=Object.values(run.area.doors).find(g=>!g.exit&&!g.lock);
      Object.assign(run.hero,{x:d.x,y:d.y,dir:2.73});
      run.worldStep(0);atlas();
    });
    await checkMap(true);
    for(const [width,height] of [[390,844],[844,390]]){
      await page.setViewportSize({width,height});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      await checkMap(true);
    }
    assert.ok(await page.evaluate(()=>{
      const button=$('#dungeon .adjacent');
      const room=run.rooms[button.dataset.to];button.click();
      return !mode&&run.goal===room;
    }));
    await page.evaluate(()=>startRun(2,true));
    await key('m');await checkMap(false);await key('m');
    await key('=');await key('=');await key('=');
    assert.equal(await page.evaluate(()=>view.s/view.base),2);
    await key('0');
    assert.equal(await page.evaluate(()=>view.s/view.base),1);
    await key('i');await page.click('[data-study]');
    const models=page.locator('#inv-study canvas:visible');
    assert.equal(await models.count(),2);
    const read=()=>models.first().evaluate(c=>c.toDataURL());
    const front=await read();
    await key('ArrowRight');
    assert.ok(front!==await read());
    await page.click('[data-look=ally]');
    assert.equal(await models.count(),1);
    await page.setViewportSize({width:390,height:844});
    await page.click('[data-look=ally]');
    assert.equal(await models.count(),2);
    await page.click('[data-look=hero]');
    assert.equal(await models.count(),1);
    await key('Escape');await page.waitForSelector('#inv-study',{state:'hidden'});
    assert.equal(await page.evaluate(()=>mode),'equipment');
    await key('i');
    assert.equal(await page.evaluate(()=>mode),'');
    assert.deepEqual(errors,[]);
    console.log('Passed: map location in rooms and corridors, facing, routing, zoom and both party models.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
