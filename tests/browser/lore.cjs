// The book is optional. Reading or closing it at any point must leave
// the run paused; the identities are revealed only on the last page.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const file=path.resolve(process.argv[2]||'../BlackSun-13.html');
const url='http://localhost/BlackSun.html';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:768}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.route('**/*',route=>route.request().url()===url?
      route.fulfill({path:file,contentType:'text/html; charset=utf-8'}):route.abort());
    await page.goto(url);
    page.setDefaultTimeout(7500);
    const click=selector=>page.click(selector);
    const key=k=>page.keyboard.press(k);
    const leaf=async n=>assert.equal(await page.textContent('#lore-count'),n+' / 6');
    const paused=async()=>assert.equal(await page.evaluate(()=>mode),'pause');
    const article=page.locator('.lore-book article');
    await key('Escape');await paused();
    const before=await page.evaluate(()=>run.elapsed);
    await click('#lore-open');await leaf(1);
    await key('ArrowLeft');await leaf(1);
    await key('ArrowRight');await leaf(2);
    await key('ArrowLeft');await leaf(1);
    await key('Tab');await key('Tab');await key('Enter');await leaf(2);
    await key('Space');await leaf(3);
    await click('#lore-prev');await leaf(2);
    await key('Escape');await paused();
    await click('#lore-open');
    const images=new Set();
    for(let i=1;i<=6;i++){
      await leaf(i);
      images.add(await page.getAttribute('.lore-plate svg','aria-label'));
      const text=await article.textContent();
      assert.equal(text.includes('Зови меня Друг'),i===6);
      if(i===5){
        assert.match(await page.textContent('#lore-next'),/Узнать тайну/);
        for(const [width,height] of [[320,568],[568,320],[390,824],[1366,768]]){
          await page.setViewportSize({width,height});
          const visible=await page.evaluate(()=>{
            const a=panel.querySelector('article').getBoundingClientRect();
            const warn=document.getElementById('lore-warning').getBoundingClientRect();
            const btn=document.getElementById('lore-next').getBoundingClientRect();
            return a.height>100&&warn.height>0&&warn.top>=a.bottom-1&&warn.bottom<=btn.top&&
              btn.height>0&&btn.bottom<=innerHeight&&btn.right<=innerWidth;
          });
          assert.ok(visible,'warning and navigation fit '+width+'×'+height);
          await key('End');
          assert.ok(await article.evaluate(el=>el.scrollTop+el.clientHeight>=el.scrollHeight-1));
          await key('Home');
          assert.equal(await article.evaluate(el=>el.scrollTop),0);
        }
      }
      if(i===6)assert.match(text,/Генри.*Узником.*Паразита/s);
      await click('#lore-next');
    }
    assert.equal(images.size,6);
    await leaf(1);await click('#lore-prev');await paused();
    await click('#lore-open');await click('#panel .close');await paused();
    assert.equal(await page.evaluate(()=>run.elapsed),before);
    assert.deepEqual(errors,[]);
    console.log('Lore: six plates, warning, small screens, keyboard, replay and pause passed');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
