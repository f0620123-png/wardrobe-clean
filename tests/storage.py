"""Run with Python Playwright and Chromium against an isolated browser context.
Usage: python3 tests/storage.py http://localhost:3081
"""
import base64
import shutil
import sys

from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 390, "height": 844},
                            is_mobile=True, has_touch=True)
    page.goto(sys.argv[1], wait_until="domcontentloaded")

    def button(label):
        return page.get_by_role("button", name=label, exact=True).first

    button("新增單品").wait_for()
    image = page.evaluate("""() => {
      const canvas = document.createElement('canvas');
      canvas.width = 240; canvas.height = 300;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white'; ctx.fillRect(0,0,240,300);
      ctx.fillStyle = 'navy'; ctx.fillRect(60,40,120,220);
      const src = canvas.toDataURL();
      localStorage.setItem('wg_closet', JSON.stringify([
        {id:"legacy",name:'舊衣',category:'上衣',image:src}
      ]));
      return src;
    }""")
    page.reload(wait_until="domcontentloaded")
    button("舊衣").wait_for()
    page.evaluate("""() => {
      let n=0;
      for(let i=5242880;i>0;i=Math.floor(i/2)){
        try{localStorage.setItem('fill','x'.repeat(n+i));n+=i}catch{}
      }
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function(value,key) {
        const request = put.apply(this,arguments);
        if(key==='catalog:v1'){
          IDBObjectStore.prototype.put = put;
          this.transaction.abort();
        }
        return request;
      };
    }""")
    with page.expect_file_chooser() as fc:
        button("新增單品").tap()
    fc.value.set_files(dict(name="新襯衫.png", mimeType="image/png",
                            buffer=base64.b64decode(image.split(",")[1])))
    button("去背並裁邊").tap()
    page.get_by_text("使用處理圖（已選）", exact=True).wait_for()
    button("✓ 確認入庫").tap()
    page.get_by_text("單品尚未入庫", exact=False).wait_for()
    assert page.evaluate("JSON.parse(localStorage.wg_closet)[0].name") == "舊衣"
    assert page.evaluate("""() => new Promise(resolve=>{
      const r=indexedDB.open('wardrobe_db');
      r.onsuccess=()=>{
        const c=r.result.transaction('images').objectStore('images').count();
        c.onsuccess=()=>resolve(c.result);
      };
    })""") == 0
    button("✓ 確認入庫").tap()
    button("新襯衫").wait_for()
    page.reload(wait_until="domcontentloaded")
    button("舊衣").wait_for()
    button("新襯衫").tap()
    button("查看原圖").tap()
    assert page.get_by_alt_text("full-res").get_attribute("src") == image
    browser.close()
    print("PASS quota, abort, retry, migration, reload and original image")
