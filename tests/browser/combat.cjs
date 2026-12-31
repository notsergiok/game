// Compare a real shield block, a parry, and a sideways evasion against
// the same locked cleave. Verify the HUD follows simulation, not wall time.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const file=path.resolve(process.argv[2]||'../BlackSun-14.html');
const url='http://localhost/BlackSun.html';
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium'});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:780}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.route('**/*',route=>route.request().url()===url?
      route.fulfill({path:file,contentType:'text/html; charset=utf-8'}):route.abort());
    await page.goto(url);
    await page.waitForFunction(()=>faceSheet.naturalWidth&&Object.values(maps).every(m=>m.naturalWidth));
    for(const [w,h] of [[1280,780],[844,390],[320,568]]){
      await page.setViewportSize({width:w,height:h});
      for(const action of ['block','parry','step']){
        const state=await page.evaluate(action=>{
          mode='testing';run=new ArenaRun(event,55);FX.reset();run.rider=null;run.arena.queue=[];
          const h=run.hero;
          h.worn.off=run.copyItem('buckler');syncGear(h);
          const e=arenaEnemy('executioner',15,{x:h.x+230,y:h.y-45});
          e.cd=0;run.foes=[e];run.ally.hp=0;run.ally.revive=9;
          roomUI();run.enemy(e,.001);
          let sawCue=false;const dt=1/90;
          for(let frame=0;frame<180;frame++){
            const cue=attackCue(e,h,run.terrain);
            if(cue?.ready&&!sawCue){
              sawCue=true;
              render(run,frame*dt);
              if(action==='step')h.y+=145;
            }
            if(action==='block'&&frame===1)h.energy=95;
            run.update(dt,{x:0,y:0,guard:action==='block'||action==='parry'&&sawCue,aim:e});
            FX.update(dt);
            if(e.swing>=.4||e.recoil)break;
          }
          render(run,2);hudUpdate();
          const rect=$('#actions').getBoundingClientRect(),contact=guardContact(h);
          return {hp:h.hp,max:h.max,parries:run.parries,chip:FX.clash?.perfect??null,
            pinned:!!(contact&&contact.x===FX.clash?.point.x&&contact.y===FX.clash?.point.y),
            shield:$('#guard').dataset.item,reply:$('#strike').classList.contains('reply'),
            noOverflow:rect.left>=0&&rect.right<=innerWidth,sawCue,landed:!!e.recoil||e.swing>=.4};
        },action);
        assert.equal(state.hp,state.max,JSON.stringify(state));
        assert.ok(state.landed&&state.noOverflow);
        assert.equal(state.sawCue,action!=='block');
        assert.equal(state.parries,Number(action==='parry'));
        assert.equal(state.pinned,action!=='step');
        assert.equal(state.reply,action==='parry');
        assert.equal(state.chip,action==='step'?null:action==='parry');
        assert.equal(state.shield,'buckler');
      }
    }
    const details=await page.evaluate(()=>{
      FX.reset();run=new ArenaRun(event,7);run.rider=null;run.arena.queue=[];
      const h=run.hero,b=arenaEnemy('bishop',10,{x:h.x+175,y:h.y});
      h.worn.off=run.copyItem('rapier');syncGear(h);h.chain=.3;
      b.sermon=0;b.rage=true;run.foes=[b];roomUI();run.enemy(b,.01);
      const flames=[];
      for(const dt of [0,1.33,.27,.27]){
        run.bossFire(dt);render(run,time+=.1);hudUpdate();
        flames.push($('#votives').hidden?0:document.querySelectorAll('#votives .lit').length);
      }
      const next=$('#strike').dataset.item;
      run.player(.01,{x:0,y:0,attack:true,aim:b});
      const hit=h.strike.id;
      for(const progress of [.23,.4,.8]){
        h.swing=progress;render(run,time+=.1);hudUpdate();
      }
      h.swing=0;hudUpdate();
      return {flames,next,hit,after:$('#strike').dataset.item,marks:document.querySelectorAll('#sequence i.lit').length};
    });
    assert.deepEqual(details,{flames:[5,4,2,0],next:'rapier',hit:'rapier',after:'club',marks:2});
    assert.deepEqual(errors,[]);
    console.log('Parries, normal blocks, evasion, counter timer, hands and bishop seals passed.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
