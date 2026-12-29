"""python3 tests/local_fit.py http://127.0.0.1:3094
Uses generated fixtures and intercepts all Gemini calls.
"""
import base64
import shutil
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width":390, "height":844}, is_mobile=True, has_touch=True)
    requests = []
    accept = False

    def respond(route):
        payload = route.request.post_data_json
        requests.append(payload)
        route.fulfill(json={"imageDataUrl": samples[payload["angle"] // 90]})

    def button(label):
        return page.get_by_role("button", name=label, exact=True).first

    def upload(label, files):
        with page.expect_file_chooser() as picker:
            button(label).tap()
        picker.value.set_files(files)

    page.route("**/api/gemini", respond)
    page.on("dialog", lambda dialog: dialog.accept() if accept else dialog.dismiss())
    page.add_init_script("localStorage.setItem('wg_gemini_key','test-dummy')")
    page.goto(sys.argv[1], wait_until="domcontentloaded")
    samples = page.evaluate("""()=>[0,1,2,3].map(i=>{
        const c=document.createElement('canvas'),ctx=c.getContext('2d');
        c.width=160;c.height=240;
        ctx.fillStyle='white';ctx.fillRect(0,0,160,240);
        ctx.fillStyle='hsl('+i*80+' 50% 40%)';ctx.fillRect(20,20,120,200);
        return c.toDataURL('image/jpeg');
    })""")

    def photo(name,i):
        return dict(name=name+".jpg", mimeType="image/jpeg",
                    buffer=base64.b64decode(samples[i].split(",")[1]))

    upload("批量匯入",[photo("襯衫",0),photo("長褲",1)])
    page.get_by_text("已完成", exact=True).wait_for()
    button("關閉").tap()
    page.locator(".collection button.pill").filter(has_text="360°").first.tap()
    upload("匯入影片或照片",[photo(str(i),i) for i in range(4)])
    for label in ["選擇衣物試穿","襯衫","長褲","用所選單品搭配"]:
        button(label).tap()
    page.locator(".local-fit svg image").nth(1).wait_for()
    for label in ["左側","背面","右側","正面"]:
        button(label).tap()
        assert label in page.locator(".local-fit .spin-stage").get_attribute("aria-label")
    page.locator(".local-fit summary").click()
    layers=page.locator(".fit-scene>svg>svg")
    positions=lambda: layers.evaluate_all("els=>els.map(el=>el.getAttribute('x'))")
    before=positions()
    page.locator(".fit-controls input").first.press("ArrowRight")
    assert positions()!=before
    button("重設這件的位置").tap()
    assert positions()==before
    assert page.evaluate("document.body.scrollWidth")<=390
    front=button("確認搭配 · Gemini 精修正面 1 張")
    assert not requests
    front.tap()
    assert not requests
    accept=True
    front.tap()
    page.locator(".look-photo").wait_for()
    assert len(requests)==1 and requests[0]["model"]=="photo"
    page.locator(".ai-options summary").click()
    button("繼續生成剩餘 3 張").tap()
    button("收藏 360° 穿搭").wait_for()
    assert [r["angle"] for r in requests]==[0,90,180,270]
    assert all("front" in r for r in requests[1:])
    print("PASS")
