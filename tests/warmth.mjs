import test from "node:test";
import assert from "node:assert/strict";
import {thermalFit,validOutfit,missingLayers,temperature,itemLabel} from "../src/lib/warmth.js";

const cold={tempC:12,feelsLikeC:11,humidity:90};
const hot={tempC:25,feelsLikeC:31};
const closet=[
  ["上衣","短袖襯衫"],["下著","薄長褲"],["外套","羊毛大衣"],
  ["上衣","長袖厚毛衣"],["下著","刷毛長褲"],["外套","薄外套"],
].map(([category,name])=>({category,name,id:name,temp:{min:15,max:25},thickness:3}));
const eligible=w=>closet.filter(x=>thermalFit(x,w)==="ok").map(x=>x.name);

test("cold layers cannot be replaced by a coat over summer pieces",()=>{
  assert.deepEqual(eligible(cold),["羊毛大衣","長袖厚毛衣","刷毛長褲"]);
  assert.deepEqual(missingLayers(closet.slice(0,3),cold),["保暖長袖","厚長褲"]);
  assert.equal(validOutfit({topId:"短袖襯衫",bottomId:"薄長褲",outerId:"羊毛大衣"},closet,cold),false);
  assert.equal(validOutfit({topId:"長袖厚毛衣",bottomId:"刷毛長褲",outerId:"羊毛大衣"},closet,cold),true);
});
test("hot days allow only a light optional jacket and reject hidden heavy items",()=>{
  assert.deepEqual(eligible(hot),["短袖襯衫","薄長褲","薄外套"]);
  const summer={topId:"短袖襯衫",bottomId:"薄長褲"};
  assert.equal(validOutfit(summer,closet,hot),true);
  assert.equal(validOutfit({...summer,outerId:"薄外套"},closet,hot),true);
  assert.equal(validOutfit({...summer,outerId:"羊毛大衣"},closet,hot),false);
  assert.equal(validOutfit({...summer,accessoryIds:["羊毛大衣"]},closet,hot),false);
});
test("unlabeled imports need confirmation and explicit limits are respected",()=>{
  const unknown={...closet[0],name:"48A216A0-51F0-4B94-8316-64FAE267A6DE"};
  assert.equal(itemLabel(unknown),"上衣");
  assert.equal(thermalFit(unknown,cold),"unknown");
  assert.equal(thermalFit(unknown,hot),"unknown");
  assert.equal(thermalFit({...unknown,warmth:"warm"},cold),"ok");
  assert.equal(thermalFit({...unknown,warmth:"light"},hot),"ok");
  assert.equal(thermalFit({...unknown,customRange:true,warmth:"warm"},cold),"skip");
  assert.equal(thermalFit({...closet[3],thickness:1},cold),"skip");
});
test("use apparent temperature including zero, then ambient, never null as zero",()=>{
  assert.equal(temperature({feelsLikeC:0,tempC:7}),0);
  assert.equal(temperature({feelsLikeC:null,tempC:12}),12);
  assert.equal(temperature({feelsLikeC:null,tempC:null}),undefined);
  assert.deepEqual(eligible({tempC:16}),eligible(cold));
  assert.deepEqual(eligible({tempC:26}),eligible(hot));
});
