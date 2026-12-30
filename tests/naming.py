"""Run against a build with a synthetic image and a mocked Gemini endpoint."""
import base64
import shutil
import sys
from playwright.sync_api import sync_playwright

tee = "深海軍藍細白橫條紋寬版圓領短袖 T 恤"
belt = "米白色編織銀扣腰帶"
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page.set_default_timeout(9000)
    requests = []

    def mock(route):
        requests.append(True)
        route.fulfill(json={"name":belt,"category":"上衣","subcategory":"T恤"})

    page.route("**/api/gemini", mock)
    page.goto(sys.argv[1],wait_until="domcontentloaded")
    image = page.evaluate("""() => {
      const c=document.createElement('canvas'); c.width=320; c.height=160;
      const ctx=c.getContext('2d');
      ctx.fillStyle='#222';ctx.fillRect(0,0,320,160);
      ctx.fillStyle='#f0e6d1';ctx.fillRect(20,60,280,40);
      return c.toDataURL().split(',')[1];
    }""")

    def button(name):
        return page.get_by_role("button",name=name,exact=True).first

    def upload(action,*names):
        with page.expect_file_chooser() as fc:
            button(action).tap()
        fc.value.set_files([dict(name=name+".png",mimeType="image/png",
                                 buffer=base64.b64decode(image)) for name in names])

    upload("新增單品","IMG_2222")
    field=page.get_by_label("單品名稱",exact=True).first
    assert field.input_value()=="米白色皮帶",field.input_value()
    page.get_by_text("配件 → 皮帶",exact=True).first.wait_for()
    field.fill(tee)
    page.get_by_text("上衣 → 短袖",exact=True).first.wait_for()
    button("✓ 確認入庫").tap()
    button(tee).wait_for()
    upload("批量匯入",belt,"黑色短袖T恤")
    page.get_by_text("已完成",exact=True).first.wait_for()
    button("關閉").tap()
    page.reload(wait_until="domcontentloaded")
    for name in [tee,belt,"黑色短袖T恤"]:
        button(name).wait_for()
    rows=page.evaluate("""()=>new Promise(resolve=>{
      const r=indexedDB.open("wardrobe_db");
      r.onsuccess=()=>{const q=r.result.transaction('images').objectStore('images').getAll();
      q.onsuccess=()=>resolve(q.result.filter(v=>v?.name).map(v=>[v.name,v.category,v.subcategory,v.sleeve,v.fit]))}
    })""")
    assert [tee,"上衣","短袖","短袖","寬鬆"] in rows,rows
    assert any(r[:3]==[belt,"配件","皮帶"] for r in rows)
    assert not requests
    page.evaluate("localStorage.setItem('wg_gemini_key','test-dummy')")
    page.on("dialog",lambda dialog:dialog.accept())
    page.reload(wait_until="domcontentloaded")
    upload("新增單品","IMG_4567")
    assert field.input_value()==belt,field.input_value()
    assert requests
    page.get_by_text("配件 → 皮帶",exact=True).first.wait_for()
    browser.close()
    print("Naming, category, batch, persistence and mock vision passed")
