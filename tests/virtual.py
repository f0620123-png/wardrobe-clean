"""python3 tests/virtual.py http://127.0.0.1:3094"""
import base64
import shutil
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width":390, "height":844}, is_mobile=True, has_touch=True)
    calls = []
    page.route("**/api/gemini", lambda r: (calls.append(True), r.abort()))
    page.goto(sys.argv[1], wait_until="domcontentloaded")
    def tap(name):
        page.get_by_role("button",name=name,exact=True).first.tap()

    from pathlib import Path
    picture=Path('src/capsule.png').read_bytes()
    samples=page.evaluate("""async src=>{
      const image=new Image();image.src=src;await image.decode();
      return [[672,10,287,309],[62,332,212,333],[680,671,245,295]].map(([x,y,w,h])=>{
        const c=document.createElement('canvas');c.width=w;c.height=h;
        c.getContext('2d').drawImage(image,x,y,w,h,0,0,w,h);
        return c.toDataURL();
      })
    }""","data:image/png;base64,"+base64.b64encode(picture).decode())
    names=["襯衫","長褲","肩背包"]
    with page.expect_file_chooser() as fc:
        tap("批量匯入")
    fc.value.set_files([dict(name=name+".png",mimeType="image/png",
        buffer=base64.b64decode(samples[i].split(",")[1])) for i,name in enumerate(names)])
    page.get_by_text("已完成",exact=True).wait_for()
    for label in ["關閉","多選",*names,"用所選單品搭配"]:
        tap(label)
    for model in ["男模特","女模特"]:
        tap(model)
        stage=page.locator(".virtual-stage canvas")
        stage.wait_for()
        with page.expect_download() as d:
            tap("下載穿搭圖")
        assert len(d.value.path().read_bytes())>25000
        if len(sys.argv)>2:
            d.value.save_as(sys.argv[2]+model+".jpg")
            stage.screenshot(path=sys.argv[2]+model+".png")
        assert page.evaluate("document.body.scrollWidth")<=390
    tap("收藏模特穿搭")
    page.locator(".virtual-actions").get_by_text("已收藏").wait_for()
    tap("記錄模特穿搭到日曆")
    saved=page.get_by_alt_text("虛擬模特穿搭圖").first
    saved.wait_for()
    assert saved.evaluate("async el=>{await el.decode();return [el.naturalWidth,el.naturalHeight]}")==[900,1200]
    page.reload(wait_until="domcontentloaded")
    tap("穿搭誌")
    tap("收藏")
    saved.wait_for()
    assert not calls
    print("PASS")
