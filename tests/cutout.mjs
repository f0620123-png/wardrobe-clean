import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mask} from '../src/lib/cutout.js';

test('crop border, preserve light print enclosed by dark fabric',()=>{
  const data=new Uint8ClampedArray(100).fill(255);
  for(const i of [6,7,8,11,13,16,17,18]) data[4*i]=10;
  data[4]=230;
  assert.deepEqual(mask(data,5,5,30),[1,1,3,3]);
  assert.equal(data[7],0);
  assert.equal(data[51],255);
});
test('reject blank photographs',()=>{
  assert.throws(()=>mask(new Uint8ClampedArray(80).fill(255),4,5,1));
});
test('transparent margins preserve white fabric',()=>{
  const data=new Uint8ClampedArray(36);
  data.fill(255,16,20);
  assert.deepEqual(mask(data,3,3,40),[1,1,1,1]);
});
test("remove the enclosed handle opening only for a bag preview",()=>{
  const data=new Uint8ClampedArray(10*10*4).fill(255);
  for(let y=1;y<9;y++)for(let x=2;x<8;x++){
    if(y===1||y>=6||x===2||x===7) data[4*(y*10+x)]=0;
  }
  const original=data.slice();
  mask(data,10,10,36,true);
  mask(original,10,10,36);
  assert.equal(data[4*35+3],0);
  assert.equal(data[4*32+3],255);
  assert.equal(original[4*35+3],255);
});
