import test from "node:test";
import assert from "node:assert/strict";
import {modelBox} from "../src/lib/virtual.js";

test("model-specific shoulders, trouser waist, hem and shoes overlap naturally",()=>{
 for(const male of [true,false]){
  const shirt=modelBox({category:"上衣"},male);
  const pants=modelBox({category:"下著",name:"直筒牛仔褲"},male);
  const shoes=modelBox({category:"鞋子"},male);
  assert.ok(shirt.y>17 && shirt.y<21 && shirt.y+shirt.height>pants.y);
  assert.ok(pants.y+pants.height>=shoes.y);
  assert.ok(shirt.sleeves && pants.legs.length===3);
  for(const box of [shirt,pants,shoes,modelBox({category:"包包"},male)]){
    assert.ok(box.y>=0 && box.y+box.height<=100);
    assert.ok(box.x>=box.width/2 && box.x+box.width/2<=50);
  }
 }
 assert.ok(modelBox({category:"外套"},true).width>modelBox({category:"外套"},false).width);
});
