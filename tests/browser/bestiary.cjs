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
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',route=>route.request().url()===url?
      route.fulfill({path:file,contentType:'text/html; charset=utf-8'}):route.abort());
    await page.goto(url);page.setDefaultTimeout(15000);
    const click=sel=>page.click(sel),key=k=>page.keyboard.press(k);
    const selected=()=>page.getAttribute('button[data-foe][aria-pressed=true]','data-foe');
    const checkPanel=async()=>assert.ok(await page.evaluate(()=>
      panel.scrollWidth<=panel.clientWidth+1&&panel.scrollHeight<=panel.clientHeight+1&&
      document.querySelector('.turntable').offsetHeight>=135));
    const state=()=>page.evaluate(()=>[run.elapsed,run.foes.map(u=>[u.hp,u.x,u.y,u.dir,u.gear.order])]);
    await key('j');await key('Escape');
    const before=await state();
    await click('#bestiary-open');await checkPanel();
    assert.equal(await selected(),'guard');
    await key('ArrowUp');assert.equal(await selected(),'hook');
    await key('ArrowDown');assert.equal(await selected(),'guard');
    const images=await page.evaluate(async()=>{
      const step=()=>new Promise(res=>requestAnimationFrame(res));
      const canvas=document.querySelector('.turntable canvas');
      const c=document.createElement('canvas');c.width=140;c.height=95;
      const ctx=c.getContext('2d',{willReadFrequently:true});
      const result=new Set();
      for(const b of document.querySelectorAll('button[data-foe]')){
        b.click();
        for(const pose of document.querySelectorAll('button[data-pose]')){
          pose.click();const t=performance.now();
          while(performance.now()-t<68)await step();
          ctx.clearRect(0,0,140,95);ctx.drawImage(canvas,0,0,140,95);
          const pixels=ctx.getImageData(0,0,140,95).data;
          if(pixels.filter((v,i)=>i%4===3&&v>150).length<120)throw Error('Missing '+b.dataset.foe);
          result.add(c.toDataURL());
        }
      }
      return result.size;
    });
    assert.equal(images,30);
    assert.equal(await page.textContent('[data-pose=hit]'),'Выпад');
    await click('#study-slow');assert.equal(await page.getAttribute('#study-slow','aria-pressed'),'true');
    await key('ArrowLeft');await key('ArrowRight');
    const rect=await page.locator('.turntable canvas').boundingBox();
    await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
    await page.mouse.down();await page.mouse.move(rect.x+rect.width*.8,rect.y+rect.height/2,{steps:4});
    await page.mouse.up();
    for(const [width,height] of [[320,568],[390,844],[844,390]]){
      await page.setViewportSize({width,height});
      await click('[data-foe=nun]');await checkPanel();
      assert.equal(await page.textContent('[data-pose=hit]'),'Выстрел');
      await click('[data-foe=tormentor]');await checkPanel();
    }
    await key('Escape');await page.waitForSelector('#bestiary-open');
    assert.deepEqual(await state(),before);
    await click('#bestiary-open');await click('#panel .close');
    await key('Escape');await page.waitForFunction(t=>run.elapsed>t,before[0]);
    assert.deepEqual(errors,[]);
    console.log('Passed inspection of all ten foes in three poses, touch layout, keyboard navigation and pause isolation.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
