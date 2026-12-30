"""Exercise anonymous image inputs without AI, filename hints or manual labels."""
import base64
import shutil
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page.set_default_timeout(25000)
    sent=[]
    page.route("**/api/gemini*",lambda r:(sent.append(1),r.abort()))
    page.goto(sys.argv[1],wait_until="domcontentloaded")
    def coat(transparent):
        image = page.evaluate("""clear=>{
          const c=document.createElement('canvas'); c.width=c.height=540;
          const ctx=c.getContext('2d');
          if(!clear){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,540,540)}
          const path=new Path2D('M0 514 Q8 310 133 163 L202 123 Q153 48 230 5 L310 5 Q387 48 338 123 L407 163 Q532 310 540 514 L478 516 L420 347 L432 535 L108 535 L120 347 L62 516 Z');
          ctx.clip(path);ctx.fillStyle='#b7c0cf';ctx.fill(path);
          ctx.fillStyle='#596879';ctx.fillRect(260,172,4,357);
          ctx.beginPath();ctx.ellipse(270,88,80,24,0,0,Math.PI*2);ctx.fill();
          return c.toDataURL().split(',')[1];
        }""",transparent)
        return dict(name="IMG_8822.png" if transparent else "IMG_8823.png",
                    mimeType="image/png",buffer=base64.b64decode(image))
    def tap(name):
        page.get_by_role("button",name=name,exact=True).first.tap()
    def upload(action,files):
        with page.expect_file_chooser() as fc:
            tap(action)
        fc.value.set_files(files)
    upload("新增單品",coat(True))
    field=page.get_by_label("單品名稱",exact=True).first
    name="淺藍灰色長袖連帽外套"
    assert field.input_value()==name,field.input_value()
    page.get_by_text("外套 → 連帽外套",exact=True).first.wait_for()
    tap("✓ 確認入庫")
    page.get_by_role("button",name=name,exact=True).first.wait_for()
    upload("新增單品",coat(False))
    assert field.input_value()==name,field.input_value()
    tap("一鍵摳圖" if "--model" in sys.argv else "去背並裁邊")
    page.get_by_text("使用處理圖（已選）",exact=True).first.wait_for(timeout=60000)
    print("After cutout:",field.input_value(),flush=True)
    assert field.input_value()==name
    page.get_by_text("外套 → 連帽外套",exact=True).first.wait_for()
    tap("✓ 確認入庫")
    upload("批量匯入",[coat(True),coat(False)])
    page.get_by_text("已完成",exact=True).first.wait_for()
    tap("關閉")
    page.reload(wait_until="domcontentloaded")
    page.get_by_role("button",name=name,exact=True).nth(2).wait_for()
    # An existing placeholder can be repaired without re-uploading the photo.
    legacy=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    legacy.goto(sys.argv[1],wait_until="domcontentloaded")
    legacy.evaluate("""src=>localStorage.setItem('wg_closet',JSON.stringify([
      {id:'old',category:'待分類',name:'淺藍色單品（待分類）',image:src}
    ]))""","data:image/png;base64,"+base64.b64encode(coat(True)["buffer"]).decode())
    legacy.reload(wait_until="domcontentloaded")
    legacy.get_by_role("button",name="淺藍色單品（待分類）",exact=True).first.tap()
    legacy.get_by_role("button",name="編輯與去背",exact=True).first.tap()
    legacy.get_by_text("外套 → 連帽外套",exact=True).first.wait_for()
    legacy.get_by_role("button",name="✓ 儲存修改",exact=True).first.tap()
    legacy.get_by_role("button",name=name,exact=True).first.wait_for()
    assert not sent
    print("PASS anonymous hooded jacket, automatic title, type, cutout, batch and reload")
    browser.close()
