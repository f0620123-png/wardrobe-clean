"""Test a ribbed pullover with sleeves touching the body and an incorrect saved prediction."""
import base64, shutil, sys
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page.set_default_timeout(45000)
    sent=[]
    page.route("**/api/gemini*",lambda r:(sent.append(1),r.abort()))
    page.goto(sys.argv[1],wait_until="domcontentloaded")
    src=page.evaluate("""()=>{
      const c=document.createElement('canvas'); c.width=960;c.height=1280;
      const ctx=c.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,960,1280);
      const path=new Path2D('M11 1020 Q40 400 177 169 Q203 121 380 48 Q480 98 581 48 Q750 114 784 169 Q910 377 950 1020 L925 1208 L834 1216 L782 1080 L750 1175 Q480 1200 199 1175 L167 1080 L126 1216 L34 1208 Z');
      ctx.clip(path);ctx.fillStyle='#143630';ctx.fillRect(0,0,960,1280);
      ctx.fillStyle='#0e2722';
      for(let x=5;x<955;x+=8)ctx.fillRect(x,0,3,1200);
      ctx.fill(new Path2D('M380 48 L482 182 L581 48Z'));
      return c.toDataURL();
    }""")
    bad="黑色棒球帽"
    page.evaluate("""([name,image])=>localStorage.setItem('wg_closet',JSON.stringify([
      {id:'old',category:'配件',subcategory:'棒球帽',name,image}
    ]))""",[bad,src])
    page.reload(wait_until="domcontentloaded")
    def tap(label):
        page.get_by_role('button',name=label,exact=True).first.tap()
    def upload(name):
        with page.expect_file_chooser() as fc:
            tap("新增單品")
        fc.value.set_files(dict(name=name,mimeType="image/png",buffer=base64.b64decode(src.split(',')[1])))
    tap(bad)
    tap("編輯與去背")
    tap("重新辨識品名與分類")
    page.get_by_text("深綠色長袖毛衣 · 上衣 → 毛衣",exact=True).wait_for()
    field=page.get_by_placeholder("單品名稱").first
    assert field.input_value()==bad
    tap("套用辨識結果")
    assert field.input_value()=="深綠色長袖毛衣"
    tap("✓ 儲存修改")
    upload("IMG_7132.png")
    field=page.get_by_label("單品名稱",exact=True).first
    print('Anonymous:',field.input_value(),flush=True)
    assert field.input_value()=="深綠色長袖毛衣"
    page.get_by_text("上衣 → 毛衣",exact=True).first.wait_for()
    field.fill("綠色毛衣")
    tap("一鍵摳圖" if "--model" in sys.argv else "去背並裁邊")
    page.get_by_text("使用處理圖（已選）",exact=True).first.wait_for(timeout=60000)
    assert field.input_value()=="綠色毛衣"
    page.get_by_text("上衣 → 毛衣",exact=True).first.wait_for()
    tap("✓ 確認入庫")
    page.get_by_role("button",name="綠色毛衣",exact=True).first.wait_for()
    page.reload(wait_until="domcontentloaded")
    tap("綠色毛衣")
    page.get_by_text("上衣 → 毛衣 · 綠色 · 台北",exact=True).first.wait_for()
    assert not sent
    print("PASS old correction, photo recognition, typed name, cutout, persistence")
    browser.close()
