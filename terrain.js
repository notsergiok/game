'use strict';
// Metric square cells, projected to 200 × 124 diamonds. i runs SE, j runs SW.
const CELL=100*Math.SQRT2, STRIDE=96;
const cellPoint=(i,j)=>({x:(i-j)*100,y:(i+j)*62,i,j});
const axes=[[1,0],[0,1],[-1,0],[0,-1]];
class Terrain {
  constructor({rooms,locks,arena},seed){
    this.grid=[]; this.tiles=[]; this.props=[]; this.doors=[]; this.points=[];
    this.lights=[];this.traps=[];this.revision=0;
    let state=seed^0x7ab52719;
    const roll=n=>Math.floor(((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)*n);
    const add=(i,j,room,link=null)=>{
      const tile={...cellPoint(i,j),id:i+STRIDE*j,room,link,variant:roll(255)};
      this.tiles.push(tile);this.grid[tile.id]=tile;return tile;
    };
    const prop=(t,kind,r=0)=>{
      const p={kind,variant:roll(4),x:t.x,y:t.y,id:t.id,room:t.room,r};
      this.props.push(p);
      if(r)t.block=p;
      if(kind==='torch')this.lights.push(p);
      if(kind==='trap'){
        p.offset=roll(400)/100;p.phase=0;this.traps.push(p);t.trap=p;
      }
      t.busy=true;
      return p;
    };
    if(arena){buildArenaFloor(rooms.cell,add,prop);return;}
    for(const a of Object.values(rooms)){
      const start=a.key==='cell',boss=a.key==='court',small=a.kind==='secret';
      // The shackled prisoner and both interrogators need uninterrupted sight lines.
      const trial=a.inquisition&&a.key==='vault';
      const w=trial?6:start?5+roll(2):boss?8:small?3+roll(2):4+roll(5);
      const h=trial?6:start?5+roll(2):boss?7:small?4:4+roll(5);
      const shape=trial?0:roll(5),sx=roll(2)?1:-1,sy=roll(2)?1:-1;
      Object.assign(a,cellPoint(11+a.col*22,11+a.row*22),{w,h,shape,tiles:[],starts:[],pos:[12.5+a.col*25,12.5+a.row*25]});
      // Each profile keeps two continuous axes to connect every possible door.
      for(let u=-w;u<=w;u++)for(let v=-h;v<=h;v++){
        const x=Math.abs(u),y=Math.abs(v);
        if(x>1 && y>1 && [
          x+y>w+h-Math.floor(Math.min(w,h)*.65),
          x>w*.56&&y>h*.55,
          u*sx>1&&v*sy>1,
          x>w-2&&Math.abs(v-sy)>2||y>h-2&&Math.abs(u-sx)>2,
          x+y>w+h-2||u*sx>2&&v*sy>2
        ][shape])continue;
        a.tiles.push(add(a.i+u,a.j+v,a.key));
      }
      const at=(u,v)=>this.tile(a.i+u,a.j+v);
      const spawn=(u,v)=>{const t=at(u,v);t.busy=true;a.starts.push({x:t.x,y:t.y});};
      if(start)spawn(1,-3);
      else if(boss)spawn(-1,-1);
      else for(let n=0;n<a.enemies.length;n++)spawn(n?-2:2,n?1:-1);
      if(!trial&&(a.kind!=='combat'||a.key==='forge')){
        const relic=prop(at(-1,-1),'relic',65);
        if(a.kind!=='combat'){relic.action=a.kind;this.points.push(relic);}
        this.lights.push(relic);
      }
      const clearance=trial?510:a.inquisition&&boss?440:260;
      const free=t=>t&&!t.busy&&!t.pit&&t.i!==a.i&&t.j!==a.j&&distance(a,t)>clearance;
      const choose=(test=()=>true)=>{
        const list=a.tiles.filter(t=>free(t)&&test(t));return list[roll(list.length)];
      };
      // Symmetric colonnades and warm light near the room's edge.
      for(const q of [-1,1])for(const z of [-1,1]){
        const col=at(q*(w>6?4:3),z*(h>6?4:3));
        if(free(col))prop(col,'column',57);
        const fire=choose(t=>(t.i-a.i)*q>0&&(t.j-a.j)*z>0&&
          (Math.abs(t.i-a.i)>=w-1||Math.abs(t.j-a.j)>=h-1));
        if(fire)prop(fire,'torch',26);
      }
      if(start||a.key==='prison'||a.inquisition&&a.key==='ossuary'){
        const bed=at(-w,-1);
        if(!bed.busy&&!bed.pit)prop(bed,'bed',48);
        if(!a.inquisition)for(let v=-1;v<=1;v++){
          const t=at(-w,v);
          if(t&&!(a.col&&Object.keys(a.doors).some(k=>rooms[k]?.col<a.col)&&!v)){
            const bars=prop(t,'bars');bars.x-=49;bars.y-=30;bars.axis='i';
          }
        }
      }
      if(!start&&!small){
        for(let n=0;n<(a.kind==='combat'?2:1);n++){
          const t=choose(t=>distance(a,t)>370);if(!t)continue;
          t.pit=true;
          for(const [di,dj] of axes){
            const s=this.tile(t.i+di,t.j+dj);
            if(free(s)&&roll(3)===0)s.pit=true;
          }
        }
      }
      const scatter=(kind,count,r=0)=>{
        for(let n=0;n<count;n++){
          const t=choose();if(t)prop(t,kind,r);
        }
      };
      scatter('column',roll(3),57);
      scatter('barrel',2+roll(3),39);scatter('crate',1+roll(3),47);
      scatter('bones',a.key==='ossuary'?12:2+roll(3));
      if(a.kind==='combat')scatter('trap',start?1:2+roll(3));
    }
    // Seal any tiny pockets cut off by a cluster of props. An actor can
    // always walk between the remaining open cells without breaking a crate.
    for(const room of Object.values(rooms)){
      const reachable=new Set([this.tile(room.i,room.j)]);
      for(const t of reachable)for(const [di,dj] of axes){
        const next=this.tile(t.i+di,t.j+dj);
        if(next?.room===room.key&&!this.blocked(next))reachable.add(next);
      }
      room.tiles=room.tiles.filter(t=>{
        if(this.blocked(t)||reachable.has(t))return true;
        this.grid[t.id]=null;return false;
      });
    }
    this.tiles=this.tiles.filter(t=>this.grid[t.id]);
    this.props=this.props.filter(p=>this.grid[p.id]);
    this.traps=this.traps.filter(p=>this.grid[p.id]);
    for(const a of Object.values(rooms))for(const to of Object.keys(a.doors)){
      const b=rooms[to];if(b&&a.key>b.key)continue;
      const di=b?Math.sign(b.i-a.i):0,dj=b?Math.sign(b.j-a.j):-1;
      const lock=locks.find(l=>l.to===to||l.to===a.key);
      const link={a:a.key,b:to,lock};
      const first=(di?a.w:a.h)+1,last=b?22-(di?b.w:b.h)-1:first;
      const shut=roll(2)?first:last;
      for(let n=first;n<=last;n++){
        const i=a.i+n*di,j=a.j+n*dj;
        const t=add(i,j,null,link);
        if(n===first||n===last){
          const from=n===first?a:b,dest=from===a?to:a.key;
          const open=!!b&&!lock&&n!==shut;
          const gate={kind:'gate',room:from.key,to:dest,axis:di?'i':'j',x:t.x,y:t.y,id:t.id,
            open,progress:Number(open),exit:!b,lock};
          this.doors.push(gate);from.doors[dest]=gate;t.gate=gate;
          if(lock&&lock.from===from.key)this.points.push({...gate,action:'inspect',hidden:lock.to});
        }else{
          for(const side of [-1,1]){
            const edge=add(i+dj*side,j+di*side,null,link);
            if(n===first+2&&side===1||n===last-2&&side===-1)prop(edge,'torch',26);
            else if(n===first+3&&side===-1&&roll(2))prop(edge,'trap');
            else if(roll(14)===0)prop(edge,'bones');
          }
        }
      }
    }
  }
  tile(i,j){return this.grid[i+STRIDE*j];}
  at(x,y){return this.tile(Math.round(x/200+y/124),Math.round(y/124-x/200));}
  blocked(t,doors=false){
    return !t||t.pit||t.block||(t.gate&&t.gate.progress<.85&&
      (!doors||t.gate.exit||t.gate.lock&&!t.gate.lock.open));
  }
  // Test a straight segment, including the final position. A shot crosses a pit.
  ray(a,b,mode='shot',radius=0,ignore=null){
    const dx=b.x-a.x,dy=b.y-a.y,walk=mode==='walk';
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy/ISO)/(walk?26:19)));
    for(let n=1;n<=steps;n++){
      const x=a.x+dx*n/steps,y=a.y+dy*n/steps;
      if(this.hits(x,y,walk,radius,ignore))return {x,y};
    }
    return null;
  }
  hits(x,y,walk=false,r=0,ignore=null){
    const i=x/200+y/124,j=y/124-x/200;
    const pad=r/CELL;
    for(let u=Math.round(i-pad);u<=Math.round(i+pad);u++)
      for(let v=Math.round(j-pad);v<=Math.round(j+pad);v++){
        const t=this.tile(u,v);
        if(!t||walk&&t.pit||t.gate&&t.gate!==ignore&&t.gate.progress<.85)return true;
        const p=t.block;
        if(p&&p!==ignore&&(walk||p.kind!=='torch')&&Math.hypot(x-p.x,(y-p.y)/ISO)<p.r+r)return true;
      }
    return false;
  }
  constrain(a){
    // Circle against the four faces and corners of every nearby solid cell.
    let x=a.x/200+a.y/124,y=a.y/124-a.x/200;
    const i=Math.round(x),j=Math.round(y),r=a.r/CELL;
    for(let n=0;n<2;n++)for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++){
      const t=this.tile(u,v);if(!this.blocked(t))continue;
      const p=t?.block;
      let dx=x-u,dy=y-v,limit=r;
      if(p)limit+=p.r/CELL;
      else {dx-=clamp(dx,-.5,.5);dy-=clamp(dy,-.5,.5);}
      const d=Math.hypot(dx,dy);
      if(d<limit&&d>0){x+=dx*(limit/d-1);y+=dy*(limit/d-1);}
    }
    a.x=100*(x-y);a.y=62*(x+y);
  }
  // Cardinal A* keeps wide actors out of diagonal cracks. End next to a solid
  // target instead of routing onto it. Dormant traps are ordinary floor.
  path(a,b,doors=false){
    const start=this.at(a.x,a.y),end=this.at(b.x,b.y);if(!start||!end)return [];
    const estimate=t=>Math.abs(t.i-end.i)+Math.abs(t.j-end.j);
    const limit=this.blocked(end,doors)?1:0;
    const open=[{tile:start,f:0,cost:0}],best=new Map([[start,0]]);
    while(open.length){
      open.sort((a,b)=>b.f-a.f);
      const node=open.pop(),t=node.tile;
      if(node.cost>best.get(t))continue;
      if(estimate(t)<=limit){
        const route=[];
        for(let p=node;p.prev;p=p.prev)route.push(p.tile);
        return route.reverse();
      }
      for(const [i,j] of axes){
        const next=this.tile(t.i+i,t.j+j);
        if(this.blocked(next,doors))continue;
        const cost=node.cost+1;
        if(cost>=(best.get(next)??Infinity))continue;
        best.set(next,cost);open.push({tile:next,cost,f:cost+estimate(next),prev:node});
      }
    }
    return [];
  }
}
