"""python3 tests/flat.py http://127.0.0.1:3094"""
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

    samples=page.evaluate("""()=>[
        'M80 32 Q100 55 120 32 L157 48 L193 119 L160 136 L145 99 L152 200 H48 L55 99 L40 136 L7 119 L43 48 Z',
        'M56 12H144L150 224H110L100 78L90 224H50Z',
        'M41 126 Q100 -38 159 126 L139 182 Q100 216 61 182 Z M54 112Q100 -2 146 112Q100 148 54 112Z'
    ].map((shape,i)=>{
      const c=document.createElement("canvas");c.width=200;c.height=240;
      const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,200,240);
      ctx.fillStyle=['#ac7850','#273a5d','#36312b'][i];
      ctx.fill(new Path2D(shape),'evenodd');return c.toDataURL('image/png')
    })""")
    names=["襯衫","長褲","肩背包"]
    with page.expect_file_chooser() as fc:
        tap("批量匯入")
    fc.value.set_files([dict(name=name+".png",mimeType="image/png",
        buffer=base64.b64decode(samples[i].split(",")[1])) for i,name in enumerate(names)])
    page.get_by_text("已完成",exact=True).wait_for()
    for label in ["關閉","多選",*names,"用所選單品搭配"]:
        tap(label)
    tap("平面 2D")
    page.locator(".flat-board img").nth(2).wait_for()
    tap("燕麥背景")
    piece=page.locator(".flat-board").get_by_role("button",name="襯衫",exact=True)
    piece.scroll_into_view_if_needed()
    before=piece.bounding_box()
    x,y=before["x"]+20,before["y"]+20
    page.mouse.move(x,y)
    page.mouse.down()
    page.mouse.move(x+15,y+12,steps=5)
    page.mouse.up()
    assert piece.bounding_box()["x"]>before["x"]+10
    page.locator(".flat-size input").press("ArrowRight")
    assert piece.bounding_box()["width"]>before["width"]
    tap("完成")
    style=piece.get_attribute("style")
    tap("虛擬模特")
    page.locator(".fit-single").wait_for()
    tap("360° 數位分身試穿")
    page.locator(".spin-job").wait_for()
    tap("平面 2D")
    assert piece.get_attribute("style")==style
    assert page.get_by_role("button", name="燕麥背景").get_attribute("aria-pressed")=="true"
    assert page.evaluate('document.body.scrollWidth')<=390
    with page.expect_download() as d:
        tap("下載圖片")
    data=d.value.path().read_bytes()
    assert data.startswith(b"\xff\xd8") and len(data)>10000
    tap("收藏平面圖")
    page.locator(".flat").get_by_text("已收藏", exact=True).wait_for()
    tap("記錄到今天的穿搭日曆")
    photo=page.get_by_alt_text("平面穿搭圖").first
    photo.wait_for()
    assert photo.evaluate("async el=>{await el.decode();return [el.naturalWidth,el.naturalHeight]}")==[1200,1500]
    page.reload(wait_until="domcontentloaded")
    tap("穿搭誌")
    tap("收藏")
    photo.wait_for()
    assert not calls
    print("PASS")
