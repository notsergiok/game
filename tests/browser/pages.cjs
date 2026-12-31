// Load the individual Pages resources under the repository subdirectory.
// Bind during an arena altar, return through the book, forge and fight.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});try{
 const page=await b.newPage({viewport:{width:1366,height:768}});
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',r=>{
   const name=new URL(r.request().url()).pathname.split('/game/')[1];
   if(name==null||name.includes('..'))return r.abort();
   return r.fulfill({path:path.resolve(__dirname,'../..',name||'index.html')});
 });
 await page.goto('http://localhost/game/');
 page.setDefaultTimeout(7500);
 await page.waitForFunction(()=>faceSheet.naturalWidth&&Object.values(maps).every(m=>m.naturalWidth));
 assert.match(await page.locator('#mapBtn b').textContent(),/^1 \/ [0-9]+$/);
 const key=k=>page.keyboard.press(k), click=sel=>page.click(sel), modeIs=async kind=>assert.equal(await page.evaluate(()=>mode),kind);
 await key('Escape');await click('#lore-open');await modeIs('lore');await key('Escape');await modeIs('pause');
 await click('#arena-start');await click('#arena-enter');
 const end=async()=>await page.evaluate(()=>{
    const a=run.arena;
    for(let n=0;n<65&&a.phase==='combat';n++){
      if(run.rider){a.delay=.38;run.worldStep(.39);}
      for(const e of run.foes)run.hit(e,run.hero,1e6);
      run.update(.01,{x:0,y:0});FX.update(.2);
    }
    render(run,time);hudUpdate();
    return [a.level,a.phase,a.prize,run.praise];
 });
 const info=await end();assert.equal(info[2],'chest');await click('[data-loot="0"]');await click('#arena-next');
 assert.equal((await end())[2],'altar');await modeIs('arenaPrize');
 await click('#arena-bag');await click('[data-bag][title="Чёрные железные трусы"]');await click('[data-equip=legs]');await click('[data-bind]');
 await modeIs('ironBind');await click('#iron-story');await modeIs('lore');await key('Escape');await modeIs('ironBind');await click('#iron-path');await modeIs('iron');
 await click('#iron-story');await key('Escape');await modeIs('iron');await key('Escape');await modeIs('equipment');await key('Escape');await modeIs('arenaPrize');
 assert.equal(await page.locator('[data-god]').count(),0);
 await key('u');await modeIs('iron');await click('[data-iron-talent="ironBond"]');await key('g');await modeIs('arenaPrize');
 await click('#decline');await click('#arena-next');await modeIs('');
 assert.equal((await end())[2],'smith');await key('g');await modeIs('iron');
 await page.evaluate(()=>{for(let i=0;i<4;i++)document.querySelector('#iron-bless').click()});
 await key('Escape');await click('#smith');assert.equal(await page.evaluate(()=>ironCore(run.hero).rank),5);
 await click('#arena-next');await key('g');
 await page.evaluate(()=>{run.praise=100;for(let i=5;i<40;i++)$('#iron-bless').click()});
 assert.equal(await page.evaluate(()=>ironCore(run.hero).rank),40);
 await key('g');await modeIs('');await page.keyboard.down('j');await page.waitForTimeout(1200);await page.keyboard.up('j');
 await modeIs('');assert.deepEqual(errors,[]);
 console.log('Split build passed. Binding during altar, story, smith, arena return, full suit, combat.');
 }finally{await b.close()}
})()
