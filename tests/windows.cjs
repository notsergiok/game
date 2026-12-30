const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const files=['blessings','dungeon','items','terrain','world','run','landscape'];
const src=files.map(n=>fs.readFileSync(path.join(__dirname,'..',n+'.js'),'utf8')).join('\n');
const {Run,axes,ISO,visibleTile,choirFace,cachedSecrets}=vm.runInNewContext(src+`
  ;({Run,axes,ISO,visibleTile,choirFace,cachedSecrets(run,gate){
    // Isolate the hidden tile so no canvas is needed to gather dependencies.
    scenery={scale:1,edge:512,ready:true,temple:true,tiles:[gate]};
    const page={};
    paintPage(run,page,gate.x-256,gate.y+160);
    return page.secrets;
  }})
`,{document:{createElement(){return {}}}});

// Compare the projected coloured panes (43..177 above the sill) with the
// full closed gate. All intermediate positions are clipped to that opening.
function intersects(d,t,side){
  const x=t.x-d.x+(side===2?-100:0),y=t.y-d.y+(side===2?0:-62);
  const lo=Math.max(-52,x+12),hi=Math.min(52,x+88);
  if(lo>=hi)return false;
  const delta=u=>y+(u-x)*(side===2?-ISO:ISO)-u*(d.axis==='j'?ISO:-ISO);
  const a=delta(lo),b=delta(hi);
  return Math.max(a,b)>=43-156&&Math.min(a,b)<=177+2;
}

test('Both temple gate orientations, exits and revealed passages stay clear of glass',()=>{
  const found=new Set();
  for(let seed=0;seed<12;seed++){
    const run=new Run(()=>{},seed,true),f=run.terrain;
    for(const reveal of [false,true]){
      if(reveal)for(const lock of run.locks)run.revealSecret(lock.to);
      for(const d of run.doors){
        const gate=f.grid[d.id];
        if(!visibleTile(run,gate))continue;
        found.add(d.exit?'exit':d.lock?'secret':d.axis);
        assert.equal(choirFace(run,gate,d.axis==='j'?2:3),'jamb');
        if(d.exit)assert.equal(choirFace(run,gate,3),'exit');
        for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
          const t=f.tile(gate.i+i,gate.j+j);
          if(!visibleTile(run,t)||t.pit)continue;
          for(const side of [2,3]){
            const [di,dj]=axes[side];
            if(visibleTile(run,f.tile(t.i+di,t.j+dj))||choirFace(run,t,side)!=='glass')continue;
            assert.ok(!intersects(d,t,side),`gate ${d.id} overlaps window ${t.id} on seed ${seed}`);
          }
        }
      }
    }
  }
  assert.deepEqual(found,new Set(['i','j','exit','secret']));
});

test('A secret is a continuous wall until discovery, including the beam on the next cached page',()=>{
  const run=new Run(()=>{},7,true),f=run.terrain;
  const gate=f.grid[run.points.find(p=>p.hidden==='well').id];
  const near=f.tile(gate.i+1,gate.j+1);
  assert.ok(!visibleTile(run,gate));
  assert.equal(choirFace(run,near,3),'glass');
  const secrets=cachedSecrets(run,gate);
  assert.ok(run.revealSecret('well'));
  assert.ok(secrets.some(t=>visibleTile(run,t)));
  assert.equal(choirFace(run,near,3),'parapet');
});

test('The corridor edge remains visible and the first unobstructed bay retains its window',()=>{
  const run=new Run(()=>{},1247,true),f=run.terrain,gate=f.grid[run.rooms.cell.doors.spiral.id];
  const faces=[1,2,3,4].map(j=>choirFace(run,f.tile(gate.i+1,gate.j+j),2));
  assert.deepEqual(faces,['parapet','rail','rail','glass']);
});
