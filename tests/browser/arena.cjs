// Exercise the packaged UI through all 15 breaks. Speed up waiting for lifts
// and defeat landed actors via Run.hit; no replacement screens or event mocks.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const file=path.resolve(process.argv[2]||'../BlackSun-11.html');
const url='http://localhost/BlackSun.html';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:780}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',route=>route.request().url()===url?
      route.fulfill({path:file,contentType:'text/html; charset=utf-8'}):route.abort());
    await page.goto(url);
    page.setDefaultTimeout(7500);
    const click=selector=>page.click(selector);
    const key=k=>page.keyboard.press(k);
    const screen=async expected=>assert.equal(await page.evaluate(()=>mode),expected);
    const snap=async name=>{
      if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,name+'.png')});
    };
    await click('#arena-shortcut');await screen('arenaIntro');
    await key('Escape');await screen('');
    await key('Escape');await click('#arena-start');await click('#arena-enter');await screen('');
    await key('m');await screen('arenaPath');
    assert.equal(await page.locator('.a-path div').count(),15);
    await key('m');
    const data=await page.evaluate(()=>JSON.parse(Reports.serialize()).state.arena);
    assert.ok(data.rider&&data.lifts.length===4&&data.phase==='combat');
    const altars=[['spiral','longarms'],['ruin','horns'],['spiral','tentacles'],['solace','marble'],['ruin','cinders']];
    let altar=0;
    for(let i=1;i<=15;i++){
      const state=await page.evaluate(()=>{
        const a=run.arena,names=[];
        for(let n=0;n<65&&a.phase==='combat';n++){
          if(run.rider){
            a.delay=.38;render(run,time);
            run.worldStep(.39);
          }
          for(const e of run.foes){
            if(e.kind==='boss'){
              render(run,time);hudUpdate();
              names.push($('#boss>span').textContent);
            }
            run.hit(e,run.hero,1e6);
          }
          run.update(.01,{x:0,y:0});
          FX.update(.2);
        }
        render(run,time);hudUpdate();
        return [a.level,a.phase,a.prize,names];
      });
      assert.equal(state[0],i);assert.equal(state[1],'rest');
      if(i%5===0)assert.equal(state[3][0],['Тюремщик Риордан','Епископ Мафусаил','Палач'][i/5-1]);
      await screen('arenaPrize');
      if(i<=4)await snap('reward'+i);
      if(i===1){
        await key('Escape');await screen('');await click('#arena-return');
        await screen('arenaPrize');await click('#arena-bag');await screen('equipment');
        await key('Escape');await screen('arenaPrize');
        await click('#arena-perk');await screen('reward');await click('#learn');
        while(await page.evaluate(()=>mode==='reward'))await click('#learn');
        await screen('arenaPrize');
      }
      if(state[2]==='chest'){
        await click('[data-loot="0"]');
        if(i===1||i===4)await page.evaluate(()=>run.equip(run.bag.at(-1)));
      }else if(state[2]==='smith'){
        await click('#smith');
      }else{
        const [god,id]=altars[altar++];
        await click('[data-god='+god+']');await screen('shrine');
        if(i===2){await key('Escape');await screen('arenaPrize');await click('[data-god='+god+']');}
        await click('[data-vow='+id+']');await click('.vow .primary');
        assert.ok(await page.evaluate(id=>run.hero.gifts.includes(id),id));
      }
      await screen('arenaPrize');
      await click('#arena-next');
    }
    await screen('arenaEnd');await snap('victory');
    assert.equal(await page.evaluate(()=>run.arena.cleared),15);
    await click('#arena-retry');await screen('');
    assert.equal(await page.evaluate(()=>run.kills),0);
    await page.evaluate(()=>run.hit(run.hero,run.rider,2000));
    await screen('arenaEnd');await click('#campaign');await screen('');
    assert.equal(await page.evaluate(()=>!run.arena&&!run.practice&&run.roomCount>1),true);
    await page.setViewportSize({width:390,height:790});await key('r');
    await snap('small');await click('#arena-enter');await key('m');await screen('arenaPath');
    assert.ok(await page.evaluate(()=>panel.scrollWidth<=panel.clientWidth));
    assert.deepEqual(errors,[]);
    console.log('Arena UI passed, 15 rewards, three bosses, both endings, restart, return to prison, small screen');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
