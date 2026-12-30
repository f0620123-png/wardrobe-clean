import test from "node:test";
import assert from "node:assert/strict";
import {groups, label, inferType, parent, taxonomy, detailsOf} from "../src/lib/types.js";
import {thermalFit} from "../src/lib/warmth.js";

test("every type maps to one category, preferring the most specific match",()=>{
  const all=Object.values(groups).flat();
  assert.equal(new Set(all).size,179);
  for(const [category,types] of Object.entries(groups)) {
    for(const subcategory of types){
      assert.deepEqual(inferType(subcategory),{category,subcategory});
    }
  }
  assert.equal(inferType("灰色長袖 T 恤.jpg").subcategory,"長袖T恤");
  assert.equal(inferType("襯衫洋裝.png").category,"洋裝");
  assert.equal(inferType("牛仔短褲").subcategory,"牛仔短褲");
  assert.equal(label("下著"),"下身單品");
  assert.equal(parent("帽子"),"配件");
});
test("multi-season garments use sleeve length and insulation separately",()=>{
  const item=taxonomy({subcategory:"防風外套",season:"春季、秋季、冬季",fit:"合身",sleeve:"長袖",thickness:1});
  assert.equal(detailsOf({...item,style:"休閒"}),"休閒 · 合身 · 長袖 · 輕薄");
  assert.equal(thermalFit({...item,category:"外套"},{tempC:30}),"ok");
  assert.equal(thermalFit({...item,category:"外套"},{tempC:11}),"skip");
});
