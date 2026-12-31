// Look through the same loadout cache used by the world and the inspection
// renderer without exposing a mesh inspection API on the published page.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
class ImageData {
  constructor(w,h){this.data=new Uint8ClampedArray(w*h*4);}
}
const rig={};
const source=fs.readFileSync(require.resolve('../actors.js'),'utf8');
vm.runInNewContext(source.replace('window.drawActor=drawActor;',`
  window.suit=(kind,gear,scale=1.5)=>{S=scale;return loadout(kind,gear)};
`),{window:rig,ImageData,Math});
const centre=['helmet','chest','skirt'];
const sides=['bracer','sleeve','fist','shoulder','thigh','shin','boot'];
function count(suit){
  let faces=0;
  for(const name of [...centre,...sides,'hand']){
    const mesh=suit[name];
    assert.ok(mesh.v.length&&mesh.v.every(Number.isFinite),name);
    faces+=mesh.f.length/8*(sides.includes(name)?2:1);
  }
  return faces;
}
test('Prison outfits keep separate field and close-up meshes while sharing the weapon',()=>{
  for(const kind of ['guard','brute','archer']){
    const live=rig.suit(kind,{}),close=rig.suit(kind,{},4.48);
    assert.ok(count(live)<count(close));
    assert.equal(live.hand,close.hand);
    assert.equal(live,rig.suit(kind,{}));
    assert.equal(close,rig.suit(kind,{},4.48));
    const other=rig.suit(kind,{order:kind==='brute'?'eunuch':kind==='guard'?'monk':'nun'});
    assert.notEqual(other.helmet,live.helmet);
    assert.notEqual(other.chest,live.chest);
  }
});
test('Mixed prison uniforms swap only the requested attachments at either detail level',()=>{
  for(const scale of [1.5,4.48]){
    const basic=rig.suit('guard',{},scale);
    const guard=rig.suit('guard',{parts:{helmet:'black',leftShoulder:'black',rightBracer:'black'}},scale);
    assert.notEqual(guard.helmet,basic.helmet);
    assert.equal(guard.chest,basic.chest);
    assert.equal(guard.right.shoulder,basic.shoulder);
    assert.notEqual(guard.left.shoulder,basic.shoulder);
    assert.equal(guard.left.bracer,basic.bracer);
    assert.notEqual(guard.right.bracer,basic.bracer);
    const brute=rig.suit('brute',{parts:{leftShoulder:'gold',leftBracer:'iron'}},scale);
    assert.notEqual(brute.left.shoulder,brute.right.shoulder);
    assert.notEqual(brute.left.bracer,brute.right.bracer);
    assert.equal(brute.left.boot,brute.right.boot);
  }
});
