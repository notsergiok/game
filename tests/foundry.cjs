const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const src=['blessings','dungeon','items','terrain','world','run','scenes','landscape']
  .map(name=>fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8')).join('\n');
const {Run,distance,tribunalFires,choose}=vm.runInNewContext(src+`
  let run;
  ({Run,distance,tribunalFires,choose(game,key,option){
    run=game;
    const c=chapterScenes(run)[key].choices[option];
    return c.resolve();
  }})
`,{document:{createElement(){return {}}}});

test('The cell stays hidden until the ledger opens both gates. The trial floor is clear of scenery.',()=>{
  for(let seed=0;seed<20;seed++){
    const game=new Run(()=>{},seed,3),f=game.terrain,room=game.rooms.vault;
    const lock=game.locks.find(l=>l.to==='vault');
    const door=game.rooms[lock.from].doors.vault;
    assert.equal(room.starts.length,2);
    assert.ok(!game.points.some(p=>p.room==='vault'));
    assert.ok(!game.discovered.has('vault')&&!door.open);
    assert.ok(!f.props.some(p=>p.room==='vault'&&distance(room,p)<510));
    assert.ok(!room.tiles.some(t=>t.pit));
    for(const start of room.starts)assert.equal(f.ray(room,start,'walk',55),null);
    const [ending]=choose(game,'archive',0);
    assert.equal(ending,'unseal');
    assert.ok(game.discovered.has('vault')&&door.open&&room.doors[lock.from].open);
    assert.ok(f.path(game.rooms[lock.from],room,true).length);
    assert.ok(!game.locks.find(l=>l.to==='well').open);
    assert.ok(tribunalFires(game).length);
    for(const t of game.rooms.court.tiles)if(distance(t,game.rooms.court)<440)assert.equal(!!f.blocked(t),false);
  }
});

test('The investigator points to the right hall without revealing the chamber itself',()=>{
  const game=new Run(()=>{},365,3);
  const from=game.locks.find(l=>l.to==='vault').from;
  game.hero.hp=16;game.ally.hp=0;game.ally.revive=4;
  const [ending,result]=choose(game,'crypt',0);
  assert.equal(ending,'watch');assert.ok(result.includes(game.rooms[from].title));
  assert.ok(game.discovered.has(from)&&!game.discovered.has('vault'));
  assert.equal(game.hero.hp,game.hero.max);assert.equal(game.ally.hp,game.ally.max);
  assert.equal(game.ally.revive,0);
  choose(game,'archive',1);assert.equal(game.praise,9);
  const other=new Run(()=>{},1,3),max=other.hero.max;
  choose(other,'crypt',1);assert.equal(other.hero.max,max+25);
  other.revealSecret('vault');other.potions=3;
  assert.equal(choose(other,'archive',0)[0],'stock');assert.equal(other.potions,4);
});
