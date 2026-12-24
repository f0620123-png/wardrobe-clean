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
